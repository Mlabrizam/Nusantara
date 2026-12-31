window.KON = window.KON || {};

/**
 * Sistem Audio & Musik Latar (semua aset di app/src/main/assets/audio/).
 * Dari web/index.html path relatifnya adalah "../audio/<nama>.wav"
 * sehingga pengguna dapat mengedit / mengganti file audio secara bebas.
 */
KON.Audio = (function () {
  const BASE = '../audio/';
  let muted = false;
  let unlocked = false;
  let bgm = null;
  const pools = {};
  const lastPlayed = {};

  const SFX_CONFIG = {
    click:  { file: 'sfx_click.wav',  pool: 4, vol: 0.45, cooldown: 50 },
    select: { file: 'sfx_select.wav', pool: 4, vol: 0.42, cooldown: 60 },
    build:  { file: 'sfx_build.wav',  pool: 3, vol: 0.65, cooldown: 120 },
    sword:  { file: 'sfx_sword.wav',  pool: 5, vol: 0.50, cooldown: 110 },
    arrow:  { file: 'sfx_arrow.wav',  pool: 5, vol: 0.42, cooldown: 95 },
    chop:   { file: 'sfx_chop.wav',   pool: 4, vol: 0.55, cooldown: 260 },
    step:   { file: 'sfx_step.wav',   pool: 4, vol: 0.30, cooldown: 220 },
    horse:  { file: 'sfx_horse.wav',  pool: 3, vol: 0.42, cooldown: 320 },
    horn:   { file: 'sfx_horn.wav',   pool: 2, vol: 0.58, cooldown: 1500 }
  };

  function init() {
    try {
      bgm = new Audio(BASE + 'bgm_nusantara.wav');
      bgm.loop = true;
      bgm.volume = 0.24;
      bgm.preload = 'auto';

      Object.keys(SFX_CONFIG).forEach(key => {
        const cfg = SFX_CONFIG[key];
        const arr = [];
        for (let i = 0; i < cfg.pool; i++) {
          const a = new Audio(BASE + cfg.file);
          a.preload = 'auto';
          arr.push(a);
        }
        pools[key] = { items: arr, idx: 0 };
      });
    } catch (e) {
      // Safe fallback if browser blocks Audio construction
    }
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    if (!muted && bgm) {
      bgm.play().catch(() => {});
    }
  }

  function toggleMute() {
    muted = !muted;
    if (bgm) {
      if (muted) bgm.pause();
      else bgm.play().catch(() => {});
    }
    return muted;
  }

  /**
   * Mainkan SFX biasa atau dengan attenuasi jarak kamera (spatialGain 0..1).
   */
  function play(key, gainScale) {
    if (muted || !pools[key]) return;
    const cfg = SFX_CONFIG[key];
    const now = performance.now();
    if (lastPlayed[key] && now - lastPlayed[key] < cfg.cooldown) return;
    const scale = gainScale === undefined ? 1.0 : Math.max(0, Math.min(1, gainScale));
    if (scale <= 0.04) return;
    lastPlayed[key] = now;

    const pool = pools[key];
    const a = pool.items[pool.idx];
    pool.idx = (pool.idx + 1) % pool.items.length;
    try {
      a.currentTime = 0;
      a.volume = Math.max(0, Math.min(1, cfg.vol * scale));
      a.play().catch(() => {});
    } catch (e) {}
  }

  /**
   * Hitung volume berdasarkan jarak dunia antara sumber suara & titik fokus kamera.
   */
  function playSpatial(key, worldX, worldZ, cameraTarget, maxDist) {
    if (muted || !cameraTarget) return;
    const dist = Math.hypot(worldX - cameraTarget.x, worldZ - cameraTarget.z);
    const limit = maxDist || 18;
    if (dist > limit) return;
    const gain = Math.pow(1 - dist / limit, 1.35);
    play(key, gain);
  }

  return {
    init,
    unlock,
    toggleMute,
    isMuted: () => muted,
    play,
    playSpatial
  };
})();
