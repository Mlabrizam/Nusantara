window.KON = window.KON || {};

/**
 * Pure serializable game state (tanpa referensi Three.js).
 * Memudahkan sinkronisasi JSON melalui LAN WebSocket.
 */
KON.State = (function () {
  const C = KON.CONFIG;
  let nextId = 1;

  const data = {
    grid: [], // 42x42: { terrain: 'grass'|'court'|'water'|'bridge'|'forest'|'paddy'|'gold', occupiedBy, resourceAmount, fish }
    resources: {
      wood: 340,
      food: 280,
      gold: 240
    },
    factionTech: {
      tembok: 1,  // 1: Kayu, 2: Bata Merah, 3: Andesit
      senjata: 1, // 1: Perunggu, 2: Besi, 3: Pamor
      istana: 1   // 1: Desa, 2: Kadipaten (membuka Tank Pelontar), 3: Keraton
    },
    env: {
      time: 'siang',   // 'siang' | 'malam'
      weather: 'terik' // 'terik' | 'hujan'
    },
    buildings: [],
    units: [],
    fishSpots: [], // [{ gx, gz }]
    selection: null,
    selectedUnitIds: [],
    selectMode: false,
    buildMode: null,
    buildRot: 0, // 0 = Timur-Barat (E-W), 1 = Utara-Selatan (N-S)
    ghostTile: { gx: 22, gz: 25, valid: true },
    waveCount: 0,
    waveTimer: 30,
    gameOver: false
  };

  function genId(prefix) {
    return prefix + '_' + (nextId++);
  }

  let seed = 13379;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  function riverCenterX(z) {
    return Math.round(14 + Math.sin(z * 0.16) * 2.1);
  }

  function initGrid() {
    seed = 13379;
    data.grid = [];
    data.fishSpots = [];
    for (let z = 0; z < C.GRID_SIZE; z++) {
      const row = [];
      for (let x = 0; x < C.GRID_SIZE; x++) {
        row.push({
          gx: x,
          gz: z,
          terrain: 'grass',
          occupiedBy: null,
          resourceAmount: 0,
          fish: false
        });
      }
      data.grid.push(row);
    }

    // Wide winding Nusantara river (4 tiles wide so warships & fishing boats sail smoothly)
    for (let z = 0; z < C.GRID_SIZE; z++) {
      const rx = riverCenterX(z);
      for (let dx = -1; dx <= 2; dx++) {
        const tx = rx + dx;
        if (tx >= 0 && tx < C.GRID_SIZE) {
          data.grid[z][tx].terrain = 'water';
        }
      }
    }

    // Two scenic wooden river bridges so armies can cross while boats sail underneath
    [19, 20, 30, 31].forEach(bz => {
      for (let x = 0; x < C.GRID_SIZE; x++) {
        if (data.grid[bz][x].terrain === 'water') {
          data.grid[bz][x].terrain = 'bridge';
        }
      }
    });

    // Rich fish spots along the river for Kapal Nelayan
    [6, 10, 14, 17, 23, 27, 34, 38].forEach((fz, i) => {
      const rx = riverCenterX(fz) + (i % 2 === 0 ? 0 : 1);
      if (inBounds(rx, fz) && data.grid[fz][rx].terrain === 'water') {
        data.grid[fz][rx].fish = true;
        data.fishSpots.push({ gx: rx, gz: fz });
      }
    });

    // Central Majapahit courtyard east of the river (20..28, 17..24)
    for (let z = 16; z <= 25; z++) {
      for (let x = 19; x <= 29; x++) {
        const dist = Math.hypot(x - 23.5, z - 20.5);
        if (dist < 5.0 && data.grid[z][x].terrain === 'grass') {
          data.grid[z][x].terrain = 'court';
        }
      }
    }

    // Connect courtyard road to the royal bridge at z=19..20
    for (let z = 19; z <= 20; z++) {
      for (let x = 15; x <= 22; x++) {
        if (data.grid[z][x].terrain === 'grass') data.grid[z][x].terrain = 'court';
      }
      for (let x = 8; x <= 13; x++) {
        if (data.grid[z][x].terrain === 'grass') data.grid[z][x].terrain = 'court';
      }
    }

    // Enemy ridge outpost in far northeast (32..38, 4..10)
    for (let z = 4; z <= 10; z++) {
      for (let x = 32; x <= 38; x++) {
        if (data.grid[z][x].terrain === 'grass') {
          data.grid[z][x].terrain = 'court';
        }
      }
    }

    // Rice paddy terraces (Pangan)
    const paddyZones = [
      { cx: 21, cz: 27, r: 2.3 },
      { cx: 27, cz: 27, r: 2.0 },
      { cx: 20, cz: 13, r: 2.0 },
      { cx: 7, cz: 19, r: 2.2 },
      { cx: 33, cz: 25, r: 2.1 }
    ];
    paddyZones.forEach(p => {
      for (let z = Math.floor(p.cz - p.r); z <= Math.ceil(p.cz + p.r); z++) {
        for (let x = Math.floor(p.cx - p.r); x <= Math.ceil(p.cx + p.r); x++) {
          if (inBounds(x, z) && Math.hypot(x - p.cx, z - p.cz) <= p.r) {
            const tile = data.grid[z][x];
            if (tile.terrain === 'grass') {
              tile.terrain = 'paddy';
              tile.resourceAmount = 520;
            }
          }
        }
      }
    });

    // Gold / Andesite ore veins (Emas)
    const goldSpots = [
      [29, 21], [30, 21], [29, 22],
      [27, 13], [28, 13],
      [24, 33], [25, 33],
      [35, 19], [36, 19], [35, 20],
      [6, 12], [7, 12], [6, 13],
      [5, 29], [6, 29]
    ];
    goldSpots.forEach(([x, z]) => {
      if (inBounds(x, z) && data.grid[z][x].terrain === 'grass') {
        data.grid[z][x].terrain = 'gold';
        data.grid[z][x].resourceAmount = 750;
      }
    });

    // Teak / Tropical Forest clusters (Kayu)
    const forestClusters = [
      { cx: 29, cz: 15, r: 2.3 },
      { cx: 24, cz: 6, r: 3.1 },
      { cx: 34, cz: 15, r: 2.6 },
      { cx: 35, cz: 33, r: 3.4 },
      { cx: 22, cz: 37, r: 3.0 },
      { cx: 5, cz: 6, r: 3.0 },
      { cx: 5, cz: 25, r: 2.6 },
      { cx: 6, cz: 36, r: 3.1 },
      { cx: 38, cz: 26, r: 2.4 }
    ];
    forestClusters.forEach(f => {
      for (let z = Math.floor(f.cz - f.r); z <= Math.ceil(f.cz + f.r); z++) {
        for (let x = Math.floor(f.cx - f.r); x <= Math.ceil(f.cx + f.r); x++) {
          if (inBounds(x, z)) {
            const tile = data.grid[z][x];
            if (tile.terrain === 'grass' && Math.hypot(x - f.cx, z - f.cz) <= f.r * (0.72 + rand() * 0.35)) {
              tile.terrain = 'forest';
              tile.resourceAmount = 380;
            }
          }
        }
      }
    });

    // Scattered perimeter trees for lush depth on the wider map
    for (let i = 0; i < 42; i++) {
      const tx = Math.floor(rand() * C.GRID_SIZE);
      const tz = Math.floor(rand() * C.GRID_SIZE);
      const tile = data.grid[tz][tx];
      if (tile.terrain === 'grass' && Math.hypot(tx - 23.5, tz - 20.5) > 8.5 && Math.hypot(tx - 35, tz - 7) > 5.0) {
        tile.terrain = 'forest';
        tile.resourceAmount = 300;
      }
    }
  }

  function inBounds(gx, gz) {
    return gx >= 0 && gz >= 0 && gx < C.GRID_SIZE && gz < C.GRID_SIZE;
  }

  function getTile(gx, gz) {
    if (!inBounds(gx, gz)) return null;
    return data.grid[gz][gx];
  }

  function isWaterNavigable(gx, gz) {
    const t = getTile(gx, gz);
    return !!(t && (t.terrain === 'water' || t.terrain === 'bridge'));
  }

  function hasAdjacentWater(gx, gz) {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = 0; i < dirs.length; i++) {
      const t = getTile(gx + dirs[i][0], gz + dirs[i][1]);
      if (t && t.terrain === 'water') return true;
    }
    return false;
  }

  function findAdjacentWaterTile(gx, gz) {
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0], [-1, 1], [-1, -1]];
    for (let i = 0; i < dirs.length; i++) {
      const nx = gx + dirs[i][0];
      const nz = gz + dirs[i][1];
      const t = getTile(nx, nz);
      if (t && t.terrain === 'water') return { gx: nx, gz: nz };
    }
    return { gx: riverCenterX(gz), gz };
  }

  function canAfford(cost) {
    if (!cost) return true;
    return (
      data.resources.wood >= (cost.wood || 0) &&
      data.resources.food >= (cost.food || 0) &&
      data.resources.gold >= (cost.gold || 0)
    );
  }

  function spend(cost) {
    if (!cost) return;
    data.resources.wood -= (cost.wood || 0);
    data.resources.food -= (cost.food || 0);
    data.resources.gold -= (cost.gold || 0);
  }

  function getPopulation() {
    let used = 0;
    for (let i = 0; i < data.units.length; i++) {
      if (data.units[i].owner === C.PLAYER_ID && data.units[i].hp > 0) used++;
    }
    const istanaBonus = C.TECHS.istana.tiers[data.factionTech.istana - 1].popBonus || 0;
    let cap = 8 + istanaBonus;
    for (let i = 0; i < data.buildings.length; i++) {
      const b = data.buildings[i];
      if (b.owner === C.PLAYER_ID && b.hp > 0) {
        cap += C.BUILDINGS[b.type].popBonus || 0;
      }
    }
    return { used, cap };
  }

  function getWeaponAtkMult() {
    return C.TECHS.senjata.tiers[data.factionTech.senjata - 1].atkMult;
  }

  function getUnitHpMult() {
    return C.TECHS.senjata.tiers[data.factionTech.senjata - 1].hpMult || 1.0;
  }

  function getPlayerArmor() {
    // Royal damage reduction so player soldiers are durable & don't die easily
    return Math.min(0.58, 0.28 + (data.factionTech.istana - 1) * 0.10 + (data.factionTech.senjata - 1) * 0.08);
  }

  function getWallHpMult() {
    return C.TECHS.tembok.tiers[data.factionTech.tembok - 1].hpMult;
  }

  function getIstanaHpMult() {
    return C.TECHS.istana.tiers[data.factionTech.istana - 1].hpMult;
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
        if (
          tile.terrain === 'water' ||
          tile.terrain === 'bridge' ||
          tile.terrain === 'forest' ||
          tile.terrain === 'paddy' ||
          tile.terrain === 'gold'
        ) {
          return false;
        }
      }
    }
    if (def.requiresWaterAdj && !hasAdjacentWater(gx, gz)) {
      return false;
    }
    return true;
  }

  function addBuilding(type, gx, gz, owner, rot) {
    const def = C.BUILDINGS[type];
    const fp = def.footprint || 1;
    const worldCenter = {
      x: C.gridToWorld(gx, gz).x + (fp - 1) * C.TILE_SIZE * 0.5,
      z: C.gridToWorld(gx, gz).z + (fp - 1) * C.TILE_SIZE * 0.5
    };
    let hpMult = 1;
    if (owner === C.PLAYER_ID) {
      if (type === 'tembok' || type === 'gerbang' || type === 'menara') hpMult = getWallHpMult();
      if (type === 'pendopo' || type === 'bale') hpMult = getIstanaHpMult();
    }
    const maxHp = Math.round(def.hp * hpMult);
    const b = {
      id: genId('b'),
      type,
      owner,
      gx,
      gz,
      rot: rot ? 1 : 0,
      footprint: fp,
      x: worldCenter.x,
      z: worldCenter.z,
      hp: maxHp,
      maxHp,
      level: owner === C.PLAYER_ID ? getBuildingTier(type) : 1,
      attackCd: 0
    };
    data.buildings.push(b);
    for (let dz = 0; dz < fp; dz++) {
      for (let dx = 0; dx < fp; dx++) {
        const t = getTile(gx + dx, gz + dz);
        if (t) t.occupiedBy = b.id;
      }
    }
    return b;
  }

  function getBuildingTier(type) {
    if (type === 'tembok' || type === 'gerbang' || type === 'menara') return data.factionTech.tembok;
    if (type === 'pendopo' || type === 'bale' || type === 'dermaga') return data.factionTech.istana;
    return data.factionTech.senjata;
  }

  function addUnit(type, x, z, owner) {
    const def = C.UNITS[type];
    const isPlayer = owner === C.PLAYER_ID;
    const atkMult = isPlayer ? getWeaponAtkMult() : 1.0;
    const hpMult = isPlayer ? getUnitHpMult() : 1.0;
    const baseHp = isPlayer ? def.hp : (def.enemyHp || def.hp);
    const baseAtk = isPlayer ? def.attack : (def.enemyAttack || def.attack);
    const maxHp = Math.round(baseHp * hpMult);

    const u = {
      id: genId('u'),
      type,
      owner,
      x,
      z,
      rotY: 0,
      hp: maxHp,
      maxHp,
      attack: Math.round(baseAtk * atkMult),
      range: def.range,
      speed: def.speed,
      cooldown: def.cooldown,
      splashRadius: def.splashRadius || 0,
      isWater: !!def.isWater,
      isSiege: !!def.isSiege,
      isShipCombat: !!def.isShipCombat,
      gatherRate: def.gatherRate || 14,
      attackCd: 0,
      task: 'idle', // 'idle'|'move'|'gather'|'return'|'attack'
      targetPos: null,
      targetId: null,
      resourceTile: null,
      carryType: null,
      carryAmount: 0,
      gatherTimer: 0,
      animPhase: 'idle',
      animTimer: 0,
      walkPhase: Math.random() * Math.PI * 2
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
            if (t && t.occupiedBy === b.id) t.occupiedBy = null;
          }
        }
        data.buildings.splice(i, 1);
      }
    }
    for (let i = data.units.length - 1; i >= 0; i--) {
      if (data.units[i].hp <= 0) {
        data.units.splice(i, 1);
      }
    }
  }

  function serializeSnapshot() {
    return JSON.stringify({
      resources: data.resources,
      factionTech: data.factionTech,
      env: data.env,
      waveCount: data.waveCount,
      gameOver: data.gameOver,
      buildings: data.buildings.map(b => ({ id: b.id, type: b.type, owner: b.owner, gx: b.gx, gz: b.gz, rot: b.rot || 0, hp: b.hp })),
      units: data.units.map(u => ({ id: u.id, type: u.type, owner: u.owner, x: +u.x.toFixed(2), z: +u.z.toFixed(2), hp: u.hp }))
    });
  }

  function initStarterKingdom() {
    data.buildings = [];
    data.units = [];
    data.selection = null;
    data.selectedUnitIds = [];
    data.selectMode = false;
    data.buildMode = null;
    data.buildRot = 0;
    data.ghostTile = { gx: 22, gz: 25, valid: true };
    data.waveCount = 0;
    data.waveTimer = 32;
    data.gameOver = false;
    data.resources = { wood: 340, food: 280, gold: 240 };
    data.factionTech = { tembok: 1, senjata: 1, istana: 1 };
    nextId = 1;

    initGrid();

    // Starter Player Base (Majapahit courtyard east of the winding river)
    addBuilding('pendopo', 22, 19, C.PLAYER_ID);
    addBuilding('bale', 20, 19, C.PLAYER_ID);
    addBuilding('barak', 24, 22, C.PLAYER_ID);
    addBuilding('menara', 27, 18, C.PLAYER_ID);
    addBuilding('gerbang', 23, 24, C.PLAYER_ID, 0);
    addBuilding('tembok', 22, 24, C.PLAYER_ID, 0);
    addBuilding('tembok', 21, 24, C.PLAYER_ID, 0);
    addBuilding('tembok', 24, 24, C.PLAYER_ID, 0);

    // Starter Dermaga (Wooden Dock) right on the east bank of the river!
    let dockGx = null;
    const dockGz = 22;
    for (let x = riverCenterX(dockGz) + 2; x <= riverCenterX(dockGz) + 5; x++) {
      const t = getTile(x, dockGz);
      if (t && t.terrain !== 'water' && t.terrain !== 'bridge' && !t.occupiedBy && hasAdjacentWater(x, dockGz)) {
        t.terrain = 'court';
        dockGx = x;
        break;
      }
    }
    let starterDock = null;
    if (dockGx !== null) {
      starterDock = addBuilding('dermaga', dockGx, dockGz, C.PLAYER_ID, 0);
    }

    // Starter Player Land Workers
    const p1 = C.gridToWorld(21, 22);
    const p2 = C.gridToWorld(25, 19);
    const p3 = C.gridToWorld(26, 21);
    const w1 = addUnit('pekerja', p1.x, p1.z, C.PLAYER_ID);
    const w2 = addUnit('pekerja', p2.x, p2.z, C.PLAYER_ID);
    const w3 = addUnit('pekerja', p3.x, p3.z, C.PLAYER_ID);

    w1.task = 'gather';
    w1.resourceTile = { gx: 21, gz: 27, kind: 'food' };
    w2.task = 'gather';
    w2.resourceTile = { gx: 29, gz: 15, kind: 'wood' };
    w3.task = 'gather';
    w3.resourceTile = { gx: 29, gz: 21, kind: 'gold' };

    // Starter Royal Armored Army
    const g1 = C.gridToWorld(25, 20);
    const g2 = C.gridToWorld(26, 22);
    const g3 = C.gridToWorld(24, 18);
    const g4 = C.gridToWorld(26, 19);
    addUnit('tombak', g1.x, g1.z, C.PLAYER_ID);
    addUnit('tombak', g2.x, g2.z, C.PLAYER_ID);
    addUnit('pemanah', g3.x, g3.z, C.PLAYER_ID);
    addUnit('kavaleri', g4.x, g4.z, C.PLAYER_ID);

    // Starter Fleet: Kapal Nelayan (auto-fishing!) & Kapal Perang (guarding river)
    const fishTile = findAdjacentWaterTile(dockGx !== null ? dockGx : 18, 22);
    const fishPos = C.gridToWorld(fishTile.gx, fishTile.gz);
    const fBoat = addUnit('perahu_ikan', fishPos.x, fishPos.z, C.PLAYER_ID);
    fBoat.task = 'gather';
    fBoat.resourceTile = { gx: data.fishSpots[4] ? data.fishSpots[4].gx : fishTile.gx, gz: data.fishSpots[4] ? data.fishSpots[4].gz : 23, kind: 'food' };

    const warGz = 18;
    const warPos = C.gridToWorld(riverCenterX(warGz), warGz);
    addUnit('kapal_perang', warPos.x, warPos.z, C.PLAYER_ID);

    // Enemy Outpost (Raider camp in Far Northeast)
    addBuilding('menara', 35, 6, C.ENEMY_ID);
    addBuilding('bale', 36, 8, C.ENEMY_ID);
    const e1 = C.gridToWorld(34, 7);
    const e2 = C.gridToWorld(35, 8);
    const e3 = C.gridToWorld(33, 6);
    addUnit('tombak', e1.x, e1.z, C.ENEMY_ID);
    addUnit('tombak', e2.x, e2.z, C.ENEMY_ID);
    addUnit('pemanah', e3.x, e3.z, C.ENEMY_ID);

    // Keep starter dock reference consistent
    if (starterDock) {
      data.ghostTile = { gx: 22, gz: 25, valid: canPlaceBuilding('tembok', 22, 25) };
    }
  }

  return {
    data,
    riverCenterX,
    initStarterKingdom,
    resetGame: initStarterKingdom,
    inBounds,
    getTile,
    isWaterNavigable,
    hasAdjacentWater,
    findAdjacentWaterTile,
    canAfford,
    spend,
    getPopulation,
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
