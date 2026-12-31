window.KON = window.KON || {};

/**
 * Arsitektur jaringan siap LAN WebSocket (Node.js).
 * Secara default berjalan dalam mode loopback lokal agar prototipe 100% dapat dimainkan offline.
 * Gunakan KON.Network.connect('ws://192.168.x.x:8080') untuk sinkronisasi multiplayer LAN.
 */
KON.Network = (function () {
  let ws = null;
  let connected = false;
  const listeners = new Map();
  const eventLog = [];
  const MAX_LOG = 28;
  let onStatusChange = null;
  let onLogChange = null;

  function emitLocal(type, payload) {
    const packet = Object.assign(
      {
        type,
        playerId: KON.CONFIG.PLAYER_ID,
        ts: Date.now()
      },
      payload || {}
    );

    eventLog.unshift(packet);
    if (eventLog.length > MAX_LOG) eventLog.pop();
    if (onLogChange) onLogChange(eventLog);

    if (connected && ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(packet));
      } catch (err) {
        // Silent fail while offline
      }
    }

    const cbs = listeners.get(type);
    if (cbs) {
      for (let i = 0; i < cbs.length; i++) {
        cbs[i](packet);
      }
    }
    return packet;
  }

  function on(type, callback) {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(callback);
  }

  function connect(url) {
    disconnect();
    if (!url || !/^wss?:\/\//i.test(url.trim())) {
      if (onStatusChange) onStatusChange(false, 'Format URL harus ws:// atau wss://');
      return;
    }
    try {
      ws = new WebSocket(url.trim());
      if (onStatusChange) onStatusChange(false, 'Menghubungkan...');

      ws.onopen = function () {
        connected = true;
        if (onStatusChange) onStatusChange(true, 'Terhubung ke LAN: ' + url.trim());
        emitLocal('handshake', { version: '1.0.0', client: 'nusantara-3d' });
      };

      ws.onmessage = function (ev) {
        try {
          const msg = JSON.parse(ev.data);
          if (!msg || !msg.type) return;
          eventLog.unshift(msg);
          if (eventLog.length > MAX_LOG) eventLog.pop();
          if (onLogChange) onLogChange(eventLog);

          const cbs = listeners.get(msg.type);
          if (cbs) {
            for (let i = 0; i < cbs.length; i++) cbs[i](msg);
          }
        } catch (e) {
          // Ignore malformed packet
        }
      };

      ws.onerror = function () {
        connected = false;
        if (onStatusChange) onStatusChange(false, 'Gagal terhubung (Mode Offline aktif)');
      };

      ws.onclose = function () {
        connected = false;
        if (onStatusChange) onStatusChange(false, 'Offline (Loopback Lokal)');
      };
    } catch (e) {
      connected = false;
      if (onStatusChange) onStatusChange(false, 'Offline (Loopback Lokal)');
    }
  }

  function disconnect() {
    if (ws) {
      try { ws.close(); } catch (e) {}
      ws = null;
    }
    connected = false;
    if (onStatusChange) onStatusChange(false, 'Offline (Loopback Lokal)');
  }

  return {
    emit: emitLocal,
    on,
    connect,
    disconnect,
    isConnected: () => connected,
    getLog: () => eventLog,
    setCallbacks(statusCb, logCb) {
      onStatusChange = statusCb;
      onLogChange = logCb;
    }
  };
})();
