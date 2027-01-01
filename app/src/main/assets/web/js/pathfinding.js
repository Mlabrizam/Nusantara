window.KON = window.KON || {};

/**
 * Pathfinder A* berbasis grid ringan untuk mobile RTS:
 * - Pekerja & pasukan otomatis memutari tembok/bangunan yang menghalangi
 * - Gerbang sendiri/sekutu bisa dilewati bebas
 * - Pasukan darat menyeberang lewat jembatan, perahu berlayar lewat sungai/bawah jembatan
 */
KON.Path = (function () {
  const DIRS = [
    [1, 0, 1.0], [-1, 0, 1.0], [0, 1, 1.0], [0, -1, 1.0],
    [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
  ];

  function isWalkable(u, gx, gz, goalGx, goalGz) {
    const S = KON.State;
    const t = S.getTile(gx, gz);
    if (!t) return false;

    if (u.isWater) {
      return t.terrain === 'water' || t.terrain === 'bridge' || t.terrain === 'swamp';
    }

    if (t.terrain === 'water') return false;

    // Goal tile itself (e.g., gathering near a tree/mine or attacking a building) is reachable
    if (gx === goalGx && gz === goalGz) return true;

    if (t.occupiedBy) {
      const b = S.data.buildings.find(x => x.id === t.occupiedBy && x.hp > 0);
      if (b) {
        // Own or allied Candi Bentar gate & built bridge ARE passable!
        if (b.type === 'jembatan') return true;
        if (b.type === 'gerbang' && (b.owner === u.owner || S.isAllied(b.owner, u.owner))) {
          return true;
        }
        return false;
      }
    }
    return true;
  }

  function findPath(u, targetX, targetZ, maxNodes) {
    const C = KON.CONFIG;
    const S = KON.State;
    const N = C.GRID_SIZE;
    const startG = C.worldToGrid(u.x, u.z);
    const goalG = C.worldToGrid(targetX, targetZ);

    const sx = Math.max(0, Math.min(N - 1, startG.gx));
    const sz = Math.max(0, Math.min(N - 1, startG.gz));
    let ex = Math.max(0, Math.min(N - 1, goalG.gx));
    let ez = Math.max(0, Math.min(N - 1, goalG.gz));

    if (sx === ex && sz === ez) return [];

    // If goal tile is occupied by a building/wall, snap target to nearest adjacent walkable tile
    if (!isWalkable(u, ex, ez, -1, -1)) {
      let bestAdj = null;
      let bestD = Infinity;
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = ex + dx, nz = ez + dz;
          if (!S.inBounds(nx, nz)) continue;
          if (isWalkable(u, nx, nz, -1, -1)) {
            const d = Math.hypot(nx - sx, nz - sz) + Math.hypot(dx, dz) * 1.4;
            if (d < bestD) { bestD = d; bestAdj = { gx: nx, gz: nz }; }
          }
        }
      }
      if (bestAdj) { ex = bestAdj.gx; ez = bestAdj.gz; }
    }

    const total = N * N;
    const gScore = new Float32Array(total);
    gScore.fill(1e9);
    const cameFrom = new Int32Array(total);
    cameFrom.fill(-1);
    const closed = new Uint8Array(total);
    const inOpen = new Uint8Array(total);

    const startIdx = sz * N + sx;
    const goalIdx = ez * N + ex;
    gScore[startIdx] = 0;

    // Lightweight open list tuned for 72x72 mobile RTS
    const open = [{ idx: startIdx, f: Math.hypot(ex - sx, ez - sz) }];
    inOpen[startIdx] = 1;

    let closestIdx = startIdx;
    let closestH = Math.hypot(ex - sx, ez - sz);
    const limit = maxNodes || 540;
    let visited = 0;

    while (open.length > 0 && visited < limit) {
      let bestPos = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestPos].f) bestPos = i;
      }
      const cur = open.splice(bestPos, 1)[0];
      const ci = cur.idx;
      if (ci === goalIdx) {
        closestIdx = ci;
        break;
      }
      closed[ci] = 1;
      inOpen[ci] = 0;
      visited++;

      const cx = ci % N;
      const cz = (ci - cx) / N;
      const ch = Math.hypot(ex - cx, ez - cz);
      if (ch < closestH) {
        closestH = ch;
        closestIdx = ci;
      }

      for (let d = 0; d < DIRS.length; d++) {
        const nx = cx + DIRS[d][0];
        const nz = cz + DIRS[d][1];
        if (!S.inBounds(nx, nz)) continue;
        const ni = nz * N + nx;
        if (closed[ni]) continue;

        if (!isWalkable(u, nx, nz, ex, ez)) continue;

        // Prevent cutting corners diagonally across solid walls/buildings
        if (DIRS[d][0] !== 0 && DIRS[d][1] !== 0) {
          if (!isWalkable(u, cx + DIRS[d][0], cz, ex, ez) || !isWalkable(u, cx, cz + DIRS[d][1], ex, ez)) {
            continue;
          }
        }

        const stepTile = S.getTile(nx, nz);
        const swampPen = (!u.isWater && stepTile && stepTile.terrain === 'swamp') ? 1.85 : 1.0;
        const tentativeG = gScore[ci] + DIRS[d][2] * swampPen;
        if (tentativeG < gScore[ni]) {
          cameFrom[ni] = ci;
          gScore[ni] = tentativeG;
          const f = tentativeG + Math.hypot(ex - nx, ez - nz);
          if (!inOpen[ni]) {
            open.push({ idx: ni, f });
            inOpen[ni] = 1;
          } else {
            for (let k = 0; k < open.length; k++) {
              if (open[k].idx === ni) { open[k].f = f; break; }
            }
          }
        }
      }
    }

    // Reconstruct world waypoints (skip start node)
    const path = [];
    let cur = closestIdx;
    let guard = 0;
    while (cur !== -1 && cur !== startIdx && guard++ < 220) {
      const gx = cur % N;
      const gz = (cur - gx) / N;
      const wp = C.gridToWorld(gx, gz);
      path.push({ x: wp.x, z: wp.z, gx, gz });
      cur = cameFrom[cur];
    }
    path.reverse();
    return path;
  }

  return {
    findPath,
    isWalkable
  };
})();
