window.KON = window.KON || {};

/**
 * Pure serializable game state (tanpa referensi Three.js).
 * Mendukung 2-4 kerajaan Nusantara, peta 72x72 dengan lautan sekeliling,
 * 4 pulau terpencil kaya sumber daya, rawa dangkal, jembatan bangun-sendiri,
 * sumber daya yang bisa habis, hewan buruan, rumah sakit, supermarket, & kapal angkut.
 */
KON.State = (function () {
  const C = KON.CONFIG;
  let nextId = 1;

  const data = {
    grid: [], // 72x72: { terrain, origTerrain, elev, occupiedBy, resourceAmount, maxResource, fish }
    fog: null, // Uint8Array(72*72): 0=unexplored, 1=explored, 2=visible
    resources: { wood: 420, food: 340, gold: 300 },
    factionTech: { tembok: 1, senjata: 1, istana: 1 },
    env: { time: 'siang', weather: 'terik' },
    factions: {},
    activeKingdomIds: ['majapahit', 'sriwijaya'],
    playerFactionId: 'majapahit',
    kingdomCount: 2,
    alliances: {},
    buildings: [],
    units: [],
    animals: [], // { id, type, x, z, y, rotY, hp, maxHp, foodAmount, alive, homeX, homeZ, wanderTimer, targetX, targetZ }
    fishSpots: [],
    selection: null,
    selectedUnitIds: [],
    selectMode: false,
    buildMode: null,
    buildRot: 0,
    rallyMode: null,
    commandMode: null,
    techQueues: {}, // { [techId]: { techId, level, label, elapsed, duration } }
    cheats: {
      instant: false,         // kesuwen
      revealAll: false,       // melek
      unlimitedPlayer: false, // sugih
      unlimitedAll: false     // kaya
    },
    ghostTile: { gx: 20, gz: 55, valid: true },
    waveCount: 0,
    waveTimer: 44,
    started: false,
    gameOver: false,
    victory: false
  };

  function genId(prefix) {
    return prefix + '_' + (nextId++);
  }

  let seed = 24713;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  function allianceKey(a, b) {
    return a < b ? a + '|' + b : b + '|' + a;
  }

  function isAllied(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    return !!data.alliances[allianceKey(a, b)];
  }

  function isHostile(a, b) {
    if (!a || !b || a === b) return false;
    return !isAllied(a, b);
  }

  function setAlliance(a, b, allied) {
    if (!a || !b || a === b) return;
    data.alliances[allianceKey(a, b)] = !!allied;
  }

  function riverCenterX(z) {
    return Math.round(35.5 + Math.sin(z * 0.11) * 3.4);
  }

  function rawHeight(gx, gz) {
    const h =
      Math.sin(gx * 0.15) * Math.cos(gz * 0.14) * 0.92 +
      Math.sin((gx + gz) * 0.095) * 0.52 +
      Math.cos((gx - gz) * 0.19) * 0.34;
    return Math.max(0.08, h * 0.72 + 0.42);
  }

  const REMOTE_ISLANDS = [
    { cx: 6, gz: 36, rx: 4.3, rz: 6.2, name: 'Pulau Barat' },
    { cx: 65, gz: 36, rx: 4.3, rz: 6.2, name: 'Pulau Timur' },
    { cx: 36, gz: 6, rx: 6.4, rz: 4.1, name: 'Pulau Utara' },
    { cx: 36, gz: 65, rx: 6.4, rz: 4.1, name: 'Pulau Selatan' }
  ];

  function isMainLandTile(x, z) {
    const cx = 35.5, cz = 35.5;
    const dx = Math.abs(x - cx) / 24.5;
    const dz = Math.abs(z - cz) / 24.5;
    const noise = Math.sin(x * 0.31 + z * 0.17) * 0.055 + Math.cos(z * 0.29 - x * 0.21) * 0.045;
    const shape = Math.max(dx, dz) * 0.62 + Math.hypot(dx, dz) * 0.38;
    return shape + noise <= 0.96;
  }

  function inRemoteIsland(x, z) {
    for (let i = 0; i < REMOTE_ISLANDS.length; i++) {
      const isl = REMOTE_ISLANDS[i];
      const dx = (x - isl.cx) / isl.rx;
      const dz = (z - isl.gz) / isl.rz;
      const noise = Math.sin(x * 0.7 + z * 0.5) * 0.09;
      if (dx * dx + dz * dz + noise <= 1.0) return i;
    }
    return -1;
  }

  function spawnAnimal(type, x, z) {
    const isBull = type === 'banteng';
    const hp = isBull ? 75 : 42;
    data.animals.push({
      id: genId('a'),
      type,
      x,
      z,
      y: getHeightAt(x, z),
      rotY: rand() * Math.PI * 2,
      hp,
      maxHp: hp,
      foodAmount: isBull ? 170 : 105,
      alive: true,
      homeX: x,
      homeZ: z,
      wanderTimer: 1.5 + rand() * 4,
      targetX: x,
      targetZ: z,
      walkPhase: rand() * Math.PI * 2
    });
  }

  function initGrid() {
    seed = 24713;
    const N = C.GRID_SIZE;
    data.grid = [];
    data.fishSpots = [];
    data.animals = [];
    data.fog = new Uint8Array(N * N);

    // 1. Default everything to deep ocean ('water'), then carve main island & 4 remote islands
    for (let z = 0; z < N; z++) {
      const row = [];
      for (let x = 0; x < N; x++) {
        const main = isMainLandTile(x, z);
        const islIdx = main ? -1 : inRemoteIsland(x, z);
        const isLand = main || islIdx >= 0;
        row.push({
          gx: x,
          gz: z,
          terrain: isLand ? 'grass' : 'water',
          origTerrain: isLand ? 'grass' : 'water',
          elev: isLand ? rawHeight(x, z) : -0.36,
          occupiedBy: null,
          resourceAmount: 0,
          maxResource: 0,
          fish: false,
          island: islIdx
        });
      }
      data.grid.push(row);
    }

    // 2. Winding central river cutting North-South through the main continent
    for (let z = 10; z <= N - 11; z++) {
      const rx = riverCenterX(z);
      for (let dx = -1; dx <= 2; dx++) {
        const tx = rx + dx;
        if (tx >= 0 && tx < N) {
          data.grid[z][tx].terrain = 'water';
          data.grid[z][tx].origTerrain = 'water';
          data.grid[z][tx].elev = -0.36;
        }
      }
      // Smooth riverbanks
      [-2, -3, 3, 4].forEach(dx => {
        const tx = rx + dx;
        if (tx >= 0 && tx < N && data.grid[z][tx].terrain !== 'water') {
          const factor = (dx === -2 || dx === 3) ? 0.28 : 0.65;
          data.grid[z][tx].elev *= factor;
        }
      });
    }

    // 3. NO pre-built bridges! Instead create 3 Shallow Swamp crossings ('swamp')
    //    so troops can wade slowly across until a player builds a real 'jembatan'!
    [22, 35, 48].forEach(sz => {
      for (let dz = 0; dz <= 1; dz++) {
        const rz = sz + dz;
        const rx = riverCenterX(rz);
        for (let dx = -1; dx <= 2; dx++) {
          const tx = rx + dx;
          if (inBounds(tx, rz) && data.grid[rz][tx].terrain === 'water') {
            data.grid[rz][tx].terrain = 'swamp';
            data.grid[rz][tx].origTerrain = 'swamp';
            data.grid[rz][tx].elev = -0.09;
          }
        }
      }
    });

    // 4. Sandy beaches around ocean coastlines & remote islands
    for (let z = 1; z < N - 1; z++) {
      for (let x = 1; x < N - 1; x++) {
        const t = data.grid[z][x];
        if (t.terrain !== 'grass') continue;
        // Skip inner riverbanks from becoming beach; detect wide ocean adjacency
        const isRiverNear = Math.abs(x - riverCenterX(z)) <= 4 && z >= 12 && z <= N - 13;
        if (isRiverNear && t.island < 0) continue;
        let touchesOcean = false;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (let i = 0; i < 4; i++) {
          const nt = data.grid[z + dirs[i][1]][x + dirs[i][0]];
          if (nt && nt.terrain === 'water') { touchesOcean = true; break; }
        }
        if (touchesOcean) {
          t.terrain = 'beach';
          t.origTerrain = 'beach';
          t.elev = 0.14;
        }
      }
    }

    // 5. Flatten courtyards around all 4 kingdom corners
    C.KINGDOM_ORDER.forEach(kid => {
      const c = C.KINGDOMS[kid].corner;
      const baseElev = 0.28 + (kid === 'sriwijaya' ? 0.12 : kid === 'tarumanegara' ? 0.22 : kid === 'singhasari' ? 0.16 : 0.06);
      for (let z = c.gz - 7; z <= c.gz + 7; z++) {
        for (let x = c.gx - 7; x <= c.gx + 7; x++) {
          if (!inBounds(x, z)) continue;
          const t = data.grid[z][x];
          if (t.terrain === 'water' || t.terrain === 'swamp') continue;
          const d = Math.hypot(x - c.gx, z - c.gz);
          if (d <= 5.4) {
            t.elev = baseElev;
            if (d <= 4.3) { t.terrain = 'court'; t.origTerrain = 'court'; }
          } else if (d <= 7.5) {
            const blend = (d - 5.4) / 2.1;
            t.elev = baseElev * (1 - blend) + t.elev * blend;
          }
        }
      }
    });

    // 6. Central highland ridges for terrain beauty
    [
      { cx: 28, cz: 35, r: 4.2, h: 1.55 },
      { cx: 44, cz: 35, r: 4.5, h: 1.75 },
      { cx: 27, cz: 27, r: 3.2, h: 1.1 },
      { cx: 45, cz: 43, r: 3.5, h: 1.25 }
    ].forEach(m => {
      for (let z = Math.floor(m.cz - m.r); z <= Math.ceil(m.cz + m.r); z++) {
        for (let x = Math.floor(m.cx - m.r); x <= Math.ceil(m.cx + m.r); x++) {
          if (!inBounds(x, z)) continue;
          const t = data.grid[z][x];
          if (t.terrain === 'grass') {
            const d = Math.hypot(x - m.cx, z - m.cz);
            if (d < m.r) t.elev += (1 - d / m.r) * m.h;
          }
        }
      }
    });

    // 7. Rice paddies (depletable food!) near each kingdom + extra contested patches
    [
      { cx: 26, cz: 54, r: 2.2 }, { cx: 15, cz: 46, r: 2.1 },
      { cx: 45, cz: 17, r: 2.2 }, { cx: 56, cz: 25, r: 2.1 },
      { cx: 26, cz: 17, r: 2.1 }, { cx: 15, cz: 25, r: 2.0 },
      { cx: 45, cz: 54, r: 2.2 }, { cx: 56, cz: 46, r: 2.1 },
      { cx: 24, cz: 36, r: 2.0 }, { cx: 48, cz: 35, r: 2.0 }
    ].forEach(p => {
      for (let z = Math.floor(p.cz - p.r); z <= Math.ceil(p.cz + p.r); z++) {
        for (let x = Math.floor(p.cx - p.r); x <= Math.ceil(p.cx + p.r); x++) {
          if (inBounds(x, z) && Math.hypot(x - p.cx, z - p.cz) <= p.r) {
            const tile = data.grid[z][x];
            if (tile.terrain === 'grass') {
              tile.terrain = 'paddy';
              tile.elev = Math.min(tile.elev, 0.2);
              tile.resourceAmount = 320;
              tile.maxResource = 320;
            }
          }
        }
      }
    });

    // 8. Gold ore veins (depletable!) near kingdoms, contested center, AND rich veins on remote islands!
    [
      [25, 46], [26, 46], [25, 47],
      [46, 25], [47, 25], [46, 26],
      [25, 25], [26, 25], [25, 26],
      [46, 46], [47, 46], [46, 47],
      [30, 38], [31, 38], [41, 32], [42, 32],
      [29, 15], [30, 15], [42, 56], [43, 56],
      [14, 35], [15, 35], [56, 36], [57, 36]
    ].forEach(([x, z]) => {
      if (inBounds(x, z) && data.grid[z][x].terrain === 'grass') {
        data.grid[z][x].terrain = 'gold';
        data.grid[z][x].resourceAmount = 420;
        data.grid[z][x].maxResource = 420;
      }
    });

    // 9. Lush Tropical Forest clusters across main island
    [
      { cx: 15, cz: 55, r: 3.0 }, { cx: 28, cz: 57, r: 2.8 },
      { cx: 56, cz: 15, r: 3.0 }, { cx: 43, cz: 14, r: 2.6 },
      { cx: 15, cz: 15, r: 2.9 }, { cx: 28, cz: 14, r: 2.5 },
      { cx: 56, cz: 55, r: 3.0 }, { cx: 43, cz: 57, r: 2.6 },
      { cx: 21, cz: 35, r: 3.2 }, { cx: 50, cz: 36, r: 3.2 },
      { cx: 30, cz: 30, r: 2.3 }, { cx: 42, cz: 42, r: 2.4 },
      { cx: 16, cz: 39, r: 2.2 }, { cx: 55, cz: 31, r: 2.3 }
    ].forEach(f => {
      for (let z = Math.floor(f.cz - f.r); z <= Math.ceil(f.cz + f.r); z++) {
        for (let x = Math.floor(f.cx - f.r); x <= Math.ceil(f.cx + f.r); x++) {
          if (!inBounds(x, z)) continue;
          const tile = data.grid[z][x];
          if (tile.terrain === 'grass' && Math.hypot(x - f.cx, z - f.cz) <= f.r * (0.72 + rand() * 0.36)) {
            tile.terrain = 'forest';
            tile.resourceAmount = 260;
            tile.maxResource = 260;
          }
        }
      }
    });

    // Dense random trees & occasional gold outcrops across the main island
    for (let i = 0; i < 210; i++) {
      const tx = 11 + Math.floor(rand() * (N - 22));
      const tz = 11 + Math.floor(rand() * (N - 22));
      const tile = data.grid[tz][tx];
      if (tile.terrain !== 'grass') continue;
      const farFromCorners = C.KINGDOM_ORDER.every(kid => {
        const c = C.KINGDOMS[kid].corner;
        return Math.hypot(tx - c.gx, tz - c.gz) > 6.8;
      });
      if (!farFromCorners) continue;
      if (rand() < 0.08) {
        tile.terrain = 'gold';
        tile.resourceAmount = 320;
        tile.maxResource = 320;
      } else {
        tile.terrain = 'forest';
        tile.resourceAmount = 220;
        tile.maxResource = 220;
      }
    }

    // 10. Rich Remote Islands (pulau terpencil): tons of trees, rich gold mines, & wild animals!
    REMOTE_ISLANDS.forEach(isl => {
      const minX = Math.max(0, Math.floor(isl.cx - isl.rx - 1));
      const maxX = Math.min(N - 1, Math.ceil(isl.cx + isl.rx + 1));
      const minZ = Math.max(0, Math.floor(isl.gz - isl.rz - 1));
      const maxZ = Math.min(N - 1, Math.ceil(isl.gz + isl.rz + 1));
      let golds = 0;
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          const tile = data.grid[z][x];
          if (tile.terrain !== 'grass') continue;
          const d = Math.hypot((x - isl.cx) / isl.rx, (z - isl.gz) / isl.rz);
          if (d < 0.42 && golds < 4 && rand() < 0.55) {
            tile.terrain = 'gold';
            tile.resourceAmount = 680;
            tile.maxResource = 680;
            golds++;
          } else if (rand() < 0.62) {
            tile.terrain = 'forest';
            tile.resourceAmount = 360;
            tile.maxResource = 360;
          }
        }
      }
      // Guarantee at least 2 gold mines on every remote island
      if (golds < 2) {
        for (let dx = -1; dx <= 1; dx++) {
          const t = getTile(Math.round(isl.cx) + dx, Math.round(isl.gz));
          if (t && (t.terrain === 'grass' || t.terrain === 'forest')) {
            t.terrain = 'gold'; t.resourceAmount = 680; t.maxResource = 680;
          }
        }
      }
    });

    // 11. Fish spots along river AND ocean coasts!
    const fishCandidates = [
      [riverCenterX(15), 15], [riverCenterX(27) + 1, 27], [riverCenterX(31), 31],
      [riverCenterX(41) + 1, 41], [riverCenterX(54), 54],
      [11, 36], [9, 32], [11, 42], [60, 36], [62, 30], [60, 42],
      [36, 11], [31, 9], [41, 10], [36, 60], [31, 62], [41, 61]
    ];
    fishCandidates.forEach(([fx, fz]) => {
      if (inBounds(fx, fz) && data.grid[fz][fx].terrain === 'water') {
        data.grid[fz][fx].fish = true;
        data.grid[fz][fx].resourceAmount = 420;
        data.grid[fz][fx].maxResource = 420;
        data.fishSpots.push({ gx: fx, gz: fz });
      }
    });

    // 12. Spawn wild roaming animals (rusa & banteng) on main island AND remote islands
    let animalCount = 0;
    for (let tries = 0; tries < 240 && animalCount < 28; tries++) {
      const gx = 12 + Math.floor(rand() * (N - 24));
      const gz = 12 + Math.floor(rand() * (N - 24));
      const t = getTile(gx, gz);
      if (!t || (t.terrain !== 'grass' && t.terrain !== 'beach')) continue;
      const far = C.KINGDOM_ORDER.every(kid => Math.hypot(gx - C.KINGDOMS[kid].corner.gx, gz - C.KINGDOMS[kid].corner.gz) > 5.8);
      if (!far) continue;
      const wp = C.gridToWorld(gx, gz);
      spawnAnimal(rand() < 0.38 ? 'banteng' : 'rusa', wp.x, wp.z);
      animalCount++;
    }
    // Bonus herd on every remote island
    REMOTE_ISLANDS.forEach(isl => {
      for (let i = 0; i < 2; i++) {
        const ax = Math.round(isl.cx + (rand() - 0.5) * 3.0);
        const az = Math.round(isl.gz + (rand() - 0.5) * 3.0);
        const t = getTile(ax, az);
        if (t && t.terrain !== 'water') {
          const wp = C.gridToWorld(ax, az);
          spawnAnimal(i === 0 ? 'banteng' : 'rusa', wp.x, wp.z);
        }
      }
    });
  }

  function inBounds(gx, gz) {
    return gx >= 0 && gz >= 0 && gx < C.GRID_SIZE && gz < C.GRID_SIZE;
  }

  function getTile(gx, gz) {
    if (!inBounds(gx, gz)) return null;
    return data.grid[gz][gx];
  }

  function getHeightAt(wx, wz) {
    const g = C.worldToGrid(wx, wz);
    const t = getTile(g.gx, g.gz);
    if (!t) return -0.3;
    if (t.terrain === 'water') return 0.04;
    if (t.terrain === 'swamp') return 0.08;
    if (t.terrain === 'bridge') return 0.34;
    return Math.max(0.08, t.elev);
  }

  function isWaterNavigable(gx, gz) {
    const t = getTile(gx, gz);
    return !!(t && (t.terrain === 'water' || t.terrain === 'bridge' || t.terrain === 'swamp'));
  }

  function hasAdjacentWater(gx, gz) {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = 0; i < dirs.length; i++) {
      const t = getTile(gx + dirs[i][0], gz + dirs[i][1]);
      if (t && (t.terrain === 'water' || t.terrain === 'swamp')) return true;
    }
    return false;
  }

  function findAdjacentWaterTile(gx, gz) {
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0], [-1, 1], [-1, -1], [1, 1], [1, -1]];
    for (let i = 0; i < dirs.length; i++) {
      const nx = gx + dirs[i][0], nz = gz + dirs[i][1];
      const t = getTile(nx, nz);
      if (t && (t.terrain === 'water' || t.terrain === 'swamp')) return { gx: nx, gz: nz };
    }
    return { gx: riverCenterX(gz), gz };
  }

  function findNearestLandTile(wx, wz, maxR) {
    const g = C.worldToGrid(wx, wz);
    const rad = maxR || 5;
    let best = null, bestD = Infinity;
    for (let dz = -rad; dz <= rad; dz++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const nx = g.gx + dx, nz = g.gz + dz;
        const t = getTile(nx, nz);
        if (!t || t.terrain === 'water' || t.occupiedBy) continue;
        const d = Math.hypot(dx, dz);
        if (d < bestD) { bestD = d; best = { gx: nx, gz: nz }; }
      }
    }
    return best;
  }

  function depleteResourceTile(gx, gz) {
    const t = getTile(gx, gz);
    if (!t) return false;
    const prev = t.terrain;
    // Ocean & river fish are unlimited because the sea is vast!
    if (prev === 'water' && t.fish) return false;
    t.resourceAmount = 0;
    if (prev === 'forest' || prev === 'paddy' || prev === 'gold') {
      t.terrain = 'grass';
      t.origTerrain = 'grass';
      return true;
    }
    return false;
  }

  function isTileVisible(gx, gz) {
    if (data.cheats && data.cheats.revealAll) return inBounds(gx, gz);
    if (!data.fog || !inBounds(gx, gz)) return false;
    return data.fog[gz * C.GRID_SIZE + gx] === 2;
  }

  function isTileExplored(gx, gz) {
    if (data.cheats && data.cheats.revealAll) return inBounds(gx, gz);
    if (!data.fog || !inBounds(gx, gz)) return false;
    return data.fog[gz * C.GRID_SIZE + gx] >= 1;
  }

  function updateFogOfWar() {
    if (!data.fog) return;
    const N = C.GRID_SIZE;
    for (let i = 0; i < data.fog.length; i++) {
      if (data.fog[i] === 2) data.fog[i] = 1;
    }

    const revealCircle = (gx, gz, radius) => {
      const r2 = radius * radius;
      const minZ = Math.max(0, gz - radius);
      const maxZ = Math.min(N - 1, gz + radius);
      const minX = Math.max(0, gx - radius);
      const maxX = Math.min(N - 1, gx + radius);
      for (let z = minZ; z <= maxZ; z++) {
        const dz = z - gz;
        for (let x = minX; x <= maxX; x++) {
          const dx = x - gx;
          if (dx * dx + dz * dz <= r2) data.fog[z * N + x] = 2;
        }
      }
    };

    data.buildings.forEach(b => {
      if (b.hp > 0 && isAllied(b.owner, data.playerFactionId)) {
        revealCircle(b.gx, b.gz, C.BUILDINGS[b.type].vision || 6);
      }
    });
    data.units.forEach(u => {
      if (u.hp > 0 && !u.inTransport && !u.inHospital && isAllied(u.owner, data.playerFactionId)) {
        const g = C.worldToGrid(u.x, u.z);
        revealCircle(g.gx, g.gz, C.UNITS[u.type].vision || 6);
      }
    });
  }

  function hasUnlimitedRes() {
    return !!(data.cheats && (data.cheats.unlimitedPlayer || data.cheats.unlimitedAll));
  }

  function canAfford(cost) {
    if (!cost || hasUnlimitedRes()) return true;
    return (
      data.resources.wood >= (cost.wood || 0) &&
      data.resources.food >= (cost.food || 0) &&
      data.resources.gold >= (cost.gold || 0)
    );
  }

  function spend(cost) {
    if (!cost || hasUnlimitedRes()) return;
    data.resources.wood -= (cost.wood || 0);
    data.resources.food -= (cost.food || 0);
    data.resources.gold -= (cost.gold || 0);
  }

  function getBuildingQueueInfo(buildingId, unitType) {
    const b = data.buildings.find(x => x.id === buildingId && x.hp > 0);
    if (!b || !b.trainQueue || !b.trainQueue.length) return { count: 0, progress: 0, active: false, remaining: 0 };
    let count = 0;
    for (let i = 0; i < b.trainQueue.length; i++) {
      if (b.trainQueue[i].unitType === unitType) count++;
    }
    const head = b.trainQueue[0];
    const active = head.unitType === unitType;
    const progress = active ? Math.max(0, Math.min(1, head.elapsed / Math.max(0.1, head.duration))) : 0;
    const remaining = active ? Math.max(0, head.duration - head.elapsed) : 0;
    return { count, progress, active, remaining };
  }

  function getTotalUnitQueueInfo(owner, unitType) {
    const pid = owner || data.playerFactionId;
    let count = 0, progress = 0, active = false, remaining = 0;
    for (let i = 0; i < data.buildings.length; i++) {
      const b = data.buildings[i];
      if (b.owner !== pid || b.hp <= 0 || !b.trainQueue || !b.trainQueue.length) continue;
      for (let j = 0; j < b.trainQueue.length; j++) {
        if (b.trainQueue[j].unitType === unitType) count++;
      }
      const head = b.trainQueue[0];
      if (head.unitType === unitType) {
        const p = Math.max(0, Math.min(1, head.elapsed / Math.max(0.1, head.duration)));
        const rem = Math.max(0, head.duration - head.elapsed);
        if (!active || p > progress) { active = true; progress = p; remaining = rem; }
      }
    }
    return { count, progress, active, remaining };
  }

  function getTechQueueInfo(techId) {
    const tq = data.techQueues && data.techQueues[techId];
    if (!tq) return { active: false, progress: 0, remaining: 0, level: 0, label: '' };
    const progress = Math.max(0, Math.min(1, tq.elapsed / Math.max(0.1, tq.duration)));
    const remaining = Math.max(0, tq.duration - tq.elapsed);
    return { active: true, progress, remaining, level: tq.level, label: tq.label };
  }

  function hasActiveLoading() {
    if (data.techQueues && Object.keys(data.techQueues).length > 0) return true;
    for (let i = 0; i < data.buildings.length; i++) {
      const b = data.buildings[i];
      if (b.hp > 0 && b.owner === data.playerFactionId && b.trainQueue && b.trainQueue.length > 0) return true;
    }
    return false;
  }

  function getPopulation(owner) {
    const pid = owner || data.playerFactionId;
    let used = 0;
    for (let i = 0; i < data.units.length; i++) {
      if (data.units[i].owner === pid && data.units[i].hp > 0) used++;
    }
    let queued = 0;
    for (let i = 0; i < data.buildings.length; i++) {
      const b = data.buildings[i];
      if (b.owner === pid && b.hp > 0 && b.trainQueue) queued += b.trainQueue.length;
    }
    const ft = getFactionTech(pid);
    const istanaBonus = C.TECHS.istana.tiers[(ft.istana || 1) - 1].popBonus || 0;
    let cap = 8 + istanaBonus;
    for (let i = 0; i < data.buildings.length; i++) {
      const b = data.buildings[i];
      if (b.owner === pid && b.hp > 0 && !b.underConstruction) cap += C.BUILDINGS[b.type].popBonus || 0;
    }
    return { used, queued, cap };
  }

  function getFactionTech(owner) {
    const f = data.factions[owner || data.playerFactionId];
    return (f && f.tech) ? f.tech : data.factionTech;
  }

  function getFactionRes(owner) {
    const f = data.factions[owner || data.playerFactionId];
    return (f && f.resources) ? f.resources : data.resources;
  }

  function getProsperity(owner) {
    const r = getFactionRes(owner);
    const t = getFactionTech(owner);
    const bCount = data.buildings.filter(b => b.owner === owner && b.hp > 0).length;
    const uCount = data.units.filter(u => u.owner === owner && u.hp > 0).length;
    return Math.round((t.istana + t.senjata + t.tembok) * 180 + bCount * 65 + uCount * 28 + (r.wood + r.food + r.gold) * 0.25);
  }

  function getWeaponAtkMult(owner) {
    const lv = getFactionTech(owner).senjata;
    return C.TECHS.senjata.tiers[Math.min(6, Math.max(0, lv - 1))].atkMult;
  }
  function getUnitHpMult(owner) {
    const lv = getFactionTech(owner).senjata;
    return C.TECHS.senjata.tiers[Math.min(6, Math.max(0, lv - 1))].hpMult || 1.0;
  }
  function getPlayerArmor(owner) {
    const t = getFactionTech(owner);
    return Math.min(0.76, 0.24 + (t.istana - 1) * 0.08 + (t.senjata - 1) * 0.06);
  }
  function getWallHpMult(owner) {
    const lv = getFactionTech(owner).tembok;
    return C.TECHS.tembok.tiers[Math.min(6, Math.max(0, lv - 1))].hpMult;
  }
  function getIstanaHpMult(owner) {
    const lv = getFactionTech(owner).istana;
    return C.TECHS.istana.tiers[Math.min(6, Math.max(0, lv - 1))].hpMult;
  }

  function isUnitUnlocked(unitType) {
    const def = C.UNITS[unitType];
    if (!def) return { ok: false, reason: 'Tidak dikenal' };
    if (def.requiresTech) {
      if (def.requiresTech.istana && data.factionTech.istana < def.requiresTech.istana) {
        return { ok: false, reason: 'Butuh Istana Lv.' + def.requiresTech.istana };
      }
      if (def.requiresTech.senjata && data.factionTech.senjata < def.requiresTech.senjata) {
        return { ok: false, reason: 'Butuh Senjata Lv.' + def.requiresTech.senjata };
      }
    }
    return { ok: true, reason: '' };
  }

  function canPlaceBuilding(type, gx, gz) {
    const def = C.BUILDINGS[type];
    if (!def) return false;
    const fp = def.footprint || 1;
    for (let dz = 0; dz < fp; dz++) {
      for (let dx = 0; dx < fp; dx++) {
        const tile = getTile(gx + dx, gz + dz);
        if (!tile) return false;
        if (tile.occupiedBy) return false;
        if (def.requiresWaterOrSwamp) {
          if (tile.terrain !== 'water' && tile.terrain !== 'swamp') return false;
        } else {
          if (tile.terrain === 'water' || tile.terrain === 'swamp' || tile.terrain === 'bridge' ||
              tile.terrain === 'forest' || tile.terrain === 'paddy' || tile.terrain === 'gold') {
            return false;
          }
        }
      }
    }
    if (def.requiresWaterAdj && !hasAdjacentWater(gx, gz)) return false;
    return true;
  }

  function getBuildingTier(type, owner) {
    const ft = getFactionTech(owner);
    if (type === 'tembok' || type === 'gerbang' || type === 'menara' || type === 'jembatan') return ft.tembok;
    if (type === 'barak') return Math.max(ft.istana, ft.senjata);
    return ft.istana;
  }

  function addBuilding(type, gx, gz, owner, rot) {
    const def = C.BUILDINGS[type];
    const fp = def.footprint || 1;
    const baseCenter = C.gridToWorld(gx, gz);
    const wx = baseCenter.x + (fp - 1) * C.TILE_SIZE * 0.5;
    const wz = baseCenter.z + (fp - 1) * C.TILE_SIZE * 0.5;
    let hpMult = 1;
    if (type === 'tembok' || type === 'gerbang' || type === 'menara' || type === 'jembatan') hpMult = getWallHpMult(owner);
    else hpMult = getIstanaHpMult(owner);
    const maxHp = Math.round(def.hp * hpMult);
    const bLvl = getBuildingTier(type, owner);
    const b = {
      id: genId('b'),
      type,
      owner,
      gx,
      gz,
      rot: rot ? 1 : 0,
      footprint: fp,
      x: wx,
      z: wz,
      y: type === 'jembatan' ? 0.08 : getHeightAt(wx, wz),
      hp: maxHp,
      maxHp,
      level: bLvl,
      underConstruction: false,
      buildProgress: 1,
      buildTime: def.buildTime || 8,
      attackCd: 0,
      garrison: type === 'rumah_sakit' ? [] : undefined,
      trainQueue: [],
      foodAccum: 0,
      rallyX: null,
      rallyZ: null,
      rallyResource: null
    };
    data.buildings.push(b);
    for (let dz = 0; dz < fp; dz++) {
      for (let dx = 0; dx < fp; dx++) {
        const t = getTile(gx + dx, gz + dz);
        if (t) {
          t.occupiedBy = b.id;
          if (type === 'jembatan') {
            if (!t.origTerrain) t.origTerrain = t.terrain;
            t.terrain = 'bridge';
          }
        }
      }
    }
    return b;
  }

  function addUnit(type, x, z, owner) {
    const def = C.UNITS[type];
    const isPlayer = owner === data.playerFactionId;
    const ft = getFactionTech(owner);
    const atkMult = getWeaponAtkMult(owner);
    const hpMult = getUnitHpMult(owner);
    const diffCfg = (C.DIFFICULTIES && C.DIFFICULTIES[data.difficulty]) || { aiUnitHpMult: 1, aiUnitAtkMult: 1 };
    const baseHp = isPlayer ? def.hp : (def.enemyHp || def.hp) * diffCfg.aiUnitHpMult;
    const baseAtk = isPlayer ? def.attack : (def.enemyAttack || def.attack) * diffCfg.aiUnitAtkMult;
    const maxHp = Math.round(baseHp * hpMult);

    let effRange = def.range;
    let effSpeed = def.speed;
    if (type === 'tombak' && ft.senjata >= 4) effRange = ft.senjata >= 7 ? 9.4 : 7.8;
    else if (type === 'pemanah' && ft.senjata >= 4) effRange = ft.senjata >= 7 ? 13.0 : 11.4;
    else if (type === 'pelontar' && ft.senjata >= 4) effRange = ft.senjata >= 7 ? 18.2 : ft.senjata >= 5 ? 16.5 : 14.8;
    if (type === 'kavaleri' && ft.senjata >= 5) effSpeed = ft.senjata >= 7 ? 6.8 : 5.95;

    const u = {
      id: genId('u'),
      type,
      owner,
      x,
      z,
      y: def.isAir ? 6.2 : (def.isWater ? 0.04 : getHeightAt(x, z)),
      rotY: 0,
      hp: maxHp,
      maxHp,
      attack: Math.round(baseAtk * atkMult),
      range: effRange,
      speed: effSpeed,
      cooldown: def.cooldown,
      splashRadius: def.splashRadius || (type === 'pelontar' && ft.senjata >= 5 ? 3.5 : 0),
      isWater: !!def.isWater,
      isAir: !!def.isAir,
      isRocket: !!def.isRocket,
      isSiege: !!def.isSiege,
      isShipCombat: !!def.isShipCombat,
      isTransport: !!def.isTransport,
      isDoctor: !!def.isDoctor,
      healRate: def.healRate || 0,
      healRange: def.healRange || 0,
      holdFire: false,
      patrolA: null,
      patrolB: null,
      patrolLeg: 'B',
      capacity: def.capacity || 0,
      passengers: def.isTransport ? [] : undefined,
      inTransport: null,
      inHospital: null,
      hospitalTargetId: null,
      boardTargetId: null,
      buildTargetId: null,
      unloadTargetPos: null,
      huntAnimalId: null,
      tier: ft.senjata,
      gatherRate: def.gatherRate || 14,
      attackCd: 0,
      task: 'idle',
      targetPos: null,
      targetId: null,
      resourceTile: null,
      carryType: null,
      carryAmount: 0,
      gatherTimer: 0,
      path: [],
      pathTargetKey: '',
      stuckTimer: 0,
      lastPos: { x, z },
      animPhase: 'idle',
      animTimer: 0,
      walkPhase: rand() * Math.PI * 2
    };
    data.units.push(u);
    return u;
  }

  function removeDeadEntities() {
    for (let i = data.buildings.length - 1; i >= 0; i--) {
      const b = data.buildings[i];
      if (b.hp <= 0) {
        for (let dz = 0; dz < b.footprint; dz++) {
          for (let dx = 0; dx < b.footprint; dx++) {
            const t = getTile(b.gx + dx, b.gz + dz);
            if (t && t.occupiedBy === b.id) {
              t.occupiedBy = null;
              if (b.type === 'jembatan') {
                t.terrain = (t.origTerrain === 'swamp') ? 'swamp' : 'water';
              }
            }
          }
        }
        data.buildings.splice(i, 1);
      }
    }
    for (let i = data.units.length - 1; i >= 0; i--) {
      if (data.units[i].hp <= 0) data.units.splice(i, 1);
    }
  }

  function spawnKingdomBase(kid, isPlayer) {
    const c = C.KINGDOMS[kid].corner;
    const gx = c.gx;
    const gz = c.gz;

    addBuilding('pendopo', gx - 1, gz - 1, kid, 0);
    addBuilding('bale', gx - 3, gz - 1, kid, 0);
    addBuilding('barak', gx + 1, gz + 1, kid, 0);
    addBuilding('menara', gx + 3, gz - 2, kid, 0);

    if (isPlayer) {
      const wZ = gz < 36 ? gz + 3 : gz - 3;
      addBuilding('gerbang', gx, wZ, kid, 0);
      addBuilding('tembok', gx - 1, wZ, kid, 0);
      addBuilding('tembok', gx + 1, wZ, kid, 0);

      // Starter Dermaga along central river closest to player corner
      const riverX = riverCenterX(gz);
      const step = gx < riverX ? -1 : 1;
      let dock = null;
      for (let dist = 2; dist <= 6; dist++) {
        const tx = riverX + (step === -1 ? -dist : dist + 1);
        const t = getTile(tx, gz);
        if (t && t.terrain !== 'water' && t.terrain !== 'swamp' && !t.occupiedBy && hasAdjacentWater(tx, gz)) {
          dock = addBuilding('dermaga', tx, gz, kid, 0);
          break;
        }
      }
      if (!dock) {
        const dGx = step === -1 ? riverX - 2 : riverX + 3;
        const t = getTile(dGx, gz);
        if (t) { t.terrain = 'court'; t.origTerrain = 'court'; t.occupiedBy = null; t.elev = 0.16; }
        dock = addBuilding('dermaga', dGx, gz, kid, 0);
      }

      // Starter workers
      const p1 = C.gridToWorld(gx - 2, gz + 1);
      const p2 = C.gridToWorld(gx + 1, gz - 2);
      const p3 = C.gridToWorld(gx - 1, gz + 2);
      addUnit('pekerja', p1.x, p1.z, kid);
      addUnit('pekerja', p2.x, p2.z, kid);
      addUnit('pekerja', p3.x, p3.z, kid);

      // Royal starter army
      const g1 = C.gridToWorld(gx + 2, gz);
      const g2 = C.gridToWorld(gx + 3, gz + 1);
      const g3 = C.gridToWorld(gx, gz - 2);
      const g4 = C.gridToWorld(gx + 2, gz - 1);
      addUnit('tombak', g1.x, g1.z, kid);
      addUnit('tombak', g2.x, g2.z, kid);
      addUnit('pemanah', g3.x, g3.z, kid);
      addUnit('kavaleri', g4.x, g4.z, kid);

      // Starter fishing boat, warship & transport ship for exploring remote islands!
      const wt = findAdjacentWaterTile(dock.gx, dock.gz);
      const fwp = C.gridToWorld(wt.gx, wt.gz);
      addUnit('perahu_ikan', fwp.x, fwp.z, kid);
      const warZ = Math.max(14, Math.min(C.GRID_SIZE - 15, gz - 2));
      const wwp = C.gridToWorld(riverCenterX(warZ), warZ);
      addUnit('kapal_perang', wwp.x, wwp.z, kid);
      const trZ = Math.max(14, Math.min(C.GRID_SIZE - 15, gz + 2));
      const twp = C.gridToWorld(riverCenterX(trZ), trZ);
      addUnit('kapal_angkut', twp.x, twp.z, kid);
    } else {
      addBuilding('bale', gx + 3, gz + 1, kid, 0);
      const w1 = C.gridToWorld(gx - 2, gz + 1);
      const w2 = C.gridToWorld(gx + 1, gz - 2);
      const w3 = C.gridToWorld(gx - 1, gz + 2);
      addUnit('pekerja', w1.x, w1.z, kid);
      addUnit('pekerja', w2.x, w2.z, kid);
      addUnit('pekerja', w3.x, w3.z, kid);
      const e1 = C.gridToWorld(gx + 2, gz);
      const e2 = C.gridToWorld(gx - 2, gz + 1);
      const e3 = C.gridToWorld(gx, gz - 2);
      addUnit('tombak', e1.x, e1.z, kid);
      addUnit('tombak', e2.x, e2.z, kid);
      addUnit('pemanah', e3.x, e3.z, kid);
    }
  }

  function initMatch(opts) {
    const o = opts || {};
    const playerKid = o.playerFactionId && C.KINGDOMS[o.playerFactionId] ? o.playerFactionId : 'majapahit';
    const kCount = Math.max(2, Math.min(4, o.kingdomCount || 2));

    const others = C.KINGDOM_ORDER.filter(k => k !== playerKid);
    const activeIds = [playerKid].concat(others.slice(0, kCount - 1));

    data.playerFactionId = playerKid;
    C.PLAYER_ID = playerKid;
    data.kingdomCount = kCount;
    data.difficulty = (o.difficulty && C.DIFFICULTIES[o.difficulty]) ? o.difficulty : (data.difficulty || 'sedang');
    data.activeKingdomIds = activeIds;
    data.factions = {};
    data.alliances = {};
    data.buildings = [];
    data.units = [];
    data.animals = [];
    data.selection = null;
    data.selectedUnitIds = [];
    data.selectMode = false;
    data.buildMode = null;
    data.buildRot = 0;
    data.rallyMode = null;
    data.commandMode = null;
    data.techQueues = {};
    data.cheats = {
      instant: false,
      revealAll: false,
      unlimitedPlayer: false,
      unlimitedAll: false
    };
    data.waveCount = 0;
    data.waveTimer = 44;
    data.gameOver = false;
    data.victory = false;
    data.started = true;
    data.resources = { wood: 420, food: 340, gold: 300 };
    data.factionTech = { tembok: 1, senjata: 1, istana: 1 };
    nextId = 1;

    activeIds.forEach(kid => {
      const kDef = C.KINGDOMS[kid];
      const isP = kid === playerKid;
      data.factions[kid] = {
        id: kid,
        name: kDef.name,
        isPlayer: isP,
        defeated: false,
        resources: isP ? data.resources : { wood: 340, food: 290, gold: 250 },
        tech: isP ? data.factionTech : { tembok: 1, senjata: 1, istana: 1 },
        aiAttackTimer: 34 + Math.random() * 14,
        aiUpgradeTimer: 16 + Math.random() * 8
      };
    });

    if (o.alliances) {
      Object.keys(o.alliances).forEach(k => {
        if (o.alliances[k]) setAlliance(playerKid, k, true);
      });
    }

    initGrid();

    activeIds.forEach(kid => {
      spawnKingdomBase(kid, kid === playerKid);
    });

    const pc = C.KINGDOMS[playerKid].corner;
    data.ghostTile = { gx: pc.gx, gz: pc.gz + 4, valid: canPlaceBuilding('tembok', pc.gx, pc.gz + 4) };
    updateFogOfWar();
  }

  function serializeSnapshot() {
    return JSON.stringify({
      playerFactionId: data.playerFactionId,
      activeKingdomIds: data.activeKingdomIds,
      alliances: data.alliances,
      resources: data.resources,
      factionTech: data.factionTech,
      env: data.env,
      waveCount: data.waveCount,
      gameOver: data.gameOver,
      victory: data.victory,
      buildings: data.buildings.map(b => ({ id: b.id, type: b.type, owner: b.owner, gx: b.gx, gz: b.gz, rot: b.rot || 0, hp: b.hp })),
      units: data.units.map(u => ({ id: u.id, type: u.type, owner: u.owner, x: +u.x.toFixed(2), z: +u.z.toFixed(2), hp: u.hp }))
    });
  }

  return {
    data,
    riverCenterX,
    REMOTE_ISLANDS,
    initStarterKingdom: () => initMatch({ playerFactionId: data.playerFactionId, kingdomCount: data.kingdomCount }),
    initMatch,
    resetGame: (opts) => initMatch(opts || { playerFactionId: data.playerFactionId, kingdomCount: data.kingdomCount }),
    inBounds,
    getTile,
    getHeightAt,
    isWaterNavigable,
    hasAdjacentWater,
    findAdjacentWaterTile,
    findNearestLandTile,
    depleteResourceTile,
    isAllied,
    isHostile,
    setAlliance,
    updateFogOfWar,
    isTileVisible,
    isTileExplored,
    hasUnlimitedRes,
    canAfford,
    spend,
    getBuildingQueueInfo,
    getTotalUnitQueueInfo,
    getTechQueueInfo,
    hasActiveLoading,
    getPopulation,
    getFactionTech,
    getFactionRes,
    getProsperity,
    getWeaponAtkMult,
    getUnitHpMult,
    getPlayerArmor,
    getWallHpMult,
    getIstanaHpMult,
    getBuildingTier,
    isUnitUnlocked,
    canPlaceBuilding,
    addBuilding,
    addUnit,
    removeDeadEntities,
    serializeSnapshot
  };
})();
