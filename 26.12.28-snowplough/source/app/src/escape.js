// The way out of a spot the plough is going round in: the shortest open path to ground that lets it drive on.
const STEP = 1, SPAN = 96, N = 2 * SPAN + 1, FAR = 24;

export function wayOut(walls, pin, end, u, v, goal = end - 12, enough = FAR) {
  const open = (x, y, room) => walls.clear(x, y) >= room;
  const out = (x, y) => Math.hypot(x - pin[0], y - pin[1]);
  // a long clear run ahead, so that it does not curl straight back
  const runs = (x, y, dx, dy) => { for (let d = 2; d <= 18; d += 2) if (walls.clear(x + dx * d, y + dy * d) < 1.2) return false; return true; };
  let spare = null;
  for (const room of [1.5, 1, 0.4]) {
    const from = new Int32Array(N * N).fill(-1), start = SPAN * N + SPAN, q = [start];
    from[start] = start;
    const at = (n) => [u + ((n % N) - SPAN) * STEP, v + (((n / N) | 0) - SPAN) * STEP];
    const path = (n) => { const pts = []; for (; n !== start; n = from[n]) pts.push(at(n)); return pts.reverse(); };
    for (let h = 0; h < q.length; h++) {
      const n = q[h], i = n % N, j = (n / N) | 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const x = i + a, y = j + b, m = y * N + x;
        if (x < 0 || y < 0 || x >= N || y >= N || from[m] >= 0 || !open(...at(m), room)) continue;
        from[m] = n;
        q.push(m);
        const [px, py] = at(m);
        if (Math.hypot(px - u, py - v) < enough || out(px, py) > goal) continue;
        const pts = path(m), [bx, by] = pts[Math.max(0, pts.length - 8)], l = Math.hypot(px - bx, py - by) || 1;
        if (runs(px, py, (px - bx) / l, (py - by) / l)) return pts;
        spare ||= pts;
      }
    }
    if (spare) return spare;
  }
  return null;
}
