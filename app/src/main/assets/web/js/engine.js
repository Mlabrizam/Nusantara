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
  let unitMeshes = new Map();
  let rallyFlagMeshes = new Map();
  let rallyGuideLine = null;
  let fishMeshes = [];
  let torchRefs = [];
  const CAMERA_LIMIT = 39;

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
    controls.maxDistance = 46;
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
    sunLight.shadow.camera.far = 165;
    const d = 58;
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
    unitMeshes.clear();
    rallyFlagMeshes.clear();
    rallyGuideLine = null;
    fishMeshes = [];
    torchRefs = [];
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

    // 2. Seamless Outer Mist Horizon Plane (blends invisibly with sky/background outside map)
    outerMistMat = new THREE.MeshBasicMaterial({ color: 0xEEF3F6, fog: true });
    outerMistPlane = new THREE.Mesh(new THREE.PlaneGeometry(280, 280), outerMistMat);
    outerMistPlane.rotation.x = -Math.PI / 2;
    outerMistPlane.position.y = -0.18;
    scene.add(outerMistPlane);

    // 3. Soft White Mist Edge Skirt wrapping the map perimeter smoothly so edges vanish
    const mistSpan = worldSpan + 24;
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
        const state = S.data.fog[gz * N + gx];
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

    // Show/hide enemy buildings & units based on Fog of War (allies share vision!)
    S.data.buildings.forEach(b => {
      const m = buildingMeshes.get(b.id);
      if (!m) return;
      if (S.isAllied(b.owner, S.data.playerFactionId)) {
        m.visible = true;
      } else {
        m.visible = S.isTileExplored(b.gx, b.gz);
      }
    });
    S.data.units.forEach(u => {
      const m = unitMeshes.get(u.id);
      if (!m) return;
      if (S.isAllied(u.owner, S.data.playerFactionId)) {
        m.visible = true;
      } else {
        const g = C.worldToGrid(u.x, u.z);
        m.visible = S.isTileVisible(g.gx, g.gz);
      }
    });
  }

  function buildTerrainAndInstancedProps() {
    const N = C.GRID_SIZE;
    const ts = C.TILE_SIZE;
    const worldSpan = N * ts;

    // Flush earth under-slab so no sharp cliff juts beyond the white mist skirt
    const baseSlab = new THREE.Mesh(
      new THREE.BoxGeometry(worldSpan, 1.8, worldSpan),
      new THREE.MeshStandardMaterial({ color: 0x3F4F35, roughness: 0.96 })
    );
    baseSlab.position.y = -1.05;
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
    gridLines.material.opacity = 0.08;
    gridLines.material.transparent = true;
    worldGroup.add(gridLines);

    // InstancedMesh 54x54 Solid Uneven Terrain Blocks (no gaps between hills!)
    const tileH = 2.4;
    const tileGeo = new THREE.BoxGeometry(ts - 0.02, tileH, ts - 0.02);
    const tileMat = new THREE.MeshStandardMaterial({
      color: 0xFFFFFF,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true
    });
    const tilesIM = new THREE.InstancedMesh(tileGeo, tileMat, N * N);
    tilesIM.receiveShadow = true;
    tilesIM.name = 'terrainTiles';

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const treePositions = [];
    const paddyPositions = [];
    const goldPositions = [];

    let idx = 0;
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        const tile = S.data.grid[z][x];
        const wp = C.gridToWorld(x, z);
        const topY = tile.elev;
        const centerY = topY - tileH * 0.5;

        if (tile.terrain === 'water' || tile.terrain === 'bridge') {
          color.setHex(0x214C5A);
        } else if (tile.terrain === 'court') {
          color.setHex((x + z) % 2 === 0 ? 0x99805E : 0x8F7655);
        } else if (tile.terrain === 'paddy') {
          color.setHex(0x4E7538);
          paddyPositions.push({ x: wp.x, y: topY, z: wp.z });
        } else if (tile.terrain === 'gold') {
          color.setHex(0x6D6A5E);
          goldPositions.push({ x: wp.x, y: topY, z: wp.z });
        } else if (tile.terrain === 'forest') {
          color.setHex(0x3F5531);
          treePositions.push({ x: wp.x, y: topY, z: wp.z });
        } else {
          // Higher hills shift slightly warmer/rockier olive for crisp readable elevation!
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

    // Shimmering river water plane
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x2F7085,
      roughness: 0.14,
      metalness: 0.38,
      transparent: true,
      opacity: 0.80
    });
    const waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(worldSpan, worldSpan), waterMat);
    waterPlane.rotation.x = -Math.PI / 2;
    waterPlane.position.y = -0.06;
    waterPlane.name = 'riverWater';
    worldGroup.add(waterPlane);

    // Three wooden bridges across the river (z=11, 26, 40)
    [11, 26, 40].forEach(bz => {
      let minX = N, maxX = -1;
      for (let x = 0; x < N; x++) {
        if (S.data.grid[bz][x].terrain === 'bridge') {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
        }
      }
      if (maxX >= minX) {
        const wTiles = maxX - minX + 1;
        const pLeft = C.gridToWorld(minX, bz);
        const pRight = C.gridToWorld(maxX, bz);
        const pBot = C.gridToWorld(minX, bz + 1);
        const bridge = M.createBridgeMesh(wTiles);
        bridge.position.set((pLeft.x + pRight.x) * 0.5, 0.08, (pLeft.z + pBot.z) * 0.5);
        worldGroup.add(bridge);
      }
    });

    // Animated fish spots in the river
    S.data.fishSpots.forEach((fs, k) => {
      const wp = C.gridToWorld(fs.gx, fs.gz);
      const fm = M.createFishSpotMesh();
      fm.position.set(wp.x, 0.04, wp.z);
      fm.userData.phase = k * 1.1;
      worldGroup.add(fm);
      fishMeshes.push(fm);
    });

    // Instanced Trees seated precisely on uneven tile elevation
    if (treePositions.length > 0) {
      const trunkCount = treePositions.length * 2;
      const trunkGeo = new THREE.CylinderGeometry(0.08, 0.14, 1.35, 5);
      const trunkMat = new THREE.MeshStandardMaterial({ color: P.teakDark, roughness: 0.9, flatShading: true });
      const trunkIM = new THREE.InstancedMesh(trunkGeo, trunkMat, trunkCount);
      trunkIM.castShadow = true;

      const crownGeo = new THREE.ConeGeometry(0.68, 1.35, 6);
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x3D6336, roughness: 0.85, flatShading: true });
      const crownIM = new THREE.InstancedMesh(crownGeo, crownMat, trunkCount * 2);
      crownIM.castShadow = true;

      let ti = 0, ci = 0;
      treePositions.forEach((wp, k) => {
        for (let sub = 0; sub < 2; sub++) {
          const ox = ((k * 37 + sub * 19) % 10 - 5) * 0.09;
          const oz = ((k * 53 + sub * 29) % 10 - 5) * 0.09;
          const hScale = 0.82 + ((k + sub * 3) % 5) * 0.13;
          dummy.position.set(wp.x + ox, wp.y + 0.62 * hScale, wp.z + oz);
          dummy.rotation.set(0, k + sub, 0);
          dummy.scale.set(hScale, hScale, hScale);
          dummy.updateMatrix();
          trunkIM.setMatrixAt(ti++, dummy.matrix);

          dummy.position.set(wp.x + ox, wp.y + 1.35 * hScale, wp.z + oz);
          dummy.scale.set(hScale * 1.05, hScale * 0.95, hScale * 1.05);
          dummy.updateMatrix();
          crownIM.setMatrixAt(ci, dummy.matrix);
          color.setHex(sub === 0 ? 0x3C5E32 : 0x4C733B);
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

    // Instanced Rice Paddies seated on uneven tile elevation
    if (paddyPositions.length > 0) {
      const stalkGeo = new THREE.BoxGeometry(0.18, 0.42, 0.18);
      const stalkMat = new THREE.MeshStandardMaterial({ color: 0x7BA13E, roughness: 0.86, flatShading: true });
      const stalkIM = new THREE.InstancedMesh(stalkGeo, stalkMat, paddyPositions.length * 9);
      let si = 0;
      paddyPositions.forEach((wp, k) => {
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

    // Instanced Gold Ore Mines seated on uneven tile elevation
    if (goldPositions.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(0.58, 0);
      const rockMat = new THREE.MeshStandardMaterial({ color: P.andesite, roughness: 0.82, metalness: 0.15, flatShading: true });
      const rockIM = new THREE.InstancedMesh(rockGeo, rockMat, goldPositions.length * 2);
      rockIM.castShadow = true;

      const veinGeo = new THREE.OctahedronGeometry(0.24, 0);
      const veinMat = new THREE.MeshStandardMaterial({ color: P.goldBright, roughness: 0.25, metalness: 0.88, flatShading: true });
      const veinIM = new THREE.InstancedMesh(veinGeo, veinMat, goldPositions.length * 3);

      let ri = 0, vi = 0;
      goldPositions.forEach((wp, k) => {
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

    // Distant volcanic hills framing the 54x54 archipelago
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x3A4A36, roughness: 0.96, flatShading: true });
    [
      [-72, -62, 34, 24], [64, -70, 38, 28], [76, 28, 28, 18],
      [-76, 30, 30, 17], [10, -76, 28, 22], [12, 76, 26, 16]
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

  function applyEnvironment() {
    const isNight = S.data.env.time === 'malam';
    const isRain = S.data.env.weather === 'hujan';
    document.body.classList.toggle('mode-night', isNight);
    document.body.classList.toggle('mode-rain', isRain);

    let mistColor = 0xEEF3F6;
    if (!isNight && !isRain) {
      mistColor = 0xEEF3F6;
      scene.background.setHex(mistColor); scene.fog.color.setHex(mistColor); scene.fog.density = 0.0112;
      sunLight.color.setHex(0xFFE7B8); sunLight.intensity = 1.85;
      hemiLight.color.setHex(0xF4F9FD); hemiLight.groundColor.setHex(0x7A6648); hemiLight.intensity = 0.84;
      moonLight.intensity = 0.0; renderer.toneMappingExposure = 1.12;
    } else if (!isNight && isRain) {
      mistColor = 0xCBD6DE;
      scene.background.setHex(mistColor); scene.fog.color.setHex(mistColor); scene.fog.density = 0.0168;
      sunLight.color.setHex(0xC2D1DC); sunLight.intensity = 0.72;
      hemiLight.color.setHex(0xAFC1CE); hemiLight.groundColor.setHex(0x464B44); hemiLight.intensity = 0.68;
      moonLight.intensity = 0.0; renderer.toneMappingExposure = 0.98;
    } else if (isNight && !isRain) {
      mistColor = 0x222E40;
      scene.background.setHex(mistColor); scene.fog.color.setHex(mistColor); scene.fog.density = 0.014;
      sunLight.intensity = 0.14;
      hemiLight.color.setHex(0x5E78AA); hemiLight.groundColor.setHex(0x1E1C26); hemiLight.intensity = 0.42;
      moonLight.intensity = 0.84; renderer.toneMappingExposure = 0.98;
    } else {
      mistColor = 0x16202E;
      scene.background.setHex(mistColor); scene.fog.color.setHex(mistColor); scene.fog.density = 0.019;
      sunLight.intensity = 0.06;
      hemiLight.color.setHex(0x445B7E); hemiLight.groundColor.setHex(0x14161D); hemiLight.intensity = 0.34;
      moonLight.intensity = 0.60; renderer.toneMappingExposure = 0.95;
    }
    if (edgeMistMat) edgeMistMat.color.setHex(mistColor);
    if (outerMistMat) outerMistMat.color.setHex(mistColor);
    updateFogVisuals();

    rainPoints.visible = isRain;
    const terrainTiles = worldGroup.getObjectByName('terrainTiles');
    if (terrainTiles) {
      terrainTiles.material.roughness = isRain ? 0.38 : 0.88;
      terrainTiles.material.metalness = isRain ? 0.16 : 0.04;
    }
    const torchIntensity = isNight ? 2.8 : isRain ? 0.7 : 0.0;
    for (let i = 0; i < torchRefs.length; i++) {
      torchRefs[i].torchLight.intensity = torchIntensity;
      torchRefs[i].flame.visible = isNight || isRain;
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

  function spawnBuildingMesh(b) {
    const mesh = M.createBuildingMesh(b.type, b.owner, b.level);
    const by = S.getHeightAt(b.x, b.z);
    mesh.position.set(b.x, by, b.z);
    mesh.rotation.y = (b.rot || 0) * (Math.PI / 2);
    mesh.userData.entityKind = 'building';
    mesh.userData.entityId = b.id;
    worldGroup.add(mesh);
    buildingMeshes.set(b.id, mesh);
    registerTorches(mesh);
    applyEnvironment();
  }

  function rebuildBuildingMesh(b) {
    const old = buildingMeshes.get(b.id);
    if (old) { unregisterTorchesForBuilding(b.id); worldGroup.remove(old); buildingMeshes.delete(b.id); }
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
    S.data.buildMode = type || null;
    if (type && S.data.selectMode) {
      S.data.selectMode = false;
      controls.enabled = true;
      hideMarqueeBox();
    }
    if (ghostMesh) { scene.remove(ghostMesh); ghostMesh = null; ghostMat = null; ghostType = null; }
    gridLines.material.opacity = type ? 0.30 : 0.08;

    if (type) {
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
      if (onToast) onToast(type === 'dermaga' ? 'Dermaga harus di tanah tepi sungai!' : 'Lokasi terhalang! Pilih tanah kosong.');
      return false;
    }
    if (!S.canAfford(def.cost)) {
      if (onToast) onToast('Sumber daya tidak cukup untuk ' + def.name);
      return false;
    }
    const rot = (type === 'tembok' || type === 'gerbang') ? (S.data.buildRot || 0) : 0;
    S.spend(def.cost);
    KON.Network.emit('build_place', { playerId: S.data.playerFactionId, buildingType: type, gx, gz, rot, tier: S.getBuildingTier(type) });
    haptic(25);
    if (type !== 'tembok') setBuildMode(null);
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
    if (pop.used >= pop.cap) {
      if (onToast) onToast('Populasi penuh! Bangun Rumah atau berhentikan pekerja.');
      return;
    }
    if (!S.canAfford(def.cost)) {
      if (onToast) onToast('Sumber daya tidak cukup untuk ' + def.name);
      return;
    }
    const spawnBuilding =
      (preferredBuildingId && S.data.buildings.find(b => b.id === preferredBuildingId && b.owner === pid)) ||
      S.data.buildings.find(b => b.owner === pid && b.type === def.spawnAt) ||
      (!def.isWater ? S.data.buildings.find(b => b.owner === pid && b.type === 'pendopo') : null);
    if (!spawnBuilding) {
      if (onToast) onToast('Bangun ' + C.BUILDINGS[def.spawnAt].name + (def.isWater ? ' di tepi sungai!' : ' dulu!'));
      return;
    }
    S.spend(def.cost);
    KON.Network.emit('spawn_unit', { playerId: pid, unitType, buildingId: spawnBuilding.id });
    haptic(18);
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
    if (curLvl >= 6) {
      if (onToast) onToast(tech.name + ' sudah maksimal (Lv.6)!');
      return;
    }
    const nextTier = tech.tiers[curLvl];
    if (!S.canAfford(nextTier.cost)) {
      if (onToast) onToast('Sumber daya belum cukup untuk ' + nextTier.label);
      return;
    }
    S.spend(nextTier.cost);
    KON.Network.emit('tech_upgraded', { factionId: S.data.playerFactionId, techId, level: nextTier.level, label: nextTier.label });
    haptic(40);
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

    hostiles.forEach(kid => {
      const base = S.data.buildings.find(b => b.owner === kid && b.hp > 0);
      if (!base) return;
      const count = Math.min(6, 1 + Math.floor(waveLevel * 0.65) + Math.floor((playerEra - 1) * 0.6));
      const hpMult = 1 + (waveLevel - 1) * 0.1 + (playerEra - 1) * 0.14;
      const atkMult = 1 + (waveLevel - 1) * 0.08 + (playerEra - 1) * 0.1;
      const pool = waveLevel >= 3 ? ['tombak', 'pemanah', 'kavaleri'] : ['tombak', 'pemanah'];
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const sx = base.x + Math.cos(ang) * 3.5;
        const sz = base.z + Math.sin(ang) * 3.5;
        const u = S.addUnit(pool[i % pool.length], sx, sz, kid);
        u.maxHp = Math.round(u.maxHp * hpMult);
        u.hp = u.maxHp;
        u.attack = Math.round(u.attack * atkMult);
        u.task = 'attack';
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
    if (target.owner === S.data.playerFactionId || attackerOwner === S.data.playerFactionId) {
      combatMoodTimer = 7.5;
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
        spawnBuildingMesh(b);
        invalidateUnitPaths();
        S.updateFogOfWar();
        updateFogVisuals();
        FX.spawnCombatEffect('build_dust', { x: b.x, y: b.y + 0.2, z: b.z });
        const isMine = (msg.playerId || S.data.playerFactionId) === S.data.playerFactionId;
        if (isMine && KON.Audio) KON.Audio.play('build');
        if (isMine && onToast) onToast(C.BUILDINGS[b.type].name + ' didirikan!');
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
      if (u.type === 'pekerja') assignNearestResource(u);
      else if (u.type === 'perahu_ikan') assignNearestFishSpot(u);
      else if (src && src.type === 'barak' && src.rallyX != null && src.rallyZ != null) {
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

      if (msg.techId === 'tembok') {
        const mult = S.getWallHpMult(fid);
        S.data.buildings.forEach(b => {
          if (b.owner === fid && (b.type === 'tembok' || b.type === 'gerbang' || b.type === 'menara')) {
            b.level = msg.level;
            const ratio = b.hp / b.maxHp;
            b.maxHp = Math.round(C.BUILDINGS[b.type].hp * mult);
            b.hp = Math.round(b.maxHp * ratio);
            rebuildBuildingMesh(b);
            if (isPlayer || S.isTileExplored(b.gx, b.gz)) {
              FX.spawnCombatEffect('upgrade_aura', { x: b.x, y: b.y + 0.3, z: b.z });
            }
          }
        });
      } else if (msg.techId === 'istana') {
        const mult = S.getIstanaHpMult(fid);
        S.data.buildings.forEach(b => {
          if (b.owner === fid && (b.type === 'pendopo' || b.type === 'bale' || b.type === 'dermaga')) {
            b.level = msg.level;
            const ratio = b.hp / b.maxHp;
            b.maxHp = Math.round(C.BUILDINGS[b.type].hp * mult);
            b.hp = Math.round(b.maxHp * ratio);
            rebuildBuildingMesh(b);
            if (isPlayer || S.isTileExplored(b.gx, b.gz)) {
              FX.spawnCombatEffect('upgrade_aura', { x: b.x, y: b.y + 0.3, z: b.z });
            }
          }
        });
      } else if (msg.techId === 'senjata') {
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
            if (u.type === 'tombak' && msg.level >= 4) u.range = 7.8;
            else if (u.type === 'pemanah' && msg.level >= 4) u.range = 11.4;
            else if (u.type === 'pelontar' && msg.level >= 4) { u.range = msg.level >= 5 ? 16.5 : 14.8; if (msg.level >= 5) u.splashRadius = 3.5; }
            if (u.type === 'kavaleri' && msg.level >= 5) u.speed = 5.95;

            // Transform soldier/vehicle 3D mesh dynamically (horse->motor, cannon->tank, spear->rifle!)
            rebuildUnitMesh(u);
            if (isPlayer) {
              FX.spawnCombatEffect('upgrade_aura', { x: u.x, y: S.getHeightAt(u.x, u.z) + 0.2, z: u.z });
            }
          }
        });
      }
      if (isPlayer) {
        if (KON.Audio) KON.Audio.play('build');
        if (onToast) {
          if (msg.techId === 'istana' && msg.level === 2) onToast('Kadipaten! Pelontar Batu terbuka di Barak!');
          else if (msg.techId === 'istana' && msg.level === 5) onToast('Era Modern! Pesawat Pengebom terbuka di Barak!');
          else if (msg.techId === 'istana' && msg.level === 6) onToast('Era Futuristik! Peluncur Roket terbuka di Barak!');
          else if (msg.techId === 'senjata' && msg.level === 4) onToast('Upgrade Lv.4! Prajurit bersenapan & Meriam!');
          else if (msg.techId === 'senjata' && msg.level === 5) onToast('Upgrade Lv.5! Kuda jadi Motor & Meriam jadi Tank!');
          else if (msg.techId === 'senjata' && msg.level === 6) onToast('Upgrade Lv.6! Senjata Roket & Plasma aktif!');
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

  function assignNearestResource(worker) {
    let best = null;
    let bestDist = Infinity;
    for (let z = 0; z < C.GRID_SIZE; z++) {
      for (let x = 0; x < C.GRID_SIZE; x++) {
        const t = S.data.grid[z][x];
        if (t.terrain === 'forest' || t.terrain === 'paddy' || t.terrain === 'gold') {
          const wp = C.gridToWorld(x, z);
          const d = Math.hypot(wp.x - worker.x, wp.z - worker.z);
          if (d < bestDist) {
            bestDist = d;
            best = { gx: x, gz: z, kind: t.terrain === 'forest' ? 'wood' : t.terrain === 'paddy' ? 'food' : 'gold' };
          }
        }
      }
    }
    if (best) {
      worker.resourceTile = best;
      worker.task = 'gather';
      worker.path = [];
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
    const combatUnits = S.data.units.filter(u => u.owner === pid && u.hp > 0 && u.type !== 'pekerja' && u.type !== 'perahu_ikan');
    const list = combatUnits.length > 0 ? combatUnits : S.data.units.filter(u => u.owner === pid && u.hp > 0);
    if (list.length === 0) {
      if (onToast) onToast('Belum ada pasukan tersedia');
      return;
    }
    S.data.selectedUnitIds = list.map(u => u.id);
    S.data.selection = list.length === 1 ? { kind: 'unit', id: list[0].id } : null;
    updateSelectionRings();
    showCursorAt(list[0].x, list[0].z);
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
      if (u.owner !== pid || u.hp <= 0) continue;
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

  function handleTap(clientX, clientY) {
    if (!S.data.started || S.data.gameOver || S.data.victory) return;
    const pid = S.data.playerFactionId;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);

    if (S.data.rallyMode) {
      const hit = raycaster.intersectObject(groundPlane);
      if (hit.length > 0) {
        const pt = hit[0].point;
        const barak = S.data.buildings.find(b => b.id === S.data.rallyMode && b.owner === pid && b.hp > 0);
        if (barak) {
          barak.rallyX = pt.x;
          barak.rallyZ = pt.z;
          spawnOrUpdateRallyFlag(barak);
          updateRallyGuide();
          showCommandPing(pt.x, pt.z, false);
          if (KON.Audio) KON.Audio.play('select');
          if (onToast) onToast('Bendera kumpul pasukan dipasang!');
          haptic(18);
        }
        S.data.rallyMode = null;
        if (onUiSync) onUiSync();
      }
      return;
    }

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
    const hits = raycaster.intersectObjects(targets, true);

    if (hits.length > 0) {
      let obj = hits[0].object;
      while (obj && !obj.userData.entityId) obj = obj.parent;
      if (obj && obj.userData.entityId) {
        const kind = obj.userData.entityKind;
        const id = obj.userData.entityId;
        const tappedEntity = kind === 'unit'
          ? S.data.units.find(u => u.id === id)
          : S.data.buildings.find(b => b.id === id);

        if (tappedEntity) showCursorAt(tappedEntity.x, tappedEntity.z);

        if (selectedUnits.length > 0 && tappedEntity && S.isHostile(tappedEntity.owner, pid)) {
          selectedUnits.forEach(u => {
            if (u.type === 'perahu_ikan') return;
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
          if (S.data.selectMode) {
            const idx = S.data.selectedUnitIds.indexOf(id);
            if (idx >= 0) S.data.selectedUnitIds.splice(idx, 1);
            else S.data.selectedUnitIds.push(id);
            S.data.selection = S.data.selectedUnitIds.length === 1 ? { kind: 'unit', id: S.data.selectedUnitIds[0] } : null;
          } else {
            S.data.selectedUnitIds = [id];
            S.data.selection = { kind, id };
          }
        } else {
          S.data.selectedUnitIds = [];
          S.data.selection = { kind, id };
        }
        updateSelectionRings();
        if (KON.Audio) KON.Audio.play('select');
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

      if (selectedUnits.length > 0 && tile) {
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
            workers.forEach(w => { w.resourceTile = { gx: g.gx, gz: g.gz, kind: resKind }; w.task = 'gather'; w.path = []; });
            showCommandPing(pt.x, pt.z, false);
            FX.spawnCombatEffect('dust', { x: pt.x, y: S.getHeightAt(pt.x, pt.z) + 0.2, z: pt.z });
            if (KON.Audio) KON.Audio.play('click');
            return;
          }
        }
        const isWaterTile = tile.terrain === 'water' || tile.terrain === 'bridge';
        const isLandTile = tile.terrain !== 'water';
        const movable = selectedUnits.filter(u => u.isWater ? isWaterTile : isLandTile);
        if (movable.length > 0) {
          const cols = Math.ceil(Math.sqrt(movable.length));
          const spacing = movable[0].isWater ? 2.2 : 1.5;
          movable.forEach((u, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const ox = (col - (cols - 1) * 0.5) * spacing;
            const oz = (row - Math.floor((movable.length - 1) / cols) * 0.5) * spacing;
            u.task = 'move';
            u.targetPos = { x: pt.x + ox, z: pt.z + oz };
            u.targetId = null;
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

  function updateRallyGuide() {
    if (rallyGuideLine) {
      worldGroup.remove(rallyGuideLine);
      rallyGuideLine.geometry.dispose();
      rallyGuideLine = null;
    }
    const sel = S.data.selection;
    if (!sel || sel.kind !== 'building') return;
    const b = S.data.buildings.find(x => x.id === sel.id && x.owner === S.data.playerFactionId && x.hp > 0);
    if (!b || b.type !== 'barak' || b.rallyX == null || b.rallyZ == null) return;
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
    const mat = new THREE.LineBasicMaterial({ color: 0xF5D063, transparent: true, opacity: 0.78 });
    rallyGuideLine = new THREE.Line(geo, mat);
    worldGroup.add(rallyGuideLine);
  }

  function toggleRallyMode(buildingId) {
    const pid = S.data.playerFactionId;
    const b = S.data.buildings.find(x => x.id === buildingId && x.owner === pid && x.type === 'barak' && x.hp > 0);
    if (!b) return;
    if (S.data.rallyMode === buildingId) {
      S.data.rallyMode = null;
      if (onToast) onToast('Penempatan bendera dibatalkan');
    } else {
      if (S.data.buildMode) setBuildMode(null);
      if (S.data.selectMode) toggleSelectMode();
      S.data.rallyMode = buildingId;
      if (onToast) onToast('Ketuk peta untuk pasang bendera kumpul pasukan!');
    }
    haptic(14);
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
      if (u.hp > 0 && S.isHostile(u.owner, owner)) {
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
    aiTickTimer = 5.5;

    S.data.activeKingdomIds.forEach(kid => {
      const f = S.data.factions[kid];
      if (!f || f.isPlayer || f.defeated) return;
      const ft = f.tech;
      const fr = f.resources;

      // Passive economy trickle alongside real worker harvesting so AI stays competitive
      fr.wood += 14 + ft.istana * 4;
      fr.food += 12 + ft.istana * 4;
      fr.gold += 14 + ft.istana * 5;

      const aliveUnits = S.data.units.filter(u => u.owner === kid && u.hp > 0);
      const workers = aliveUnits.filter(u => u.type === 'pekerja');
      const combatUnits = aliveUnits.filter(u => u.type !== 'pekerja' && u.type !== 'perahu_ikan');
      const pendopo = S.data.buildings.find(b => b.owner === kid && b.type === 'pendopo' && b.hp > 0);
      const barak = S.data.buildings.find(b => b.owner === kid && b.type === 'barak' && b.hp > 0);

      // Keep idle AI workers gathering wood/food/gold
      workers.forEach(w => {
        if (w.task === 'idle' || !w.resourceTile) assignNearestResource(w);
      });

      // Train replacement workers up to 4
      if (pendopo && workers.length < 4 && fr.food >= 40) {
        fr.food -= 40;
        const ang = Math.random() * Math.PI * 2;
        const u = S.addUnit('pekerja', pendopo.x + Math.cos(ang) * 2.8, pendopo.z + Math.sin(ang) * 2.8, kid);
        spawnUnitMesh(u);
        assignNearestResource(u);
      }

      // Rival AI upgrades its own Era, Weapons/Vehicles, and Walls up to Lv.6!
      f.aiUpgradeTimer -= 5.5;
      if (f.aiUpgradeTimer <= 0) {
        f.aiUpgradeTimer = 14 + Math.random() * 8;
        const priority = ['senjata', 'istana', 'tembok'];
        for (let pi = 0; pi < priority.length; pi++) {
          const tid = priority[pi];
          const curLv = ft[tid];
          if (curLv >= 6) continue;
          const next = C.TECHS[tid].tiers[curLv];
          if (next && fr.wood >= (next.cost.wood || 0) && fr.food >= (next.cost.food || 0) && fr.gold >= (next.cost.gold || 0)) {
            fr.wood -= (next.cost.wood || 0);
            fr.food -= (next.cost.food || 0);
            fr.gold -= (next.cost.gold || 0);
            KON.Network.emit('tech_upgraded', { factionId: kid, techId: tid, level: next.level, label: next.label });
            break;
          }
        }
      }

      // Train evolving army up to soft cap (lightweight for mobile FPS)
      if (barak && combatUnits.length < 7) {
        const pool = ['tombak', 'pemanah', 'kavaleri'];
        if (ft.istana >= 2) pool.push('pelontar');
        if (ft.istana >= 5) pool.push('pesawat');
        if (ft.istana >= 6) pool.push('roket');
        const ut = pool[Math.floor(Math.random() * pool.length)];
        const uCost = C.UNITS[ut].cost;
        if (fr.wood >= (uCost.wood || 0) && fr.food >= (uCost.food || 0) && fr.gold >= (uCost.gold || 0)) {
          fr.wood -= (uCost.wood || 0);
          fr.food -= (uCost.food || 0);
          fr.gold -= (uCost.gold || 0);
          const ang = Math.random() * Math.PI * 2;
          const u = S.addUnit(ut, barak.x + Math.cos(ang) * 2.8, barak.z + Math.sin(ang) * 2.8, kid);
          spawnUnitMesh(u);
        }
      }

      // Periodically send attack squad toward nearest hostile kingdom (player OR rival AI!)
      f.aiAttackTimer -= 5.5;
      if (f.aiAttackTimer <= 0) {
        f.aiAttackTimer = 32 + Math.random() * 14;
        const targets = S.data.buildings.filter(b => b.hp > 0 && S.isHostile(b.owner, kid));
        if (targets.length > 0 && combatUnits.length >= 3) {
          let chosen = targets[0];
          let minD = Infinity;
          targets.forEach(tb => {
            const d = Math.hypot(tb.x - (barak ? barak.x : 0), tb.z - (barak ? barak.z : 0));
            if (d < minD) { minD = d; chosen = tb; }
          });
          combatUnits.slice(0, Math.min(4, combatUnits.length)).forEach(u => {
            u.task = 'attack';
            u.targetId = chosen.id;
            u.path = [];
          });
        }
      }
    });
  }

  function stepSimulation(dt) {
    if (!S.data.started || S.data.gameOver || S.data.victory) return;

    stepAIKingdoms(dt);

    // Dynamic calm vs tense music mood
    if (combatMoodTimer > 0) combatMoodTimer -= dt;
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

    // Tower defense arrows
    S.data.buildings.forEach(b => {
      if (b.type !== 'menara' || b.hp <= 0) return;
      const def = C.BUILDINGS.menara;
      b.attackCd -= dt;
      if (b.attackCd <= 0) {
        const enemy = findNearestEnemy(b.x, b.z, b.owner, def.range);
        if (enemy) {
          b.attackCd = def.cooldown;
          applyDamage(enemy, def.attack + (b.level - 1) * 6, b.owner);
          FX.spawnCombatEffect('arrow', { x: b.x, y: b.y + 3.4, z: b.z }, { x: enemy.x, y: S.getHeightAt(enemy.x, enemy.z) + 0.7, z: enemy.z });
          if (KON.Audio) KON.Audio.playSpatial('arrow', b.x, b.z, controls.target, 28);
        }
      }
    });

    const pendopo = S.data.buildings.find(b => b.owner === pid && b.type === 'pendopo' && b.hp > 0);

    for (let i = 0; i < S.data.units.length; i++) {
      const u = S.data.units[i];
      if (u.hp <= 0) continue;
      if (u.attackCd > 0) u.attackCd -= dt;

      if (u.animPhase !== 'idle') {
        u.animTimer += dt;
        if (u.animPhase === 'raise' && u.animTimer >= 0.14) { u.animPhase = 'strike'; u.animTimer = 0; }
        else if (u.animPhase === 'strike' && u.animTimer >= 0.12) { u.animPhase = 'recover'; u.animTimer = 0; }
        else if (u.animPhase === 'recover' && u.animTimer >= 0.18) { u.animPhase = 'idle'; u.animTimer = 0; }
      }

      // Fishing boat AI
      if (u.type === 'perahu_ikan' && u.owner === pid && (u.task === 'gather' || u.task === 'return')) {
        if (u.task === 'gather' && u.resourceTile) {
          const wp = C.gridToWorld(u.resourceTile.gx, u.resourceTile.gz);
          if (Math.hypot(wp.x - u.x, wp.z - u.z) > 1.8) moveTowards(u, wp.x, wp.z, dt);
          else {
            const prev = Math.floor(u.gatherTimer / 0.8);
            u.gatherTimer += dt;
            if (Math.floor(u.gatherTimer / 0.8) > prev) FX.spawnCombatEffect('water_splash', { x: wp.x, y: 0.05, z: wp.z });
            if (u.gatherTimer >= 2.1) { u.gatherTimer = 0; u.carryType = 'food'; u.carryAmount = u.gatherRate; u.task = 'return'; u.path = []; }
          }
        } else if (u.task === 'return') {
          const dock = findNearestDock(u.x, u.z, pid);
          if (dock) {
            const wt = S.findAdjacentWaterTile(dock.gx, dock.gz);
            const dp = C.gridToWorld(wt.gx, wt.gz);
            if (Math.hypot(dp.x - u.x, dp.z - u.z) > 2.2) moveTowards(u, dp.x, dp.z, dt);
            else {
              S.data.resources.food += u.carryAmount;
              u.carryAmount = 0; u.carryType = null; u.task = 'gather'; u.path = [];
              FX.spawnCombatEffect('water_splash', { x: u.x, y: 0.05, z: u.z });
            }
          }
        }
        continue;
      }

      // Land worker gather & return loop for ALL kingdoms (smart A* around walls!)
      if (u.type === 'pekerja' && (u.task === 'gather' || u.task === 'return')) {
        const ownerPendopo = S.data.buildings.find(b => b.owner === u.owner && b.type === 'pendopo' && b.hp > 0);
        const ownerRes = S.getFactionRes(u.owner);
        if (u.task === 'gather' && u.resourceTile) {
          const wp = C.gridToWorld(u.resourceTile.gx, u.resourceTile.gz);
          if (Math.hypot(wp.x - u.x, wp.z - u.z) > 2.0) {
            moveTowards(u, wp.x, wp.z, dt);
          } else {
            const prevStep = Math.floor(u.gatherTimer / 0.55);
            u.gatherTimer += dt;
            u.rotY = Math.atan2(wp.x - u.x, wp.z - u.z);
            if (u.owner === pid && Math.floor(u.gatherTimer / 0.55) > prevStep && KON.Audio) {
              KON.Audio.playSpatial('chop', wp.x, wp.z, controls.target, 18);
            }
            if (u.gatherTimer >= 1.5) {
              u.gatherTimer = 0; u.carryType = u.resourceTile.kind; u.carryAmount = u.gatherRate; u.task = 'return'; u.path = [];
              if (u.owner === pid) FX.spawnCombatEffect('dust', { x: wp.x, y: S.getHeightAt(wp.x, wp.z) + 0.3, z: wp.z });
            }
          }
        } else if (u.task === 'return' && ownerPendopo) {
          if (Math.hypot(ownerPendopo.x - u.x, ownerPendopo.z - u.z) > 3.2) {
            moveTowards(u, ownerPendopo.x, ownerPendopo.z, dt);
          } else {
            ownerRes[u.carryType] = (ownerRes[u.carryType] || 0) + u.carryAmount;
            u.carryAmount = 0; u.carryType = null; u.task = 'gather'; u.path = [];
          }
        }
        continue;
      }

      // Combat targeting
      let target = null;
      if (u.targetId && u.type !== 'perahu_ikan') {
        target = S.data.units.find(t => t.id === u.targetId && t.hp > 0 && S.isHostile(t.owner, u.owner)) ||
                 S.data.buildings.find(t => t.id === u.targetId && t.hp > 0 && S.isHostile(t.owner, u.owner));
        if (!target) u.targetId = null;
      }
      if (!target && u.task !== 'move' && u.type !== 'perahu_ikan') {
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
              if (KON.Audio) KON.Audio.playSpatial('cannon', target.x, target.z, controls.target, 38);
            } else if (u.isRocket) {
              u.animPhase = 'strike'; u.animTimer = 0;
              applyDamage(target, u.attack, u.owner);
              if (u.splashRadius > 0) dealSplashDamage(target.x, target.z, u.owner, u.splashRadius, u.attack);
              FX.spawnCombatEffect('rocket', { x: u.x, y: sy + 0.6, z: u.z }, { x: target.x, y: ty, z: target.z });
              if (KON.Audio) KON.Audio.playSpatial('cannon', u.x, u.z, controls.target, 42);
            } else if (u.isSiege || u.isShipCombat) {
              u.animPhase = 'strike'; u.animTimer = 0;
              applyDamage(target, u.attack, u.owner);
              if (u.splashRadius > 0) dealSplashDamage(target.x, target.z, u.owner, u.splashRadius, u.attack);
              FX.spawnCombatEffect('boulder', { x: u.x, y: sy + 0.3, z: u.z }, { x: target.x, y: ty, z: target.z });
              if (KON.Audio) KON.Audio.playSpatial('cannon', u.x, u.z, controls.target, 36);
            } else if (uTier >= 4 && (u.type === 'tombak' || u.type === 'pemanah')) {
              u.animPhase = 'strike'; u.animTimer = 0;
              applyDamage(target, u.attack, u.owner);
              FX.spawnCombatEffect('bullet', { x: u.x, y: sy, z: u.z }, { x: target.x, y: ty, z: target.z });
              if (KON.Audio) KON.Audio.playSpatial('cannon', u.x, u.z, controls.target, 22);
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
      } else if (u.task === 'move' && u.targetPos) {
        if (Math.hypot(u.targetPos.x - u.x, u.targetPos.z - u.z) > 0.55) {
          moveTowards(u, u.targetPos.x, u.targetPos.z, dt);
        } else {
          u.task = 'idle'; u.targetPos = null; u.path = [];
        }
      }
    }

    // Soft separation (same domain only, skip air units!)
    for (let i = 0; i < S.data.units.length; i++) {
      const a = S.data.units[i];
      if (a.isAir) continue;
      for (let j = i + 1; j < S.data.units.length; j++) {
        const b = S.data.units[j];
        if (b.isAir || a.isWater !== b.isWater) continue;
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

    // Cleanup dead units & buildings
    const deadUnits = S.data.units.filter(u => u.hp <= 0);
    deadUnits.forEach(u => {
      FX.spawnCombatEffect(u.isSiege || u.isShipCombat ? 'explosion' : 'hit_flash', { x: u.x, y: S.getHeightAt(u.x, u.z) + 0.4, z: u.z });
      const m = unitMeshes.get(u.id);
      if (m) { worldGroup.remove(m); unitMeshes.delete(u.id); }
      if (S.isHostile(u.owner, pid)) {
        S.data.resources.gold += 14;
        S.data.resources.food += 12;
      }
    });

    const deadBuildings = S.data.buildings.filter(b => b.hp <= 0);
    deadBuildings.forEach(b => {
      FX.spawnCombatEffect('explosion', { x: b.x, y: b.y + 0.5, z: b.z });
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

      // Check defeat per kingdom!
      S.data.activeKingdomIds.forEach(kid => {
        const f = S.data.factions[kid];
        if (!f || f.defeated) return;
        const aliveB = S.data.buildings.filter(b => b.owner === kid && b.hp > 0).length;
        if (aliveB === 0) {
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
      if (b.hp <= 0) continue;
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
    if (u.isWater) return t.terrain === 'water' || t.terrain === 'bridge';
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
        u.path = KON.Path.findPath(u, tx, tz, KON.LOW_GFX ? 360 : 480);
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

    const step = Math.min(dist, u.speed * dt);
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
      if (u.type === 'kavaleri') KON.Audio.playSpatial('horse', u.x, u.z, controls.target, 20);
      else if (!u.isSiege) KON.Audio.playSpatial('step', u.x, u.z, controls.target, 16);
    }
  }

  function syncVisuals(dt, nowSec) {
    const nowMs = performance.now();

    S.data.units.forEach(u => {
      const m = unitMeshes.get(u.id);
      if (!m || !m.visible) return;
      const isMoving = u._movingFrame && (nowMs - u._movingFrame < 120);
      const baseY = u.isAir
        ? 6.2 + Math.sin(nowSec * 2.5 + u.walkPhase * 0.5) * 0.35
        : (u.isWater ? 0.04 + Math.sin(nowSec * 2.2 + u.walkPhase * 0.4) * 0.045 : S.getHeightAt(u.x, u.z));
      m.position.set(u.x, baseY, u.z);
      if (u.isAir) m.rotation.z = Math.sin(nowSec * 2.0 + u.walkPhase) * 0.08;
      else if (u.isWater) m.rotation.z = Math.sin(nowSec * 1.6 + u.walkPhase * 0.3) * 0.035;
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
        else { wp.rotation.x *= 0.85; wp.rotation.y *= 0.85; }
      }

      updateHpBar(m.userData.hpBar, u.hp, u.maxHp, S.isHostile(u.owner, S.data.playerFactionId));
    });

    S.data.buildings.forEach(b => {
      const m = buildingMeshes.get(b.id);
      if (!m || !m.visible) return;
      const finial = m.getObjectByName('finial');
      if (finial) finial.rotation.y += dt * 0.9;
      const aura = m.getObjectByName('auraRing');
      if (aura) aura.rotation.z += dt * 0.25;
      updateHpBar(m.userData.hpBar, b.hp, b.maxHp, S.isHostile(b.owner, S.data.playerFactionId));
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
        const fState = S.data.fog[z * N + x];
        if (fState === 0) {
          ctx.fillStyle = '#0D1119';
          ctx.fillRect(x * cellW, z * cellH, cellW + 0.5, cellH + 0.5);
          continue;
        }
        const t = S.data.grid[z][x];
        if (t.terrain === 'water') ctx.fillStyle = '#2B6E82';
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

    // Buildings
    S.data.buildings.forEach(b => {
      if (b.hp <= 0) return;
      if (!S.isAllied(b.owner, pid) && !S.isTileExplored(b.gx, b.gz)) return;
      const k = C.KINGDOMS[b.owner];
      ctx.fillStyle = k ? k.hex : '#FF6644';
      const s = b.type === 'pendopo' ? 5 : (b.type === 'barak' || b.type === 'dermaga' ? 4 : 3);
      ctx.fillRect((b.gx + 0.5) * cellW - s / 2, (b.gz + 0.5) * cellH - s / 2, s, s);
      // Player barak rally flag pin
      if (b.owner === pid && b.type === 'barak' && b.rallyX != null && b.rallyZ != null) {
        const rg = C.worldToGrid(b.rallyX, b.rallyZ);
        ctx.fillStyle = '#FFE57A';
        ctx.beginPath();
        ctx.arc((rg.gx + 0.5) * cellW, (rg.gz + 0.5) * cellH, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Units
    S.data.units.forEach(u => {
      if (u.hp <= 0) return;
      const g = C.worldToGrid(u.x, u.z);
      if (!S.isAllied(u.owner, pid) && !S.isTileVisible(g.gx, g.gz)) return;
      const k = C.KINGDOMS[u.owner];
      ctx.fillStyle = k ? k.hex : '#FFFFFF';
      ctx.fillRect(g.gx * cellW - 0.5, g.gz * cellH - 0.5, 2.4, 2.4);
    });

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

  function updateHpBar(bar, hp, maxHp, isEnemy) {
    if (!bar) return;
    const ratio = Math.max(0, Math.min(1, hp / maxHp));
    bar.visible = ratio < 0.995;
    if (!bar.visible) return;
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
    applyEnvironment();
    focusCameraOnKingdom(S.data.playerFactionId);
    updateFogVisuals();
    combatMoodTimer = 0;
    isUnderAttack = false;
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
    if (uiUpdateTimer >= 0.25) {
      uiUpdateTimer = 0;
      if (onUiSync) onUiSync();
    }
  }

  function clearSelection() {
    S.data.selectedUnitIds = [];
    S.data.selection = null;
    S.data.rallyMode = null;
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
    restartGame: () => startMatch({ playerFactionId: S.data.playerFactionId, kingdomCount: S.data.kingdomCount }),
    isUnderAttack: () => isUnderAttack,
    setLowGfx,
    setBuildMode,
    rotateBuild,
    confirmBuild,
    demolishSelected,
    toggleAlliance,
    toggleRallyMode,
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
