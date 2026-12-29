// Turns a fetched place into street-aligned local data: u right, v forward up the road.
const PLACES = {
  // bearing of Baker Street by 221B, from the map's own centre line
  baker: { o: [12.8, 0], d: [-68.7, 238], width: 19 },
  levittown: { width: 11 },
};
const MAIN = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'];
export const ROAD_WIDTH = { motorway: 18, trunk: 15, primary: 14, secondary: 12, tertiary: 11, minor: 8, service: 4.5, path: 2.4, track: 3 };

// the road nearest the pin, from its long straight stretches; a crooked street has none, so then its own run of 60 m
function nearestRoad(data) {
  const straight = longStretch(data);
  if (straight && straight.q < 40) return straight;
  let near;
  for (const r of data.roads) {
    if (!MAIN.includes(r.c) && r.c !== 'service') continue;
    for (let i = 1; i < r.line.length; i++) {
      const [ax, ay] = r.line[i - 1], [bx, by] = r.line[i], dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), x = ax + dx * t, y = ay + dy * t, q = Math.hypot(x, y);
      if (!near || q < near.q) near = { q, o: [x, y], r, i };
    }
  }
  if (!near || (straight && straight.q < near.q + 15)) return straight;
  const end = (from, step) => { let k = from, p = near.o, left = 30; while (left > 0 && near.r.line[k]) { const n = near.r.line[k], d = Math.hypot(n[0] - p[0], n[1] - p[1]); if (d > left) return [p[0] + ((n[0] - p[0]) * left) / d, p[1] + ((n[1] - p[1]) * left) / d]; left -= d; p = n; k += step; } return p; };
  const a = end(near.i - 1, -1), b = end(near.i, 1);
  return { q: near.q, o: near.o, d: [b[0] - a[0], b[1] - a[1]], c: near.r.c };
}
function longStretch(data) {
  let best;
  for (const r of data.roads) {
    if (!MAIN.includes(r.c)) continue;
    for (let i = 1; i < r.line.length; i++) {
      const [ax, ay] = r.line[i - 1], [bx, by] = r.line[i], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      if (L < 400) continue;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)), x = ax + dx * t, y = ay + dy * t, q = Math.hypot(x, y);
      if (!best || q < best.q) best = { q, o: [x, y], d: [dx, dy], c: r.c };
    }
  }
  return best;
}

// the two places that ship with the page
export async function loadPlace(name) {
  return localise(name, await (await fetch(`/data/${name}.json`)).json());
}

// any place: turned so the road nearest the pin runs up the screen, the pin beside it
export function localise(name, data) {
  let cfg = PLACES[name];
  if (!cfg?.d) {
    // a visitor's street is looked along, and named, so it is the nearest road that has a name
    const named = name === 'here' && nearestRoad({ roads: data.names });
    const near = named || nearestRoad(data) || { o: [0, 0], d: [0, 1], c: 'minor' }; // no road at all: north is up
    cfg = { ...near, width: cfg?.width ?? (ROAD_WIDTH[near.c] || 8) + 3 };
  }
  let [dx, dy] = cfg.d;
  if (dy < 0) [dx, dy] = [-dx, -dy];
  const L = Math.hypot(dx, dy);
  dx /= L; dy /= L;
  const f = ([x, y]) => {
    const px = x - cfg.o[0], py = y - cfg.o[1];
    return [px * dy - py * dx, px * dx + py * dy];
  };
  const area = (r) => r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0) / 2;
  const buildings = [];
  for (const b of data.buildings) {
    const rings = b.rings.map((r) => {
      let q = r.map(f);
      const first = q[0], last = q[q.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.05) q = q.slice(0, -1);
      return q;
    }).filter((r) => r.length > 2);
    if (!rings.length || Math.abs(area(rings[0])) < 25) continue;
    rings.forEach((r, i) => { if ((area(r) > 0) !== (i === 0)) r.reverse(); }); // outer CCW, holes CW
    const cu = rings[0].reduce((s, p) => s + p[0], 0) / rings[0].length, cv = rings[0].reduce((s, p) => s + p[1], 0) / rings[0].length;
    if (cv < -400 || cv > 450 || Math.abs(cu) > 400) continue;
    buildings.push({ rings, h: b.h, x: b.x, cu, cv });
  }
  const map = (a) => a.map((x) => ({ ...x, line: x.line.map(f) }));
  const poly = (a) => a.map((x) => ({ rings: x.rings.map((r) => r.map(f)) }));
  return { name, cc: data.cc, mainWidth: cfg.width, pin: f([0, 0]), buildings, roads: map(data.roads), names: map(data.names), water: poly(data.water), parks: poly(data.parks) };
}
