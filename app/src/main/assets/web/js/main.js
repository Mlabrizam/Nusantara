/**
 * Bootstrap Kingdom of Nusantara — 3D RTS Prototype
 */
(function () {
  // Ekspor global fungsi efek tempur sesuai spesifikasi
  window.spawnCombatEffect = function (type, startPos, endPos) {
    KON.FX.spawnCombatEffect(type, startPos, endPos);
    KON.Network.emit('spawnCombatEffect', { fxType: type, startPos, endPos });
  };

  // Safe area insets dari Android MainActivity
  window.__applySafeInsets = function (top, right, bottom, left) {
    const root = document.documentElement.style;
    root.setProperty('--safe-top', (top || 0) + 'px');
    root.setProperty('--safe-right', (right || 0) + 'px');
    root.setProperty('--safe-bottom', (bottom || 0) + 'px');
    root.setProperty('--safe-left', (left || 0) + 'px');
  };

  // Back button handler dari Android
  window.__handleBack = function () {
    if (KON.UI.closeModalIfOpen()) return true;
    if (KON.State.data.buildMode) {
      KON.Engine.setBuildMode(null);
      return true;
    }
    if (KON.State.data.selectMode) {
      KON.Engine.toggleSelectMode();
      return true;
    }
    if (KON.State.data.selection || KON.State.data.selectedUnitIds.length > 0) {
      KON.Engine.clearSelection();
      return true;
    }
    return false;
  };

  function boot() {
    const container = document.getElementById('canvas-container');
    try {
      if (KON.Audio) {
        KON.Audio.init();
        window.addEventListener('pointerdown', () => KON.Audio.unlock(), { once: true });
      }
      KON.UI.init();
      KON.Engine.init(container, KON.UI.sync, KON.UI.showToast);

      // Hide splash smoothly once first WebGL frame renders
      const splash = document.getElementById('title-splash');
      setTimeout(() => {
        if (splash) {
          splash.classList.add('fade-out');
          setTimeout(() => splash.remove(), 600);
        }
        KON.UI.showToast('Selamat datang di Kingdom of Nusantara');
      }, 450);
    } catch (err) {
      const splash = document.querySelector('.splash-loading');
      if (splash) splash.textContent = 'WebGL Error: ' + err.message;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
