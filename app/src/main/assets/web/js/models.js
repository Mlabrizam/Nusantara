window.KON = window.KON || {};

/**
 * Generator model 3D low-poly semi-realistis khas Nusantara:
 * - Palet: terakota bata kuno, kayu jati gelap, batu andesit, hijau lumut, emas kusam/perunggu
 * - Upgrade visual Lv.1 -> Lv.3:
 *   Tembok/Gerbang/Menara: Kayu -> Bata Merah -> Andesit
 *   Senjata: Perunggu -> Besi -> Pamor
 *   Istana/Bale: Skala + ornamen + aura emas
 */
KON.Models = (function () {
  const P = KON.CONFIG.PALETTE;

  // Shared materials for lightweight mobile PBR
  const mats = {
    terracotta: new THREE.MeshStandardMaterial({ color: P.terracotta, roughness: 0.78, metalness: 0.04, flatShading: true }),
    terracottaBright: new THREE.MeshStandardMaterial({ color: P.terracottaBright, roughness: 0.72, metalness: 0.05, flatShading: true }),
    teak: new THREE.MeshStandardMaterial({ color: P.teak, roughness: 0.82, metalness: 0.02, flatShading: true }),
    teakDark: new THREE.MeshStandardMaterial({ color: P.teakDark, roughness: 0.86, flatShading: true }),
    teakLight: new THREE.MeshStandardMaterial({ color: P.teakLight, roughness: 0.78, flatShading: true }),
    andesite: new THREE.MeshStandardMaterial({ color: P.andesite, roughness: 0.84, metalness: 0.08, flatShading: true }),
    andesiteDark: new THREE.MeshStandardMaterial({ color: P.andesiteDark, roughness: 0.88, metalness: 0.08, flatShading: true }),
    gold: new THREE.MeshStandardMaterial({ color: P.gold, roughness: 0.32, metalness: 0.78, flatShading: true }),
    bronze: new THREE.MeshStandardMaterial({ color: P.bronze, roughness: 0.42, metalness: 0.72, flatShading: true }),
    iron: new THREE.MeshStandardMaterial({ color: P.iron, roughness: 0.34, metalness: 0.84, flatShading: true }),
    pamor: new THREE.MeshStandardMaterial({ color: P.pamor, roughness: 0.2, metalness: 0.92, emissive: 0x2A3B48, emissiveIntensity: 0.45, flatShading: true }),
    skin: new THREE.MeshStandardMaterial({ color: P.skin, roughness: 0.76, flatShading: true }),
    clothPlayer: new THREE.MeshStandardMaterial({ color: P.clothPlayer, roughness: 0.85, flatShading: true }),
    clothWorker: new THREE.MeshStandardMaterial({ color: P.clothWorker, roughness: 0.88, flatShading: true }),
    clothEnemy: new THREE.MeshStandardMaterial({ color: P.clothEnemy, roughness: 0.85, flatShading: true }),
    bannerPlayer: new THREE.MeshStandardMaterial({ color: P.playerBanner, roughness: 0.75, side: THREE.DoubleSide }),
    bannerEnemy: new THREE.MeshStandardMaterial({ color: P.enemyBanner, roughness: 0.75, side: THREE.DoubleSide }),
    horse: new THREE.MeshStandardMaterial({ color: 0x5A3D2B, roughness: 0.78, flatShading: true }),
    straw: new THREE.MeshStandardMaterial({ color: 0xB89756, roughness: 0.92, flatShading: true }),
    flame: new THREE.MeshBasicMaterial({ color: 0xFFB347 })
  };

  function getWallMaterial(tier) {
    if (tier === 2) return mats.terracotta;
    if (tier === 3) return mats.andesite;
    return mats.teakLight;
  }

  function getWeaponMaterial(tier) {
    if (tier === 2) return mats.iron;
    if (tier === 3) return mats.pamor;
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

  function createBuildingMesh(type, owner, tier) {
    const grp = new THREE.Group();
    const isPlayer = owner === KON.CONFIG.PLAYER_ID;
    const wallMat = isPlayer ? getWallMaterial(tier || 1) : mats.andesiteDark;
    const bannerMat = isPlayer ? mats.bannerPlayer : mats.bannerEnemy;
    const torches = [];

    if (type === 'pendopo') {
      // Layered Majapahit / Joglo Royal Pendopo
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.45, 3.4), tier >= 3 ? mats.andesite : mats.terracotta);
      plinth.position.y = 0.225;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      grp.add(plinth);

      // Step front
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 0.65), mats.andesite);
      step.position.set(0, 0.11, 1.85);
      grp.add(step);

      // Carved teak pillars
      const pOffsets = [-1.2, 1.2];
      pOffsets.forEach(px => {
        pOffsets.forEach(pz => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.5, 6), mats.teakDark);
          col.position.set(px, 1.2, pz);
          col.castShadow = true;
          grp.add(col);
        });
      });

      // Inner hall core
      const core = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.25, 1.9), tier >= 2 ? mats.terracotta : mats.teakLight);
      core.position.y = 1.07;
      core.castShadow = true;
      grp.add(core);

      // Lower Joglo roof
      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(2.75, 1.05, 4), mats.terracottaBright);
      roof1.rotation.y = Math.PI / 4;
      roof1.position.y = 2.15;
      roof1.castShadow = true;
      grp.add(roof1);

      // Upper Tajug tier roof
      const roof2 = new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.15, 4), mats.terracotta);
      roof2.rotation.y = Math.PI / 4;
      roof2.position.y = 3.05;
      roof2.castShadow = true;
      grp.add(roof2);

      // Golden Surya finial
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.gold);
      finial.position.y = 3.85;
      finial.name = 'finial';
      grp.add(finial);

      // Banner poles
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.8, 5), mats.teakDark);
      pole.position.set(-1.55, 1.6, 1.55);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.95), bannerMat);
      flag.position.set(-1.22, 2.45, 1.55);
      flag.name = 'banner';
      grp.add(pole, flag);

      // Aura ring visible especially at Lv.2+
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
      const trim = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mats.gold);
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
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.16), mats.gold);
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
    } else if (type === 'menara') {
      const heightBoost = tier === 3 ? 0.5 : tier === 2 ? 0.25 : 0;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.35, 1.55), wallMat);
      plinth.position.y = 0.175;
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.72, 2.4 + heightBoost, 4),
        wallMat
      );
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

      // Battlement / coping detail on brick & andesite tiers
      if (tier >= 2) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.18, 0.72), tier === 3 ? mats.gold : mats.terracottaBright);
        cap.position.y = h + 0.08;
        grp.add(cap);
      } else {
        // Bamboo/teak palisade spikes
        for (let sx = -0.7; sx <= 0.71; sx += 0.35) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.35, 5), mats.teakLight);
          spike.position.set(sx, h + 0.16, 0);
          grp.add(spike);
        }
      }
      grp.userData.hpBar = createHpBar(1.4, h + 0.65);
      grp.add(grp.userData.hpBar);
    } else if (type === 'gerbang') {
      // Iconic Candi Bentar split gate!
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

      const archBeam = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.32), mats.gold);
      archBeam.position.set(0, h - 0.18, 0);

      grp.add(leftTower, rightTower, leftCap, rightCap, archBeam);

      const t1 = createTorch(-0.62, 1.3, 0.52);
      const t2 = createTorch(0.62, 1.3, 0.52);
      grp.add(t1, t2);
      torches.push(t1, t2);

      grp.userData.hpBar = createHpBar(1.6, h + 1.0);
      grp.add(grp.userData.hpBar);
    }

    // Selection ring (hidden unless selected)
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

  function createUnitMesh(type, owner, weaponTier) {
    const grp = new THREE.Group();
    const isPlayer = owner === KON.CONFIG.PLAYER_ID;
    const bodyMat = isPlayer
      ? (type === 'pekerja' ? mats.clothWorker : mats.clothPlayer)
      : mats.clothEnemy;
    const wpnMat = isPlayer ? getWeaponMaterial(weaponTier || 1) : mats.iron;

    // Articulated weapon pivot for 3-phase melee animation
    const weaponPivot = new THREE.Group();
    weaponPivot.position.set(0.28, 0.95, 0.1);

    if (type === 'kavaleri') {
      // Stylized low-poly Nusantara warhorse
      const horseBody = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.96), mats.horse);
      horseBody.position.y = 0.62;
      horseBody.castShadow = true;
      const horseNeck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.34), mats.horse);
      horseNeck.position.set(0, 0.92, 0.42);
      horseNeck.rotation.x = 0.35;
      const horseHead = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.38), mats.horse);
      horseHead.position.set(0, 1.08, 0.64);
      const legGeo = new THREE.BoxGeometry(0.11, 0.44, 0.11);
      [[-0.16, 0.32], [0.16, 0.32], [-0.16, -0.32], [0.16, -0.32]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(legGeo, mats.teakDark);
        leg.position.set(lx, 0.22, lz);
        grp.add(leg);
      });
      grp.add(horseBody, horseNeck, horseHead);

      // Rider
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.56, 6), bodyMat);
      torso.position.y = 1.1;
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 6), mats.skin);
      head.position.y = 1.5;
      const helm = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.22, 6), isPlayer ? mats.gold : mats.andesiteDark);
      helm.position.y = 1.66;
      grp.add(torso, head, helm);

      weaponPivot.position.set(0.28, 1.25, 0.1);
      const lance = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.8, 5), mats.teakDark);
      lance.rotation.x = Math.PI / 2;
      lance.position.z = 0.65;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.32, 4), wpnMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 1.6;
      tip.userData.isWeaponBlade = true;
      weaponPivot.add(lance, tip);
      grp.add(weaponPivot);

      grp.userData.hpBar = createHpBar(1.0, 2.05);
      grp.add(grp.userData.hpBar);
    } else {
      // Humanoid body
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.68, 6), bodyMat);
      torso.position.y = 0.58;
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 7, 6), mats.skin);
      head.position.y = 1.08;
      grp.add(torso, head);

      if (type === 'pekerja') {
        // Traditional bamboo caping hat
        const hat = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.2, 8), mats.straw);
        hat.position.y = 1.24;
        grp.add(hat);

        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.68, 5), mats.teakDark);
        handle.rotation.x = Math.PI / 2.4;
        handle.position.z = 0.25;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), wpnMat);
        blade.position.set(0, 0.12, 0.52);
        blade.userData.isWeaponBlade = true;
        weaponPivot.add(handle, blade);

        // Resource bundle (visible when returning)
        const bundle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), mats.gold);
        bundle.position.set(0, 0.85, -0.26);
        bundle.visible = false;
        bundle.name = 'carryBundle';
        grp.add(bundle);
      } else if (type === 'tombak') {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.032, 4, 8), isPlayer ? mats.gold : mats.andesiteDark);
        band.rotation.x = Math.PI / 2;
        band.position.y = 1.15;
        grp.add(band);

        // Shield
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.36), isPlayer ? mats.terracotta : mats.andesiteDark);
        shield.position.set(-0.28, 0.72, 0.15);
        grp.add(shield);

        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.45, 5), mats.teakDark);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.z = 0.4;
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 4), wpnMat);
        blade.rotation.x = Math.PI / 2;
        blade.position.z = 1.22;
        blade.userData.isWeaponBlade = true;
        weaponPivot.add(shaft, blade);
      } else if (type === 'pemanah') {
        const hood = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.24, 6), isPlayer ? mats.terracottaBright : mats.clothEnemy);
        hood.position.y = 1.25;
        grp.add(hood);

        // Curved bow
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 5, 10, Math.PI), mats.teakLight);
        bow.rotation.z = -Math.PI / 2;
        bow.rotation.y = Math.PI / 2;
        bow.position.z = 0.25;
        const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 4), wpnMat);
        arrowTip.rotation.x = Math.PI / 2;
        arrowTip.position.z = 0.48;
        arrowTip.userData.isWeaponBlade = true;
        weaponPivot.add(bow, arrowTip);
      }
      grp.add(weaponPivot);

      grp.userData.hpBar = createHpBar(0.75, 1.62);
      grp.add(grp.userData.hpBar);
    }

    // Selection ring
    const selGeo = new THREE.RingGeometry(0.46, 0.58, 18);
    selGeo.rotateX(-Math.PI / 2);
    const selRing = new THREE.Mesh(
      selGeo,
      new THREE.MeshBasicMaterial({
        color: isPlayer ? P.goldBright : 0xD95745,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9
      })
    );
    selRing.position.y = 0.08;
    selRing.visible = false;
    grp.add(selRing);

    grp.userData.selRing = selRing;
    grp.userData.weaponPivot = weaponPivot;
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
    updateUnitWeaponTier,
    getWallMaterial,
    getWeaponMaterial
  };
})();
