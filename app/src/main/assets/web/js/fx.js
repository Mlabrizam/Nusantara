window.KON = window.KON || {};

/**
 * Sistem Efek Perang & Object Pooling:
 * - Panah parabola + trail tipis + menancap sesaat di tanah/target
 * - Busur tebasan senjata jarak dekat
 * - Partikel debu/percikan (berubah jadi cipratan air saat hujan)
 * - Flash singkat & screen shake halus
 * Menyediakan fungsi publik spawnCombatEffect(type, startPos, endPos)
 */
KON.FX = (function () {
  let scene = null;
  let flashLight = null;
  let flashTimer = 0;
  let shakeIntensity = 0;

  const arrowPool = [];
  const slashPool = [];
  const particlePool = [];
  const ringPool = [];

  const ARROW_COUNT = 48;
  const SLASH_COUNT = 24;
  const PARTICLE_COUNT = 180;
  const RING_COUNT = 16;

  function init(targetScene) {
    scene = targetScene;

    // Transient flash point light
    flashLight = new THREE.PointLight(0xFFD080, 0, 12);
    flashLight.position.set(0, -20, 0);
    scene.add(flashLight);

    // 1. Arrow pool (shaft + fletching + thin trail line)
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

    // 2. Melee slash arc pool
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

    // 3. Particle pool (dust, sparks, rain splashes)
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

    // 4. Ground ring / aura / hit flash pool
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
    shakeIntensity = Math.min(0.45, Math.max(shakeIntensity, amount));
  }

  function triggerFlash(pos, colorHex, intensity) {
    if (!flashLight) return;
    flashLight.position.set(pos.x, (pos.y || 0) + 1.1, pos.z);
    flashLight.color.setHex(colorHex || 0xFFD080);
    flashLight.intensity = intensity || 4.2;
    flashTimer = 0.09;
  }

  function spawnParticles(pos, count, colorHex, speed, gravity, scale) {
    let spawned = 0;
    for (let i = 0; i < particlePool.length && spawned < count; i++) {
      const p = particlePool[i];
      if (!p.active) {
        p.active = true;
        p.t = 0;
        p.duration = 0.28 + Math.random() * 0.34;
        p.gravity = gravity;
        p.mat.color.setHex(colorHex);
        p.mat.opacity = 0.92;
        p.mesh.position.set(
          pos.x + (Math.random() - 0.5) * 0.35,
          (pos.y || 0.2) + Math.random() * 0.25,
          pos.z + (Math.random() - 0.5) * 0.35
        );
        const s = (scale || 1) * (0.65 + Math.random() * 0.7);
        p.mesh.scale.set(s, s, s);
        const angle = Math.random() * Math.PI * 2;
        const spd = (0.4 + Math.random() * 0.8) * speed;
        p.vel.set(Math.cos(angle) * spd, (0.6 + Math.random() * 0.9) * speed * 0.9, Math.sin(angle) * spd);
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

  /**
   * Fungsi publik sesuai spesifikasi:
   * spawnCombatEffect(type, startPos, endPos)
   */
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
    }
  }

  function update(dt) {
    const isRain = KON.State.data.env.weather === 'hujan';

    // Flash decay
    if (flashTimer > 0) {
      flashTimer -= dt;
      if (flashTimer <= 0 && flashLight) {
        flashLight.intensity = 0;
      }
    }

    // Screen shake decay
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
          const dir = new THREE.Vector3().subVectors(a.curPos, a.prevPos);
          if (dir.lengthSq() > 0.00001) {
            a.mesh.lookAt(a.curPos.clone().add(dir));
          }
        }
        // Thin trail behind arrow
        const posAttr = a.trail.geometry.attributes.position;
        posAttr.setXYZ(0, a.prevPos.x, a.prevPos.y, a.prevPos.z);
        posAttr.setXYZ(1, a.curPos.x, a.curPos.y, a.curPos.z);
        posAttr.needsUpdate = true;

        if (u >= 1) {
          a.stuck = true;
          a.stuckTimer = 1.6;
          a.trail.visible = false;
          spawnParticles(a.end, 5, isRain ? 0xA8D4FF : 0xB89B72, 1.6, 8.5, 0.72);
        }
      } else {
        a.stuckTimer -= dt;
        if (a.stuckTimer <= 0) {
          a.active = false;
          a.mesh.visible = false;
          a.trail.visible = false;
        }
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
    spawnCombatEffect,
    getShakeOffset
  };
})();
