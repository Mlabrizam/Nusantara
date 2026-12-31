window.KON = window.KON || {};

KON.UI = (function () {
  const C = KON.CONFIG;
  const S = KON.State;

  let activeTab = null; // null = popup closed by default for full 3D view
  let toastTimer = null;

  const ICONS = {
    pendopo: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M12 2L3 9h18L12 2zm0 4.5L7.5 10h9L12 6.5zM5 10v9h14v-9M9 19v-5h6v5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/></svg>',
    bale: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M4 11l8-6 8 6v9H4v-9z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M9 20v-5h6v5" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>',
    barak: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M3 12l9-6 9 6v8H3v-8z" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M9 11l6 6M15 11l-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    dermaga: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M3 15h18M5 15V9h8v6M16 15V6M16 6l4 2-4 2M3 19c2 1 4-1 6 0s4-1 6 0 4-1 6 0" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    menara: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M8 21l1-11h6l1 11H8zM7 10l5-6 5 6H7z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><circle cx="12" cy="14" r="1.4" fill="currentColor"/></svg>',
    tembok: '<svg class="act-icon" viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="11" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M3 13.5h18M9 8v5.5M15 13.5V19M9 5v3M15 5v3" stroke="currentColor" stroke-width="1.8"/></svg>',
    gerbang: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M4 20V8l4-3v15H4zm12 0V5l4 3v12h-4zM8 10h8" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/></svg>',
    pekerja: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M4 11l8-5 8 5H4z" fill="currentColor" opacity="0.85"/><circle cx="12" cy="14" r="2.8" fill="currentColor"/><path d="M7 21c0-2.5 2.2-4 5-4s5 1.5 5 4" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>',
    tombak: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M6 19L17 5M14 5h4v4M6 13l5 5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    pemanah: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M8 4c7 4 7 12 0 16M8 4v16M5 12h13M15 9l3 3-3 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    kavaleri: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M5 17l2-7 5-3 5 2 2 5-3 3M9 17v3M16 17v3M12 7l5-3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    pelontar: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="7" cy="18" r="2.6" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="17" cy="18" r="2.6" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M4 15h16l-2-3H6l-2 3zM12 12L6 5M5 5h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="18" cy="6" r="2" fill="currentColor"/></svg>',
    perahu_ikan: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M4 15l2 3h12l2-3H4zM12 15V5l6 7h-6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M3 20c2 1 4-1 6 0s4-1 6 0 4-1 6 0" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>',
    kapal_perang: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M3 15l3 3h12l3-3-3-1H6l-3 1zM9 14V5l4 3-4 2M15 14V7l4 2-4 2" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M3 20c2 1 4-1 6 0s4-1 6 0 4-1 6 0" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>',
    tech_tembok: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8 11h8M12 7v8" stroke="currentColor" stroke-width="1.8"/></svg>',
    tech_senjata: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M5 19L19 5M14 5h5v5M5 14l5 5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/></svg>',
    tech_istana: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
  };

  function costLabel(cost) {
    if (!cost) return 'Maks';
    const parts = [];
    if (cost.wood) parts.push('K' + cost.wood);
    if (cost.food) parts.push('P' + cost.food);
    if (cost.gold) parts.push('E' + cost.gold);
    return parts.join(' ');
  }

  function showToast(text) {
    const el = document.getElementById('toast-banner');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  let lastDockSig = '';

  function renderDockActions(force) {
    const wrap = document.getElementById('dock-actions');
    if (!wrap) return;
    const pop = S.getPopulation();
    const popFull = pop.used >= pop.cap ? 1 : 0;
    let sig = activeTab + '|' + S.data.buildMode + '|' + popFull + '|' +
      S.data.factionTech.tembok + S.data.factionTech.senjata + S.data.factionTech.istana + '|';
    if (activeTab === 'build') {
      Object.values(C.BUILDINGS).forEach(b => { sig += (S.canAfford(b.cost) ? '1' : '0'); });
    } else if (activeTab === 'train') {
      Object.values(C.UNITS).forEach(u => {
        sig += (S.canAfford(u.cost) ? '1' : '0') + (S.isUnitUnlocked(u.id).ok ? 'u' : 'l');
      });
    } else {
      Object.values(C.TECHS).forEach(t => {
        const l = S.data.factionTech[t.id];
        sig += l + (l < 3 && S.canAfford(t.tiers[l].cost) ? '1' : '0');
      });
    }
    if (!force && sig === lastDockSig) return;
    lastDockSig = sig;
    wrap.innerHTML = '';

    if (activeTab === 'build') {
      Object.values(C.BUILDINGS).forEach(b => {
        const affordable = S.canAfford(b.cost);
        const btn = document.createElement('button');
        btn.className = 'act-btn' +
          (S.data.buildMode === b.id ? ' selected' : '') +
          (!affordable ? ' disabled' : '');
        btn.innerHTML = `${ICONS[b.icon] || ''}<span class="act-name">${b.short}</span><span class="act-cost">${costLabel(b.cost)}</span>`;
        btn.onclick = () => {
          if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
          const nextMode = S.data.buildMode === b.id ? null : b.id;
          KON.Engine.setBuildMode(nextMode);
          if (nextMode) closePopup();
        };
        wrap.appendChild(btn);
      });
    } else if (activeTab === 'train') {
      Object.values(C.UNITS).forEach(u => {
        const unlock = S.isUnitUnlocked(u.id);
        const affordable = S.canAfford(u.cost);
        const btn = document.createElement('button');
        btn.className = 'act-btn' +
          (!unlock.ok ? ' locked' : (!affordable || popFull ? ' disabled' : ''));
        const badge = !unlock.ok ? '<span class="act-lvl lock-badge">Lv.2</span>' : '';
        const costTxt = !unlock.ok ? 'Istana Lv.2' : costLabel(u.cost);
        btn.innerHTML = `${badge}${ICONS[u.icon] || ''}<span class="act-name">${u.short}</span><span class="act-cost">${costTxt}</span>`;
        btn.onclick = () => {
          if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
          KON.Engine.trainUnit(u.id);
        };
        wrap.appendChild(btn);
      });
    } else if (activeTab === 'tech') {
      Object.values(C.TECHS).forEach(t => {
        const curLvl = S.data.factionTech[t.id];
        const nextTier = curLvl < 3 ? t.tiers[curLvl] : null;
        const maxed = curLvl >= 3;
        const affordable = nextTier ? S.canAfford(nextTier.cost) : false;
        const btn = document.createElement('button');
        btn.className = 'act-btn' + (maxed ? ' maxed' : !affordable ? ' disabled' : '');
        const label = nextTier ? `${t.tiers[curLvl].label}` : `${t.tiers[2].label}`;
        btn.innerHTML = `<span class="act-lvl">Lv.${curLvl}</span>${ICONS['tech_' + t.id] || ''}<span class="act-name">${label}</span><span class="act-cost">${maxed ? 'PENUH' : costLabel(nextTier.cost)}</span>`;
        btn.onclick = () => {
          if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
          KON.Engine.upgradeTech(t.id);
        };
        wrap.appendChild(btn);
      });
    }
  }

  function sync() {
    document.getElementById('res-wood').textContent = Math.floor(S.data.resources.wood);
    document.getElementById('res-food').textContent = Math.floor(S.data.resources.food);
    document.getElementById('res-gold').textContent = Math.floor(S.data.resources.gold);
    const pop = S.getPopulation();
    document.getElementById('res-pop').textContent = pop.used + '/' + pop.cap;

    const eraLbl = C.TECHS.istana.tiers[S.data.factionTech.istana - 1].label;
    const wpnLbl = C.TECHS.senjata.tiers[S.data.factionTech.senjata - 1].label;
    document.getElementById('tier-summary').textContent = `${eraLbl} · ${wpnLbl}`;

    // Battle mood pulse on raid icon
    const raidBtn = document.getElementById('btn-raid');
    if (raidBtn && KON.Engine && KON.Engine.isUnderAttack) {
      raidBtn.classList.toggle('battle-active', KON.Engine.isUnderAttack() && !S.data.gameOver);
    }

    // Game Over modal sync
    const goModal = document.getElementById('gameover-modal');
    if (goModal) {
      const showGo = !!S.data.gameOver;
      goModal.classList.toggle('hidden', !showGo);
      if (showGo) {
        document.getElementById('go-wave').textContent = S.data.waveCount;
        document.getElementById('go-era').textContent = eraLbl;
        document.getElementById('go-gold').textContent = Math.floor(S.data.resources.gold);
      }
    }

    const isNight = S.data.env.time === 'malam';
    document.getElementById('ic-time-sun').classList.toggle('hidden', isNight);
    document.getElementById('ic-time-moon').classList.toggle('hidden', !isNight);
    document.getElementById('btn-time').classList.toggle('active-night', isNight);

    const isRain = S.data.env.weather === 'hujan';
    document.getElementById('ic-weather-clear').classList.toggle('hidden', isRain);
    document.getElementById('ic-weather-rain').classList.toggle('hidden', !isRain);
    document.getElementById('btn-weather').classList.toggle('active-rain', isRain);

    const buildBar = document.getElementById('build-bar');
    const rotateBtn = document.getElementById('btn-build-rotate');
    if (S.data.buildMode && !S.data.gameOver) {
      const def = C.BUILDINGS[S.data.buildMode];
      buildBar.classList.remove('hidden');
      document.getElementById('build-bar-name').textContent = def.name;
      const canRot = S.data.buildMode === 'tembok' || S.data.buildMode === 'gerbang';
      if (rotateBtn) {
        rotateBtn.classList.toggle('hidden', !canRot);
        rotateBtn.textContent = S.data.buildRot === 1 ? '↻ U–S' : '↻ T–B';
      }
      document.getElementById('build-bar-hint').textContent = S.data.ghostTile.valid
        ? `Tile (${S.data.ghostTile.gx},${S.data.ghostTile.gz})` + (canRot ? (S.data.buildRot === 1 ? ' · U–S' : ' · T–B') : ' · Siap')
        : (S.data.buildMode === 'dermaga' ? 'Harus tepi sungai!' : 'Tile terhalang!');
    } else {
      buildBar.classList.add('hidden');
    }

    if (KON.Audio) {
      const muted = KON.Audio.isMuted();
      const onIc = document.getElementById('ic-audio-on');
      const offIc = document.getElementById('ic-audio-off');
      if (onIc) onIc.classList.toggle('hidden', muted);
      if (offIc) offIc.classList.toggle('hidden', !muted);
    }

    const selModeBtn = document.getElementById('btn-select-mode');
    if (selModeBtn) selModeBtn.classList.toggle('active-select', !!S.data.selectMode);

    const selChip = document.getElementById('selection-chip');
    const trainRow = document.getElementById('sel-train-row');
    const multiUnits = S.data.selectedUnitIds.length > 1
      ? S.data.units.filter(u => S.data.selectedUnitIds.includes(u.id) && u.hp > 0)
      : [];

    if (multiUnits.length > 1 && !S.data.buildMode && !S.data.gameOver) {
      selChip.classList.remove('hidden');
      if (trainRow) trainRow.classList.add('hidden');
      const totalHp = multiUnits.reduce((sum, u) => sum + Math.max(0, u.hp), 0);
      const totalMax = multiUnits.reduce((sum, u) => sum + u.maxHp, 0);
      const counts = {};
      multiUnits.forEach(u => {
        const lbl = C.UNITS[u.type].short;
        counts[lbl] = (counts[lbl] || 0) + 1;
      });
      const breakdown = Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(' · ');
      document.getElementById('sel-title').textContent = `${multiUnits.length} Pasukan Dipilih`;
      document.getElementById('sel-sub').textContent = `HP ${Math.round(totalHp)}/${totalMax}`;
      document.getElementById('sel-hp-fill').style.width =
        Math.max(0, Math.min(100, (totalHp / Math.max(1, totalMax)) * 100)) + '%';
      document.getElementById('sel-extra').textContent = breakdown;
    } else if (S.data.selection && !S.data.buildMode && !S.data.gameOver) {
      const sel = S.data.selection;
      const ent = sel.kind === 'unit'
        ? S.data.units.find(u => u.id === sel.id)
        : S.data.buildings.find(b => b.id === sel.id);
      if (ent) {
        const def = sel.kind === 'unit' ? C.UNITS[ent.type] : C.BUILDINGS[ent.type];
        selChip.classList.remove('hidden');
        document.getElementById('sel-title').textContent =
          (ent.owner === C.ENEMY_ID ? '[Musuh] ' : '') + def.name;
        document.getElementById('sel-sub').textContent =
          sel.kind === 'building'
            ? `Lv.${ent.level} · HP ${Math.max(0, Math.round(ent.hp))}/${ent.maxHp}`
            : `HP ${Math.max(0, Math.round(ent.hp))}/${ent.maxHp}`;
        document.getElementById('sel-hp-fill').style.width =
          Math.max(0, Math.min(100, (ent.hp / ent.maxHp) * 100)) + '%';
        document.getElementById('sel-extra').textContent =
          sel.kind === 'unit'
            ? (ent.type === 'pekerja'
              ? (ent.task === 'gather' || ent.task === 'return' ? 'Mengumpulkan sumber daya' : 'Ketuk pohon/sawah/emas')
              : ent.type === 'perahu_ikan'
                ? (ent.task === 'gather' || ent.task === 'return' ? 'Menangkap ikan di sungai' : 'Ketuk titik ikan berkilau')
                : ent.type === 'kapal_perang'
                  ? `Meriam ${ent.attack} · Menjaga sungai`
                  : ent.type === 'pelontar'
                    ? `Lontar Batu ${ent.attack} (Area)`
                    : `Serangan ${ent.attack} · Zirah ${Math.round(S.getPlayerArmor() * 100)}%`)
            : (ent.owner === C.PLAYER_ID && ent.type === 'pendopo'
              ? 'Kerajaan utama · tambah pekerja'
              : ent.owner === C.PLAYER_ID && ent.type === 'barak'
                ? 'Rumah pasukan · latih prajurit/pelontar'
                : ent.owner === C.PLAYER_ID && ent.type === 'dermaga'
                  ? 'Pelabuhan · buat perahu & kapal perang'
                  : (ent.type === 'menara' ? 'Menjaga & menembak panah' : 'Bangunan kerajaan'));

        if (trainRow && sel.kind === 'building' && ent.owner === C.PLAYER_ID && (ent.type === 'pendopo' || ent.type === 'barak' || ent.type === 'dermaga')) {
          const trainList = ent.type === 'pendopo'
            ? ['pekerja']
            : ent.type === 'dermaga'
              ? ['perahu_ikan', 'kapal_perang']
              : ['tombak', 'pemanah', 'kavaleri', 'pelontar'];
          const popFull = pop.used >= pop.cap;
          const sig = ent.id + '|' + popFull + '|' + S.data.factionTech.istana + '|' +
            trainList.map(ut => (S.isUnitUnlocked(ut).ok ? 'u' : 'l') + (S.canAfford(C.UNITS[ut].cost) ? '1' : '0')).join('');
          trainRow.classList.remove('hidden');
          if (trainRow.dataset.sig !== sig) {
            trainRow.dataset.sig = sig;
            trainRow.innerHTML = '';
            trainList.forEach(ut => {
              const uDef = C.UNITS[ut];
              const unlock = S.isUnitUnlocked(ut);
              const ok = unlock.ok && !popFull && S.canAfford(uDef.cost);
              const btn = document.createElement('button');
              btn.className = 'sel-train-btn' + (ok ? '' : ' disabled');
              btn.disabled = !unlock.ok ? false : !ok;
              btn.innerHTML = unlock.ok
                ? `+ ${uDef.short}<small>${costLabel(uDef.cost)}</small>`
                : `🔒 ${uDef.short}<small>Lv.2</small>`;
              btn.onclick = ev => {
                ev.stopPropagation();
                if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
                KON.Engine.trainUnit(ut, ent.id);
              };
              trainRow.appendChild(btn);
            });
          }
        } else if (trainRow) {
          trainRow.classList.add('hidden');
          trainRow.dataset.sig = '';
        }
      } else {
        selChip.classList.add('hidden');
        if (trainRow) trainRow.classList.add('hidden');
      }
    } else {
      selChip.classList.add('hidden');
      if (trainRow) trainRow.classList.add('hidden');
    }

    renderDockActions();
  }

  function renderLanLog(log) {
    const pre = document.getElementById('lan-event-log');
    if (!pre) return;
    if (!log || log.length === 0) {
      pre.textContent = '// Belum ada event. Coba bangun, latih unit, atau upgrade.';
      return;
    }
    pre.textContent = log.slice(0, 12).map(e => JSON.stringify(e)).join('\n');
  }

  function closePopup() {
    activeTab = null;
    const popup = document.getElementById('dock-popup');
    if (popup) popup.classList.add('hidden');
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  }

  function openPopup(tab) {
    const popup = document.getElementById('dock-popup');
    const title = document.getElementById('dock-popup-title');
    if (activeTab === tab) { closePopup(); return; }
    activeTab = tab;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    if (title) title.textContent = tab === 'build' ? 'Bangun' : tab === 'train' ? 'Latih & Armada' : 'Upgrade Era';
    if (popup) popup.classList.remove('hidden');
    renderDockActions(true);
  }

  function init() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
        openPopup(btn.dataset.tab);
      });
    });

    const popupClose = document.getElementById('btn-popup-close');
    if (popupClose) {
      popupClose.addEventListener('click', () => {
        if (KON.Audio) KON.Audio.play('click');
        closePopup();
      });
    }

    const restartBtn = document.getElementById('btn-restart');
    if (restartBtn) {
      restartBtn.addEventListener('click', () => {
        if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
        closePopup();
        KON.Engine.restartGame();
      });
    }

    document.getElementById('btn-time').addEventListener('click', () => {
      if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
      KON.Engine.toggleTime();
    });
    document.getElementById('btn-weather').addEventListener('click', () => {
      if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
      KON.Engine.toggleWeather();
    });
    document.getElementById('btn-raid').addEventListener('click', () => {
      if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
      KON.Engine.triggerRaidWave();
    });

    const audioBtn = document.getElementById('btn-audio');
    if (audioBtn) {
      audioBtn.addEventListener('click', () => {
        if (KON.Audio) {
          KON.Audio.unlock();
          const muted = KON.Audio.toggleMute();
          showToast(muted ? 'Audio dimatikan' : 'Audio & musik aktif');
          sync();
        }
      });
    }

    document.getElementById('btn-select-mode').addEventListener('click', () => {
      if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('select'); }
      KON.Engine.toggleSelectMode();
    });
    document.getElementById('btn-select-all').addEventListener('click', () => {
      if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('select'); }
      KON.Engine.selectAllArmy();
    });
    document.getElementById('btn-sel-clear').addEventListener('click', () => {
      if (KON.Audio) KON.Audio.play('click');
      KON.Engine.clearSelection();
    });

    const rotBtn = document.getElementById('btn-build-rotate');
    if (rotBtn) rotBtn.addEventListener('click', () => KON.Engine.rotateBuild());
    document.getElementById('btn-build-confirm').addEventListener('click', () => KON.Engine.confirmBuild());
    document.getElementById('btn-build-cancel').addEventListener('click', () => {
      if (KON.Audio) KON.Audio.play('click');
      KON.Engine.setBuildMode(null);
    });

    const lanModal = document.getElementById('lan-modal');
    document.getElementById('btn-lan').addEventListener('click', () => {
      if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
      lanModal.classList.remove('hidden');
      renderLanLog(KON.Network.getLog());
    });
    document.getElementById('btn-lan-close').addEventListener('click', () => {
      if (KON.Audio) KON.Audio.play('click');
      lanModal.classList.add('hidden');
    });
    document.getElementById('btn-lan-connect').addEventListener('click', () => {
      if (KON.Audio) KON.Audio.play('click');
      const url = document.getElementById('lan-url-input').value;
      KON.Network.connect(url);
    });

    KON.Network.setCallbacks(
      (connected, msg) => {
        document.getElementById('lan-status-text').textContent = msg;
        document.getElementById('lan-dot').classList.toggle('connected', connected);
      },
      renderLanLog
    );

    sync();
  }

  function closeModalIfOpen() {
    const lanModal = document.getElementById('lan-modal');
    if (lanModal && !lanModal.classList.contains('hidden')) {
      lanModal.classList.add('hidden');
      return true;
    }
    if (activeTab !== null) {
      closePopup();
      return true;
    }
    return false;
  }

  return {
    init,
    sync,
    showToast,
    closePopup,
    closeModalIfOpen
  };
})();
