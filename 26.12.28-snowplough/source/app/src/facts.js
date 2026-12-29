// What is known about each of the map's outlines: where several Overture buildings fall in one outline, the
// one covering most of it decides. Outlines are never changed.
const inRings = (rings, x, y) => {
  let c = false;
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[i], [bx, by] = r[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
    }
  return c;
};
const box = (rings) => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of rings[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
};
// short names, so the shipped files stay small: height, floors, roof shape, roof colour, wall colour, class
const FIELDS = [['height', 'h'], ['num_floors', 'f'], ['roof_shape', 'rs'], ['roof_color', 'rc'], ['facade_color', 'wc'], ['class', 't'], ['subtype', 's']];

export function matchFacts(buildings, others) {
  const CELL = 32, grid = new Map();
  for (const o of others) {
    o.box = box(o.rings);
    for (let i = Math.floor(o.box[0] / CELL); i <= Math.floor(o.box[2] / CELL); i++)
      for (let j = Math.floor(o.box[1] / CELL); j <= Math.floor(o.box[3] / CELL); j++) { const k = i + ',' + j; (grid.get(k) || grid.set(k, []).get(k)).push(o); }
  }
  let matched = 0;
  for (const b of buildings) {
    const [x0, y0, x1, y1] = box(b.rings), step = Math.max(1.5, Math.sqrt((x1 - x0) * (y1 - y0) / 36)), votes = new Map();
    for (let x = x0 + step / 2; x < x1; x += step)
      for (let y = y0 + step / 2; y < y1; y += step) {
        if (!inRings(b.rings, x, y)) continue;
        const near = grid.get(Math.floor(x / CELL) + ',' + Math.floor(y / CELL));
        const o = near?.find((o) => x >= o.box[0] && x <= o.box[2] && y >= o.box[1] && y <= o.box[3] && inRings(o.rings, x, y));
        if (o) votes.set(o, (votes.get(o) || 0) + 1);
      }
    let best = null, most = 0;
    for (const [o, n] of votes) if (n > most) { best = o; most = n; }
    if (!best) continue;
    const x = {};
    for (const [from, to] of FIELDS) if (best.p[from] !== undefined) x[to] = best.p[from];
    if (Object.keys(x).length) { b.x = { ...b.x, ...x }; matched++; }
  }
  return matched;
}
