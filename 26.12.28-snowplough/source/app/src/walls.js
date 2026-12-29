// What the plough can hit: the outlines of the houses that are drawn, and the snowbank round the world's end.
const CELL = 8, MARGIN = 10;

export function makeWalls(buildings, [cu, cv], end) {
  const grid = new Map();
  for (const { rings } of buildings) {
    const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1]);
    for (let x = Math.floor((Math.min(...xs) - MARGIN) / CELL); x <= Math.floor((Math.max(...xs) + MARGIN) / CELL); x++)
      for (let y = Math.floor((Math.min(...ys) - MARGIN) / CELL); y <= Math.floor((Math.max(...ys) + MARGIN) / CELL); y++) {
        const k = x * 4096 + y;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(rings);
      }
  }
  // metres to the nearest house, under zero inside one; MARGIN when none is near
  function clear(u, v) {
    let best = MARGIN * MARGIN, inside = false;
    for (const rings of grid.get(Math.floor(u / CELL) * 4096 + Math.floor(v / CELL)) || []) {
      let odd = false;
      for (const r of rings)
        for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
          const ax = r[i][0], ay = r[i][1], bx = r[j][0], by = r[j][1], dx = bx - ax, dy = by - ay;
          if (ay > v !== by > v && u < (dx * (v - ay)) / dy + ax) odd = !odd;
          const t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy || 1)));
          const x = u - ax - dx * t, y = v - ay - dy * t;
          if (x * x + y * y < best) best = x * x + y * y;
        }
      if (odd) inside = true;
    }
    return Math.min(inside ? -Math.sqrt(best) : Math.sqrt(best), end - Math.hypot(u - cu, v - cv));
  }
  // moves a body of this size out of whatever it has run into: sliding along a wall is what is left of the move
  function out(p, size) {
    for (let n = 0; n < 6; n++) {
      const d = clear(p.u, p.v);
      if (d >= size) return;
      const x = clear(p.u + 0.2, p.v) - clear(p.u - 0.2, p.v), y = clear(p.u, p.v + 0.2) - clear(p.u, p.v - 0.2), L = Math.hypot(x, y);
      if (L < 0.05) return; // midway between two walls
      p.u += (x / L) * (size - d);
      p.v += (y / L) * (size - d);
    }
  }
  return { clear, out };
}
