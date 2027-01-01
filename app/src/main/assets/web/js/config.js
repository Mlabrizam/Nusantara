window.KON = window.KON || {};

KON.CONFIG = {
  GRID_SIZE: 72,
  TILE_SIZE: 2.0,
  PLAYER_ID: 'majapahit',
  ENEMY_ID: 'raider',

  // 4 Kerajaan Nusantara bersejarah (di pulau utama, dikelilingi lautan & 4 pulau sumber daya)
  KINGDOMS: {
    majapahit: {
      id: 'majapahit',
      name: 'Majapahit',
      short: 'Majapahit',
      cloth: 0xC4231D,
      trim: 0xF5D063,
      banner: 0xC82C22,
      ring: 0xE84B38,
      hex: '#D93B2B',
      corner: { gx: 20, gz: 51 } // Barat Daya pulau utama
    },
    sriwijaya: {
      id: 'sriwijaya',
      name: 'Sriwijaya',
      short: 'Sriwijaya',
      cloth: 0x1E7D54,
      trim: 0xF2D46E,
      banner: 0x1F8A5C,
      ring: 0x45C989,
      hex: '#28A36D',
      corner: { gx: 51, gz: 20 } // Timur Laut pulau utama
    },
    tarumanegara: {
      id: 'tarumanegara',
      name: 'Tarumanegara',
      short: 'Tarumanegara',
      cloth: 0x2254A8,
      trim: 0xBFD7FF,
      banner: 0x255CC0,
      ring: 0x5C9BFF,
      hex: '#3A79E0',
      corner: { gx: 20, gz: 20 } // Barat Laut pulau utama
    },
    singhasari: {
      id: 'singhasari',
      name: 'Singhasari',
      short: 'Singhasari',
      cloth: 0x702B91,
      trim: 0xF0C969,
      banner: 0x7B32A0,
      ring: 0xB86CE3,
      hex: '#9A4BC4',
      corner: { gx: 51, gz: 51 } // Tenggara pulau utama
    }
  },
  KINGDOM_ORDER: ['majapahit', 'sriwijaya', 'tarumanegara', 'singhasari'],

  // Palet dewasa semi-realistis Nusantara
  PALETTE: {
    terracotta: 0x9E4732,
    terracottaBright: 0xB8563C,
    terracottaDark: 0x6E3022,
    teak: 0x4A3123,
    teakDark: 0x312016,
    teakLight: 0x6E4933,
    andesite: 0x5E6263,
    andesiteDark: 0x3E4142,
    andesiteLight: 0x7E8282,
    moss: 0x4B623B,
    mossDark: 0x3B4E2E,
    earth: 0x7A6347,
    earthCourt: 0x967D5B,
    paddy: 0x6B8E3E,
    paddyWater: 0x3C6B6E,
    gold: 0xD4A83E,
    goldBright: 0xF5D063,
    goldRoyal: 0xE8B93C,
    bronze: 0xB07D3A,
    iron: 0x7B848B,
    pamor: 0xD6E4EE,
    enemyBanner: 0x1F3C7A,
    playerBanner: 0xC82C22,
    torch: 0xFF9F38,
    skin: 0xC9956B,
    clothPlayer: 0xB82020,
    clothPlayerRoyal: 0xD93829,
    clothWorker: 0xD9A234,
    clothWorkerPants: 0x5C3B24,
    clothPlayerPants: 0x2F1B14,
    clothEnemy: 0x243F80,
    clothEnemyTrim: 0x5E88D4,
    clothEnemyPants: 0x1A2540
  },

  DIFFICULTIES: {
    gampang: {
      id: 'gampang',
      label: 'Gampang',
      aiResMult: 0.55,
      aiUpgradeMult: 1.55,
      aiAttackMult: 1.45,
      aiMaxArmy: 5,
      aiMaxTier: 4,
      aiUnitHpMult: 0.78,
      aiUnitAtkMult: 0.75,
      raidWaveMult: 0.7
    },
    sedang: {
      id: 'sedang',
      label: 'Sedang',
      aiResMult: 1.0,
      aiUpgradeMult: 1.0,
      aiAttackMult: 1.0,
      aiMaxArmy: 8,
      aiMaxTier: 7,
      aiUnitHpMult: 1.0,
      aiUnitAtkMult: 1.0,
      raidWaveMult: 1.0
    },
    sulit: {
      id: 'sulit',
      label: 'Sulit',
      aiResMult: 1.65,
      aiUpgradeMult: 0.62,
      aiAttackMult: 0.68,
      aiMaxArmy: 12,
      aiMaxTier: 7,
      aiUnitHpMult: 1.28,
      aiUnitAtkMult: 1.24,
      raidWaveMult: 1.45
    }
  },

  MARKET_VALUES: {
    wood: 1.0,
    food: 1.05,
    gold: 1.65
  },
  MARKET_FEE: 0.78,

  calcMarketOutput(from, to, amt) {
    const a = Math.max(0, Math.floor(Number(amt) || 0));
    if (!a || !from || !to || from === to) return 0;
    const vf = this.MARKET_VALUES[from] || 1;
    const vt = this.MARKET_VALUES[to] || 1;
    return Math.max(1, Math.floor(a * (vf / vt) * this.MARKET_FEE));
  },

  MARKET_TRADES: [
    { id: 'w2g', from: 'wood', fromAmt: 100, to: 'gold', toAmt: 60, label: 'K→E' },
    { id: 'w2f', from: 'wood', fromAmt: 80, to: 'food', toAmt: 65, label: 'K→P' },
    { id: 'f2g', from: 'food', fromAmt: 100, to: 'gold', toAmt: 60, label: 'P→E' },
    { id: 'f2w', from: 'food', fromAmt: 80, to: 'wood', toAmt: 65, label: 'P→K' },
    { id: 'g2w', from: 'gold', fromAmt: 50, to: 'wood', toAmt: 90, label: 'E→K' },
    { id: 'g2f', from: 'gold', fromAmt: 50, to: 'food', toAmt: 90, label: 'E→P' }
  ],

  BUILDINGS: {
    pendopo: {
      id: 'pendopo',
      name: 'Pendopo',
      short: 'Istana',
      cost: { wood: 180, food: 60, gold: 120 },
      hp: 1150,
      popBonus: 10,
      footprint: 2,
      vision: 10,
      buildTime: 18,
      buildable: true,
      hasTorch: true,
      icon: 'pendopo'
    },
    bale: {
      id: 'bale',
      name: 'Bale Warga',
      short: 'Rumah',
      cost: { wood: 45, food: 0, gold: 15 },
      hp: 320,
      popBonus: 6,
      footprint: 1,
      vision: 6,
      buildTime: 7,
      buildable: true,
      hasTorch: true,
      icon: 'bale'
    },
    barak: {
      id: 'barak',
      name: 'Barak',
      short: 'Barak',
      cost: { wood: 90, food: 20, gold: 45 },
      hp: 580,
      popBonus: 0,
      footprint: 2,
      vision: 7,
      buildTime: 12,
      buildable: true,
      hasTorch: true,
      icon: 'barak'
    },
    dermaga: {
      id: 'dermaga',
      name: 'Dermaga',
      short: 'Dermaga',
      cost: { wood: 65, food: 0, gold: 30 },
      hp: 460,
      popBonus: 2,
      footprint: 1,
      vision: 8,
      buildTime: 9,
      requiresWaterAdj: true,
      buildable: true,
      hasTorch: true,
      icon: 'dermaga'
    },
    jembatan: {
      id: 'jembatan',
      name: 'Jembatan',
      short: 'Jembatan',
      cost: { wood: 28, food: 0, gold: 8 },
      hp: 380,
      popBonus: 0,
      footprint: 1,
      vision: 4,
      buildTime: 6,
      requiresWaterOrSwamp: true,
      buildable: true,
      hasTorch: false,
      icon: 'jembatan'
    },
    peternakan: {
      id: 'peternakan',
      name: 'Peternakan',
      short: 'Ternak',
      cost: { wood: 60, food: 20, gold: 25 },
      hp: 380,
      popBonus: 2,
      footprint: 2,
      vision: 5,
      buildTime: 9,
      foodPerSec: 3.4,
      buildable: true,
      hasTorch: false,
      icon: 'peternakan'
    },
    supermarket: {
      id: 'supermarket',
      name: 'Supermarket',
      short: 'Pasar',
      cost: { wood: 85, food: 35, gold: 55 },
      hp: 480,
      popBonus: 0,
      footprint: 2,
      vision: 6,
      buildTime: 12,
      buildable: true,
      hasTorch: true,
      icon: 'supermarket'
    },
    rumah_sakit: {
      id: 'rumah_sakit',
      name: 'Rumah Sakit',
      short: 'RSakit',
      cost: { wood: 90, food: 40, gold: 75 },
      hp: 540,
      popBonus: 0,
      footprint: 2,
      vision: 7,
      buildTime: 13,
      healCap: 6,
      healRate: 18,
      auraHeal: 4,
      buildable: true,
      hasTorch: true,
      icon: 'rumah_sakit'
    },
    menara: {
      id: 'menara',
      name: 'Menara Panah',
      short: 'Menara',
      cost: { wood: 75, food: 0, gold: 55 },
      hp: 480,
      popBonus: 0,
      footprint: 1,
      attack: 18,
      range: 12.0,
      cooldown: 1.45,
      vision: 11,
      buildTime: 10,
      buildable: true,
      hasTorch: true,
      icon: 'menara'
    },
    tembok: {
      id: 'tembok',
      name: 'Tembok',
      short: 'Tembok',
      cost: { wood: 18, food: 0, gold: 8 },
      hp: 360,
      popBonus: 0,
      footprint: 1,
      vision: 4,
      buildTime: 4,
      buildable: true,
      hasTorch: false,
      icon: 'tembok'
    },
    gerbang: {
      id: 'gerbang',
      name: 'Gerbang Bentar',
      short: 'Gerbang',
      cost: { wood: 35, food: 0, gold: 22 },
      hp: 500,
      popBonus: 0,
      footprint: 1,
      vision: 5,
      buildTime: 6,
      buildable: true,
      hasTorch: true,
      icon: 'gerbang'
    }
  },

  UNITS: {
    pekerja: {
      id: 'pekerja',
      name: 'Pekerja',
      short: 'Pekerja',
      cost: { wood: 0, food: 40, gold: 0 },
      hp: 120,
      enemyHp: 65,
      attack: 7,
      range: 1.6,
      speed: 3.15,
      cooldown: 1.2,
      gatherRate: 14,
      vision: 6,
      trainTime: 4.0,
      spawnAt: 'pendopo',
      icon: 'pekerja'
    },
    tombak: {
      id: 'tombak',
      name: 'Tombak Royal',
      short: 'Tombak',
      cost: { wood: 25, food: 45, gold: 15 },
      hp: 250,
      enemyHp: 115,
      attack: 20,
      enemyAttack: 14,
      range: 2.0,
      speed: 3.05,
      cooldown: 1.0,
      vision: 7,
      trainTime: 4.5,
      spawnAt: 'barak',
      icon: 'tombak'
    },
    pemanah: {
      id: 'pemanah',
      name: 'Pemanah Royal',
      short: 'Pemanah',
      cost: { wood: 40, food: 35, gold: 25 },
      hp: 175,
      enemyHp: 78,
      attack: 16,
      enemyAttack: 11,
      range: 9.6,
      speed: 3.1,
      cooldown: 1.4,
      vision: 8,
      trainTime: 5.0,
      spawnAt: 'barak',
      icon: 'pemanah'
    },
    kavaleri: {
      id: 'kavaleri',
      name: 'Kavaleri Surya',
      short: 'Kavaleri',
      cost: { wood: 35, food: 65, gold: 55 },
      hp: 380,
      enemyHp: 185,
      attack: 28,
      enemyAttack: 19,
      range: 2.2,
      speed: 4.55,
      cooldown: 1.1,
      vision: 9,
      trainTime: 6.5,
      spawnAt: 'barak',
      icon: 'kavaleri'
    },
    pelontar: {
      id: 'pelontar',
      name: 'Pelontar Batu',
      short: 'Pelontar',
      cost: { wood: 110, food: 40, gold: 100 },
      hp: 490,
      enemyHp: 280,
      attack: 58,
      enemyAttack: 34,
      range: 13.0,
      speed: 2.2,
      cooldown: 2.65,
      splashRadius: 2.8,
      vision: 9,
      isSiege: true,
      requiresTech: { istana: 2 },
      trainTime: 9.0,
      spawnAt: 'barak',
      icon: 'pelontar'
    },
    pesawat: {
      id: 'pesawat',
      name: 'Pesawat Pengebom',
      short: 'Pesawat',
      cost: { wood: 110, food: 35, gold: 165 },
      hp: 420,
      enemyHp: 270,
      attack: 74,
      enemyAttack: 42,
      range: 10.5,
      speed: 6.4,
      cooldown: 2.35,
      splashRadius: 3.5,
      vision: 13,
      isAir: true,
      requiresTech: { istana: 5 },
      trainTime: 11.0,
      spawnAt: 'barak',
      icon: 'pesawat'
    },
    roket: {
      id: 'roket',
      name: 'Peluncur Roket',
      short: 'Roket',
      cost: { wood: 140, food: 40, gold: 210 },
      hp: 560,
      enemyHp: 330,
      attack: 120,
      enemyAttack: 65,
      range: 18.5,
      speed: 2.45,
      cooldown: 3.1,
      splashRadius: 4.2,
      vision: 13,
      isSiege: true,
      isRocket: true,
      requiresTech: { istana: 6 },
      trainTime: 13.5,
      spawnAt: 'barak',
      icon: 'roket'
    },
    dokter: {
      id: 'dokter',
      name: 'Dokter Tempur',
      short: 'Dokter',
      cost: { wood: 45, food: 75, gold: 130 },
      hp: 260,
      enemyHp: 170,
      attack: 0,
      range: 7.5,
      speed: 3.45,
      cooldown: 1.0,
      vision: 9,
      isDoctor: true,
      healRate: 28,
      healRange: 7.5,
      requiresTech: { istana: 7 },
      trainTime: 8.0,
      spawnAt: 'rumah_sakit',
      icon: 'dokter'
    },
    perahu_ikan: {
      id: 'perahu_ikan',
      name: 'Kapal Nelayan',
      short: 'Nelayan',
      cost: { wood: 55, food: 0, gold: 20 },
      hp: 200,
      enemyHp: 120,
      attack: 0,
      range: 1.8,
      speed: 3.3,
      cooldown: 1.4,
      gatherRate: 24,
      vision: 7,
      isWater: true,
      trainTime: 5.5,
      spawnAt: 'dermaga',
      icon: 'perahu_ikan'
    },
    kapal_perang: {
      id: 'kapal_perang',
      name: 'Kapal Perang',
      short: 'K.Perang',
      cost: { wood: 110, food: 40, gold: 90 },
      hp: 460,
      enemyHp: 240,
      attack: 40,
      enemyAttack: 22,
      range: 13.5,
      speed: 2.95,
      cooldown: 2.15,
      splashRadius: 2.2,
      vision: 10,
      isWater: true,
      isShipCombat: true,
      trainTime: 9.5,
      spawnAt: 'dermaga',
      icon: 'kapal_perang'
    },
    kapal_angkut: {
      id: 'kapal_angkut',
      name: 'Kapal Angkut',
      short: 'Angkut',
      cost: { wood: 85, food: 25, gold: 45 },
      hp: 420,
      enemyHp: 260,
      attack: 0,
      range: 1.5,
      speed: 3.15,
      cooldown: 1.5,
      vision: 9,
      capacity: 8,
      isWater: true,
      isTransport: true,
      trainTime: 8.0,
      spawnAt: 'dermaga',
      icon: 'kapal_angkut'
    }
  },

  getUpgradeDuration(nextLevel) {
    const table = [0, 0, 12, 18, 26, 34, 44, 56];
    const lv = Math.min(7, Math.max(2, Math.floor(Number(nextLevel) || 2)));
    return table[lv] || 20;
  },

  TECHS: {
    tembok: {
      id: 'tembok',
      name: 'Tembok',
      tiers: [
        { level: 1, label: 'Kayu', cost: null, hpMult: 1.0 },
        { level: 2, label: 'Bata', cost: { wood: 75, food: 0, gold: 55 }, hpMult: 1.55 },
        { level: 3, label: 'Andesit', cost: { wood: 105, food: 0, gold: 110 }, hpMult: 2.25 },
        { level: 4, label: 'Beton', cost: { wood: 135, food: 0, gold: 165 }, hpMult: 3.1 },
        { level: 5, label: 'Baja', cost: { wood: 170, food: 0, gold: 230 }, hpMult: 4.1 },
        { level: 6, label: 'Perisai', cost: { wood: 210, food: 0, gold: 310 }, hpMult: 5.3 },
        { level: 7, label: 'Kuantum', cost: { wood: 260, food: 0, gold: 410 }, hpMult: 6.9 }
      ]
    },
    senjata: {
      id: 'senjata',
      name: 'Senjata & Kendaraan',
      tiers: [
        { level: 1, label: 'Perunggu', cost: null, atkMult: 1.0, hpMult: 1.0 },
        { level: 2, label: 'Besi', cost: { wood: 45, food: 35, gold: 65 }, atkMult: 1.35, hpMult: 1.24 },
        { level: 3, label: 'Pamor', cost: { wood: 70, food: 55, gold: 120 }, atkMult: 1.75, hpMult: 1.50 },
        { level: 4, label: 'Senapan', cost: { wood: 105, food: 80, gold: 185 }, atkMult: 2.35, hpMult: 1.88 },
        { level: 5, label: 'Tank & Motor', cost: { wood: 145, food: 110, gold: 260 }, atkMult: 3.15, hpMult: 2.38 },
        { level: 6, label: 'Roket', cost: { wood: 185, food: 140, gold: 350 }, atkMult: 4.15, hpMult: 2.95 },
        { level: 7, label: 'Plasma', cost: { wood: 235, food: 185, gold: 460 }, atkMult: 5.5, hpMult: 3.7 }
      ]
    },
    istana: {
      id: 'istana',
      name: 'Era Kerajaan',
      tiers: [
        { level: 1, label: 'Desa', cost: null, hpMult: 1.0, popBonus: 0 },
        { level: 2, label: 'Kadipaten', cost: { wood: 85, food: 70, gold: 80 }, hpMult: 1.42, popBonus: 6 },
        { level: 3, label: 'Keraton', cost: { wood: 125, food: 105, gold: 140 }, hpMult: 1.95, popBonus: 12 },
        { level: 4, label: 'Kolonial', cost: { wood: 170, food: 140, gold: 210 }, hpMult: 2.65, popBonus: 18 },
        { level: 5, label: 'Modern', cost: { wood: 220, food: 185, gold: 295 }, hpMult: 3.55, popBonus: 24 },
        { level: 6, label: 'Futuristik', cost: { wood: 280, food: 230, gold: 390 }, hpMult: 4.7, popBonus: 32 },
        { level: 7, label: 'Neo-Medis', cost: { wood: 350, food: 290, gold: 520 }, hpMult: 6.2, popBonus: 42 }
      ]
    }
  },

  getUnitDisplayName(type, weaponTier) {
    const wt = weaponTier || 1;
    if (type === 'tombak') return wt >= 7 ? 'Trooper Plasma' : wt >= 5 ? 'Infanteri Modern' : wt >= 4 ? 'Prajurit Senapan' : 'Tombak Royal';
    if (type === 'pemanah') return wt >= 7 ? 'Trooper Roket Plasma' : wt >= 5 ? 'Pembawa Roket' : wt >= 4 ? 'Penembak Senapan' : 'Pemanah Royal';
    if (type === 'kavaleri') return wt >= 7 ? 'Hoverbike' : wt >= 5 ? 'Motor Tempur' : wt >= 4 ? 'Kavaleri Baja' : 'Kavaleri Surya';
    if (type === 'pelontar') return wt >= 7 ? 'Tank Laser' : wt >= 5 ? 'Tank Tempur' : wt >= 4 ? 'Meriam Baja' : 'Pelontar Batu';
    return (this.UNITS[type] && this.UNITS[type].name) || type;
  },

  gridToWorld(gx, gz) {
    const half = (this.GRID_SIZE * this.TILE_SIZE) / 2;
    return {
      x: gx * this.TILE_SIZE - half + this.TILE_SIZE * 0.5,
      z: gz * this.TILE_SIZE - half + this.TILE_SIZE * 0.5
    };
  },

  worldToGrid(x, z) {
    const half = (this.GRID_SIZE * this.TILE_SIZE) / 2;
    return {
      gx: Math.floor((x + half) / this.TILE_SIZE),
      gz: Math.floor((z + half) / this.TILE_SIZE)
    };
  }
};
