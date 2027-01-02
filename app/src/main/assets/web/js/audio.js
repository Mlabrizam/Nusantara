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
  let sfxVol = 0.85;
  let bgmVol = 0.75;
  try {
    const savedSfx = parseFloat(localStorage.getItem('kon_sfx_vol'));
    const savedBgm = parseFloat(localStorage.getItem('kon_bgm_vol'));
    if (!isNaN(savedSfx)) sfxVol = Math.max(0, Math.min(1, savedSfx));
    if (!isNaN(savedBgm)) bgmVol = Math.max(0, Math.min(1, savedBgm));
  } catch (_) {}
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
    if (bgmCalm) bgmCalm.volume = muted ? 0 : Math.max(0, Math.min(1, calmGain * CALM_VOL * bgmVol));
    if (bgmBattle) bgmBattle.volume = muted ? 0 : Math.max(0, Math.min(1, battleGain * BATTLE_VOL * bgmVol));
  }

  function setSfxVolume(v) {
    sfxVol = Math.max(0, Math.min(1, Number(v) || 0));
    try { localStorage.setItem('kon_sfx_vol', String(sfxVol)); } catch (_) {}
    if (sfxVol <= 0.001 && ambNodes && ctx) {
      const t = ctx.currentTime;
      ambNodes.motorGain.gain.setTargetAtTime(0, t, 0.05);
      ambNodes.airGain.gain.setTargetAtTime(0, t, 0.05);
      ambNodes.tankGain.gain.setTargetAtTime(0, t, 0.05);
    }
    return sfxVol;
  }

  function setBgmVolume(v) {
    bgmVol = Math.max(0, Math.min(1, Number(v) || 0));
    try { localStorage.setItem('kon_bgm_vol', String(bgmVol)); } catch (_) {}
    applyBgmVolumes();
    if (unlocked && !muted) {
      if (bgmVol > 0.001) {
        if (calmGain > 0.02 && bgmCalm && bgmCalm.paused) bgmCalm.play().catch(() => {});
        if (battleGain > 0.02 && bgmBattle && bgmBattle.paused) bgmBattle.play().catch(() => {});
      }
    }
    return bgmVol;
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
    if (muted || sfxVol <= 0.001 || !pools[key]) return;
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
      a.volume = Math.max(0, Math.min(1, cfg.vol * scale * sfxVol));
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

  // ---- Lightweight WebAudio Synthesizer (Era sounds, "aaaah" death, selection-scoped engines) ----
  let ctx = null;
  let noiseBuf = null;
  let ambNodes = null; // { motorGain, airGain, tankGain, rotorLfo }
  let lastVoiceAck = 0;
  let lastScream = 0;
  let lastEraPing = 0;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        // Pre-build 1s white noise buffer for jet/rotor/steam effects
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      } catch (_) { return null; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function ensureAmbNodes() {
    const c = ensureCtx();
    if (!c) return null;
    if (ambNodes) return ambNodes;
    try {
      // Motorcycle engine hum (sawtooth low-pass)
      const motorOsc = c.createOscillator();
      motorOsc.type = 'sawtooth';
      motorOsc.frequency.value = 68;
      const motorFilt = c.createBiquadFilter();
      motorFilt.type = 'lowpass';
      motorFilt.frequency.value = 210;
      const motorGain = c.createGain();
      motorGain.gain.value = 0;
      motorOsc.connect(motorFilt);
      motorFilt.connect(motorGain);
      motorGain.connect(c.destination);
      motorOsc.start();

      // Aircraft jet/rotor filtered noise
      const airSrc = c.createBufferSource();
      airSrc.buffer = noiseBuf;
      airSrc.loop = true;
      const airFilt = c.createBiquadFilter();
      airFilt.type = 'bandpass';
      airFilt.frequency.value = 540;
      airFilt.Q.value = 0.9;
      const airGain = c.createGain();
      airGain.gain.value = 0;
      airSrc.connect(airFilt);
      airFilt.connect(airGain);
      airGain.connect(c.destination);
      airSrc.start();

      // Tank/Rocket heavy diesel rumble
      const tankOsc = c.createOscillator();
      tankOsc.type = 'triangle';
      tankOsc.frequency.value = 46;
      const tankFilt = c.createBiquadFilter();
      tankFilt.type = 'lowpass';
      tankFilt.frequency.value = 140;
      const tankGain = c.createGain();
      tankGain.gain.value = 0;
      tankOsc.connect(tankFilt);
      tankFilt.connect(tankGain);
      tankGain.connect(c.destination);
      tankOsc.start();

      ambNodes = { motorGain, motorOsc, airGain, airFilt, tankGain, tankOsc };
    } catch (_) { return null; }
    return ambNodes;
  }

  // Only selected unit classes emit ambient engine sounds (prevents noise!)
  function updateSelectedAmbient(flags) {
    if (muted || !unlocked || sfxVol <= 0.001) {
      if (ambNodes && ctx) {
        const t = ctx.currentTime;
        ambNodes.motorGain.gain.setTargetAtTime(0, t, 0.08);
        ambNodes.airGain.gain.setTargetAtTime(0, t, 0.08);
        ambNodes.tankGain.gain.setTargetAtTime(0, t, 0.08);
      }
      return;
    }
    const f = flags || {};
    const any = !!(f.motor || f.air || f.tank);
    if (!any && !ambNodes) return;
    const n = ensureAmbNodes();
    if (!n || !ctx) return;
    const t = ctx.currentTime;
    n.motorGain.gain.setTargetAtTime((f.motor ? (f.motorMoving ? 0.075 : 0.038) : 0) * sfxVol, t, 0.09);
    n.motorOsc.frequency.setTargetAtTime(f.motorMoving ? 96 : 64, t, 0.12);
    n.airGain.gain.setTargetAtTime((f.air ? (f.heliOnly ? 0.07 : 0.085) : 0) * sfxVol, t, 0.1);
    n.airFilt.frequency.setTargetAtTime(f.heliOnly ? 320 : 620, t, 0.15);
    n.tankGain.gain.setTargetAtTime((f.tank ? (f.tankMoving ? 0.09 : 0.04) : 0) * sfxVol, t, 0.1);
  }

  function playDeathScream(worldX, worldZ, cameraTarget) {
    if (muted || sfxVol <= 0.001) return;
    const now = performance.now();
    if (now - lastScream < 280) return;
    let gainScale = 1.0;
    if (cameraTarget && worldX !== undefined) {
      const dist = Math.hypot(worldX - cameraTarget.x, worldZ - cameraTarget.z);
      if (dist > 34) return;
      gainScale = Math.max(0.18, Math.pow(1 - dist / 34, 1.2));
    }
    const c = ensureCtx();
    if (!c) return;
    lastScream = now;
    try {
      const t = c.currentTime;
      // Vocal "aaaah" falling formant synth
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240 + Math.random() * 65, t);
      osc.frequency.exponentialRampToValueAtTime(125, t + 0.56);

      const f1 = c.createBiquadFilter();
      f1.type = 'bandpass';
      f1.Q.value = 3.2;
      f1.frequency.setValueAtTime(760, t);
      f1.frequency.exponentialRampToValueAtTime(480, t + 0.54);

      const f2 = c.createBiquadFilter();
      f2.type = 'bandpass';
      f2.Q.value = 3.5;
      f2.frequency.setValueAtTime(1240, t);
      f2.frequency.exponentialRampToValueAtTime(860, t + 0.54);

      const env = c.createGain();
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(0.14 * gainScale * sfxVol, t + 0.06);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.62);

      osc.connect(f1);
      osc.connect(f2);
      f1.connect(env);
      f2.connect(env);
      env.connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.64);
    } catch (_) {}
  }

  function playVoiceAck() {
    if (muted || sfxVol <= 0.001) return;
    const now = performance.now();
    if (now - lastVoiceAck < 850) return;
    lastVoiceAck = now;
    // Crisp confirmation chirp via WebAudio so feedback is instant even before TTS fires
    const c = ensureCtx();
    if (c) {
      try {
        const t = c.currentTime;
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.exponentialRampToValueAtTime(740, t + 0.09);
        g.gain.setValueAtTime(0.08 * sfxVol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        osc.connect(g); g.connect(c.destination);
        osc.start(t); osc.stop(t + 0.13);
      } catch (_) {}
    }
    // Speak "Siap bos" using Indonesian SpeechSynthesis if supported on device
    try {
      if ('speechSynthesis' in window && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance('Siap bos');
        utt.lang = 'id-ID';
        utt.rate = 1.12;
        utt.pitch = 0.96;
        utt.volume = Math.max(0, Math.min(1, 0.72 * sfxVol));
        window.speechSynthesis.speak(utt);
      }
    } catch (_) {}
  }

  // Era-adaptive weapon/unit sound (laser/plasma at Lv.6-7, motor rev, rifle, rocket whoosh)
  function playEraSfx(kind, gainScale) {
    if (muted || sfxVol <= 0.001) return;
    const now = performance.now();
    if (now - lastEraPing < 75) return;
    const c = ensureCtx();
    if (!c) return;
    lastEraPing = now;
    const s = Math.max(0.02, Math.min(1, gainScale === undefined ? 1 : gainScale)) * sfxVol;
    try {
      const t = c.currentTime;
      if (kind === 'plasma') {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1180, t);
        osc.frequency.exponentialRampToValueAtTime(220, t + 0.16);
        g.gain.setValueAtTime(0.11 * s, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.connect(g); g.connect(c.destination);
        osc.start(t); osc.stop(t + 0.19);
      } else if (kind === 'rocket') {
        const src = c.createBufferSource();
        src.buffer = noiseBuf;
        const filt = c.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(920, t);
        filt.frequency.exponentialRampToValueAtTime(260, t + 0.34);
        const g = c.createGain();
        g.gain.setValueAtTime(0.16 * s, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
        src.connect(filt); filt.connect(g); g.connect(c.destination);
        src.start(t); src.stop(t + 0.38);
      } else if (kind === 'rifle') {
        const src = c.createBufferSource();
        src.buffer = noiseBuf;
        const filt = c.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.value = 1200;
        const g = c.createGain();
        g.gain.setValueAtTime(0.12 * s, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        src.connect(filt); filt.connect(g); g.connect(c.destination);
        src.start(t); src.stop(t + 0.10);
      } else if (kind === 'motor') {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(75, t);
        osc.frequency.exponentialRampToValueAtTime(145, t + 0.18);
        g.gain.setValueAtTime(0.07 * s, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(g); g.connect(c.destination);
        osc.start(t); osc.stop(t + 0.23);
      }
    } catch (_) {}
  }

  return {
    init,
    unlock,
    toggleMute,
    setSfxVolume,
    getSfxVolume: () => sfxVol,
    setBgmVolume,
    getBgmVolume: () => bgmVol,
    setMusicMood,
    getMood: () => currentMood,
    isMuted: () => muted,
    play,
    playSpatial,
    updateSelectedAmbient,
    playDeathScream,
    playVoiceAck,
    playEraSfx
  };
})();
