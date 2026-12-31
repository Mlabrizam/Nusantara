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
  let buildingMeshes = new Map();
  let unitMeshes = new Map();
  let fishMeshes = [];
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

  let onUiSync = null;
  let onToast = null;

  function init(container, uiSyncCb, toastCb) {
    onUiSync = uiSyncCb;
    onToast = toastCb;

    S.initStarterKingdom();

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9BB8C9);
    scene.fog = new THREE.FogExp2(0x9EB4BE, 0.0085);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 220);
    camera.position.set(16, 22, 26);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.set(-1.5, 0, 1.5);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enableRotate = true;
    controls.enablePan = true;
    controls.screenSpacePanning = false;
    controls.minDistance = 12;
    controls.maxDistance = 72;
    controls.minPolarAngle = 0.42;
    controls.maxPolarAngle = Math.PI * 0.43;
    controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_ROTATE
    };
    controls.update();

    setupLights();
    worldGroup = new THREE.Group();
    scene.add(worldGroup);

    buildTerrainAndInstancedProps();
    buildRainSystem();
    buildTacticalCursor();
    FX.init(scene);

    boxEl = document.getElementById('selection-box');
    boxCountEl = document.getElementById('selection-box-count');

    S.data.buildings.forEach(b => spawnBuildingMesh(b));
    S.data.units.forEach(u => spawnUnitMesh(u));

    applyEnvironment();
    bindNetworkEvents();
    bindInput(renderer.domElement);
    window.addEventListener('resize', onResize);

    lastTime = performance.now();
    loop(lastTime);
  }

  function setupLights() {
    hemiLight = new THREE.HemisphereLight(0xDCEAF4, 0x5E4E36, 0.72);
    scene.add(hemiLight);

    sunLight = new THREE.DirectionalLight(0xFFE7B8, 1.65);
    sunLight.position.set(28, 40, 22);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 6;
    sunLight.shadow.camera.far = 130;
    const d = 46;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    moonLight = new THREE.DirectionalLight(0x7DA6E8, 0.0);
    moonLight.position.set(-24, 30, -20);
    scene.add(moonLight);

    rimLight = new THREE.DirectionalLight(0xE8B974, 0.34);
    rimLight.position.set(-22, 16, 26);
    scene.add(rimLight);
  }

  function clearWorldGroup() {
    while (worldGroup.children.length > 0) {
      worldGroup.remove(worldGroup.children[0]);
    }
    buildingMeshes.clear();
    unitMeshes.clear();
    fishMeshes = [];
    torchRefs = [];
  }

  function buildTerrainAndInstancedProps() {
    const N = C.GRID_SIZE;
    const ts = C.TILE_SIZE;
    const worldSpan = N * ts;

    // Under-slab earth base
    const baseSlab = new THREE.Mesh(
      new THREE.BoxGeometry(worldSpan + 4, 1.8, worldSpan + 4),
      new THREE.MeshStandardMaterial({ color: 0x3A2C21, roughness: 0.95 })
    );
    baseSlab.position.y = -0.92;
    baseSlab.receiveShadow = true;
    worldGroup.add(baseSlab);

    // Invisible raycast plane
    groundPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(worldSpan, worldSpan),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    groundPlane.rotation.x = -Math.PI / 2;
    worldGroup.add(groundPlane);

    // Subtle tile grid lines
    gridLines = new THREE.GridHelper(worldSpan, N, 0xDFBA59, 0x6F624D);
    gridLines.position.y = 0.035;
    gridLines.material.opacity = 0.13;
    gridLines.material.transparent = true;
    worldGroup.add(gridLines);

    // InstancedMesh 42x42 Terrain Tiles
    const tileGeo = new THREE.BoxGeometry(ts - 0.03, 0.14, ts - 0.03);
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
        let yPos = -0.05;

        if (tile.terrain === 'water' || tile.terrain === 'bridge') {
          yPos = -0.34;
          color.setHex(0x214C5A);
        } else if (tile.terrain === 'court') {
          yPos = -0.03;
          color.setHex((x + z) % 2 === 0 ? 0x99805E : 0x8F7655);
        } else if (tile.terrain === 'paddy') {
          yPos = -0.08;
          color.setHex(0x4E7538);
          paddyPositions.push(wp);
        } else if (tile.terrain === 'gold') {
          yPos = -0.02;
          color.setHex(0x6D6A5E);
          goldPositions.push(wp);
        } else if (tile.terrain === 'forest') {
          yPos = -0.04;
          color.setHex(0x3F5531);
          treePositions.push(wp);
        } else {
          const jitter = ((x * 7 + z * 13) % 5) * 0.015;
          color.setHex(0x4F683E).offsetHSL(0, 0, jitter - 0.03);
        }

        dummy.position.set(wp.x, yPos, wp.z);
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

    // Shimmering river water plane (slightly recessed below land)
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x2F7085,
      roughness: 0.14,
      metalness: 0.38,
      transparent: true,
      opacity: 0.78
    });
    const waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(worldSpan, worldSpan), waterMat);
    waterPlane.rotation.x = -Math.PI / 2;
    waterPlane.position.y = -0.09;
    waterPlane.name = 'riverWater';
    worldGroup.add(waterPlane);

    // Build wooden bridges across the river at z=19..20 and z=30..31
    [19, 30].forEach(bz => {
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
        bridge.position.set((pLeft.x + pRight.x) * 0.5, 0, (pLeft.z + pBot.z) * 0.5);
        worldGroup.add(bridge);
      }
    });

    // Animated fish spots in the river
    S.data.fishSpots.forEach((fs, k) => {
      const wp = C.gridToWorld(fs.gx, fs.gz);
      const fm = M.createFishSpotMesh();
      fm.position.set(wp.x, 0, wp.z);
      fm.userData.phase = k * 1.1;
      worldGroup.add(fm);
      fishMeshes.push(fm);
    });

    // Instanced Trees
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
          dummy.position.set(wp.x + ox, 0.62 * hScale, wp.z + oz);
          dummy.rotation.set(0, k + sub, 0);
          dummy.scale.set(hScale, hScale, hScale);
          dummy.updateMatrix();
          trunkIM.setMatrixAt(ti++, dummy.matrix);

          dummy.position.set(wp.x + ox, 1.35 * hScale, wp.z + oz);
          dummy.scale.set(hScale * 1.05, hScale * 0.95, hScale * 1.05);
          dummy.updateMatrix();
          crownIM.setMatrixAt(ci, dummy.matrix);
          color.setHex(sub === 0 ? 0x3C5E32 : 0x4C733B);
          crownIM.setColorAt(ci++, color);

          dummy.position.set(wp.x + ox, 1.95 * hScale, wp.z + oz);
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
      const stalkIM = new THREE.InstancedMesh(stalkGeo, stalkMat, paddyPositions.length * 9);
      let si = 0;
      paddyPositions.forEach((wp, k) => {
        for (let rz = -1; rz <= 1; rz++) {
          for (let rx = -1; rx <= 1; rx++) {
            dummy.position.set(wp.x + rx * 0.52, 0.15, wp.z + rz * 0.52);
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

    // Instanced Gold / Andesite Ore Mines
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
          dummy.position.set(wp.x + (r === 0 ? -0.22 : 0.28), r === 0 ? 0.42 : 0.28, wp.z + (r === 0 ? 0.1 : -0.24));
          dummy.rotation.set(k * 0.5, r * 1.1, k * 0.3);
          const sc = r === 0 ? 1.05 : 0.72;
          dummy.scale.set(sc, sc * 0.85, sc);
          dummy.updateMatrix();
          rockIM.setMatrixAt(ri++, dummy.matrix);
        }
        for (let v = 0; v < 3; v++) {
          dummy.position.set(wp.x + (v - 1) * 0.32, 0.45 + (v % 2) * 0.18, wp.z + (v === 1 ? 0.28 : -0.18));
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

    // Distant volcanic hills framing the wider 42x42 border
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x3A4A36, roughness: 0.96, flatShading: true });
    [
      [-56, -48, 28, 20],
      [48, -54, 32, 24],
      [58, 22, 24, 16],
      [-58, 24, 26, 15],
      [8, -58, 24, 18]
    ].forEach(([hx, hz, r, h]) => {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), hillMat);
      hill.position.set(hx, h * 0.42 - 1, hz);
      worldGroup.add(hill);
    });
  }

  function buildRainSystem() {
    const count = 1100;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 86;
      positions[i * 3 + 1] = Math.random() * 28;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 86;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xA8C8E8,
      size: 0.24,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    rainPoints = new THREE.Points(geo, mat);
    rainPoints.visible = false;
    scene.add(rainPoints);
  }

  function buildTacticalCursor() {
    tacticalCursor = new THREE.Group();
    tacticalCursor.position.set(0, 0.09, 0);

    const arcMat = new THREE.MeshBasicMaterial({
      color: P.goldBright,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    for (let i = 0; i < 4; i++) {
      const arcGeo = new THREE.RingGeometry(0.66, 0.78, 8, 1, i * (Math.PI / 2) + 0.18, Math.PI / 2 - 0.36);
      arcGeo.rotateX(-Math.PI / 2);
      const seg = new THREE.Mesh(arcGeo, arcMat);
      tacticalCursor.add(seg);
    }
    const dotGeo = new THREE.CircleGeometry(0.11, 12);
    dotGeo.rotateX(-Math.PI / 2);
    const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({
      color: 0xFFF2C6,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    }));
    dot.position.y = 0.01;
    tacticalCursor.add(dot);
    tacticalCursor.visible = false;
    scene.add(tacticalCursor);

    const pingGeo = new THREE.RingGeometry(0.32, 0.48, 22);
    pingGeo.rotateX(-Math.PI / 2);
    cmdPing = new THREE.Mesh(
      pingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x7FE07F,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    cmdPing.position.y = 0.11;
    cmdPing.visible = false;
    scene.add(cmdPing);
  }

  function showCursorAt(x, z) {
    if (!tacticalCursor) return;
    tacticalCursor.position.set(x, 0.09, z);
    tacticalCursor.visible = true;
    cursorPulse = 0.32;
  }

  function showCommandPing(x, z, isAttack) {
    if (!cmdPing) return;
    cmdPing.position.set(x, 0.11, z);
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

    if (!isNight && !isRain) {
      scene.background.setHex(0xA8C6D6);
      scene.fog.color.setHex(0xB4CAD4);
      scene.fog.density = 0.0072;
      sunLight.color.setHex(0xFFE7B8);
      sunLight.intensity = 1.85;
      hemiLight.color.setHex(0xE8F2FA);
      hemiLight.groundColor.setHex(0x6E593C);
      hemiLight.intensity = 0.75;
      moonLight.intensity = 0.0;
      renderer.toneMappingExposure = 1.1;
    } else if (!isNight && isRain) {
      scene.background.setHex(0x5E707D);
      scene.fog.color.setHex(0x617380);
      scene.fog.density = 0.017;
      sunLight.color.setHex(0xB8C8D4);
      sunLight.intensity = 0.65;
      hemiLight.color.setHex(0x9CB0C0);
      hemiLight.groundColor.setHex(0x3B403A);
      hemiLight.intensity = 0.62;
      moonLight.intensity = 0.0;
      renderer.toneMappingExposure = 0.96;
    } else if (isNight && !isRain) {
      scene.background.setHex(0x131D30);
      scene.fog.color.setHex(0x162238);
      scene.fog.density = 0.013;
      sunLight.intensity = 0.12;
      hemiLight.color.setHex(0x4E6899);
      hemiLight.groundColor.setHex(0x1A1820);
      hemiLight.intensity = 0.36;
      moonLight.intensity = 0.78;
      renderer.toneMappingExposure = 0.95;
    } else {
      scene.background.setHex(0x0D1422);
      scene.fog.color.setHex(0x101926);
      scene.fog.density = 0.020;
      sunLight.intensity = 0.05;
      hemiLight.color.setHex(0x394E70);
      hemiLight.groundColor.setHex(0x121218);
      hemiLight.intensity = 0.28;
      moonLight.intensity = 0.55;
      renderer.toneMappingExposure = 0.92;
    }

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
      torchRefs.push({
        buildingId: mesh.userData.entityId,
        torchLight: t.userData.torchLight,
        flame: t.userData.flame,
        phase: Math.random() * Math.PI * 2
      });
    });
  }

  function unregisterTorchesForBuilding(id) {
    torchRefs = torchRefs.filter(t => t.buildingId !== id);
  }

  function spawnBuildingMesh(b) {
    const mesh = M.createBuildingMesh(b.type, b.owner, b.level);
    mesh.position.set(b.x, 0, b.z);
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
    if (old) {
      unregisterTorchesForBuilding(b.id);
      worldGroup.remove(old);
      buildingMeshes.delete(b.id);
    }
    spawnBuildingMesh(b);
  }

  function spawnUnitMesh(u) {
    const wTier = u.owner === C.PLAYER_ID ? S.data.factionTech.senjata : 1;
    const mesh = M.createUnitMesh(u.type, u.owner, wTier);
    mesh.position.set(u.x, u.isWater ? 0.04 : 0, u.z);
    mesh.userData.entityKind = 'unit';
    mesh.userData.entityId = u.id;
    worldGroup.add(mesh);
    unitMeshes.set(u.id, mesh);
  }

  function setBuildMode(type) {
    S.data.buildMode = type || null;
    if (type && S.data.selectMode) {
      S.data.selectMode = false;
      controls.enabled = true;
      hideMarqueeBox();
    }
    if (ghostMesh) {
      scene.remove(ghostMesh);
      ghostMesh = null;
      ghostMat = null;
      ghostType = null;
    }

    gridLines.material.opacity = type ? 0.36 : 0.13;

    if (type) {
      ghostType = type;
      const preview = M.createBuildingMesh(type, C.PLAYER_ID, S.getBuildingTier(type));
      ghostMat = new THREE.MeshStandardMaterial({
        color: 0x62C96B,
        transparent: true,
        opacity: 0.48,
        roughness: 0.5
      });
      preview.traverse(child => {
        if (child.isMesh && !child.userData.isTorch) {
          child.material = ghostMat;
          child.castShadow = false;
        }
      });
      preview.userData.torches = [];
      scene.add(preview);
      ghostMesh = preview;
      ghostMesh.rotation.y = (S.data.buildRot || 0) * (Math.PI / 2);
      updateGhostAt(S.data.ghostTile.gx, S.data.ghostTile.gz);
      if (type === 'dermaga' && onToast) onToast('Letakkan Dermaga di tepi sungai!');
    }

    if (onUiSync) onUiSync();
  }

  function rotateBuild() {
    S.data.buildRot = S.data.buildRot ? 0 : 1;
    if (ghostMesh) {
      ghostMesh.rotation.y = S.data.buildRot * (Math.PI / 2);
    }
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
    ghostMesh.position.set(
      wc.x + (fp - 1) * C.TILE_SIZE * 0.5,
      0.04,
      wc.z + (fp - 1) * C.TILE_SIZE * 0.5
    );
    ghostMesh.rotation.y = (ghostType === 'tembok' || ghostType === 'gerbang')
      ? (S.data.buildRot || 0) * (Math.PI / 2)
      : 0;
    ghostMat.color.setHex(valid ? 0x62C96B : 0xD95745);
  }

  function confirmBuild() {
    if (S.data.gameOver) return false;
    const type = S.data.buildMode;
    if (!type) return false;
    const def = C.BUILDINGS[type];
    const { gx, gz, valid } = S.data.ghostTile;
    if (!valid) {
      if (onToast) onToast(type === 'dermaga' ? 'Dermaga harus di tanah tepi sungai!' : 'Lokasi terhalang! Pilih tile tanah kosong.');
      return false;
    }
    if (!S.canAfford(def.cost)) {
      if (onToast) onToast('Sumber daya tidak cukup untuk ' + def.name);
      return false;
    }

    const rot = (type === 'tembok' || type === 'gerbang') ? (S.data.buildRot || 0) : 0;
    S.spend(def.cost);
    KON.Network.emit('build_place', {
      buildingType: type,
      gx,
      gz,
      rot,
      tier: S.getBuildingTier(type)
    });
    haptic(25);
    if (type !== 'tembok') {
      setBuildMode(null);
    } else {
      updateGhostAt(rot === 0 ? gx + 1 : gx, rot === 1 ? gz + 1 : gz);
    }
    if (onUiSync) onUiSync();
    return true;
  }

  function trainUnit(unitType, preferredBuildingId) {
    if (S.data.gameOver) return;
    const def = C.UNITS[unitType];
    if (!def) return;
    const unlock = S.isUnitUnlocked(unitType);
    if (!unlock.ok) {
      if (onToast) onToast(def.name + ' terkunci — ' + unlock.reason + '!');
      return;
    }
    const pop = S.getPopulation();
    if (pop.used >= pop.cap) {
      if (onToast) onToast('Kapasitas populasi penuh! Bangun Bale Warga.');
      return;
    }
    if (!S.canAfford(def.cost)) {
      if (onToast) onToast('Sumber daya tidak cukup untuk ' + def.name);
      return;
    }
    const spawnBuilding =
      (preferredBuildingId && S.data.buildings.find(b => b.id === preferredBuildingId && b.owner === C.PLAYER_ID)) ||
      S.data.buildings.find(b => b.owner === C.PLAYER_ID && b.type === def.spawnAt) ||
      (!def.isWater ? S.data.buildings.find(b => b.owner === C.PLAYER_ID && b.type === 'pendopo') : null);

    if (!spawnBuilding) {
      if (onToast) onToast('Bangun ' + C.BUILDINGS[def.spawnAt].name + (def.isWater ? ' di tepi sungai!' : ' terlebih dahulu!'));
      return;
    }

    S.spend(def.cost);
    KON.Network.emit('spawn_unit', {
      unitType,
      buildingId: spawnBuilding.id
    });
    haptic(18);
    if (onUiSync) onUiSync();
  }

  function upgradeTech(techId) {
    if (S.data.gameOver) return;
    const tech = C.TECHS[techId];
    if (!tech) return;
    const curLvl = S.data.factionTech[techId];
    if (curLvl >= 3) {
      if (onToast) onToast(tech.name + ' sudah mencapai Tingkat Maksimal!');
      return;
    }
    const nextTier = tech.tiers[curLvl];
    if (!S.canAfford(nextTier.cost)) {
      if (onToast) onToast('Sumber daya belum cukup untuk ' + nextTier.label);
      return;
    }
    S.spend(nextTier.cost);
    KON.Network.emit('tech_upgraded', {
      techId,
      level: nextTier.level,
      label: nextTier.label
    });
    haptic(40);
    if (onUiSync) onUiSync();
  }

  function toggleTime() {
    S.data.env.time = S.data.env.time === 'siang' ? 'malam' : 'siang';
    applyEnvironment();
    haptic(12);
    if (onToast) onToast(S.data.env.time === 'malam' ? 'Malam tiba — obor kerajaan menyala' : 'Siang cerah — matahari Nusantara');
    if (onUiSync) onUiSync();
  }

  function toggleWeather() {
    S.data.env.weather = S.data.env.weather === 'terik' ? 'hujan' : 'terik';
    applyEnvironment();
    haptic(12);
    if (onToast) onToast(S.data.env.weather === 'hujan' ? 'Hujan turun — percikan air aktif' : 'Cuaca terik & kontras');
    if (onUiSync) onUiSync();
  }

  function triggerRaidWave() {
    if (S.data.gameOver) return;
    S.data.waveCount++;
    const playerEra = Math.max(
      S.data.factionTech.istana,
      S.data.factionTech.senjata,
      S.data.factionTech.tembok
    );
    const waveLevel = S.data.waveCount;
    const count = Math.min(12, 2 + Math.floor(waveLevel * 0.9) + (playerEra - 1));
    const hpMult = 1 + (waveLevel - 1) * 0.12 + (playerEra - 1) * 0.16;
    const atkMult = 1 + (waveLevel - 1) * 0.08 + (playerEra - 1) * 0.12;

    const spawnCoords = [
      C.gridToWorld(34, 8), C.gridToWorld(35, 10), C.gridToWorld(36, 12),
      C.gridToWorld(33, 9), C.gridToWorld(37, 14), C.gridToWorld(32, 7),
      C.gridToWorld(36, 26), C.gridToWorld(35, 28),
      // West-bank raiders crossing bridges so warships engage too!
      C.gridToWorld(6, 18), C.gridToWorld(7, 21), C.gridToWorld(6, 29), C.gridToWorld(8, 31)
    ];
    const poolTypes = waveLevel >= 3
      ? ['tombak', 'pemanah', 'kavaleri', 'tombak', 'pemanah']
      : ['tombak', 'tombak', 'pemanah'];

    for (let i = 0; i < count; i++) {
      const sp = spawnCoords[(i + waveLevel) % spawnCoords.length];
      const u = S.addUnit(poolTypes[i % poolTypes.length], sp.x, sp.z, C.ENEMY_ID);
      u.maxHp = Math.round(u.maxHp * hpMult);
      u.hp = u.maxHp;
      u.attack = Math.round(u.attack * atkMult);
      u.task = 'attack';
      spawnUnitMesh(u);
      FX.spawnCombatEffect('dust', { x: sp.x, y: 0.2, z: sp.z });
    }
    combatMoodTimer = Math.max(combatMoodTimer, 9.0);
    isUnderAttack = true;
    if (KON.Audio) {
      KON.Audio.setMusicMood('battle');
      KON.Audio.play('horn');
    }
    if (onToast) onToast(`Gelombang #${waveLevel} (Lv.${playerEra}): ${count} musuh menyerbu!`);
    haptic(35);
    if (onUiSync) onUiSync();
  }

  function applyDamage(target, rawDmg) {
    if (!target || target.hp <= 0) return;
    let dmg = rawDmg;
    // Royal armor reduction for player units (makes troops sturdy & not die easily)
    if (target.owner === C.PLAYER_ID && !target.footprint) {
      dmg = Math.max(2, rawDmg * (1 - S.getPlayerArmor()));
    }
    target.hp -= dmg;
    combatMoodTimer = 7.5;
  }

  function dealSplashDamage(cx, cz, owner, radius, dmg) {
    for (let i = 0; i < S.data.units.length; i++) {
      const u = S.data.units[i];
      if (u.owner !== owner && u.hp > 0 && Math.hypot(u.x - cx, u.z - cz) <= radius) {
        applyDamage(u, dmg * 0.72);
      }
    }
    for (let i = 0; i < S.data.buildings.length; i++) {
      const b = S.data.buildings[i];
      if (b.owner !== owner && b.hp > 0 && Math.hypot(b.x - cx, b.z - cz) <= radius + b.footprint) {
        applyDamage(b, dmg * 0.8);
      }
    }
  }

  function bindNetworkEvents() {
    KON.Network.on('build_place', msg => {
      if (S.canPlaceBuilding(msg.buildingType, msg.gx, msg.gz)) {
        const b = S.addBuilding(msg.buildingType, msg.gx, msg.gz, msg.playerId || C.PLAYER_ID, msg.rot || 0);
        spawnBuildingMesh(b);
        FX.spawnCombatEffect('build_dust', { x: b.x, y: 0.2, z: b.z });
        if (KON.Audio) KON.Audio.play('build');
        if (onToast) onToast(C.BUILDINGS[b.type].name + ' didirikan!');
        if (onUiSync) onUiSync();
      }
    });

    KON.Network.on('spawn_unit', msg => {
      const src = S.data.buildings.find(b => b.id === msg.buildingId);
      const def = C.UNITS[msg.unitType];
      let sx = 0, sz = 4;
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
      const u = S.addUnit(msg.unitType, sx, sz, msg.playerId || C.PLAYER_ID);
      spawnUnitMesh(u);
      FX.spawnCombatEffect(u.isWater ? 'water_splash' : 'dust', { x: sx, y: 0.2, z: sz });

      if (u.type === 'pekerja') assignNearestResource(u);
      if (u.type === 'perahu_ikan') assignNearestFishSpot(u);
      if (u.owner === C.PLAYER_ID && KON.Audio) KON.Audio.play('select');
      if (onToast) onToast(C.UNITS[u.type].name + ' siap bertugas!');
      if (onUiSync) onUiSync();
    });

    KON.Network.on('tech_upgraded', msg => {
      S.data.factionTech[msg.techId] = msg.level;
      if (msg.techId === 'tembok') {
        const mult = S.getWallHpMult();
        S.data.buildings.forEach(b => {
          if (b.owner === C.PLAYER_ID && (b.type === 'tembok' || b.type === 'gerbang' || b.type === 'menara')) {
            b.level = msg.level;
            const ratio = b.hp / b.maxHp;
            b.maxHp = Math.round(C.BUILDINGS[b.type].hp * mult);
            b.hp = Math.round(b.maxHp * ratio);
            rebuildBuildingMesh(b);
            FX.spawnCombatEffect('upgrade_aura', { x: b.x, y: 0.3, z: b.z });
          }
        });
      } else if (msg.techId === 'istana') {
        const mult = S.getIstanaHpMult();
        S.data.buildings.forEach(b => {
          if (b.owner === C.PLAYER_ID && (b.type === 'pendopo' || b.type === 'bale' || b.type === 'dermaga')) {
            b.level = msg.level;
            const ratio = b.hp / b.maxHp;
            b.maxHp = Math.round(C.BUILDINGS[b.type].hp * mult);
            b.hp = Math.round(b.maxHp * ratio);
            rebuildBuildingMesh(b);
            FX.spawnCombatEffect('upgrade_aura', { x: b.x, y: 0.3, z: b.z });
          }
        });
      } else if (msg.techId === 'senjata') {
        const atkMult = S.getWeaponAtkMult();
        const hpMult = S.getUnitHpMult();
        S.data.units.forEach(u => {
          if (u.owner === C.PLAYER_ID) {
            const def = C.UNITS[u.type];
            const ratio = u.hp / u.maxHp;
            u.attack = Math.round(def.attack * atkMult);
            u.maxHp = Math.round(def.hp * hpMult);
            u.hp = Math.min(u.maxHp, Math.round(u.maxHp * Math.max(ratio, 0.75)));
            const m = unitMeshes.get(u.id);
            if (m) M.updateUnitWeaponTier(m, msg.level);
            FX.spawnCombatEffect('upgrade_aura', { x: u.x, y: 0.2, z: u.z });
          }
        });
      }
      if (KON.Audio) KON.Audio.play('build');
      if (msg.techId === 'istana' && msg.level === 2) {
        if (onToast) onToast('Era Kadipaten! Tank Pelontar kini terbuka di Barak!');
      } else if (onToast) {
        onToast('Upgrade selesai: ' + C.TECHS[msg.techId].name + ' Lv.' + msg.level + ' (' + msg.label + ')');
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
    }
  }

  function assignNearestFishSpot(boat) {
    if (!S.data.fishSpots || S.data.fishSpots.length === 0) return;
    let best = null;
    let bestDist = Infinity;
    S.data.fishSpots.forEach(fs => {
      const wp = C.gridToWorld(fs.gx, fs.gz);
      const d = Math.hypot(wp.x - boat.x, wp.z - boat.z);
      if (d < bestDist) {
        bestDist = d;
        best = { gx: fs.gx, gz: fs.gz, kind: 'food' };
      }
    });
    if (best) {
      boat.resourceTile = best;
      boat.task = 'gather';
    }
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
      if (onToast) onToast('Mode Seleksi aktif — seret layar untuk memilih beberapa pasukan');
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
    const combatUnits = S.data.units.filter(
      u => u.owner === C.PLAYER_ID && u.hp > 0 && u.type !== 'pekerja' && u.type !== 'perahu_ikan'
    );
    const list = combatUnits.length > 0
      ? combatUnits
      : S.data.units.filter(u => u.owner === C.PLAYER_ID && u.hp > 0);
    if (list.length === 0) {
      if (onToast) onToast('Belum ada pasukan tersedia');
      return;
    }
    S.data.selectedUnitIds = list.map(u => u.id);
    S.data.selection = list.length === 1 ? { kind: 'unit', id: list[0].id } : null;
    updateSelectionRings();
    showCursorAt(list[0].x, list[0].z);
    if (onToast) onToast(list.length + ' pasukan dipilih — ketuk tanah/sungai atau musuh!');
    haptic(20);
    if (onUiSync) onUiSync();
  }

  function hideMarqueeBox() {
    if (boxEl) boxEl.classList.add('hidden');
  }

  function getUnitsInsideScreenBox(x1, y1, x2, y2) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    const rect = renderer.domElement.getBoundingClientRect();
    const matched = [];
    for (let i = 0; i < S.data.units.length; i++) {
      const u = S.data.units[i];
      if (u.owner !== C.PLAYER_ID || u.hp <= 0) continue;
      projVec.set(u.x, 0.85, u.z).project(camera);
      if (projVec.z < -1 || projVec.z > 1) continue;
      const sx = rect.left + (projVec.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-projVec.y * 0.5 + 0.5) * rect.height;
      if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) matched.push(u.id);
    }
    return matched;
  }

  function updateMarqueeVisual() {
    if (!boxEl) return;
    const minX = Math.min(boxStart.x, boxCurrent.x);
    const minY = Math.min(boxStart.y, boxCurrent.y);
    boxEl.style.left = minX + 'px';
    boxEl.style.top = minY + 'px';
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

      if (!S.data.gameOver && !S.data.buildMode && (S.data.selectMode || (e.pointerType === 'mouse' && e.shiftKey))) {
        isBoxSelecting = true;
        boxStart.x = e.clientX;
        boxStart.y = e.clientY;
        boxCurrent.x = e.clientX;
        boxCurrent.y = e.clientY;
        controls.enabled = false;
      }
    });

    dom.addEventListener('pointermove', e => {
      if (isBoxSelecting) {
        boxCurrent.x = e.clientX;
        boxCurrent.y = e.clientY;
        if (Math.hypot(boxCurrent.x - boxStart.x, boxCurrent.y - boxStart.y) > 8) {
          updateMarqueeVisual();
        }
        return;
      }
      if (e.pointerType === 'mouse' && !S.data.buildMode && tacticalCursor) {
        const rect = dom.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.setFromCamera(ndc, camera);
        const hit = raycaster.intersectObject(groundPlane);
        if (hit.length > 0) {
          tacticalCursor.position.set(hit[0].point.x, 0.09, hit[0].point.z);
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
            if (onToast) onToast(ids.length + ' pasukan dipilih!');
            haptic(20);
            if (S.data.selectMode) {
              S.data.selectMode = false;
              controls.enabled = true;
            }
          } else {
            if (onToast) onToast('Tidak ada pasukan di dalam kotak');
          }
          if (onUiSync) onUiSync();
          return;
        }
      }

      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      const elapsed = performance.now() - pointerDownPos.time;
      if (dist < 10 && elapsed < 360) handleTap(e.clientX, e.clientY);
    });

    dom.addEventListener('pointercancel', () => {
      isBoxSelecting = false;
      hideMarqueeBox();
      if (!S.data.selectMode) controls.enabled = true;
    });
  }

  function getSelectedPlayerUnits() {
    if (S.data.selectedUnitIds.length > 0) {
      return S.data.units.filter(u => u.owner === C.PLAYER_ID && u.hp > 0 && S.data.selectedUnitIds.includes(u.id));
    }
    if (S.data.selection && S.data.selection.kind === 'unit') {
      const u = S.data.units.find(x => x.id === S.data.selection.id && x.owner === C.PLAYER_ID && x.hp > 0);
      return u ? [u] : [];
    }
    return [];
  }

  function handleTap(clientX, clientY) {
    if (S.data.gameOver) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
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
    unitMeshes.forEach(m => targets.push(m));
    buildingMeshes.forEach(m => targets.push(m));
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

        if (selectedUnits.length > 0 && tappedEntity && tappedEntity.owner === C.ENEMY_ID) {
          selectedUnits.forEach(u => {
            if (u.type === 'perahu_ikan') return;
            u.task = 'attack';
            u.targetId = id;
          });
          showCommandPing(tappedEntity.x, tappedEntity.z, true);
          FX.spawnCombatEffect('hit_flash', { x: tappedEntity.x, y: 0.2, z: tappedEntity.z });
          KON.Network.emit('unit_command', {
            unitIds: selectedUnits.map(u => u.id),
            cmd: 'attack',
            targetId: id
          });
          if (KON.Audio) KON.Audio.play('click');
          if (onToast) onToast(selectedUnits.length + ' pasukan menyerang target!');
          haptic(20);
          return;
        }

        if (kind === 'unit' && tappedEntity && tappedEntity.owner === C.PLAYER_ID) {
          if (S.data.selectMode) {
            const idx = S.data.selectedUnitIds.indexOf(id);
            if (idx >= 0) S.data.selectedUnitIds.splice(idx, 1);
            else S.data.selectedUnitIds.push(id);
            S.data.selection = S.data.selectedUnitIds.length === 1
              ? { kind: 'unit', id: S.data.selectedUnitIds[0] }
              : null;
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
        // Fishing boats commanded to river fish spot
        const fishers = selectedUnits.filter(u => u.type === 'perahu_ikan');
        if (fishers.length > 0 && tile.terrain === 'water') {
          if (tile.fish) {
            fishers.forEach(fb => {
              fb.resourceTile = { gx: g.gx, gz: g.gz, kind: 'food' };
              fb.task = 'gather';
            });
            showCommandPing(pt.x, pt.z, false);
            FX.spawnCombatEffect('water_splash', { x: pt.x, y: 0.1, z: pt.z });
            if (KON.Audio) KON.Audio.play('click');
            if (onToast) onToast('Kapal Nelayan menuju titik ikan!');
            haptic(12);
            return;
          }
        }

        // Workers gather resource tiles
        if (tile.terrain === 'forest' || tile.terrain === 'paddy' || tile.terrain === 'gold') {
          const workers = selectedUnits.filter(u => u.type === 'pekerja');
          if (workers.length > 0) {
            const resKind = tile.terrain === 'forest' ? 'wood' : tile.terrain === 'paddy' ? 'food' : 'gold';
            workers.forEach(w => {
              w.resourceTile = { gx: g.gx, gz: g.gz, kind: resKind };
              w.task = 'gather';
            });
            showCommandPing(pt.x, pt.z, false);
            FX.spawnCombatEffect('dust', { x: pt.x, y: 0.2, z: pt.z });
            if (KON.Audio) KON.Audio.play('click');
            if (onToast) onToast(workers.length + ' pekerja menuju sumber ' + (resKind === 'wood' ? 'Kayu' : resKind === 'food' ? 'Pangan' : 'Emas'));
            haptic(12);
            return;
          }
        }

        // Move units (water units move on water/bridge; land units move on land/bridge)
        const isWaterTile = tile.terrain === 'water' || tile.terrain === 'bridge';
        const isLandTile = tile.terrain !== 'water';
        let movedAny = false;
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
          });
          movedAny = true;
          showCommandPing(pt.x, pt.z, false);
          FX.spawnCombatEffect(movable[0].isWater ? 'water_splash' : 'dust', { x: pt.x, y: 0.15, z: pt.z });
          KON.Network.emit('unit_command', {
            unitIds: movable.map(u => u.id),
            cmd: 'move',
            targetPos: { x: +pt.x.toFixed(2), z: +pt.z.toFixed(2) }
          });
          if (KON.Audio) KON.Audio.play('click');
          haptic(10);
          return;
        }
        if (!movedAny) {
          if (onToast) onToast(selectedUnits[0].isWater ? 'Perahu hanya berlayar di sungai!' : 'Pasukan darat tidak bisa masuk sungai (gunakan jembatan)!');
          return;
        }
      }

      S.data.selectedUnitIds = [];
      S.data.selection = null;
      updateSelectionRings();
      if (onUiSync) onUiSync();
    }
  }

  function updateSelectionRings() {
    const sel = S.data.selection;
    const multiIds = S.data.selectedUnitIds;
    unitMeshes.forEach((m, id) => {
      if (m.userData.selRing) {
        m.userData.selRing.visible = multiIds.includes(id) || !!(sel && sel.kind === 'unit' && sel.id === id);
      }
    });
    buildingMeshes.forEach((m, id) => {
      if (m.userData.selRing) m.userData.selRing.visible = !!(sel && sel.kind === 'building' && sel.id === id);
    });
  }

  function findNearestEnemy(x, z, owner, maxRange) {
    let best = null;
    let bestDist = maxRange;
    for (let i = 0; i < S.data.units.length; i++) {
      const u = S.data.units[i];
      if (u.owner !== owner && u.hp > 0) {
        const d = Math.hypot(u.x - x, u.z - z);
        if (d < bestDist) { bestDist = d; best = u; }
      }
    }
    if (best) return best;
    for (let i = 0; i < S.data.buildings.length; i++) {
      const b = S.data.buildings[i];
      if (b.owner !== owner && b.hp > 0) {
        const d = Math.hypot(b.x - x, b.z - z);
        if (d < bestDist) { bestDist = d; best = b; }
      }
    }
    return best;
  }

  function stepSimulation(dt) {
    if (S.data.gameOver) return;

    // Periodic enemy wave timer
    S.data.waveTimer -= dt;
    if (S.data.waveTimer <= 0) {
      S.data.waveTimer = 46;
      const aliveEnemies = S.data.units.filter(u => u.owner === C.ENEMY_ID && u.hp > 0).length;
      if (aliveEnemies < 8) triggerRaidWave();
    }

    // Dynamic battle vs calm music mood check
    if (combatMoodTimer > 0) combatMoodTimer -= dt;
    let enemyNearBase = false;
    for (let i = 0; i < S.data.units.length && !enemyNearBase; i++) {
      const e = S.data.units[i];
      if (e.owner !== C.ENEMY_ID || e.hp <= 0) continue;
      for (let j = 0; j < S.data.buildings.length; j++) {
        const pb = S.data.buildings[j];
        if (pb.owner === C.PLAYER_ID && pb.hp > 0 && Math.hypot(e.x - pb.x, e.z - pb.z) < 22) {
          enemyNearBase = true;
          break;
        }
      }
    }
    isUnderAttack = combatMoodTimer > 0 || enemyNearBase;
    if (KON.Audio) {
      KON.Audio.setMusicMood(isUnderAttack ? 'battle' : 'calm');
    }

    // Tower defense arrows
    S.data.buildings.forEach(b => {
      if (b.type !== 'menara' || b.hp <= 0) return;
      const def = C.BUILDINGS.menara;
      b.attackCd -= dt;
      if (b.attackCd <= 0) {
        const enemy = findNearestEnemy(b.x, b.z, b.owner, def.range);
        if (enemy) {
          b.attackCd = def.cooldown;
          applyDamage(enemy, def.attack + (b.level - 1) * 6);
          FX.spawnCombatEffect(
            'arrow',
            { x: b.x, y: 3.4, z: b.z },
            { x: enemy.x, y: 0.7, z: enemy.z }
          );
          if (KON.Audio) KON.Audio.playSpatial('arrow', b.x, b.z, controls.target, 28);
        }
      }
    });

    const pendopo = S.data.buildings.find(b => b.owner === C.PLAYER_ID && b.type === 'pendopo' && b.hp > 0);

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

      // Fishing boat auto-fishing loop
      if (u.type === 'perahu_ikan' && u.owner === C.PLAYER_ID && (u.task === 'gather' || u.task === 'return')) {
        if (u.task === 'gather' && u.resourceTile) {
          const wp = C.gridToWorld(u.resourceTile.gx, u.resourceTile.gz);
          const dist = Math.hypot(wp.x - u.x, wp.z - u.z);
          if (dist > 1.8) {
            moveTowards(u, wp.x, wp.z, dt);
          } else {
            const prev = Math.floor(u.gatherTimer / 0.8);
            u.gatherTimer += dt;
            const cur = Math.floor(u.gatherTimer / 0.8);
            if (cur > prev) FX.spawnCombatEffect('water_splash', { x: wp.x, y: 0.05, z: wp.z });
            if (u.gatherTimer >= 2.1) {
              u.gatherTimer = 0;
              u.carryType = 'food';
              u.carryAmount = u.gatherRate;
              u.task = 'return';
            }
          }
        } else if (u.task === 'return') {
          const dock = findNearestDock(u.x, u.z, C.PLAYER_ID);
          if (dock) {
            const wt = S.findAdjacentWaterTile(dock.gx, dock.gz);
            const dp = C.gridToWorld(wt.gx, wt.gz);
            const dist = Math.hypot(dp.x - u.x, dp.z - u.z);
            if (dist > 2.2) {
              moveTowards(u, dp.x, dp.z, dt);
            } else {
              S.data.resources.food += u.carryAmount;
              u.carryAmount = 0;
              u.carryType = null;
              FX.spawnCombatEffect('water_splash', { x: u.x, y: 0.05, z: u.z });
              u.task = 'gather';
            }
          }
        }
        continue;
      }

      // Land worker gather & return loop
      if (u.type === 'pekerja' && u.owner === C.PLAYER_ID && (u.task === 'gather' || u.task === 'return')) {
        if (u.task === 'gather' && u.resourceTile) {
          const wp = C.gridToWorld(u.resourceTile.gx, u.resourceTile.gz);
          const dist = Math.hypot(wp.x - u.x, wp.z - u.z);
          if (dist > 1.7) {
            moveTowards(u, wp.x, wp.z, dt);
          } else {
            const prevStep = Math.floor(u.gatherTimer / 0.55);
            u.gatherTimer += dt;
            const curStep = Math.floor(u.gatherTimer / 0.55);
            u.rotY = Math.atan2(wp.x - u.x, wp.z - u.z);
            if (curStep > prevStep && KON.Audio) {
              KON.Audio.playSpatial('chop', wp.x, wp.z, controls.target, 18);
            }
            if (u.gatherTimer >= 1.5) {
              u.gatherTimer = 0;
              u.carryType = u.resourceTile.kind;
              u.carryAmount = u.gatherRate;
              u.task = 'return';
              FX.spawnCombatEffect('dust', { x: wp.x, y: 0.3, z: wp.z });
            }
          }
        } else if (u.task === 'return' && pendopo) {
          const dist = Math.hypot(pendopo.x - u.x, pendopo.z - u.z);
          if (dist > 2.8) {
            moveTowards(u, pendopo.x, pendopo.z, dt);
          } else {
            S.data.resources[u.carryType] += u.carryAmount;
            u.carryAmount = 0;
            u.carryType = null;
            u.task = 'gather';
          }
        }
        continue;
      }

      // Combat targeting
      let target = null;
      if (u.targetId && u.type !== 'perahu_ikan') {
        target = S.data.units.find(t => t.id === u.targetId && t.hp > 0) ||
                 S.data.buildings.find(t => t.id === u.targetId && t.hp > 0);
        if (!target) u.targetId = null;
      }
      if (!target && u.task !== 'move' && u.type !== 'perahu_ikan') {
        const aggroRange = u.owner === C.ENEMY_ID ? 58 : (u.type === 'pekerja' ? 0 : (u.isShipCombat ? 15.0 : u.isSiege ? 14.5 : 11.5));
        if (aggroRange > 0) target = findNearestEnemy(u.x, u.z, u.owner, aggroRange);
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
            if (u.isSiege || u.isShipCombat) {
              // Heavy boulder / cannonball with splash damage!
              u.animPhase = 'strike';
              u.animTimer = 0;
              applyDamage(target, u.attack);
              if (u.splashRadius > 0) {
                dealSplashDamage(target.x, target.z, u.owner, u.splashRadius, u.attack);
              }
              FX.spawnCombatEffect(
                'boulder',
                { x: u.x, y: u.isShipCombat ? 1.0 : 1.7, z: u.z },
                { x: target.x, y: 0.45, z: target.z }
              );
              if (KON.Audio) KON.Audio.playSpatial('cannon', u.x, u.z, controls.target, 34);
            } else if (u.type === 'pemanah') {
              u.animPhase = 'strike';
              u.animTimer = 0;
              applyDamage(target, u.attack);
              FX.spawnCombatEffect(
                'arrow',
                { x: u.x, y: 1.25, z: u.z },
                { x: target.x, y: 0.75, z: target.z }
              );
              if (KON.Audio) KON.Audio.playSpatial('arrow', u.x, u.z, controls.target, 26);
            } else {
              u.animPhase = 'raise';
              u.animTimer = 0;
              applyDamage(target, u.attack);
              FX.spawnCombatEffect(
                'slash',
                { x: u.x, y: 0.9, z: u.z },
                { x: target.x, y: 0.9, z: target.z }
              );
              if (KON.Audio) KON.Audio.playSpatial('sword', u.x, u.z, controls.target, 24);
              if (Math.random() < 0.45) FX.spawnCombatEffect('spark', { x: target.x, y: 0.85, z: target.z });
            }
          }
        }
      } else if (u.task === 'move' && u.targetPos) {
        const dist = Math.hypot(u.targetPos.x - u.x, u.targetPos.z - u.z);
        if (dist > 0.4) {
          moveTowards(u, u.targetPos.x, u.targetPos.z, dt);
        } else {
          u.task = 'idle';
          u.targetPos = null;
        }
      }
    }

    // Unit separation (only within same domain: land vs water)
    for (let i = 0; i < S.data.units.length; i++) {
      const a = S.data.units[i];
      for (let j = i + 1; j < S.data.units.length; j++) {
        const b = S.data.units[j];
        if (a.isWater !== b.isWater) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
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

    // Cleanup dead entities
    const deadUnits = S.data.units.filter(u => u.hp <= 0);
    deadUnits.forEach(u => {
      FX.spawnCombatEffect(u.isSiege || u.isShipCombat ? 'explosion' : 'hit_flash', { x: u.x, y: 0.4, z: u.z });
      const m = unitMeshes.get(u.id);
      if (m) { worldGroup.remove(m); unitMeshes.delete(u.id); }
      if (u.owner === C.ENEMY_ID) {
        S.data.resources.gold += 14;
        S.data.resources.food += 12;
      }
    });

    const deadBuildings = S.data.buildings.filter(b => b.hp <= 0);
    deadBuildings.forEach(b => {
      FX.spawnCombatEffect('explosion', { x: b.x, y: 0.5, z: b.z });
      const m = buildingMeshes.get(b.id);
      if (m) {
        unregisterTorchesForBuilding(b.id);
        worldGroup.remove(m);
        buildingMeshes.delete(b.id);
      }
    });

    if (deadUnits.length > 0 || deadBuildings.length > 0) {
      S.removeDeadEntities();
      S.data.selectedUnitIds = S.data.selectedUnitIds.filter(id => S.data.units.some(u => u.id === id));
      if (S.data.selection) {
        const exists = S.data.units.some(u => u.id === S.data.selection.id) ||
                       S.data.buildings.some(b => b.id === S.data.selection.id);
        if (!exists) S.data.selection = null;
      }
      if (S.data.selectedUnitIds.length === 1 && !S.data.selection) {
        S.data.selection = { kind: 'unit', id: S.data.selectedUnitIds[0] };
      }

      // GAME OVER CHECK: when ALL player buildings are destroyed!
      const playerBuildingsAlive = S.data.buildings.filter(b => b.owner === C.PLAYER_ID && b.hp > 0).length;
      if (playerBuildingsAlive === 0 && !S.data.gameOver) {
        S.data.gameOver = true;
        if (KON.Audio) {
          KON.Audio.play('horn');
          KON.Audio.setMusicMood('calm');
        }
        if (onUiSync) onUiSync();
      }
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
    let x = nx, z = nz;
    let blockedBy = null;
    for (let i = 0; i < S.data.buildings.length; i++) {
      const b = S.data.buildings[i];
      if (b.hp <= 0) continue;
      if (b.type === 'gerbang' && b.owner === u.owner) continue;
      const ext = getBuildingHalfExtents(b);
      const minX = b.x - ext.hx - rad;
      const maxX = b.x + ext.hx + rad;
      const minZ = b.z - ext.hz - rad;
      const maxZ = b.z + ext.hz + rad;
      if (x > minX && x < maxX && z > minZ && z < maxZ) {
        const dLeft = x - minX, dRight = maxX - x, dTop = z - minZ, dBottom = maxZ - z;
        const m = Math.min(dLeft, dRight, dTop, dBottom);
        if (m === dLeft) x = minX;
        else if (m === dRight) x = maxX;
        else if (m === dTop) z = minZ;
        else z = maxZ;
        if (!blockedBy || b.owner !== u.owner) blockedBy = b;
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
    const dx = tx - u.x;
    const dz = tz - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return;
    const step = Math.min(dist, u.speed * dt);
    let desiredX = u.x + (dx / dist) * step;
    let desiredZ = u.z + (dz / dist) * step;

    // Enforce terrain domain (boats stay in river/under bridges; land units stay off deep water & cross bridges)
    if (!isValidTileForUnit(u, desiredX, desiredZ)) {
      if (isValidTileForUnit(u, u.x, desiredZ)) desiredX = u.x;
      else if (isValidTileForUnit(u, desiredX, u.z)) desiredZ = u.z;
      else {
        // Gentle nudge back toward nearest valid water bridge/channel for enemy AI
        if (!u.isWater && u.owner === C.ENEMY_ID) {
          const bZ = Math.abs(u.z - (19.5 * C.TILE_SIZE - C.GRID_SIZE * C.TILE_SIZE * 0.5)) <
                     Math.abs(u.z - (30.5 * C.TILE_SIZE - C.GRID_SIZE * C.TILE_SIZE * 0.5))
            ? C.gridToWorld(14, 19).z
            : C.gridToWorld(14, 30).z;
          const bDir = Math.sign(bZ - u.z);
          if (bDir !== 0 && isValidTileForUnit(u, u.x, u.z + bDir * step)) {
            desiredX = u.x;
            desiredZ = u.z + bDir * step;
          } else {
            return;
          }
        } else {
          return;
        }
      }
    }

    if (!u.isWater) {
      const col = resolveBuildingCollision(u, desiredX, desiredZ);
      if (col.blockedBy && col.blockedBy.owner !== u.owner && u.owner === C.ENEMY_ID) {
        u.targetId = col.blockedBy.id;
      }
      u.x = col.x;
      u.z = col.z;
    } else {
      u.x = desiredX;
      u.z = desiredZ;
    }

    u.rotY = Math.atan2(dx, dz);

    const prevStride = Math.floor(u.walkPhase / Math.PI);
    u.walkPhase += dt * (u.type === 'kavaleri' ? 14 : u.isWater ? 4.5 : u.isSiege ? 6 : 11);
    const curStride = Math.floor(u.walkPhase / Math.PI);
    u._movingFrame = performance.now();

    if (!u.isWater && curStride > prevStride && KON.Audio) {
      if (u.type === 'kavaleri') KON.Audio.playSpatial('horse', u.x, u.z, controls.target, 20);
      else if (!u.isSiege) KON.Audio.playSpatial('step', u.x, u.z, controls.target, 16);
    }
  }

  function syncVisuals(dt, nowSec) {
    const nowMs = performance.now();

    S.data.units.forEach(u => {
      const m = unitMeshes.get(u.id);
      if (!m) return;
      const isMoving = u._movingFrame && (nowMs - u._movingFrame < 120);

      if (u.isWater) {
        // Gentle buoyant boat bobbing on the river
        const bob = Math.sin(nowSec * 2.2 + u.walkPhase * 0.4) * 0.045;
        m.position.set(u.x, 0.04 + bob, u.z);
        m.rotation.z = Math.sin(nowSec * 1.6 + u.walkPhase * 0.3) * 0.035;
      } else {
        m.position.set(u.x, 0, u.z);
      }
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
          human.legL.rotation.x *= 0.78;
          human.legR.rotation.x *= 0.78;
          human.armL.rotation.x *= 0.78;
          human.bodyRoot.position.y *= 0.78;
        }
      } else if (horse) {
        if (isMoving) {
          const g1 = Math.sin(u.walkPhase);
          const g2 = Math.sin(u.walkPhase + 0.55);
          horse.fl.rotation.x = g1 * 0.64;
          horse.br.rotation.x = g2 * 0.64;
          horse.fr.rotation.x = -g1 * 0.64;
          horse.bl.rotation.x = -g2 * 0.64;
          horse.bodyGroup.position.y = 0.66 + Math.abs(g1) * 0.06;
          horse.bodyGroup.rotation.x = Math.sin(u.walkPhase * 2) * 0.05;
          horse.tail.rotation.x = 0.35 + Math.abs(g1) * 0.35;
        } else {
          horse.fl.rotation.x *= 0.78;
          horse.fr.rotation.x *= 0.78;
          horse.bl.rotation.x *= 0.78;
          horse.br.rotation.x *= 0.78;
          horse.bodyGroup.position.y = 0.66 + (horse.bodyGroup.position.y - 0.66) * 0.78;
          horse.bodyGroup.rotation.x *= 0.78;
          horse.tail.rotation.x = 0.35 + Math.sin(nowSec * 2.5) * 0.08;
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
        } else if (u.animPhase === 'raise') {
          wp.rotation.x = -0.95; wp.rotation.y = -0.35;
        } else if (u.animPhase === 'strike') {
          wp.rotation.x = 0.68; wp.rotation.y = 0.45;
        } else if (u.animPhase === 'recover') {
          wp.rotation.x = 0.15; wp.rotation.y = 0.08;
        } else if (u.task === 'gather' && u.gatherTimer > 0 && u.type === 'pekerja') {
          wp.rotation.x = Math.sin(nowSec * 9) * 0.55;
        } else {
          wp.rotation.x *= 0.85; wp.rotation.y *= 0.85;
        }
      }

      updateHpBar(m.userData.hpBar, u.hp, u.maxHp, u.owner === C.ENEMY_ID);
    });

    // Building animations
    S.data.buildings.forEach(b => {
      const m = buildingMeshes.get(b.id);
      if (!m) return;
      const finial = m.getObjectByName('finial');
      if (finial) finial.rotation.y += dt * 0.9;
      const aura = m.getObjectByName('auraRing');
      if (aura) aura.rotation.z += dt * 0.25;
      updateHpBar(m.userData.hpBar, b.hp, b.maxHp, b.owner === C.ENEMY_ID);
    });

    // Fish spots shimmer & jumping fish arcs
    for (let i = 0; i < fishMeshes.length; i++) {
      const fm = fishMeshes[i];
      const ph = fm.userData.phase || 0;
      const r1 = fm.userData.ring1;
      const r2 = fm.userData.ring2;
      const p1 = (nowSec * 0.55 + ph) % 1;
      const p2 = (nowSec * 0.55 + ph + 0.5) % 1;
      if (r1) { r1.scale.set(0.4 + p1 * 1.1, 0.4 + p1 * 1.1, 1); r1.material.opacity = (1 - p1) * 0.6; }
      if (r2) { r2.scale.set(0.4 + p2 * 1.1, 0.4 + p2 * 1.1, 1); r2.material.opacity = (1 - p2) * 0.6; }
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

    // Flicker torches softly
    const isNight = S.data.env.time === 'malam';
    const isRain = S.data.env.weather === 'hujan';
    if (isNight || isRain) {
      for (let i = 0; i < torchRefs.length; i++) {
        const t = torchRefs[i];
        const flick = 0.88 + Math.sin(nowSec * 12 + t.phase) * 0.14;
        t.torchLight.intensity = (isNight ? 2.8 : 0.7) * flick;
        t.flame.scale.set(flick, 0.9 + Math.sin(nowSec * 16 + t.phase) * 0.22, flick);
      }
    }

    // Rain update
    if (rainPoints.visible) {
      const attr = rainPoints.geometry.attributes.position;
      const arr = attr.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= dt * 24;
        arr[i] -= dt * 2.2;
        if (arr[i + 1] < 0) {
          arr[i + 1] = 24 + Math.random() * 4;
          arr[i] = (Math.random() - 0.5) * 86;
        }
      }
      attr.needsUpdate = true;
      rainSplashTimer -= dt;
      if (rainSplashTimer <= 0) {
        rainSplashTimer = 0.14;
        FX.spawnCombatEffect('splash', {
          x: controls.target.x + (Math.random() - 0.5) * 28,
          y: 0.08,
          z: controls.target.z + (Math.random() - 0.5) * 28
        });
      }
    }

    if (tacticalCursor && tacticalCursor.visible) {
      tacticalCursor.rotation.y += dt * 1.1;
      if (cursorPulse > 0) {
        cursorPulse = Math.max(0, cursorPulse - dt);
        const s = 1 + Math.sin(cursorPulse * Math.PI * 3.1) * 0.25;
        tacticalCursor.scale.set(s, 1, s);
      } else {
        tacticalCursor.scale.set(1, 1, 1);
      }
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
    if (isEnemy) bar.userData.fillMat.color.setHex(0xD95745);
    else bar.userData.fillMat.color.setHex(ratio > 0.5 ? 0x76B352 : ratio > 0.25 ? 0xE0B143 : 0xD95745);
  }

  function haptic(ms) {
    if (window.AndroidBridge && window.AndroidBridge.vibrate) {
      try { window.AndroidBridge.vibrate(ms); } catch (e) {}
    }
  }

  function onResize() {
    if (!renderer || !camera) return;
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  function restartGame() {
    setBuildMode(null);
    FX.clearAll();
    clearWorldGroup();
    S.resetGame();
    buildTerrainAndInstancedProps();
    S.data.buildings.forEach(b => spawnBuildingMesh(b));
    S.data.units.forEach(u => spawnUnitMesh(u));
    applyEnvironment();
    combatMoodTimer = 0;
    isUnderAttack = false;
    if (KON.Audio) {
      KON.Audio.setMusicMood('calm');
      KON.Audio.play('build');
    }
    camera.position.set(16, 22, 26);
    controls.target.set(-1.5, 0, 1.5);
    controls.update();
    if (onToast) onToast('Kerajaan dimulai ulang dari awal!');
    if (onUiSync) onUiSync();
  }

  function loop(now) {
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    controls.update();
    stepSimulation(dt);
    FX.update(dt);
    syncVisuals(dt, now * 0.001);

    const shake = FX.getShakeOffset();
    if (shake.x !== 0 || shake.y !== 0) {
      camera.position.x += shake.x;
      camera.position.y += shake.y;
      renderer.render(scene, camera);
      camera.position.x -= shake.x;
      camera.position.y -= shake.y;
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
    updateSelectionRings();
    if (onUiSync) onUiSync();
  }

  return {
    init,
    restartGame,
    isUnderAttack: () => isUnderAttack,
    setBuildMode,
    rotateBuild,
    confirmBuild,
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
