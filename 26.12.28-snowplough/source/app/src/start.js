// Where the plough comes in: on open ground that the streets lead away from. A pin often lands inside a
// block, where the way "up the road" is a courtyard the plough could never leave.
export function findStart(walls, sample, pin, want) {
  const STEP = 2, R = 150, N = (2 * R) / STEP + 1, free = new Uint8Array(N * N), part = new Int32Array(N * N), sizes = [0];
  const u = (i) => pin[0] - R + (i % N) * STEP, v = (i) => pin[1] - R + ((i / N) | 0) * STEP;
  for (let i = 0; i < N * N; i++) free[i] = walls.clear(u(i), v(i)) >= 1.1 ? 1 : 0;
  for (let i = 0; i < N * N; i++) {
    if (!free[i] || part[i]) continue;
    const id = sizes.length, q = [i];
    part[i] = id;
    for (let h = 0; h < q.length; h++) for (const d of [1, -1, N, -N]) { const n = q[h] + d; if (n >= 0 && n < N * N && free[n] && !part[n] && Math.abs((n % N) - (q[h] % N)) <= 1) { part[n] = id; q.push(n); } }
    sizes.push(q.length);
  }
  const main = sizes.indexOf(Math.max(...sizes));
  const near = (a, b) => part[Math.round((b - pin[1] + R) / STEP) * N + Math.round((a - pin[0] + R) / STEP)] === main;
  // the camera stands 18 m in front and the plough runs in from behind: that line has to be open
  const corridor = (a, b, room) => { for (let k = -20; k <= 34; k += 2) if (walls.clear(a, b + k) < room) return false; return true; };
  if (near(want[0], want[1]) && corridor(want[0], want[1], 1.5)) return { at: want, moved: false };
  let best = null, score = 1e9;
  for (const room of [2.5, 1.5, 0]) {
    for (let i = 0; i < N * N; i++) {
      if (part[i] !== main) continue;
      const a = u(i), b = v(i), d = Math.hypot(a - want[0], b - want[1]) - 40 * (sample(a, b, 0) > 0.6) - 3 * Math.min(6, walls.clear(a, b));
      if (d < score && (room ? corridor(a, b, room) : walls.clear(a, b) > 2)) { score = d; best = [a, b]; }
    }
    if (best) return { at: best, moved: true };
  }
  return { at: want, moved: false };
}
