window.KON = window.KON || {};

/**
 * Generator model 3D low-poly semi-realistis khas Nusantara:
 * - Zirah prajurit kerajaan mewah (bahu emas, cuirass emas, jubah merah surya, mahkota/jambul)
 * - Dermaga kayu Nusantara, Kapal Nelayan (Jukung bercadik), Kapal Perang (Jong Majapahit)
 * - Tank Pelontar Batu / Meriam Kayu-Besi (beroda putar + lengan lontar)
 * - Jembatan kayu sungai & titik ikan berkilau
 */
KON.Models = (function () {
  const P = KON.CONFIG.PALETTE;

  const mats = {
    terracotta: new THREE.MeshStandardMaterial({ color: P.terracotta, roughness: 0.78, metalness: 0.04, flatShading: true }),
    terracottaBright: new THREE.MeshStandardMaterial({ color: P.terracottaBright, roughness: 0.72, metalness: 0.05, flatShading: true }),
    teak: new THREE.MeshStandardMaterial({ color: P.teak, roughness: 0.82, metalness: 0.02, flatShading: true }),
    teakDark: new THREE.MeshStandardMaterial({ color: P.teakDark, roughness: 0.86, flatShading: true }),
    teakLight: new THREE.MeshStandardMaterial({ color: P.teakLight, roughness: 0.78, flatShading: true }),
    andesite: new THREE.MeshStandardMaterial({ color: P.andesite, roughness: 0.84, metalness: 0.08, flatShading: true }),
    andesiteDark: new THREE.MeshStandardMaterial({ color: P.andesiteDark, roughness: 0.88, metalness: 0.08, flatShading: true }),
    gold: new THREE.MeshStandardMaterial({ color: P.gold, roughness: 0.24, metalness: 0.88, flatShading: true }),
    goldBright: new THREE.MeshStandardMaterial({ color: P.goldBright, roughness: 0.18, metalness: 0.92, emissive: 0x3B2A06, emissiveIntensity: 0.28, flatShading: true }),
    bronze: new THREE.MeshStandardMaterial({ color: P.bronze, roughness: 0.36, metalness: 0.78, flatShading: true }),
    iron: new THREE.MeshStandardMaterial({ color: P.iron, roughness: 0.30, metalness: 0.86, flatShading: true }),
    pamor: new THREE.MeshStandardMaterial({ color: P.pamor, roughness: 0.18, metalness: 0.95, emissive: 0x2A4558, emissiveIntensity: 0.5, flatShading: true }),
    skin: new THREE.MeshStandardMaterial({ color: P.skin, roughness: 0.76, flatShading: true }),
    clothPlayer: new THREE.MeshStandardMaterial({ color: P.clothPlayer, roughness: 0.48, metalness: 0.16, flatShading: true }),
    clothPlayerPants: new THREE.MeshStandardMaterial({ color: P.clothPlayerPants, roughness: 0.78, flatShading: true }),
    clothWorker: new THREE.MeshStandardMaterial({ color: P.clothWorker, roughness: 0.72, flatShading: true }),
    clothWorkerPants: new THREE.MeshStandardMaterial({ color: P.clothWorkerPants, roughness: 0.86, flatShading: true }),
    clothEnemy: new THREE.MeshStandardMaterial({ color: P.clothEnemy, roughness: 0.72, flatShading: true }),
    clothEnemyTrim: new THREE.MeshStandardMaterial({ color: P.clothEnemyTrim, roughness: 0.55, metalness: 0.25, flatShading: true }),
    clothEnemyPants: new THREE.MeshStandardMaterial({ color: P.clothEnemyPants, roughness: 0.86, flatShading: true }),
    bannerPlayer: new THREE.MeshStandardMaterial({ color: P.playerBanner, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide }),
    bannerEnemy: new THREE.MeshStandardMaterial({ color: P.enemyBanner, roughness: 0.72, side: THREE.DoubleSide }),
    sailCream: new THREE.MeshStandardMaterial({ color: 0xEDE1C5, roughness: 0.85, side: THREE.DoubleSide }),
    sailRoyal: new THREE.MeshStandardMaterial({ color: 0xB82A20, roughness: 0.65, side: THREE.DoubleSide }),
    horse: new THREE.MeshStandardMaterial({ color: 0x6A462F, roughness: 0.72, flatShading: true }),
    horseEnemy: new THREE.MeshStandardMaterial({ color: 0x383E4A, roughness: 0.76, flatShading: true }),
    straw: new THREE.MeshStandardMaterial({ color: 0xC9A85E, roughness: 0.9, flatShading: true }),
    sandal: new THREE.MeshStandardMaterial({ color: 0x2B1D14, roughness: 0.9, flatShading: true }),
    rope: new THREE.MeshStandardMaterial({ color: 0xA6895B, roughness: 0.92, flatShading: true }),
    fish: new THREE.MeshStandardMaterial({ color: 0xCBE8F7, roughness: 0.22, metalness: 0.75, flatShading: true }),
    flame: new THREE.MeshBasicMaterial({ color: 0xFFB347 }),
    // Modern & Futuristic Tier 4-6 low-poly cached materials
    concrete: new THREE.MeshStandardMaterial({ color: 0x93989B, roughness: 0.86, metalness: 0.08, flatShading: true }),
    darkSteel: new THREE.MeshStandardMaterial({ color: 0x3D464E, roughness: 0.38, metalness: 0.78, flatShading: true }),
    olive: new THREE.MeshStandardMaterial({ color: 0x4E5E42, roughness: 0.72, metalness: 0.14, flatShading: true }),
    tireBlack: new THREE.MeshStandardMaterial({ color: 0x1E2124, roughness: 0.92, flatShading: true }),
    glassBlue: new THREE.MeshStandardMaterial({ color: 0x7EC8E8, roughness: 0.16, metalness: 0.75, flatShading: true }),
    energyShield: new THREE.MeshStandardMaterial({ color: 0x4A9BB8, emissive: 0x1B6D94, emissiveIntensity: 0.45, roughness: 0.2, metalness: 0.7, flatShading: true }),
    plasmaCyan: new THREE.MeshStandardMaterial({ color: 0x8EF2FF, emissive: 0x26C4E8, emissiveIntensity: 0.85, roughness: 0.15, flatShading: true }),
    rocketRed: new THREE.MeshStandardMaterial({ color: 0xD94538, roughness: 0.42, metalness: 0.28, flatShading: true }),
    jetGlow: new THREE.MeshBasicMaterial({ color: 0x7BEBFF })
  };

  function getWallMaterial(tier) {
    if (tier >= 6) return mats.energyShield;
    if (tier === 5) return mats.darkSteel;
    if (tier === 4) return mats.concrete;
    if (tier === 3) return mats.andesite;
    if (tier === 2) return mats.terracotta;
    return mats.teakLight;
  }

  const kingdomMatCache = {};
  function getKingdomMats(owner) {
    if (kingdomMatCache[owner]) return kingdomMatCache[owner];
    const k = KON.CONFIG.KINGDOMS[owner] || KON.CONFIG.KINGDOMS.majapahit;
    const set = {
      cloth: new THREE.MeshStandardMaterial({ color: k.cloth, roughness: 0.48, metalness: 0.16, flatShading: true }),
      trim: new THREE.MeshStandardMaterial({ color: k.trim, roughness: 0.24, metalness: 0.78, flatShading: true }),
      banner: new THREE.MeshStandardMaterial({ color: k.banner, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide }),
      ring: k.ring
    };
    kingdomMatCache[owner] = set;
    return set;
  }

  function getWeaponMaterial(tier) {
    if (tier >= 6) return mats.plasmaCyan;
    if (tier >= 4) return mats.darkSteel;
    if (tier === 3) return mats.pamor;
    if (tier === 2) return mats.iron;
    return mats.bronze;
  }

  function createTorch(x, y, z) {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.52, 5), mats.teakDark);
    pole.position.y = 0.26;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.12, 6), mats.bronze);
    cup.position.y = 0.52;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 6), mats.flame);
    flame.position.y = 0.66;
    grp.add(pole, cup, flame);

    const light = new THREE.PointLight(P.torch, 0, 10.5);
    light.position.y = 0.85;
    grp.add(light);

    grp.userData.isTorch = true;
    grp.userData.torchLight = light;
    grp.userData.flame = flame;
    return grp;
  }

  function createHpBar(width, yOffset) {
    const grp = new THREE.Group();
    grp.position.y = yOffset;
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x1A130F, side: THREE.DoubleSide })
    );
    const fillMat = new THREE.MeshBasicMaterial({ color: 0x76B352, side: THREE.DoubleSide });
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.04, 0.1), fillMat);
    fill.position.z = 0.01;
    grp.add(bg, fill);
    grp.visible = false;
    grp.userData.fill = fill;
    grp.userData.fillMat = fillMat;
    grp.userData.baseWidth = width - 0.04;
    return grp;
  }

  function createBridgeMesh(widthTiles) {
    const grp = new THREE.Group();
    const spanX = widthTiles * KON.CONFIG.TILE_SIZE + 0.35;
    const spanZ = 2 * KON.CONFIG.TILE_SIZE - 0.08;

    // Elevated arched wooden deck so boats pass smoothly underneath
    const deck = new THREE.Mesh(new THREE.BoxGeometry(spanX, 0.22, spanZ), mats.teakLight);
    deck.position.y = 0.22;
    deck.receiveShadow = true;
    deck.castShadow = true;
    grp.add(deck);

    // Side cross-railings & posts
    [-spanZ * 0.46, spanZ * 0.46].forEach(rz => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(spanX, 0.1, 0.12), mats.teakDark);
      rail.position.set(0, 0.78, rz);
      grp.add(rail);
      for (let px = -spanX * 0.46; px <= spanX * 0.47; px += 2.2) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 0.16), mats.teakDark);
        post.position.set(px, 0.42, rz);
        grp.add(post);
      }
      // End golden finials
      [-spanX * 0.46, spanX * 0.46].forEach(px => {
        const fin = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mats.gold);
        fin.position.set(px, 0.98, rz);
        grp.add(fin);
      });
    });

    // Support piers going into river
    [-spanX * 0.35, 0, spanX * 0.35].forEach(px => {
      [-spanZ * 0.38, spanZ * 0.38].forEach(rz => {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.85, 6), mats.teakDark);
        pier.position.set(px, -0.22, rz);
        grp.add(pier);
      });
    });

    return grp;
  }

  function createFishSpotMesh() {
    const grp = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.45, 0.62, 16);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xA8ECFF,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ring1 = new THREE.Mesh(ringGeo, ringMat);
    ring1.position.y = -0.02;
    const ring2 = new THREE.Mesh(ringGeo, ringMat.clone());
    ring2.position.y = -0.02;
    ring2.scale.set(0.6, 0.6, 0.6);

    // Little silver jumping fish silhouettes
    const fishList = [];
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.30, 5), mats.fish);
      f.rotation.z = Math.PI / 2;
      f.userData.phase = i * 2.1;
      f.userData.radius = 0.28 + i * 0.14;
      grp.add(f);
      fishList.push(f);
    }

    grp.add(ring1, ring2);
    grp.userData.ring1 = ring1;
    grp.userData.ring2 = ring2;
    grp.userData.fishList = fishList;
    return grp;
  }

  function createBuildingMesh(type, owner, tier) {
    const grp = new THREE.Group();
    const isPlayer = owner === KON.State.data.playerFactionId;
    const kMats = getKingdomMats(owner);
    const wallMat = isPlayer ? getWallMaterial(tier || 1) : mats.andesiteDark;
    const bannerMat = kMats.banner;
    const torches = [];

    if (type === 'pendopo') {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.45, 3.4), tier >= 3 ? mats.andesite : mats.terracotta);
      plinth.position.y = 0.225;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      grp.add(plinth);

      const step = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 0.65), mats.andesite);
      step.position.set(0, 0.11, 1.85);
      grp.add(step);

      [-1.2, 1.2].forEach(px => {
        [-1.2, 1.2].forEach(pz => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.5, 6), mats.teakDark);
          col.position.set(px, 1.2, pz);
          col.castShadow = true;
          grp.add(col);
        });
      });

      const core = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.25, 1.9), tier >= 2 ? mats.terracotta : mats.teakLight);
      core.position.y = 1.07;
      core.castShadow = true;
      grp.add(core);

      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(2.75, 1.05, 4), mats.terracottaBright);
      roof1.rotation.y = Math.PI / 4;
      roof1.position.y = 2.15;
      roof1.castShadow = true;
      grp.add(roof1);

      const roof2 = new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.15, 4), mats.terracotta);
      roof2.rotation.y = Math.PI / 4;
      roof2.position.y = 3.05;
      roof2.castShadow = true;
      grp.add(roof2);

      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), mats.goldBright);
      finial.position.y = 3.85;
      finial.name = 'finial';
      grp.add(finial);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.8, 5), mats.teakDark);
      pole.position.set(-1.55, 1.6, 1.55);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.95), bannerMat);
      flag.position.set(-1.22, 2.45, 1.55);
      flag.name = 'banner';
      grp.add(pole, flag);

      const auraGeo = new THREE.RingGeometry(2.05, 2.38, 28);
      auraGeo.rotateX(-Math.PI / 2);
      const auraMat = new THREE.MeshBasicMaterial({
        color: P.goldBright,
        transparent: true,
        opacity: tier >= 3 ? 0.52 : tier >= 2 ? 0.30 : 0.08,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const aura = new THREE.Mesh(auraGeo, auraMat);
      aura.position.y = 0.08;
      aura.name = 'auraRing';
      grp.add(aura);

      const t1 = createTorch(-1.45, 0.45, 1.45);
      const t2 = createTorch(1.45, 0.45, 1.45);
      grp.add(t1, t2);
      torches.push(t1, t2);

      const scaleBoost = tier === 3 ? 1.12 : tier === 2 ? 1.06 : 1.0;
      grp.scale.set(scaleBoost, scaleBoost, scaleBoost);
      grp.userData.hpBar = createHpBar(2.4, 4.4);
      grp.add(grp.userData.hpBar);
    } else if (type === 'bale') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.25, 1.48), tier >= 3 ? mats.andesite : mats.terracotta);
      base.position.y = 0.125;
      base.receiveShadow = true;
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.85, 1.22), isPlayer ? mats.teakLight : mats.teakDark);
      body.position.y = 0.68;
      body.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.28, 0.9, 4), isPlayer ? mats.terracottaBright : mats.andesiteDark);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 1.5;
      roof.castShadow = true;
      const trim = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mats.goldBright);
      trim.position.y = 2.0;
      trim.visible = tier >= 2;
      grp.add(base, body, roof, trim);

      const t = createTorch(0.68, 0.2, 0.68);
      grp.add(t);
      torches.push(t);

      const sb = tier === 3 ? 1.1 : tier === 2 ? 1.05 : 1.0;
      grp.scale.set(sb, sb, sb);
      grp.userData.hpBar = createHpBar(1.3, 2.35);
      grp.add(grp.userData.hpBar);
    } else if (type === 'barak') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 2.7), mats.andesite);
      base.position.y = 0.14;
      base.receiveShadow = true;
      const hall = new THREE.Mesh(new THREE.BoxGeometry(2.75, 1.18, 2.1), mats.terracotta);
      hall.position.y = 0.86;
      hall.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.45, 1.1, 4), mats.teakDark);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.12, 1, 0.9);
      roof.position.y = 1.98;
      roof.castShadow = true;
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.16), mats.goldBright);
      ridge.position.y = 2.48;
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.85), bannerMat);
      flag.position.set(1.42, 1.8, 1.12);
      const fpole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.2, 5), mats.teakDark);
      fpole.position.set(1.15, 1.1, 1.12);
      grp.add(base, hall, roof, ridge, fpole, flag);

      const t = createTorch(-1.35, 0.25, 1.15);
      grp.add(t);
      torches.push(t);

      grp.userData.hpBar = createHpBar(2.2, 3.0);
      grp.add(grp.userData.hpBar);
    } else if (type === 'dermaga') {
      // Wooden Nusantara river dock / Pelabuhan with timber stilts, pavilion, rope & mooring bollard
      const platform = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.22, 1.88), mats.teakLight);
      platform.position.y = 0.20;
      platform.castShadow = true;
      platform.receiveShadow = true;
      grp.add(platform);

      // Extended pier planks jutting slightly west toward river
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 1.15), mats.teak);
      pier.position.set(-1.35, 0.14, 0);
      pier.castShadow = true;
      grp.add(pier);

      // Stilts
      [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75], [-1.78, -0.45], [-1.78, 0.45]].forEach(([sx, sz]) => {
        const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.85, 5), mats.teakDark);
        stilt.position.set(sx, 0.18, sz);
        grp.add(stilt);
      });

      // Small carved gatehouse shed
      const shedRoof = new THREE.Mesh(new THREE.ConeGeometry(1.22, 0.78, 4), mats.terracottaBright);
      shedRoof.rotation.y = Math.PI / 4;
      shedRoof.position.set(0.2, 1.55, 0);
      shedRoof.castShadow = true;
      grp.add(shedRoof);

      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.42, 6), mats.gold);
      bollard.position.set(-1.75, 0.36, 0);
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.42), mats.rope);
      crate.position.set(0.42, 0.48, 0.45);
      grp.add(bollard, crate);

      const t = createTorch(-0.85, 0.30, -0.65);
      grp.add(t);
      torches.push(t);

      grp.userData.hpBar = createHpBar(1.6, 2.35);
      grp.add(grp.userData.hpBar);
    } else if (type === 'menara') {
      const heightBoost = tier === 3 ? 0.5 : tier === 2 ? 0.25 : 0;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.35, 1.55), wallMat);
      plinth.position.y = 0.175;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 2.4 + heightBoost, 4), wallMat);
      shaft.rotation.y = Math.PI / 4;
      shaft.position.y = 1.55 + heightBoost * 0.5;
      shaft.castShadow = true;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.26, 1.5), mats.teakDark);
      deck.position.y = 2.85 + heightBoost;
      deck.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.22, 0.88, 4), isPlayer ? mats.terracotta : mats.andesiteDark);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 3.72 + heightBoost;
      roof.castShadow = true;
      grp.add(plinth, shaft, deck, roof);

      const t = createTorch(0.58, 2.95 + heightBoost, 0.58);
      grp.add(t);
      torches.push(t);

      grp.userData.hpBar = createHpBar(1.3, 4.4 + heightBoost);
      grp.add(grp.userData.hpBar);
    } else if (type === 'tembok') {
      const h = tier === 3 ? 1.55 : tier === 2 ? 1.32 : 1.1;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.94, h, 0.62), wallMat);
      wall.position.y = h * 0.5;
      wall.castShadow = true;
      wall.receiveShadow = true;
      grp.add(wall);

      if (tier >= 2) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.18, 0.72), tier === 3 ? mats.goldBright : mats.terracottaBright);
        cap.position.y = h + 0.08;
        grp.add(cap);
      } else {
        for (let sx = -0.7; sx <= 0.71; sx += 0.35) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.35, 5), mats.teakLight);
          spike.position.set(sx, h + 0.16, 0);
          grp.add(spike);
        }
      }
      grp.userData.hpBar = createHpBar(1.4, h + 0.65);
      grp.add(grp.userData.hpBar);
    } else if (type === 'gerbang') {
      const h = tier === 3 ? 2.65 : tier === 2 ? 2.35 : 1.95;
      const leftTower = new THREE.Mesh(new THREE.BoxGeometry(0.58, h, 0.88), wallMat);
      leftTower.position.set(-0.62, h * 0.5, 0);
      leftTower.castShadow = true;
      const rightTower = new THREE.Mesh(new THREE.BoxGeometry(0.58, h, 0.88), wallMat);
      rightTower.position.set(0.62, h * 0.5, 0);
      rightTower.castShadow = true;

      const leftCap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.62, 4), tier === 3 ? mats.andesite : mats.terracottaBright);
      leftCap.rotation.y = Math.PI / 4;
      leftCap.position.set(-0.62, h + 0.3, 0);
      const rightCap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.62, 4), tier === 3 ? mats.andesite : mats.terracottaBright);
      rightCap.rotation.y = Math.PI / 4;
      rightCap.position.set(0.62, h + 0.3, 0);

      const archBeam = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.32), mats.goldBright);
      archBeam.position.set(0, h - 0.18, 0);

      grp.add(leftTower, rightTower, leftCap, rightCap, archBeam);

      const t1 = createTorch(-0.62, 1.3, 0.52);
      const t2 = createTorch(0.62, 1.3, 0.52);
      grp.add(t1, t2);
      torches.push(t1, t2);

      grp.userData.hpBar = createHpBar(1.6, h + 1.0);
      grp.add(grp.userData.hpBar);
    }

    const selSize = (KON.CONFIG.BUILDINGS[type].footprint || 1) * 1.15;
    const selGeo = new THREE.RingGeometry(selSize * 0.85, selSize, 28);
    selGeo.rotateX(-Math.PI / 2);
    const selMesh = new THREE.Mesh(
      selGeo,
      new THREE.MeshBasicMaterial({ color: P.goldBright, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    selMesh.position.y = 0.1;
    selMesh.visible = false;
    grp.add(selMesh);

    grp.userData.selRing = selMesh;
    grp.userData.torches = torches;
    grp.userData.buildingType = type;
    grp.userData.owner = owner;
    return grp;
  }

  function createHumanoidLeg(pantsMat, x, hipY, isRoyal) {
    const pivot = new THREE.Group();
    pivot.position.set(x, hipY, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.145), pantsMat);
    leg.position.y = -0.18;
    leg.castShadow = true;
    pivot.add(leg);
    if (isRoyal) {
      // Golden greaves (pelindung betis emas mewah!)
      const greave = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.18, 0.16), mats.gold);
      greave.position.y = -0.25;
      pivot.add(greave);
    }
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.08, 0.215), mats.sandal);
    foot.position.set(0, -0.4, 0.035);
    pivot.add(foot);
    return pivot;
  }

  function createHorseLeg(legMat, x, hipY, z, isRoyal) {
    const pivot = new THREE.Group();
    pivot.position.set(x, hipY, z);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.42, 0.115), legMat);
    upper.position.y = -0.21;
    upper.castShadow = true;
    pivot.add(upper);
    if (isRoyal) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.10, 0.13), mats.gold);
      band.position.y = -0.34;
      pivot.add(band);
    }
    const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.08, 0.135), mats.sandal);
    hoof.position.y = -0.46;
    pivot.add(hoof);
    return pivot;
  }

  function createWheel(radius, thickness) {
    const wheel = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, thickness * 0.45, 6, 12), mats.iron);
    rim.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.28, radius * 0.28, thickness * 1.1, 6), mats.gold);
    hub.rotation.z = Math.PI / 2;
    const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(thickness * 0.55, radius * 1.9, 0.09), mats.teakDark);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(thickness * 0.55, 0.09, radius * 1.9), mats.teakDark);
    wheel.add(rim, hub, spoke1, spoke2);
    return wheel;
  }

  function createUnitMesh(type, owner, weaponTier) {
    const grp = new THREE.Group();
    const isPlayer = owner === KON.State.data.playerFactionId;
    const kMats = getKingdomMats(owner);
    const bodyMat = (isPlayer && type === 'pekerja') ? mats.clothWorker : kMats.cloth;
    const pantsMat = isPlayer
      ? (type === 'pekerja' ? mats.clothWorkerPants : mats.clothPlayerPants)
      : mats.clothEnemyPants;
    const trimMat = isPlayer ? mats.goldBright : kMats.trim;
    const wpnMat = isPlayer ? getWeaponMaterial(weaponTier || 1) : mats.iron;

    const weaponPivot = new THREE.Group();
    let humanParts = null;
    let horseParts = null;
    let siegeWheels = null;
    let isWaterUnit = false;

    const bodyRoot = new THREE.Group();
    grp.add(bodyRoot);

    if (type === 'perahu_ikan') {
      isWaterUnit = true;
      // Traditional Nusantara Jukung Outrigger Fishing Canoe
      const hull = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.30, 1.95), mats.teak);
      hull.position.y = 0.08;
      hull.castShadow = true;
      const bow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.65, 4), mats.teakLight);
      bow.rotation.x = Math.PI / 2;
      bow.rotation.y = Math.PI / 4;
      bow.position.set(0, 0.16, 1.18);
      const stern = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 4), mats.teakLight);
      stern.rotation.x = -Math.PI / 2;
      stern.rotation.y = Math.PI / 4;
      stern.position.set(0, 0.14, -1.12);
      // Bamboo outriggers (cadik)
      [-0.78, 0.78].forEach(ox => {
        const float = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.6, 6), mats.straw);
        float.rotation.x = Math.PI / 2;
        float.position.set(ox, 0.02, 0);
        bodyRoot.add(float);
      });
      [-0.45, 0.45].forEach(bz => {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.055, 0.06), mats.teakLight);
        cross.position.set(0, 0.16, bz);
        bodyRoot.add(cross);
      });
      // Mast + lateen sail
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.55, 5), mats.teakDark);
      mast.position.set(0, 0.92, 0.15);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.05), mats.sailCream);
      sail.position.set(0, 1.0, 0.08);
      sail.rotation.y = Math.PI / 10;
      // Seated fisherman with caping hat
      const fisher = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.42, 6), mats.clothWorker);
      fisher.position.set(0, 0.36, -0.45);
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.16, 7), mats.straw);
      hat.position.set(0, 0.72, -0.45);
      // Fish cargo basket
      const bundle = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.38), mats.fish);
      bundle.position.set(0, 0.32, 0.56);
      bundle.visible = false;
      bundle.name = 'carryBundle';

      bodyRoot.add(hull, bow, stern, mast, sail, fisher, hat, bundle);
      grp.userData.hpBar = createHpBar(1.3, 1.95);
      grp.add(grp.userData.hpBar);
    } else if (type === 'kapal_perang') {
      isWaterUnit = true;
      // Majestic Nusantara Warship (Jong Majapahit)
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.52, 2.95), mats.teakDark);
      hull.position.y = 0.22;
      hull.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.10, 2.98), mats.goldBright);
      trim.position.y = 0.42;
      const bow = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.95, 4), mats.terracotta);
      bow.rotation.x = Math.PI / 2;
      bow.rotation.y = Math.PI / 4;
      bow.position.set(0, 0.34, 1.82);
      const sternCabin = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.62, 0.85), mats.terracottaBright);
      sternCabin.position.set(0, 0.78, -0.92);
      const cabinRoof = new THREE.Mesh(new THREE.ConeGeometry(0.88, 0.45, 4), mats.gold);
      cabinRoof.rotation.y = Math.PI / 4;
      cabinRoof.position.set(0, 1.32, -0.92);

      // Shields along sides
      [-0.64, 0.64].forEach(sx => {
        for (let sz = -0.85; sz <= 0.86; sz += 0.55) {
          const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 8), mats.goldBright);
          sh.rotation.z = Math.PI / 2;
          sh.position.set(sx, 0.38, sz);
          bodyRoot.add(sh);
        }
      });

      // Twin royal masts & billowing crimson sails
      [0.45, -0.45].forEach((mz, idx) => {
        const mh = idx === 0 ? 2.55 : 1.95;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, mh, 6), mats.teakDark);
        mast.position.set(0, mh * 0.5 + 0.35, mz);
        const sail = new THREE.Mesh(new THREE.PlaneGeometry(idx === 0 ? 1.55 : 1.25, idx === 0 ? 1.3 : 1.0), kMats.banner);
        sail.position.set(0, mh * 0.58 + 0.32, mz - 0.05);
        const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), mats.goldBright);
        emblem.position.set(0, mh + 0.42, mz);
        bodyRoot.add(mast, sail, emblem);
      });

      // Brass swivel cannon (Cetbang) on bow
      weaponPivot.position.set(0, 0.62, 1.15);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 0.92, 8), mats.goldBright);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = 0.35;
      weaponPivot.add(barrel);

      bodyRoot.add(hull, trim, bow, sternCabin, cabinRoof, weaponPivot);
      grp.userData.hpBar = createHpBar(1.8, 3.25);
      grp.add(grp.userData.hpBar);
    } else if (type === 'pesawat') {
      // Modern Twin-Wing Bomber Jet (flies above terrain & walls!)
      const fuse = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 2.35), weaponTier >= 6 ? mats.darkSteel : mats.olive);
      fuse.position.y = 0.2;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 6), kMats.cloth);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 0.2, 1.48);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.20, 0.62), mats.glassBlue);
      canopy.position.set(0, 0.40, 0.55);
      const wings = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.72), kMats.cloth);
      wings.position.set(0, 0.22, 0.12);
      const tailWing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.42), mats.darkSteel);
      tailWing.position.set(0, 0.28, -0.98);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.48), kMats.banner);
      fin.position.set(0, 0.54, -0.98);
      [-0.65, 0.65].forEach(ex => {
        const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.55, 6), mats.darkSteel);
        eng.rotation.x = Math.PI / 2;
        eng.position.set(ex, 0.14, -0.02);
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.10, 6, 5), mats.jetGlow);
        glow.position.set(ex, 0.14, -0.34);
        bodyRoot.add(eng, glow);
      });
      bodyRoot.add(fuse, nose, canopy, wings, tailWing, fin);
      grp.userData.hpBar = createHpBar(1.5, 1.35);
      grp.add(grp.userData.hpBar);
    } else if (type === 'roket') {
      // Futuristik Mobile Rocket Artillery Launcher (Lv.6)
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.48, 2.05), mats.darkSteel);
      hull.position.y = 0.52;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.44, 0.72), kMats.cloth);
      cab.position.set(0, 0.90, 0.62);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.24, 0.08), mats.glassBlue);
      glass.position.set(0, 0.96, 0.98);
      const wRadius = 0.34;
      const wFL = createWheel(wRadius, 0.18); wFL.position.set(-0.72, wRadius, 0.66);
      const wFR = createWheel(wRadius, 0.18); wFR.position.set(0.72, wRadius, 0.66);
      const wBL = createWheel(wRadius, 0.18); wBL.position.set(-0.72, wRadius, -0.66);
      const wBR = createWheel(wRadius, 0.18); wBR.position.set(0.72, wRadius, -0.66);
      grp.add(wFL, wFR, wBL, wBR);
      siegeWheels = [wFL, wFR, wBL, wBR];

      // Angled twin rocket pod launcher
      weaponPivot.position.set(0, 0.92, -0.32);
      const pod = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.46, 1.26), mats.olive);
      pod.rotation.x = -0.38;
      weaponPivot.add(pod);
      [-0.28, 0.28].forEach(rx => {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.38, 6), mats.darkSteel);
        tube.rotation.x = Math.PI / 2 - 0.38;
        tube.position.set(rx, 0.12, 0.1);
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 6), mats.rocketRed);
        nose.rotation.x = Math.PI / 2 - 0.38;
        nose.position.set(rx, 0.38, 0.72);
        const ring = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.16), mats.plasmaCyan);
        ring.position.set(rx, 0.08, -0.35);
        weaponPivot.add(tube, nose, ring);
      });
      bodyRoot.add(hull, cab, glass, weaponPivot);
      grp.userData.hpBar = createHpBar(1.6, 2.35);
      grp.add(grp.userData.hpBar);
    } else if (type === 'pelontar' && weaponTier >= 5) {
      // Modern Battle Tank (replaces cannon/catapult at Lv.5+)
      const treadMat = mats.tireBlack;
      const hullMat = weaponTier >= 6 ? mats.darkSteel : mats.olive;
      const treadL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 2.15), treadMat);
      treadL.position.set(-0.68, 0.21, 0);
      const treadR = treadL.clone(); treadR.position.x = 0.68;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.48, 2.02), hullMat);
      hull.position.y = 0.48;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.10, 1.88), kMats.cloth);
      stripe.position.y = 0.56;
      const turret = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.42, 1.06), kMats.cloth);
      turret.position.set(0, 0.90, -0.06);
      const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.10, 6), mats.darkSteel);
      hatch.position.set(0, 1.15, -0.08);
      weaponPivot.position.set(0, 0.94, 0.42);
      const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.55, 6), weaponTier >= 6 ? mats.plasmaCyan : mats.darkSteel);
      gun.rotation.x = Math.PI / 2;
      gun.position.z = 0.72;
      weaponPivot.add(gun);
      bodyRoot.add(treadL, treadR, hull, stripe, turret, hatch, weaponPivot);
      grp.userData.hpBar = createHpBar(1.6, 2.05);
      grp.add(grp.userData.hpBar);
    } else if (type === 'pelontar' && weaponTier === 4) {
      // Colonial Iron Cannon (replaces catapult at Lv.4)
      const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.30, 1.38), mats.teakDark);
      carriage.position.y = 0.50;
      const wRadius = 0.44;
      const wL = createWheel(wRadius, 0.15); wL.position.set(-0.60, wRadius, 0.12);
      const wR = createWheel(wRadius, 0.15); wR.position.set(0.60, wRadius, 0.12);
      grp.add(wL, wR);
      siegeWheels = [wL, wR];
      weaponPivot.position.set(0, 0.76, 0.1);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.25, 1.65, 8), mats.darkSteel);
      barrel.rotation.x = Math.PI / 2.08;
      barrel.position.set(0, 0.08, 0.42);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 8), kMats.trim);
      band.rotation.x = Math.PI / 2.08;
      band.position.set(0, 0.06, 0.05);
      weaponPivot.add(barrel, band);
      bodyRoot.add(carriage, weaponPivot);
      grp.userData.hpBar = createHpBar(1.4, 1.95);
      grp.add(grp.userData.hpBar);
    } else if (type === 'pelontar') {
      // Armored Royal Tank / Pelontar Batu Nusantara (Lv.1-3)
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.58, 1.92), mats.teakDark);
      chassis.position.y = 0.68;
      const armorPlates = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.24, 1.72), isPlayer ? mats.gold : mats.andesite);
      armorPlates.position.y = 0.86;
      const prow = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.65, 4), isPlayer ? mats.iron : mats.andesiteDark);
      prow.rotation.x = Math.PI / 2;
      prow.rotation.y = Math.PI / 4;
      prow.position.set(0, 0.58, 1.24);
      const frontDeck = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.32, 0.65), mats.terracotta);
      frontDeck.position.set(0, 1.08, 0.32);

      // 4 rotating spoked wheels reaching y=0.0 grounded
      const wRadius = 0.42;
      const wFL = createWheel(wRadius, 0.18); wFL.position.set(-0.78, wRadius, 0.62);
      const wFR = createWheel(wRadius, 0.18); wFR.position.set(0.78, wRadius, 0.62);
      const wBL = createWheel(wRadius, 0.18); wBL.position.set(-0.78, wRadius, -0.62);
      const wBR = createWheel(wRadius, 0.18); wBR.position.set(0.78, wRadius, -0.62);
      grp.add(wFL, wFR, wBL, wBR);
      siegeWheels = [wFL, wFR, wBL, wBR];

      // Side A-frames
      [-0.58, 0.58].forEach(fx => {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.20), mats.teakLight);
        frame.position.set(fx, 1.32, 0.05);
        bodyRoot.add(frame);
      });

      // Articulated swinging catapult arm / heavy bronze mortar
      weaponPivot.position.set(0, 1.48, 0.05);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 1.85), mats.teakLight);
      arm.position.set(0, 0.08, -0.45);
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.24, 8), mats.goldBright);
      bucket.position.set(0, 0.22, -1.25);
      const ammo = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mats.andesiteDark);
      ammo.position.set(0, 0.36, -1.25);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.1, 8), mats.iron);
      barrel.rotation.x = Math.PI / 2.25;
      barrel.position.set(0, 0.14, 0.65);
      weaponPivot.add(arm, bucket, ammo, barrel);

      // Royal fluttering flag at rear
      const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.45, 5), mats.gold);
      fPole.position.set(-0.55, 1.65, -0.82);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.38), kMats.banner);
      flag.position.set(-0.28, 2.15, -0.82);

      bodyRoot.add(chassis, armorPlates, prow, frontDeck, weaponPivot, fPole, flag);
      grp.userData.hpBar = createHpBar(1.6, 2.68);
      grp.add(grp.userData.hpBar);
    } else if (type === 'kavaleri' && weaponTier >= 5) {
      // Combat Motorcycle / Motor Tempur (replaces horse at Lv.5+!)
      const wRad = 0.30;
      const wF = createWheel(wRad, 0.14); wF.position.set(0, wRad, 0.58);
      const wB = createWheel(wRad, 0.14); wB.position.set(0, wRad, -0.58);
      grp.add(wF, wB);
      siegeWheels = [wF, wB];

      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.30, 1.15), mats.darkSteel);
      frame.position.set(0, 0.44, 0);
      const tank = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.55), kMats.cloth);
      tank.position.set(0, 0.64, 0.15);
      const headLight = new THREE.Mesh(new THREE.SphereGeometry(0.10, 6, 5), weaponTier >= 6 ? mats.jetGlow : mats.goldBright);
      headLight.position.set(0, 0.66, 0.66);
      const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.06), mats.darkSteel);
      handleBar.position.set(0, 0.78, 0.38);

      const rider = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.24), kMats.cloth);
      rider.position.set(0, 0.90, -0.08);
      rider.rotation.x = 0.35;
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), weaponTier >= 6 ? mats.plasmaCyan : mats.olive);
      helm.position.set(0, 1.24, 0.04);
      weaponPivot.position.set(0.22, 0.92, 0.12);
      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.62), mats.darkSteel);
      gun.position.z = 0.30;
      weaponPivot.add(gun);

      bodyRoot.add(frame, tank, headLight, handleBar, rider, helm, weaponPivot);
      grp.userData.hpBar = createHpBar(1.0, 1.85);
      grp.add(grp.userData.hpBar);
    } else if (type === 'kavaleri') {
      const horseMat = isPlayer ? mats.horse : mats.horseEnemy;
      const horseLegMat = isPlayer ? mats.teakDark : mats.andesiteDark;
      const hipY = 0.50;

      const fl = createHorseLeg(horseLegMat, -0.17, hipY, 0.34, isPlayer);
      const fr = createHorseLeg(horseLegMat, 0.17, hipY, 0.34, isPlayer);
      const bl = createHorseLeg(horseLegMat, -0.17, hipY, -0.34, isPlayer);
      const br = createHorseLeg(horseLegMat, 0.17, hipY, -0.34, isPlayer);
      grp.add(fl, fr, bl, br);

      const horseBodyGroup = new THREE.Group();
      horseBodyGroup.position.y = 0.66;
      const horseBody = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.42, 0.98), horseMat);
      horseBody.castShadow = true;
      const saddleCloth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.60), bodyMat);
      saddleCloth.position.y = 0.14;
      const saddleTrim = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.62), trimMat);
      saddleTrim.position.y = 0.03;
      const horseNeck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.34), horseMat);
      horseNeck.position.set(0, 0.30, 0.44);
      horseNeck.rotation.x = 0.38;
      const horseHead = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.38), horseMat);
      horseHead.position.set(0, 0.46, 0.66);
      const horseTail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.38, 0.09), mats.teakDark);
      horseTail.position.set(0, 0.0, -0.54);
      horseTail.rotation.x = 0.35;
      horseBodyGroup.add(horseBody, saddleCloth, saddleTrim, horseNeck, horseHead, horseTail);

      if (isPlayer) {
        // Golden royal horse chest & forehead armor (barding mewah!)
        const chestBarding = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.26, 0.22), mats.goldBright);
        chestBarding.position.set(0, 0.06, 0.46);
        const chanfron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.26), mats.goldBright);
        chanfron.position.set(0, 0.56, 0.68);
        horseBodyGroup.add(chestBarding, chanfron);
      }

      const riderTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.23, 0.55, 6), bodyMat);
      riderTorso.position.y = 0.52;
      riderTorso.castShadow = true;
      const sash = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.40), trimMat);
      sash.position.y = 0.34;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 6), mats.skin);
      head.position.y = 0.90;
      const helm = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.26, 6), trimMat);
      helm.position.y = 1.08;
      horseBodyGroup.add(riderTorso, sash, head, helm);

      if (isPlayer) {
        const cuirass = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.28), mats.gold);
        cuirass.position.set(0, 0.54, 0.08);
        const pL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), mats.goldBright);
        pL.position.set(-0.24, 0.72, 0);
        const pR = pL.clone(); pR.position.x = 0.24;
        const plume = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 5), kMats.cloth);
        plume.position.set(0, 1.24, -0.06);
        plume.rotation.x = -0.35;
        const cape = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.05), kMats.banner);
        cape.position.set(0, 0.52, -0.22);
        cape.rotation.x = 0.22;
        horseBodyGroup.add(cuirass, pL, pR, plume, cape);
      }

      weaponPivot.position.set(0.29, 0.62, 0.1);
      const lance = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.92, 5), mats.teakDark);
      lance.rotation.x = Math.PI / 2;
      lance.position.z = 0.65;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.38, 4), wpnMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 1.65;
      tip.userData.isWeaponBlade = true;
      const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.36), kMats.banner);
      pennant.rotation.y = Math.PI / 2;
      pennant.position.set(0, -0.14, 1.25);
      weaponPivot.add(lance, tip, pennant);
      horseBodyGroup.add(weaponPivot);

      bodyRoot.add(horseBodyGroup);
      horseParts = { fl, fr, bl, br, bodyGroup: horseBodyGroup, tail: horseTail };

      grp.userData.hpBar = createHpBar(1.05, 2.28);
      grp.add(grp.userData.hpBar);
    } else {
      // Grounded humanoid with articulated hip-pivoted legs
      const isRoyal = isPlayer && type !== 'pekerja';
      const hipY = 0.44;
      const legL = createHumanoidLeg(pantsMat, -0.11, hipY, isRoyal);
      const legR = createHumanoidLeg(pantsMat, 0.11, hipY, isRoyal);
      grp.add(legL, legR);

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.245, 0.60, 6), bodyMat);
      torso.position.y = 0.74;
      torso.castShadow = true;
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.10, 0.39), trimMat);
      belt.position.y = 0.50;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 7, 6), mats.skin);
      head.position.y = 1.20;
      bodyRoot.add(torso, belt, head);

      // Luxurious royal gold armor plates for player soldiers!
      if (isRoyal) {
        const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.29), mats.gold);
        chestPlate.position.set(0, 0.78, 0.08);
        const pauldronL = new THREE.Mesh(new THREE.SphereGeometry(0.135, 6, 5), mats.goldBright);
        pauldronL.position.set(-0.25, 0.96, 0);
        const pauldronR = pauldronL.clone();
        pauldronR.position.x = 0.25;
        const cape = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.045), kMats.banner);
        cape.position.set(0, 0.68, -0.22);
        cape.rotation.x = 0.14;
        const sunBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), mats.goldBright);
        sunBoss.position.set(0, 0.79, 0.24);
        bodyRoot.add(chestPlate, pauldronL, pauldronR, cape, sunBoss);
      }

      const armL = new THREE.Group();
      armL.position.set(-0.25, 0.96, 0);
      const armLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.38, 0.11), isRoyal ? mats.gold : bodyMat);
      armLMesh.position.y = -0.18;
      armL.add(armLMesh);
      bodyRoot.add(armL);

      weaponPivot.position.set(0.28, 0.96, 0.08);
      bodyRoot.add(weaponPivot);

      if (type === 'pekerja') {
        const hat = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.20, 8), mats.straw);
        hat.position.y = 1.36;
        const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 4, 8), kMats.cloth);
        ribbon.rotation.x = Math.PI / 2;
        ribbon.position.y = 1.29;
        bodyRoot.add(hat, ribbon);

        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.70, 5), mats.teakDark);
        handle.rotation.x = Math.PI / 2.4;
        handle.position.z = 0.25;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), wpnMat);
        blade.position.set(0, 0.12, 0.52);
        blade.userData.isWeaponBlade = true;
        weaponPivot.add(handle, blade);

        const bundle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), mats.gold);
        bundle.position.set(0, 0.88, -0.27);
        bundle.visible = false;
        bundle.name = 'carryBundle';
        bodyRoot.add(bundle);
      } else if ((type === 'tombak' || type === 'pemanah') && weaponTier >= 4) {
        // Modern Tactical Rifleman / Sniper (Lv.4-6!)
        const helm = new THREE.Mesh(new THREE.SphereGeometry(0.185, 6, 5), weaponTier >= 6 ? mats.darkSteel : mats.olive);
        helm.position.set(0, 1.32, 0);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.14), weaponTier >= 6 ? mats.plasmaCyan : mats.glassBlue);
        visor.position.set(0, 1.26, 0.12);
        const vest = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.42, 0.28), weaponTier >= 5 ? mats.olive : kMats.cloth);
        vest.position.set(0, 0.78, 0.04);
        bodyRoot.add(helm, visor, vest);

        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.32), mats.teakDark);
        stock.position.set(0, 0.02, 0.18);
        const barrelLen = type === 'pemanah' ? 0.92 : 0.72;
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, barrelLen, 5), weaponTier >= 6 ? mats.plasmaCyan : mats.darkSteel);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0.04, 0.42 + barrelLen * 0.3);
        barrel.userData.isWeaponBlade = true;
        weaponPivot.add(stock, barrel);
      } else if (type === 'tombak') {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.042, 4, 8), trimMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = 1.27;
        const crest = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 5), isRoyal ? mats.goldBright : bodyMat);
        crest.position.set(0, 1.44, -0.04);
        bodyRoot.add(band, crest);

        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.42), kMats.cloth);
        shield.position.set(-0.08, -0.18, 0.15);
        const shieldRim = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.20, 0.20), trimMat);
        shieldRim.position.set(-0.08, -0.18, 0.15);
        armL.add(shield, shieldRim);

        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.54, 5), mats.teakDark);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.z = 0.42;
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.38, 4), wpnMat);
        blade.rotation.x = Math.PI / 2;
        blade.position.z = 1.28;
        blade.userData.isWeaponBlade = true;
        weaponPivot.add(shaft, blade);
      } else if (type === 'pemanah') {
        const helm = new THREE.Mesh(new THREE.ConeGeometry(0.195, 0.26, 6), isRoyal ? mats.gold : kMats.cloth);
        helm.position.y = 1.38;
        const plume = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4), kMats.cloth);
        plume.position.set(0, 1.48, -0.08);
        plume.visible = isRoyal;
        const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.42, 5), mats.teakDark);
        quiver.position.set(0.12, 0.85, -0.24);
        quiver.rotation.z = 0.28;
        bodyRoot.add(helm, plume, quiver);

        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.032, 5, 10, Math.PI), isRoyal ? mats.gold : mats.teakLight);
        bow.rotation.z = -Math.PI / 2;
        bow.rotation.y = Math.PI / 2;
        bow.position.z = 0.25;
        const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.18, 4), wpnMat);
        arrowTip.rotation.x = Math.PI / 2;
        arrowTip.position.z = 0.48;
        arrowTip.userData.isWeaponBlade = true;
        weaponPivot.add(bow, arrowTip);
      }

      humanParts = { legL, legR, armL, bodyRoot };
      grp.userData.hpBar = createHpBar(0.75, 1.85);
      grp.add(grp.userData.hpBar);
    }

    const ringScale = (type === 'kapal_perang') ? 2.4 : (type === 'perahu_ikan' || type === 'pelontar' || type === 'roket' || type === 'pesawat') ? 1.85 : 1.0;
    const teamRingGeo = new THREE.RingGeometry(0.34 * ringScale, 0.42 * ringScale, 20);
    teamRingGeo.rotateX(-Math.PI / 2);
    const teamRing = new THREE.Mesh(
      teamRingGeo,
      new THREE.MeshBasicMaterial({
        color: isPlayer ? (type === 'pekerja' || type === 'perahu_ikan' ? 0xF5D063 : kMats.ring) : kMats.ring,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isWaterUnit ? 0.34 : 0.48,
        depthWrite: false
      })
    );
    teamRing.position.y = isWaterUnit ? 0.02 : 0.04;
    grp.add(teamRing);

    const selGeo = new THREE.RingGeometry(0.47 * ringScale, 0.60 * ringScale, 22);
    selGeo.rotateX(-Math.PI / 2);
    const selRing = new THREE.Mesh(
      selGeo,
      new THREE.MeshBasicMaterial({
        color: isPlayer ? P.goldBright : 0x73A4FF,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.94
      })
    );
    selRing.position.y = isWaterUnit ? 0.05 : 0.07;
    selRing.visible = false;
    grp.add(selRing);

    grp.userData.selRing = selRing;
    grp.userData.weaponPivot = weaponPivot;
    grp.userData.humanParts = humanParts;
    grp.userData.horseParts = horseParts;
    grp.userData.siegeWheels = siegeWheels;
    grp.userData.isWaterUnit = isWaterUnit;
    grp.userData.unitType = type;
    grp.userData.owner = owner;
    return grp;
  }

  function updateUnitWeaponTier(unitMesh, tier) {
    const newMat = getWeaponMaterial(tier);
    unitMesh.traverse(child => {
      if (child.userData && child.userData.isWeaponBlade) {
        child.material = newMat;
      }
    });
  }

  return {
    mats,
    createBuildingMesh,
    createUnitMesh,
    createBridgeMesh,
    createFishSpotMesh,
    updateUnitWeaponTier,
    getWallMaterial,
    getWeaponMaterial
  };
})();
