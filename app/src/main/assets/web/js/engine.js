window.KON = window.KON || {};

KON.Engine = (function () {
  const C = KON.CONFIG;
  const P = C.PALETTE;
  const S = KON.State;
  const M = KON.Models;
  const FX = KON.FX;

  let renderer, scene, camera, controls;
  let sunLight, hemiLight, moonLight, rimLight;
  let worldGroup = null;
  let groundPlane, rainPoints, gridLines;
  let fogMesh = null, fogTex = null, fogData = null, fogTimer = 0;
  let edgeMistMesh = null, edgeMistMat = null, outerMistPlane = null, outerMistMat = null;
  let buildingMeshes = new Map();
  let constructionMeshes = new Map();
  let unitMeshes = new Map();
  let rallyFlagMeshes = new Map();
  let rallyGuideLine = null;
  let fishMeshes = [];
  let animalMeshes = new Map();
  let tilesIM = null, trunkIM = null, crownIM = null, stalkIM = null, rockIM = null, veinIM = null;
  let treeInstMap = new Map();   // "gx,gz" -> { trunkStart, crownStart, count }
  let paddyInstMap = new Map();  // "gx,gz" -> { start, count }
  let goldInstMap = new Map();   // "gx,gz" -> { rockStart, veinStart }
  const CAMERA_LIMIT = 56;

  let torchRefs = [];
  let ghostMesh = null;
  let ghostMat = null;
  let ghostType = null;

  let tacticalCursor = null;
  let cursorPulse = 0;
  let cmdPing = null;
  let cmdPingTimer = 0;

  let isBoxSelecting = false;
  let boxStart = { x: 0, y: 0 };
  let boxCurrent = { x: 0, y: 0 };
  let boxEl = null;
  let boxCountEl = null;

  const raycaster = new THREE.Raycaster();
  const pointerDownPos = { x: 0, y: 0, time: 0 };
  const projVec = new THREE.Vector3();
  let lastTime = 0;
  let rafId = null;
  let uiUpdateTimer = 0;
  let rainSplashTimer = 0;
  let combatMoodTimer = 0;
  let isUnderAttack = false;
  let aiTickTimer = 0;
  let tapStreak = { count: 0, time: 0, unitType: null };
  let armadaCycleIdx = {};
  let battleMarker = null;
  // Automatic environment cycle: Siang 120s -> Sore 15s -> Malam 30s -> Pagi 15s (180s loop)
  let envCycleSec = 0;
  let weatherCycleTimer = 300;
  let rainActiveTimer = 0;
  let rainBlend = 0;
  let smartWorkerTimer = 0;
  let lastFogNightFlag = false;
  let lastEnvApplyPhase = '';
  const _envBgCol = new THREE.Color();
  const _envSunCol = new THREE.Color();
  const _envHemiSkyCol = new THREE.Color();
  const _envHemiGndCol = new THREE.Color();
  const _envTmpCol = new THREE.Color();
  const _envRainBg = new THREE.Color(0xCBD6DE);
  const _envRainNightBg = new THREE.Color(0x16202E);
  const _envRainSun = new THREE.Color(0xC2D1DC);
  const _envRainSky = new THREE.Color(0xAFC1CE);
  const _envRainGnd = new THREE.Color(0x464B44);
  const _envOvBase = { r: 16, g: 10, b: 6, a: 0.30, cr: 0, cg: 0, cb: 0, ca: 0 };

  let onUiSync = null;
  let onToast = null;

  function init(container, uiSyncCb, toastCb) {
    onUiSync = uiSyncCb;
    onToast = toastCb;

    // Build initial preview kingdom so the 3D world looks alive behind the transparent setup overlay
    S.initMatch({ playerFactionId: 'majapahit', kingdomCount: 2 });
    S.data.started = false;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9BB8C9);
    scene.fog = new THREE.FogExp2(0x9EB4BE, 0.0068);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 280);

    // Auto-detect budget mobile phones for silky-smooth FPS
    if (typeof KON.LOW_GFX === 'undefined') {
      const cores = navigator.hardwareConcurrency || 4;
      const mem = navigator.deviceMemory || 4;
      KON.LOW_GFX = cores <= 4 || mem <= 3 || window.innerWidth <= 768;
    }

    renderer = new THREE.WebGLRenderer({ antialias: !KON.LOW_GFX, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(KON.LOW_GFX ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = !KON.LOW_GFX;
    renderer.shadowMap.type = THREE.BasicShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enableRotate = true;
    controls.enablePan = true;
    controls.screenSpacePanning = false;
    controls.minDistance = 12;
    controls.maxDistance = 56;
    controls.minPolarAngle = 0.44;
    controls.maxPolarAngle = Math.PI * 0.41;
    controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_ROTATE
    };

    setupLights();
    worldGroup = new THREE.Group();
    scene.add(worldGroup);

    buildTerrainAndInstancedProps();
    buildFogOfWarOverlay();
    buildRainSystem();
    buildTacticalCursor();
    FX.init(scene);

    boxEl = document.getElementById('selection-box');
    boxCountEl = document.getElementById('selection-box-count');

    S.data.buildings.forEach(b => spawnBuildingMesh(b));
    S.data.units.forEach(u => spawnUnitMesh(u));
    focusCameraOnKingdom(S.data.playerFactionId);
    updateFogVisuals();

    applyEnvironment();
    bindNetworkEvents();
    bindInput(renderer.domElement);
    window.addEventListener('resize', onResize);

    lastTime = performance.now();
    loop(lastTime);
  }

  function clampCamera() {
    if (!controls || !camera) return;
    const tx = Math.max(-CAMERA_LIMIT, Math.min(CAMERA_LIMIT, controls.target.x));
    const tz = Math.max(-CAMERA_LIMIT, Math.min(CAMERA_LIMIT, controls.target.z));
    const dx = tx - controls.target.x;
    const dz = tz - controls.target.z;
    if (dx !== 0 || dz !== 0) {
      controls.target.x = tx;
      controls.target.z = tz;
      camera.position.x += dx;
      camera.position.z += dz;
    }
  }

  function jumpCameraTo(wx, wz) {
    if (!controls || !camera) return;
    const tx = Math.max(-CAMERA_LIMIT, Math.min(CAMERA_LIMIT, wx));
    const tz = Math.max(-CAMERA_LIMIT, Math.min(CAMERA_LIMIT, wz));
    const dx = tx - controls.target.x;
    const dz = tz - controls.target.z;
    controls.target.x = tx;
    controls.target.z = tz;
    camera.position.x += dx;
    camera.position.z += dz;
    controls.update();
  }

  function focusCameraOnKingdom(kid) {
    const c = (C.KINGDOMS[kid] || C.KINGDOMS.majapahit).corner;
    const wp = C.gridToWorld(c.gx, c.gz);
    const dirX = wp.x >= 0 ? -1 : 1;
    const dirZ = wp.z >= 0 ? 1 : -1;
    controls.target.set(wp.x + dirX * 2.5, 0, wp.z - dirZ * 1.5);
    camera.position.set(wp.x - dirX * 16, 22, wp.z + dirZ * 20);
    clampCamera();
    controls.update();
  }

  function setupLights() {
    hemiLight = new THREE.HemisphereLight(0xDCEAF4, 0x5E4E36, 0.72);
    scene.add(hemiLight);

    sunLight = new THREE.DirectionalLight(0xFFE7B8, 1.65);
    sunLight.position.set(34, 48, 28);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 6;
    sunLight.shadow.camera.far = 200;
    const d = 76;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    moonLight = new THREE.DirectionalLight(0x7DA6E8, 0.0);
    moonLight.position.set(-28, 34, -24);
    scene.add(moonLight);

    rimLight = new THREE.DirectionalLight(0xE8B974, 0.34);
    rimLight.position.set(-26, 18, 30);
    scene.add(rimLight);
  }

  function clearWorldGroup() {
    while (worldGroup.children.length > 0) worldGroup.remove(worldGroup.children[0]);
    buildingMeshes.clear();
    constructionMeshes.clear();
    unitMeshes.clear();
    animalMeshes.clear();
    rallyFlagMeshes.clear();
    rallyGuideLine = null;
    fishMeshes = [];
    torchRefs = [];
    treeInstMap.clear();
    paddyInstMap.clear();
    goldInstMap.clear();
    tilesIM = trunkIM = crownIM = stalkIM = rockIM = veinIM = null;
  }

  function createEdgeMistTexture() {
    const size = 256;
    const cvs = document.createElement('canvas');
    cvs.width = size;
    cvs.height = size;
    const ctx = cvs.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    // Soft seamless mist frame: transparent inside center, smoothly fading to pure white at map perimeter
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / (size - 1)) * 2 - 1;
        const v = (y / (size - 1)) * 2 - 1;
        const rRect = Math.max(Math.abs(u), Math.abs(v));
        const rRound = Math.hypot(u, v);
        const r = rRect * 0.72 + rRound * 0.28;
        const t = Math.max(0, Math.min(1, (r - 0.62) / 0.30));
        const alpha = Math.round(t * t * (3 - 2 * t) * 255);
        const i = (y * size + x) * 4;
        d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = alpha;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(cvs);
    tex.needsUpdate = true;
    return tex;
  }

  function buildFogOfWarOverlay() {
    const N = C.GRID_SIZE;
    const worldSpan = N * C.TILE_SIZE;
    if (fogMesh) { scene.remove(fogMesh); fogMesh = null; }
    if (edgeMistMesh) { scene.remove(edgeMistMesh); edgeMistMesh = null; }
    if (outerMistPlane) { scene.remove(outerMistPlane); outerMistPlane = null; }

    // 1. Terrain-hugging Fog/Light mesh (follows hills & valleys directly, NO flat lid above map)
    fogData = new Uint8Array(N * N * 4);
    fogTex = new THREE.DataTexture(fogData, N, N, THREE.RGBAFormat);
    fogTex.flipY = true;
    fogTex.magFilter = THREE.LinearFilter;
    fogTex.minFilter = THREE.LinearFilter;
    fogTex.needsUpdate = true;

    const fogGeo = new THREE.PlaneGeometry(worldSpan, worldSpan, N, N);
    fogGeo.rotateX(-Math.PI / 2);
    const fPos = fogGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const wx = fPos.getX(i);
      const wz = fPos.getZ(i);
      fPos.setY(i, S.getHeightAt(wx, wz) + 0.14);
    }
    fogGeo.computeVertexNormals();

    const fogMat = new THREE.MeshBasicMaterial({
      map: fogTex,
      transparent: true,
      depthWrite: false,
      opacity: 1.0,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    fogMesh = new THREE.Mesh(fogGeo, fogMat);
    fogMesh.renderOrder = 6;
    scene.add(fogMesh);

    // 2. Seamless Outer Ocean Mist Horizon Plane
    outerMistMat = new THREE.MeshBasicMaterial({ color: 0xEEF3F6, fog: true });
    outerMistPlane = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), outerMistMat);
    outerMistPlane.rotation.x = -Math.PI / 2;
    outerMistPlane.position.y = -0.18;
    scene.add(outerMistPlane);

    // 3. Soft White Mist Edge Skirt wrapping the 72x72 ocean perimeter smoothly
    const mistSpan = worldSpan + 28;
    const edgeGeo = new THREE.PlaneGeometry(mistSpan, mistSpan, 1, 1);
    edgeGeo.rotateX(-Math.PI / 2);
    edgeMistMat = new THREE.MeshBasicMaterial({
      color: 0xEEF3F6,
      map: createEdgeMistTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 1.0
    });
    edgeMistMesh = new THREE.Mesh(edgeGeo, edgeMistMat);
    edgeMistMesh.position.y = 1.95;
    edgeMistMesh.renderOrder = 8;
    scene.add(edgeMistMesh);
  }

  function updateFogVisuals() {
    if (!fogTex || !fogData || !S.data.fog) return;
    const N = C.GRID_SIZE;
    const isNight = S.data.env.time === 'malam';
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const state = (S.data.cheats && S.data.cheats.revealAll) ? 2 : S.data.fog[gz * N + gx];
        const i = (gz * N + gx) * 4;
        // Soft distance from map edge for smooth white fade at borders
        const edgeDist = Math.min(gx, gz, N - 1 - gx, N - 1 - gz);
        if (edgeDist <= 3) {
          const blend = 1 - Math.max(0, edgeDist) / 4;
          if (isNight) {
            fogData[i] = 34; fogData[i + 1] = 46; fogData[i + 2] = 64; fogData[i + 3] = Math.round(180 + blend * 75);
          } else {
            fogData[i] = 240; fogData[i + 1] = 246; fogData[i + 2] = 250; fogData[i + 3] = Math.round(120 + blend * 135);
          }
          continue;
        }

        if (state === 0) {
          // Unexplored: dark shadowy veil directly on the ground until troops walk through
          fogData[i] = 10; fogData[i + 1] = 12; fogData[i + 2] = 18; fogData[i + 3] = 224;
        } else if (state === 1) {
          // Explored (previously visited by our troops): dark shadow is GONE, soft white light remains!
          if (isNight) {
            fogData[i] = 210; fogData[i + 1] = 225; fogData[i + 2] = 245; fogData[i + 3] = 44;
          } else {
            fogData[i] = 248; fogData[i + 1] = 252; fogData[i + 2] = 255; fogData[i + 3] = 64;
          }
        } else {
          // Currently visible: crystal clear bright light
          fogData[i] = 255; fogData[i + 1] = 255; fogData[i + 2] = 255; fogData[i + 3] = 0;
        }
      }
    }
    fogTex.needsUpdate = true;

    // Show/hide enemy buildings & rubble based on Fog of War (allies share vision!)
    S.data.buildings.forEach(b => {
      const m = buildingMeshes.get(b.id);
      const vis = S.isAllied(b.owner, S.data.playerFactionId) ? true : S.isTileExplored(b.gx, b.gz);
      if (m) m.visible = vis;
      const rub = constructionMeshes.get(b.id);
      if (rub) rub.visible = vis;
    });
    S.data.units.forEach(u => {
      const m = unitMeshes.get(u.id);
      if (!m) return;
      if (u.inTransport || u.inHospital || u.inPalace) {
        m.visible = false;
        return;
      }
      if (S.isAllied(u.owner, S.data.playerFactionId)) {
        m.visible = true;
      } else {
        const g = C.worldToGrid(u.x, u.z);
        m.visible = S.isTileVisible(g.gx, g.gz);
      }
    });
    if (S.data.animals) {
      S.data.animals.forEach(a => {
        const am = animalMeshes.get(a.id);
        if (!am) return;
        if (!a.alive) {
          am.visible = false;
          return;
        }
        const g = C.worldToGrid(a.x, a.z);
        am.visible = S.isTileVisible(g.gx, g.gz);
      });
    }
  }

  function updateDepletedTileVisual(gx, gz) {
    const N = C.GRID_SIZE;
    const key = gx + ',' + gz;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    if (treeInstMap.has(key) && trunkIM && crownIM) {
      const info = treeInstMap.get(key);
      for (let i = 0; i < info.count; i++) {
        trunkIM.setMatrixAt(info.trunkStart + i, zero);
        crownIM.setMatrixAt(info.crownStart + i * 2, zero);
        crownIM.setMatrixAt(info.crownStart + i * 2 + 1, zero);
      }
      trunkIM.instanceMatrix.needsUpdate = true;
      crownIM.instanceMatrix.needsUpdate = true;
      treeInstMap.delete(key);
    }
    if (paddyInstMap.has(key) && stalkIM) {
      const info = paddyInstMap.get(key);
      for (let i = 0; i < info.count; i++) stalkIM.setMatrixAt(info.start + i, zero);
      stalkIM.instanceMatrix.needsUpdate = true;
      paddyInstMap.delete(key);
    }
    if (goldInstMap.has(key) && rockIM && veinIM) {
      const info = goldInstMap.get(key);
      for (let i = 0; i < 2; i++) rockIM.setMatrixAt(info.rockStart + i, zero);
      for (let i = 0; i < 3; i++) veinIM.setMatrixAt(info.veinStart + i, zero);
      rockIM.instanceMatrix.needsUpdate = true;
      veinIM.instanceMatrix.needsUpdate = true;
      goldInstMap.delete(key);
    }
    // Remove fish spot mesh if depleted
    for (let i = fishMeshes.length - 1; i >= 0; i--) {
      const fm = fishMeshes[i];
      if (fm.userData.gx === gx && fm.userData.gz === gz) {
        worldGroup.remove(fm);
        fishMeshes.splice(i, 1);
      }
    }
    // Recolor depleted tile to earthy barren grass
    if (tilesIM) {
      const idx = gz * N + gx;
      tilesIM.setColorAt(idx, new THREE.Color(0x6D644B));
      tilesIM.instanceColor.needsUpdate = true;
    }
  }

  function buildTerrainAndInstancedProps() {
    const N = C.GRID_SIZE;
    const ts = C.TILE_SIZE;
    const worldSpan = N * ts;

    // Deep seabed slab under the 72x72 archipelago
    const baseSlab = new THREE.Mesh(
      new THREE.BoxGeometry(worldSpan, 1.8, worldSpan),
      new THREE.MeshStandardMaterial({ color: 0x1E3D4B, roughness: 0.96 })
    );
    baseSlab.position.y = -1.08;
    baseSlab.receiveShadow = true;
    worldGroup.add(baseSlab);

    // Subdivided raycast ground matching uneven terrain height
    const gGeo = new THREE.PlaneGeometry(worldSpan, worldSpan, N, N);
    gGeo.rotateX(-Math.PI / 2);
    const gPos = gGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const wx = gPos.getX(i);
      const wz = gPos.getZ(i);
      gPos.setY(i, S.getHeightAt(wx, wz));
    }
    gGeo.computeVertexNormals();
    groundPlane = new THREE.Mesh(gGeo, new THREE.MeshBasicMaterial({ visible: false }));
    worldGroup.add(groundPlane);

    // Subtle tile grid overlay
    gridLines = new THREE.GridHelper(worldSpan, N, 0xDFBA59, 0x6F624D);
    gridLines.position.y = 0.28;
    gridLines.material.opacity = 0.06;
    gridLines.material.transparent = true;
    worldGroup.add(gridLines);

    // InstancedMesh 72x72 Solid Uneven Terrain Blocks
    const tileH = 2.4;
    const tileGeo = new THREE.BoxGeometry(ts - 0.02, tileH, ts - 0.02);
    const tileMat = new THREE.MeshStandardMaterial({
      color: 0xFFFFFF,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true
    });
    tilesIM = new THREE.InstancedMesh(tileGeo, tileMat, N * N);
    tilesIM.receiveShadow = true;
    tilesIM.name = 'terrainTiles';

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const treePositions = [];
    const paddyPositions = [];
    const goldPositions = [];
    const swampPositions = [];

    let idx = 0;
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        const tile = S.data.grid[z][x];
        const wp = C.gridToWorld(x, z);
        const topY = tile.elev;
        const centerY = topY - tileH * 0.5;

        if (tile.terrain === 'water' || tile.terrain === 'bridge') {
          color.setHex(0x1E4B5B);
        } else if (tile.terrain === 'swamp') {
          color.setHex(0x4E6444);
          swampPositions.push({ x: wp.x, y: 0.02, z: wp.z });
        } else if (tile.terrain === 'beach') {
          color.setHex((x + z) % 2 === 0 ? 0xCBB481 : 0xC2AA76);
        } else if (tile.terrain === 'court') {
          color.setHex((x + z) % 2 === 0 ? 0x99805E : 0x8F7655);
        } else if (tile.terrain === 'paddy') {
          color.setHex(0x4E7538);
          paddyPositions.push({ x: wp.x, y: topY, z: wp.z, gx: x, gz: z });
        } else if (tile.terrain === 'gold') {
          color.setHex(0x6D6A5E);
          goldPositions.push({ x: wp.x, y: topY, z: wp.z, gx: x, gz: z });
        } else if (tile.terrain === 'forest') {
          color.setHex(0x3D532F);
          treePositions.push({ x: wp.x, y: topY, z: wp.z, gx: x, gz: z });
        } else {
          const jitter = ((x * 7 + z * 13) % 5) * 0.012;
          const elevTint = Math.min(0.14, topY * 0.06);
          color.setHex(0x4F683E).offsetHSL(-elevTint * 0.25, -elevTint * 0.4, jitter - 0.02 + elevTint * 0.5);
        }

        dummy.position.set(wp.x, centerY, wp.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        tilesIM.setMatrixAt(idx, dummy.matrix);
        tilesIM.setColorAt(idx, color);
        idx++;
      }
    }
    tilesIM.instanceMatrix.needsUpdate = true;
    tilesIM.instanceColor.needsUpdate = true;
    worldGroup.add(tilesIM);

    // Wide surrounding ocean & river water plane
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x266B82,
      roughness: 0.16,
      metalness: 0.36,
      transparent: true,
      opacity: 0.80
    });
    const waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(worldSpan + 80, worldSpan + 80), waterMat);
    waterPlane.rotation.x = -Math.PI / 2;
    waterPlane.position.y = -0.05;
    waterPlane.name = 'riverWater';
    worldGroup.add(waterPlane);

    // Shallow swamp reed tufts so players immediately spot fordable river crossings!
    if (swampPositions.length > 0) {
      const reedGeo = new THREE.ConeGeometry(0.12, 0.72, 4);
      const reedMat = new THREE.MeshStandardMaterial({ color: 0x6F8C46, roughness: 0.9, flatShading: true });
      const reedIM = new THREE.InstancedMesh(reedGeo, reedMat, swampPositions.length * 4);
      let rdi = 0;
      swampPositions.forEach((wp, k) => {
        for (let r = 0; r < 4; r++) {
          const ox = ((k * 17 + r * 31) % 10 - 5) * 0.14;
          const oz = ((k * 23 + r * 13) % 10 - 5) * 0.14;
          dummy.position.set(wp.x + ox, wp.y + 0.16, wp.z + oz);
          dummy.rotation.set(0, r * 0.9, (r % 2 === 0 ? 0.12 : -0.12));
          dummy.scale.set(0.85, 0.75 + (r % 3) * 0.2, 0.85);
          dummy.updateMatrix();
          reedIM.setMatrixAt(rdi++, dummy.matrix);
        }
      });
      reedIM.instanceMatrix.needsUpdate = true;
      worldGroup.add(reedIM);
    }

    // Animated fish spots in river & coastal ocean (NO pre-built bridges!)
    S.data.fishSpots.forEach((fs, k) => {
      const wp = C.gridToWorld(fs.gx, fs.gz);
      const fm = M.createFishSpotMesh();
      fm.position.set(wp.x, 0.04, wp.z);
      fm.userData.phase = k * 1.1;
      fm.userData.gx = fs.gx;
      fm.userData.gz = fs.gz;
      worldGroup.add(fm);
      fishMeshes.push(fm);
    });

    // Instanced Lush Trees (3 trees per forest tile on normal gfx, 2 on low gfx!)
    if (treePositions.length > 0) {
      const treesPerTile = KON.LOW_GFX ? 2 : 3;
      const trunkCount = treePositions.length * treesPerTile;
      const trunkGeo = new THREE.CylinderGeometry(0.08, 0.14, 1.35, 5);
      const trunkMat = new THREE.MeshStandardMaterial({ color: P.teakDark, roughness: 0.9, flatShading: true });
      trunkIM = new THREE.InstancedMesh(trunkGeo, trunkMat, trunkCount);
      trunkIM.castShadow = !KON.LOW_GFX;

      const crownGeo = new THREE.ConeGeometry(0.66, 1.35, 6);
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x3D6336, roughness: 0.85, flatShading: true });
      crownIM = new THREE.InstancedMesh(crownGeo, crownMat, trunkCount * 2);
      crownIM.castShadow = !KON.LOW_GFX;

      let ti = 0, ci = 0;
      treePositions.forEach((wp, k) => {
        treeInstMap.set(wp.gx + ',' + wp.gz, { trunkStart: ti, crownStart: ci, count: treesPerTile });
        for (let sub = 0; sub < treesPerTile; sub++) {
          const ox = ((k * 37 + sub * 29) % 10 - 5) * 0.12;
          const oz = ((k * 53 + sub * 19) % 10 - 5) * 0.12;
          const hScale = 0.80 + ((k + sub * 3) % 5) * 0.13;
          dummy.position.set(wp.x + ox, wp.y + 0.62 * hScale, wp.z + oz);
          dummy.rotation.set(0, k + sub, 0);
          dummy.scale.set(hScale, hScale, hScale);
          dummy.updateMatrix();
          trunkIM.setMatrixAt(ti++, dummy.matrix);

          dummy.position.set(wp.x + ox, wp.y + 1.35 * hScale, wp.z + oz);
          dummy.scale.set(hScale * 1.05, hScale * 0.95, hScale * 1.05);
          dummy.updateMatrix();
          crownIM.setMatrixAt(ci, dummy.matrix);
          color.setHex(sub % 2 === 0 ? 0x3A5E31 : 0x4A733A);
          crownIM.setColorAt(ci++, color);

          dummy.position.set(wp.x + ox, wp.y + 1.95 * hScale, wp.z + oz);
          dummy.scale.set(hScale * 0.72, hScale * 0.82, hScale * 0.72);
          dummy.updateMatrix();
          crownIM.setMatrixAt(ci, dummy.matrix);
          color.setHex(0x5A8442);
          crownIM.setColorAt(ci++, color);
        }
      });
      trunkIM.instanceMatrix.needsUpdate = true;
      crownIM.instanceMatrix.needsUpdate = true;
      crownIM.instanceColor.needsUpdate = true;
      worldGroup.add(trunkIM, crownIM);
    }

    // Instanced Rice Paddies
    if (paddyPositions.length > 0) {
      const stalkGeo = new THREE.BoxGeometry(0.18, 0.42, 0.18);
      const stalkMat = new THREE.MeshStandardMaterial({ color: 0x7BA13E, roughness: 0.86, flatShading: true });
      stalkIM = new THREE.InstancedMesh(stalkGeo, stalkMat, paddyPositions.length * 9);
      let si = 0;
      paddyPositions.forEach((wp, k) => {
        paddyInstMap.set(wp.gx + ',' + wp.gz, { start: si, count: 9 });
        for (let rz = -1; rz <= 1; rz++) {
          for (let rx = -1; rx <= 1; rx++) {
            dummy.position.set(wp.x + rx * 0.52, wp.y + 0.16, wp.z + rz * 0.52);
            dummy.rotation.set(0, ((k + rx + rz) % 4) * 0.4, 0);
            const hs = 0.75 + ((k + rx * 2 + rz * 3) & 3) * 0.14;
            dummy.scale.set(1, hs, 1);
            dummy.updateMatrix();
            stalkIM.setMatrixAt(si, dummy.matrix);
            color.setHex((rx + rz) % 2 === 0 ? 0x82A640 : 0x6F9435);
            stalkIM.setColorAt(si++, color);
          }
        }
      });
      stalkIM.instanceMatrix.needsUpdate = true;
      stalkIM.instanceColor.needsUpdate = true;
      worldGroup.add(stalkIM);
    }

    // Instanced Gold Ore Mines
    if (goldPositions.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(0.58, 0);
      const rockMat = new THREE.MeshStandardMaterial({ color: P.andesite, roughness: 0.82, metalness: 0.15, flatShading: true });
      rockIM = new THREE.InstancedMesh(rockGeo, rockMat, goldPositions.length * 2);
      rockIM.castShadow = !KON.LOW_GFX;

      const veinGeo = new THREE.OctahedronGeometry(0.24, 0);
      const veinMat = new THREE.MeshStandardMaterial({ color: P.goldBright, roughness: 0.25, metalness: 0.88, flatShading: true });
      veinIM = new THREE.InstancedMesh(veinGeo, veinMat, goldPositions.length * 3);

      let ri = 0, vi = 0;
      goldPositions.forEach((wp, k) => {
        goldInstMap.set(wp.gx + ',' + wp.gz, { rockStart: ri, veinStart: vi });
        for (let r = 0; r < 2; r++) {
          dummy.position.set(wp.x + (r === 0 ? -0.22 : 0.28), wp.y + (r === 0 ? 0.42 : 0.28), wp.z + (r === 0 ? 0.1 : -0.24));
          dummy.rotation.set(k * 0.5, r * 1.1, k * 0.3);
          const sc = r === 0 ? 1.05 : 0.72;
          dummy.scale.set(sc, sc * 0.85, sc);
          dummy.updateMatrix();
          rockIM.setMatrixAt(ri++, dummy.matrix);
        }
        for (let v = 0; v < 3; v++) {
          dummy.position.set(wp.x + (v - 1) * 0.32, wp.y + 0.45 + (v % 2) * 0.18, wp.z + (v === 1 ? 0.28 : -0.18));
          dummy.rotation.set(v, k, 0.5);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          veinIM.setMatrixAt(vi++, dummy.matrix);
        }
      });
      rockIM.instanceMatrix.needsUpdate = true;
      veinIM.instanceMatrix.needsUpdate = true;
      worldGroup.add(rockIM, veinIM);
    }

    // Spawn 3D Wild Animal meshes (rusa & banteng)
    S.data.animals.forEach(a => {
      if (!a.alive) return;
      const am = M.createAnimalMesh(a.type);
      am.position.set(a.x, S.getHeightAt(a.x, a.z), a.z);
      am.rotation.y = a.rotY;
      am.userData.entityKind = 'animal';
      am.userData.entityId = a.id;
      worldGroup.add(am);
      animalMeshes.set(a.id, am);
    });

    // Distant volcanic silhouettes far beyond the surrounding ocean
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x3A4A36, roughness: 0.96, flatShading: true });
    [
      [-98, -88, 38, 26], [92, -96, 42, 30], [104, 38, 32, 20],
      [-104, 42, 34, 19], [14, -104, 32, 24], [16, 104, 30, 18]
    ].forEach(([hx, hz, r, h]) => {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), hillMat);
      hill.position.set(hx, h * 0.4 - 1.5, hz);
      worldGroup.add(hill);
    });
  }

  function buildRainSystem() {
    const count = KON.LOW_GFX ? 280 : 620;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 108;
      positions[i * 3 + 1] = Math.random() * 30;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 108;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xA8C8E8, size: 0.24, transparent: true, opacity: 0.72, depthWrite: false });
    rainPoints = new THREE.Points(geo, mat);
    rainPoints.visible = false;
    scene.add(rainPoints);
  }

  function buildTacticalCursor() {
    tacticalCursor = new THREE.Group();
    const arcMat = new THREE.MeshBasicMaterial({ color: P.goldBright, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 4; i++) {
      const arcGeo = new THREE.RingGeometry(0.66, 0.78, 8, 1, i * (Math.PI / 2) + 0.18, Math.PI / 2 - 0.36);
      arcGeo.rotateX(-Math.PI / 2);
      tacticalCursor.add(new THREE.Mesh(arcGeo, arcMat));
    }
    const dotGeo = new THREE.CircleGeometry(0.11, 12);
    dotGeo.rotateX(-Math.PI / 2);
    const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0xFFF2C6, transparent: true, opacity: 0.9, depthWrite: false }));
    dot.position.y = 0.01;
    tacticalCursor.add(dot);
    tacticalCursor.visible = false;
    scene.add(tacticalCursor);

    const pingGeo = new THREE.RingGeometry(0.32, 0.48, 22);
    pingGeo.rotateX(-Math.PI / 2);
    cmdPing = new THREE.Mesh(pingGeo, new THREE.MeshBasicMaterial({ color: 0x7FE07F, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    cmdPing.visible = false;
    scene.add(cmdPing);

    // Pulsing 3D war-alert marker shown at S.data.lastBattle
    battleMarker = new THREE.Group();
    const bmOuterGeo = new THREE.RingGeometry(1.5, 2.05, 28);
    bmOuterGeo.rotateX(-Math.PI / 2);
    const bmOuter = new THREE.Mesh(bmOuterGeo, new THREE.MeshBasicMaterial({ color: 0xFF4B3A, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    const bmInnerGeo = new THREE.RingGeometry(0.45, 0.72, 20);
    bmInnerGeo.rotateX(-Math.PI / 2);
    const bmInner = new THREE.Mesh(bmInnerGeo, new THREE.MeshBasicMaterial({ color: 0xFFD966, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
    battleMarker.add(bmOuter);
    battleMarker.add(bmInner);
    battleMarker.userData.outer = bmOuter;
    battleMarker.userData.inner = bmInner;
    battleMarker.visible = false;
    scene.add(battleMarker);
  }

  function showCursorAt(x, z) {
    if (!tacticalCursor) return;
    tacticalCursor.position.set(x, S.getHeightAt(x, z) + 0.12, z);
    tacticalCursor.visible = true;
    cursorPulse = 0.32;
  }

  function showCommandPing(x, z, isAttack) {
    if (!cmdPing) return;
    cmdPing.position.set(x, S.getHeightAt(x, z) + 0.14, z);
    cmdPing.material.color.setHex(isAttack ? 0xEE5C46 : 0x7CE682);
    cmdPing.scale.set(0.5, 0.5, 0.5);
    cmdPing.material.opacity = 0.95;
    cmdPing.visible = true;
    cmdPingTimer = 0.55;
  }

  const ENV_KEYS = [
    // t (sec), bg, sunCol, sunInt, skyCol, gndCol, hemiInt, moonInt, exp, fogDens, ovCenter(r,g,b,a), ovEdge(r,g,b,a), torch
    { t: 0,   bg: 0xEEF3F6, sun: 0xFFE7B8, sunI: 1.85, sky: 0xF4F9FD, gnd: 0x7A6648, hemiI: 0.84, moonI: 0.00, exp: 1.12, fog: 0.0112, oc: [255, 255, 255, 0.00], oe: [16, 10, 6, 0.30], torch: 0.0 },
    { t: 112, bg: 0xEEF3F6, sun: 0xFFE7B8, sunI: 1.85, sky: 0xF4F9FD, gnd: 0x7A6648, hemiI: 0.84, moonI: 0.00, exp: 1.12, fog: 0.0112, oc: [255, 255, 255, 0.00], oe: [16, 10, 6, 0.30], torch: 0.0 },
    // Sore (120..135s): golden warm dusk transition
    { t: 127, bg: 0xF0C39A, sun: 0xFF9F5A, sunI: 1.25, sky: 0xFFD0A2, gnd: 0x6E4A36, hemiI: 0.66, moonI: 0.14, exp: 1.05, fog: 0.0128, oc: [255, 148, 72, 0.08], oe: [120, 44, 18, 0.38], torch: 1.15 },
    // Malam (135..165s): calm moonlit night
    { t: 141, bg: 0x222E40, sun: 0x7090C8, sunI: 0.14, sky: 0x5E78AA, gnd: 0x1E1C26, hemiI: 0.42, moonI: 0.84, exp: 0.98, fog: 0.0140, oc: [16, 26, 48, 0.08], oe: [8, 12, 24, 0.56], torch: 2.80 },
    { t: 162, bg: 0x222E40, sun: 0x7090C8, sunI: 0.14, sky: 0x5E78AA, gnd: 0x1E1C26, hemiI: 0.42, moonI: 0.84, exp: 0.98, fog: 0.0140, oc: [16, 26, 48, 0.08], oe: [8, 12, 24, 0.56], torch: 2.80 },
    // Pagi (165..180s): cool-rosy sunrise transition back to Siang
    { t: 173, bg: 0xF0D6CB, sun: 0xFFC79B, sunI: 1.28, sky: 0xFDE2D4, gnd: 0x6C564C, hemiI: 0.68, moonI: 0.12, exp: 1.06, fog: 0.0124, oc: [255, 206, 152, 0.08], oe: [108, 76, 118, 0.28], torch: 0.80 },
    { t: 180, bg: 0xEEF3F6, sun: 0xFFE7B8, sunI: 1.85, sky: 0xF4F9FD, gnd: 0x7A6648, hemiI: 0.84, moonI: 0.00, exp: 1.12, fog: 0.0112, oc: [255, 255, 255, 0.00], oe: [16, 10, 6, 0.30], torch: 0.0 }
  ];

  function lerpNum(a, b, k) { return a + (b - a) * k; }
  function smoothstep01(x) { return x * x * (3 - 2 * x); }

  function applyEnvironment(skipFogRedraw) {
    const t = ((envCycleSec % 180) + 180) % 180;
    let phase = 'siang';
    if (t >= 120 && t < 135) phase = 'sore';
    else if (t >= 135 && t < 165) phase = 'malam';
    else if (t >= 165) phase = 'pagi';
    S.data.env.time = phase;

    const isNight = phase === 'malam';
    const isRain = S.data.env.weather === 'hujan';
    document.body.classList.toggle('mode-rain', isRain);
    document.body.classList.toggle('mode-night', isNight);
    document.body.classList.toggle('mode-dusk', phase === 'sore');
    document.body.classList.toggle('mode-dawn', phase === 'pagi');

    // Find surrounding keyframes for smooth continuous lighting transition
    let k0 = ENV_KEYS[0], k1 = ENV_KEYS[ENV_KEYS.length - 1];
    for (let i = 0; i < ENV_KEYS.length - 1; i++) {
      if (t >= ENV_KEYS[i].t && t <= ENV_KEYS[i + 1].t) {
        k0 = ENV_KEYS[i];
        k1 = ENV_KEYS[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, k1.t - k0.t);
    const u = smoothstep01(Math.max(0, Math.min(1, (t - k0.t) / span)));

    _envBgCol.setHex(k0.bg).lerp(_envTmpCol.setHex(k1.bg), u);
    let sunI = lerpNum(k0.sunI, k1.sunI, u);
    let hemiI = lerpNum(k0.hemiI, k1.hemiI, u);
    let moonI = lerpNum(k0.moonI, k1.moonI, u);
    let exp = lerpNum(k0.exp, k1.exp, u);
    let fogD = lerpNum(k0.fog, k1.fog, u);
    let torchI = lerpNum(k0.torch, k1.torch, u);

    _envSunCol.setHex(k0.sun).lerp(_envTmpCol.setHex(k1.sun), u);
    _envHemiSkyCol.setHex(k0.sky).lerp(_envTmpCol.setHex(k1.sky), u);
    _envHemiGndCol.setHex(k0.gnd).lerp(_envTmpCol.setHex(k1.gnd), u);

    // Smoothly blend rain atmosphere when active
    if (rainBlend > 0.005) {
      const targetRainBg = isNight ? _envRainNightBg : _envRainBg;
      _envBgCol.lerp(targetRainBg, rainBlend);
      _envSunCol.lerp(_envRainSun, rainBlend * 0.85);
      _envHemiSkyCol.lerp(_envRainSky, rainBlend * 0.75);
      _envHemiGndCol.lerp(_envRainGnd, rainBlend * 0.75);
      sunI = lerpNum(sunI, isNight ? 0.06 : 0.72, rainBlend);
      hemiI = lerpNum(hemiI, isNight ? 0.34 : 0.68, rainBlend);
      moonI = lerpNum(moonI, isNight ? 0.60 : 0.0, rainBlend);
      exp = lerpNum(exp, isNight ? 0.95 : 0.98, rainBlend);
      fogD = lerpNum(fogD, isNight ? 0.019 : 0.0168, rainBlend);
      torchI = Math.max(torchI, 0.7 * rainBlend);
    }

    scene.background.copy(_envBgCol);
    scene.fog.color.copy(_envBgCol);
    scene.fog.density = fogD;
    sunLight.color.copy(_envSunCol);
    sunLight.intensity = sunI;
    hemiLight.color.copy(_envHemiSkyCol);
    hemiLight.groundColor.copy(_envHemiGndCol);
    hemiLight.intensity = hemiI;
    moonLight.intensity = moonI;
    renderer.toneMappingExposure = exp;

    if (edgeMistMat) edgeMistMat.color.copy(_envBgCol);
    if (outerMistMat) outerMistMat.color.copy(_envBgCol);

    // Smooth CSS vignette tint overlay matching lighting phase
    const ov = document.getElementById('atmosphere-overlay');
    if (ov) {
      const cr = Math.round(lerpNum(k0.oc[0], k1.oc[0], u));
      const cg = Math.round(lerpNum(k0.oc[1], k1.oc[1], u));
      const cb = Math.round(lerpNum(k0.oc[2], k1.oc[2], u));
      const ca = lerpNum(k0.oc[3], k1.oc[3], u).toFixed(3);
      const er = Math.round(lerpNum(k0.oe[0], k1.oe[0], u));
      const eg = Math.round(lerpNum(k0.oe[1], k1.oe[1], u));
      const eb = Math.round(lerpNum(k0.oe[2], k1.oe[2], u));
      const ea = lerpNum(k0.oe[3], k1.oe[3], u).toFixed(3);
      ov.style.background = `radial-gradient(circle at center, rgba(${cr},${cg},${cb},${ca}) 44%, rgba(${er},${eg},${eb},${ea}) 100%)`;
    }

    rainPoints.visible = rainBlend > 0.08;
    const terrainTiles = worldGroup.getObjectByName('terrainTiles');
    if (terrainTiles) {
      terrainTiles.material.roughness = lerpNum(0.88, 0.38, rainBlend);
      terrainTiles.material.metalness = lerpNum(0.04, 0.16, rainBlend);
    }
    const torchesOn = torchI > 0.12;
    for (let i = 0; i < torchRefs.length; i++) {
      torchRefs[i].torchLight.intensity = torchI;
      torchRefs[i].flame.visible = torchesOn;
    }

    if (!skipFogRedraw || isNight !== lastFogNightFlag || phase !== lastEnvApplyPhase) {
      lastFogNightFlag = isNight;
      lastEnvApplyPhase = phase;
      updateFogVisuals();
    }
  }

  function registerTorches(mesh) {
    if (!mesh.userData.torches) return;
    mesh.userData.torches.forEach(t => {
      torchRefs.push({ buildingId: mesh.userData.entityId, torchLight: t.userData.torchLight, flame: t.userData.flame, phase: Math.random() * Math.PI * 2 });
    });
  }

  function unregisterTorchesForBuilding(id) {
    torchRefs = torchRefs.filter(t => t.buildingId !== id);
  }

  function spawnRubbleForBuilding(b) {
    removeRubbleForBuilding(b.id);
    if (!M.createRubbleGroup) return;
    const rubble = M.createRubbleGroup(b.footprint || 1);
    const by = b.type === 'jembatan' ? 0.08 : S.getHeightAt(b.x, b.z);
    rubble.position.set(b.x, by, b.z);
    rubble.rotation.y = (b.rot || 0) * (Math.PI / 2);
    rubble.userData.entityKind = 'building';
    rubble.userData.entityId = b.id;
    worldGroup.add(rubble);
    constructionMeshes.set(b.id, rubble);
  }

  function removeRubbleForBuilding(bId) {
    const oldR = constructionMeshes.get(bId);
    if (oldR) {
      worldGroup.remove(oldR);
      constructionMeshes.delete(bId);
    }
  }

  function spawnBuildingMesh(b) {
    const mesh = M.createBuildingMesh(b.type, b.owner, b.level);
    const by = b.type === 'jembatan' ? 0.08 : S.getHeightAt(b.x, b.z);
    mesh.position.set(b.x, by, b.z);
    mesh.rotation.y = (b.rot || 0) * (Math.PI / 2);
    mesh.userData.entityKind = 'building';
    mesh.userData.entityId = b.id;
    if (b.underConstruction) {
      const p = Math.max(0, Math.min(1, b.buildProgress || 0));
      mesh.scale.set(1, 0.08 + 0.92 * p, 1);
      mesh.position.y = by - (1 - p) * 0.45;
      if (mesh.userData.hpBar) mesh.userData.hpBar.visible = false;
      spawnRubbleForBuilding(b);
    }
    worldGroup.add(mesh);
    buildingMeshes.set(b.id, mesh);
    registerTorches(mesh);
    applyEnvironment();
  }

  function rebuildBuildingMesh(b) {
    const old = buildingMeshes.get(b.id);
    if (old) { unregisterTorchesForBuilding(b.id); worldGroup.remove(old); buildingMeshes.delete(b.id); }
    removeRubbleForBuilding(b.id);
    spawnBuildingMesh(b);
  }

  function spawnUnitMesh(u) {
    const wTier = S.getFactionTech(u.owner).senjata || 1;
    const mesh = M.createUnitMesh(u.type, u.owner, wTier);
    const uy = u.isAir ? 6.2 : (u.isWater ? 0.04 : S.getHeightAt(u.x, u.z));
    mesh.position.set(u.x, uy, u.z);
    mesh.userData.entityKind = 'unit';
    mesh.userData.entityId = u.id;
    mesh.userData.tier = wTier;
    worldGroup.add(mesh);
    unitMeshes.set(u.id, mesh);
  }

  function rebuildUnitMesh(u) {
    const old = unitMeshes.get(u.id);
    if (old) { worldGroup.remove(old); unitMeshes.delete(u.id); }
    spawnUnitMesh(u);
    updateSelectionRings();
  }

  function invalidateUnitPaths() {
    S.data.units.forEach(u => {
      u.path = [];
      u.pathTargetKey = '';
    });
  }

  function setBuildMode(type) {
    if (type) {
      const check = S.isBuildingUnlocked(type);
      if (!check.ok) {
        if (onToast) onToast(check.reason || 'Bangunan masih terkunci');
        return;
      }
    }
    S.data.buildMode = type || null;
    if (type && S.data.selectMode) {
      S.data.selectMode = false;
      controls.enabled = true;
      hideMarqueeBox();
    }
    if (ghostMesh) { scene.remove(ghostMesh); ghostMesh = null; ghostMat = null; ghostType = null; }
    gridLines.material.opacity = type ? 0.30 : 0.08;

    if (type) {
      // Remember selected workers so they immediately construct this building!
      const selWorkers = getSelectedPlayerUnits().filter(u => u.type === 'pekerja' && !u.inTransport && !u.inHospital && !u.inPalace);
      if (selWorkers.length > 0) {
        S.data.pendingBuilderIds = selWorkers.map(w => w.id);
      }
      ghostType = type;
      const preview = M.createBuildingMesh(type, S.data.playerFactionId, S.getBuildingTier(type));
      ghostMat = new THREE.MeshStandardMaterial({ color: 0x62C96B, transparent: true, opacity: 0.48, roughness: 0.5 });
      preview.traverse(child => {
        if (child.isMesh && !child.userData.isTorch) { child.material = ghostMat; child.castShadow = false; }
      });
      preview.userData.torches = [];
      scene.add(preview);
      ghostMesh = preview;
      updateGhostAt(S.data.ghostTile.gx, S.data.ghostTile.gz);
      if (type === 'dermaga' && onToast) onToast('Letakkan Dermaga di tepi sungai!');
    } else {
      S.data.pendingBuilderIds = [];
    }
    if (onUiSync) onUiSync();
  }

  function rotateBuild() {
    S.data.buildRot = S.data.buildRot ? 0 : 1;
    if (ghostMesh) ghostMesh.rotation.y = S.data.buildRot * (Math.PI / 2);
    if (KON.Audio) KON.Audio.play('click');
    haptic(10);
    if (onToast) onToast(S.data.buildRot === 0 ? 'Arah: Timur–Barat' : 'Arah: Utara–Selatan');
    if (onUiSync) onUiSync();
  }

  function updateGhostAt(gx, gz) {
    if (!ghostMesh || !ghostType) return;
    const fp = C.BUILDINGS[ghostType].footprint || 1;
    const clampedX = Math.max(0, Math.min(C.GRID_SIZE - fp, gx));
    const clampedZ = Math.max(0, Math.min(C.GRID_SIZE - fp, gz));
    const valid = S.canPlaceBuilding(ghostType, clampedX, clampedZ);
    S.data.ghostTile = { gx: clampedX, gz: clampedZ, valid };
    const wc = C.gridToWorld(clampedX, clampedZ);
    const wx = wc.x + (fp - 1) * C.TILE_SIZE * 0.5;
    const wz = wc.z + (fp - 1) * C.TILE_SIZE * 0.5;
    ghostMesh.position.set(wx, S.getHeightAt(wx, wz) + 0.05, wz);
    ghostMesh.rotation.y = (ghostType === 'tembok' || ghostType === 'gerbang') ? (S.data.buildRot || 0) * (Math.PI / 2) : 0;
    ghostMat.color.setHex(valid ? 0x62C96B : 0xD95745);
  }

  function confirmBuild() {
    if (!S.data.started || S.data.gameOver || S.data.victory) return false;
    const type = S.data.buildMode;
    if (!type) return false;
    const def = C.BUILDINGS[type];
    const { gx, gz, valid } = S.data.ghostTile;
    if (!valid) {
      const hint = type === 'dermaga'
        ? 'Dermaga harus di tepi sungai/laut!'
        : type === 'jembatan'
          ? 'Jembatan harus dibangun di atas sungai/rawa!'
          : 'Lokasi terhalang! Pilih tanah kosong.';
      if (onToast) onToast(hint);
      return false;
    }
    if (!S.canAfford(def.cost)) {
      if (onToast) onToast('Sumber daya tidak cukup untuk ' + def.name);
      return false;
    }
    const rot = (type === 'tembok' || type === 'gerbang' || type === 'jembatan') ? (S.data.buildRot || 0) : 0;
    S.spend(def.cost);
    KON.Network.emit('build_place', { playerId: S.data.playerFactionId, buildingType: type, gx, gz, rot, tier: S.getBuildingTier(type) });
    haptic(25);
    if (type !== 'tembok' && type !== 'jembatan') setBuildMode(null);
    else updateGhostAt(rot === 0 ? gx + 1 : gx, rot === 1 ? gz + 1 : gz);
    if (onUiSync) onUiSync();
    return true;
  }

  function trainUnit(unitType, preferredBuildingId) {
    if (!S.data.started || S.data.gameOver || S.data.victory) return;
    const def = C.UNITS[unitType];
    if (!def) return;
    const unlock = S.isUnitUnlocked(unitType);
    if (!unlock.ok) {
      if (onToast) onToast(def.name + ' terkunci — ' + unlock.reason + '!');
      return;
    }
    const pid = S.data.playerFactionId;
    const pop = S.getPopulation(pid);
    if (pop.used + (pop.queued || 0) >= pop.cap) {
      if (onToast) onToast('Populasi penuh (termasuk antrian)! Bangun Rumah dulu.');
      return;
    }
    if (!S.canAfford(def.cost)) {
      if (onToast) onToast('Sumber daya tidak cukup untuk ' + def.name);
      return;
    }
    const spawnBuilding =
      (preferredBuildingId && S.data.buildings.find(b => b.id === preferredBuildingId && b.owner === pid && b.hp > 0)) ||
      S.data.buildings.find(b => b.owner === pid && b.type === def.spawnAt && b.hp > 0) ||
      (!def.isWater ? S.data.buildings.find(b => b.owner === pid && b.type === 'pendopo' && b.hp > 0) : null);
    if (!spawnBuilding) {
      if (onToast) onToast('Bangun ' + C.BUILDINGS[def.spawnAt].name + (def.isWater ? ' di tepi sungai!' : ' dulu!'));
      return;
    }
    if (spawnBuilding.underConstruction) {
      if (onToast) onToast(C.BUILDINGS[spawnBuilding.type].name + ' masih dibangun pekerja!');
      return;
    }
    S.spend(def.cost);
    if (S.data.cheats && S.data.cheats.instant) {
      KON.Network.emit('spawn_unit', { playerId: pid, unitType, buildingId: spawnBuilding.id });
    } else {
      if (!spawnBuilding.trainQueue) spawnBuilding.trainQueue = [];
      spawnBuilding.trainQueue.push({
        unitType,
        elapsed: 0,
        duration: def.trainTime || 5.0
      });
      if (KON.Audio) KON.Audio.play('click');
    }
    haptic(16);
    if (onUiSync) onUiSync();
  }

  function demolishSelected() {
    if (!S.data.started || S.data.gameOver || S.data.victory) return;
    const pid = S.data.playerFactionId;
    // Dismiss selected player units
    const selUnits = getSelectedPlayerUnits();
    if (selUnits.length > 0) {
      selUnits.forEach(u => {
        u.hp = 0;
        FX.spawnCombatEffect('dust', { x: u.x, y: S.getHeightAt(u.x, u.z) + 0.4, z: u.z });
      });
      if (KON.Audio) KON.Audio.play('click');
      if (onToast) onToast(selUnits.length + ' unit dibubarkan — slot populasi bertambah!');
      S.data.selectedUnitIds = [];
      S.data.selection = null;
      if (onUiSync) onUiSync();
      return;
    }
    // Demolish selected player building
    if (S.data.selection && S.data.selection.kind === 'building') {
      const b = S.data.buildings.find(x => x.id === S.data.selection.id && x.owner === pid && x.hp > 0);
      if (b) {
        b.hp = 0;
        FX.spawnCombatEffect('explosion', { x: b.x, y: b.y + 0.5, z: b.z });
        if (KON.Audio) KON.Audio.play('cannon');
        if (onToast) onToast(C.BUILDINGS[b.type].name + ' dihancurkan!');
        S.data.selection = null;
        invalidateUnitPaths();
        if (onUiSync) onUiSync();
      }
    }
  }

  function upgradeTech(techId) {
    if (!S.data.started || S.data.gameOver || S.data.victory) return;
    const tech = C.TECHS[techId];
    if (!tech) return;
    const curLvl = S.data.factionTech[techId];
    if (curLvl >= 7) {
      if (onToast) onToast(tech.name + ' sudah maksimal (Lv.7)!');
      return;
    }
    if (S.data.techQueues && S.data.techQueues[techId]) {
      const rem = Math.ceil(S.data.techQueues[techId].duration - S.data.techQueues[techId].elapsed);
      if (onToast) onToast(`${tech.name} sedang di-upgrade (${rem}d lagi)...`);
      return;
    }
    const nextTier = tech.tiers[curLvl];
    if (!S.canAfford(nextTier.cost)) {
      if (onToast) onToast('Sumber daya belum cukup untuk ' + nextTier.label);
      return;
    }
    S.spend(nextTier.cost);
    if (S.data.cheats && S.data.cheats.instant) {
      KON.Network.emit('tech_upgraded', { factionId: S.data.playerFactionId, techId, level: nextTier.level, label: nextTier.label });
    } else {
      const duration = C.getUpgradeDuration(nextTier.level);
      S.data.techQueues[techId] = {
        techId,
        level: nextTier.level,
        label: nextTier.label,
        elapsed: 0,
        duration
      };
      if (KON.Audio) KON.Audio.play('click');
      if (onToast) onToast(`Upgrade ${tech.name} ke ${nextTier.label} (${duration}d)...`);
    }
    haptic(30);
    if (onUiSync) onUiSync();
  }

  function toggleAlliance(targetKid) {
    const pid = S.data.playerFactionId;
    if (!targetKid || targetKid === pid || !S.data.factions[targetKid]) return;
    const currentlyAllied = S.isAllied(pid, targetKid);
    S.setAlliance(pid, targetKid, !currentlyAllied);
    S.updateFogOfWar();
    updateFogVisuals();
    invalidateUnitPaths();
    if (KON.Audio) KON.Audio.play('select');
    if (onToast) onToast(!currentlyAllied
      ? 'Aliansi terjalin dengan ' + C.KINGDOMS[targetKid].name + '!'
      : 'Perang diumumkan terhadap ' + C.KINGDOMS[targetKid].name + '!');
    if (onUiSync) onUiSync();
  }

  function toggleTime() {
    S.data.env.time = S.data.env.time === 'siang' ? 'malam' : 'siang';
    applyEnvironment(); haptic(12);
    if (onToast) onToast(S.data.env.time === 'malam' ? 'Malam tiba — obor menyala' : 'Siang cerah — Nusantara');
    if (onUiSync) onUiSync();
  }

  function toggleWeather() {
    S.data.env.weather = S.data.env.weather === 'terik' ? 'hujan' : 'terik';
    applyEnvironment(); haptic(12);
    if (onToast) onToast(S.data.env.weather === 'hujan' ? 'Hujan turun — percikan air aktif' : 'Cuaca terik & kontras');
    if (onUiSync) onUiSync();
  }

  function triggerRaidWave() {
    if (!S.data.started || S.data.gameOver || S.data.victory) return;
    const hostiles = S.data.activeKingdomIds.filter(kid =>
      kid !== S.data.playerFactionId && !S.data.factions[kid].defeated && S.isHostile(kid, S.data.playerFactionId)
    );
    if (hostiles.length === 0) {
      if (onToast) onToast('Tidak ada musuh tersisa untuk menyerbu!');
      return;
    }
    S.data.waveCount++;
    const waveLevel = S.data.waveCount;
    const playerEra = Math.max(S.data.factionTech.istana, S.data.factionTech.senjata, S.data.factionTech.tembok);
    const diffCfg = (C.DIFFICULTIES && C.DIFFICULTIES[S.data.difficulty]) || { raidWaveMult: 1 };

    hostiles.forEach(kid => {
      const base = S.data.buildings.find(b => b.owner === kid && b.hp > 0);
      if (!base) return;
      const baseCnt = 1 + Math.floor(waveLevel * 0.65) + Math.floor((playerEra - 1) * 0.6);
      const count = Math.max(1, Math.min(8, Math.round(baseCnt * diffCfg.raidWaveMult)));
      const hpMult = 1 + (waveLevel - 1) * 0.1 + (playerEra - 1) * 0.14;
      const atkMult = 1 + (waveLevel - 1) * 0.08 + (playerEra - 1) * 0.1;
      const pool = waveLevel >= 3 ? ['tombak', 'pemanah', 'kavaleri'] : ['tombak', 'pemanah'];
      const hostileTargets = S.data.buildings.filter(b => b.hp > 0 && S.isHostile(b.owner, kid));
      const hostileOwners = [...new Set(hostileTargets.map(b => b.owner))];
      let chosenTarget = null;
      if (hostileOwners.length > 0) {
        const pickedOwner = hostileOwners[Math.floor(Math.random() * hostileOwners.length)];
        const ownerBuildings = hostileTargets.filter(b => b.owner === pickedOwner);
        chosenTarget = ownerBuildings.find(b => b.type === 'pendopo') || ownerBuildings[0];
      }
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const sx = base.x + Math.cos(ang) * 3.5;
        const sz = base.z + Math.sin(ang) * 3.5;
        const u = S.addUnit(pool[i % pool.length], sx, sz, kid);
        u.maxHp = Math.round(u.maxHp * hpMult);
        u.hp = u.maxHp;
        u.attack = Math.round(u.attack * atkMult);
        u.task = 'attack';
        if (chosenTarget) u.targetId = chosenTarget.id;
        spawnUnitMesh(u);
      }
    });

    combatMoodTimer = Math.max(combatMoodTimer, 9.0);
    isUnderAttack = true;
    if (KON.Audio) { KON.Audio.setMusicMood('battle'); KON.Audio.play('horn'); }
    if (onToast) onToast(`Gelombang #${waveLevel}: ${hostiles.length} kerajaan musuh bergerak!`);
    haptic(35);
    if (onUiSync) onUiSync();
  }

  function applyDamage(target, rawDmg, attackerOwner) {
    if (!target || target.hp <= 0) return;
    let dmg = rawDmg;
    if (target.owner === S.data.playerFactionId && !target.footprint) {
      dmg = Math.max(2, rawDmg * (1 - S.getPlayerArmor()));
    }
    target.hp -= dmg;
    target._lastAttacker = attackerOwner;
    if (target.owner === S.data.playerFactionId || attackerOwner === S.data.playerFactionId) {
      combatMoodTimer = 7.5;
      S.data.lastBattle = { x: target.x, z: target.z, timer: 8.5 };
    }
  }

  function dealSplashDamage(cx, cz, owner, radius, dmg) {
    for (let i = 0; i < S.data.units.length; i++) {
      const u = S.data.units[i];
      if (S.isHostile(u.owner, owner) && u.hp > 0 && Math.hypot(u.x - cx, u.z - cz) <= radius) {
        applyDamage(u, dmg * 0.72, owner);
      }
    }
    for (let i = 0; i < S.data.buildings.length; i++) {
      const b = S.data.buildings[i];
      if (S.isHostile(b.owner, owner) && b.hp > 0 && Math.hypot(b.x - cx, b.z - cz) <= radius + b.footprint) {
        applyDamage(b, dmg * 0.8, owner);
      }
    }
  }

  function bindNetworkEvents() {
    KON.Network.on('build_place', msg => {
      if (S.canPlaceBuilding(msg.buildingType, msg.gx, msg.gz)) {
        const b = S.addBuilding(msg.buildingType, msg.gx, msg.gz, msg.playerId || S.data.playerFactionId, msg.rot || 0);
        // Start as a construction site (rubble + scaffold) that workers must build!
        b.underConstruction = true;
        b.buildProgress = 0;
        b.buildTime = C.BUILDINGS[b.type].buildTime || 8;
        b.hp = Math.max(20, Math.round(b.maxHp * 0.12));
        spawnBuildingMesh(b);
        if (b.type === 'jembatan' && tilesIM) {
          const idx = b.gz * C.GRID_SIZE + b.gx;
          tilesIM.setColorAt(idx, new THREE.Color(0xA68156));
          tilesIM.instanceColor.needsUpdate = true;
        }
        invalidateUnitPaths();
        S.updateFogOfWar();
        updateFogVisuals();
        FX.spawnCombatEffect('build_dust', { x: b.x, y: b.y + 0.2, z: b.z });
        const ownerId = msg.playerId || S.data.playerFactionId;
        const isMine = ownerId === S.data.playerFactionId;
        // Prioritize ALL explicitly selected workers stored in pendingBuilderIds
        const assigned = [];
        if (isMine && S.data.pendingBuilderIds && S.data.pendingBuilderIds.length > 0) {
          S.data.pendingBuilderIds.forEach(wid => {
            const wu = S.data.units.find(x => x.id === wid && x.owner === ownerId && x.type === 'pekerja' && x.hp > 0 && !x.inTransport && !x.inHospital && !x.inPalace);
            if (wu) assigned.push(wu);
          });
          if (b.type !== 'tembok' && b.type !== 'jembatan') {
            S.data.pendingBuilderIds = [];
          }
        }
        // Fallback: auto-assign nearest available worker (prefer idle)
        if (assigned.length === 0) {
          let chosenWorker = null;
          let bestScore = Infinity;
          for (let wi = 0; wi < S.data.units.length; wi++) {
            const wu = S.data.units[wi];
            if (wu.owner !== ownerId || wu.type !== 'pekerja' || wu.hp <= 0 || wu.inTransport || wu.inHospital || wu.inPalace) continue;
            const d = Math.hypot(wu.x - b.x, wu.z - b.z);
            const idleBonus = wu.task === 'idle' ? -1000 : (wu.task === 'build' ? 500 : 0);
            if (d + idleBonus < bestScore) { bestScore = d + idleBonus; chosenWorker = wu; }
          }
          if (chosenWorker) assigned.push(chosenWorker);
        }
        assigned.forEach(wu => {
          wu.task = 'build';
          wu.buildTargetId = b.id;
          wu.huntAnimalId = null;
          wu.resourceTile = null;
          wu.hospitalTargetId = null;
          wu.palaceTargetId = null;
          wu.boardTargetId = null;
          wu.path = [];
        });
        if (isMine && KON.Audio) KON.Audio.play('build');
        if (isMine && onToast) {
          onToast(assigned.length > 0
            ? `${C.BUILDINGS[b.type].name}: ${assigned.length} pekerja menuju lokasi!`
            : `${C.BUILDINGS[b.type].name}: kirim pekerja untuk membangun!`);
        }
        if (onUiSync) onUiSync();
      }
    });

    KON.Network.on('spawn_unit', msg => {
      const pid = msg.playerId || S.data.playerFactionId;
      const src = S.data.buildings.find(b => b.id === msg.buildingId);
      const def = C.UNITS[msg.unitType];
      let sx = 0, sz = 0;
      if (def && def.isWater && src) {
        const wt = S.findAdjacentWaterTile(src.gx, src.gz);
        const wp = C.gridToWorld(wt.gx, wt.gz);
        sx = wp.x + (Math.random() - 0.5) * 0.6;
        sz = wp.z + (Math.random() - 0.5) * 0.6;
      } else if (src) {
        const ang = Math.random() * Math.PI * 2;
        sx = src.x + Math.cos(ang) * 2.8;
        sz = src.z + Math.sin(ang) * 2.8;
      }
      const u = S.addUnit(msg.unitType, sx, sz, pid);
      spawnUnitMesh(u);
      FX.spawnCombatEffect(u.isWater ? 'water_splash' : 'dust', { x: sx, y: S.getHeightAt(sx, sz) + 0.2, z: sz });
      if (u.type === 'pekerja') {
        if (src && src.type === 'pendopo' && src.rallyResource) {
          if (src.rallyResource.animalId) {
            u.huntAnimalId = src.rallyResource.animalId;
            u.task = 'hunt'; u.path = [];
          } else {
            u.resourceTile = Object.assign({}, src.rallyResource);
            u.task = 'gather'; u.path = [];
          }
        } else if (src && src.type === 'pendopo' && src.rallyX != null && src.rallyZ != null) {
          u.task = 'move';
          u.targetPos = { x: src.rallyX + (Math.random() - 0.5) * 1.2, z: src.rallyZ + (Math.random() - 0.5) * 1.2 };
          u.path = [];
        } else assignNearestResource(u);
      } else if (u.type === 'perahu_ikan') assignNearestFishSpot(u);
      else if (src && isMilitaryRallyBuilding(src.type) && src.rallyX != null && src.rallyZ != null) {
        u.task = 'move';
        u.targetPos = {
          x: src.rallyX + (Math.random() - 0.5) * 1.4,
          z: src.rallyZ + (Math.random() - 0.5) * 1.4
        };
        u.path = [];
      }
      if (pid === S.data.playerFactionId) {
        if (KON.Audio) KON.Audio.play('select');
        if (onToast) onToast(C.getUnitDisplayName(u.type, u.tier) + ' siap bertugas!');
      }
      if (onUiSync) onUiSync();
    });

    KON.Network.on('tech_upgraded', msg => {
      const fid = msg.factionId || S.data.playerFactionId;
      const isPlayer = fid === S.data.playerFactionId;
      const ft = S.getFactionTech(fid);
      ft[msg.techId] = msg.level;
      if (isPlayer) S.data.factionTech[msg.techId] = msg.level;

      // Upgrade & visually rebuild ALL owned buildings affected by tech!
      S.data.buildings.forEach(b => {
        if (b.owner !== fid) return;
        const isWallType = (b.type === 'tembok' || b.type === 'gerbang' || b.type === 'menara' || b.type === 'jembatan');
        const shouldRebuild =
          (msg.techId === 'tembok' && isWallType) ||
          (msg.techId === 'istana' && !isWallType) ||
          (msg.techId === 'senjata' && (b.type === 'barak' || b.type === 'menara'));
        if (shouldRebuild) {
          const newLvl = S.getBuildingTier(b.type, fid);
          b.level = newLvl;
          const mult = isWallType ? S.getWallHpMult(fid) : S.getIstanaHpMult(fid);
          const ratio = b.hp / b.maxHp;
          b.maxHp = Math.round(C.BUILDINGS[b.type].hp * mult);
          b.hp = Math.round(b.maxHp * ratio);
          rebuildBuildingMesh(b);
          if (isPlayer || S.isTileExplored(b.gx, b.gz)) {
            FX.spawnCombatEffect('upgrade_aura', { x: b.x, y: b.y + 0.3, z: b.z });
          }
        }
      });

      if (msg.techId === 'senjata') {
        const atkMult = S.getWeaponAtkMult(fid);
        const hpMult = S.getUnitHpMult(fid);
        S.data.units.forEach(u => {
          if (u.owner === fid) {
            const def = C.UNITS[u.type];
            const ratio = u.hp / u.maxHp;
            const baseHp = isPlayer ? def.hp : (def.enemyHp || def.hp);
            const baseAtk = isPlayer ? def.attack : (def.enemyAttack || def.attack);
            u.attack = Math.round(baseAtk * atkMult);
            u.maxHp = Math.round(baseHp * hpMult);
            u.hp = Math.min(u.maxHp, Math.round(u.maxHp * Math.max(ratio, 0.78)));
            u.tier = msg.level;
            if (u.type === 'tombak' && msg.level >= 4) u.range = msg.level >= 7 ? 9.4 : 7.8;
            else if (u.type === 'pemanah' && msg.level >= 4) u.range = msg.level >= 7 ? 13.0 : 11.4;
            else if (u.type === 'pelontar' && msg.level >= 4) { u.range = msg.level >= 7 ? 18.2 : msg.level >= 5 ? 16.5 : 14.8; if (msg.level >= 5) u.splashRadius = 3.5; }
            else if (u.type === 'tank_ringan' && msg.level >= 4) { u.range = msg.level >= 7 ? 15.6 : msg.level >= 5 ? 14.0 : 12.8; }
            else if (u.type === 'tank_berat' && msg.level >= 4) { u.range = msg.level >= 7 ? 19.6 : msg.level >= 5 ? 17.8 : 16.0; if (msg.level >= 5) u.splashRadius = 4.2; }
            if (u.type === 'kavaleri' && msg.level >= 5) u.speed = msg.level >= 7 ? 6.8 : 5.95;

            rebuildUnitMesh(u);
            if (u.inTransport || u.inHospital || u.inPalace) {
              const um = unitMeshes.get(u.id);
              if (um) um.visible = false;
            } else if (isPlayer) {
              FX.spawnCombatEffect('upgrade_aura', { x: u.x, y: S.getHeightAt(u.x, u.z) + 0.2, z: u.z });
            }
          }
        });
      }
      if (isPlayer) {
        if (KON.Audio) KON.Audio.play('build');
        if (onToast) {
          if (msg.techId === 'istana' && msg.level === 2) onToast('Kadipaten! Pabrik Tank (Pelontar) terbuka!');
          else if (msg.techId === 'istana' && msg.level === 5) onToast('Era Modern! Pangkalan Udara & 3 pesawat terbuka!');
          else if (msg.techId === 'istana' && msg.level === 6) onToast('Era Futuristik! Gedung Roket & 3 peluncur terbuka!');
          else if (msg.techId === 'istana' && msg.level === 7) onToast('Era Neo-Medis Lv.7! Dokter Tempur terbuka di Rumah Sakit!');
          else if (msg.techId === 'senjata' && msg.level === 4) onToast('Upgrade Lv.4! Prajurit bersenapan & Meriam!');
          else if (msg.techId === 'senjata' && msg.level === 5) onToast('Upgrade Lv.5! Kuda jadi Motor & Meriam jadi Tank!');
          else if (msg.techId === 'senjata' && msg.level === 6) onToast('Upgrade Lv.6! Senjata Roket & Plasma aktif!');
          else if (msg.techId === 'senjata' && msg.level === 7) onToast('Upgrade Lv.7! Senjata Plasma & Hoverbike aktif!');
          else onToast('Upgrade selesai: ' + C.TECHS[msg.techId].name + ' Lv.' + msg.level);
        }
      } else if (msg.level >= 3 && onToast) {
        onToast(`${C.KINGDOMS[fid].name} naik ke ${C.TECHS[msg.techId].name} Lv.${msg.level}!`);
      }
      if (onUiSync) onUiSync();
    });

    KON.Network.on('spawnCombatEffect', msg => {
      FX.spawnCombatEffect(msg.fxType, msg.startPos, msg.endPos);
    });
  }

  function assignNearestResource(worker, preferKind) {
    let best = null;
    let bestDist = Infinity;
    for (let z = 0; z < C.GRID_SIZE; z++) {
      for (let x = 0; x < C.GRID_SIZE; x++) {
        const t = S.data.grid[z][x];
        if ((t.terrain === 'forest' || t.terrain === 'paddy' || t.terrain === 'gold') && t.resourceAmount > 0) {
          const kind = t.terrain === 'forest' ? 'wood' : t.terrain === 'paddy' ? 'food' : 'gold';
          if (preferKind && kind !== preferKind) continue;
          const wp = C.gridToWorld(x, z);
          const d = Math.hypot(wp.x - worker.x, wp.z - worker.z);
          if (d < bestDist) {
            bestDist = d;
            best = { gx: x, gz: z, kind };
          }
        }
      }
    }
    if (!best && preferKind) {
      // Fallback to any remaining resource if preferred kind ran out
      return assignNearestResource(worker, null);
    }
    if (best) {
      worker.resourceTile = best;
      worker.huntAnimalId = null;
      worker.task = 'gather';
      worker.path = [];
    } else {
      worker.resourceTile = null;
      worker.task = 'idle';
    }
  }

  function assignNearestFishSpot(boat) {
    if (!S.data.fishSpots || S.data.fishSpots.length === 0) return;
    let best = null;
    let bestDist = Infinity;
    S.data.fishSpots.forEach(fs => {
      const wp = C.gridToWorld(fs.gx, fs.gz);
      const d = Math.hypot(wp.x - boat.x, wp.z - boat.z);
      if (d < bestDist) { bestDist = d; best = { gx: fs.gx, gz: fs.gz, kind: 'food' }; }
    });
    if (best) { boat.resourceTile = best; boat.task = 'gather'; boat.path = []; }
  }

  function findNearestDock(x, z, owner) {
    let best = null;
    let bestDist = Infinity;
    S.data.buildings.forEach(b => {
      if (b.owner === owner && b.type === 'dermaga' && b.hp > 0) {
        const d = Math.hypot(b.x - x, b.z - z);
        if (d < bestDist) { bestDist = d; best = b; }
      }
    });
    return best || S.data.buildings.find(b => b.owner === owner && b.type === 'pendopo' && b.hp > 0);
  }

  function toggleSelectMode() {
    S.data.selectMode = !S.data.selectMode;
    if (S.data.selectMode) {
      if (S.data.buildMode) setBuildMode(null);
      if (onToast) onToast('Mode Seleksi aktif — seret untuk memilih banyak unit');
    } else {
      isBoxSelecting = false;
      hideMarqueeBox();
      if (onToast) onToast('Mode Kamera aktif');
    }
    controls.enabled = !S.data.selectMode;
    haptic(12);
    if (onUiSync) onUiSync();
  }

  function selectAllArmy() {
    const pid = S.data.playerFactionId;
    const combatUnits = S.data.units.filter(u =>
      u.owner === pid && u.hp > 0 && !u.inTransport && !u.inHospital && !u.inPalace &&
      u.type !== 'pekerja' && u.type !== 'perahu_ikan' && !u.isTransport
    );
    const list = combatUnits.length > 0
      ? combatUnits
      : S.data.units.filter(u => u.owner === pid && u.hp > 0 && !u.inTransport && !u.inHospital && !u.inPalace);
    if (list.length === 0) {
      if (onToast) onToast('Belum ada pasukan tersedia');
      return;
    }
    S.data.selectedUnitIds = list.map(u => u.id);
    S.data.selection = list.length === 1 ? { kind: 'unit', id: list[0].id } : null;
    updateSelectionRings();
    showCursorAt(list[0].x, list[0].z);
    if (KON.Audio) KON.Audio.playVoiceAck();
    if (onToast) onToast(list.length + ' pasukan dipilih');
    haptic(20);
    if (onUiSync) onUiSync();
  }

  function hideMarqueeBox() {
    if (boxEl) boxEl.classList.add('hidden');
  }

  function getUnitsInsideScreenBox(x1, y1, x2, y2) {
    const pid = S.data.playerFactionId;
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    const rect = renderer.domElement.getBoundingClientRect();
    const matched = [];
    for (let i = 0; i < S.data.units.length; i++) {
      const u = S.data.units[i];
      if (u.owner !== pid || u.hp <= 0 || u.inTransport || u.inHospital || u.inPalace) continue;
      projVec.set(u.x, (u.isWater ? 0.3 : S.getHeightAt(u.x, u.z)) + 0.85, u.z).project(camera);
      if (projVec.z < -1 || projVec.z > 1) continue;
      const sx = rect.left + (projVec.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-projVec.y * 0.5 + 0.5) * rect.height;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) matched.push(u.id);
    }
    return matched;
  }

  function updateMarqueeVisual() {
    if (!boxEl) return;
    boxEl.style.left = Math.min(boxStart.x, boxCurrent.x) + 'px';
    boxEl.style.top = Math.min(boxStart.y, boxCurrent.y) + 'px';
    boxEl.style.width = Math.abs(boxCurrent.x - boxStart.x) + 'px';
    boxEl.style.height = Math.abs(boxCurrent.y - boxStart.y) + 'px';
    boxEl.classList.remove('hidden');
    const ids = getUnitsInsideScreenBox(boxStart.x, boxStart.y, boxCurrent.x, boxCurrent.y);
    if (boxCountEl) boxCountEl.textContent = ids.length;
    S.data.selectedUnitIds = ids;
    S.data.selection = ids.length === 1 ? { kind: 'unit', id: ids[0] } : null;
    updateSelectionRings();
  }

  function bindInput(dom) {
    dom.addEventListener('pointerdown', e => {
      pointerDownPos.x = e.clientX;
      pointerDownPos.y = e.clientY;
      pointerDownPos.time = performance.now();
      if (S.data.started && !S.data.gameOver && !S.data.victory && !S.data.buildMode && (S.data.selectMode || (e.pointerType === 'mouse' && e.shiftKey))) {
        isBoxSelecting = true;
        boxStart.x = e.clientX; boxStart.y = e.clientY;
        boxCurrent.x = e.clientX; boxCurrent.y = e.clientY;
        controls.enabled = false;
      }
    });

    dom.addEventListener('pointermove', e => {
      if (isBoxSelecting) {
        boxCurrent.x = e.clientX; boxCurrent.y = e.clientY;
        if (Math.hypot(boxCurrent.x - boxStart.x, boxCurrent.y - boxStart.y) > 8) updateMarqueeVisual();
        return;
      }
      if (e.pointerType === 'mouse' && !S.data.buildMode && tacticalCursor && S.data.started) {
        const rect = dom.getBoundingClientRect();
        const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        const hit = raycaster.intersectObject(groundPlane);
        if (hit.length > 0) {
          tacticalCursor.position.set(hit[0].point.x, S.getHeightAt(hit[0].point.x, hit[0].point.z) + 0.12, hit[0].point.z);
          tacticalCursor.visible = true;
        }
      }
    });

    dom.addEventListener('pointerup', e => {
      if (isBoxSelecting) {
        isBoxSelecting = false;
        const dragDist = Math.hypot(e.clientX - boxStart.x, e.clientY - boxStart.y);
        hideMarqueeBox();
        if (!S.data.selectMode) controls.enabled = true;
        if (dragDist >= 12) {
          const ids = getUnitsInsideScreenBox(boxStart.x, boxStart.y, e.clientX, e.clientY);
          S.data.selectedUnitIds = ids;
          S.data.selection = ids.length === 1 ? { kind: 'unit', id: ids[0] } : null;
          updateSelectionRings();
          if (ids.length > 0) {
            if (KON.Audio) KON.Audio.play('select');
            if (onToast) onToast(ids.length + ' unit dipilih!');
            haptic(20);
            if (S.data.selectMode) { S.data.selectMode = false; controls.enabled = true; }
          } else {
            if (onToast) onToast('Tidak ada unit di dalam kotak');
          }
          if (onUiSync) onUiSync();
          return;
        }
      }
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist < 10 && (performance.now() - pointerDownPos.time) < 360) handleTap(e.clientX, e.clientY);
    });

    dom.addEventListener('pointercancel', () => {
      isBoxSelecting = false;
      hideMarqueeBox();
      if (!S.data.selectMode) controls.enabled = true;
    });
  }

  function getSelectedPlayerUnits() {
    const pid = S.data.playerFactionId;
    if (S.data.selectedUnitIds.length > 0) {
      return S.data.units.filter(u => u.owner === pid && u.hp > 0 && S.data.selectedUnitIds.includes(u.id));
    }
    if (S.data.selection && S.data.selection.kind === 'unit') {
      const u = S.data.units.find(x => x.id === S.data.selection.id && x.owner === pid && x.hp > 0);
      return u ? [u] : [];
    }
    return [];
  }

  function tradeResource(tradeId) {
    const t = C.MARKET_TRADES.find(x => x.id === tradeId);
    if (!t) return;
    tradeResourceCustom(t.from, t.to, t.fromAmt);
  }

  function tradeResourceCustom(from, to, rawAmt) {
    const amt = Math.max(0, Math.floor(Number(rawAmt) || 0));
    const names = { wood: 'Kayu', food: 'Pangan', gold: 'Emas' };
    if (!from || !to || from === to) {
      if (onToast) onToast('Pilih dua jenis sumber daya yang berbeda!');
      return false;
    }
    if (S.hasUnlimitedRes()) {
      if (onToast) onToast('Sumber daya Anda sedang tak terbatas (∞)!');
      return true;
    }
    if (amt <= 0) {
      if (onToast) onToast('Masukkan jumlah yang lebih dari 0!');
      return false;
    }
    if ((S.data.resources[from] || 0) < amt) {
      if (onToast) onToast(`${names[from]} tidak cukup! Tersedia ${Math.floor(S.data.resources[from] || 0)}`);
      return false;
    }
    const outAmt = C.calcMarketOutput(from, to, amt);
    S.data.resources[from] -= amt;
    S.data.resources[to] = (S.data.resources[to] || 0) + outAmt;
    if (KON.Audio) KON.Audio.play('select');
    if (onToast) onToast(`Tukar ${amt} ${names[from]} → +${outAmt} ${names[to]}!`);
    haptic(14);
    if (onUiSync) onUiSync();
    return true;
  }

  function flushInstantQueues() {
    // Complete all player training queues immediately
    S.data.buildings.forEach(b => {
      if (b.hp <= 0 || !b.trainQueue || !b.trainQueue.length) return;
      if (b.owner !== S.data.playerFactionId) return;
      const pending = b.trainQueue.slice();
      b.trainQueue.length = 0;
      pending.forEach(q => {
        KON.Network.emit('spawn_unit', { playerId: b.owner, unitType: q.unitType, buildingId: b.id });
      });
    });
    // Complete all in-progress tech upgrades immediately
    const keys = Object.keys(S.data.techQueues || {});
    keys.forEach(tid => {
      const tq = S.data.techQueues[tid];
      delete S.data.techQueues[tid];
      if (tq) {
        KON.Network.emit('tech_upgraded', {
          factionId: S.data.playerFactionId,
          techId: tid,
          level: tq.level,
          label: tq.label
        });
      }
    });
  }

  function applyCheatCode(rawText) {
    const code = String(rawText || '').trim().toLowerCase();
    if (!code) return { ok: false, message: 'Ketik: daging, kayu, emas, kesuwen, melek, pintar, sugih, kaya, normal' };
    if (code === 'daging' || code === 'pangan') {
      S.data.resources.food = (S.data.resources.food || 0) + 1000;
      if (KON.Audio) KON.Audio.play('build');
      if (onToast) onToast('Cheat aktif: +1000 Daging / Pangan!');
      haptic(25);
      if (onUiSync) onUiSync();
      return { ok: true, message: '+1000 Daging ditambahkan!' };
    }
    if (code === 'kayu') {
      S.data.resources.wood = (S.data.resources.wood || 0) + 1000;
      if (KON.Audio) KON.Audio.play('build');
      if (onToast) onToast('Cheat aktif: +1000 Kayu!');
      haptic(25);
      if (onUiSync) onUiSync();
      return { ok: true, message: '+1000 Kayu ditambahkan!' };
    }
    if (code === 'emas') {
      S.data.resources.gold = (S.data.resources.gold || 0) + 1000;
      if (KON.Audio) KON.Audio.play('build');
      if (onToast) onToast('Cheat aktif: +1000 Emas!');
      haptic(25);
      if (onUiSync) onUiSync();
      return { ok: true, message: '+1000 Emas ditambahkan!' };
    }
    if (code === 'kesuwen') {
      S.data.cheats.instant = true;
      flushInstantQueues();
      if (KON.Audio) KON.Audio.play('build');
      if (onToast) onToast('Cheat kesuwen aktif: Latih & Upgrade instan!');
      haptic(28);
      if (onUiSync) onUiSync();
      return { ok: true, message: 'Loading dimatikan! Latih & upgrade instan.' };
    }
    if (code === 'melek') {
      S.data.cheats.revealAll = true;
      updateFogVisuals();
      if (KON.Audio) KON.Audio.play('select');
      if (onToast) onToast('Cheat melek aktif: Medan & bangunan terbuka (pasukan musuh tetap tersembunyi)!');
      haptic(25);
      if (onUiSync) onUiSync();
      return { ok: true, message: 'Peta terbuka! Pasukan & pekerja musuh tetap tersembunyi.' };
    }
    if (code === 'pintar') {
      S.data.cheats.smartWorkers = true;
      smartWorkerTimer = 0;
      if (KON.Audio) KON.Audio.play('select');
      if (onToast) onToast('Cheat pintar aktif: Pekerja otomatis selesaikan, perbaiki & balance SDA!');
      haptic(25);
      if (onUiSync) onUiSync();
      return { ok: true, message: 'Pekerja Anda kini pintar & mandiri!' };
    }
    if (code === 'sugih') {
      S.data.cheats.unlimitedPlayer = true;
      S.data.resources.wood = 99999;
      S.data.resources.food = 99999;
      S.data.resources.gold = 99999;
      if (KON.Audio) KON.Audio.play('build');
      if (onToast) onToast('Cheat sugih aktif: Sumber daya Anda unlimited (∞)!');
      haptic(28);
      if (onUiSync) onUiSync();
      return { ok: true, message: 'Sumber daya kerajaan Anda kini unlimited (∞)!' };
    }
    if (code === 'kaya') {
      S.data.cheats.unlimitedAll = true;
      S.data.resources.wood = 99999;
      S.data.resources.food = 99999;
      S.data.resources.gold = 99999;
      Object.values(S.data.factions).forEach(f => {
        if (!f || f.defeated) return;
        f.resources.wood = 99999;
        f.resources.food = 99999;
        f.resources.gold = 99999;
        if (!f.isPlayer) f.aiUpgradeTimer = Math.min(f.aiUpgradeTimer || 4, 3);
      });
      if (KON.Audio) KON.Audio.play('horn');
      if (onToast) onToast('Cheat kaya aktif: Semua kerajaan unlimited & cepat maju!');
      haptic(30);
      if (onUiSync) onUiSync();
      return { ok: true, message: 'Semua kerajaan (Anda & musuh) kini kaya unlimited!' };
    }
    if (code === 'normal') {
      const hadInf = S.data.cheats.unlimitedPlayer || S.data.cheats.unlimitedAll;
      S.data.cheats.instant = false;
      S.data.cheats.revealAll = false;
      S.data.cheats.unlimitedPlayer = false;
      S.data.cheats.unlimitedAll = false;
      S.data.cheats.smartWorkers = false;
      if (hadInf) {
        S.data.resources.wood = Math.min(S.data.resources.wood, 600);
        S.data.resources.food = Math.min(S.data.resources.food, 500);
        S.data.resources.gold = Math.min(S.data.resources.gold, 500);
        Object.values(S.data.factions).forEach(f => {
          if (!f || f.isPlayer) return;
          f.resources.wood = Math.min(f.resources.wood, 450);
          f.resources.food = Math.min(f.resources.food, 400);
          f.resources.gold = Math.min(f.resources.gold, 380);
        });
      }
      S.updateFogOfWar();
      updateFogVisuals();
      if (KON.Audio) KON.Audio.play('click');
      if (onToast) onToast('Semua cheat dibatalkan — kembali normal!');
      haptic(20);
      if (onUiSync) onUiSync();
      return { ok: true, message: 'Mode normal aktif. Semua cheat dinonaktifkan.' };
    }
    return { ok: false, message: 'Kode tidak dikenal. Coba: daging, kayu, emas, kesuwen, melek, sugih, kaya, normal' };
  }

  function ensureCommandUnits() {
    let list = getSelectedPlayerUnits().filter(u => !u.inTransport && !u.inHospital && !u.inPalace);
    if (list.length === 0) {
      if (onToast) onToast('Pilih pasukan dulu untuk memberi perintah!');
      return [];
    }
    return list;
  }

  function issueFormationLine() {
    const list = ensureCommandUnits().filter(u => !u.isWater && !u.isAir);
    if (list.length === 0) return;
    // Arrange selected units in crisp horizontal line rows centered on their centroid
    const cx = list.reduce((s, u) => s + u.x, 0) / list.length;
    const cz = list.reduce((s, u) => s + u.z, 0) / list.length;
    const maxPerRow = Math.min(8, Math.max(3, Math.ceil(list.length / (list.length > 8 ? 2 : 1))));
    const spacing = 1.65;
    list.forEach((u, idx) => {
      const col = idx % maxPerRow;
      const row = Math.floor(idx / maxPerRow);
      const rowCount = Math.min(maxPerRow, list.length - row * maxPerRow);
      const ox = (col - (rowCount - 1) * 0.5) * spacing;
      const oz = (row - (Math.ceil(list.length / maxPerRow) - 1) * 0.5) * spacing;
      const tx = cx + ox, tz = cz + oz;
      u.holdFire = false;
      u.patrolA = null; u.patrolB = null;
      u.targetId = null;
      u.task = 'move';
      u.targetPos = { x: tx, z: tz };
      u.path = [];
    });
    showCommandPing(cx, cz, false);
    if (KON.Audio) KON.Audio.play('select');
    if (onToast) onToast(`${list.length} pasukan membentuk barisan!`);
    haptic(18);
    if (onUiSync) onUiSync();
  }

  function commandReturnHome() {
    const list = ensureCommandUnits();
    if (list.length === 0) return;
    const pid = S.data.playerFactionId;
    const pendopo = S.data.buildings.find(b => b.owner === pid && b.type === 'pendopo' && b.hp > 0);
    if (!pendopo) {
      if (onToast) onToast('Istana tidak ditemukan!');
      return;
    }
    const cols = Math.ceil(Math.sqrt(list.length));
    list.forEach((u, idx) => {
      const ox = ((idx % cols) - (cols - 1) * 0.5) * 1.5;
      const oz = (Math.floor(idx / cols) + 1) * 1.5 + 2.2;
      u.holdFire = false;
      u.patrolA = null; u.patrolB = null;
      u.targetId = null;
      u.hospitalTargetId = null;
      u.boardTargetId = null;
      u.huntAnimalId = null;
      u.task = 'move';
      u.targetPos = { x: pendopo.x + ox, z: pendopo.z + oz };
      u.path = [];
    });
    showCommandPing(pendopo.x, pendopo.z + 3, false);
    if (KON.Audio) KON.Audio.play('horn');
    if (onToast) onToast(`${list.length} unit kembali ke Istana!`);
    haptic(18);
    if (onUiSync) onUiSync();
  }

  function commandStopAttack() {
    const list = ensureCommandUnits();
    if (list.length === 0) return;
    list.forEach(u => {
      u.holdFire = true;
      u.targetId = null;
      u.targetPos = null;
      u.patrolA = null; u.patrolB = null;
      u.hospitalTargetId = null;
      u.boardTargetId = null;
      u.task = 'idle';
      u.path = [];
    });
    if (KON.Audio) KON.Audio.play('click');
    if (onToast) onToast(`${list.length} unit berhenti menyerang!`);
    haptic(16);
    if (onUiSync) onUiSync();
  }

  function startPatrolMode() {
    if (S.data.commandMode === 'patrol') {
      S.data.commandMode = null;
      if (onToast) onToast('Mode patroli dibatalkan');
      if (onUiSync) onUiSync();
      return;
    }
    const list = ensureCommandUnits();
    if (list.length === 0) return;
    S.data.buildMode = null;
    S.data.rallyMode = null;
    S.data.commandMode = 'patrol';
    if (KON.Audio) KON.Audio.play('select');
    if (onToast) onToast('Ketuk peta untuk tujuan patroli bolak-balik!');
    haptic(14);
    if (onUiSync) onUiSync();
  }

  function ejectFromHospital(buildingId, unitId) {
    const b = S.data.buildings.find(x => x.id === buildingId && x.hp > 0);
    if (!b || !b.garrison) return;
    const targets = unitId ? b.garrison.filter(id => id === unitId) : b.garrison.slice();
    targets.forEach((uid, idx) => {
      const u = S.data.units.find(x => x.id === uid && x.hp > 0);
      if (u) {
        u.inHospital = null;
        u.hospitalTargetId = null;
        u.task = 'idle';
        const ang = (idx / Math.max(1, targets.length)) * Math.PI * 2;
        const ex = b.x + Math.cos(ang) * 2.4;
        const ez = b.z + Math.sin(ang) * 2.4;
        u.x = ex; u.z = ez; u.y = S.getHeightAt(ex, ez);
        const um = unitMeshes.get(u.id);
        if (um) um.visible = true;
        FX.spawnCombatEffect('heal', { x: ex, y: u.y, z: ez });
      }
      const gi = b.garrison.indexOf(uid);
      if (gi >= 0) b.garrison.splice(gi, 1);
    });
    if (KON.Audio) KON.Audio.play('select');
    if (onUiSync) onUiSync();
  }

  function shelterAllWorkers(palaceId) {
    const pid = S.data.playerFactionId;
    const pb = (palaceId && S.data.buildings.find(x => x.id === palaceId && x.owner === pid && x.hp > 0 && x.type === 'pendopo')) ||
      S.data.buildings.find(x => x.owner === pid && x.hp > 0 && x.type === 'pendopo');
    if (!pb) return;
    let count = 0;
    S.data.units.forEach(u => {
      if (u.owner === pid && u.type === 'pekerja' && u.hp > 0 && !u.inTransport && !u.inHospital && !u.inPalace) {
        u.palaceTargetId = pb.id;
        u.hospitalTargetId = null;
        u.boardTargetId = null;
        u.buildTargetId = null;
        u.resourceTile = null;
        u.huntAnimalId = null;
        u.task = 'enter_palace';
        u.path = [];
        count++;
      }
    });
    if (KON.Audio) KON.Audio.play('horn');
    if (onToast) onToast(count > 0 ? `${count} pekerja dipanggil masuk Istana!` : 'Tidak ada pekerja di luar Istana.');
    if (onUiSync) onUiSync();
  }

  function releaseAllWorkers(palaceId) {
    const pb = S.data.buildings.find(x => x.id === palaceId && x.type === 'pendopo');
    if (!pb || !pb.garrison || pb.garrison.length === 0) return;
    const list = pb.garrison.slice();
    pb.garrison = [];
    list.forEach((uid, idx) => {
      const u = S.data.units.find(x => x.id === uid && x.hp > 0);
      if (u) {
        u.inPalace = null;
        u.palaceTargetId = null;
        u.task = 'idle';
        const ang = (idx / Math.max(1, list.length)) * Math.PI * 2;
        const ex = pb.x + Math.cos(ang) * 3.0;
        const ez = pb.z + Math.sin(ang) * 3.0;
        u.x = ex; u.z = ez; u.y = S.getHeightAt(ex, ez);
        const um = unitMeshes.get(u.id);
        if (um) um.visible = true;
        if (u.owner === S.data.playerFactionId) assignNearestResource(u);
        FX.spawnCombatEffect('dust', { x: ex, y: u.y + 0.15, z: ez });
      }
    });
    if (pb.owner === S.data.playerFactionId && KON.Audio) KON.Audio.play('select');
    if (pb.owner === S.data.playerFactionId && onToast) onToast(`${list.length} pekerja keluar dari Istana!`);
    if (onUiSync) onUiSync();
  }

  function focusNextWorker() {
    const pid = S.data.playerFactionId;
    const workers = S.data.units.filter(u => u.owner === pid && u.type === 'pekerja' && u.hp > 0 && !u.inTransport && !u.inHospital && !u.inPalace);
    if (workers.length === 0) {
      if (onToast) onToast('Belum ada pekerja di luar Istana!');
      return;
    }
    const idle = workers.filter(w => w.task === 'idle');
    const pool = idle.length > 0 ? idle : workers;
    const key = idle.length > 0 ? '_w_idle' : '_w_all';
    const idx = (armadaCycleIdx[key] || 0) % pool.length;
    armadaCycleIdx[key] = idx + 1;
    const chosen = pool[idx];
    S.data.rallyMode = null;
    S.data.selectedUnitIds = [chosen.id];
    S.data.selection = { kind: 'unit', id: chosen.id };
    updateSelectionRings();
    jumpCameraTo(chosen.x, chosen.z);
    showCursorAt(chosen.x, chosen.z);
    if (KON.Audio) KON.Audio.playVoiceAck();
    if (onToast) onToast(idle.length > 0 ? `Pekerja menganggur (${idx + 1}/${idle.length})` : `Pekerja aktif (${idx + 1}/${workers.length})`);
    haptic(12);
    if (onUiSync) onUiSync();
  }

  function focusUnitType(unitType) {
    if (unitType === 'pekerja') { focusNextWorker(); return; }
    const pid = S.data.playerFactionId;
    const units = S.data.units.filter(u => u.owner === pid && u.type === unitType && u.hp > 0 && !u.inTransport && !u.inHospital && !u.inPalace);
    if (units.length === 0) {
      const def = C.UNITS[unitType];
      const bName = def && def.spawnAt && C.BUILDINGS[def.spawnAt] ? C.BUILDINGS[def.spawnAt].name : 'gedung terkait';
      if (onToast) onToast(`Belum ada ${def ? def.name : unitType} — latih di ${bName}!`);
      return;
    }
    const idx = (armadaCycleIdx[unitType] || 0) % units.length;
    armadaCycleIdx[unitType] = idx + 1;
    const chosen = units[idx];
    S.data.rallyMode = null;
    S.data.selectedUnitIds = [chosen.id];
    S.data.selection = { kind: 'unit', id: chosen.id };
    updateSelectionRings();
    jumpCameraTo(chosen.x, chosen.z);
    showCursorAt(chosen.x, chosen.z);
    if (KON.Audio) KON.Audio.playVoiceAck();
    const wTier = chosen.tier || S.getFactionTech(pid).senjata;
    if (onToast) onToast(`${C.getUnitDisplayName(unitType, wTier)} (${idx + 1}/${units.length})`);
    haptic(12);
    if (onUiSync) onUiSync();
  }

  function jumpToBattle() {
    if (!S.data.lastBattle) {
      if (onToast) onToast('Tidak ada pertempuran aktif');
      return;
    }
    jumpCameraTo(S.data.lastBattle.x, S.data.lastBattle.z);
    showCursorAt(S.data.lastBattle.x, S.data.lastBattle.z);
    if (KON.Audio) KON.Audio.play('click');
    haptic(14);
  }

  function performTransportUnload(ship, unitId, nearX, nearZ) {
    if (!ship || !ship.passengers || ship.passengers.length === 0) return false;
    const isHeli = !!ship.isAir;
    let baseWp = null;
    if (isHeli) {
      baseWp = { x: nearX != null ? nearX : ship.x, z: nearZ != null ? nearZ : ship.z };
    } else {
      const landTile = S.findNearestLandTile(nearX != null ? nearX : ship.x, nearZ != null ? nearZ : ship.z, 4);
      if (!landTile) {
        if (onToast) onToast('Dekatkan Kapal Angkut ke pantai atau pulau untuk menurunkan!');
        return false;
      }
      baseWp = C.gridToWorld(landTile.gx, landTile.gz);
    }
    const list = unitId ? ship.passengers.filter(id => id === unitId) : ship.passengers.slice();
    list.forEach((uid, idx) => {
      const u = S.data.units.find(x => x.id === uid && x.hp > 0);
      if (u) {
        u.inTransport = null;
        u.boardTargetId = null;
        u.task = 'idle';
        const ox = ((idx % 3) - 1) * 0.95;
        const oz = (Math.floor(idx / 3) - 0.5) * 0.95;
        u.x = baseWp.x + ox; u.z = baseWp.z + oz; u.y = S.getHeightAt(u.x, u.z);
        const um = unitMeshes.get(u.id);
        if (um) um.visible = true;
        if (u.type === 'pekerja') assignNearestResource(u);
        FX.spawnCombatEffect('dust', { x: u.x, y: u.y + 0.2, z: u.z });
      }
      const pi = ship.passengers.indexOf(uid);
      if (pi >= 0) ship.passengers.splice(pi, 1);
    });
    ship.unloadTargetPos = null;
    if (KON.Audio) KON.Audio.play('select');
    if (onToast) onToast(`${list.length} penumpang diturunkan${isHeli ? ' dari Helikopter' : ' ke darat'}!`);
    if (onUiSync) onUiSync();
    return true;
  }

  function unloadFromTransport(shipId, unitId, nearX, nearZ) {
    const ship = S.data.units.find(x => x.id === shipId && x.hp > 0 && x.isTransport);
    if (!ship || !ship.passengers || ship.passengers.length === 0) return false;
    if (ship.isAir) {
      const tx = nearX != null ? nearX : ship.x;
      const tz = nearZ != null ? nearZ : ship.z;
      const gTile = C.worldToGrid(tx, tz);
      const tInfo = S.getTile(gTile.gx, gTile.gz);
      if (tInfo && tInfo.terrain === 'water') {
        const landTile = S.findNearestLandTile(tx, tz, 6);
        if (!landTile) {
          if (onToast) onToast('Arahkan Helikopter ke atas daratan untuk menurunkan!');
          return false;
        }
        const lw = C.gridToWorld(landTile.gx, landTile.gz);
        ship.unloadTargetPos = { x: lw.x, z: lw.z, shoreX: lw.x, shoreZ: lw.z };
        ship.task = 'move';
        ship.targetPos = { x: lw.x, z: lw.z };
        ship.path = [];
        if (onToast) onToast('Helikopter menuju daratan untuk mendarat...');
        return true;
      }
      const groundY = S.getHeightAt(ship.x, ship.z);
      if (ship._airAlt != null && ship._airAlt <= groundY + 0.6) {
        ship._landHoldTimer = Math.max(ship._landHoldTimer || 0, 0.7);
        return performTransportUnload(ship, unitId, ship.x, ship.z);
      }
      ship._pendingUnload = { x: tx, z: tz, unitId: unitId || null };
      ship._landHoldTimer = 2.4;
      if (onToast) onToast('Helikopter turun mendarat untuk menurunkan penumpang...');
      return true;
    }
    return performTransportUnload(ship, unitId, nearX, nearZ);
  }

  function handleTap(clientX, clientY) {
    if (!S.data.started || S.data.gameOver || S.data.victory) return;
    const pid = S.data.playerFactionId;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);

    if (S.data.buildMode) {
      const hit = raycaster.intersectObject(groundPlane);
      if (hit.length > 0) {
        const g = C.worldToGrid(hit[0].point.x, hit[0].point.z);
        updateGhostAt(g.gx, g.gz);
        showCursorAt(hit[0].point.x, hit[0].point.z);
        if (KON.Audio) KON.Audio.play('click');
        haptic(10);
      }
      return;
    }

    const selectedUnits = getSelectedPlayerUnits();
    const targets = [];
    unitMeshes.forEach(m => { if (m.visible) targets.push(m); });
    buildingMeshes.forEach(m => { if (m.visible) targets.push(m); });
    animalMeshes.forEach(m => { if (m.visible) targets.push(m); });
    const hits = raycaster.intersectObjects(targets, true);

    if (hits.length > 0) {
      let obj = hits[0].object;
      while (obj && !obj.userData.entityId) obj = obj.parent;
      if (obj && obj.userData.entityId) {
        const kind = obj.userData.entityKind;
        const id = obj.userData.entityId;

        // Tapped a wild animal -> workers hunt it for Food!
        if (kind === 'animal') {
          const anim = S.data.animals.find(a => a.id === id && a.alive);
          if (anim) {
            showCursorAt(anim.x, anim.z);
            const workers = selectedUnits.filter(u => u.type === 'pekerja');
            if (workers.length > 0) {
              workers.forEach(w => { w.huntAnimalId = id; w.resourceTile = null; w.task = 'hunt'; w.path = []; });
              showCommandPing(anim.x, anim.z, true);
              if (KON.Audio) KON.Audio.play('click');
              if (onToast) onToast(`Pekerja memburu ${anim.type === 'banteng' ? 'Banteng' : 'Rusa'}!`);
              return;
            }
            // If a Pendopo is currently selected (auto-rally active), set its worker flag onto the animal!
            if (S.data.selection && S.data.selection.kind === 'building') {
              const b = S.data.buildings.find(x => x.id === S.data.selection.id && x.owner === pid && x.type === 'pendopo' && x.hp > 0);
              if (b) {
                b.rallyX = anim.x; b.rallyZ = anim.z; b.rallyResource = { animalId: id };
                spawnOrUpdateRallyFlag(b); updateRallyGuide();
                showCommandPing(anim.x, anim.z, false);
                if (KON.Audio) KON.Audio.play('select');
                if (onToast) onToast('Bendera pekerja diarahkan ke hewan buruan!');
                if (onUiSync) onUiSync();
                return;
              }
            }
          }
          return;
        }

        const tappedEntity = kind === 'unit'
          ? S.data.units.find(u => u.id === id)
          : S.data.buildings.find(b => b.id === id);

        if (tappedEntity) showCursorAt(tappedEntity.x, tappedEntity.z);

        // Selected worker(s) tap own unfinished building -> assign to build (more workers = faster!)
        if (kind === 'building' && tappedEntity && tappedEntity.owner === pid && tappedEntity.underConstruction && selectedUnits.length > 0) {
          const workers = selectedUnits.filter(u => u.type === 'pekerja' && !u.inTransport && !u.inHospital && !u.inPalace);
          if (workers.length > 0) {
            workers.forEach(w => {
              w.task = 'build';
              w.buildTargetId = tappedEntity.id;
              w.farmBuildingId = null;
              w.huntAnimalId = null;
              w.resourceTile = null;
              w.hospitalTargetId = null;
              w.boardTargetId = null;
              w.path = [];
            });
            showCommandPing(tappedEntity.x, tappedEntity.z, false);
            if (KON.Audio) KON.Audio.play('click');
            if (onToast) onToast(`${workers.length} pekerja membangun ${C.BUILDINGS[tappedEntity.type].name}!`);
            return;
          }
        }

        // Selected worker(s) tap own finished Sawah or Peternakan -> assign to farm food!
        if (kind === 'building' && tappedEntity && !tappedEntity.underConstruction && tappedEntity.owner === pid &&
            (tappedEntity.type === 'sawah' || tappedEntity.type === 'peternakan') && selectedUnits.length > 0) {
          const workers = selectedUnits.filter(u => u.type === 'pekerja' && !u.inTransport && !u.inHospital && !u.inPalace);
          if (workers.length > 0) {
            const cap = (C.BUILDINGS[tappedEntity.type] && C.BUILDINGS[tappedEntity.type].maxWorkers) || 3;
            const current = S.data.units.filter(u => u.hp > 0 && u.type === 'pekerja' && u.farmBuildingId === tappedEntity.id && u.task === 'farm' && !workers.includes(u)).length;
            const room = Math.max(0, cap - current);
            const assigned = workers.slice(0, room);
            if (assigned.length > 0) {
              assigned.forEach(w => {
                w.task = 'farm';
                w.farmBuildingId = tappedEntity.id;
                w.buildTargetId = null;
                w.huntAnimalId = null;
                w.resourceTile = null;
                w.hospitalTargetId = null;
                w.boardTargetId = null;
                w.path = [];
              });
              showCommandPing(tappedEntity.x, tappedEntity.z, false);
              if (KON.Audio) KON.Audio.play('click');
              if (onToast) onToast(`${assigned.length} pekerja mengelola ${C.BUILDINGS[tappedEntity.type].name}!`);
            } else if (onToast) {
              onToast(`${C.BUILDINGS[tappedEntity.type].name} sudah penuh (maks ${cap} pekerja)`);
            }
            return;
          }
        }

        // Selected ground units tap own Hospital -> walk in to heal!
        if (kind === 'building' && tappedEntity && tappedEntity.type === 'rumah_sakit' && !tappedEntity.underConstruction && tappedEntity.owner === pid && selectedUnits.length > 0) {
          const grounders = selectedUnits.filter(u => !u.isWater && !u.isAir);
          if (grounders.length > 0) {
            grounders.forEach(u => {
              u.hospitalTargetId = tappedEntity.id;
              u.boardTargetId = null;
              u.task = 'enter_hospital';
              u.path = [];
            });
            showCommandPing(tappedEntity.x, tappedEntity.z, false);
            if (KON.Audio) KON.Audio.play('click');
            if (onToast) onToast(grounders.length + ' unit menuju Rumah Sakit!');
            return;
          }
        }

        // Selected ground units/workers tap own Transport Ship or Helicopter -> board!
        if (kind === 'unit' && tappedEntity && tappedEntity.isTransport && tappedEntity.owner === pid && selectedUnits.length > 0) {
          const grounders = selectedUnits.filter(u => !u.isWater && !u.isAir && u.id !== tappedEntity.id);
          if (grounders.length > 0) {
            grounders.forEach(u => {
              u.boardTargetId = tappedEntity.id;
              u.hospitalTargetId = null;
              u.buildTargetId = null;
              u.repairTargetId = null;
              u.farmBuildingId = null;
              u.task = 'board_ship';
              u.path = [];
            });
            if (tappedEntity.isAir) {
              tappedEntity._landHoldTimer = Math.max(tappedEntity._landHoldTimer || 0, 2.2);
              tappedEntity.task = 'idle';
              tappedEntity.targetPos = null;
              tappedEntity.path = [];
            }
            showCommandPing(tappedEntity.x, tappedEntity.z, false);
            if (KON.Audio) KON.Audio.play('click');
            if (onToast) onToast(grounders.length + (tappedEntity.isAir ? ' unit/pekerja naik Helikopter!' : ' unit naik Kapal Angkut!'));
            return;
          }
        }

        if (selectedUnits.length > 0 && tappedEntity && S.isHostile(tappedEntity.owner, pid)) {
          selectedUnits.forEach(u => {
            if (u.type === 'perahu_ikan' || u.isTransport || u.isDoctor) return;
            u.holdFire = false;
            u.task = 'attack';
            u.targetId = id;
            u.path = [];
          });
          showCommandPing(tappedEntity.x, tappedEntity.z, true);
          FX.spawnCombatEffect('hit_flash', { x: tappedEntity.x, y: S.getHeightAt(tappedEntity.x, tappedEntity.z) + 0.3, z: tappedEntity.z });
          KON.Network.emit('unit_command', { unitIds: selectedUnits.map(u => u.id), cmd: 'attack', targetId: id });
          if (KON.Audio) KON.Audio.play('click');
          if (onToast) onToast(selectedUnits.length + ' pasukan menyerang!');
          haptic(20);
          return;
        }

        if (kind === 'unit' && tappedEntity && tappedEntity.owner === pid) {
          S.data.rallyMode = null;
          if (S.data.selectMode) {
            const idx = S.data.selectedUnitIds.indexOf(id);
            if (idx >= 0) S.data.selectedUnitIds.splice(idx, 1);
            else S.data.selectedUnitIds.push(id);
            S.data.selection = S.data.selectedUnitIds.length === 1 ? { kind: 'unit', id: S.data.selectedUnitIds[0] } : null;
          } else {
            const nowMs = performance.now();
            if (tapStreak.unitType === tappedEntity.type && (nowMs - tapStreak.time) < 420) {
              tapStreak.count = Math.min(3, tapStreak.count + 1);
            } else {
              tapStreak.count = 1;
              tapStreak.unitType = tappedEntity.type;
            }
            tapStreak.time = nowMs;

            if (tapStreak.count === 1) {
              S.data.selectedUnitIds = [id];
              S.data.selection = { kind, id };
            } else if (tapStreak.count === 2) {
              // Double-tap: select ALL visible player units of the SAME type on screen
              const sameVis = [];
              S.data.units.forEach(u => {
                if (u.owner !== pid || u.hp <= 0 || u.inTransport || u.inHospital || u.inPalace) return;
                if (u.type !== tappedEntity.type) return;
                projVec.set(u.x, (u.isAir ? 6.2 : u.isWater ? 0.3 : S.getHeightAt(u.x, u.z)) + 0.85, u.z).project(camera);
                if (projVec.z >= -1 && projVec.z <= 1 && Math.abs(projVec.x) <= 1.02 && Math.abs(projVec.y) <= 1.02) {
                  sameVis.push(u.id);
                }
              });
              if (sameVis.length === 0) sameVis.push(id);
              S.data.selectedUnitIds = sameVis;
              S.data.selection = sameVis.length === 1 ? { kind: 'unit', id: sameVis[0] } : null;
              if (onToast) onToast(`${sameVis.length} ${C.getUnitDisplayName(tappedEntity.type, tappedEntity.tier || S.getFactionTech(pid).senjata)} di layar dipilih!`);
            } else {
              // Triple-tap: select ALL visible combat units (or workers if triple-tapped on a worker)
              const wantWorkers = tappedEntity.type === 'pekerja';
              const allVis = [];
              S.data.units.forEach(u => {
                if (u.owner !== pid || u.hp <= 0 || u.inTransport || u.inHospital || u.inPalace) return;
                if (wantWorkers ? u.type !== 'pekerja' : (u.type === 'pekerja' || u.type === 'perahu_ikan' || u.isTransport)) return;
                projVec.set(u.x, (u.isAir ? 6.2 : u.isWater ? 0.3 : S.getHeightAt(u.x, u.z)) + 0.85, u.z).project(camera);
                if (projVec.z >= -1 && projVec.z <= 1 && Math.abs(projVec.x) <= 1.02 && Math.abs(projVec.y) <= 1.02) {
                  allVis.push(u.id);
                }
              });
              if (allVis.length === 0) allVis.push(id);
              S.data.selectedUnitIds = allVis;
              S.data.selection = allVis.length === 1 ? { kind: 'unit', id: allVis[0] } : null;
              if (onToast) onToast(wantWorkers ? `${allVis.length} pekerja di layar dipilih!` : `${allVis.length} pasukan di layar dipilih!`);
            }
          }
          if (KON.Audio) KON.Audio.playVoiceAck();
        } else {
          S.data.selectedUnitIds = [];
          S.data.selection = { kind, id };
          // Auto-activate rally flag targeting on SINGLE CLICK of Pendopo, Barak, Tank Factory, Air Base, or Rocket Silo!
          if (kind === 'building' && tappedEntity && tappedEntity.owner === pid && isRallyBuilding(tappedEntity.type)) {
            S.data.rallyMode = id;
            if (onToast) onToast(tappedEntity.type === 'pendopo'
              ? 'Ketuk tanah/SDA/hewan untuk arahkan bendera pekerja'
              : `Ketuk peta untuk arahkan bendera ${C.BUILDINGS[tappedEntity.type].name}`);
          } else {
            S.data.rallyMode = null;
          }
          if (KON.Audio) KON.Audio.play('select');
        }
        updateSelectionRings();
        haptic(10);
        if (onUiSync) onUiSync();
        return;
      }
    }

    const gHit = raycaster.intersectObject(groundPlane);
    if (gHit.length > 0) {
      const pt = gHit[0].point;
      const g = C.worldToGrid(pt.x, pt.z);
      const tile = S.getTile(g.gx, g.gz);
      showCursorAt(pt.x, pt.z);

      // Single-click Pendopo/Barak/Tank/Air/Rocket auto rally flag placement on ground or resource!
      if (S.data.rallyMode) {
        const rb = S.data.buildings.find(b => b.id === S.data.rallyMode && b.owner === pid && b.hp > 0);
        if (rb && isRallyBuilding(rb.type)) {
          rb.rallyX = pt.x;
          rb.rallyZ = pt.z;
          if (rb.type === 'pendopo' && tile && (tile.terrain === 'forest' || tile.terrain === 'paddy' || tile.terrain === 'gold')) {
            rb.rallyResource = { gx: g.gx, gz: g.gz, kind: tile.terrain === 'forest' ? 'wood' : tile.terrain === 'paddy' ? 'food' : 'gold' };
          } else {
            rb.rallyResource = null;
          }
          spawnOrUpdateRallyFlag(rb);
          updateRallyGuide();
          showCommandPing(pt.x, pt.z, false);
          if (KON.Audio) KON.Audio.play('select');
          if (onToast) onToast(rb.type === 'pendopo'
            ? (rb.rallyResource ? 'Bendera pekerja diarahkan ke sumber daya!' : 'Bendera pekerja dipasang!')
            : `Bendera ${C.BUILDINGS[rb.type].name} dipasang!`);
          haptic(16);
          if (onUiSync) onUiSync();
          return;
        }
      }

      // Patrol command mode: tap destination to walk back & forth A <-> B!
      if (S.data.commandMode === 'patrol' && selectedUnits.length > 0 && tile) {
        const cols = Math.ceil(Math.sqrt(selectedUnits.length));
        const spacing = 1.5;
        selectedUnits.forEach((u, idx) => {
          const ox = ((idx % cols) - (cols - 1) * 0.5) * spacing;
          const oz = (Math.floor(idx / cols) - Math.floor((selectedUnits.length - 1) / cols) * 0.5) * spacing;
          u.holdFire = false;
          u.patrolA = { x: u.x, z: u.z };
          u.patrolB = { x: pt.x + ox, z: pt.z + oz };
          u.patrolLeg = 'B';
          u.targetId = null;
          u.hospitalTargetId = null;
          u.boardTargetId = null;
          u.huntAnimalId = null;
          u.task = 'patrol';
          u.path = [];
        });
        S.data.commandMode = null;
        showCommandPing(pt.x, pt.z, false);
        FX.spawnCombatEffect('dust', { x: pt.x, y: S.getHeightAt(pt.x, pt.z) + 0.2, z: pt.z });
        if (KON.Audio) KON.Audio.play('select');
        if (onToast) onToast(`${selectedUnits.length} unit berpatroli bolak-balik!`);
        haptic(18);
        if (onUiSync) onUiSync();
        return;
      }

      if (selectedUnits.length > 0 && tile) {
        // Loaded Transport Ship or Helicopter tapped land/island -> travel & unload!
        const transports = selectedUnits.filter(u => u.isTransport && u.passengers && u.passengers.length > 0);
        if (transports.length > 0 && tile.terrain !== 'water') {
          let heliCount = 0;
          transports.forEach(tr => {
            if (tr.isAir) {
              tr.unloadTargetPos = { x: pt.x, z: pt.z, shoreX: pt.x, shoreZ: pt.z };
              tr.task = 'move';
              tr.targetPos = { x: pt.x, z: pt.z };
              tr.path = [];
              heliCount++;
            } else {
              const wt = S.findAdjacentWaterTile(g.gx, g.gz);
              const wp = C.gridToWorld(wt.gx, wt.gz);
              tr.unloadTargetPos = { x: pt.x, z: pt.z, shoreX: wp.x, shoreZ: wp.z };
              tr.task = 'move';
              tr.targetPos = { x: wp.x, z: wp.z };
              tr.path = [];
            }
          });
          showCommandPing(pt.x, pt.z, false);
          if (KON.Audio) KON.Audio.play('click');
          if (onToast) onToast(heliCount > 0 ? 'Helikopter terbang lalu mendarat menurunkan penumpang!' : 'Kapal Angkut menuju pantai untuk menurunkan pasukan!');
          return;
        }

        const fishers = selectedUnits.filter(u => u.type === 'perahu_ikan');
        if (fishers.length > 0 && tile.terrain === 'water' && tile.fish) {
          fishers.forEach(fb => { fb.resourceTile = { gx: g.gx, gz: g.gz, kind: 'food' }; fb.task = 'gather'; fb.path = []; });
          showCommandPing(pt.x, pt.z, false);
          FX.spawnCombatEffect('water_splash', { x: pt.x, y: 0.1, z: pt.z });
          if (KON.Audio) KON.Audio.play('click');
          if (onToast) onToast('Kapal Nelayan menuju titik ikan!');
          return;
        }
        if (tile.terrain === 'forest' || tile.terrain === 'paddy' || tile.terrain === 'gold') {
          const workers = selectedUnits.filter(u => u.type === 'pekerja');
          if (workers.length > 0) {
            const resKind = tile.terrain === 'forest' ? 'wood' : tile.terrain === 'paddy' ? 'food' : 'gold';
            workers.forEach(w => { w.resourceTile = { gx: g.gx, gz: g.gz, kind: resKind }; w.huntAnimalId = null; w.task = 'gather'; w.path = []; });
            showCommandPing(pt.x, pt.z, false);
            FX.spawnCombatEffect('dust', { x: pt.x, y: S.getHeightAt(pt.x, pt.z) + 0.2, z: pt.z });
            if (KON.Audio) KON.Audio.play('click');
            return;
          }
        }
        const isWaterTile = tile.terrain === 'water' || tile.terrain === 'bridge' || tile.terrain === 'swamp';
        const isLandTile = tile.terrain !== 'water';
        const movable = selectedUnits.filter(u => u.isAir ? true : (u.isWater ? isWaterTile : isLandTile));
        if (movable.length > 0) {
          const cols = Math.ceil(Math.sqrt(movable.length));
          const spacing = movable[0].isWater ? 2.2 : 1.5;
          movable.forEach((u, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const ox = (col - (cols - 1) * 0.5) * spacing;
            const oz = (row - Math.floor((movable.length - 1) / cols) * 0.5) * spacing;
            u.holdFire = false;
            u.patrolA = null; u.patrolB = null;
            u.task = 'move';
            u.targetPos = { x: pt.x + ox, z: pt.z + oz };
            u.targetId = null;
            u.hospitalTargetId = null;
            u.boardTargetId = null;
            u.huntAnimalId = null;
            u.path = [];
          });
          showCommandPing(pt.x, pt.z, false);
          FX.spawnCombatEffect(movable[0].isWater ? 'water_splash' : 'dust', { x: pt.x, y: S.getHeightAt(pt.x, pt.z) + 0.15, z: pt.z });
          KON.Network.emit('unit_command', { unitIds: movable.map(u => u.id), cmd: 'move', targetPos: { x: +pt.x.toFixed(2), z: +pt.z.toFixed(2) } });
          if (KON.Audio) KON.Audio.play('click');
          return;
        }
      }

      S.data.selectedUnitIds = [];
      S.data.selection = null;
      S.data.rallyMode = null;
      updateSelectionRings();
      if (onUiSync) onUiSync();
    }
  }

  function createRallyFlagMesh(owner) {
    const kDef = C.KINGDOMS[owner] || C.KINGDOMS.majapahit;
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.65, 24),
      new THREE.MeshBasicMaterial({ color: 0xF5D063, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.06, 2.3, 8),
      new THREE.MeshStandardMaterial({ color: 0xD4A83E, metalness: 0.55, roughness: 0.35 })
    );
    pole.position.y = 1.15;
    pole.castShadow = true;
    g.add(pole);

    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xFFE58A })
    );
    finial.position.y = 2.32;
    g.add(finial);

    const flagPivot = new THREE.Group();
    flagPivot.position.set(0, 1.98, 0);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.32);
    shape.lineTo(1.15, 0.16);
    shape.lineTo(0.86, 0);
    shape.lineTo(1.15, -0.18);
    shape.lineTo(0, -0.32);
    shape.closePath();
    const banner = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshBasicMaterial({ color: kDef.banner, side: THREE.DoubleSide })
    );
    flagPivot.add(banner);
    g.add(flagPivot);
    g.userData.flagPivot = flagPivot;
    g.userData.ring = ring;
    return g;
  }

  function spawnOrUpdateRallyFlag(b) {
    if (!b || b.rallyX == null || b.rallyZ == null) return;
    let m = rallyFlagMeshes.get(b.id);
    if (!m) {
      m = createRallyFlagMesh(b.owner);
      worldGroup.add(m);
      rallyFlagMeshes.set(b.id, m);
    }
    m.position.set(b.rallyX, S.getHeightAt(b.rallyX, b.rallyZ), b.rallyZ);
    m.visible = true;
  }

  function removeRallyFlag(buildingId) {
    const m = rallyFlagMeshes.get(buildingId);
    if (m) {
      worldGroup.remove(m);
      rallyFlagMeshes.delete(buildingId);
    }
  }

  function isMilitaryRallyBuilding(type) {
    return type === 'barak' || type === 'pabrik_tank' || type === 'pangkalan_udara' || type === 'silo_roket';
  }
  function isRallyBuilding(type) {
    return type === 'pendopo' || isMilitaryRallyBuilding(type);
  }

  function updateRallyGuide() {
    if (rallyGuideLine) {
      worldGroup.remove(rallyGuideLine);
      rallyGuideLine.geometry.dispose();
      rallyGuideLine = null;
    }
    const sel = S.data.selection;
    if (!sel || sel.kind !== 'building') return;
    const b = S.data.buildings.find(x => x.id === sel.id && x.owner === S.data.playerFactionId && x.hp > 0);
    if (!b || !isRallyBuilding(b.type) || b.rallyX == null || b.rallyZ == null) return;
    const pts = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = b.x + (b.rallyX - b.x) * t;
      const z = b.z + (b.rallyZ - b.z) * t;
      const y = S.getHeightAt(x, z) + 0.35 + Math.sin(t * Math.PI) * 1.1;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: b.type === 'pendopo' ? 0x6EF2A0 : 0xF5D063, transparent: true, opacity: 0.78 });
    rallyGuideLine = new THREE.Line(geo, mat);
    worldGroup.add(rallyGuideLine);
  }

  function toggleRallyMode(buildingId) {
    const pid = S.data.playerFactionId;
    const b = S.data.buildings.find(x => x.id === buildingId && x.owner === pid && isRallyBuilding(x.type) && x.hp > 0);
    if (!b) return;
    S.data.rallyMode = buildingId;
    if (onUiSync) onUiSync();
  }

  function updateSelectionRings() {
    const sel = S.data.selection;
    const multiIds = S.data.selectedUnitIds;
    unitMeshes.forEach((m, id) => {
      if (m.userData.selRing) m.userData.selRing.visible = multiIds.includes(id) || !!(sel && sel.kind === 'unit' && sel.id === id);
    });
    buildingMeshes.forEach((m, id) => {
      if (m.userData.selRing) m.userData.selRing.visible = !!(sel && sel.kind === 'building' && sel.id === id);
    });
    updateRallyGuide();
  }

  function findNearestEnemy(x, z, owner, maxRange) {
    let best = null, bestDist = maxRange;
    for (let i = 0; i < S.data.units.length; i++) {
      const u = S.data.units[i];
      if (u.hp > 0 && !u.inTransport && !u.inHospital && !u.inPalace && S.isHostile(u.owner, owner)) {
        const d = Math.hypot(u.x - x, u.z - z);
        if (d < bestDist) { bestDist = d; best = u; }
      }
    }
    if (best) return best;
    for (let i = 0; i < S.data.buildings.length; i++) {
      const b = S.data.buildings[i];
      if (b.hp > 0 && S.isHostile(b.owner, owner)) {
        const d = Math.hypot(b.x - x, b.z - z);
        if (d < bestDist) { bestDist = d; best = b; }
      }
    }
    return best;
  }

  function stepAIKingdoms(dt) {
    aiTickTimer -= dt;
    if (aiTickTimer > 0) return;
    const diffCfg = (C.DIFFICULTIES && C.DIFFICULTIES[S.data.difficulty]) || C.DIFFICULTIES.sedang;
    const isHard = S.data.difficulty === 'sulit';
    const allRich = !!(S.data.cheats && S.data.cheats.unlimitedAll);
    const tickSec = allRich ? 2.6 : (diffCfg.aiTickSec || 5.5);
    aiTickTimer = tickSec;
    const aiMaxArmy = allRich ? diffCfg.aiMaxArmy + 4 : diffCfg.aiMaxArmy;
    const maxWorkers = diffCfg.aiWorkers || 4;
    const pTech = S.data.factionTech;
    const pMaxTech = Math.max(pTech.istana, pTech.senjata, pTech.tembok);
    const playerCombatCount = S.data.units.filter(u =>
      u.owner === S.data.playerFactionId && u.hp > 0 && !u.inTransport && !u.inHospital && !u.inPalace &&
      u.type !== 'pekerja' && u.type !== 'perahu_ikan' && !u.isTransport && !u.isDoctor
    ).length;

    S.data.activeKingdomIds.forEach(kid => {
      const f = S.data.factions[kid];
      if (!f || f.isPlayer || f.defeated) return;
      const ft = f.tech;
      const fr = f.resources;

      const aiMinTech = Math.min(ft.istana, ft.senjata, ft.tembok);
      const techLag = Math.max(0, pMaxTech - aiMinTech);

      if (allRich) {
        fr.wood = 99999;
        fr.food = 99999;
        fr.gold = 99999;
      } else {
        // Passive economy trickle scaled by Difficulty + dynamic parity catch-up on Sulit
        const parityBoost = isHard ? (1 + techLag * 1.15 + (pTech.istana > ft.istana ? 0.9 : 0)) : 1.0;
        const baseScale = (tickSec / 5.5) * diffCfg.aiResMult * parityBoost;
        fr.wood += (16 + ft.istana * 12) * baseScale;
        fr.food += (15 + ft.istana * 12) * baseScale;
        fr.gold += (16 + ft.istana * 14) * baseScale;
      }

      const aliveUnits = S.data.units.filter(u => u.owner === kid && u.hp > 0 && !u.inTransport && !u.inHospital && !u.inPalace);
      const workers = aliveUnits.filter(u => u.type === 'pekerja');
      const combatUnits = aliveUnits.filter(u => u.type !== 'pekerja' && u.type !== 'perahu_ikan' && !u.isTransport && !u.isDoctor);
      const doctors = aliveUnits.filter(u => u.isDoctor);
      const myBuildings = S.data.buildings.filter(b => b.owner === kid && b.hp > 0);
      const unfinishedSites = myBuildings.filter(b => b.underConstruction);
      const pendopo = myBuildings.find(b => b.type === 'pendopo');
      let barak = myBuildings.find(b => b.type === 'barak');
      let tankFac = myBuildings.find(b => b.type === 'pabrik_tank');
      let airBase = myBuildings.find(b => b.type === 'pangkalan_udara');
      let rocketSilo = myBuildings.find(b => b.type === 'silo_roket');
      const rsakit = myBuildings.find(b => b.type === 'rumah_sakit');
      const towers = myBuildings.filter(b => b.type === 'menara');
      const walls = myBuildings.filter(b => b.type === 'tembok');
      const houses = myBuildings.filter(b => b.type === 'bale');
      const farms = myBuildings.filter(b => b.type === 'peternakan');
      const sawahs = myBuildings.filter(b => b.type === 'sawah');

      // Assign up to `maxBuilders` AI workers to a construction site (prefers idle, falls back to gatherers)
      const assignAiBuilders = (site, maxBuilders) => {
        if (!site || workers.length === 0) return;
        const already = workers.filter(w => w.task === 'build' && w.buildTargetId === site.id).length;
        let need = Math.max(0, (maxBuilders || 2) - already);
        if (need <= 0) return;
        const pool = workers
          .filter(w => !(w.task === 'build' && w.buildTargetId === site.id) && w.task !== 'return')
          .sort((a, b) => {
            const pa = a.task === 'idle' ? 0 : (a.task === 'gather' ? 1 : (a.task === 'farm' ? 2 : 3));
            const pb = b.task === 'idle' ? 0 : (b.task === 'gather' ? 1 : (b.task === 'farm' ? 2 : 3));
            if (pa !== pb) return pa - pb;
            return Math.hypot(a.x - site.x, a.z - site.z) - Math.hypot(b.x - site.x, b.z - site.z);
          });
        for (let i = 0; i < pool.length && need > 0; i++) {
          const w = pool[i];
          if (w.task === 'build' && w.buildTargetId) continue;
          w.task = 'build';
          w.buildTargetId = site.id;
          w.repairTargetId = null;
          w.farmBuildingId = null;
          w.resourceTile = null;
          w.huntAnimalId = null;
          w.path = [];
          need--;
        }
      };

      // Helper for AI to queue units through building trainQueue (uses real wait time!)
      const countQueued = unitTypeFilter => myBuildings.reduce((acc, b) => {
        if (!b.trainQueue) return acc;
        return acc + b.trainQueue.filter(q => !unitTypeFilter || unitTypeFilter(q.unitType)).length;
      }, 0);
      const aiEnqueueUnit = (building, unitType, maxQ) => {
        if (!building || building.underConstruction || building.hp <= 0) return false;
        if (!building.trainQueue) building.trainQueue = [];
        if (building.trainQueue.length >= (maxQ || 3)) return false;
        const uDef = C.UNITS[unitType];
        if (!uDef) return false;
        const uCost = uDef.cost || {};
        if (!allRich && (fr.wood < (uCost.wood || 0) || fr.food < (uCost.food || 0) || fr.gold < (uCost.gold || 0))) return false;
        if (!allRich) {
          fr.wood -= (uCost.wood || 0);
          fr.food -= (uCost.food || 0);
          fr.gold -= (uCost.gold || 0);
        }
        building.trainQueue.push({ unitType, elapsed: 0, duration: uDef.trainTime || 5 });
        return true;
      };

      // Helper for AI to start constructing buildings (requires AI workers & shows rubble build animation!)
      const tryAiBuild = bType => {
        if (!pendopo || workers.length === 0 || unfinishedSites.length >= 2) return null;
        const bDef = C.BUILDINGS[bType];
        const bCost = bDef.cost;
        if (!allRich && (fr.wood < (bCost.wood || 0) || fr.food < (bCost.food || 0) || fr.gold < (bCost.gold || 0))) return null;
        const span = bType === 'menara' ? 13 : 11;
        const halfSpan = Math.floor(span / 2);
        for (let attempt = 0; attempt < 22; attempt++) {
          const ox = Math.floor(Math.random() * span) - halfSpan;
          const oz = Math.floor(Math.random() * span) - halfSpan;
          if (Math.abs(ox) < 2 && Math.abs(oz) < 2) continue;
          const tx = pendopo.gx + ox;
          const tz = pendopo.gz + oz;
          if (S.canPlaceBuilding(bType, tx, tz)) {
            if (!allRich) {
              fr.wood -= (bCost.wood || 0);
              fr.food -= (bCost.food || 0);
              fr.gold -= (bCost.gold || 0);
            }
            const nb = S.addBuilding(bType, tx, tz, kid, 0);
            nb.underConstruction = true;
            nb.buildProgress = 0;
            nb.buildTime = bDef.buildTime || 8;
            nb.hp = Math.max(20, Math.round(nb.maxHp * 0.12));
            spawnBuildingMesh(nb);
            unfinishedSites.push(nb);
            assignAiBuilders(nb, isHard ? 2 : 1);
            return nb;
          }
        }
        return null;
      };

      // Helper for AI to build a perimeter ring of defensive walls using workers & animation
      const tryAiBuildWallRing = () => {
        if (!pendopo || workers.length === 0 || unfinishedSites.length >= 2) return null;
        const wDef = C.BUILDINGS.tembok;
        const wCost = wDef.cost;
        if (!allRich && (fr.wood < (wCost.wood || 0) || fr.gold < (wCost.gold || 0))) return null;
        const r = 4;
        for (let ox = -r; ox <= r; ox++) {
          for (let oz = -r; oz <= r; oz++) {
            const onEdge = Math.abs(ox) === r || Math.abs(oz) === r;
            if (!onEdge) continue;
            if (Math.abs(ox) <= 1 && Math.abs(oz) === r) continue;
            if (Math.abs(oz) <= 1 && Math.abs(ox) === r) continue;
            const tx = pendopo.gx + ox;
            const tz = pendopo.gz + oz;
            if (S.canPlaceBuilding('tembok', tx, tz)) {
              if (!allRich) {
                fr.wood -= (wCost.wood || 0);
                fr.gold -= (wCost.gold || 0);
              }
              const rot = Math.abs(ox) >= Math.abs(oz) ? 1 : 0;
              const nb = S.addBuilding('tembok', tx, tz, kid, rot);
              nb.underConstruction = true;
              nb.buildProgress = 0;
              nb.buildTime = wDef.buildTime || 5;
              nb.hp = Math.max(20, Math.round(nb.maxHp * 0.12));
              spawnBuildingMesh(nb);
              unfinishedSites.push(nb);
              assignAiBuilders(nb, 1);
              return nb;
            }
          }
        }
        return null;
      };

      // Always keep unfinished AI construction sites staffed first!
      unfinishedSites.forEach(site => assignAiBuilders(site, isHard ? 2 : 1));

      if (pendopo && !barak) barak = tryAiBuild('barak');
      if (pendopo && houses.length < (isHard ? 3 : 1) && aliveUnits.length >= 6) tryAiBuild('bale');
      if (pendopo && sawahs.length < (isHard ? 2 : 1) && workers.length >= 1) tryAiBuild('sawah');
      if (pendopo && farms.length < (isHard ? 2 : 1) && workers.length >= 2) tryAiBuild('peternakan');
      if (pendopo && ft.istana >= 2 && !tankFac) tankFac = tryAiBuild('pabrik_tank');
      if (pendopo && ft.istana >= 3 && !rsakit && isHard) tryAiBuild('rumah_sakit');
      if (pendopo && ft.istana >= 5 && !airBase) airBase = tryAiBuild('pangkalan_udara');
      if (pendopo && ft.istana >= 6 && !rocketSilo) rocketSilo = tryAiBuild('silo_roket');

      // Defensive walls & watchtowers (heavily reinforced on Sulit!)
      const targetWalls = isHard ? 20 : (S.data.difficulty === 'sedang' ? 8 : 0);
      const targetTowers = isHard ? 4 : (S.data.difficulty === 'sedang' ? 2 : 1);
      if (pendopo && walls.length < targetWalls && (isHard || barak)) {
        tryAiBuildWallRing();
      }
      if (pendopo && barak && !barak.underConstruction && towers.length < targetTowers) {
        tryAiBuild('menara');
      }

      // Keep idle AI workers repairing damaged buildings, farming sawah/peternakan, or gathering resources
      workers.forEach(w => {
        if (w.task === 'build' && w.buildTargetId) return;
        if (w.task === 'repair' && w.repairTargetId) return;
        if (w.task === 'farm' && w.farmBuildingId) return;
        if (w.task === 'idle' || (!w.resourceTile && !w.huntAnimalId)) {
          const hurtB = myBuildings.find(b => b.type !== 'pendopo' && !b.underConstruction && b.hp < b.maxHp * 0.9);
          if (hurtB) {
            w.task = 'repair'; w.repairTargetId = hurtB.id; w.resourceTile = null; w.huntAnimalId = null; w.path = [];
            return;
          }
          const openFarm = myBuildings.find(b =>
            (b.type === 'sawah' || b.type === 'peternakan') && !b.underConstruction &&
            workers.filter(ow => ow.task === 'farm' && ow.farmBuildingId === b.id).length < 1
          );
          if (openFarm && Math.random() < 0.5) {
            w.task = 'farm'; w.farmBuildingId = openFarm.id; w.resourceTile = null; w.huntAnimalId = null; w.path = [];
          } else {
            assignNearestResource(w);
          }
        }
      });

      // Train replacement workers via Pendopo queue (real wait time!)
      const queuedWorkers = countQueued(ut => ut === 'pekerja');
      if (pendopo && !pendopo.underConstruction && (workers.length + queuedWorkers) < maxWorkers) {
        aiEnqueueUnit(pendopo, 'pekerja', 3);
      }

      // Rival AI upgrades its own Era, Weapons/Vehicles, and Walls up to diffCfg.aiMaxTier (Lv.7!)
      f.aiUpgradeTimer -= allRich ? 6.5 : tickSec;
      if (f.aiUpgradeTimer <= 0) {
        const lagFactor = isHard && techLag > 0 ? 0.55 : 1.0;
        f.aiUpgradeTimer = allRich ? 3.5 : (14 + Math.random() * 8) * diffCfg.aiUpgradeMult * lagFactor;
        const priority = isHard
          ? ['istana', 'senjata', 'tembok'].sort((a, b) => (ft[a] - pTech[a]) - (ft[b] - pTech[b]))
          : ['senjata', 'istana', 'tembok'];
        for (let pi = 0; pi < priority.length; pi++) {
          const tid = priority[pi];
          const curLv = ft[tid];
          if (curLv >= (allRich ? 7 : diffCfg.aiMaxTier)) continue;
          const next = C.TECHS[tid].tiers[curLv];
          if (next && fr.wood >= (next.cost.wood || 0) && fr.food >= (next.cost.food || 0) && fr.gold >= (next.cost.gold || 0)) {
            if (!allRich) {
              fr.wood -= (next.cost.wood || 0);
              fr.food -= (next.cost.food || 0);
              fr.gold -= (next.cost.gold || 0);
            }
            KON.Network.emit('tech_upgraded', { factionId: kid, techId: tid, level: next.level, label: next.label });
            break;
          }
        }
      }

      // Queue evolving army from dedicated FINISHED buildings (respects trainQueue wait time!)
      const queuedCombat = countQueued(ut => ut !== 'pekerja' && ut !== 'dokter' && ut !== 'perahu_ikan');
      const trainAttempts = (isHard && (combatUnits.length + queuedCombat) < Math.max(aiMaxArmy - 2, playerCombatCount + 2)) ? 2 : 1;
      for (let ti = 0; ti < trainAttempts; ti++) {
        if ((combatUnits.length + countQueued(ut => ut !== 'pekerja' && ut !== 'dokter' && ut !== 'perahu_ikan')) >= aiMaxArmy) break;
        const candidates = [];
        if (barak && !barak.underConstruction) candidates.push({ ut: 'tombak', b: barak }, { ut: 'pemanah', b: barak }, { ut: 'kavaleri', b: barak });
        if (tankFac && !tankFac.underConstruction && ft.istana >= 2) {
          candidates.push({ ut: 'pelontar', b: tankFac }, { ut: 'tank_ringan', b: tankFac }, { ut: 'tank_berat', b: tankFac });
        }
        if (airBase && !airBase.underConstruction && ft.istana >= 5) {
          candidates.push({ ut: 'pesawat', b: airBase }, { ut: 'pesawat_tempur', b: airBase }, { ut: 'helikopter', b: airBase });
        }
        if (rocketSilo && !rocketSilo.underConstruction && ft.istana >= 6) {
          candidates.push({ ut: 'roket', b: rocketSilo }, { ut: 'roket_balistik', b: rocketSilo }, { ut: 'roket_anti', b: rocketSilo });
        }
        if (candidates.length === 0) break;
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        aiEnqueueUnit(pick.b, pick.ut, 3);
      }

      // At Lv.7, AI can queue a Combat Doctor if it has a finished Hospital
      if (rsakit && !rsakit.underConstruction && ft.istana >= 7 && (doctors.length + countQueued(ut => ut === 'dokter')) < 1) {
        aiEnqueueUnit(rsakit, 'dokter', 2);
      }

      // Periodically send attack squad toward any hostile kingdom (true free-for-all in 3/4-kingdom matches!)
      f.aiAttackTimer -= tickSec;
      if (f.aiAttackTimer <= 0) {
        f.aiAttackTimer = (30 + Math.random() * 14) * diffCfg.aiAttackMult;
        const targets = S.data.buildings.filter(b => b.hp > 0 && S.isHostile(b.owner, kid));
        const minSquad = S.data.difficulty === 'gampang' ? 4 : isHard ? 2 : 3;
        if (targets.length > 0 && combatUnits.length >= minSquad) {
          const hostileOwners = [...new Set(targets.map(b => b.owner))];
          let chosen = null;
          if (hostileOwners.length > 1 && Math.random() < 0.65) {
            // Actively fight all rival kingdoms in 3/4-kingdom free-for-all wars
            const pickOwner = hostileOwners[Math.floor(Math.random() * hostileOwners.length)];
            const ownerB = targets.filter(b => b.owner === pickOwner);
            chosen = ownerB.find(b => b.type === 'pendopo') || ownerB[Math.floor(Math.random() * ownerB.length)];
          } else {
            chosen = targets[0];
            let minD = Infinity;
            const ox = barak ? barak.x : (pendopo ? pendopo.x : 0);
            const oz = barak ? barak.z : (pendopo ? pendopo.z : 0);
            targets.forEach(tb => {
              const d = Math.hypot(tb.x - ox, tb.z - oz);
              if (d < minD) { minD = d; chosen = tb; }
            });
          }
          const sendCount = isHard ? Math.min(9, combatUnits.length) : Math.min(5, combatUnits.length);
          combatUnits.slice(0, sendCount).forEach(u => {
            u.task = 'attack';
            u.targetId = chosen.id;
            u.path = [];
          });
        }
      }
    });
  }

  function stepSmartPlayerWorkers(dt) {
    smartWorkerTimer -= dt;
    if (smartWorkerTimer > 0) return;
    smartWorkerTimer = 2.0;

    const pid = S.data.playerFactionId;
    const hasSchool = S.data.buildings.some(b => b.owner === pid && b.type === 'sekolah' && !b.underConstruction && b.hp > 0);
    const smartOn = hasSchool || !!(S.data.cheats && S.data.cheats.smartWorkers);
    if (!smartOn) return;

    const workers = S.data.units.filter(u => u.owner === pid && u.hp > 0 && u.type === 'pekerja' && !u.inTransport && !u.inHospital && !u.inPalace);
    if (workers.length === 0) return;

    const unfinished = S.data.buildings.filter(b => b.owner === pid && b.hp > 0 && b.underConstruction);
    const damaged = S.data.buildings.filter(b => b.owner === pid && b.hp > 0 && !b.underConstruction && b.type !== 'pendopo' && b.hp < b.maxHp * 0.96);

    const assignWorkerToResourceKind = (w, kind) => {
      w.buildTargetId = null;
      w.repairTargetId = null;
      if (kind === 'food') {
        const openFarm = S.data.buildings.find(b =>
          b.owner === pid && (b.type === 'sawah' || b.type === 'peternakan') && !b.underConstruction && b.hp > 0 &&
          workers.filter(ow => ow.task === 'farm' && ow.farmBuildingId === b.id).length < (C.BUILDINGS[b.type].maxWorkers || 3)
        );
        if (openFarm) {
          w.task = 'farm'; w.farmBuildingId = openFarm.id; w.resourceTile = null; w.huntAnimalId = null; w.path = [];
          return;
        }
      }
      w.farmBuildingId = null;
      assignNearestResource(w, kind);
    };

    const getLowestKind = () => {
      const r = S.data.resources;
      const entries = [
        { k: 'wood', v: r.wood || 0 },
        { k: 'food', v: r.food || 0 },
        { k: 'gold', v: r.gold || 0 }
      ].sort((a, b) => a.v - b.v);
      return entries;
    };

    // 1. Send idle (or excess) workers to finish any unfinished buildings
    unfinished.forEach(site => {
      const curBuilders = workers.filter(w => w.task === 'build' && w.buildTargetId === site.id).length;
      if (curBuilders >= 2) return;
      const helper = workers.find(w => w.task === 'idle') || (curBuilders === 0 ? workers.find(w => w.task === 'gather' || w.task === 'farm') : null);
      if (helper) {
        helper.task = 'build';
        helper.buildTargetId = site.id;
        helper.repairTargetId = null;
        helper.farmBuildingId = null;
        helper.resourceTile = null;
        helper.huntAnimalId = null;
        helper.path = [];
      }
    });

    // 2. Send idle (or available gatherer if none assigned) to auto-repair damaged friendly buildings (except pendopo which self-repairs)
    damaged.forEach(db => {
      const curRep = workers.filter(w => w.task === 'repair' && w.repairTargetId === db.id).length;
      if (curRep >= 1) return;
      const helper = workers.find(w => w.task === 'idle') || workers.find(w => w.task === 'gather');
      if (helper) {
        helper.task = 'repair';
        helper.repairTargetId = db.id;
        helper.buildTargetId = null;
        helper.farmBuildingId = null;
        helper.resourceTile = null;
        helper.huntAnimalId = null;
        helper.path = [];
      }
    });

    // 3. No worker stays idle: send idle workers to the LOWEST resource!
    const sortedRes = getLowestKind();
    const lowestKind = sortedRes[0].k;
    workers.forEach(w => {
      if (w.task === 'idle') {
        assignWorkerToResourceKind(w, lowestKind);
      }
    });

    // 4. Smart resource balancing: if most abundant resource far exceeds lowest, shift 1 worker over!
    const minItem = sortedRes[0];
    const maxItem = sortedRes[2];
    if ((maxItem.v - minItem.v) >= 70 && maxItem.v > Math.max(40, minItem.v * 1.35)) {
      const countForKind = kind => workers.filter(w =>
        (w.task === 'gather' && w.resourceTile && w.resourceTile.kind === kind) ||
        (kind === 'food' && w.task === 'farm' && w.farmBuildingId)
      ).length;
      if (countForKind(maxItem.k) > 0 && countForKind(minItem.k) < countForKind(maxItem.k)) {
        const donor = workers.find(w =>
          (w.task === 'gather' && w.resourceTile && w.resourceTile.kind === maxItem.k) ||
          (maxItem.k === 'food' && w.task === 'farm' && w.farmBuildingId)
        );
        if (donor) assignWorkerToResourceKind(donor, minItem.k);
      }
    }
  }

  function stepSimulation(dt) {
    if (!S.data.started || S.data.gameOver || S.data.victory) return;

    // Smooth automatic day/night cycle (120s siang, 15s sore, 30s malam, 15s pagi)
    envCycleSec = (envCycleSec + dt) % 180;
    // Automatic random weather every 300s (5 min), rain lasts 30s
    if (rainActiveTimer > 0) {
      rainActiveTimer -= dt;
      if (rainActiveTimer <= 0) {
        rainActiveTimer = 0;
        S.data.env.weather = 'terik';
      }
    } else {
      weatherCycleTimer -= dt;
      if (weatherCycleTimer <= 0) {
        weatherCycleTimer = 300;
        if (Math.random() < 0.85) {
          S.data.env.weather = 'hujan';
          rainActiveTimer = 30;
          if (onToast) onToast('Hujan turun selama 30 detik!');
        }
      }
    }
    const targetRain = S.data.env.weather === 'hujan' ? 1 : 0;
    if (Math.abs(rainBlend - targetRain) > 0.002) {
      rainBlend += (targetRain - rainBlend) * Math.min(1, dt * 0.95);
    } else {
      rainBlend = targetRain;
    }
    applyEnvironment(true);

    // Keep unlimited resource cheats topped up
    if (S.data.cheats && (S.data.cheats.unlimitedPlayer || S.data.cheats.unlimitedAll)) {
      S.data.resources.wood = 99999;
      S.data.resources.food = 99999;
      S.data.resources.gold = 99999;
    }
    if (S.data.cheats && S.data.cheats.unlimitedAll) {
      Object.values(S.data.factions).forEach(f => {
        if (!f || f.defeated) return;
        f.resources.wood = 99999;
        f.resources.food = 99999;
        f.resources.gold = 99999;
      });
    }

    // Advance building training queues (kesuwen instant applies strictly to PLAYER ONLY!)
    const isInstant = !!(S.data.cheats && S.data.cheats.instant);
    const curPid = S.data.playerFactionId;
    for (let bi = 0; bi < S.data.buildings.length; bi++) {
      const b = S.data.buildings[bi];
      if (b.hp <= 0 || !b.trainQueue || !b.trainQueue.length) continue;
      const head = b.trainQueue[0];
      head.elapsed = (isInstant && b.owner === curPid) ? head.duration : (head.elapsed + dt);
      if (head.elapsed >= head.duration) {
        b.trainQueue.shift();
        KON.Network.emit('spawn_unit', { playerId: b.owner, unitType: head.unitType, buildingId: b.id });
      }
    }

    // Advance tech upgrade queues
    if (S.data.techQueues) {
      const tKeys = Object.keys(S.data.techQueues);
      for (let ti = 0; ti < tKeys.length; ti++) {
        const tid = tKeys[ti];
        const tq = S.data.techQueues[tid];
        if (!tq) continue;
        tq.elapsed = isInstant ? tq.duration : (tq.elapsed + dt);
        if (tq.elapsed >= tq.duration) {
          delete S.data.techQueues[tid];
          KON.Network.emit('tech_upgraded', {
            factionId: S.data.playerFactionId,
            techId: tid,
            level: tq.level,
            label: tq.label
          });
        }
      }
    }

    stepAIKingdoms(dt);
    stepSmartPlayerWorkers(dt);

    // Dynamic calm vs tense music mood & war alert decay
    if (combatMoodTimer > 0) combatMoodTimer -= dt;
    if (S.data.lastBattle) {
      S.data.lastBattle.timer -= dt;
      if (S.data.lastBattle.timer <= 0) S.data.lastBattle = null;
    }
    const pid = S.data.playerFactionId;
    let enemyNearBase = false;
    for (let i = 0; i < S.data.units.length && !enemyNearBase; i++) {
      const e = S.data.units[i];
      if (e.hp <= 0 || !S.isHostile(e.owner, pid)) continue;
      for (let j = 0; j < S.data.buildings.length; j++) {
        const pb = S.data.buildings[j];
        if (pb.owner === pid && pb.hp > 0 && Math.hypot(e.x - pb.x, e.z - pb.z) < 20) {
          enemyNearBase = true;
          break;
        }
      }
    }
    isUnderAttack = combatMoodTimer > 0 || enemyNearBase;
    if (KON.Audio) KON.Audio.setMusicMood(isUnderAttack ? 'battle' : 'calm');

    // Palace/Tower defense arrows/rockets, Peternakan food production, & Rumah Sakit healing
    S.data.buildings.forEach(b => {
      if (b.hp <= 0 || b.underConstruction) return;
      if (b.type === 'pendopo') {
        // Palace (Istana) automatically self-repairs without needing workers!
        if (b.hp < b.maxHp) {
          b.hp = Math.min(b.maxHp, b.hp + (8 + (b.level || 1) * 3) * dt);
        }
        const def = C.BUILDINGS.pendopo;
        const pRange = (def.range || 13.5) + Math.min(4, (b.level - 1) * 0.6);
        b.attackCd = (b.attackCd || 0) - dt;
        if (b.attackCd <= 0) {
          const enemy = findNearestEnemy(b.x, b.z, b.owner, pRange);
          if (enemy) {
            const pLv = b.level || 1;
            const bonus = (b.garrison ? b.garrison.length * 6 : 0);
            const pDmg = (def.attack || 24) + (pLv - 1) * 8 + bonus;
            b.attackCd = Math.max(0.75, (def.cooldown || 1.25) - pLv * 0.05);
            if (pLv >= 5) {
              applyDamage(enemy, pDmg, b.owner);
              dealSplashDamage(enemy.x, enemy.z, b.owner, 2.2, pDmg * 0.7);
              FX.spawnCombatEffect('rocket', { x: b.x, y: b.y + 4.4, z: b.z }, { x: enemy.x, y: S.getHeightAt(enemy.x, enemy.z) + 0.7, z: enemy.z });
              if (KON.Audio) KON.Audio.playEraSfx(pLv >= 7 ? 'plasma' : 'rocket', 0.24);
            } else {
              applyDamage(enemy, pDmg, b.owner);
              FX.spawnCombatEffect('arrow', { x: b.x, y: b.y + 4.1, z: b.z }, { x: enemy.x, y: S.getHeightAt(enemy.x, enemy.z) + 0.7, z: enemy.z });
              if (KON.Audio) KON.Audio.playSpatial('arrow', b.x, b.z, controls.target, 32);
            }
          }
        }
      } else if (b.type === 'menara') {
        const def = C.BUILDINGS.menara;
        const isRocketTower = b.level >= 5;
        const effRange = isRocketTower ? def.range + 4.5 : def.range;
        b.attackCd -= dt;
        if (b.attackCd <= 0) {
          const enemy = findNearestEnemy(b.x, b.z, b.owner, effRange);
          if (enemy) {
            b.attackCd = isRocketTower ? def.cooldown * 1.12 : def.cooldown;
            if (isRocketTower) {
              const dmg = def.attack + (b.level - 1) * 14;
              const hBoost = Math.min(1.4, (b.level - 1) * 0.25);
              applyDamage(enemy, dmg, b.owner);
              dealSplashDamage(enemy.x, enemy.z, b.owner, b.level >= 7 ? 3.2 : 2.6, dmg);
              FX.spawnCombatEffect('rocket', { x: b.x, y: b.y + 3.8 + hBoost, z: b.z }, { x: enemy.x, y: S.getHeightAt(enemy.x, enemy.z) + 0.7, z: enemy.z });
              if (KON.Audio) KON.Audio.playEraSfx(b.level >= 7 ? 'plasma' : 'rocket', 0.28);
            } else {
              applyDamage(enemy, def.attack + (b.level - 1) * 6, b.owner);
              FX.spawnCombatEffect('arrow', { x: b.x, y: b.y + 3.4, z: b.z }, { x: enemy.x, y: S.getHeightAt(enemy.x, enemy.z) + 0.7, z: enemy.z });
              if (KON.Audio) KON.Audio.playSpatial('arrow', b.x, b.z, controls.target, 28);
            }
          }
        }
      } else if (b.type === 'rumah_sakit') {
        const def = C.BUILDINGS.rumah_sakit;
        const healRate = def.healRate + (b.level - 1) * 5;
        if (b.garrison && b.garrison.length > 0) {
          const fullIds = [];
          b.garrison.forEach(uid => {
            const gu = S.data.units.find(x => x.id === uid && x.hp > 0);
            if (!gu) { fullIds.push(uid); return; }
            gu.hp = Math.min(gu.maxHp, gu.hp + healRate * dt);
            if (gu.hp >= gu.maxHp) fullIds.push(uid);
          });
          fullIds.forEach(uid => ejectFromHospital(b.id, uid));
        }
        // Gentle aura heal for injured friendly ground units nearby
        const auraRate = (def.auraHeal || 4) + (b.level - 1) * 1.2;
        for (let ui = 0; ui < S.data.units.length; ui++) {
          const hu = S.data.units[ui];
          if (hu.hp <= 0 || hu.hp >= hu.maxHp || hu.inTransport || hu.inHospital || hu.inPalace || hu.isWater) continue;
          if (S.isAllied(hu.owner, b.owner) && Math.hypot(hu.x - b.x, hu.z - b.z) <= 5.5) {
            hu.hp = Math.min(hu.maxHp, hu.hp + auraRate * dt);
          }
        }
      }
    });

    // Wild animals gentle roaming (rusa & banteng)
    if (S.data.animals) {
      for (let ai = 0; ai < S.data.animals.length; ai++) {
        const a = S.data.animals[ai];
        if (!a.alive) continue;
        a.wanderTimer -= dt;
        if (a.wanderTimer <= 0) {
          a.wanderTimer = 3.5 + Math.random() * 5.0;
          const ang = Math.random() * Math.PI * 2;
          const rad = Math.random() * 4.2;
          const tx = a.homeX + Math.cos(ang) * rad;
          const tz = a.homeZ + Math.sin(ang) * rad;
          const tg = C.worldToGrid(tx, tz);
          const tile = S.getTile(tg.gx, tg.gz);
          if (tile && tile.terrain !== 'water') {
            a.targetX = tx;
            a.targetZ = tz;
          }
        }
        const adx = a.targetX - a.x, adz = a.targetZ - a.z;
        const adist = Math.hypot(adx, adz);
        if (adist > 0.25) {
          const sp = a.type === 'banteng' ? 1.05 : 1.55;
          const nx = a.x + (adx / adist) * Math.min(adist, sp * dt);
          const nz = a.z + (adz / adist) * Math.min(adist, sp * dt);
          const ng = C.worldToGrid(nx, nz);
          const ntile = S.getTile(ng.gx, ng.gz);
          if (ntile && ntile.terrain !== 'water') {
            a.x = nx; a.z = nz;
            a.y = S.getHeightAt(nx, nz);
            a.rotY = Math.atan2(adx, adz);
            a.walkPhase += dt * (a.type === 'banteng' ? 5.2 : 7.5);
            a._moving = true;
          } else {
            a.targetX = a.x; a.targetZ = a.z; a._moving = false;
          }
        } else {
          a._moving = false;
        }
      }
    }

    const activeBuilders = {};
    const activeFarmers = {};
    for (let i = 0; i < S.data.units.length; i++) {
      const u = S.data.units[i];
      if (u.hp <= 0 || u.inTransport || u.inHospital || u.inPalace) continue;
      if (u.attackCd > 0) u.attackCd -= dt;

      if (u.animPhase !== 'idle') {
        u.animTimer += dt;
        if (u.animPhase === 'raise' && u.animTimer >= 0.14) { u.animPhase = 'strike'; u.animTimer = 0; }
        else if (u.animPhase === 'strike' && u.animTimer >= 0.12) { u.animPhase = 'recover'; u.animTimer = 0; }
        else if (u.animPhase === 'recover' && u.animTimer >= 0.18) { u.animPhase = 'idle'; u.animTimer = 0; }
      }

      // Entering Rumah Sakit to heal HP
      if (u.task === 'enter_hospital' && u.hospitalTargetId) {
        const hb = S.data.buildings.find(b => b.id === u.hospitalTargetId && b.hp > 0 && b.type === 'rumah_sakit');
        if (!hb) { u.hospitalTargetId = null; u.task = 'idle'; }
        else {
          const hd = Math.hypot(hb.x - u.x, hb.z - u.z);
          if (hd > 3.1) {
            moveTowards(u, hb.x, hb.z, dt);
          } else {
            if (!hb.garrison) hb.garrison = [];
            const cap = C.BUILDINGS.rumah_sakit.healCap || 6;
            if (hb.garrison.length < cap) {
              u.inHospital = hb.id;
              u.hospitalTargetId = null;
              u.task = 'idle';
              u.path = [];
              hb.garrison.push(u.id);
              const um = unitMeshes.get(u.id);
              if (um) um.visible = false;
              S.data.selectedUnitIds = S.data.selectedUnitIds.filter(id => id !== u.id);
              if (S.data.selection && S.data.selection.kind === 'unit' && S.data.selection.id === u.id) {
                S.data.selection = null;
              }
              updateSelectionRings();
              FX.spawnCombatEffect('heal', { x: hb.x, y: hb.y + 0.8, z: hb.z });
              if (u.owner === pid && KON.Audio) KON.Audio.play('select');
              if (u.owner === pid && onToast) onToast('Pasukan masuk Rumah Sakit untuk dirawat');
              if (onUiSync) onUiSync();
            } else {
              u.hospitalTargetId = null; u.task = 'idle';
              if (u.owner === pid && onToast) onToast('Rumah Sakit sedang penuh (maks 6)!');
            }
          }
          continue;
        }
      }

      // Entering Pendopo/Istana to shelter workers during war
      if (u.task === 'enter_palace' && u.palaceTargetId) {
        const pb = S.data.buildings.find(b => b.id === u.palaceTargetId && b.hp > 0 && b.type === 'pendopo');
        if (!pb) { u.palaceTargetId = null; u.task = 'idle'; }
        else {
          const pd = Math.hypot(pb.x - u.x, pb.z - u.z);
          if (pd > 3.6) {
            moveTowards(u, pb.x, pb.z, dt);
          } else {
            if (!pb.garrison) pb.garrison = [];
            u.inPalace = pb.id;
            u.palaceTargetId = null;
            u.task = 'idle';
            u.path = [];
            if (!pb.garrison.includes(u.id)) pb.garrison.push(u.id);
            const um = unitMeshes.get(u.id);
            if (um) um.visible = false;
            S.data.selectedUnitIds = S.data.selectedUnitIds.filter(id => id !== u.id);
            if (S.data.selection && S.data.selection.kind === 'unit' && S.data.selection.id === u.id) {
              S.data.selection = null;
            }
            updateSelectionRings();
            if (onUiSync) onUiSync();
          }
          continue;
        }
      }

      // Boarding Kapal Angkut or Helikopter (smooth landing animation for Helicopter!)
      if (u.task === 'board_ship' && u.boardTargetId) {
        const ship = S.data.units.find(x => x.id === u.boardTargetId && x.hp > 0 && x.isTransport);
        if (!ship) { u.boardTargetId = null; u.task = 'idle'; }
        else {
          const isHeli = !!ship.isAir;
          const sd = Math.hypot(ship.x - u.x, ship.z - u.z);
          if (isHeli && sd < 7.0) {
            ship._landHoldTimer = Math.max(ship._landHoldTimer || 0, 0.9);
          }
          if (sd > (isHeli ? 2.6 : 4.2)) {
            moveTowards(u, ship.x, ship.z, dt);
          } else if (isHeli && ship._airAlt != null && ship._airAlt > S.getHeightAt(ship.x, ship.z) + 1.25) {
            // Wait right underneath while helicopter finishes descending to the ground!
            ship._landHoldTimer = Math.max(ship._landHoldTimer || 0, 0.9);
            u.rotY = Math.atan2(ship.x - u.x, ship.z - u.z);
          } else {
            if (!ship.passengers) ship.passengers = [];
            const cap = ship.capacity || 8;
            if (ship.passengers.length < cap) {
              u.inTransport = ship.id;
              u.boardTargetId = null;
              u.task = 'idle';
              u.path = [];
              ship.passengers.push(u.id);
              if (isHeli) ship._landHoldTimer = Math.max(ship._landHoldTimer || 0, 0.65);
              const um = unitMeshes.get(u.id);
              if (um) um.visible = false;
              S.data.selectedUnitIds = S.data.selectedUnitIds.filter(id => id !== u.id);
              if (S.data.selection && S.data.selection.kind === 'unit' && S.data.selection.id === u.id) {
                S.data.selection = null;
              }
              updateSelectionRings();
              FX.spawnCombatEffect(isHeli ? 'dust' : 'water_splash', { x: ship.x, y: isHeli ? S.getHeightAt(ship.x, ship.z) + 0.2 : 0.1, z: ship.z });
              if (u.owner === pid && KON.Audio) KON.Audio.play('select');
              if (u.owner === pid && onToast) onToast(`Naik ke ${isHeli ? 'Helikopter' : 'Kapal Angkut'} (${ship.passengers.length}/${cap})`);
              if (onUiSync) onUiSync();
            } else {
              u.boardTargetId = null; u.task = 'idle';
              if (u.owner === pid && onToast) onToast((isHeli ? 'Helikopter' : 'Kapal Angkut') + ' sudah penuh!');
            }
          }
          continue;
        }
      }

      // Transport Ship / Helicopter auto-unload when arriving at target spot
      if (u.isTransport && u.unloadTargetPos) {
        const td = Math.hypot(u.unloadTargetPos.shoreX - u.x, u.unloadTargetPos.shoreZ - u.z);
        if (td < (u.isAir ? 1.8 : 2.9)) {
          if (u.isAir) {
            u._pendingUnload = { x: u.unloadTargetPos.x, z: u.unloadTargetPos.z, unitId: null };
            u._landHoldTimer = 2.4;
            u.unloadTargetPos = null;
          } else {
            performTransportUnload(u, null, u.unloadTargetPos.x, u.unloadTargetPos.z);
          }
          u.task = 'idle'; u.targetPos = null; u.path = [];
          continue;
        } else {
          moveTowards(u, u.unloadTargetPos.shoreX, u.unloadTargetPos.shoreZ, dt);
          continue;
        }
      }

      // Fishing boat AI — UNLIMITED ocean/river fish stock (sea is vast!)
      if (u.type === 'perahu_ikan' && u.owner === pid && (u.task === 'gather' || u.task === 'return')) {
        if (u.task === 'gather' && u.resourceTile) {
          const wp = C.gridToWorld(u.resourceTile.gx, u.resourceTile.gz);
          if (Math.hypot(wp.x - u.x, wp.z - u.z) > 1.9) moveTowards(u, wp.x, wp.z, dt);
          else {
            const prev = Math.floor(u.gatherTimer / 0.8);
            u.gatherTimer += dt;
            if (Math.floor(u.gatherTimer / 0.8) > prev) FX.spawnCombatEffect('water_splash', { x: wp.x, y: 0.05, z: wp.z });
            if (u.gatherTimer >= 2.0) {
              u.gatherTimer = 0;
              u.carryType = 'food'; u.carryAmount = u.gatherRate; u.task = 'return'; u.path = [];
            }
          }
        } else if (u.task === 'return') {
          const dock = findNearestDock(u.x, u.z, pid);
          if (dock) {
            const wt = S.findAdjacentWaterTile(dock.gx, dock.gz);
            const dp = C.gridToWorld(wt.gx, wt.gz);
            if (Math.hypot(dp.x - u.x, dp.z - u.z) > 2.3) moveTowards(u, dp.x, dp.z, dt);
            else {
              S.data.resources.food += u.carryAmount;
              u.carryAmount = 0; u.carryType = null; u.path = [];
              FX.spawnCombatEffect('water_splash', { x: u.x, y: 0.05, z: u.z });
              if (u.resourceTile) u.task = 'gather';
              else assignNearestFishSpot(u);
            }
          }
        }
        continue;
      }

      // Combat Doctor (Lv.7+): auto-heals wounded friendly/allied ground units during battle!
      if (u.isDoctor) {
        let patient = null;
        let lowestRatio = 0.99;
        for (let pi = 0; pi < S.data.units.length; pi++) {
          const fu = S.data.units[pi];
          if (fu.id === u.id || fu.hp <= 0 || fu.hp >= fu.maxHp || fu.inTransport || fu.inHospital || fu.inPalace || fu.isWater || fu.isAir) continue;
          if (!S.isAllied(fu.owner, u.owner)) continue;
          const d = Math.hypot(fu.x - u.x, fu.z - u.z);
          if (d <= (u.healRange || 7.5)) {
            const r = fu.hp / fu.maxHp;
            if (r < lowestRatio) { lowestRatio = r; patient = fu; }
          }
        }
        if (patient) {
          patient.hp = Math.min(patient.maxHp, patient.hp + (u.healRate || 28) * dt);
          u.rotY = Math.atan2(patient.x - u.x, patient.z - u.z);
          u._healFxTimer = (u._healFxTimer || 0) - dt;
          if (u._healFxTimer <= 0) {
            u._healFxTimer = 1.1;
            FX.spawnCombatEffect('heal', { x: patient.x, y: S.getHeightAt(patient.x, patient.z) + 0.35, z: patient.z });
          }
        }
        if (u.task === 'move' && u.targetPos) {
          if (Math.hypot(u.targetPos.x - u.x, u.targetPos.z - u.z) > 0.6) moveTowards(u, u.targetPos.x, u.targetPos.z, dt);
          else { u.task = 'idle'; u.targetPos = null; u.path = []; }
        } else if (u.task === 'patrol' && u.patrolA && u.patrolB) {
          const dest = u.patrolLeg === 'B' ? u.patrolB : u.patrolA;
          if (Math.hypot(dest.x - u.x, dest.z - u.z) > 0.9) moveTowards(u, dest.x, dest.z, dt);
          else { u.patrolLeg = u.patrolLeg === 'B' ? 'A' : 'B'; u.path = []; }
        } else if (!patient && !u.holdFire) {
          // Follow nearest wounded ally within 16 units
          let farHurt = null, farD = 16;
          for (let pi = 0; pi < S.data.units.length; pi++) {
            const fu = S.data.units[pi];
            if (fu.id === u.id || fu.hp <= 0 || fu.hp >= fu.maxHp || fu.inTransport || fu.inHospital || fu.inPalace || fu.isWater || fu.isAir) continue;
            if (!S.isAllied(fu.owner, u.owner)) continue;
            const d = Math.hypot(fu.x - u.x, fu.z - u.z);
            if (d < farD) { farD = d; farHurt = fu; }
          }
          if (farHurt) moveTowards(u, farHurt.x, farHurt.z, dt);
        }
        continue;
      }

      // Land worker hunting wild animals (rusa / banteng)
      if (u.type === 'pekerja' && u.task === 'build' && u.buildTargetId) {
        const tb = S.data.buildings.find(x => x.id === u.buildTargetId && x.hp > 0);
        if (!tb || !tb.underConstruction) {
          u.buildTargetId = null;
          u.task = 'idle';
          u._buildingActive = false;
        } else {
          const bd = Math.hypot(tb.x - u.x, tb.z - u.z);
          const reach = (tb.footprint || 1) * 1.15 + 2.35;
          if (bd > reach) {
            u._buildingActive = false;
            moveTowards(u, tb.x, tb.z, dt);
          } else {
            u._buildingActive = true;
            u.rotY = Math.atan2(tb.x - u.x, tb.z - u.z);
            activeBuilders[tb.id] = (activeBuilders[tb.id] || 0) + 1;
            u._buildSparkTimer = (u._buildSparkTimer || 0) + dt;
            if (u._buildSparkTimer >= 0.65) {
              u._buildSparkTimer = 0;
              FX.spawnCombatEffect('build_dust', { x: tb.x + (Math.random() - 0.5) * tb.footprint, y: tb.y + 0.35, z: tb.z + (Math.random() - 0.5) * tb.footprint });
              if (u.owner === pid && KON.Audio) KON.Audio.playSpatial('chop', tb.x, tb.z, controls.target, 22);
            }
          }
        }
        continue;
      }

      // Land worker repairing damaged friendly buildings
      if (u.type === 'pekerja' && u.task === 'repair' && u.repairTargetId) {
        const rb = S.data.buildings.find(x => x.id === u.repairTargetId && x.hp > 0 && !x.underConstruction);
        if (!rb || rb.hp >= rb.maxHp) {
          u.repairTargetId = null;
          u.task = 'idle';
          u._repairingActive = false;
        } else {
          const rd = Math.hypot(rb.x - u.x, rb.z - u.z);
          const reach = (rb.footprint || 1) * 1.15 + 2.35;
          if (rd > reach) {
            u._repairingActive = false;
            moveTowards(u, rb.x, rb.z, dt);
          } else {
            u._repairingActive = true;
            u.rotY = Math.atan2(rb.x - u.x, rb.z - u.z);
            rb.hp = Math.min(rb.maxHp, rb.hp + (18 + (u.tier || 1) * 4) * dt);
            u._buildSparkTimer = (u._buildSparkTimer || 0) + dt;
            if (u._buildSparkTimer >= 0.72) {
              u._buildSparkTimer = 0;
              FX.spawnCombatEffect('build_dust', { x: rb.x + (Math.random() - 0.5) * rb.footprint, y: rb.y + 0.35, z: rb.z + (Math.random() - 0.5) * rb.footprint });
              if (u.owner === pid && KON.Audio) KON.Audio.playSpatial('chop', rb.x, rb.z, controls.target, 22);
            }
          }
        }
        continue;
      }

      // Land worker farming Sawah or Peternakan (only produces food when actively tended!)
      if (u.type === 'pekerja' && u.task === 'farm' && u.farmBuildingId) {
        const fb = S.data.buildings.find(x => x.id === u.farmBuildingId && x.hp > 0 && !x.underConstruction && (x.type === 'sawah' || x.type === 'peternakan'));
        if (!fb) {
          u.farmBuildingId = null;
          u._farmingActive = false;
          u.task = 'idle';
        } else {
          const fd = Math.hypot(fb.x - u.x, fb.z - u.z);
          const reach = (fb.footprint || 2) * 1.15 + 1.8;
          if (fd > reach) {
            u._farmingActive = false;
            moveTowards(u, fb.x, fb.z, dt);
          } else {
            u._farmingActive = true;
            u.rotY = Math.atan2(fb.x - u.x, fb.z - u.z);
            activeFarmers[fb.id] = (activeFarmers[fb.id] || 0) + 1;
            u._farmFxTimer = (u._farmFxTimer || 0) + dt;
            if (u._farmFxTimer >= 1.15) {
              u._farmFxTimer = 0;
              if (u.owner === pid) FX.spawnCombatEffect('dust', { x: fb.x + (Math.random() - 0.5) * 1.4, y: fb.y + 0.28, z: fb.z + (Math.random() - 0.5) * 1.4 });
            }
          }
        }
        continue;
      }

      if (u.type === 'pekerja' && u.task === 'hunt') {
        const animal = S.data.animals ? S.data.animals.find(a => a.id === u.huntAnimalId && a.alive) : null;
        if (!animal) {
          u.huntAnimalId = null;
          assignNearestResource(u, 'food');
        } else {
          const hd = Math.hypot(animal.x - u.x, animal.z - u.z);
          if (hd > 1.8) {
            moveTowards(u, animal.x, animal.z, dt);
          } else {
            u.rotY = Math.atan2(animal.x - u.x, animal.z - u.z);
            u.gatherTimer += dt;
            if (u.gatherTimer >= 0.7) {
              u.gatherTimer = 0;
              u.animPhase = 'strike'; u.animTimer = 0;
              animal.hp -= 20;
              if (u.owner === pid && KON.Audio) KON.Audio.playSpatial('sword', animal.x, animal.z, controls.target, 18);
              FX.spawnCombatEffect('dust', { x: animal.x, y: animal.y + 0.4, z: animal.z });
              if (animal.hp <= 0) {
                animal.alive = false;
                const am = animalMeshes.get(animal.id);
                if (am) { worldGroup.remove(am); animalMeshes.delete(animal.id); }
                u.huntAnimalId = null;
                u.carryType = 'food';
                u.carryAmount = animal.foodAmount || 100;
                u.task = 'return';
                u.resourceTile = null;
                u.path = [];
                if (u.owner === pid && onToast) onToast(`Buruan didapat! +${u.carryAmount} Pangan dibawa ke Pendopo`);
              }
            }
          }
        }
        continue;
      }

      // Land worker gather & return loop with FINITE resource depletion!
      if (u.type === 'pekerja' && (u.task === 'gather' || u.task === 'return')) {
        const ownerPendopo = S.data.buildings.find(b => b.owner === u.owner && b.type === 'pendopo' && b.hp > 0);
        const ownerRes = S.getFactionRes(u.owner);
        if (u.task === 'gather' && u.resourceTile) {
          const tile = S.getTile(u.resourceTile.gx, u.resourceTile.gz);
          const expectedTerrain = u.resourceTile.kind === 'wood' ? 'forest' : u.resourceTile.kind === 'food' ? 'paddy' : 'gold';
          if (!tile || tile.terrain !== expectedTerrain || (tile.resourceAmount != null && tile.resourceAmount <= 0)) {
            assignNearestResource(u, u.resourceTile.kind);
          } else {
            const wp = C.gridToWorld(u.resourceTile.gx, u.resourceTile.gz);
            if (Math.hypot(wp.x - u.x, wp.z - u.z) > 2.05) {
              moveTowards(u, wp.x, wp.z, dt);
            } else {
              const prevStep = Math.floor(u.gatherTimer / 0.55);
              u.gatherTimer += dt;
              u.rotY = Math.atan2(wp.x - u.x, wp.z - u.z);
              if (u.owner === pid && Math.floor(u.gatherTimer / 0.55) > prevStep && KON.Audio) {
                KON.Audio.playSpatial('chop', wp.x, wp.z, controls.target, 18);
              }
              if (u.gatherTimer >= 1.5) {
                u.gatherTimer = 0;
                const avail = tile.resourceAmount != null ? tile.resourceAmount : u.gatherRate;
                const take = Math.min(u.gatherRate, avail);
                if (tile.resourceAmount != null) tile.resourceAmount -= take;
                u.carryType = u.resourceTile.kind;
                u.carryAmount = take;
                u.task = 'return';
                u.path = [];
                if (u.owner === pid) FX.spawnCombatEffect('dust', { x: wp.x, y: S.getHeightAt(wp.x, wp.z) + 0.3, z: wp.z });
                if (tile.resourceAmount != null && tile.resourceAmount <= 0) {
                  const rKind = u.resourceTile.kind;
                  if (S.depleteResourceTile(u.resourceTile.gx, u.resourceTile.gz)) {
                    updateDepletedTileVisual(u.resourceTile.gx, u.resourceTile.gz);
                    if (u.owner === pid && onToast) {
                      const label = rKind === 'wood' ? 'Hutan kayu' : rKind === 'food' ? 'Sawah' : 'Tambang emas';
                      onToast(`${label} habis! Pekerja berpindah lokasi`);
                    }
                  }
                  u.resourceTile = null;
                }
              }
            }
          }
        } else if (u.task === 'return' && ownerPendopo) {
          if (Math.hypot(ownerPendopo.x - u.x, ownerPendopo.z - u.z) > 3.2) {
            moveTowards(u, ownerPendopo.x, ownerPendopo.z, dt);
          } else {
            const ct = u.carryType || 'wood';
            ownerRes[ct] = (ownerRes[ct] || 0) + u.carryAmount;
            u.carryAmount = 0; u.carryType = null; u.path = [];
            if (u.resourceTile) u.task = 'gather';
            else assignNearestResource(u, ct);
          }
        }
        continue;
      }

      // Combat targeting (respects holdFire & attacks enemies during patrol; helicopter fights while airborne!)
      const canFightTransport = !u.isTransport || (u.type === 'helikopter' && (u._airAlt == null || u._airAlt > S.getHeightAt(u.x, u.z) + 2.0));
      let target = null;
      if (!u.holdFire && u.targetId && u.type !== 'perahu_ikan' && canFightTransport && !u.isDoctor) {
        target = S.data.units.find(t => t.id === u.targetId && t.hp > 0 && !t.inTransport && !t.inHospital && !t.inPalace && S.isHostile(t.owner, u.owner)) ||
                 S.data.buildings.find(t => t.id === u.targetId && t.hp > 0 && S.isHostile(t.owner, u.owner));
        if (!target) u.targetId = null;
      }
      if (!u.holdFire && !target && u.task !== 'move' && u.type !== 'perahu_ikan' && canFightTransport && !u.isDoctor) {
        const aggro = u.type === 'pekerja' ? 0 : (u.isAir ? 17.5 : u.isRocket ? 19.5 : u.isShipCombat ? 15.0 : u.isSiege ? 15.5 : 12.5);
        if (aggro > 0) target = findNearestEnemy(u.x, u.z, u.owner, aggro);
      }

      if (target) {
        const dist = Math.hypot(target.x - u.x, target.z - u.z);
        const effRange = u.range + (target.footprint ? target.footprint * 0.65 : 0);
        if (dist > effRange) {
          moveTowards(u, target.x, target.z, dt);
        } else {
          u.rotY = Math.atan2(target.x - u.x, target.z - u.z);
          if (u.attackCd <= 0) {
            u.attackCd = u.cooldown;
            const uTier = u.tier || S.getFactionTech(u.owner).senjata || 1;
            const sy = u.isAir ? 6.0 : (u.isWater ? 1.0 : S.getHeightAt(u.x, u.z) + 1.25);
            const ty = target.footprint ? S.getHeightAt(target.x, target.z) + 0.5 : (target.isAir ? 6.0 : target.isWater ? 0.5 : S.getHeightAt(target.x, target.z) + 0.75);
            if (u.isAir) {
              applyDamage(target, u.attack, u.owner);
              if (u.splashRadius > 0) dealSplashDamage(target.x, target.z, u.owner, u.splashRadius, u.attack);
              FX.spawnCombatEffect('bomb', { x: u.x, y: sy, z: u.z }, { x: target.x, y: ty, z: target.z });
              if (KON.Audio) KON.Audio.playEraSfx(u.type === 'pesawat_tempur' || u.type === 'helikopter' ? 'rocket' : 'plasma', 0.25);
            } else if (u.isRocket) {
              u.animPhase = 'strike'; u.animTimer = 0;
              applyDamage(target, u.attack, u.owner);
              if (u.splashRadius > 0) dealSplashDamage(target.x, target.z, u.owner, u.splashRadius, u.attack);
              FX.spawnCombatEffect('rocket', { x: u.x, y: sy + 0.6, z: u.z }, { x: target.x, y: ty, z: target.z });
              if (KON.Audio) KON.Audio.playEraSfx(uTier >= 7 ? 'plasma' : 'rocket', 0.28);
            } else if (u.isSiege || u.isShipCombat) {
              u.animPhase = 'strike'; u.animTimer = 0;
              applyDamage(target, u.attack, u.owner);
              if (u.splashRadius > 0) dealSplashDamage(target.x, target.z, u.owner, u.splashRadius, u.attack);
              FX.spawnCombatEffect('boulder', { x: u.x, y: sy + 0.3, z: u.z }, { x: target.x, y: ty, z: target.z });
              if (KON.Audio) KON.Audio.playSpatial('cannon', u.x, u.z, controls.target, 36);
            } else if (u.type === 'pemanah' && uTier >= 5) {
              u.animPhase = 'strike'; u.animTimer = 0;
              const sRad = uTier >= 7 ? 2.8 : 2.3;
              applyDamage(target, u.attack, u.owner);
              dealSplashDamage(target.x, target.z, u.owner, sRad, u.attack);
              FX.spawnCombatEffect('rocket', { x: u.x, y: sy + 0.35, z: u.z }, { x: target.x, y: ty, z: target.z });
              if (KON.Audio) KON.Audio.playEraSfx(uTier >= 7 ? 'plasma' : 'rocket', 0.24);
            } else if (uTier >= 4 && (u.type === 'tombak' || u.type === 'pemanah')) {
              u.animPhase = 'strike'; u.animTimer = 0;
              applyDamage(target, u.attack, u.owner);
              FX.spawnCombatEffect('bullet', { x: u.x, y: sy, z: u.z }, { x: target.x, y: ty, z: target.z });
              if (KON.Audio) KON.Audio.playEraSfx(uTier >= 7 ? 'plasma' : 'rifle', 0.22);
            } else if (u.type === 'pemanah') {
              u.animPhase = 'strike'; u.animTimer = 0;
              applyDamage(target, u.attack, u.owner);
              FX.spawnCombatEffect('arrow', { x: u.x, y: sy, z: u.z }, { x: target.x, y: ty, z: target.z });
              if (KON.Audio) KON.Audio.playSpatial('arrow', u.x, u.z, controls.target, 28);
            } else {
              u.animPhase = 'raise'; u.animTimer = 0;
              applyDamage(target, u.attack, u.owner);
              FX.spawnCombatEffect('slash', { x: u.x, y: sy - 0.3, z: u.z }, { x: target.x, y: ty, z: target.z });
              if (KON.Audio) KON.Audio.playSpatial('sword', u.x, u.z, controls.target, 24);
              if (Math.random() < 0.45) FX.spawnCombatEffect('spark', { x: target.x, y: ty, z: target.z });
            }
          }
        }
      } else if (u.task === 'patrol' && u.patrolA && u.patrolB) {
        const dest = u.patrolLeg === 'B' ? u.patrolB : u.patrolA;
        if (Math.hypot(dest.x - u.x, dest.z - u.z) > 0.95) {
          moveTowards(u, dest.x, dest.z, dt);
        } else {
          u.patrolLeg = u.patrolLeg === 'B' ? 'A' : 'B';
          u.path = [];
        }
      } else if (u.task === 'move' && u.targetPos) {
        if (Math.hypot(u.targetPos.x - u.x, u.targetPos.z - u.z) > 0.55) {
          moveTowards(u, u.targetPos.x, u.targetPos.z, dt);
        } else {
          u.task = 'idle'; u.targetPos = null; u.path = [];
        }
      }
    }

    // Advance construction sites driven by active worker builders (more workers = faster; kesuwen = 1 worker instant!)
    for (let bi = 0; bi < S.data.buildings.length; bi++) {
      const b = S.data.buildings[bi];
      if (!b.underConstruction || b.hp <= 0) continue;
      const cnt = activeBuilders[b.id] || 0;
      if (cnt <= 0) continue;
      if (isInstant && b.owner === pid) {
        b.buildProgress = 1;
      } else {
        const mult = 1 + (cnt - 1) * 0.65;
        b.buildProgress = Math.min(1, (b.buildProgress || 0) + (dt * mult) / Math.max(1, b.buildTime || 8));
      }
      const targetHp = Math.round(b.maxHp * (0.12 + 0.88 * b.buildProgress));
      if (targetHp > b.hp) b.hp = targetHp;
      if (b.buildProgress >= 1) {
        b.underConstruction = false;
        b.buildProgress = 1;
        b.hp = Math.max(b.hp, b.maxHp);
        removeRubbleForBuilding(b.id);
        const bm = buildingMeshes.get(b.id);
        if (bm) {
          const by = b.type === 'jembatan' ? 0.08 : S.getHeightAt(b.x, b.z);
          bm.scale.set(1, 1, 1);
          bm.position.y = by;
          if (bm.userData.hpBar) bm.userData.hpBar.visible = true;
        }
        FX.spawnCombatEffect('upgrade_aura', { x: b.x, y: b.y + 0.35, z: b.z });
        if (b.owner === pid) {
          if (KON.Audio) KON.Audio.play('build');
          if (onToast) onToast(C.BUILDINGS[b.type].name + ' selesai dibangun!');
        }
        // Release workers that were building this structure; auto-farm Sawah & Peternakan!
        const isFarmSite = (b.type === 'sawah' || b.type === 'peternakan');
        let autoFarmAssigned = 0;
        const farmCap = (C.BUILDINGS[b.type] && C.BUILDINGS[b.type].maxWorkers) || 3;
        for (let wi = 0; wi < S.data.units.length; wi++) {
          const wu = S.data.units[wi];
          if (wu.buildTargetId === b.id) {
            wu.buildTargetId = null;
            wu._buildingActive = false;
            if (wu.task === 'build') {
              if (isFarmSite && autoFarmAssigned < farmCap) {
                wu.task = 'farm';
                wu.farmBuildingId = b.id;
                autoFarmAssigned++;
              } else {
                wu.task = 'idle';
              }
            }
          }
        }
        if (onUiSync) onUiSync();
      }
    }

    // Worker-driven food production for BOTH Sawah & Peternakan (0 workers = 0 food!)
    for (let bi = 0; bi < S.data.buildings.length; bi++) {
      const b = S.data.buildings[bi];
      if (b.underConstruction || b.hp <= 0 || (b.type !== 'sawah' && b.type !== 'peternakan')) continue;
      const wCnt = activeFarmers[b.id] || 0;
      if (wCnt <= 0) continue;
      const def = C.BUILDINGS[b.type];
      b.foodAccum = (b.foodAccum || 0) + (def.foodPerSec + (b.level - 1) * 0.8) * wCnt * dt;
      if (b.foodAccum >= 1) {
        const add = Math.floor(b.foodAccum);
        b.foodAccum -= add;
        const res = S.getFactionRes(b.owner);
        res.food = (res.food || 0) + add;
      }
    }

    // Soft separation (same domain only, skip air/transported/hospitalized units!)
    for (let i = 0; i < S.data.units.length; i++) {
      const a = S.data.units[i];
      if (a.isAir || a.inTransport || a.inHospital || a.inPalace) continue;
      for (let j = i + 1; j < S.data.units.length; j++) {
        const b = S.data.units[j];
        if (b.isAir || b.inTransport || b.inHospital || b.inPalace || a.isWater !== b.isWater) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const minD = a.isWater ? 2.1 : (a.isSiege || b.isSiege ? 1.55 : 0.95);
        if (d > 0.001 && d < minD) {
          const push = (minD - d) * 1.4 * dt;
          const nx = dx / d, nz = dz / d;
          a.x -= nx * push; a.z -= nz * push;
          b.x += nx * push; b.z += nz * push;
        }
      }
      if (!a.isWater) {
        const res = resolveBuildingCollision(a, a.x, a.z);
        a.x = res.x; a.z = res.z;
      }
    }

    // Pre-cleanup: sunken transport kills passengers; destroyed hospital ejects survivors
    S.data.units.forEach(u => {
      if (u.hp <= 0 && u.isTransport && u.passengers && u.passengers.length > 0) {
        u.passengers.forEach(puid => {
          const pu = S.data.units.find(x => x.id === puid);
          if (pu) { pu.inTransport = null; pu.hp = 0; }
        });
        u.passengers = [];
      }
    });
    S.data.buildings.forEach(b => {
      if (b.hp <= 0 && b.type === 'rumah_sakit' && b.garrison && b.garrison.length > 0) {
        ejectFromHospital(b.id, null);
      }
      if (b.hp <= 0 && b.type === 'pendopo' && b.garrison && b.garrison.length > 0) {
        releaseAllWorkers(b.id);
      }
    });

    // Cleanup dead units & buildings
    const deadUnits = S.data.units.filter(u => u.hp <= 0);
    deadUnits.forEach(u => {
      FX.spawnCombatEffect(u.isSiege || u.isShipCombat || u.isTransport ? 'explosion' : 'hit_flash', { x: u.x, y: S.getHeightAt(u.x, u.z) + 0.4, z: u.z });
      if (!u.isWater && !u.isAir && !u.isSiege && !u.isRocket && KON.Audio) {
        KON.Audio.playDeathScream(u.x, u.z, controls.target);
      }
      const m = unitMeshes.get(u.id);
      if (m) { worldGroup.remove(m); unitMeshes.delete(u.id); }
      if (S.isHostile(u.owner, pid)) {
        S.data.resources.gold += 14;
        S.data.resources.food += 12;
      }
    });

    const deadBuildings = S.data.buildings.filter(b => b.hp <= 0);
    const deadPalaceCaptors = {};
    deadBuildings.forEach(b => {
      if (b.type === 'pendopo' && b._lastAttacker) deadPalaceCaptors[b.owner] = b._lastAttacker;
      FX.spawnCombatEffect('explosion', { x: b.x, y: b.y + 0.5, z: b.z });
      if (b.type === 'jembatan' && tilesIM) {
        const idx = b.gz * C.GRID_SIZE + b.gx;
        const orig = b.origTerrain || 'water';
        tilesIM.setColorAt(idx, new THREE.Color(orig === 'swamp' ? 0x5E784B : 0x2B6E82));
        tilesIM.instanceColor.needsUpdate = true;
      }
      removeRubbleForBuilding(b.id);
      const m = buildingMeshes.get(b.id);
      if (m) { unregisterTorchesForBuilding(b.id); worldGroup.remove(m); buildingMeshes.delete(b.id); removeRallyFlag(b.id); }
    });

    if (deadUnits.length > 0 || deadBuildings.length > 0) {
      S.removeDeadEntities();
      invalidateUnitPaths();
      S.data.selectedUnitIds = S.data.selectedUnitIds.filter(id => S.data.units.some(u => u.id === id));
      if (S.data.selection) {
        const exists = S.data.units.some(u => u.id === S.data.selection.id) ||
                       S.data.buildings.some(b => b.id === S.data.selection.id);
        if (!exists) S.data.selection = null;
      }
      if (S.data.selectedUnitIds.length === 1 && !S.data.selection) {
        S.data.selection = { kind: 'unit', id: S.data.selectedUnitIds[0] };
      }

      // Check defeat & building capture per kingdom!
      S.data.activeKingdomIds.forEach(kid => {
        const f = S.data.factions[kid];
        if (!f || f.defeated) return;
        const aliveBuildings = S.data.buildings.filter(b => b.owner === kid && b.hp > 0);
        const hasPalace = aliveBuildings.some(b => b.type === 'pendopo');
        const aliveUnitsCount = S.data.units.filter(u => u.owner === kid && u.hp > 0).length;

        if (kid !== pid && !hasPalace && aliveUnitsCount === 0) {
          // Enemy Istana destroyed and zero living enemy units -> capture all remaining buildings!
          const captorId = (deadPalaceCaptors[kid] && !S.data.factions[deadPalaceCaptors[kid]]?.defeated)
            ? deadPalaceCaptors[kid]
            : pid;
          const capturedCount = aliveBuildings.length;
          aliveBuildings.forEach(b => {
            b.owner = captorId;
            b.rallyX = null; b.rallyZ = null; b.rallyResource = null;
            removeRallyFlag(b.id);
            rebuildBuildingMesh(b);
            FX.spawnCombatEffect('upgrade_aura', { x: b.x, y: b.y + 0.5, z: b.z });
          });
          f.defeated = true;
          S.updateFogOfWar();
          updateFogVisuals();
          if (KON.Audio) KON.Audio.play('horn');
          if (onToast) {
            onToast(capturedCount > 0
              ? `Semua bangunan (${capturedCount}) milik ${f.name} berhasil dikuasai!`
              : `Kerajaan ${f.name} telah dikalahkan!`);
          }
        } else if (aliveBuildings.length === 0) {
          f.defeated = true;
          if (kid === pid) {
            S.data.gameOver = true;
            if (KON.Audio) { KON.Audio.play('horn'); KON.Audio.setMusicMood('calm'); }
          } else {
            if (KON.Audio) KON.Audio.play('horn');
            if (onToast) onToast(`Kerajaan ${f.name} telah dikalahkan!`);
          }
        }
      });

      // Check Victory: all hostile kingdoms defeated!
      if (!S.data.gameOver && !S.data.victory) {
        const remainingHostiles = S.data.activeKingdomIds.filter(kid =>
          kid !== pid && !S.data.factions[kid].defeated && S.isHostile(kid, pid)
        );
        if (remainingHostiles.length === 0) {
          S.data.victory = true;
          if (KON.Audio) { KON.Audio.play('horn'); KON.Audio.setMusicMood('calm'); }
        }
      }
      if (onUiSync) onUiSync();
    }
  }

  function getBuildingHalfExtents(b) {
    if (b.type === 'tembok') return (b.rot === 1) ? { hx: 0.40, hz: 1.00 } : { hx: 1.00, hz: 0.40 };
    if (b.type === 'gerbang') return (b.rot === 1) ? { hx: 0.48, hz: 0.98 } : { hx: 0.98, hz: 0.48 };
    const half = (b.footprint || 1) * C.TILE_SIZE * 0.44;
    return { hx: half, hz: half };
  }

  function resolveBuildingCollision(u, nx, nz) {
    const rad = u.isSiege ? 0.85 : u.type === 'kavaleri' ? 0.50 : 0.36;
    let x = nx, z = nz, blockedBy = null;
    for (let i = 0; i < S.data.buildings.length; i++) {
      const b = S.data.buildings[i];
      if (b.hp <= 0 || b.type === 'jembatan') continue;
      if (b.type === 'gerbang' && (b.owner === u.owner || S.isAllied(b.owner, u.owner))) continue;
      const ext = getBuildingHalfExtents(b);
      const minX = b.x - ext.hx - rad, maxX = b.x + ext.hx + rad;
      const minZ = b.z - ext.hz - rad, maxZ = b.z + ext.hz + rad;
      if (x > minX && x < maxX && z > minZ && z < maxZ) {
        const dLeft = x - minX, dRight = maxX - x, dTop = z - minZ, dBottom = maxZ - z;
        const m = Math.min(dLeft, dRight, dTop, dBottom);
        if (m === dLeft) x = minX;
        else if (m === dRight) x = maxX;
        else if (m === dTop) z = minZ;
        else z = maxZ;
        if (!blockedBy || S.isHostile(b.owner, u.owner)) blockedBy = b;
      }
    }
    return { x, z, blockedBy };
  }

  function isValidTileForUnit(u, wx, wz) {
    const g = C.worldToGrid(wx, wz);
    const t = S.getTile(g.gx, g.gz);
    if (!t) return false;
    if (u.isWater) return t.terrain === 'water' || t.terrain === 'bridge' || t.terrain === 'swamp';
    return t.terrain !== 'water';
  }

  function moveTowards(u, tx, tz, dt) {
    // Airplanes fly directly over walls, hills, and rivers!
    if (u.isAir) {
      const dx = tx - u.x, dz = tz - u.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.1) return;
      const step = Math.min(dist, u.speed * dt);
      u.x += (dx / dist) * step;
      u.z += (dz / dist) * step;
      u.rotY = Math.atan2(dx, dz);
      u.walkPhase += dt * 4;
      u._movingFrame = performance.now();
      return;
    }

    // Recompute A* path around walls/buildings/rivers when goal changes or path is empty!
    const tKey = `${Math.round(tx / 2)},${Math.round(tz / 2)}`;
    if (!u.path || u.path.length === 0 || u.pathTargetKey !== tKey) {
      const directDist = Math.hypot(tx - u.x, tz - u.z);
      if (directDist > 2.2) {
        u.path = KON.Path.findPath(u, tx, tz, KON.LOW_GFX ? 440 : 620);
        u.pathTargetKey = tKey;
      }
    }

    let stepTargetX = tx, stepTargetZ = tz;
    if (u.path && u.path.length > 0) {
      const wp = u.path[0];
      if (Math.hypot(wp.x - u.x, wp.z - u.z) < 0.95) {
        u.path.shift();
      }
      if (u.path.length > 0) {
        stepTargetX = u.path[0].x;
        stepTargetZ = u.path[0].z;
      }
    }

    const dx = stepTargetX - u.x, dz = stepTargetZ - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return;

    // Shallow swamp wading slows ground units down & creates water splashes
    const curG = C.worldToGrid(u.x, u.z);
    const curTile = S.getTile(curG.gx, curG.gz);
    const inSwamp = !u.isWater && curTile && curTile.terrain === 'swamp';
    const effSpeed = inSwamp ? u.speed * 0.55 : u.speed;
    if (inSwamp && Math.random() < 0.08) {
      FX.spawnCombatEffect('water_splash', { x: u.x, y: 0.06, z: u.z });
    }

    const step = Math.min(dist, effSpeed * dt);
    let desiredX = u.x + (dx / dist) * step;
    let desiredZ = u.z + (dz / dist) * step;

    if (!isValidTileForUnit(u, desiredX, desiredZ)) {
      if (isValidTileForUnit(u, u.x, desiredZ)) desiredX = u.x;
      else if (isValidTileForUnit(u, desiredX, u.z)) desiredZ = u.z;
      else { u.path = []; return; }
    }

    const prevX = u.x, prevZ = u.z;
    if (!u.isWater) {
      const col = resolveBuildingCollision(u, desiredX, desiredZ);
      if (col.blockedBy && S.isHostile(col.blockedBy.owner, u.owner)) {
        u.targetId = col.blockedBy.id;
      }
      u.x = col.x;
      u.z = col.z;
    } else {
      u.x = desiredX; u.z = desiredZ;
    }

    // Stuck detection => force fresh A* detour around newly placed wall/obstacle!
    const moved = Math.hypot(u.x - prevX, u.z - prevZ);
    if (moved < step * 0.25) {
      u.stuckTimer = (u.stuckTimer || 0) + dt;
      if (u.stuckTimer > 0.55) {
        u.stuckTimer = 0;
        u.path = KON.Path.findPath(u, tx, tz, 650);
        u.pathTargetKey = tKey;
      }
    } else {
      u.stuckTimer = 0;
    }

    u.rotY = Math.atan2(dx, dz);
    const prevStride = Math.floor(u.walkPhase / Math.PI);
    u.walkPhase += dt * (u.type === 'kavaleri' ? 14 : u.isWater ? 4.5 : u.isSiege ? 6 : 11);
    u._movingFrame = performance.now();

    if (!u.isWater && Math.floor(u.walkPhase / Math.PI) > prevStride && KON.Audio) {
      if (u.type === 'kavaleri') {
        const cTier = u.tier || S.getFactionTech(u.owner).senjata || 1;
        if (cTier < 5) KON.Audio.playSpatial('horse', u.x, u.z, controls.target, 20);
      } else if (!u.isSiege && !u.isRocket) {
        KON.Audio.playSpatial('step', u.x, u.z, controls.target, 16);
      }
    }
  }

  function syncVisuals(dt, nowSec) {
    const nowMs = performance.now();

    S.data.units.forEach(u => {
      const m = unitMeshes.get(u.id);
      if (!m || !m.visible) return;
      const isMoving = u._movingFrame && (nowMs - u._movingFrame < 120);
      let baseY = 0;
      if (u.isAir) {
        const groundY = S.getHeightAt(u.x, u.z);
        if (u._airAlt == null) u._airAlt = 6.2;
        if (u._landHoldTimer > 0) u._landHoldTimer = Math.max(0, u._landHoldTimer - dt);
        const wantLand = u.type === 'helikopter' && (u._landHoldTimer > 0 || !!u._pendingUnload);
        const targetAlt = wantLand ? (groundY + 0.14) : (6.2 + Math.sin(nowSec * 2.5 + u.walkPhase * 0.5) * 0.35);
        u._airAlt += (targetAlt - u._airAlt) * Math.min(1, dt * (wantLand ? 3.8 : 2.8));
        baseY = Math.max(groundY + 0.10, u._airAlt);
        if (u._pendingUnload && u._airAlt <= groundY + 0.58) {
          const pu = u._pendingUnload;
          u._pendingUnload = null;
          u._landHoldTimer = 0.55;
          performTransportUnload(u, pu.unitId, pu.x, pu.z);
        }
        m.rotation.z = wantLand ? (m.rotation.z * 0.85) : Math.sin(nowSec * 2.0 + u.walkPhase) * 0.08;
      } else if (u.isWater) {
        baseY = 0.04 + Math.sin(nowSec * 2.2 + u.walkPhase * 0.4) * 0.045;
        m.rotation.z = Math.sin(nowSec * 1.6 + u.walkPhase * 0.3) * 0.035;
      } else {
        baseY = S.getHeightAt(u.x, u.z);
      }
      m.position.set(u.x, baseY, u.z);
      m.rotation.y = u.rotY;

      const human = m.userData.humanParts;
      const horse = m.userData.horseParts;
      const wheels = m.userData.siegeWheels;

      if (human) {
        if (isMoving) {
          const swing = Math.sin(u.walkPhase);
          human.legL.rotation.x = swing * 0.68;
          human.legR.rotation.x = -swing * 0.68;
          human.armL.rotation.x = -swing * 0.46;
          human.bodyRoot.position.y = Math.abs(swing) * 0.04;
        } else {
          human.legL.rotation.x *= 0.78; human.legR.rotation.x *= 0.78;
          human.armL.rotation.x *= 0.78; human.bodyRoot.position.y *= 0.78;
        }
      } else if (horse) {
        if (isMoving) {
          const g1 = Math.sin(u.walkPhase), g2 = Math.sin(u.walkPhase + 0.55);
          horse.fl.rotation.x = g1 * 0.64; horse.br.rotation.x = g2 * 0.64;
          horse.fr.rotation.x = -g1 * 0.64; horse.bl.rotation.x = -g2 * 0.64;
          horse.bodyGroup.position.y = 0.66 + Math.abs(g1) * 0.06;
          horse.bodyGroup.rotation.x = Math.sin(u.walkPhase * 2) * 0.05;
          horse.tail.rotation.x = 0.35 + Math.abs(g1) * 0.35;
        } else {
          horse.fl.rotation.x *= 0.78; horse.fr.rotation.x *= 0.78;
          horse.bl.rotation.x *= 0.78; horse.br.rotation.x *= 0.78;
          horse.bodyGroup.position.y = 0.66 + (horse.bodyGroup.position.y - 0.66) * 0.78;
          horse.bodyGroup.rotation.x *= 0.78;
        }
      } else if (wheels && isMoving) {
        for (let wi = 0; wi < wheels.length; wi++) wheels[wi].rotation.x += dt * 4.2;
      }

      // Spin helicopter main & tail rotors smoothly
      if (m.userData.rotors && m.userData.rotors.length >= 2) {
        m.userData.rotors[0].rotation.y += dt * 24;
        m.userData.rotors[1].rotation.x += dt * 28;
      }

      const bundle = m.getObjectByName('carryBundle');
      if (bundle) {
        bundle.visible = u.carryAmount > 0;
        if (u.carryType === 'wood') bundle.material.color.setHex(P.teakLight);
        else if (u.carryType === 'food') bundle.material.color.setHex(u.isWater ? 0xCBE8F7 : P.paddy);
        else bundle.material.color.setHex(P.goldBright);
      }

      const wp = m.userData.weaponPivot;
      if (wp) {
        if (u.isSiege) {
          if (u.animPhase === 'strike') wp.rotation.x = -0.85;
          else if (u.animPhase === 'recover') wp.rotation.x = -0.25;
          else wp.rotation.x *= 0.88;
        } else if (u.animPhase === 'raise') { wp.rotation.x = -0.95; wp.rotation.y = -0.35; }
        else if (u.animPhase === 'strike') { wp.rotation.x = 0.68; wp.rotation.y = 0.45; }
        else if (u.animPhase === 'recover') { wp.rotation.x = 0.15; wp.rotation.y = 0.08; }
        else if (u.task === 'gather' && u.gatherTimer > 0 && u.type === 'pekerja') wp.rotation.x = Math.sin(nowSec * 9) * 0.55;
        else if (u.task === 'farm' && u._farmingActive && u.type === 'pekerja') wp.rotation.x = Math.sin(nowSec * 8.5) * 0.58;
        else if (u.task === 'build' && u._buildingActive && u.type === 'pekerja') wp.rotation.x = Math.sin(nowSec * 12) * 0.68;
        else if (u.task === 'repair' && u._repairingActive && u.type === 'pekerja') wp.rotation.x = Math.sin(nowSec * 11) * 0.65;
        else { wp.rotation.x *= 0.85; wp.rotation.y *= 0.85; }
      }

      if (u.isDoctor) {
        const mh = m.getObjectByName('medHalo');
        if (mh) {
          const ps = 0.94 + Math.sin(nowSec * 3.5) * 0.08;
          mh.scale.set(ps, ps, 1);
        }
      }
      if (u.isTransport && m.userData.paxDots) {
        const count = u.passengers ? u.passengers.length : 0;
        for (let pi = 0; pi < m.userData.paxDots.length; pi++) {
          m.userData.paxDots[pi].visible = pi < count;
        }
      }

      const isUnitSel = (S.data.selectedUnitIds && S.data.selectedUnitIds.includes(u.id)) ||
        !!(S.data.selection && S.data.selection.kind === 'unit' && S.data.selection.id === u.id);
      updateHpBar(m.userData.hpBar, u.hp, u.maxHp, S.isHostile(u.owner, S.data.playerFactionId), isUnitSel);
    });

    if (S.data.animals) {
      S.data.animals.forEach(a => {
        const am = animalMeshes.get(a.id);
        if (!am || !a.alive || !am.visible) return;
        am.position.set(a.x, a.y, a.z);
        am.rotation.y = a.rotY;
        const legs = am.userData.legs;
        if (legs && legs.length === 4) {
          if (a._moving) {
            const sw = Math.sin(a.walkPhase) * 0.55;
            legs[0].rotation.x = sw; legs[1].rotation.x = -sw;
            legs[2].rotation.x = -sw; legs[3].rotation.x = sw;
          } else {
            for (let li = 0; li < 4; li++) legs[li].rotation.x *= 0.8;
          }
        }
        updateHpBar(am.userData.hpBar, a.hp, a.maxHp, true, false);
      });
    }

    S.data.buildings.forEach(b => {
      const m = buildingMeshes.get(b.id);
      if (!m || !m.visible) return;
      if (b.underConstruction) {
        const p = Math.max(0, Math.min(1, b.buildProgress || 0));
        const by = b.type === 'jembatan' ? 0.08 : S.getHeightAt(b.x, b.z);
        m.scale.set(1, 0.08 + 0.92 * p, 1);
        m.position.y = by - (1 - p) * 0.45;
        const rubble = constructionMeshes.get(b.id);
        if (rubble) {
          const rs = Math.max(0.01, 1 - p * 0.92);
          rubble.scale.set(1, rs, 1);
          rubble.position.y = by - p * 0.25;
        }
        if (m.userData.hpBar) m.userData.hpBar.visible = false;
        return;
      }
      const finial = m.getObjectByName('finial');
      if (finial) finial.rotation.y += dt * 0.9;
      const aura = m.getObjectByName('auraRing');
      if (aura) aura.rotation.z += dt * 0.25;
      const isBldSel = !!(S.data.selection && S.data.selection.kind === 'building' && S.data.selection.id === b.id);
      updateHpBar(m.userData.hpBar, b.hp, b.maxHp, S.isHostile(b.owner, S.data.playerFactionId), isBldSel);
    });

    for (let i = 0; i < fishMeshes.length; i++) {
      const fm = fishMeshes[i];
      const ph = fm.userData.phase || 0;
      const p1 = (nowSec * 0.55 + ph) % 1, p2 = (nowSec * 0.55 + ph + 0.5) % 1;
      if (fm.userData.ring1) { fm.userData.ring1.scale.set(0.4 + p1 * 1.1, 0.4 + p1 * 1.1, 1); fm.userData.ring1.material.opacity = (1 - p1) * 0.6; }
      if (fm.userData.ring2) { fm.userData.ring2.scale.set(0.4 + p2 * 1.1, 0.4 + p2 * 1.1, 1); fm.userData.ring2.material.opacity = (1 - p2) * 0.6; }
      if (fm.userData.fishList) {
        fm.userData.fishList.forEach(f => {
          const ang = nowSec * 1.4 + f.userData.phase;
          f.position.x = Math.cos(ang) * f.userData.radius;
          f.position.z = Math.sin(ang) * f.userData.radius;
          f.position.y = Math.max(-0.14, Math.sin(nowSec * 3.0 + f.userData.phase) * 0.22 - 0.04);
          f.rotation.y = -ang;
        });
      }
    }

    const isNight = S.data.env.time === 'malam', isRain = S.data.env.weather === 'hujan';
    if (isNight || isRain) {
      for (let i = 0; i < torchRefs.length; i++) {
        const t = torchRefs[i];
        const flick = 0.88 + Math.sin(nowSec * 12 + t.phase) * 0.14;
        t.torchLight.intensity = (isNight ? 2.8 : 0.7) * flick;
        t.flame.scale.set(flick, 0.9 + Math.sin(nowSec * 16 + t.phase) * 0.22, flick);
      }
    }

    if (rainPoints.visible) {
      const attr = rainPoints.geometry.attributes.position;
      const arr = attr.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= dt * 24; arr[i] -= dt * 2.2;
        if (arr[i + 1] < 0) { arr[i + 1] = 26 + Math.random() * 4; arr[i] = (Math.random() - 0.5) * 108; }
      }
      attr.needsUpdate = true;
      rainSplashTimer -= dt;
      if (rainSplashTimer <= 0) {
        rainSplashTimer = 0.14;
        FX.spawnCombatEffect('splash', { x: controls.target.x + (Math.random() - 0.5) * 28, y: 0.25, z: controls.target.z + (Math.random() - 0.5) * 28 });
      }
    }

    if (tacticalCursor && tacticalCursor.visible) {
      tacticalCursor.rotation.y += dt * 1.1;
      if (cursorPulse > 0) {
        cursorPulse = Math.max(0, cursorPulse - dt);
        const s = 1 + Math.sin(cursorPulse * Math.PI * 3.1) * 0.25;
        tacticalCursor.scale.set(s, 1, s);
      } else tacticalCursor.scale.set(1, 1, 1);
    }
    if (cmdPing && cmdPing.visible) {
      cmdPingTimer -= dt;
      if (cmdPingTimer <= 0) cmdPing.visible = false;
      else {
        const p = 1 - cmdPingTimer / 0.55;
        const sc = 0.5 + p * 2.2;
        cmdPing.scale.set(sc, sc, sc);
        cmdPing.material.opacity = (1 - p) * 0.9;
      }
    }

    rallyFlagMeshes.forEach(fm => {
      if (fm.userData.flagPivot) fm.userData.flagPivot.rotation.y = Math.sin(nowSec * 4.2) * 0.22;
      if (fm.userData.ring) {
        const pulse = 0.92 + Math.sin(nowSec * 3.5) * 0.14;
        fm.userData.ring.scale.set(pulse, pulse, 1);
      }
    });

    // Selection-scoped ambient engine sounds (only currently selected units hum!)
    if (KON.Audio && KON.Audio.updateSelectedAmbient) {
      const flags = { motor: false, motorMoving: false, air: false, heliOnly: false, tank: false, tankMoving: false };
      let hasPlane = false, hasHeli = false;
      const selIds = S.data.selectedUnitIds || [];
      for (let i = 0; i < selIds.length; i++) {
        const su = S.data.units.find(x => x.id === selIds[i] && x.hp > 0 && !x.inTransport && !x.inHospital && !x.inPalace);
        if (!su) continue;
        const moving = su._movingFrame && (nowMs - su._movingFrame < 180);
        const sTier = su.tier || S.getFactionTech(su.owner).senjata || 1;
        if (su.type === 'kavaleri' && sTier >= 5) {
          flags.motor = true;
          if (moving) flags.motorMoving = true;
        } else if (su.isAir) {
          flags.air = true;
          if (su.type === 'helikopter') hasHeli = true;
          else hasPlane = true;
        } else if (((su.type === 'pelontar' || su.type === 'tank_ringan' || su.type === 'tank_berat') && sTier >= 5) || su.isRocket) {
          flags.tank = true;
          if (moving) flags.tankMoving = true;
        }
      }
      flags.heliOnly = hasHeli && !hasPlane;
      KON.Audio.updateSelectedAmbient(flags);
    }

    // Pulsing 3D battle marker
    if (battleMarker) {
      if (S.data.lastBattle) {
        battleMarker.visible = true;
        const bx = S.data.lastBattle.x, bz = S.data.lastBattle.z;
        battleMarker.position.set(bx, S.getHeightAt(bx, bz) + 0.18, bz);
        const p = (nowSec * 1.45) % 1;
        const sOut = 0.7 + p * 1.65;
        battleMarker.userData.outer.scale.set(sOut, sOut, 1);
        battleMarker.userData.outer.material.opacity = (1 - p) * 0.92;
        const sIn = 0.85 + Math.sin(nowSec * 7.5) * 0.16;
        battleMarker.userData.inner.scale.set(sIn, sIn, 1);
      } else {
        battleMarker.visible = false;
      }
    }
  }

  function renderMinimap(canvas) {
    if (!canvas || !S.data.grid || !S.data.grid.length || !S.data.fog) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const N = C.GRID_SIZE;
    const cellW = W / N;
    const cellH = H / N;
    const pid = S.data.playerFactionId;

    ctx.clearRect(0, 0, W, H);
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        const fState = (S.data.cheats && S.data.cheats.revealAll) ? 2 : S.data.fog[z * N + x];
        if (fState === 0) {
          ctx.fillStyle = '#0D1119';
          ctx.fillRect(x * cellW, z * cellH, cellW + 0.5, cellH + 0.5);
          continue;
        }
        const t = S.data.grid[z][x];
        if (t.terrain === 'water') ctx.fillStyle = '#245F78';
        else if (t.terrain === 'swamp') ctx.fillStyle = '#5E784B';
        else if (t.terrain === 'beach') ctx.fillStyle = '#D8C28D';
        else if (t.terrain === 'bridge') ctx.fillStyle = '#A88255';
        else if (t.terrain === 'forest') ctx.fillStyle = '#3C6233';
        else if (t.terrain === 'gold') ctx.fillStyle = '#D4AA42';
        else if (t.terrain === 'paddy') ctx.fillStyle = '#739A48';
        else if (t.terrain === 'court') ctx.fillStyle = '#B59B75';
        else ctx.fillStyle = '#62804C';
        ctx.fillRect(x * cellW, z * cellH, cellW + 0.5, cellH + 0.5);

        if (fState === 1) {
          // Soft white light veil for explored areas (no black shroud!)
          ctx.fillStyle = 'rgba(244, 248, 255, 0.30)';
          ctx.fillRect(x * cellW, z * cellH, cellW + 0.5, cellH + 0.5);
        }
      }
    }

    // Wild animals visible in explored/live view
    if (S.data.animals) {
      ctx.fillStyle = '#F7F1E3';
      S.data.animals.forEach(a => {
        if (!a.alive) return;
        const ag = C.worldToGrid(a.x, a.z);
        if (!S.isTileVisible(ag.gx, ag.gz)) return;
        ctx.fillRect(ag.gx * cellW - 0.5, ag.gz * cellH - 0.5, 1.8, 1.8);
      });
    }

    // Buildings
    S.data.buildings.forEach(b => {
      if (b.hp <= 0) return;
      if (!S.isAllied(b.owner, pid) && !S.isTileExplored(b.gx, b.gz)) return;
      const k = C.KINGDOMS[b.owner];
      ctx.fillStyle = k ? k.hex : '#FF6644';
      const s = b.type === 'pendopo' ? 5 : (b.type === 'barak' || b.type === 'dermaga' || b.type === 'rumah_sakit' ? 4 : 3);
      ctx.fillRect((b.gx + 0.5) * cellW - s / 2, (b.gz + 0.5) * cellH - s / 2, s, s);
      // Player barak & pendopo rally flag pins
      if (b.owner === pid && (b.type === 'barak' || b.type === 'pendopo') && b.rallyX != null && b.rallyZ != null) {
        const rg = C.worldToGrid(b.rallyX, b.rallyZ);
        ctx.fillStyle = b.type === 'pendopo' ? '#7CE58B' : '#FFE57A';
        ctx.beginPath();
        ctx.arc((rg.gx + 0.5) * cellW, (rg.gz + 0.5) * cellH, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Units
    S.data.units.forEach(u => {
      if (u.hp <= 0 || u.inTransport || u.inHospital || u.inPalace) return;
      const g = C.worldToGrid(u.x, u.z);
      if (!S.isAllied(u.owner, pid) && !S.isTileVisible(g.gx, g.gz)) return;
      const k = C.KINGDOMS[u.owner];
      ctx.fillStyle = k ? k.hex : '#FFFFFF';
      ctx.fillRect(g.gx * cellW - 0.5, g.gz * cellH - 0.5, 2.4, 2.4);
    });

    // Pulsing battle radar marker on minimap
    if (S.data.lastBattle) {
      const bg = C.worldToGrid(S.data.lastBattle.x, S.data.lastBattle.z);
      const bx = (bg.gx + 0.5) * cellW;
      const bz = (bg.gz + 0.5) * cellH;
      const p = (performance.now() * 0.004) % 1;
      ctx.strokeStyle = `rgba(255, 76, 56, ${(1 - p * 0.85).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, bz, 3.5 + p * 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FFE066';
      ctx.beginPath();
      ctx.arc(bx, bz, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // White mist border fade matching 3D edge mist
    const grad = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.34, W * 0.5, H * 0.5, W * 0.56);
    grad.addColorStop(0, 'rgba(240,246,250,0)');
    grad.addColorStop(1, 'rgba(240,246,250,0.45)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Camera viewport box indicator
    if (controls) {
      const cg = C.worldToGrid(controls.target.x, controls.target.z);
      const boxW = W * 0.24;
      const boxH = H * 0.18;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect((cg.gx + 0.5) * cellW - boxW / 2, (cg.gz + 0.5) * cellH - boxH / 2, boxW, boxH);
    }
  }

  function updateHpBar(bar, hp, maxHp, isEnemy, isSelected) {
    if (!bar) return;
    bar.visible = !!isSelected;
    if (!bar.visible) return;
    const ratio = Math.max(0, Math.min(1, hp / maxHp));
    bar.lookAt(camera.position);
    const fill = bar.userData.fill;
    fill.scale.x = Math.max(0.02, ratio);
    fill.position.x = -(bar.userData.baseWidth * (1 - ratio)) * 0.5;
    bar.userData.fillMat.color.setHex(isEnemy ? 0xD95745 : (ratio > 0.5 ? 0x76B352 : ratio > 0.25 ? 0xE0B143 : 0xD95745));
  }

  function haptic(ms) {
    if (window.AndroidBridge && window.AndroidBridge.vibrate) {
      try { window.AndroidBridge.vibrate(ms); } catch (e) {}
    }
  }

  function onResize() {
    if (!renderer || !camera) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function startMatch(opts) {
    setBuildMode(null);
    FX.clearAll();
    clearWorldGroup();
    S.initMatch(opts);
    buildTerrainAndInstancedProps();
    buildFogOfWarOverlay();
    S.data.buildings.forEach(b => spawnBuildingMesh(b));
    S.data.units.forEach(u => spawnUnitMesh(u));
    // Auto-assign starter workers & fishing boats for ALL kingdoms!
    S.data.units.forEach(u => {
      if (u.type === 'pekerja') assignNearestResource(u);
      if (u.type === 'perahu_ikan') assignNearestFishSpot(u);
    });
    envCycleSec = 0;
    weatherCycleTimer = 300;
    rainActiveTimer = 0;
    rainBlend = 0;
    smartWorkerTimer = 0;
    S.data.env.time = 'siang';
    S.data.env.weather = 'terik';
    applyEnvironment(false);
    focusCameraOnKingdom(S.data.playerFactionId);
    updateFogVisuals();
    combatMoodTimer = 0;
    isUnderAttack = false;
    armadaCycleIdx = {};
    tapStreak = { count: 0, time: 0, unitType: null };
    S.data.lastBattle = null;
    S.data.pendingBuilderIds = [];
    if (KON.Audio) { KON.Audio.unlock(); KON.Audio.setMusicMood('calm'); KON.Audio.play('build'); }
    if (onToast) onToast(`${C.KINGDOMS[S.data.playerFactionId].name} siap bertempur (${S.data.kingdomCount} kerajaan)!`);
    if (onUiSync) onUiSync();
  }

  function loop(now) {
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    controls.update();
    clampCamera();
    stepSimulation(dt);
    FX.update(dt);
    syncVisuals(dt, now * 0.001);

    fogTimer += dt;
    if (fogTimer >= 0.24) {
      fogTimer = 0;
      S.updateFogOfWar();
      updateFogVisuals();
    }

    const shake = FX.getShakeOffset();
    if (shake.x !== 0 || shake.y !== 0) {
      camera.position.x += shake.x; camera.position.y += shake.y;
      renderer.render(scene, camera);
      camera.position.x -= shake.x; camera.position.y -= shake.y;
    } else {
      renderer.render(scene, camera);
    }

    uiUpdateTimer += dt;
    const uiInterval = S.hasActiveLoading && S.hasActiveLoading() ? 0.14 : 0.25;
    if (uiUpdateTimer >= uiInterval) {
      uiUpdateTimer = 0;
      if (onUiSync) onUiSync();
    }
  }

  function clearSelection() {
    S.data.selectedUnitIds = [];
    S.data.selection = null;
    S.data.rallyMode = null;
    S.data.commandMode = null;
    updateSelectionRings();
    if (onUiSync) onUiSync();
  }

  function setLowGfx(flag) {
    KON.LOW_GFX = !!flag;
    if (renderer) {
      renderer.setPixelRatio(KON.LOW_GFX ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = !KON.LOW_GFX;
      renderer.shadowMap.needsUpdate = true;
    }
    if (sunLight) {
      sunLight.castShadow = !KON.LOW_GFX;
    }
  }

  return {
    init,
    startMatch,
    restartGame: () => startMatch({ playerFactionId: S.data.playerFactionId, kingdomCount: S.data.kingdomCount, difficulty: S.data.difficulty }),
    isUnderAttack: () => isUnderAttack,
    setLowGfx,
    setBuildMode,
    rotateBuild,
    confirmBuild,
    demolishSelected,
    toggleAlliance,
    toggleRallyMode,
    tradeResource,
    tradeResourceCustom,
    applyCheatCode,
    issueFormationLine,
    commandReturnHome,
    commandStopAttack,
    startPatrolMode,
    ejectFromHospital,
    unloadFromTransport,
    shelterAllWorkers,
    releaseAllWorkers,
    focusNextWorker,
    focusUnitType,
    jumpToBattle,
    jumpCameraTo,
    renderMinimap,
    clearSelection,
    toggleSelectMode,
    selectAllArmy,
    trainUnit,
    upgradeTech,
    toggleTime,
    toggleWeather,
    triggerRaidWave,
    destroy() {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    }
  };
})();
