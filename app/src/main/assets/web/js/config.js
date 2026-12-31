window.KON = window.KON || {};

KON.CONFIG = {
  GRID_SIZE: 42,
  TILE_SIZE: 2.0,
  PLAYER_ID: 'majapahit',
  ENEMY_ID: 'raider',

  // Palet dewasa semi-realistis Nusantara (diperkaya aksen emas kerajaan mewah)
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
    clothPlayer: 0xB82020,     // Merah Surya Kerajaan Mewah (Majapahit - Pasukan Pemain)
    clothPlayerRoyal: 0xD93829,
    clothWorker: 0xD9A234,     // Kuning Kunyit / Emas (Pekerja Pemain)
    clothWorkerPants: 0x5C3B24,
    clothPlayerPants: 0x2F1B14,
    clothEnemy: 0x243F80,      // Biru Tua Indigo (Musuh)
    clothEnemyTrim: 0x5E88D4,  // Biru Baja Terang (Aksen Musuh)
    clothEnemyPants: 0x1A2540
  },

  BUILDINGS: {
    pendopo: {
      id: 'pendopo',
      name: 'Pendopo',
      short: 'Istana',
      cost: { wood: 180, food: 60, gold: 120 },
      hp: 1150,
      popBonus: 10,
      footprint: 2,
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
      requiresWaterAdj: true,
      buildable: true,
      hasTorch: true,
      icon: 'dermaga'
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
      speed: 3.1,
      cooldown: 1.2,
      gatherRate: 14,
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
      speed: 3.0,
      cooldown: 1.0,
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
      speed: 4.5,
      cooldown: 1.1,
      spawnAt: 'barak',
      icon: 'kavaleri'
    },
    pelontar: {
      id: 'pelontar',
      name: 'Tank Pelontar',
      short: 'Pelontar',
      cost: { wood: 130, food: 40, gold: 120 },
      hp: 490,
      enemyHp: 260,
      attack: 58,
      enemyAttack: 30,
      range: 13.0,
      speed: 2.15,
      cooldown: 2.75,
      splashRadius: 2.8,
      isSiege: true,
      requiresTech: { istana: 2 },
      spawnAt: 'barak',
      icon: 'pelontar'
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
      speed: 3.25,
      cooldown: 1.4,
      gatherRate: 24,
      isWater: true,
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
      speed: 2.9,
      cooldown: 2.15,
      splashRadius: 2.2,
      isWater: true,
      isShipCombat: true,
      spawnAt: 'dermaga',
      icon: 'kapal_perang'
    }
  },

  TECHS: {
    tembok: {
      id: 'tembok',
      name: 'Tembok',
      tiers: [
        { level: 1, label: 'Kayu', cost: null, hpMult: 1.0 },
        { level: 2, label: 'Bata Merah', cost: { wood: 80, food: 0, gold: 60 }, hpMult: 1.6 },
        { level: 3, label: 'Andesit', cost: { wood: 110, food: 0, gold: 130 }, hpMult: 2.35 }
      ]
    },
    senjata: {
      id: 'senjata',
      name: 'Senjata & Zirah',
      tiers: [
        { level: 1, label: 'Perunggu', cost: null, atkMult: 1.0, hpMult: 1.0 },
        { level: 2, label: 'Besi', cost: { wood: 45, food: 40, gold: 75 }, atkMult: 1.38, hpMult: 1.25 },
        { level: 3, label: 'Pamor', cost: { wood: 70, food: 60, gold: 145 }, atkMult: 1.85, hpMult: 1.55 }
      ]
    },
    istana: {
      id: 'istana',
      name: 'Istana & Armada',
      tiers: [
        { level: 1, label: 'Desa', cost: null, hpMult: 1.0, popBonus: 0 },
        { level: 2, label: 'Kadipaten', cost: { wood: 95, food: 80, gold: 90 }, hpMult: 1.45, popBonus: 8 },
        { level: 3, label: 'Keraton', cost: { wood: 150, food: 120, gold: 170 }, hpMult: 2.0, popBonus: 16 }
      ]
    }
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
