window.KON = window.KON || {};

/**
 * Pure serializable game state (tanpa referensi Three.js).
 * Mendukung 2, 3, atau 4 kerajaan Nusantara, aliansi dinamis,
 * peta 54x54 berkontur tidak rata, dan kabut perang (Fog of War).
 */
KON.State = (function () {
  const C = KON.CONFIG;
  let nextId = 1;

  const data = {
    grid: [], // 54x54: { terrain, elev, occupiedBy, resourceAmount, fish }
    fog: null, // Uint8Array(54*54): 0=unexplored, 1=explored, 2=visible
    resources: { wood: 360, food: 300, gold: 260 },
    factionTech: { tembok: 1, senjata: 1, istana: 1 },
    env: { time: 'siang', weather: 'terik' },
    factions: {}, // kingdomId -> { id, name, isPlayer, defeated, aiTimer, aiAttackTimer }
    activeKingdomIds: ['majapahit', 'sriwijaya'],
    playerFactionId: 'majapahit',
    kingdomCount: 2,
    alliances: {}, // "idA|idB" -> boolean (true = allied)
    buildings: [],
    units: [],
    fishSpots: [],
    selection: null,
    selectedUnitIds: [],
    selectMode: false,
    buildMode: null,
    buildRot: 0,
    rallyMode: null,
    ghostTile: { gx: 10, gz: 44, valid: true },
    waveCount: 0,
    waveTimer: 36,
    started: false,
    gameOver: false,
    victory: false
  };

  function genId(prefix) {
    return prefix + '_' + (nextId++);
  }

  let seed = 13379;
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
    return Math.round(26 + Math.sin(z * 0.14) * 3.2);
  }

  function rawHeight(gx, gz) {
    // Undulating rolling Nusantara hills & valleys (deterministic)
    const h =
      Math.sin(gx * 0.19) * Math.cos(gz * 0.17) * 0.95 +
      Math.sin((gx + gz) * 0.11) * 0.55 +
      Math.cos((gx - gz) * 0.23) * 0.35;
    return Math.max(0.0, h * 0.8 + 0.38);
  }

  function initGrid() {
    seed = 13379;
    const N = C.GRID_SIZE;
    data.grid = [];
    data.fishSpots = [];
    data.fog = new Uint8Array(N * N);

    // 1. Base terrain + undulating elevation
    for (let z = 0; z < N; z++) {
      const row = [];
      for (let x = 0; x < N; x++) {
        row.push({
          gx: x,
          gz: z,
          terrain: 'grass',
          elev: rawHeight(x, z),
          occupiedBy: null,
          resourceAmount: 0,
          fish: false
        });
      }
      data.grid.push(row);
    }

    // 2. Wide winding main Nusantara river dividing West & East (4 tiles wide!)
    for (let z = 0; z < N; z++) {
      const rx = riverCenterX(z);
      for (let dx = -1; dx <= 2; dx++) {
        const tx = rx + dx;
        if (tx >= 0 && tx < N) {
          data.grid[z][tx].terrain = 'water';
          data.grid[z][tx].elev = -0.35;
        }
      }
      // Smoothly bank river edges down to water level
      [-2, -3, 3, 4].forEach(dx => {
        const tx = rx + dx;
        if (tx >= 0 && tx < N && data.grid[z][tx].terrain !== 'water') {
          const factor = Math.abs(dx) === 2 || dx === 3 ? 0.22 : 0.62;
          data.grid[z][tx].elev *= factor;
        }
      });
    }

    // 3. Three scenic wooden river bridges so all 4 kingdoms can march across!
    [11, 26, 40].forEach(bz => {
      for (let dz = 0; dz <= 1; dz++) {
        const rz = bz + dz;
        for (let x = 0; x < N; x++) {
          if (data.grid[rz][x].terrain === 'water') {
            data.grid[rz][x].terrain = 'bridge';
            data.grid[rz][x].elev = -0.35;
          }
        }
      }
    });

    // 4. Rich fish spots along the river
    [5, 8, 16, 21, 31, 35, 45, 49].forEach((fz, i) => {
      const rx = riverCenterX(fz) + (i % 2 === 0 ? 0 : 1);
      if (inBounds(rx, fz) && data.grid[fz][rx].terrain === 'water') {
        data.grid[fz][rx].fish = true;
        data.fishSpots.push({ gx: rx, gz: fz });
      }
    });

    // 5. Gently flatten courtyards around all 4 kingdom corners so buildings sit cleanly
    C.KINGDOM_ORDER.forEach(kid => {
      const c = C.KINGDOMS[kid].corner;
      const baseElev = 0.25 + (kid === 'sriwijaya' ? 0.15 : kid === 'tarumanegara' ? 0.35 : kid === 'singhasari' ? 0.2 : 0.05);
      for (let z = c.gz - 7; z <= c.gz + 7; z++) {
        for (let x = c.gx - 7; x <= c.gx + 7; x++) {
          if (!inBounds(x, z)) continue;
          const t = data.grid[z][x];
          if (t.terrain === 'water' || t.terrain === 'bridge') continue;
          const d = Math.hypot(x - c.gx, z - c.gz);
          if (d <= 5.2) {
            t.elev = baseElev;
            if (d <= 4.3) t.terrain = 'court';
          } else if (d <= 7.5) {
            const blend = (d - 5.2) / 2.3;
            t.elev = baseElev * (1 - blend) + t.elev * blend;
          }
        }
      }
    });

    // 6. Central highland valley ridge between bridges (visual uneven terrain landmark!)
    [
      { cx: 18, cz: 26, r: 4.0, h: 1.65 },
      { cx: 36, cz: 26, r: 4.2, h: 1.85 },
      { cx: 16, cz: 19, r: 3.0, h: 1.15 },
      { cx: 39, cz: 19, r: 3.2, h: 1.25 }
    ].forEach(m => {
      for (let z = Math.floor(m.cz - m.r); z <= Math.ceil(m.cz + m.r); z++) {
        for (let x = Math.floor(m.cx - m.r); x <= Math.ceil(m.cx + m.r); x++) {
          if (!inBounds(x, z)) continue;
          const t = data.grid[z][x];
          if (t.terrain === 'grass') {
            const d = Math.hypot(x - m.cx, z - m.cz);
            if (d < m.r) {
              t.elev += (1 - d / m.r) * m.h;
            }
          }
        }
      }
    });

    // 7. Rice paddy terraces (near each kingdom & central plain)
    [
      { cx: 17, cz: 43, r: 2.3 }, { cx: 6, cz: 34, r: 2.1 },
      { cx: 36, cz: 8, r: 2.2 },  { cx: 47, cz: 17, r: 2.1 },
      { cx: 17, cz: 12, r: 2.1 }, { cx: 6, cz: 18, r: 2.0 },
      { cx: 35, cz: 43, r: 2.2 }, { cx: 47, cz: 34, r: 2.1 }
    ].forEach(p => {
      for (let z = Math.floor(p.cz - p.r); z <= Math.ceil(p.cz + p.r); z++) {
        for (let x = Math.floor(p.cx - p.r); x <= Math.ceil(p.cx + p.r); x++) {
          if (inBounds(x, z) && Math.hypot(x - p.cx, z - p.cz) <= p.r) {
            const tile = data.grid[z][x];
            if (tile.terrain === 'grass') {
              tile.terrain = 'paddy';
              tile.elev = Math.min(tile.elev, 0.16);
              tile.resourceAmount = 580;
            }
          }
        }
      }
    });

    // 8. Gold ore veins near all 4 corners and mid-map
    [
      [15, 36], [16, 36], [15, 37],
      [38, 15], [39, 15], [38, 16],
      [15, 16], [16, 16], [15, 17],
      [37, 36], [38, 36], [37, 37],
      [19, 28], [20, 28], [34, 24], [35, 24],
      [21, 7], [22, 7], [33, 47], [34, 47]
    ].forEach(([x, z]) => {
      if (inBounds(x, z) && data.grid[z][x].terrain === 'grass') {
        data.grid[z][x].terrain = 'gold';
        data.grid[z][x].resourceAmount = 800;
      }
    });

    // 9. Tropical Forest clusters
    [
      { cx: 5, cz: 47, r: 2.8 }, { cx: 19, cz: 48, r: 2.6 },
      { cx: 47, cz: 5, r: 2.8 }, { cx: 35, cz: 3, r: 2.4 },
      { cx: 4, cz: 5, r: 2.7 },  { cx: 19, cz: 4, r: 2.4 },
      { cx: 48, cz: 47, r: 2.8 }, { cx: 33, cz: 49, r: 2.4 },
      { cx: 12, cz: 26, r: 2.8 }, { cx: 42, cz: 26, r: 3.1 },
      { cx: 20, cz: 21, r: 2.0 }, { cx: 34, cz: 31, r: 2.2 }
    ].forEach(f => {
      for (let z = Math.floor(f.cz - f.r); z <= Math.ceil(f.cz + f.r); z++) {
        for (let x = Math.floor(f.cx - f.r); x <= Math.ceil(f.cx + f.r); x++) {
          if (!inBounds(x, z)) continue;
          const tile = data.grid[z][x];
          if (tile.terrain === 'grass' && Math.hypot(x - f.cx, z - f.cz) <= f.r * (0.72 + rand() * 0.35)) {
            tile.terrain = 'forest';
            tile.resourceAmount = 420;
          }
        }
      }
    });

    // Scattered perimeter trees
    for (let i = 0; i < 65; i++) {
      const tx = Math.floor(rand() * N);
      const tz = Math.floor(rand() * N);
      const tile = data.grid[tz][tx];
      if (tile.terrain === 'grass') {
        const farFromCorners = C.KINGDOM_ORDER.every(kid => {
          const c = C.KINGDOMS[kid].corner;
          return Math.hypot(tx - c.gx, tz - c.gz) > 7.5;
        });
        if (farFromCorners) {
          tile.terrain = 'forest';
          tile.resourceAmount = 320;
        }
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

  function getHeightAt(wx, wz) {
    const g = C.worldToGrid(wx, wz);
    const t = getTile(g.gx, g.gz);
    if (!t) return 0;
    if (t.terrain === 'water') return 0.04;
    if (t.terrain === 'bridge') return 0.34;
    return Math.max(0, t.elev);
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
      const nx = gx + dirs[i][0], nz = gz + dirs[i][1];
      const t = getTile(nx, nz);
      if (t && t.terrain === 'water') return { gx: nx, gz: nz };
    }
    return { gx: riverCenterX(gz), gz };
  }

  function isTileVisible(gx, gz) {
    if (!data.fog || !inBounds(gx, gz)) return false;
    return data.fog[gz * C.GRID_SIZE + gx] === 2;
  }

  function isTileExplored(gx, gz) {
    if (!data.fog || !inBounds(gx, gz)) return false;
    return data.fog[gz * C.GRID_SIZE + gx] >= 1;
  }

  function updateFogOfWar() {
    if (!data.fog) return;
    const N = C.GRID_SIZE;
    // Downgrade previously visible tiles (2) to explored (1)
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
          if (dx * dx + dz * dz <= r2) {
            data.fog[z * N + x] = 2;
          }
        }
      }
    };

    // Player + allied kingdoms reveal vision
    data.buildings.forEach(b => {
      if (b.hp > 0 && isAllied(b.owner, data.playerFactionId)) {
        const vr = C.BUILDINGS[b.type].vision || 6;
        revealCircle(b.gx, b.gz, vr);
      }
    });
    data.units.forEach(u => {
      if (u.hp > 0 && isAllied(u.owner, data.playerFactionId)) {
        const g = C.worldToGrid(u.x, u.z);
        const vr = C.UNITS[u.type].vision || 6;
        revealCircle(g.gx, g.gz, vr);
      }
    });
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

  function getPopulation(owner) {
    const pid = owner || data.playerFactionId;
    let used = 0;
    for (let i = 0; i < data.units.length; i++) {
      if (data.units[i].owner === pid && data.units[i].hp > 0) used++;
    }
    const istanaBonus = pid === data.playerFactionId ? (C.TECHS.istana.tiers[data.factionTech.istana - 1].popBonus || 0) : 0;
    let cap = 8 + istanaBonus;
    for (let i = 0; i < data.buildings.length; i++) {
      const b = data.buildings[i];
      if (b.owner === pid && b.hp > 0) cap += C.BUILDINGS[b.type].popBonus || 0;
    }
    return { used, cap };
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
    return C.TECHS.senjata.tiers[Math.min(5, Math.max(0, lv - 1))].atkMult;
  }
  function getUnitHpMult(owner) {
    const lv = getFactionTech(owner).senjata;
    return C.TECHS.senjata.tiers[Math.min(5, Math.max(0, lv - 1))].hpMult || 1.0;
  }
  function getPlayerArmor(owner) {
    const t = getFactionTech(owner);
    return Math.min(0.68, 0.24 + (t.istana - 1) * 0.08 + (t.senjata - 1) * 0.06);
  }
  function getWallHpMult(owner) {
    const lv = getFactionTech(owner).tembok;
    return C.TECHS.tembok.tiers[Math.min(5, Math.max(0, lv - 1))].hpMult;
  }
  function getIstanaHpMult(owner) {
    const lv = getFactionTech(owner).istana;
    return C.TECHS.istana.tiers[Math.min(5, Math.max(0, lv - 1))].hpMult;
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
        if (tile.terrain === 'water' || tile.terrain === 'bridge' || tile.terrain === 'forest' || tile.terrain === 'paddy' || tile.terrain === 'gold') {
          return false;
        }
      }
    }
    if (def.requiresWaterAdj && !hasAdjacentWater(gx, gz)) return false;
    return true;
  }

  function getBuildingTier(type) {
    if (type === 'tembok' || type === 'gerbang' || type === 'menara') return data.factionTech.tembok;
    if (type === 'pendopo' || type === 'bale' || type === 'dermaga') return data.factionTech.istana;
    return data.factionTech.senjata;
  }

  function addBuilding(type, gx, gz, owner, rot) {
    const def = C.BUILDINGS[type];
    const fp = def.footprint || 1;
    const baseCenter = C.gridToWorld(gx, gz);
    const wx = baseCenter.x + (fp - 1) * C.TILE_SIZE * 0.5;
    const wz = baseCenter.z + (fp - 1) * C.TILE_SIZE * 0.5;
    const ft = getFactionTech(owner);
    let hpMult = 1;
    if (type === 'tembok' || type === 'gerbang' || type === 'menara') hpMult = getWallHpMult(owner);
    if (type === 'pendopo' || type === 'bale' || type === 'dermaga') hpMult = getIstanaHpMult(owner);
    const maxHp = Math.round(def.hp * hpMult);
    const bLvl = (type === 'tembok' || type === 'gerbang' || type === 'menara') ? ft.tembok :
      (type === 'pendopo' || type === 'bale' || type === 'dermaga') ? ft.istana : ft.senjata;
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
      y: getHeightAt(wx, wz),
      hp: maxHp,
      maxHp,
      level: bLvl,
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

  function addUnit(type, x, z, owner) {
    const def = C.UNITS[type];
    const isPlayer = owner === data.playerFactionId;
    const ft = getFactionTech(owner);
    const atkMult = getWeaponAtkMult(owner);
    const hpMult = getUnitHpMult(owner);
    const baseHp = isPlayer ? def.hp : (def.enemyHp || def.hp);
    const baseAtk = isPlayer ? def.attack : (def.enemyAttack || def.attack);
    const maxHp = Math.round(baseHp * hpMult);

    // Evolved weapon range & speed (Lv.4 Senapan/Meriam, Lv.5 Motor/Tank/Pesawat, Lv.6 Roket)
    let effRange = def.range;
    let effSpeed = def.speed;
    if (type === 'tombak' && ft.senjata >= 4) effRange = 7.8;
    else if (type === 'pemanah' && ft.senjata >= 4) effRange = 11.4;
    else if (type === 'pelontar' && ft.senjata >= 4) effRange = ft.senjata >= 5 ? 16.5 : 14.8;
    if (type === 'kavaleri' && ft.senjata >= 5) effSpeed = 5.95;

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
      if (data.units[i].hp <= 0) data.units.splice(i, 1);
    }
  }

  function spawnKingdomBase(kid, isPlayer) {
    const c = C.KINGDOMS[kid].corner;
    const gx = c.gx;
    const gz = c.gz;

    // Place Pendopo, Bale, Barak, Menara, Gate & Wall segments cleanly
    addBuilding('pendopo', gx - 1, gz - 1, kid, 0);
    addBuilding('bale', gx - 3, gz - 1, kid, 0);
    addBuilding('barak', gx + 1, gz + 1, kid, 0);
    addBuilding('menara', gx + 3, gz - 2, kid, 0);

    if (isPlayer) {
      // Defensive wall + gate facing center
      const wZ = gz < 26 ? gz + 3 : gz - 3;
      addBuilding('gerbang', gx, wZ, kid, 0);
      addBuilding('tembok', gx - 1, wZ, kid, 0);
      addBuilding('tembok', gx + 1, wZ, kid, 0);

      // Starter Dermaga near the river on the same half of map!
      const riverX = riverCenterX(gz);
      const step = gx < riverX ? -1 : 1;
      let dock = null;
      for (let dist = 2; dist <= 5; dist++) {
        const tx = riverX + (step === -1 ? -dist : dist + 1);
        const t = getTile(tx, gz);
        if (t && t.terrain !== 'water' && t.terrain !== 'bridge' && !t.occupiedBy && hasAdjacentWater(tx, gz)) {
          dock = addBuilding('dermaga', tx, gz, kid, 0);
          break;
        }
      }
      if (!dock) {
        // Guarantee a dock near river mid-bank closest to player side
        const dGx = step === -1 ? riverX - 2 : riverX + 3;
        const t = getTile(dGx, gz);
        if (t) { t.terrain = 'court'; t.occupiedBy = null; t.elev = 0.12; }
        dock = addBuilding('dermaga', dGx, gz, kid, 0);
      }

      // Starter workers (auto-gather nearest resources cleanly via A*!)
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

      // Starter fishing boat & warship on the river!
      const wt = findAdjacentWaterTile(dock.gx, dock.gz);
      const fwp = C.gridToWorld(wt.gx, wt.gz);
      addUnit('perahu_ikan', fwp.x, fwp.z, kid);
      const warZ = Math.max(4, Math.min(C.GRID_SIZE - 5, gz - 2));
      const wwp = C.gridToWorld(riverCenterX(warZ), warZ);
      addUnit('kapal_perang', wwp.x, wwp.z, kid);
    } else {
      // Rival AI Kingdom with workers, economy, and guards so they compete & upgrade!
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

    // Order active kingdoms starting with player's choice, then others
    const others = C.KINGDOM_ORDER.filter(k => k !== playerKid);
    const activeIds = [playerKid].concat(others.slice(0, kCount - 1));

    data.playerFactionId = playerKid;
    C.PLAYER_ID = playerKid; // Keep legacy refs cleanly synced!
    data.kingdomCount = kCount;
    data.activeKingdomIds = activeIds;
    data.factions = {};
    data.alliances = {};
    data.buildings = [];
    data.units = [];
    data.selection = null;
    data.selectedUnitIds = [];
    data.selectMode = false;
    data.buildMode = null;
    data.buildRot = 0;
    data.rallyMode = null;
    data.waveCount = 0;
    data.waveTimer = 42;
    data.gameOver = false;
    data.victory = false;
    data.started = true;
    data.resources = { wood: 360, food: 300, gold: 260 };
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
        resources: isP ? data.resources : { wood: 320, food: 280, gold: 240 },
        tech: isP ? data.factionTech : { tembok: 1, senjata: 1, istana: 1 },
        aiAttackTimer: 30 + Math.random() * 14,
        aiUpgradeTimer: 16 + Math.random() * 8
      };
    });

    // Apply pre-selected alliances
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
    initStarterKingdom: () => initMatch({ playerFactionId: data.playerFactionId, kingdomCount: data.kingdomCount }),
    initMatch,
    resetGame: (opts) => initMatch(opts || { playerFactionId: data.playerFactionId, kingdomCount: data.kingdomCount }),
    inBounds,
    getTile,
    getHeightAt,
    isWaterNavigable,
    hasAdjacentWater,
    findAdjacentWaterTile,
    isAllied,
    isHostile,
    setAlliance,
    updateFogOfWar,
    isTileVisible,
    isTileExplored,
    canAfford,
    spend,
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
