window.KON = window.KON || {};

KON.UI = (function () {
  const C = KON.CONFIG;
  const S = KON.State;

  let activeTab = null; // null = popup closed by default for full 3D view
  let toastTimer = null;
  let lastHudBottom = -1;
  let setupModalForced = false;
  let palaceUpgradeOpen = false;
  let lastSelectedId = null;

  const marketState = {
    from: 'wood',
    to: 'gold',
    amt: 100
  };

  const setupState = {
    playerFactionId: 'majapahit',
    kingdomCount: 2,
    difficulty: 'sedang',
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
    // Wide Transport Barge with passenger dots
    kapal_angkut: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M2 14.6l2.5 3.8h15l2.5-3.8H2z" fill="currentColor" opacity="0.92"/><rect x="6" y="10.2" width="12" height="3.6" rx="1" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="8.8" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="15.2" cy="12" r="1" fill="currentColor"/><path d="M3 20.6c2 .8 4-.8 6 0s4-.8 6 0 4-.8 6 0" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>',
    // Bridge arching over river
    jembatan: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M2 11h20M4 11v6M9 11v6M15 11v6M20 11v6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M2 15c2.5-2.6 5.5-2.6 8 0s5.5-2.6 8 0 3.2-1.8 4-1.2" stroke="currentColor" stroke-width="1.4" fill="none" opacity="0.7"/><path d="M2 19c2 .8 4-.8 6 0s4-.8 6 0 4-.8 6 0" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>',
    // Rice Paddy Field / Sawah
    sawah: '<svg class="act-icon" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.7" fill="currentColor" fill-opacity="0.16"/><path d="M12 5v14M3 12h18" stroke="currentColor" stroke-width="1.5"/><path d="M6 9.5l1.5-2M9 9.5l1.5-2M14.5 9.5L16 7.5M17.5 9.5L19 7.5M6 16.5l1.5-2M14.5 16.5L16 14.5" stroke="#8CE878" stroke-width="1.5" stroke-linecap="round"/></svg>',
    // Livestock Ranch / Peternakan
    peternakan: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M3 10.5L9.5 5l6.5 5.5V19H3v-8.5z" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round"/><path d="M15 14h6v5h-6M18 14v5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="18.2" cy="11.2" r="1.5" fill="currentColor"/></svg>',
    // Supermarket / Pasar Konversi SDA
    supermarket: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M4 10l2-5h12l2 5M5 10v9h14v-9" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/><path d="M4 10c0 1.4 1.3 2.5 2.7 2.5S9.3 11.4 9.3 10c0 1.4 1.2 2.5 2.7 2.5s2.7-1.1 2.7-2.5c0 1.4 1.2 2.5 2.6 2.5S20 11.4 20 10" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M9.5 19v-4.2h5V19" stroke="currentColor" stroke-width="1.6"/></svg>',
    // Hospital / Rumah Sakit
    rumah_sakit: '<svg class="act-icon" viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="14" rx="2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 9.5v7M8.5 13h7" stroke="#FF6B5B" stroke-width="2.6" stroke-linecap="round"/></svg>',
    // School / Sekolah (academic building unlocking smart workers)
    sekolah: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M3 10l9-5 9 5-9 5-9-5z" stroke="currentColor" stroke-width="1.8" fill="currentColor" fill-opacity="0.22" stroke-linejoin="round"/><path d="M6 12.2V17c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8v-4.8M21 10v6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
    tech_tembok: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M8 11h8M12 7v8" stroke="currentColor" stroke-width="1.8"/></svg>',
    tech_senjata: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M5 19L19 5M14 5h5v5M5 14l5 5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/></svg>',
    tech_istana: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    // Lv.7 Combat Doctor with medical cross & bag
    dokter: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="9.2" cy="5.4" r="2.2" fill="currentColor"/><path d="M6.2 9.6c0-.9 1.3-1.5 3-1.5s3 .6 3 1.5V16H10.6v5H7.8v-5H6.2V9.6z" fill="currentColor"/><rect x="13.2" y="12.2" width="7.8" height="6.8" rx="1.4" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M15.4 12.2v-1.3h3.4v1.3" stroke="currentColor" stroke-width="1.5"/><path d="M17.1 13.7v3.8M15.2 15.6h3.8" stroke="#62E89B" stroke-width="2" stroke-linecap="round"/></svg>',
    // Modern Rocket-Carrier Soldier (Pembawa Roket Lv.5-7)
    pemanah_roket: '<svg class="act-icon" viewBox="0 0 24 24"><circle cx="7.6" cy="6.2" r="2.2" fill="currentColor"/><path d="M5 10.5c0-.9 1.1-1.5 2.6-1.5s2.6.6 2.6 1.5V16H9.2v5H6.8v-5H5v-5.5z" fill="currentColor"/><rect x="6.5" y="7.8" width="11.5" height="3.2" rx="1" fill="currentColor"/><polygon points="18,6.8 22.5,9.4 18,12" fill="#FF735E"/><path d="M4 9.4l2.5-.6v1.2L4 9.4z" fill="currentColor" opacity="0.7"/></svg>',
    // Bold upward arrow for Palace upgrade button
    upgrade_arrow: '<svg class="act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg>',
    // Tactical command icons (symbol-only)
    cmd_line: '<svg class="act-icon" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="7.5" r="2"/><circle cx="12" cy="7.5" r="2"/><circle cx="19" cy="7.5" r="2"/><circle cx="5" cy="14.5" r="2" opacity="0.82"/><circle cx="12" cy="14.5" r="2" opacity="0.82"/><circle cx="19" cy="14.5" r="2" opacity="0.82"/><path d="M3 19.2h18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/></svg>',
    cmd_home: '<svg class="act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-6.5L20 11"/><path d="M6.5 10.5V19h11v-8.5"/><path d="M12 18v-5.2M9.5 15.2L12 12.7l2.5 2.5"/></svg>',
    cmd_stop: '<svg class="act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="7.9,3 16.1,3 21,7.9 21,16.1 16.1,21 7.9,21 3,16.1 3,7.9" fill="currentColor" fill-opacity="0.18"/><rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor"/></svg>',
    cmd_patrol: '<svg class="act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8h13l-3-3"/><path d="M19 16H6l3 3"/><circle cx="5" cy="8" r="1.4" fill="currentColor"/><circle cx="19" cy="16" r="1.4" fill="currentColor"/></svg>',
    // Separate military facility icons
    pabrik_tank: '<svg class="act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 19V9l5 3V9l5 3V7h8v12H3z"/><rect x="6" y="15" width="10" height="3" rx="1" fill="currentColor" fill-opacity="0.3"/><path d="M16 14.5h4.5"/></svg>',
    pangkalan_udara: '<svg class="act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19h18M5 19V11l7-4 7 4v8"/><path d="M12 10.5l1.2 2.5 3.2 1.2v1.2l-3.2-.6v2.2l-1.2-.4-1.2.4v-2.2l-3.2.6v-1.2l3.2-1.2L12 10.5z" fill="currentColor"/></svg>',
    silo_roket: '<svg class="act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16M7 20V11l5-8 5 8v9"/><path d="M9.5 14h5M12 7v7" stroke="#FF7B61" stroke-width="1.9"/></svg>',
    // 3 Aircraft & 3 Rocket models
    pesawat_tempur: '<svg class="act-icon" viewBox="0 0 24 24"><path d="M12 2l2.4 7 6.8 6.4-2.2 1.2-4.6-2.4v4.4l2.4 1.6v1.4L12 20.5l-4.8 1.1v-1.4l2.4-1.6v-4.4l-4.6 2.4-2.2-1.2L9.6 9 12 2z" fill="currentColor"/></svg>',
    helikopter: '<svg class="act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M12 6v3"/><ellipse cx="10.5" cy="13" rx="5.5" ry="3.4" fill="currentColor" fill-opacity="0.72"/><path d="M16 12.5h5v-3M6.5 18.5h8.5M8 16.2v2.3M13.5 16.2v2.3"/></svg>',
    roket_balistik: '<svg class="act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 2.2l3.8 6.8v9.5l2.2 2.5h-12l2.2-2.5V9L12 2.2z" fill="currentColor" fill-opacity="0.82"/><path d="M10.5 10h3" stroke="#FFE066" stroke-width="1.8"/></svg>',
    roket_anti: '<svg class="act-icon" viewBox="0 0 24 24"><rect x="3" y="15" width="16" height="4" rx="1.2" fill="currentColor"/><circle cx="6.5" cy="19.5" r="1.8" fill="currentColor"/><circle cx="14.5" cy="19.5" r="1.8" fill="currentColor"/><path d="M5.5 14l4.5-6.5M9.5 14l4.5-6.5M13.5 14l4.5-6.5" stroke="#FFE066" stroke-width="2.1" stroke-linecap="round"/></svg>',
    // 3 Tank models (light / heavy)
    tank_ringan: '<svg class="act-icon" viewBox="0 0 24 24"><rect x="4" y="14.5" width="15" height="4.2" rx="2.1" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.28"/><path d="M7 14.5l1.8-4h5l1.8 4H7z" fill="currentColor"/><path d="M14 11.4h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8.5 10.5V7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
    tank_berat: '<svg class="act-icon" viewBox="0 0 24 24"><rect x="2" y="13.5" width="20" height="6" rx="2.8" stroke="currentColor" stroke-width="1.9" fill="currentColor" fill-opacity="0.34"/><path d="M5 13.5l1.8-5.5h8.4l1.8 5.5H5z" fill="currentColor"/><path d="M15 9.6h7M15 12h7" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    // Palace worker shelter in/out icons
    shelter_in: '<svg class="act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-6 8 6v9H4v-9z" fill="currentColor" fill-opacity="0.18"/><path d="M12 17v-6M9 14l3 3 3-3"/></svg>',
    shelter_out: '<svg class="act-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-6 8 6v9H4v-9z" fill="currentColor" fill-opacity="0.18"/><path d="M12 11v6M9 14l3-3 3 3"/></svg>'
  };

  function getUnitIconKey(unitType, weaponTier) {
    const wt = weaponTier || 1;
    if (unitType === 'dokter') return 'dokter';
    if (unitType === 'pemanah') return wt >= 5 ? 'pemanah_roket' : wt >= 4 ? 'rifle' : 'pemanah';
    if (unitType === 'tombak') return wt >= 4 ? 'rifle' : 'tombak';
    if (unitType === 'kavaleri') return wt >= 5 ? 'motor' : 'kavaleri';
    if (unitType === 'pelontar') return wt >= 5 ? 'tank' : wt >= 4 ? 'cannon' : 'pelontar';
    if (unitType === 'tank_ringan') return 'tank_ringan';
    if (unitType === 'tank_berat') return 'tank_berat';
    return (C.UNITS[unitType] && C.UNITS[unitType].icon) || unitType;
  }

  function makeLockMiniBadge(reqLvl) {
    return reqLvl
      ? `<span class="sel-lock-dot" aria-hidden="true">${reqLvl}</span>`
      : '<span class="sel-lock-dot" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3.5" y="7" width="9" height="6.5" rx="1.2"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg></span>';
  }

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

    document.querySelectorAll('#setup-diff-row .count-pill').forEach(pill => {
      pill.classList.toggle('selected', pill.dataset.diff === setupState.difficulty);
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

  function applyLoadingVisual(btn, qInfo, showTimer) {
    if (!btn) return;
    let sweep = btn.querySelector('.load-sweep');
    let bar = btn.querySelector('.load-bar');
    let qBadge = btn.querySelector('.queue-badge');
    let timeEl = btn.querySelector('.load-time');
    const active = !!(qInfo && qInfo.active);
    const count = (qInfo && qInfo.count) ? qInfo.count : 0;
    btn.classList.toggle('is-loading', active);
    if (active) {
      const pct = Math.max(0, Math.min(100, Math.round((qInfo.progress || 0) * 100)));
      if (!sweep) {
        sweep = document.createElement('span');
        sweep.className = 'load-sweep';
        btn.appendChild(sweep);
      }
      sweep.style.setProperty('--p', String(pct));
      if (!bar) {
        bar = document.createElement('span');
        bar.className = 'load-bar';
        bar.innerHTML = '<i></i>';
        btn.appendChild(bar);
      }
      const barFill = bar.querySelector('i');
      if (barFill) barFill.style.width = pct + '%';
      if (showTimer) {
        if (!timeEl) {
          timeEl = document.createElement('span');
          timeEl.className = 'load-time';
          btn.appendChild(timeEl);
        }
        timeEl.textContent = Math.max(1, Math.ceil(qInfo.remaining || 0)) + 'd';
      } else if (timeEl) {
        timeEl.remove();
      }
    } else {
      if (sweep) sweep.remove();
      if (bar) bar.remove();
      if (timeEl) timeEl.remove();
    }
    if (count > 0) {
      if (!qBadge) {
        qBadge = document.createElement('span');
        qBadge.className = 'queue-badge';
        btn.appendChild(qBadge);
      }
      qBadge.textContent = String(count);
    } else if (qBadge) {
      qBadge.remove();
    }
  }

  function renderDockActions(force) {
    const wrap = document.getElementById('dock-actions');
    if (!wrap || !activeTab) return;
    const pid = S.data.playerFactionId;
    const cmdMode = S.data.commandMode || '';
    const wTier = S.data.factionTech.senjata;

    const unitCounts = {};
    let idleWorkers = 0;
    if (activeTab === 'train') {
      S.data.units.forEach(u => {
        if (u.owner !== pid || u.hp <= 0 || u.inTransport || u.inHospital || u.inPalace) return;
        unitCounts[u.type] = (unitCounts[u.type] || 0) + 1;
        if (u.type === 'pekerja' && u.task === 'idle') idleWorkers++;
      });
    }

    let sig = activeTab + '|' + cmdMode + '|' + wTier + '|' + S.data.factionTech.istana + '|';
    if (activeTab === 'train') {
      sig += idleWorkers + '|';
      Object.values(C.UNITS).forEach(u => { sig += (unitCounts[u.id] || 0) + ','; });
    } else if (activeTab === 'cmd') {
      sig += S.data.selectedUnitIds.length;
    }

    wrap.classList.toggle('row-scroll', activeTab === 'train');
    if (force || sig !== lastDockSig) {
      lastDockSig = sig;
      wrap.innerHTML = '';

      if (activeTab === 'train') {
        // Armada: single horizontally scrollable row to inspect & jump camera to owned units!
        Object.values(C.UNITS).forEach(u => {
          const cnt = unitCounts[u.id] || 0;
          const isIdleW = u.id === 'pekerja' && idleWorkers > 0;
          const btn = document.createElement('button');
          btn.dataset.unitType = u.id;
          btn.className = 'act-btn armada-btn' + (cnt === 0 ? ' disabled' : '') + (isIdleW ? ' idle-alert' : '');
          const dispShort = C.getUnitDisplayName(u.id, wTier)
            .replace('Prajurit ', 'P.')
            .replace('Penembak ', 'P.')
            .replace('Pesawat ', 'Psw ')
            .replace('Peluncur ', 'P.');
          const badgeHtml = isIdleW
            ? `<span class="armada-count-badge idle" title="${idleWorkers} menganggur">${cnt}!</span>`
            : (cnt > 0 ? `<span class="armada-count-badge">${cnt}</span>` : '');
          btn.title = u.id === 'pekerja'
            ? `Cari Pekerja (${cnt} total, ${idleWorkers} menganggur)`
            : `Lompat ke ${dispShort} (${cnt})`;
          btn.innerHTML = `${badgeHtml}${ICONS[getUnitIconKey(u.id, wTier)] || ''}<span class="act-name">${dispShort}</span><span class="act-cost">${cnt > 0 ? `${cnt} unit` : '—'}</span>`;
          btn.onclick = () => {
            if (KON.Audio) KON.Audio.unlock();
            if (u.id === 'pekerja') KON.Engine.focusNextWorker();
            else KON.Engine.focusUnitType(u.id);
          };
          wrap.appendChild(btn);
        });
      } else if (activeTab === 'cmd') {
        const cmds = [
          { id: 'line', icon: 'cmd_line', label: 'Baris', fn: () => KON.Engine.issueFormationLine() },
          { id: 'home', icon: 'cmd_home', label: 'Kembali ke Istana', fn: () => KON.Engine.commandReturnHome() },
          { id: 'stop', icon: 'cmd_stop', label: 'Berhenti Menyerang', fn: () => KON.Engine.commandStopAttack() },
          { id: 'patrol', icon: 'cmd_patrol', label: 'Patroli Bolak-Balik', active: cmdMode === 'patrol', fn: () => KON.Engine.startPatrolMode() }
        ];
        cmds.forEach(c => {
          const btn = document.createElement('button');
          btn.className = 'cmd-icon-btn' + (c.active ? ' active-cmd' : '');
          btn.setAttribute('aria-label', c.label);
          btn.title = c.label;
          btn.innerHTML = ICONS[c.icon] || '';
          btn.onclick = () => {
            if (KON.Audio) { KON.Audio.unlock(); }
            c.fn();
            if (c.id === 'patrol' && S.data.commandMode === 'patrol') closePopup();
            else renderDockActions(true);
          };
          wrap.appendChild(btn);
        });
      }
    }
  }

  function renderWorkerBuildStrip(trainRow) {
    const unlocked = Object.values(C.BUILDINGS).filter(b => S.isBuildingUnlocked(b.id).ok);
    const sig = 'wbuild|' + S.data.buildMode + '|' +
      S.data.factionTech.istana + '|' + S.data.factionTech.senjata + '|' + S.data.factionTech.tembok + '|' +
      unlocked.map(b => b.id + (S.canAfford(b.cost) ? '1' : '0')).join('');
    trainRow.classList.remove('hidden', 'market-custom', 'list-panel', 'palace-panel', 'hosp-panel');
    trainRow.classList.add('row-scroll');
    if (trainRow.dataset.sig !== sig) {
      trainRow.dataset.sig = sig;
      trainRow.innerHTML = '';
      unlocked.forEach(b => {
        const affordable = S.canAfford(b.cost);
        const btn = document.createElement('button');
        btn.className = 'sel-train-btn build-strip-btn' +
          (S.data.buildMode === b.id ? ' active-rally' : '') +
          (!affordable ? ' disabled' : '');
        btn.title = `${b.name} (${costLabel(b.cost)})`;
        btn.setAttribute('aria-label', `Bangun ${b.name}`);
        btn.innerHTML = `${ICONS[b.icon] || ''}<span class="bs-name">${b.short}</span><span class="bs-cost">${costLabel(b.cost)}</span>`;
        btn.onclick = ev => {
          ev.stopPropagation();
          if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
          const nextMode = S.data.buildMode === b.id ? null : b.id;
          KON.Engine.setBuildMode(nextMode);
        };
        trainRow.appendChild(btn);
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

    const isInf = S.hasUnlimitedRes && S.hasUnlimitedRes();
    const resW = document.getElementById('res-wood');
    const resF = document.getElementById('res-food');
    const resG = document.getElementById('res-gold');
    resW.textContent = isInf ? '∞' : Math.floor(S.data.resources.wood);
    resF.textContent = isInf ? '∞' : Math.floor(S.data.resources.food);
    resG.textContent = isInf ? '∞' : Math.floor(S.data.resources.gold);
    resW.classList.toggle('cheat-inf', isInf);
    resF.classList.toggle('cheat-inf', isInf);
    resG.classList.toggle('cheat-inf', isInf);
    const pop = S.getPopulation();
    const qTxt = pop.queued > 0 ? `+${pop.queued}` : '';
    document.getElementById('res-pop').textContent = `${pop.used}${qTxt}/${pop.cap}`;

    const eraLbl = C.TECHS.istana.tiers[S.data.factionTech.istana - 1].label;
    const wpnLbl = C.TECHS.senjata.tiers[S.data.factionTech.senjata - 1].label;
    document.getElementById('tier-summary').textContent = `${eraLbl} · ${wpnLbl}`;

    // Sword button turns into pulsing '!' war alert when a battle occurs!
    const raidBtn = document.getElementById('btn-raid');
    if (raidBtn) {
      const showAlert = !!S.data.lastBattle && !S.data.gameOver && !S.data.victory && S.data.started;
      const inCombat = KON.Engine && KON.Engine.isUnderAttack && KON.Engine.isUnderAttack() && !S.data.gameOver && !S.data.victory && S.data.started;
      raidBtn.classList.toggle('war-alert', showAlert);
      raidBtn.classList.toggle('battle-active', inCombat && !showAlert);
      raidBtn.setAttribute('title', showAlert ? 'Perang terjadi! Ketuk untuk ke lokasi' : 'Picu Serbuan Musuh');
      const swordIc = document.getElementById('ic-raid-sword');
      const alertIc = document.getElementById('ic-raid-alert');
      if (swordIc) swordIc.classList.toggle('hidden', showAlert);
      if (alertIc) alertIc.classList.toggle('hidden', !showAlert);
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

    // Day/night & weather now transition automatically (HUD toggles removed)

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
        : (S.data.buildMode === 'dermaga'
          ? 'Harus tepi sungai/laut!'
          : S.data.buildMode === 'jembatan'
            ? 'Harus di sungai/rawa!'
            : 'Tile terhalang!');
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

    const curSelId = S.data.selection ? `${S.data.selection.kind}:${S.data.selection.id}` : null;
    if (curSelId !== lastSelectedId) {
      lastSelectedId = curSelId;
      palaceUpgradeOpen = false;
    }

    if (multiUnits.length > 1 && !S.data.buildMode && !S.data.gameOver && !S.data.victory && !isSetupOpen) {
      selChip.classList.remove('hidden');
      const hasWorkers = multiUnits.some(u => u.type === 'pekerja');
      if (trainRow) {
        if (hasWorkers) {
          renderWorkerBuildStrip(trainRow);
        } else {
          trainRow.classList.add('hidden');
          trainRow.classList.remove('market-custom', 'list-panel', 'palace-panel', 'hosp-panel', 'row-scroll');
          trainRow.dataset.sig = '';
        }
      }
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
        const entTitle = sel.kind === 'unit'
          ? C.getUnitDisplayName(ent.type, ent.tier || ownerWT)
          : (ent.type === 'menara' && ent.level >= 5 ? 'Menara Roket' : def.name);
        document.getElementById('sel-title').textContent = ownerLabel(ent.owner) + entTitle;
        const isBuildingSite = sel.kind === 'building' && ent.underConstruction;
        const buildPct = isBuildingSite ? Math.round((ent.buildProgress || 0) * 100) : 100;
        document.getElementById('sel-sub').textContent =
          sel.kind === 'building'
            ? (isBuildingSite
              ? `Membangun ${buildPct}% · HP ${Math.max(0, Math.round(ent.hp))}/${ent.maxHp}`
              : `Lv.${ent.level} · HP ${Math.max(0, Math.round(ent.hp))}/${ent.maxHp}`)
            : `HP ${Math.max(0, Math.round(ent.hp))}/${ent.maxHp}`;
        document.getElementById('sel-hp-fill').style.width =
          (isBuildingSite ? Math.max(4, Math.min(100, buildPct)) : Math.max(0, Math.min(100, (ent.hp / ent.maxHp) * 100))) + '%';
        const armorPct = Math.round(S.getPlayerArmor(ent.owner) * 100);
        document.getElementById('sel-extra').textContent =
          sel.kind === 'unit'
            ? (ent.holdFire
              ? 'Berhenti menyerang (siaga)'
              : ent.task === 'patrol'
                ? 'Berpatroli bolak-balik'
                : ent.isDoctor
                  ? `Mengobati kawan (${ent.healRate || 28} HP/dtk)`
                  : ent.type === 'pekerja'
                    ? (ent.task === 'build' ? 'Membangun bangunan' : ent.task === 'repair' ? 'Memperbaiki bangunan' : ent.task === 'farm' ? 'Menggarap sawah / ternak' : ent.task === 'hunt' ? 'Berburu hewan' : (ent.task === 'gather' || ent.task === 'return' ? 'Mengumpulkan SDA' : 'Pilih bangunan di bawah untuk membangun'))
                    : ent.type === 'perahu_ikan'
                      ? (ent.task === 'gather' || ent.task === 'return' ? 'Menangkap ikan (tak habis)' : 'Ketuk titik ikan')
                      : ent.isTransport
                        ? (ent.isAir
                          ? `Muatan ${(ent.passengers || []).length}/${ent.capacity || 6} · Ketuk daratan untuk mendarat`
                          : `Muatan ${(ent.passengers || []).length}/${ent.capacity || 8} · Ketuk pantai untuk turun`)
                        : ent.type === 'kapal_perang'
                          ? `Meriam ${ent.attack}`
                          : ent.isAir
                            ? `Serangan Udara ${ent.attack}`
                            : ent.isRocket
                              ? `Roket Area ${ent.attack}`
                              : (ent.type === 'pemanah' && (ent.tier || ownerWT) >= 5)
                                ? `Roket Area ${ent.attack} · Zirah ${armorPct}%`
                                : (ent.type === 'pelontar' || ent.type === 'tank_ringan' || ent.type === 'tank_berat')
                                  ? `Area ${ent.attack} · Zirah ${armorPct}%`
                                  : `ATK ${ent.attack} · Zirah ${armorPct}%`)
            : (isBuildingSite
              ? `Proses ${buildPct}% — pilih pekerja & ketuk untuk percepat`
              : (isMine && ent.type === 'pendopo'
              ? (palaceUpgradeOpen ? 'Pilih upgrade kerajaan' : `Pertahanan aktif · Berlindung ${(ent.garrison || []).length}`)
              : isMine && ent.type === 'barak'
                ? 'Ketuk peta untuk bendera pasukan'
                : isMine && ent.type === 'pabrik_tank'
                  ? '3 Jenis Tank · Ketuk peta untuk bendera'
                  : isMine && ent.type === 'pangkalan_udara'
                    ? '3 Model Udara · Ketuk peta untuk bendera'
                    : isMine && ent.type === 'silo_roket'
                      ? '3 Model Roket · Ketuk peta untuk bendera'
                      : isMine && ent.type === 'dermaga'
                        ? 'Armada sungai & laut'
                        : (ent.type === 'peternakan' || ent.type === 'sawah')
                          ? (() => {
                            const fDef = C.BUILDINGS[ent.type];
                            const wCnt = S.data.units.filter(u => u.hp > 0 && u.type === 'pekerja' && u.farmBuildingId === ent.id && u.task === 'farm').length;
                            const rate = (fDef.foodPerSec + (ent.level - 1) * 0.8) * wCnt;
                            return wCnt > 0
                              ? `Pekerja ${wCnt}/${fDef.maxWorkers || 3} · +${rate.toFixed(1)} Pangan/dtk`
                              : 'Butuh pekerja — pilih pekerja & ketuk!';
                          })()
                          : ent.type === 'supermarket'
                            ? 'Pilih jumlah & tukar SDA'
                            : ent.type === 'rumah_sakit'
                              ? `Dirawat ${(ent.garrison || []).length}/${C.BUILDINGS.rumah_sakit.healCap || 6}`
                              : ent.type === 'sekolah'
                                ? 'Pekerja pintar: otomatis selesai, perbaiki & balance SDA'
                                : ent.type === 'jembatan'
                                  ? 'Jembatan penyeberangan'
                                  : (ent.type === 'menara' ? (ent.level >= 5 ? 'Menara roket pertahanan' : 'Menara pertahanan') : 'Bangunan')));

        if (trainRow && sel.kind === 'building' && isBuildingSite) {
          trainRow.classList.add('hidden');
          trainRow.classList.remove('market-custom', 'list-panel', 'palace-panel', 'hosp-panel');
          trainRow.dataset.sig = '';
        } else if (trainRow && sel.kind === 'building' && isMine && ent.type === 'pendopo') {
          const popFull = (pop.used + (pop.queued || 0)) >= pop.cap;
          const ft = S.data.factionTech;
          const techSig = Object.values(C.TECHS).map(t => {
            const l = ft[t.id];
            return l + (l < 7 && S.canAfford(t.tiers[l].cost) ? '1' : '0');
          }).join('');
          const shelteredCnt = (ent.garrison || []).length;
          const sig = 'palace|' + ent.id + '|' + popFull + '|' + shelteredCnt + '|' + (palaceUpgradeOpen ? 'U' : 'C') + '|' +
            (S.canAfford(C.UNITS.pekerja.cost) ? '1' : '0') + '|' + techSig;
          trainRow.classList.remove('hidden', 'market-custom', 'list-panel', 'hosp-panel', 'row-scroll');
          trainRow.classList.add('palace-panel');
          if (trainRow.dataset.sig !== sig) {
            trainRow.dataset.sig = sig;
            trainRow.innerHTML = '';

            const topRow = document.createElement('div');
            topRow.className = 'palace-top-row';

            const wDef = C.UNITS.pekerja;
            const wOk = !popFull && S.canAfford(wDef.cost);
            const wBtn = document.createElement('button');
            wBtn.dataset.unitType = 'pekerja';
            wBtn.className = 'sel-train-btn' + (wOk ? '' : ' disabled');
            wBtn.disabled = !wOk;
            wBtn.setAttribute('aria-label', `Latih Pekerja (${costLabel(wDef.cost)})`);
            wBtn.title = `Pekerja (${costLabel(wDef.cost)})`;
            wBtn.innerHTML = ICONS.pekerja;
            wBtn.onclick = ev => {
              ev.stopPropagation();
              if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
              KON.Engine.trainUnit('pekerja', ent.id);
            };
            topRow.appendChild(wBtn);

            // Upgrade Up-Arrow button inside Palace
            const upBtn = document.createElement('button');
            upBtn.className = 'sel-train-btn palace-upg-btn' + (palaceUpgradeOpen ? ' active-upg' : '');
            upBtn.setAttribute('aria-label', 'Upgrade Kerajaan');
            upBtn.title = 'Upgrade Bangunan & Senjata (Lv.1–Lv.7)';
            upBtn.innerHTML = ICONS.upgrade_arrow;
            upBtn.onclick = ev => {
              ev.stopPropagation();
              if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
              palaceUpgradeOpen = !palaceUpgradeOpen;
              trainRow.dataset.sig = '';
              sync();
            };
            topRow.appendChild(upBtn);

            // Shelter ALL workers inside Palace during war
            const inBtn = document.createElement('button');
            inBtn.className = 'sel-train-btn rally-btn';
            inBtn.setAttribute('aria-label', 'Masukkan Semua Pekerja');
            inBtn.title = 'Masukkan Semua Pekerja (berlindung)';
            inBtn.innerHTML = ICONS.shelter_in;
            inBtn.onclick = ev => {
              ev.stopPropagation();
              if (KON.Audio) { KON.Audio.unlock(); }
              KON.Engine.shelterAllWorkers(ent.id);
            };
            topRow.appendChild(inBtn);

            // Release ALL sheltered workers back to work
            const outBtn = document.createElement('button');
            outBtn.className = 'sel-train-btn rally-btn' + (shelteredCnt === 0 ? ' disabled' : '');
            outBtn.disabled = shelteredCnt === 0;
            outBtn.setAttribute('aria-label', 'Keluarkan Semua Pekerja');
            outBtn.title = `Keluarkan Semua Pekerja (${shelteredCnt} di dalam)`;
            outBtn.innerHTML = ICONS.shelter_out + (shelteredCnt > 0 ? `<span class="palace-shelter-badge">${shelteredCnt}</span>` : '');
            outBtn.onclick = ev => {
              ev.stopPropagation();
              if (KON.Audio) { KON.Audio.unlock(); }
              KON.Engine.releaseAllWorkers(ent.id);
            };
            topRow.appendChild(outBtn);

            trainRow.appendChild(topRow);

            if (palaceUpgradeOpen) {
              const strip = document.createElement('div');
              strip.className = 'palace-upg-strip';
              Object.values(C.TECHS).forEach(t => {
                const curLvl = ft[t.id];
                const maxed = curLvl >= 7;
                const nextTier = !maxed ? t.tiers[curLvl] : null;
                const affordable = nextTier ? S.canAfford(nextTier.cost) : false;
                const uBtn = document.createElement('button');
                uBtn.dataset.techId = t.id;
                uBtn.className = 'palace-upg-item' + (maxed ? ' maxed' : !affordable ? ' disabled' : '');
                const label = nextTier ? nextTier.label : t.tiers[6].label;
                uBtn.title = maxed ? `${t.name} Maksimal` : `${t.name}: ${label} (${costLabel(nextTier.cost)})`;
                uBtn.innerHTML = `<span class="act-lvl">Lv.${curLvl}</span>${ICONS['tech_' + t.id] || ''}<span class="act-name">${label}</span><span class="act-cost">${maxed ? 'PENUH' : costLabel(nextTier.cost)}</span>`;
                uBtn.onclick = ev => {
                  ev.stopPropagation();
                  if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
                  KON.Engine.upgradeTech(t.id);
                };
                strip.appendChild(uBtn);
              });
              trainRow.appendChild(strip);
            }
          }

          // Update Palace worker & upgrade loading sweeps/badges in place
          const wBtnLive = trainRow.querySelector('.sel-train-btn[data-unit-type="pekerja"]');
          applyLoadingVisual(wBtnLive, S.getBuildingQueueInfo(ent.id, 'pekerja'), false);

          const upKeys = Object.keys(S.data.techQueues || {});
          let topUpg = { active: false, progress: 0, remaining: 0, count: upKeys.length };
          upKeys.forEach(tid => {
            const tq = S.getTechQueueInfo(tid);
            if (!topUpg.active || tq.progress > topUpg.progress) {
              topUpg = { active: true, progress: tq.progress, remaining: tq.remaining, count: upKeys.length };
            }
          });
          applyLoadingVisual(trainRow.querySelector('.palace-upg-btn'), topUpg, false);

          trainRow.querySelectorAll('.palace-upg-item[data-tech-id]').forEach(btn => {
            applyLoadingVisual(btn, S.getTechQueueInfo(btn.dataset.techId), true);
          });
        } else if (trainRow && sel.kind === 'building' && isMine &&
          (ent.type === 'barak' || ent.type === 'pabrik_tank' || ent.type === 'pangkalan_udara' || ent.type === 'silo_roket' || ent.type === 'dermaga')) {
          const TRAIN_MAP = {
            barak: ['tombak', 'pemanah', 'kavaleri'],
            pabrik_tank: ['tank_ringan', 'pelontar', 'tank_berat'],
            pangkalan_udara: ['pesawat', 'pesawat_tempur', 'helikopter'],
            silo_roket: ['roket', 'roket_balistik', 'roket_anti'],
            dermaga: ['perahu_ikan', 'kapal_perang', 'kapal_angkut']
          };
          const trainList = TRAIN_MAP[ent.type] || [];
          const popFull = (pop.used + (pop.queued || 0)) >= pop.cap;
          const playerWT = S.data.factionTech.senjata;
          const sig = 'train|' + ent.id + '|' + popFull + '|' + S.data.factionTech.istana + '|' + playerWT + '|' +
            trainList.map(ut => (S.isUnitUnlocked(ut).ok ? 'u' : 'l') + (S.canAfford(C.UNITS[ut].cost) ? '1' : '0')).join('');
          trainRow.classList.remove('hidden', 'market-custom', 'list-panel', 'palace-panel', 'hosp-panel', 'row-scroll');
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
              btn.dataset.unitType = ut;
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
          }

          // Update Barak/Dermaga unit loading sweeps & queue count badges in place
          trainRow.querySelectorAll('.sel-train-btn[data-unit-type]').forEach(btn => {
            applyLoadingVisual(btn, S.getBuildingQueueInfo(ent.id, btn.dataset.unitType), false);
          });
        } else if (trainRow && sel.kind === 'building' && isMine && ent.type === 'supermarket') {
          const resLabels = { wood: 'Kayu', food: 'Pangan', gold: 'Emas' };
          const resTags = { wood: 'K', food: 'P', gold: 'E' };
          trainRow.classList.remove('hidden', 'list-panel', 'palace-panel', 'hosp-panel');
          trainRow.classList.add('market-custom');

          const mktSig = 'mkt-custom|' + ent.id;
          const refreshMarketPreview = () => {
            if (marketState.from === marketState.to) {
              marketState.to = marketState.from === 'gold' ? 'wood' : 'gold';
            }
            const avail = Math.floor(S.data.resources[marketState.from] || 0);
            const rawAmt = Math.max(0, Math.floor(Number(marketState.amt) || 0));
            const outAmt = C.calcMarketOutput(marketState.from, marketState.to, rawAmt);
            const canTrade = rawAmt > 0 && rawAmt <= avail && outAmt > 0 && marketState.from !== marketState.to;
            trainRow.querySelectorAll('.mkt-from-btn').forEach(b => {
              b.classList.toggle('active', b.dataset.res === marketState.from);
            });
            trainRow.querySelectorAll('.mkt-to-btn').forEach(b => {
              const r = b.dataset.res;
              b.classList.toggle('active', r === marketState.to);
              b.disabled = (r === marketState.from);
            });
            const prevEl = trainRow.querySelector('.mkt-preview');
            if (prevEl) {
              prevEl.textContent = rawAmt > 0
                ? `-${rawAmt}${resTags[marketState.from]} → +${outAmt}${resTags[marketState.to]} (stok ${avail})`
                : `Stok ${resLabels[marketState.from]}: ${avail}`;
            }
            const goBtn = trainRow.querySelector('.mkt-confirm');
            if (goBtn) {
              goBtn.disabled = !canTrade;
              goBtn.classList.toggle('disabled', !canTrade);
            }
          };

          if (trainRow.dataset.sig !== mktSig) {
            trainRow.dataset.sig = mktSig;
            trainRow.innerHTML = '';

            const pairRow = document.createElement('div');
            pairRow.className = 'mkt-pair-row';

            const fromGrp = document.createElement('div');
            fromGrp.className = 'mkt-res-group';
            ['wood', 'food', 'gold'].forEach(r => {
              const b = document.createElement('button');
              b.type = 'button';
              b.className = 'mkt-res-btn mkt-from-btn';
              b.dataset.res = r;
              b.textContent = resTags[r];
              b.title = `Dari ${resLabels[r]}`;
              b.onclick = ev => {
                ev.stopPropagation();
                if (KON.Audio) KON.Audio.play('click');
                marketState.from = r;
                if (marketState.to === r) marketState.to = r === 'gold' ? 'wood' : 'gold';
                refreshMarketPreview();
              };
              fromGrp.appendChild(b);
            });

            const arrow = document.createElement('span');
            arrow.className = 'mkt-arrow';
            arrow.textContent = '→';

            const toGrp = document.createElement('div');
            toGrp.className = 'mkt-res-group';
            ['wood', 'food', 'gold'].forEach(r => {
              const b = document.createElement('button');
              b.type = 'button';
              b.className = 'mkt-res-btn mkt-to-btn';
              b.dataset.res = r;
              b.textContent = resTags[r];
              b.title = `Ke ${resLabels[r]}`;
              b.onclick = ev => {
                ev.stopPropagation();
                if (r === marketState.from) return;
                if (KON.Audio) KON.Audio.play('click');
                marketState.to = r;
                refreshMarketPreview();
              };
              toGrp.appendChild(b);
            });

            pairRow.appendChild(fromGrp);
            pairRow.appendChild(arrow);
            pairRow.appendChild(toGrp);
            trainRow.appendChild(pairRow);

            const amtRow = document.createElement('div');
            amtRow.className = 'mkt-amt-row';
            const input = document.createElement('input');
            input.type = 'number';
            input.min = '1';
            input.step = '10';
            input.inputMode = 'numeric';
            input.className = 'mkt-input';
            input.value = String(marketState.amt || 100);
            input.setAttribute('aria-label', 'Jumlah tukar sumber daya');
            input.addEventListener('pointerdown', ev => ev.stopPropagation());
            input.addEventListener('click', ev => ev.stopPropagation());
            input.addEventListener('input', () => {
              marketState.amt = Math.max(0, Math.floor(Number(input.value) || 0));
              refreshMarketPreview();
            });
            amtRow.appendChild(input);

            [50, 100, 'MAX'].forEach(v => {
              const chip = document.createElement('button');
              chip.type = 'button';
              chip.className = 'mkt-chip';
              chip.textContent = v === 'MAX' ? 'MAX' : `+${v}`;
              chip.onclick = ev => {
                ev.stopPropagation();
                if (KON.Audio) KON.Audio.play('click');
                const avail = Math.floor(S.data.resources[marketState.from] || 0);
                marketState.amt = v === 'MAX' ? Math.max(0, avail) : Math.min(avail > 0 ? Math.max(avail, v) : 9999, (marketState.amt || 0) + v);
                input.value = String(marketState.amt);
                refreshMarketPreview();
              };
              amtRow.appendChild(chip);
            });
            trainRow.appendChild(amtRow);

            const footRow = document.createElement('div');
            footRow.className = 'mkt-foot';
            const prev = document.createElement('span');
            prev.className = 'mkt-preview';
            const goBtn = document.createElement('button');
            goBtn.type = 'button';
            goBtn.className = 'list-action-btn mkt-confirm';
            goBtn.textContent = 'Tukar';
            goBtn.onclick = ev => {
              ev.stopPropagation();
              if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
              KON.Engine.tradeResourceCustom(marketState.from, marketState.to, marketState.amt);
              refreshMarketPreview();
            };
            footRow.appendChild(prev);
            footRow.appendChild(goBtn);
            trainRow.appendChild(footRow);
          }
          refreshMarketPreview();
        } else if (trainRow && sel.kind === 'building' && isMine && ent.type === 'rumah_sakit') {
          const occ = (ent.garrison || []).map(uid => S.data.units.find(x => x.id === uid && x.hp > 0)).filter(Boolean);
          const popFull = (pop.used + (pop.queued || 0)) >= pop.cap;
          const docUnlock = S.isUnitUnlocked('dokter');
          const docAfford = S.canAfford(C.UNITS.dokter.cost);
          const sig = 'hosp|' + ent.id + '|' + (docUnlock.ok ? 'u' : 'l') + (docAfford ? '1' : '0') + popFull + '|' +
            occ.map(u => u.id + ':' + Math.round((u.hp / u.maxHp) * 20)).join(',');
          trainRow.classList.remove('hidden', 'market-custom', 'palace-panel');
          trainRow.classList.add('list-panel', 'hosp-panel');
          if (trainRow.dataset.sig !== sig) {
            trainRow.dataset.sig = sig;
            trainRow.innerHTML = '';

            // Combat Doctor training header (Lv.7)
            const topBar = document.createElement('div');
            topBar.className = 'hosp-top-bar';
            const docBtn = document.createElement('button');
            docBtn.dataset.unitType = 'dokter';
            const docOk = docUnlock.ok && !popFull && docAfford;
            docBtn.className = 'sel-train-btn' + (!docUnlock.ok ? ' locked' : (docOk ? '' : ' disabled'));
            docBtn.disabled = !docUnlock.ok ? false : !docOk;
            const docLabel = docUnlock.ok
              ? `Dokter Tempur (${costLabel(C.UNITS.dokter.cost)})`
              : `Dokter Tempur — ${docUnlock.reason}`;
            docBtn.setAttribute('aria-label', docLabel);
            docBtn.title = docLabel;
            docBtn.innerHTML = ICONS.dokter + (!docUnlock.ok ? makeLockMiniBadge(7) : '');
            docBtn.onclick = ev => {
              ev.stopPropagation();
              if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
              KON.Engine.trainUnit('dokter', ent.id);
            };
            const docMeta = document.createElement('div');
            docMeta.className = 'hosp-doc-info';
            docMeta.innerHTML = `<strong>Dokter Tempur</strong><small>${docUnlock.ok ? costLabel(C.UNITS.dokter.cost) + ' · Obat di medan' : 'Butuh Istana Lv.7'}</small>`;
            topBar.appendChild(docBtn);
            topBar.appendChild(docMeta);
            trainRow.appendChild(topBar);

            if (occ.length === 0) {
              const empty = document.createElement('div');
              empty.className = 'list-empty';
              empty.textContent = 'Kosong — pilih pasukan lalu ketuk Rumah Sakit';
              trainRow.appendChild(empty);
            } else {
              occ.forEach(u => {
                const wt = u.tier || S.getFactionTech(u.owner).senjata;
                const pct = Math.max(0, Math.min(100, Math.round((u.hp / u.maxHp) * 100)));
                const item = document.createElement('div');
                item.className = 'list-item';
                item.innerHTML = `<span class="list-item-ic">${ICONS[getUnitIconKey(u.type, wt)] || ''}</span><span class="list-item-name">${C.getUnitDisplayName(u.type, wt)}<small class="list-hp-bar"><i style="width:${pct}%"></i></small></span><span class="list-item-pct">${pct}%</span>`;
                const outBtn = document.createElement('button');
                outBtn.className = 'list-action-btn';
                outBtn.textContent = 'Keluar';
                outBtn.onclick = ev => {
                  ev.stopPropagation();
                  if (KON.Audio) KON.Audio.play('click');
                  KON.Engine.ejectFromHospital(ent.id, u.id);
                };
                item.appendChild(outBtn);
                trainRow.appendChild(item);
              });
              if (occ.length > 1) {
                const allBtn = document.createElement('button');
                allBtn.className = 'list-all-btn';
                allBtn.textContent = 'Keluarkan Semua';
                allBtn.onclick = ev => {
                  ev.stopPropagation();
                  if (KON.Audio) KON.Audio.play('click');
                  KON.Engine.ejectFromHospital(ent.id, null);
                };
                trainRow.appendChild(allBtn);
              }
            }
          }
          // Live loading sweep & queue badge for Dokter Tempur
          applyLoadingVisual(trainRow.querySelector('.sel-train-btn[data-unit-type="dokter"]'), S.getBuildingQueueInfo(ent.id, 'dokter'), false);
        } else if (trainRow && sel.kind === 'unit' && isMine && ent.isTransport) {
          const pax = (ent.passengers || []).map(uid => S.data.units.find(x => x.id === uid && x.hp > 0)).filter(Boolean);
          const sig = 'ship|' + ent.id + '|' + pax.map(u => u.id + ':' + Math.round((u.hp / u.maxHp) * 20)).join(',');
          trainRow.classList.remove('hidden', 'market-custom', 'palace-panel', 'hosp-panel');
          trainRow.classList.add('list-panel');
          if (trainRow.dataset.sig !== sig) {
            trainRow.dataset.sig = sig;
            trainRow.innerHTML = '';
            if (pax.length === 0) {
              trainRow.innerHTML = `<div class="list-empty">Kosong — pilih pasukan/pekerja lalu ketuk ${ent.isAir ? 'helikopter' : 'kapal'} ini</div>`;
            } else {
              pax.forEach(u => {
                const wt = u.tier || S.getFactionTech(u.owner).senjata;
                const pct = Math.max(0, Math.min(100, Math.round((u.hp / u.maxHp) * 100)));
                const item = document.createElement('div');
                item.className = 'list-item';
                item.innerHTML = `<span class="list-item-ic">${ICONS[getUnitIconKey(u.type, wt)] || ''}</span><span class="list-item-name">${C.getUnitDisplayName(u.type, wt)}<small class="list-hp-bar"><i style="width:${pct}%"></i></small></span><span class="list-item-pct">${pct}%</span>`;
                const outBtn = document.createElement('button');
                outBtn.className = 'list-action-btn';
                outBtn.textContent = 'Turun';
                outBtn.onclick = ev => {
                  ev.stopPropagation();
                  if (KON.Audio) KON.Audio.play('click');
                  KON.Engine.unloadFromTransport(ent.id, u.id);
                };
                item.appendChild(outBtn);
                trainRow.appendChild(item);
              });
              if (pax.length > 1) {
                const allBtn = document.createElement('button');
                allBtn.className = 'list-all-btn';
                allBtn.textContent = 'Turunkan Semua';
                allBtn.onclick = ev => {
                  ev.stopPropagation();
                  if (KON.Audio) KON.Audio.play('click');
                  KON.Engine.unloadFromTransport(ent.id, null);
                };
                trainRow.appendChild(allBtn);
              }
            }
          }
        } else if (trainRow && sel.kind === 'unit' && isMine && ent.type === 'pekerja') {
          renderWorkerBuildStrip(trainRow);
        } else if (trainRow) {
          trainRow.classList.add('hidden');
          trainRow.classList.remove('market-custom', 'list-panel', 'palace-panel', 'hosp-panel', 'row-scroll');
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
    document.body.classList.remove('popup-open');
    const popup = document.getElementById('dock-popup');
    if (popup) popup.classList.add('hidden');
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  }

  function openPopup(tab) {
    const popup = document.getElementById('dock-popup');
    const title = document.getElementById('dock-popup-title');
    if (activeTab === tab) { closePopup(); return; }
    activeTab = tab;
    document.body.classList.add('popup-open');
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    if (title) title.textContent = tab === 'train' ? 'Armada' : 'Perintah';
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
    document.querySelectorAll('#setup-diff-row .count-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
        setupState.difficulty = pill.dataset.diff || 'sedang';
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
          difficulty: setupState.difficulty,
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

    // Centered Exit / Restart confirmation modal
    const exitBtn = document.getElementById('btn-exit');
    const exitModal = document.getElementById('exit-modal');
    const exitRestartBtn = document.getElementById('btn-exit-restart');
    const exitMenuBtn = document.getElementById('btn-exit-menu');
    const exitCancelBtn = document.getElementById('btn-exit-cancel');
    if (exitBtn && exitModal) {
      exitBtn.addEventListener('click', () => {
        if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
        closePopup();
        exitModal.classList.remove('hidden');
      });
      exitModal.addEventListener('click', ev => {
        if (ev.target === exitModal) exitModal.classList.add('hidden');
      });
    }
    if (exitRestartBtn && exitModal) {
      exitRestartBtn.addEventListener('click', () => {
        if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
        exitModal.classList.add('hidden');
        setupModalForced = false;
        closePopup();
        KON.Engine.restartGame();
      });
    }
    if (exitMenuBtn && exitModal) {
      exitMenuBtn.addEventListener('click', () => {
        if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
        exitModal.classList.add('hidden');
        closePopup();
        setupModalForced = true;
        renderSetupModal();
        sync();
      });
    }
    if (exitCancelBtn && exitModal) {
      exitCancelBtn.addEventListener('click', () => {
        if (KON.Audio) KON.Audio.play('click');
        exitModal.classList.add('hidden');
      });
    }

    window.addEventListener('orientationchange', () => {
      lastHudBottom = -1;
      setTimeout(syncHudOffsets, 120);
      setTimeout(syncHudOffsets, 320);
    });

    document.getElementById('btn-raid').addEventListener('click', () => {
      if (KON.Audio) KON.Audio.unlock();
      if (S.data.lastBattle && !S.data.gameOver && !S.data.victory && S.data.started) {
        KON.Engine.jumpToBattle();
      } else {
        if (KON.Audio) KON.Audio.play('click');
        KON.Engine.triggerRaidWave();
      }
    });

    // Volume popover (independent FX & Background Music sliders + Mute button)
    const audioBtn = document.getElementById('btn-audio');
    const volPop = document.getElementById('volume-popover');
    const volSfx = document.getElementById('vol-sfx');
    const volBgm = document.getElementById('vol-bgm');
    const volSfxVal = document.getElementById('vol-sfx-val');
    const volBgmVal = document.getElementById('vol-bgm-val');
    const volMuteBtn = document.getElementById('btn-vol-mute');

    const syncVolumePopover = () => {
      if (!KON.Audio) return;
      const sv = Math.round((KON.Audio.getSfxVolume ? KON.Audio.getSfxVolume() : 0.85) * 100);
      const bv = Math.round((KON.Audio.getBgmVolume ? KON.Audio.getBgmVolume() : 0.75) * 100);
      const m = KON.Audio.isMuted();
      if (volSfx) volSfx.value = String(sv);
      if (volBgm) volBgm.value = String(bv);
      if (volSfxVal) volSfxVal.textContent = sv + '%';
      if (volBgmVal) volBgmVal.textContent = bv + '%';
      if (volMuteBtn) {
        volMuteBtn.textContent = m ? 'Aktifkan' : 'Mute';
        volMuteBtn.classList.toggle('muted', m);
      }
    };

    if (audioBtn && volPop) {
      audioBtn.addEventListener('click', ev => {
        ev.stopPropagation();
        if (KON.Audio) KON.Audio.unlock();
        syncVolumePopover();
        volPop.classList.toggle('hidden');
      });
      volPop.addEventListener('click', ev => ev.stopPropagation());
      document.addEventListener('click', () => {
        if (!volPop.classList.contains('hidden')) volPop.classList.add('hidden');
      });
    }
    if (volSfx) {
      volSfx.addEventListener('input', () => {
        const pct = parseInt(volSfx.value, 10) || 0;
        if (volSfxVal) volSfxVal.textContent = pct + '%';
        if (KON.Audio && KON.Audio.setSfxVolume) {
          KON.Audio.unlock();
          KON.Audio.setSfxVolume(pct / 100);
        }
      });
    }
    if (volBgm) {
      volBgm.addEventListener('input', () => {
        const pct = parseInt(volBgm.value, 10) || 0;
        if (volBgmVal) volBgmVal.textContent = pct + '%';
        if (KON.Audio && KON.Audio.setBgmVolume) {
          KON.Audio.unlock();
          KON.Audio.setBgmVolume(pct / 100);
        }
      });
    }
    if (volMuteBtn) {
      volMuteBtn.addEventListener('click', () => {
        if (!KON.Audio) return;
        KON.Audio.unlock();
        const muted = KON.Audio.toggleMute();
        syncVolumePopover();
        showToast(muted ? 'Audio dimatikan' : 'Audio & musik aktif');
        sync();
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

    // Minimal Cheat Input Bar (dropdown appears ONLY when typing 'cheat'; closes on Kirim!)
    const CHEAT_ITEMS = [
      { code: 'daging', desc: '+1000 Pangan' },
      { code: 'kayu', desc: '+1000 Kayu' },
      { code: 'emas', desc: '+1000 Emas' },
      { code: 'kesuwen', desc: 'Bangun, latih & upgrade instan (Anda)' },
      { code: 'melek', desc: 'Buka peta (bangunan & medan saja)' },
      { code: 'pintar', desc: 'Pekerja otomatis pintar & perbaiki' },
      { code: 'sugih', desc: 'SDA Anda unlimited' },
      { code: 'kaya', desc: 'Semua kerajaan unlimited' },
      { code: 'normal', desc: 'Matikan semua cheat', reset: true }
    ];
    const chatModal = document.getElementById('chat-modal');
    const chatBtn = document.getElementById('btn-chat');
    const chatInput = document.getElementById('chat-input');
    const chatSend = document.getElementById('btn-chat-send');
    const cheatList = document.getElementById('chat-cheat-list');

    const closeChatBar = () => {
      if (chatInput) chatInput.value = '';
      if (cheatList) cheatList.classList.add('hidden');
      if (chatModal) chatModal.classList.add('hidden');
    };

    const renderCheatDropdown = () => {
      if (!cheatList || !chatInput) return;
      const q = String(chatInput.value || '').trim().toLowerCase();
      if (!q.startsWith('cheat')) {
        cheatList.classList.add('hidden');
        return;
      }
      if (!cheatList.dataset.built) {
        cheatList.dataset.built = '1';
        cheatList.innerHTML = '';
        CHEAT_ITEMS.forEach(item => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'chat-cheat-item' + (item.reset ? ' reset' : '');
          btn.setAttribute('role', 'option');
          btn.innerHTML = `<span class="cheat-code">${item.code}</span><span class="cheat-desc">${item.desc}</span>`;
          btn.addEventListener('click', ev => {
            ev.stopPropagation();
            if (KON.Audio) KON.Audio.play('click');
            chatInput.value = item.code;
            cheatList.classList.add('hidden');
            chatInput.focus();
          });
          cheatList.appendChild(btn);
        });
      }
      cheatList.classList.remove('hidden');
    };

    const submitChat = () => {
      const clean = chatInput ? String(chatInput.value || '').trim() : '';
      if (clean && clean.toLowerCase() !== 'cheat') {
        if (KON.Audio) KON.Audio.unlock();
        const res = KON.Engine.applyCheatCode(clean);
        if (res && res.message) showToast(res.message);
      }
      closeChatBar();
    };

    if (chatBtn && chatModal) {
      chatBtn.addEventListener('click', () => {
        if (KON.Audio) { KON.Audio.unlock(); KON.Audio.play('click'); }
        const wasHidden = chatModal.classList.contains('hidden');
        if (wasHidden) {
          chatModal.classList.remove('hidden');
          if (cheatList) cheatList.classList.add('hidden');
          setTimeout(() => { if (chatInput) chatInput.focus(); }, 60);
        } else {
          closeChatBar();
        }
      });
      chatModal.addEventListener('click', ev => {
        if (ev.target === chatModal) closeChatBar();
      });
    }
    if (chatSend) chatSend.addEventListener('click', submitChat);
    if (chatInput) {
      chatInput.addEventListener('input', renderCheatDropdown);
      chatInput.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          submitChat();
        } else if (ev.key === 'Escape') {
          closeChatBar();
        }
      });
    }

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
    if (S.data.commandMode) {
      S.data.commandMode = null;
      sync();
      return true;
    }
    if (S.data.rallyMode) {
      S.data.rallyMode = null;
      sync();
      return true;
    }
    const chatModal = document.getElementById('chat-modal');
    if (chatModal && !chatModal.classList.contains('hidden')) {
      chatModal.classList.add('hidden');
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
