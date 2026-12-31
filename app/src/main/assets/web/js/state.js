window.KON = window.KON || {};

/**
 * Pure serializable game state (tanpa referensi Three.js).
 * Memudahkan sinkronisasi JSON melalui LAN WebSocket.
 */
KON.State = (function () {
  const C = KON.CONFIG;
  let nextId = 1;

  const data = {
    grid: [], // 30x30: { type: 'grass'|'court'|'water'|'forest'|'paddy'|'gold', occupiedBy: null, resAmount: 0 }
    resources: {
      wood: 280,
      food: 240,
      gold: 200
    },
    factionTech: {
      tembok: 1,  // 1: Kayu, 2: Bata Merah, 3: Andesit
      senjata: 1, // 1: Perunggu, 2: Besi, 3: Pamor
      istana: 1   // 1: Desa, 2: Kadipaten, 3: Keraton
    },
    env: {
      time: 'siang',   // 'siang' | 'malam'
      weather: 'terik' // 'terik' | 'hujan'
    },
    buildings: [],
    units: [],
    selection: null, // { kind: 'unit'|'building', id } for single inspection
    selectedUnitIds: [], // multi-unit selection IDs (player units)
    selectMode: false, // toggle marquee drag-box selection mode on mobile
    buildMode: null, // buildingType string | null
    buildRot: 0, // 0 = Timur-Barat (E-W), 1 = Utara-Selatan (N-S)
    ghostTile: { gx: 14, gz: 18, valid: true },
    waveCount: 0,
    waveTimer: 26
  };

  function genId(prefix) {
    return prefix + '_' + (nextId++);
  }

  // Deterministic pseudo-random so LAN clients can match terrain from seed
  let seed = 13379;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  function initGrid() {
    data.grid = [];
    for (let z = 0; z < C.GRID_SIZE; z++) {
      const row = [];
      for (let x = 0; x < C.GRID_SIZE; x++) {
        row.push({
          gx: x,
          gz: z,
          terrain: 'grass',
          occupiedBy: null,
          resourceAmount: 0
        });
      }
      data.grid.push(row);
    }

    // Winding river/kanal Tarumanegara in northwest-west edge
    for (let z = 0; z < C.GRID_SIZE; z++) {
      const rx = Math.round(4 + Math.sin(z * 0.24) * 1.6);
      for (let dx = 0; dx <= 1; dx++) {
        const tx = rx + dx;
        if (tx >= 0 && tx < C.GRID_SIZE) {
          data.grid[z][tx].terrain = 'water';
        }
      }
    }

    // Shallow crossing ford near player base
    for (let x = 3; x <= 6; x++) {
      data.grid[15][x].terrain = 'court';
    }

    // Central Majapahit courtyard around (13..16, 13..16)
    for (let z = 11; z <= 18; z++) {
      for (let x = 10; x <= 18; x++) {
        const dist = Math.hypot(x - 14, z - 14.5);
        if (dist < 4.5 && data.grid[z][x].terrain !== 'water') {
          data.grid[z][x].terrain = 'court';
        }
      }
    }

    // Enemy ridge ground in northeast corner
    for (let z = 3; z <= 8; z++) {
      for (let x = 22; x <= 27; x++) {
        if (data.grid[z][x].terrain !== 'water') {
          data.grid[z][x].terrain = 'court';
        }
      }
    }

    // Rice paddy terraces (Pangan) near player village
    const paddyZones = [
      { cx: 10, cz: 19, r: 2.3 },
      { cx: 17, cz: 19, r: 1.9 },
      { cx: 11, cz: 8, r: 2.0 }
    ];
    paddyZones.forEach(p => {
      for (let z = Math.floor(p.cz - p.r); z <= Math.ceil(p.cz + p.r); z++) {
        for (let x = Math.floor(p.cx - p.r); x <= Math.ceil(p.cx + p.r); x++) {
          if (inBounds(x, z) && Math.hypot(x - p.cx, z - p.cz) <= p.r) {
            const tile = data.grid[z][x];
            if (tile.terrain === 'grass') {
              tile.terrain = 'paddy';
              tile.resourceAmount = 420;
            }
          }
        }
      }
    });

    // Gold / Andesite ore veins (Emas)
    const goldSpots = [
      [19, 13], [20, 13], [19, 14],
      [9, 12], [8, 12],
      [15, 22], [16, 22],
      [25, 19], [26, 19], [25, 20]
    ];
    goldSpots.forEach(([x, z]) => {
      if (inBounds(x, z) && data.grid[z][x].terrain === 'grass') {
        data.grid[z][x].terrain = 'gold';
        data.grid[z][x].resourceAmount = 650;
      }
    });

    // Teak / Tropical Forest clusters (Kayu)
    const forestClusters = [
      { cx: 8, cz: 5, r: 3.1 },
      { cx: 15, cz: 4, r: 2.8 },
      { cx: 23, cz: 14, r: 2.7 },
      { cx: 7, cz: 25, r: 3.2 },
      { cx: 22, cz: 25, r: 3.0 },
      { cx: 18, cz: 9, r: 1.8 },
      { cx: 2, cz: 8, r: 2.2 },
      { cx: 2, cz: 22, r: 2.1 }
    ];
    forestClusters.forEach(f => {
      for (let z = Math.floor(f.cz - f.r); z <= Math.ceil(f.cz + f.r); z++) {
        for (let x = Math.floor(f.cx - f.r); x <= Math.ceil(f.cx + f.r); x++) {
          if (inBounds(x, z)) {
            const tile = data.grid[z][x];
            if (tile.terrain === 'grass' && Math.hypot(x - f.cx, z - f.cz) <= f.r * (0.72 + rand() * 0.35)) {
              tile.terrain = 'forest';
              tile.resourceAmount = 320;
            }
          }
        }
      }
    });

    // Scatter a few single perimeter trees for lush depth
    for (let i = 0; i < 24; i++) {
      const tx = Math.floor(rand() * C.GRID_SIZE);
      const tz = Math.floor(rand() * C.GRID_SIZE);
      const tile = data.grid[tz][tx];
      if (tile.terrain === 'grass' && Math.hypot(tx - 14, tz - 14.5) > 7.5 && Math.hypot(tx - 24, tz - 6) > 4.5) {
        tile.terrain = 'forest';
        tile.resourceAmount = 260;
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
    let cap = 5 + istanaBonus;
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

  function getWallHpMult() {
    return C.TECHS.tembok.tiers[data.factionTech.tembok - 1].hpMult;
  }

  function getIstanaHpMult() {
    return C.TECHS.istana.tiers[data.factionTech.istana - 1].hpMult;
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
        if (tile.terrain === 'water' || tile.terrain === 'forest' || tile.terrain === 'paddy' || tile.terrain === 'gold') {
          return false;
        }
      }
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
    if (type === 'pendopo' || type === 'bale') return data.factionTech.istana;
    return data.factionTech.senjata;
  }

  function addUnit(type, x, z, owner) {
    const def = C.UNITS[type];
    const atkMult = owner === C.PLAYER_ID ? getWeaponAtkMult() : 1.0;
    const u = {
      id: genId('u'),
      type,
      owner,
      x,
      z,
      rotY: 0,
      hp: def.hp,
      maxHp: def.hp,
      attack: Math.round(def.attack * atkMult),
      range: def.range,
      speed: def.speed,
      cooldown: def.cooldown,
      attackCd: 0,
      task: 'idle', // 'idle'|'move'|'gather'|'return'|'attack'
      targetPos: null,
      targetId: null,
      resourceTile: null,
      carryType: null,
      carryAmount: 0,
      gatherTimer: 0,
      // 3-phase melee animation state
      animPhase: 'idle', // 'idle'|'raise'|'strike'|'recover'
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
      buildings: data.buildings.map(b => ({ id: b.id, type: b.type, owner: b.owner, gx: b.gx, gz: b.gz, rot: b.rot || 0, hp: b.hp })),
      units: data.units.map(u => ({ id: u.id, type: u.type, owner: u.owner, x: +u.x.toFixed(2), z: +u.z.toFixed(2), hp: u.hp }))
    });
  }

  function initStarterKingdom() {
    initGrid();
    // Starter Player Base (Majapahit / Tarumanegara courtyard)
    addBuilding('pendopo', 13, 13, C.PLAYER_ID);
    addBuilding('bale', 11, 13, C.PLAYER_ID);
    addBuilding('barak', 15, 16, C.PLAYER_ID);
    addBuilding('menara', 17, 12, C.PLAYER_ID);
    addBuilding('gerbang', 14, 17, C.PLAYER_ID);
    addBuilding('tembok', 13, 17, C.PLAYER_ID);
    addBuilding('tembok', 12, 17, C.PLAYER_ID);

    // Starter Player Units
    const p1 = C.gridToWorld(12, 15);
    const p2 = C.gridToWorld(11, 16);
    const p3 = C.gridToWorld(15, 12);
    const w1 = addUnit('pekerja', p1.x, p1.z, C.PLAYER_ID);
    const w2 = addUnit('pekerja', p2.x, p2.z, C.PLAYER_ID);
    const w3 = addUnit('pekerja', p3.x, p3.z, C.PLAYER_ID);

    // Auto-assign starter workers to gather nearby paddy, forest, and gold for a lively world!
    w1.task = 'gather';
    w1.resourceTile = { gx: 10, gz: 19, kind: 'food' };
    w2.task = 'gather';
    w2.resourceTile = { gx: 18, gz: 9, kind: 'wood' };
    w3.task = 'gather';
    w3.resourceTile = { gx: 19, gz: 13, kind: 'gold' };

    const g1 = C.gridToWorld(16, 14);
    const g2 = C.gridToWorld(17, 15);
    const g3 = C.gridToWorld(15, 11);
    const g4 = C.gridToWorld(16, 12);
    addUnit('tombak', g1.x, g1.z, C.PLAYER_ID);
    addUnit('tombak', g2.x, g2.z, C.PLAYER_ID);
    addUnit('pemanah', g3.x, g3.z, C.PLAYER_ID);
    addUnit('kavaleri', g4.x, g4.z, C.PLAYER_ID);

    // Enemy Outpost (Raider camp in Northeast)
    addBuilding('menara', 24, 5, C.ENEMY_ID);
    addBuilding('bale', 25, 7, C.ENEMY_ID);
    const e1 = C.gridToWorld(23, 6);
    const e2 = C.gridToWorld(24, 7);
    const e3 = C.gridToWorld(22, 5);
    addUnit('tombak', e1.x, e1.z, C.ENEMY_ID);
    addUnit('tombak', e2.x, e2.z, C.ENEMY_ID);
    addUnit('pemanah', e3.x, e3.z, C.ENEMY_ID);
  }

  return {
    data,
    initStarterKingdom,
    inBounds,
    getTile,
    canAfford,
    spend,
    getPopulation,
    getWeaponAtkMult,
    getWallHpMult,
    getIstanaHpMult,
    getBuildingTier,
    canPlaceBuilding,
    addBuilding,
    addUnit,
    removeDeadEntities,
    serializeSnapshot
  };
})();
