window.KON = window.KON || {};

/**
 * Sistem Efek Perang & Object Pooling:
 * - Panah parabola + trail tipis + menancap sesaat di tanah/target
 * - Bola meriam / batu pelontar parabola dengan asap & ledakan impact
 * - Busur tebasan senjata jarak dekat
 * - Partikel debu/percikan/cipratan air (berubah sesuai hujan/sungai)
 * - Flash singkat & screen shake halus
 * Menyediakan fungsi publik spawnCombatEffect(type, startPos, endPos)
 */
KON.FX = (function () {
  let scene = null;
  let flashLight = null;
  let flashTimer = 0;
  let shakeIntensity = 0;

  const arrowPool = [];
  const boulderPool = [];
  const slashPool = [];
  const particlePool = [];
  const ringPool = [];

  const tmpVec = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const ARROW_COUNT = 36;
  const BOULDER_COUNT = 16;
  const SLASH_COUNT = 18;
  const PARTICLE_COUNT = 110;
  const RING_COUNT = 16;

  function init(targetScene) {
    scene = targetScene;

    flashLight = new THREE.PointLight(0xFFD080, 0, 14);
    flashLight.position.set(0, -20, 0);
    scene.add(flashLight);

    // 1. Arrow pool
    const shaftGeo = new THREE.CylinderGeometry(0.025, 0.032, 0.95, 5);
    shaftGeo.rotateX(Math.PI / 2);
    const tipGeo = new THREE.ConeGeometry(0.05, 0.18, 4);
    tipGeo.rotateX(Math.PI / 2);
    const fletchGeo = new THREE.BoxGeometry(0.14, 0.015, 0.22);

    const shaftMat = new THREE.MeshStandardMaterial({ color: 0x4A3120, roughness: 0.85 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xCBD5DD, metalness: 0.8, roughness: 0.25 });
    const fletchMat = new THREE.MeshStandardMaterial({ color: 0xD8C5A0, roughness: 0.9 });

    for (let i = 0; i < ARROW_COUNT; i++) {
      const grp = new THREE.Group();
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.z = 0.5;
      const fletch = new THREE.Mesh(fletchGeo, fletchMat);
      fletch.position.z = -0.36;
      grp.add(shaft, tip, fletch);
      grp.visible = false;
      scene.add(grp);

      const trailGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3()
      ]);
      const trailMat = new THREE.LineBasicMaterial({
        color: 0xFFE4B5,
        transparent: true,
        opacity: 0.65
      });
      const trail = new THREE.Line(trailGeo, trailMat);
      trail.visible = false;
      scene.add(trail);

      arrowPool.push({
        active: false,
        stuck: false,
        mesh: grp,
        trail,
        start: new THREE.Vector3(),
        end: new THREE.Vector3(),
        prevPos: new THREE.Vector3(),
        curPos: new THREE.Vector3(),
        t: 0,
        duration: 0.45,
        arcHeight: 2.2,
        stuckTimer: 0
      });
    }

    // 2. Heavy Boulder / Flaming Cannonball pool (for Tank Pelontar & Kapal Perang)
    const boulderGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const boulderMat = new THREE.MeshStandardMaterial({
      color: 0x3D3935,
      emissive: 0xCC4A16,
      emissiveIntensity: 0.85,
      roughness: 0.65,
      flatShading: true
    });
    const glowGeo = new THREE.SphereGeometry(0.36, 7, 6);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xFF9F38,
      transparent: true,
      opacity: 0.35
    });
    for (let i = 0; i < BOULDER_COUNT; i++) {
      const grp = new THREE.Group();
      const rock = new THREE.Mesh(boulderGeo, boulderMat);
      const glow = new THREE.Mesh(glowGeo, glowMat);
      grp.add(rock, glow);
      grp.visible = false;
      scene.add(grp);

      boulderPool.push({
        active: false,
        mesh: grp,
        start: new THREE.Vector3(),
        end: new THREE.Vector3(),
        curPos: new THREE.Vector3(),
        t: 0,
        duration: 0.72,
        arcHeight: 5.5,
        smokeTimer: 0
      });
    }

    // 3. Melee slash arc pool
    const slashGeo = new THREE.RingGeometry(0.55, 0.98, 12, 1, -Math.PI * 0.42, Math.PI * 0.84);
    slashGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < SLASH_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xFFE2A8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(slashGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      slashPool.push({ active: false, mesh, mat, t: 0, duration: 0.22 });
    }

    // 4. Particle pool
    const pGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xCBB18B,
        transparent: true,
        opacity: 0.9
      });
      const mesh = new THREE.Mesh(pGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      particlePool.push({
        active: false,
        mesh,
        mat,
        vel: new THREE.Vector3(),
        t: 0,
        duration: 0.5,
        gravity: 9.8
      });
    }

    // 5. Ground ring pool
    const ringGeo = new THREE.RingGeometry(0.35, 0.55, 18);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < RING_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xDFBA59,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      ringPool.push({ active: false, mesh, mat, t: 0, duration: 0.45, maxScale: 3.2 });
    }
  }

  function addShake(amount) {
    shakeIntensity = Math.min(0.55, Math.max(shakeIntensity, amount));
  }

  function triggerFlash(pos, colorHex, intensity) {
    if (!flashLight) return;
    flashLight.position.set(pos.x, (pos.y || 0) + 1.1, pos.z);
    flashLight.color.setHex(colorHex || 0xFFD080);
    flashLight.intensity = intensity || 4.2;
    flashTimer = 0.11;
  }

  function spawnParticles(pos, count, colorHex, speed, gravity, scale) {
    let spawned = 0;
    for (let i = 0; i < particlePool.length && spawned < count; i++) {
      const p = particlePool[i];
      if (!p.active) {
        p.active = true;
        p.t = 0;
        p.duration = 0.28 + Math.random() * 0.36;
        p.gravity = gravity;
        p.mat.color.setHex(colorHex);
        p.mat.opacity = 0.92;
        p.mesh.position.set(
          pos.x + (Math.random() - 0.5) * 0.42,
          (pos.y || 0.2) + Math.random() * 0.28,
          pos.z + (Math.random() - 0.5) * 0.42
        );
        const s = (scale || 1) * (0.65 + Math.random() * 0.75);
        p.mesh.scale.set(s, s, s);
        const angle = Math.random() * Math.PI * 2;
        const spd = (0.4 + Math.random() * 0.85) * speed;
        p.vel.set(Math.cos(angle) * spd, (0.6 + Math.random() * 0.95) * speed * 0.9, Math.sin(angle) * spd);
        p.mesh.visible = true;
        spawned++;
      }
    }
  }

  function spawnRing(pos, colorHex, maxScale, duration) {
    for (let i = 0; i < ringPool.length; i++) {
      const r = ringPool[i];
      if (!r.active) {
        r.active = true;
        r.t = 0;
        r.duration = duration || 0.4;
        r.maxScale = maxScale || 2.8;
        r.mat.color.setHex(colorHex);
        r.mat.opacity = 0.85;
        r.mesh.position.set(pos.x, 0.14, pos.z);
        r.mesh.scale.set(0.5, 0.5, 0.5);
        r.mesh.visible = true;
        return;
      }
    }
  }

  function spawnCombatEffect(type, startPos, endPos) {
    if (!scene) return;
    const isRain = KON.State.data.env.weather === 'hujan';
    const s = startPos || { x: 0, y: 0.8, z: 0 };
    const e = endPos || s;

    if (type === 'arrow') {
      for (let i = 0; i < arrowPool.length; i++) {
        const a = arrowPool[i];
        if (!a.active) {
          a.active = true;
          a.stuck = false;
          a.t = 0;
          a.stuckTimer = 0;
          a.start.set(s.x, s.y !== undefined ? s.y : 1.3, s.z);
          a.end.set(e.x, e.y !== undefined ? e.y : 0.35, e.z);
          a.prevPos.copy(a.start);
          a.curPos.copy(a.start);
          const dist = a.start.distanceTo(a.end);
          a.duration = Math.max(0.24, Math.min(0.68, dist * 0.048));
          a.arcHeight = Math.max(1.2, Math.min(4.6, dist * 0.26));
          a.mesh.position.copy(a.start);
          a.mesh.visible = true;
          a.trail.visible = true;
          a.trail.material.opacity = 0.65;
          return;
        }
      }
    } else if (type === 'boulder' || type === 'rocket' || type === 'bomb') {
      for (let i = 0; i < boulderPool.length; i++) {
        const b = boulderPool[i];
        if (!b.active) {
          b.active = true;
          b.kind = type;
          b.t = 0;
          b.smokeTimer = 0;
          b.start.set(s.x, s.y !== undefined ? s.y : (type === 'bomb' ? 6.0 : 1.6), s.z);
          b.end.set(e.x, e.y !== undefined ? e.y : 0.4, e.z);
          b.curPos.copy(b.start);
          const dist = b.start.distanceTo(b.end);
          if (type === 'bomb') {
            b.duration = 0.52;
            b.arcHeight = 0.2;
          } else if (type === 'rocket') {
            b.duration = Math.max(0.38, Math.min(0.85, dist * 0.048));
            b.arcHeight = Math.max(2.0, Math.min(5.2, dist * 0.28));
          } else {
            b.duration = Math.max(0.45, Math.min(0.95, dist * 0.068));
            b.arcHeight = Math.max(2.6, Math.min(6.4, dist * 0.42));
          }
          b.mesh.scale.setScalar(type === 'rocket' ? 1.15 : type === 'bomb' ? 0.9 : 1.0);
          b.mesh.position.copy(b.start);
          b.mesh.visible = true;
          spawnParticles(b.start, type === 'rocket' ? 6 : 4, type === 'rocket' ? 0x62E6FF : 0xFF9C38, 2.0, 4.0, 0.9);
          return;
        }
      }
    } else if (type === 'bullet') {
      for (let i = 0; i < arrowPool.length; i++) {
        const a = arrowPool[i];
        if (!a.active) {
          a.active = true;
          a.stuck = false;
          a.t = 0;
          a.stuckTimer = 0;
          a.start.set(s.x, s.y !== undefined ? s.y : 1.25, s.z);
          a.end.set(e.x, e.y !== undefined ? e.y : 0.75, e.z);
          a.prevPos.copy(a.start);
          a.curPos.copy(a.start);
          const dist = a.start.distanceTo(a.end);
          a.duration = Math.max(0.10, Math.min(0.24, dist * 0.018));
          a.arcHeight = 0.08;
          a.mesh.position.copy(a.start);
          a.mesh.visible = false; // tracer line only for crisp gunfire
          a.trail.visible = true;
          a.trail.material.color.setHex(0xFFF3A8);
          a.trail.material.opacity = 0.95;
          spawnParticles(s, 3, 0xFFE388, 1.8, 2.0, 0.65);
          return;
        }
      }
    } else if (type === 'explosion') {
      spawnRing(s, 0xFF8C32, 4.6, 0.45);
      spawnParticles(s, KON.LOW_GFX ? 6 : 11, 0xFFAA42, 4.2, 7.5, 1.2);
      spawnParticles(s, KON.LOW_GFX ? 4 : 7, 0x57483C, 3.0, 8.8, 1.4);
      triggerFlash(s, 0xFF9F38, 5.8);
      addShake(0.26);
    } else if (type === 'rocket_explosion') {
      spawnRing(s, 0x62E6FF, 6.2, 0.56);
      spawnParticles(s, KON.LOW_GFX ? 8 : 14, 0xFF9F38, 5.0, 7.2, 1.4);
      spawnParticles(s, KON.LOW_GFX ? 5 : 9, 0x7CEBFF, 4.2, 4.5, 1.25);
      triggerFlash(s, 0x8CEAFF, 7.0);
      addShake(0.36);
    } else if (type === 'slash') {
      for (let i = 0; i < slashPool.length; i++) {
        const sl = slashPool[i];
        if (!sl.active) {
          sl.active = true;
          sl.t = 0;
          sl.duration = 0.2;
          const tier = KON.State.data.factionTech.senjata;
          const col = tier === 3 ? 0xDDF4FF : tier === 2 ? 0xFFE3B3 : 0xF5C26B;
          sl.mat.color.setHex(col);
          sl.mat.opacity = 0.95;
          sl.mesh.position.set((s.x + e.x) * 0.5, 1.0, (s.z + e.z) * 0.5);
          sl.mesh.rotation.y = Math.atan2(e.x - s.x, e.z - s.z);
          sl.mesh.scale.set(0.8, 0.8, 0.8);
          sl.mesh.visible = true;
          break;
        }
      }
      spawnParticles(e, 7, isRain ? 0xA8D4FF : 0xFFD27D, 2.8, 8.5, 0.85);
      triggerFlash(e, 0xFFE0A0, 3.0);
      addShake(0.08);
    } else if (type === 'dust') {
      spawnParticles(s, 8, isRain ? 0x8EB8D9 : 0xB89B72, 1.8, 6.0, 1.1);
    } else if (type === 'spark') {
      spawnParticles(s, 10, 0xFFD875, 3.4, 9.0, 0.72);
      triggerFlash(s, 0xFFCC66, 3.6);
      addShake(0.07);
    } else if (type === 'splash') {
      spawnParticles(s, 6, 0xA3CFEF, 2.2, 11.0, 0.68);
    } else if (type === 'water_splash') {
      spawnRing({ x: s.x, z: s.z }, 0x9EE4FF, 2.8, 0.65);
      spawnParticles(s, 10, 0xC8F0FF, 2.3, 9.5, 0.85);
    } else if (type === 'hit_flash') {
      spawnRing(s, isRain ? 0x9BD0FF : 0xFFBA66, 2.0, 0.25);
      spawnParticles(s, 6, isRain ? 0xA9D6FA : 0xB59C7A, 2.0, 8.0, 0.9);
      triggerFlash(s, 0xFFD180, 2.8);
      addShake(0.05);
    } else if (type === 'build_dust') {
      spawnRing(s, 0xC59B38, 3.8, 0.55);
      spawnParticles(s, 18, isRain ? 0x8DB3CC : 0xBFA47E, 2.6, 7.2, 1.35);
      addShake(0.14);
    } else if (type === 'upgrade_aura') {
      spawnRing(s, 0xF0C95A, 5.5, 0.75);
      spawnParticles({ x: s.x, y: 0.6, z: s.z }, 22, 0xFFE17D, 3.5, 3.5, 1.0);
      triggerFlash(s, 0xFFE07D, 5.2);
      addShake(0.16);
    } else if (type === 'heal') {
      spawnRing(s, 0x5CE08B, 2.2, 0.52);
      spawnParticles({ x: s.x, y: s.y + 0.4, z: s.z }, KON.LOW_GFX ? 4 : 7, 0x7EF2A6, 1.6, 1.2, 0.85);
    }
  }

  function clearAll() {
    arrowPool.forEach(a => { a.active = false; a.stuck = false; a.mesh.visible = false; a.trail.visible = false; });
    boulderPool.forEach(b => { b.active = false; b.mesh.visible = false; });
    slashPool.forEach(s => { s.active = false; s.mesh.visible = false; });
    particlePool.forEach(p => { p.active = false; p.mesh.visible = false; });
    ringPool.forEach(r => { r.active = false; r.mesh.visible = false; });
    shakeIntensity = 0;
    flashTimer = 0;
    if (flashLight) flashLight.intensity = 0;
  }

  function update(dt) {
    const isRain = KON.State.data.env.weather === 'hujan';

    if (flashTimer > 0) {
      flashTimer -= dt;
      if (flashTimer <= 0 && flashLight) flashLight.intensity = 0;
    }
    if (shakeIntensity > 0) {
      shakeIntensity = Math.max(0, shakeIntensity - dt * 0.95);
    }

    // Arrows
    for (let i = 0; i < arrowPool.length; i++) {
      const a = arrowPool[i];
      if (!a.active) continue;
      if (!a.stuck) {
        a.t += dt;
        const u = Math.min(1, a.t / a.duration);
        a.prevPos.copy(a.curPos);
        a.curPos.lerpVectors(a.start, a.end, u);
        a.curPos.y += 4 * a.arcHeight * u * (1 - u);
        a.mesh.position.copy(a.curPos);
        if (u > 0.01) {
          tmpDir.subVectors(a.curPos, a.prevPos);
          if (tmpDir.lengthSq() > 0.00001) a.mesh.lookAt(tmpVec.addVectors(a.curPos, tmpDir));
        }
        const posAttr = a.trail.geometry.attributes.position;
        posAttr.setXYZ(0, a.prevPos.x, a.prevPos.y, a.prevPos.z);
        posAttr.setXYZ(1, a.curPos.x, a.curPos.y, a.curPos.z);
        posAttr.needsUpdate = true;

        if (u >= 1) {
          a.stuck = true;
          a.stuckTimer = a.mesh.visible ? 1.4 : 0.04;
          a.trail.visible = false;
          spawnParticles(a.end, 3, isRain ? 0xA8D4FF : 0xB89B72, 1.6, 8.5, 0.72);
        }
      } else {
        a.stuckTimer -= dt;
        if (a.stuckTimer <= 0) {
          a.active = false;
          a.mesh.visible = false;
          a.trail.visible = false;
          a.trail.material.color.setHex(0xFFE4B5);
        }
      }
    }

    // Boulders / Cannonballs / Bombs / Rockets
    for (let i = 0; i < boulderPool.length; i++) {
      const b = boulderPool[i];
      if (!b.active) continue;
      b.t += dt;
      const u = Math.min(1, b.t / b.duration);
      b.curPos.lerpVectors(b.start, b.end, u);
      b.curPos.y += 4 * b.arcHeight * u * (1 - u);
      b.mesh.position.copy(b.curPos);
      b.mesh.rotation.x += dt * 7;
      b.mesh.rotation.y += dt * 5;
      b.smokeTimer -= dt;
      if (b.smokeTimer <= 0) {
        b.smokeTimer = KON.LOW_GFX ? 0.11 : 0.065;
        spawnParticles(b.curPos, 1, b.kind === 'rocket' ? 0xDCEFFF : 0xFFAE42, 0.6, 1.0, 0.62);
      }
      if (u >= 1) {
        b.active = false;
        b.mesh.visible = false;
        spawnCombatEffect(b.kind === 'rocket' ? 'rocket_explosion' : 'explosion', b.end);
      }
    }

    // Slash arcs
    for (let i = 0; i < slashPool.length; i++) {
      const sl = slashPool[i];
      if (!sl.active) continue;
      sl.t += dt;
      const u = sl.t / sl.duration;
      if (u >= 1) {
        sl.active = false;
        sl.mesh.visible = false;
      } else {
        const s = 0.8 + u * 0.9;
        sl.mesh.scale.set(s, s, s);
        sl.mesh.rotation.y += dt * 4.5;
        sl.mat.opacity = 1 - u;
      }
    }

    // Particles
    for (let i = 0; i < particlePool.length; i++) {
      const p = particlePool[i];
      if (!p.active) continue;
      p.t += dt;
      const u = p.t / p.duration;
      if (u >= 1) {
        p.active = false;
        p.mesh.visible = false;
      } else {
        p.vel.y -= p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.mesh.position.y < 0.06) {
          p.mesh.position.y = 0.06;
          p.vel.y *= -0.25;
        }
        p.mat.opacity = 1 - u;
        p.mesh.rotation.x += dt * 4;
        p.mesh.rotation.y += dt * 3;
      }
    }

    // Rings
    for (let i = 0; i < ringPool.length; i++) {
      const r = ringPool[i];
      if (!r.active) continue;
      r.t += dt;
      const u = r.t / r.duration;
      if (u >= 1) {
        r.active = false;
        r.mesh.visible = false;
      } else {
        const s = 0.5 + u * r.maxScale;
        r.mesh.scale.set(s, s, s);
        r.mat.opacity = (1 - u) * 0.85;
      }
    }
  }

  function getShakeOffset() {
    if (shakeIntensity <= 0.002) return { x: 0, y: 0, z: 0 };
    return {
      x: (Math.random() - 0.5) * shakeIntensity,
      y: (Math.random() - 0.5) * shakeIntensity * 0.7,
      z: (Math.random() - 0.5) * shakeIntensity
    };
  }

  return {
    init,
    update,
    clearAll,
    spawnCombatEffect,
    getShakeOffset
  };
})();
