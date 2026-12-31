// Test drawings -> strokes [x,y,t] in the page's 1080x1350 frame. Scripted ones and fresh-model-from-memory ones.
import fs from 'node:fs';
const dir = new URL('..', import.meta.url).pathname;
const data = JSON.parse(fs.readFileSync(dir + 'sheet/data.json'));
let seed = 7;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

function intoFrame(poly, flipY = false) {
  const p = poly.map(([x, y]) => [x, flipY ? -y : y]);
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  const s = Math.min(800 / w, 620 / h);
  return p.map(([x, y]) => [540 + (x - x0 - w / 2) * s, 690 + (y - y0 - h / 2) * s]);
}
// A hand: even steps along the path, slow wobble, slower at corners.
function hand(poly, wob = 4, start = 0.12, speed = 0.75) {
  const n = poly.length, len = [0];
  for (let i = 0; i < n; i++) len.push(len[i] + Math.hypot(poly[(i + 1) % n][0] - poly[i][0], poly[(i + 1) % n][1] - poly[i][1]));
  const L = len[n], out = [], ph = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
  let t = 0, i = 0, prev = null;
  for (let d = 0; d < L * 0.99; d += 9) {
    const u = (d + start * L) % L;
    i = 0; while (len[i + 1] < u) i++;
    const a = poly[i], b = poly[(i + 1) % n], k = (u - len[i]) / (len[i + 1] - len[i] || 1);
    const x = a[0] + (b[0] - a[0]) * k + wob * (Math.sin(d / 41 + ph[0]) + 0.6 * Math.sin(d / 17 + ph[1]));
    const y = a[1] + (b[1] - a[1]) * k + wob * (Math.sin(d / 37 + ph[2]) + 0.6 * Math.sin(d / 19 + ph[3]));
    if (prev) t += 9 / (speed * (0.75 + 0.55 * Math.sin(d / 130 + ph[1]) ** 2));
    prev = [x, y];
    out.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(t)]);
  }
  return out;
}
function simplify(p, tol) { // Douglas-Peucker on a ring
  const dp = pts => {
    const [a, b] = [pts[0], pts[pts.length - 1]];
    let far = 0, at = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
      if (d > far) { far = d; at = i; }
    }
    return far > tol ? [...dp(pts.slice(0, at + 1)).slice(0, -1), ...dp(pts.slice(at))] : [a, b];
  };
  const h = p.length >> 1;
  return [...dp(p.slice(0, h + 1)).slice(0, -1), ...dp([...p.slice(h), p[0]]).slice(0, -1)];
}
const real = c => intoFrame(data[c].outline);
const bb = p => { const xs = p.map(q => q[0]), ys = p.map(q => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
// cut off / blow up the part of an outline past a line, in fractions of its box
const clip = (p, axis, at, keepBelow) => { const b = bb(p), lim = b[axis] + (b[axis + 2] - b[axis]) * at; return p.map(q => { const r = [...q]; if (keepBelow ? r[axis] > lim : r[axis] < lim) r[axis] = lim; return r; }); };
const bulge = (p, cx, cy, rad, k) => { const b = bb(p), X = b[0] + (b[2] - b[0]) * cx, Y = b[1] + (b[3] - b[1]) * cy, R = (b[2] - b[0]) * rad; return p.map(([x, y]) => { const d = Math.hypot(x - X, y - Y), m = d < R ? 1 + k * (1 - d / R) : 1; return [X + (x - X) * m, Y + (y - Y) * m]; }); };

// memory A answered in longitude/latitude; put it on the same Mercator map as the rest
const merc = ([lon, lat]) => [lon * Math.PI / 180, Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];
const drawings = {};
const add = (id, country, pts, note) => drawings[id] = { country, note, points: pts };
for (const c of ['ES', 'IT', 'FR', 'CL', 'GB']) {
  add(`${c}-careful`, c, hand(simplify(real(c), 12), 3), 'scripted: careful');
  add(`${c}-rough`, c, hand(simplify(real(c), 34), 7), 'scripted: rough');
  add(`${c}-rot15`, c, hand(simplify(real(c), 12).map(([x, y]) => { const a = 0.26, X = x - 540, Y = y - 690; return [540 + X * Math.cos(a) - Y * Math.sin(a), 690 + X * Math.sin(a) + Y * Math.cos(a)]; }), 3), 'scripted: turned 15°');
  add(`${c}-circle`, c, hand(Array.from({ length: 40 }, (_, i) => [540 + 300 * Math.cos(i / 40 * 6.283), 690 + 300 * Math.sin(i / 40 * 6.283)]), 5), 'scripted: circle');
  add(`${c}-square`, c, hand([[240, 390], [840, 390], [840, 990], [240, 990]], 5), 'scripted: square');
}
for (const [who, label] of [['a', 'memory A'], ['b', 'memory B'], ['c', 'memory C (hasty)']]) {
  const m = JSON.parse(fs.readFileSync(dir + `sheet/memory-${who}.json`));
  for (const c of Object.keys(m)) add(`${c}-mem-${who}`, c, hand(intoFrame(who === 'a' ? m[c].map(merc) : m[c], true), who === 'c' ? 6 : 2.5), label);
}
// Spain's special cases
const es = data.ES;
const scale = (() => { const xs = es.outline.map(q => q[0]), ys = es.outline.map(q => q[1]); return { x0: Math.min(...xs), y0: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; })();
const es2 = p => { const s = Math.min(800 / scale.w, 620 / scale.h); return p.map(([x, y]) => [540 + (x - scale.x0 - scale.w / 2) * s, 690 + (y - scale.y0 - scale.h / 2) * s]); };
const s = simplify(es2(es.outline), 9);
add('ES-nogalicia', 'ES', hand(clip(s, 0, 0.17, false).map(([x, y]) => [x, y]), 3), 'scripted: west of Galicia cut off');
// with Portugal: Spain's ring, but the western border replaced by Portugal's coast
const sp = es2(es.outline), po = es2(es.portugal);
const union = (() => {
  const key = ([x, y]) => `${Math.round(x / 4)},${Math.round(y / 4)}`;
  const near = (p, ring) => ring.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 3);
  const arc = (ring, other) => { // longest run of ring points not shared with the other
    const n = ring.length, shared = ring.map(p => near(p, other)); let best = [], run = [];
    for (let i = 0; i < 2 * n; i++) { if (!shared[i % n]) { run.push(ring[i % n]); if (run.length > best.length && run.length <= n) best = [...run]; } else run = []; }
    return best;
  };
  const a = arc(sp, po), b = arc(po, sp);
  const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  return d(a.at(-1), b[0]) < d(a.at(-1), b.at(-1)) ? [...a, ...b] : [...a, ...b.reverse()];
})();
add('ES-portugal', 'ES', hand(simplify(union, 10), 3), 'scripted: with Portugal');
// The three stored Italy strokes the art director replays
const it = simplify(real('IT'), 11);
add('it-misses', 'IT', hand(clip(it, 1, 0.68, true), 3.5), 'stored: misses land');
add('it-adds', 'IT', hand(bulge(it, 0.3, 0.12, 0.5, 0.8), 3.5), 'stored: adds land');
add('it-close', 'IT', hand(simplify(real('IT'), 6), 1.5), 'stored: nothing big off');

fs.writeFileSync(dir + 'sheet/drawings.json', JSON.stringify(drawings));
for (const id of ['it-misses', 'it-adds', 'it-close']) fs.writeFileSync(dir + `site/strokes/${id}.json`, JSON.stringify({ ...drawings[id], from: 'DK' }));
