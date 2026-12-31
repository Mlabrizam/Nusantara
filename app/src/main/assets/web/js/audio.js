window.KON = window.KON || {};

/**
 * Sistem Audio & Musik Latar Dinamis (semua aset di app/src/main/assets/audio/).
 * - bgm_nusantara.wav : musik tenang saat damai / tidak ada serangan
 * - bgm_battle.wav    : musik menegangkan saat musuh menyerang
 * Semua file bisa diedit atau diganti bebas oleh pengguna.
 */
KON.Audio = (function () {
  const BASE = '../audio/';
  let muted = false;
  let unlocked = false;
  let bgmCalm = null;
  let bgmBattle = null;
  let currentMood = 'calm'; // 'calm' | 'battle'
  let calmGain = 1.0;
  let battleGain = 0.0;
  const CALM_VOL = 0.28;
  const BATTLE_VOL = 0.32;
  const pools = {};
  const lastPlayed = {};
  let fadeTimer = null;

  const SFX_CONFIG = {
    click:  { file: 'sfx_click.wav',  pool: 4, vol: 0.45, cooldown: 50 },
    select: { file: 'sfx_select.wav', pool: 4, vol: 0.42, cooldown: 60 },
    build:  { file: 'sfx_build.wav',  pool: 3, vol: 0.65, cooldown: 120 },
    sword:  { file: 'sfx_sword.wav',  pool: 5, vol: 0.50, cooldown: 110 },
    arrow:  { file: 'sfx_arrow.wav',  pool: 5, vol: 0.42, cooldown: 95 },
    cannon: { file: 'sfx_cannon.wav', pool: 4, vol: 0.62, cooldown: 180 },
    chop:   { file: 'sfx_chop.wav',   pool: 4, vol: 0.55, cooldown: 260 },
    step:   { file: 'sfx_step.wav',   pool: 4, vol: 0.28, cooldown: 240 },
    horse:  { file: 'sfx_horse.wav',  pool: 3, vol: 0.40, cooldown: 320 },
    horn:   { file: 'sfx_horn.wav',   pool: 2, vol: 0.62, cooldown: 1500 }
  };

  function applyBgmVolumes() {
    if (bgmCalm) bgmCalm.volume = muted ? 0 : Math.max(0, Math.min(1, calmGain * CALM_VOL));
    if (bgmBattle) bgmBattle.volume = muted ? 0 : Math.max(0, Math.min(1, battleGain * BATTLE_VOL));
  }

  function startFadeLoop() {
    if (fadeTimer) return;
    fadeTimer = setInterval(() => {
      const targetCalm = currentMood === 'calm' ? 1.0 : 0.0;
      const targetBattle = currentMood === 'battle' ? 1.0 : 0.0;
      const step = 0.06;
      if (Math.abs(calmGain - targetCalm) > 0.005) {
        calmGain += (targetCalm - calmGain) * 0.14 + (targetCalm > calmGain ? step * 0.25 : -step * 0.25);
        calmGain = Math.max(0, Math.min(1, calmGain));
      } else {
        calmGain = targetCalm;
      }
      if (Math.abs(battleGain - targetBattle) > 0.005) {
        battleGain += (targetBattle - battleGain) * 0.14 + (targetBattle > battleGain ? step * 0.35 : -step * 0.25);
        battleGain = Math.max(0, Math.min(1, battleGain));
      } else {
        battleGain = targetBattle;
      }
      applyBgmVolumes();

      if (unlocked && !muted) {
        if (battleGain > 0.02 && bgmBattle && bgmBattle.paused) bgmBattle.play().catch(() => {});
        if (calmGain > 0.02 && bgmCalm && bgmCalm.paused) bgmCalm.play().catch(() => {});
        if (battleGain <= 0.005 && bgmBattle && !bgmBattle.paused) bgmBattle.pause();
        if (calmGain <= 0.005 && bgmCalm && !bgmCalm.paused) bgmCalm.pause();
      }
    }, 90);
  }

  function init() {
    try {
      bgmCalm = new Audio(BASE + 'bgm_nusantara.wav');
      bgmCalm.loop = true;
      bgmCalm.preload = 'auto';

      bgmBattle = new Audio(BASE + 'bgm_battle.wav');
      bgmBattle.loop = true;
      bgmBattle.preload = 'auto';

      applyBgmVolumes();
      startFadeLoop();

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
    applyBgmVolumes();
    if (!muted) {
      if (currentMood === 'calm' && bgmCalm) bgmCalm.play().catch(() => {});
      if (currentMood === 'battle' && bgmBattle) bgmBattle.play().catch(() => {});
    }
  }

  function setMusicMood(mood) {
    const next = mood === 'battle' ? 'battle' : 'calm';
    if (next === currentMood) return;
    currentMood = next;
    if (unlocked && !muted) {
      if (next === 'battle' && bgmBattle && bgmBattle.paused) bgmBattle.play().catch(() => {});
      if (next === 'calm' && bgmCalm && bgmCalm.paused) bgmCalm.play().catch(() => {});
    }
  }

  function toggleMute() {
    muted = !muted;
    if (muted) {
      if (bgmCalm) bgmCalm.pause();
      if (bgmBattle) bgmBattle.pause();
    } else if (unlocked) {
      applyBgmVolumes();
      if (calmGain > 0.02 && bgmCalm) bgmCalm.play().catch(() => {});
      if (battleGain > 0.02 && bgmBattle) bgmBattle.play().catch(() => {});
    }
    return muted;
  }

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
    setMusicMood,
    getMood: () => currentMood,
    isMuted: () => muted,
    play,
    playSpatial
  };
})();
