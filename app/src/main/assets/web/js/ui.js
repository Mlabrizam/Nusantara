window.KON = window.KON || {};

KON.UI = (function () {
  const C = KON.CONFIG;
  const S = KON.State;

  let activeTab = null; // null = popup closed by default for full 3D view
  let toastTimer = null;
  let lastHudBottom = -1;
  let setupModalForced = false;

  const setupState = {
    playerFactionId: 'majapahit',
    kingdomCount: 2,
    alliances: {}
  };

  // Crisp silhouette icons — weapons & figures clearly recognizable without words
  const ICONS = {
    pendopo: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M12 2L3 9h18L12 2zm0 4.5L7.5 10h9L12 6.5zM5 10v9h14v-9M9 19v-5h6v5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/></svg>',
    bale: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M4 11l8-6 8 6v9H4v-9z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M9 20v-5h6v5" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>',
    barak: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M3 12l9-6 9 6v8H3v-8z" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M9 11l6 6M15 11l-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    dermaga: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M3 15h18M5 15V9h8v6M16 15V6M16 6l4 2-4 2M3 19c2 1 4-1 6 0s4-1 6 0 4-1 6 0" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    menara: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M8 21l1-11h6l1 11H8zM7 10l5-6 5 6H7z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><circle cx="12" cy="14" r="1.4" fill="currentColor"/></svg>',
    tembok: '<svg class="act-icon" viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="11" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M3 13.5h18M9 8v5.5M15 13.5V19M9 5v3M15 5v3" stroke="currentColor" stroke-width="1.8"/></svg>',
    gerbang: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M4 20V8l4-3v15H4zm12 0V5l4 3v12h-4zM8 10h8" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/></svg>',
    // Worker wearing caping & holding hoe/tool
    pekerja: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M4 8.5L9.5 4.5L15 8.5H4z" fill="currentColor"/><circle cx="9.5" cy="10.8" r="2.2" fill="currentColor"/><path d="M6.2 14.5c0-1 1.4-1.6 3.3-1.6s3.3.6 3.3 1.6V21H10.7v-3.5H8.3V21H6.2v-6.5z" fill="currentColor"/><path d="M13 13l6 6M16.5 9.5l3.5 3.5-2.5 2.5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    // Spearman silhouette holding long upright spear & shield
    tombak: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="9.5" cy="5.5" r="2.3" fill="currentColor"/><path d="M6.5 9.8c0-.9 1.3-1.5 3-1.5s3 .6 3 1.5V16H11v5H8.5v-5H6.5V9.8z" fill="currentColor"/><path d="M4.5 11.5l3.2 1.2v4.3l-3.2 1V11.5z" fill="currentColor" opacity="0.88"/><path d="M17.2 21V5.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M17.2 2.2l2.1 4.2h-4.2l2.1-4.2z" fill="currentColor"/></svg>',
    // Archer silhouette drawing curved bow with arrow
    pemanah: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="8" cy="5.5" r="2.2" fill="currentColor"/><path d="M5.2 9.8c0-.9 1.2-1.5 2.8-1.5s2.8.6 2.8 1.5V16H9.6v5H7.2v-5H5.2V9.8z" fill="currentColor"/><path d="M14.5 4.2c5 4 5 11.6 0 15.6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M14.5 4.2v15.6" stroke="currentColor" stroke-width="0.9" opacity="0.7"/><path d="M9.5 12h10.5M18 9.7l2.5 2.3-2.5 2.3" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    // Cavalry silhouette: rider on horse with lance
    kavaleri: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="11.2" cy="4.4" r="1.8" fill="currentColor"/><path d="M9.5 7h3.2v5H9.5z" fill="currentColor"/><path d="M4.5 14c0-2 1.6-3.2 4.5-3.2h5.2l2.3-3.4 2.4.8 1.8 2.2-1.5 1.8-1.8-.8-1.2 2.6V20h-1.8v-4h-3.6v4H9v-4H6.8v4H5v-4.2c-.3-.5-.5-1.1-.5-1.8z" fill="currentColor"/><path d="M11 8.5L21 4.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    // Catapult / Pelontar silhouette with wheels & throwing boulder
    pelontar: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="7" cy="18.2" r="2.7" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="16.8" cy="18.2" r="2.7" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M4 15.2h16l-2-3.2H6l-2 3.2z" fill="currentColor" opacity="0.9"/><path d="M12.5 12.2L6.2 5.4" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><path d="M4.2 5.8h4.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="18.8" cy="5.2" r="2.3" fill="currentColor"/></svg>',
    // Lv.4+ Rifleman silhouette holding tactical rifle
    rifle: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="7.5" cy="5.4" r="2.3" fill="currentColor"/><path d="M4.6 9.8c0-.9 1.2-1.5 2.9-1.5s2.9.6 2.9 1.5V16H9.2v5H6.8v-5H4.6V9.8z" fill="currentColor"/><path d="M8.5 11.2h12.5v2H12v2.4H10.2v-2.4H8.5z" fill="currentColor"/><path d="M18.8 10.2h2v1" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    // Lv.5+ Combat motorcycle silhouette
    motor: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="6" cy="17.2" r="3.1" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="18.2" cy="17.2" r="3.1" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="11.2" cy="5.5" r="2" fill="currentColor"/><path d="M9.6 8.2l3.8 2.6 2.6 3.2h-2.2l-2.4-2.3-2.5 4H7.2l2.4-7.5z" fill="currentColor"/><path d="M6.8 14.2h9.2l2.2 3M14.2 9.4l2.8-1.4" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    // Lv.4 Iron Cannon silhouette
    cannon: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="8.2" cy="17.5" r="3.3" stroke="currentColor" stroke-width="2" fill="none"/><path d="M5.5 13.5l14.5-5 1.2 3.2-14.2 5-1.5-3.2z" fill="currentColor"/><path d="M13 15.8l5 2.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="21" cy="8.8" r="1.4" fill="currentColor" opacity="0.8"/></svg>',
    // Lv.5+ Battle Tank silhouette
    tank: '<svg class="act-icon" viewBox="0 0 24 24"><rect x="3" y="14" width="18" height="5.2" rx="2.6" stroke="currentColor" stroke-width="1.8" fill="currentColor" fill-opacity="0.3"/><circle cx="6.5" cy="16.6" r="1.1" fill="currentColor"/><circle cx="10.2" cy="16.6" r="1.1" fill="currentColor"/><circle cx="13.8" cy="16.6" r="1.1" fill="currentColor"/><circle cx="17.5" cy="16.6" r="1.1" fill="currentColor"/><path d="M6.5 14l1.5-4.5h6l1.5 4.5H6.5z" fill="currentColor"/><path d="M13.5 10.6h8.2" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    // Lv.5 Modern Bomber Plane silhouette
    pesawat: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M12 2.4l2.1 6.2 7.2 4.3v2.3l-7.2-1.8v4.6l2.3 1.8v1.8L12 20.4l-4.4 1.2v-1.8l2.3-1.8v-4.6l-7.2 1.8v-2.3l7.2-4.3L12 2.4z" fill="currentColor"/></svg>',
    // Lv.6 Futuristic Rocket Launcher silhouette
    roket: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M3 15.5h15.5v3.5H3z" fill="currentColor" opacity="0.9"/><circle cx="6.5" cy="19.2" r="2" fill="currentColor"/><circle cx="14.5" cy="19.2" r="2" fill="currentColor"/><path d="M5.5 14.2l8.5-9.2 4 4-8.5 5.2H5.5z" fill="currentColor"/><path d="M14 5l4.8-2.2-1.2 4.8-3.6-2.6z" fill="currentColor"/><path d="M17.5 12.2l3.2 2.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity="0.8"/></svg>',
    // Fishing boat outrigger silhouette
    perahu_ikan: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M3.5 14.8l2.2 3.4h12.6l2.2-3.4H3.5z" fill="currentColor" opacity="0.92"/><path d="M11.6 14.8V4.2L18.4 12h-6.8" fill="currentColor"/><path d="M3 20.4c2 .9 4-.9 6 0s4-.9 6 0 4-.9 6 0" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
    // Warship Jung silhouette with dual sails & cannon
    kapal_perang: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M2.5 14.8l2.8 3.6h13.4l2.8-3.6-3.2-1.1H5.7l-3.2 1.1z" fill="currentColor" opacity="0.95"/><path d="M8.5 13.7V4.6l4.6 3.7-4.6 2.2M14.2 13.7V6.6l4.2 2.9-4.2 1.8" fill="currentColor"/><path d="M3 20.6c2 .8 4-.8 6 0s4-.8 6 0 4-.8 6 0" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
    tech_tembok: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8 11h8M12 7v8" stroke="currentColor" stroke-width="1.8"/></svg>',
    tech_senjata: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M5 19L19 5M14 5h5v5M5 14l5 5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/></svg>',
    tech_istana: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
  };

  function getUnitIconKey(unitType, weaponTier) {
    const wt = weaponTier || 1;
    if (unitType === 'tombak' || unitType === 'pemanah') return wt >= 4 ? 'rifle' : unitType;
    if (unitType === 'kavaleri') return wt >= 5 ? 'motor' : 'kavaleri';
    if (unitType === 'pelontar') return wt >= 5 ? 'tank' : wt >= 4 ? 'cannon' : 'pelontar';
    return (C.UNITS[unitType] && C.UNITS[unitType].icon) || unitType;
  }

  function makeLockMiniBadge(reqLvl) {
    return reqLvl
      ? `<span class="sel-lock-dot" aria-hidden="true">${reqLvl}</span>`
      : '<span class="sel-lock-dot" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3.5" y="7" width="9" height="6.5" rx="1.2"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg></span>';
  }

  const RALLY_FLAG_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6" fill="currentColor" opacity="0.88"/></svg>';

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

  // Keep left Select buttons & toast strictly below the wrapped top HUD on portrait screens
  function syncHudOffsets() {
    const topHud = document.getElementById('top-hud');
    if (!topHud) return;
    const rect = topHud.getBoundingClientRect();
    const bottomPx = Math.ceil(rect.bottom);
    if (bottomPx > 20 && bottomPx !== lastHudBottom) {
      lastHudBottom = bottomPx;
      document.documentElement.style.setProperty('--top-hud-bottom', bottomPx + 'px');
    }
  }

  function getSetupActiveIds() {
    const others = C.KINGDOM_ORDER.filter(k => k !== setupState.playerFactionId);
    return [setupState.playerFactionId].concat(others.slice(0, setupState.kingdomCount - 1));
  }

  function renderSetupModal() {
    const grid = document.getElementById('setup-kingdom-grid');
    if (grid) {
      grid.innerHTML = '';
      C.KINGDOM_ORDER.forEach(kid => {
        const k = C.KINGDOMS[kid];
        const btn = document.createElement('button');
        btn.className = 'kingdom-btn' + (setupState.playerFactionId === kid ? ' selected' : '');
        btn.innerHTML = `<span class="k-dot" style="background:${k.hex};color:${k.hex}"></span><span>${k.name}</span>`;
        btn.onclick = () => {
          if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
          setupState.playerFactionId = kid;
          renderSetupModal();
        };
        grid.appendChild(btn);
      });
    }

    document.querySelectorAll('#setup-count-row .count-pill').forEach(pill => {
      const cnt = parseInt(pill.dataset.count, 10);
      pill.classList.toggle('selected', cnt === setupState.kingdomCount);
    });

    const list = document.getElementById('setup-alliance-list');
    if (list) {
      list.innerHTML = '';
      const activeIds = getSetupActiveIds();
      activeIds.forEach(kid => {
        if (kid === setupState.playerFactionId) return;
        const k = C.KINGDOMS[kid];
        const isAlly = !!setupState.alliances[kid];
        const row = document.createElement('div');
        row.className = 'alliance-row';
        row.innerHTML = `<div class="alliance-info"><span class="k-dot" style="background:${k.hex};color:${k.hex}"></span><div>${k.name}<small>${isAlly ? 'Berbagi penglihatan & membantu' : 'Tersembunyi di balik kabut gelap'}</small></div></div>`;
        const toggle = document.createElement('button');
        toggle.className = 'alliance-toggle' + (isAlly ? ' is-ally' : '');
        toggle.textContent = isAlly ? 'Sekutu' : 'Musuh';
        toggle.onclick = () => {
          if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('select'); }
          setupState.alliances[kid] = !setupState.alliances[kid];
          renderSetupModal();
        };
        row.appendChild(toggle);
        list.appendChild(row);
      });
    }
  }

  function renderDiplomacyModal() {
    const list = document.getElementById('diplo-list');
    if (!list) return;
    list.innerHTML = '';
    const pid = S.data.playerFactionId;
    const activeIds = (S.data.activeKingdomIds || []).slice();
    activeIds.sort((a, b) => {
      const fa = S.data.factions[a];
      const fb = S.data.factions[b];
      if (!!(fa && fa.defeated) !== !!(fb && fb.defeated)) return fa && fa.defeated ? 1 : -1;
      return S.getProsperity(b) - S.getProsperity(a);
    });
    activeIds.forEach((kid, idx) => {
      const k = C.KINGDOMS[kid];
      const fac = S.data.factions[kid];
      if (!k || !fac) return;
      const aliveBuildings = S.data.buildings.filter(b => b.owner === kid && b.hp > 0).length;
      const ft = S.getFactionTech(kid);
      const prosp = S.getProsperity(kid);
      const eraLbl = C.TECHS.istana.tiers[(ft.istana || 1) - 1].label;
      const row = document.createElement('div');
      row.className = 'alliance-row';
      const subText = fac.defeated
        ? 'Runtuh'
        : `#${idx + 1} · Era Lv.${ft.istana} (${eraLbl}) · Senj Lv.${ft.senjata} · ${aliveBuildings} bgn`;
      const statLine = fac.defeated
        ? ''
        : `<span class="prosp-pill" title="Skor Kemakmuran">${prosp}</span>`;
      row.innerHTML = `<div class="alliance-info"><span class="k-dot" style="background:${k.hex};color:${k.hex}"></span><div>${k.name}${statLine}<small>${subText}</small></div></div>`;

      if (kid === pid) {
        const badge = document.createElement('span');
        badge.className = 'alliance-badge you';
        badge.textContent = 'Anda';
        row.appendChild(badge);
      } else if (fac.defeated) {
        const badge = document.createElement('span');
        badge.className = 'alliance-badge defeated';
        badge.textContent = 'Kalah';
        row.appendChild(badge);
      } else {
        const isAlly = S.isAllied(pid, kid);
        const toggle = document.createElement('button');
        toggle.className = 'alliance-toggle' + (isAlly ? ' is-ally' : '');
        toggle.textContent = isAlly ? 'Sekutu' : 'Perang';
        toggle.onclick = () => {
          if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('select'); }
          KON.Engine.toggleAlliance(kid);
          renderDiplomacyModal();
        };
        row.appendChild(toggle);
      }
      list.appendChild(row);
    });
  }

  let lastDockSig = '';

  function renderDockActions(force) {
    const wrap = document.getElementById('dock-actions');
    if (!wrap || !activeTab) return;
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
        sig += l + (l < 6 && S.canAfford(t.tiers[l].cost) ? '1' : '0');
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
      const wTier = S.data.factionTech.senjata;
      Object.values(C.UNITS).forEach(u => {
        const unlock = S.isUnitUnlocked(u.id);
        const affordable = S.canAfford(u.cost);
        const btn = document.createElement('button');
        btn.className = 'act-btn' +
          (!unlock.ok ? ' locked' : (!affordable || popFull ? ' disabled' : ''));
        const reqLvl = u.requiresTech && u.requiresTech.istana ? u.requiresTech.istana : 2;
        const badge = !unlock.ok ? `<span class="act-lvl lock-badge">Lv.${reqLvl}</span>` : '';
        const costTxt = !unlock.ok ? `Istana Lv.${reqLvl}` : costLabel(u.cost);
        const dispShort = C.getUnitDisplayName(u.id, wTier).replace('Prajurit ', 'P.').replace('Penembak ', 'P.');
        btn.innerHTML = `${badge}${ICONS[getUnitIconKey(u.id, wTier)] || ''}<span class="act-name">${dispShort}</span><span class="act-cost">${costTxt}</span>`;
        btn.onclick = () => {
          if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
          KON.Engine.trainUnit(u.id);
        };
        wrap.appendChild(btn);
      });
    } else if (activeTab === 'tech') {
      Object.values(C.TECHS).forEach(t => {
        const curLvl = S.data.factionTech[t.id];
        const nextTier = curLvl < 6 ? t.tiers[curLvl] : null;
        const maxed = curLvl >= 6;
        const affordable = nextTier ? S.canAfford(nextTier.cost) : false;
        const btn = document.createElement('button');
        btn.className = 'act-btn' + (maxed ? ' maxed' : !affordable ? ' disabled' : '');
        const label = nextTier ? `${t.tiers[curLvl].label}` : `${t.tiers[5].label}`;
        btn.innerHTML = `<span class="act-lvl">Lv.${curLvl}</span>${ICONS['tech_' + t.id] || ''}<span class="act-name">${label}</span><span class="act-cost">${maxed ? 'PENUH' : costLabel(nextTier.cost)}</span>`;
        btn.onclick = () => {
          if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
          KON.Engine.upgradeTech(t.id);
        };
        wrap.appendChild(btn);
      });
    }
  }

  function ownerLabel(ownerId) {
    const pid = S.data.playerFactionId;
    if (ownerId === pid) return '';
    const k = C.KINGDOMS[ownerId];
    const name = k ? k.name : 'Musuh';
    if (S.isAllied && S.isAllied(pid, ownerId)) return `[Sekutu · ${name}] `;
    return `[${name}] `;
  }

  function sync() {
    const pid = S.data.playerFactionId;
    const isSetupOpen = !S.data.started || setupModalForced;
    document.body.classList.toggle('in-setup', isSetupOpen);

    const setupModal = document.getElementById('setup-modal');
    if (setupModal) setupModal.classList.toggle('hidden', !isSetupOpen);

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
      raidBtn.classList.toggle('battle-active', KON.Engine.isUnderAttack() && !S.data.gameOver && !S.data.victory && S.data.started);
    }

    // Refresh diplomacy modal if currently open
    const diploModal = document.getElementById('diplomacy-modal');
    if (diploModal && !diploModal.classList.contains('hidden')) {
      renderDiplomacyModal();
    }

    // Game Over / Victory modal sync
    const goModal = document.getElementById('gameover-modal');
    const goCard = document.getElementById('gameover-card');
    if (goModal) {
      const showEnd = !setupModalForced && (!!S.data.gameOver || !!S.data.victory);
      goModal.classList.toggle('hidden', !showEnd);
      if (showEnd) {
        const isWin = !!S.data.victory;
        if (goCard) goCard.classList.toggle('victory-card', isWin);
        document.getElementById('gameover-title').textContent = isWin ? 'Kemenangan!' : 'Kerajaan Runtuh';
        document.getElementById('gameover-sub').textContent = isWin
          ? 'Seluruh kerajaan lawan telah ditaklukkan.'
          : 'Seluruh bangunan kerajaan Anda telah hancur.';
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
    if (S.data.buildMode && !S.data.gameOver && !S.data.victory && !isSetupOpen) {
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
    const demolishBtn = document.getElementById('btn-sel-demolish');
    const multiUnits = S.data.selectedUnitIds.length > 1
      ? S.data.units.filter(u => S.data.selectedUnitIds.includes(u.id) && u.hp > 0 && u.owner === pid)
      : [];

    if (multiUnits.length > 1 && !S.data.buildMode && !S.data.gameOver && !S.data.victory && !isSetupOpen) {
      selChip.classList.remove('hidden');
      if (trainRow) trainRow.classList.add('hidden');
      if (demolishBtn) demolishBtn.classList.remove('hidden');
      const totalHp = multiUnits.reduce((sum, u) => sum + Math.max(0, u.hp), 0);
      const totalMax = multiUnits.reduce((sum, u) => sum + u.maxHp, 0);
      const counts = {};
      multiUnits.forEach(u => {
        const wt = u.tier || S.getFactionTech(u.owner).senjata;
        const lbl = C.getUnitDisplayName(u.type, wt).replace('Prajurit ', '').replace('Penembak ', '').replace(' Royal', '').replace(' Surya', '').replace(' Tempur', '').replace(' Batu', '');
        counts[lbl] = (counts[lbl] || 0) + 1;
      });
      const breakdown = Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(' · ');
      document.getElementById('sel-title').textContent = `${multiUnits.length} Pasukan`;
      document.getElementById('sel-sub').textContent = `HP ${Math.round(totalHp)}/${totalMax}`;
      document.getElementById('sel-hp-fill').style.width =
        Math.max(0, Math.min(100, (totalHp / Math.max(1, totalMax)) * 100)) + '%';
      document.getElementById('sel-extra').textContent = breakdown;
    } else if (S.data.selection && !S.data.buildMode && !S.data.gameOver && !S.data.victory && !isSetupOpen) {
      const sel = S.data.selection;
      const ent = sel.kind === 'unit'
        ? S.data.units.find(u => u.id === sel.id)
        : S.data.buildings.find(b => b.id === sel.id);
      if (ent) {
        const ownerWT = S.getFactionTech(ent.owner).senjata;
        const def = sel.kind === 'unit' ? C.UNITS[ent.type] : C.BUILDINGS[ent.type];
        const isMine = ent.owner === pid;
        selChip.classList.remove('hidden');
        if (demolishBtn) demolishBtn.classList.toggle('hidden', !isMine);
        const entTitle = sel.kind === 'unit' ? C.getUnitDisplayName(ent.type, ent.tier || ownerWT) : def.name;
        document.getElementById('sel-title').textContent = ownerLabel(ent.owner) + entTitle;
        document.getElementById('sel-sub').textContent =
          sel.kind === 'building'
            ? `Lv.${ent.level} · HP ${Math.max(0, Math.round(ent.hp))}/${ent.maxHp}`
            : `HP ${Math.max(0, Math.round(ent.hp))}/${ent.maxHp}`;
        document.getElementById('sel-hp-fill').style.width =
          Math.max(0, Math.min(100, (ent.hp / ent.maxHp) * 100)) + '%';
        const armorPct = Math.round(S.getPlayerArmor(ent.owner) * 100);
        document.getElementById('sel-extra').textContent =
          sel.kind === 'unit'
            ? (ent.type === 'pekerja'
              ? (ent.task === 'gather' || ent.task === 'return' ? 'Mengumpulkan SDA' : 'Ketuk pohon/sawah/emas')
              : ent.type === 'perahu_ikan'
                ? (ent.task === 'gather' || ent.task === 'return' ? 'Menangkap ikan' : 'Ketuk titik ikan')
                : ent.type === 'kapal_perang'
                  ? `Meriam ${ent.attack}`
                  : ent.isAir
                    ? `Bom Area ${ent.attack}`
                    : ent.isRocket
                      ? `Roket Area ${ent.attack}`
                      : ent.type === 'pelontar'
                        ? `Area ${ent.attack} · Zirah ${armorPct}%`
                        : `ATK ${ent.attack} · Zirah ${armorPct}%`)
            : (isMine && ent.type === 'pendopo'
              ? 'Tambah pekerja'
              : isMine && ent.type === 'barak'
                ? 'Latih pasukan & era modern'
                : isMine && ent.type === 'dermaga'
                  ? 'Armada sungai'
                  : (ent.type === 'menara' ? 'Menara pertahanan' : 'Bangunan'));

        // ICON-ONLY buttons inside Pendopo / Barak / Dermaga selection
        if (trainRow && sel.kind === 'building' && isMine && (ent.type === 'pendopo' || ent.type === 'barak' || ent.type === 'dermaga')) {
          const trainList = ent.type === 'pendopo'
            ? ['pekerja']
            : ent.type === 'dermaga'
              ? ['perahu_ikan', 'kapal_perang']
              : ['tombak', 'pemanah', 'kavaleri', 'pelontar', 'pesawat', 'roket'];
          const popFull = pop.used >= pop.cap;
          const playerWT = S.data.factionTech.senjata;
          const sig = ent.id + '|' + popFull + '|' + S.data.factionTech.istana + '|' + playerWT + '|' + (S.data.rallyMode === ent.id ? 'R' : 'r') + '|' +
            trainList.map(ut => (S.isUnitUnlocked(ut).ok ? 'u' : 'l') + (S.canAfford(C.UNITS[ut].cost) ? '1' : '0')).join('');
          trainRow.classList.remove('hidden');
          if (trainRow.dataset.sig !== sig) {
            trainRow.dataset.sig = sig;
            trainRow.innerHTML = '';
            trainList.forEach(ut => {
              const uDef = C.UNITS[ut];
              const dispName = C.getUnitDisplayName(ut, playerWT);
              const unlock = S.isUnitUnlocked(ut);
              const ok = unlock.ok && !popFull && S.canAfford(uDef.cost);
              const reqLvl = uDef.requiresTech && uDef.requiresTech.istana ? uDef.requiresTech.istana : 0;
              const btn = document.createElement('button');
              btn.className = 'sel-train-btn' + (!unlock.ok ? ' locked' : (ok ? '' : ' disabled'));
              btn.disabled = !unlock.ok ? false : !ok;
              const ariaLabel = unlock.ok
                ? `${dispName} (${costLabel(uDef.cost)})`
                : `${dispName} — ${unlock.reason}`;
              btn.setAttribute('aria-label', ariaLabel);
              btn.title = ariaLabel;
              btn.innerHTML = (ICONS[getUnitIconKey(ut, playerWT)] || '') + (!unlock.ok ? makeLockMiniBadge(reqLvl) : '');
              btn.onclick = ev => {
                ev.stopPropagation();
                if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
                KON.Engine.trainUnit(ut, ent.id);
              };
              trainRow.appendChild(btn);
            });

            // Rally Flag button for Barracks — troops immediately march to flag after spawning!
            if (ent.type === 'barak') {
              const rBtn = document.createElement('button');
              const isRallying = S.data.rallyMode === ent.id;
              rBtn.className = 'sel-train-btn rally-btn' + (isRallying ? ' active-rally' : '');
              rBtn.setAttribute('aria-label', 'Pasang bendera kumpul pasukan');
              rBtn.title = 'Bendera kumpul pasukan';
              rBtn.innerHTML = RALLY_FLAG_SVG;
              rBtn.onclick = ev => {
                ev.stopPropagation();
                if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
                KON.Engine.toggleRallyMode(ent.id);
              };
              trainRow.appendChild(rBtn);
            }
          }
        } else if (trainRow) {
          trainRow.classList.add('hidden');
          trainRow.dataset.sig = '';
        }
      } else {
        selChip.classList.add('hidden');
        if (trainRow) trainRow.classList.add('hidden');
        if (demolishBtn) demolishBtn.classList.add('hidden');
      }
    } else {
      selChip.classList.add('hidden');
      if (trainRow) trainRow.classList.add('hidden');
      if (demolishBtn) demolishBtn.classList.add('hidden');
    }

    renderDockActions();
    syncHudOffsets();
    const mmCanvas = document.getElementById('minimap-canvas');
    if (mmCanvas && !isSetupOpen && KON.Engine && KON.Engine.renderMinimap) {
      KON.Engine.renderMinimap(mmCanvas);
    }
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
    // Pre-Game Setup bindings
    renderSetupModal();
    document.querySelectorAll('#setup-count-row .count-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
        setupState.kingdomCount = parseInt(pill.dataset.count, 10);
        renderSetupModal();
      });
    });
    const gfxRow = document.getElementById('setup-gfx-row');
    if (gfxRow) {
      const syncGfxPills = () => {
        gfxRow.querySelectorAll('.count-pill').forEach(p => {
          const wantLow = p.dataset.gfx === 'low';
          p.classList.toggle('selected', wantLow === !!KON.LOW_GFX);
        });
      };
      syncGfxPills();
      gfxRow.querySelectorAll('.count-pill').forEach(p => {
        p.addEventListener('click', () => {
          if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
          const wantLow = p.dataset.gfx === 'low';
          if (KON.Engine && KON.Engine.setLowGfx) KON.Engine.setLowGfx(wantLow);
          else KON.LOW_GFX = wantLow;
          syncGfxPills();
        });
      });
    }
    const startBtn = document.getElementById('btn-start-match');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('select'); }
        setupModalForced = false;
        closePopup();
        const activeIds = getSetupActiveIds();
        const filteredAlliances = {};
        activeIds.forEach(kid => {
          if (kid !== setupState.playerFactionId && setupState.alliances[kid]) {
            filteredAlliances[kid] = true;
          }
        });
        KON.Engine.startMatch({
          playerFactionId: setupState.playerFactionId,
          kingdomCount: setupState.kingdomCount,
          alliances: filteredAlliances
        });
        sync();
      });
    }

    // Diplomacy modal bindings
    const diploModal = document.getElementById('diplomacy-modal');
    const diploBtn = document.getElementById('btn-diplomacy');
    if (diploBtn && diploModal) {
      diploBtn.addEventListener('click', () => {
        if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
        renderDiplomacyModal();
        diploModal.classList.remove('hidden');
      });
    }
    const diploClose = document.getElementById('btn-diplo-close');
    if (diploClose && diploModal) {
      diploClose.addEventListener('click', () => {
        if (KON.Audio) KON.Audio.play('click');
        diploModal.classList.add('hidden');
      });
    }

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
        setupModalForced = false;
        closePopup();
        KON.Engine.restartGame();
      });
    }

    const openSetupBtn = document.getElementById('btn-open-setup');
    if (openSetupBtn) {
      openSetupBtn.addEventListener('click', () => {
        if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
        closePopup();
        setupModalForced = true;
        renderSetupModal();
        sync();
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

    const demolishBtn = document.getElementById('btn-sel-demolish');
    if (demolishBtn) {
      demolishBtn.addEventListener('click', ev => {
        ev.stopPropagation();
        if (KON.Audio) { KON.Audio.unlock(); }
        KON.Engine.demolishSelected();
      });
    }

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

    // Interactive Minimap tap/drag to jump camera fast
    const mmCanvas = document.getElementById('minimap-canvas');
    if (mmCanvas) {
      let mmDragging = false;
      const moveFromEvent = ev => {
        const rect = mmCanvas.getBoundingClientRect();
        const u = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
        const v = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
        const half = (C.GRID_SIZE * C.TILE_SIZE) * 0.5;
        const wx = (u * 2 - 1) * half;
        const wz = (v * 2 - 1) * half;
        if (KON.Engine && KON.Engine.jumpCameraTo) {
          KON.Engine.jumpCameraTo(wx, wz);
          KON.Engine.renderMinimap(mmCanvas);
        }
      };
      mmCanvas.addEventListener('pointerdown', ev => {
        ev.stopPropagation();
        ev.preventDefault();
        mmDragging = true;
        try { mmCanvas.setPointerCapture(ev.pointerId); } catch (e) {}
        if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
        moveFromEvent(ev);
      });
      mmCanvas.addEventListener('pointermove', ev => {
        if (!mmDragging) return;
        ev.stopPropagation();
        ev.preventDefault();
        moveFromEvent(ev);
      });
      const stopDrag = () => { mmDragging = false; };
      mmCanvas.addEventListener('pointerup', stopDrag);
      mmCanvas.addEventListener('pointercancel', stopDrag);
    }

    window.addEventListener('resize', syncHudOffsets);
    window.addEventListener('orientationchange', () => setTimeout(syncHudOffsets, 120));

    sync();
    setTimeout(syncHudOffsets, 80);
  }

  function closeModalIfOpen() {
    if (S.data.rallyMode) {
      S.data.rallyMode = null;
      sync();
      return true;
    }
    const diploModal = document.getElementById('diplomacy-modal');
    if (diploModal && !diploModal.classList.contains('hidden')) {
      diploModal.classList.add('hidden');
      return true;
    }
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
