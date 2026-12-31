// Fit, score and verdict from one bitmask. No DOM: the page and the test sheet run these same numbers.

export function bbox(poly) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
function areaCentroid(poly) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length], c = x0 * y1 - x1 * y0;
    a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
  }
  return { a: Math.abs(a / 2), cx: cx / (3 * a), cy: cy / (3 * a) };
}
export const place = (poly, f) => poly.map(([x, y]) => [x * f.s + f.tx, y * f.s + f.ty]);

// Nonzero scanline fill, OR-ed into out. A finger line that crosses itself stays filled.
function raster(poly, f, g, out) {
  const { n, m, x0, y0, c } = g, rows = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ax = (a[0] * f.s + f.tx - x0) / c, ay = (a[1] * f.s + f.ty - y0) / c;
    const bx = (b[0] * f.s + f.tx - x0) / c, by = (b[1] * f.s + f.ty - y0) / c;
    if (ay === by) continue;
    const d = by > ay ? 1 : -1, lo = Math.min(ay, by), hi = Math.max(ay, by);
    for (let r = Math.max(0, Math.ceil(lo - 0.5)); r < m && r + 0.5 < hi; r++)
      (rows[r] ||= []).push([ax + (r + 0.5 - ay) * (bx - ax) / (by - ay), d]);
  }
  rows.forEach((xs, r) => {
    xs.sort((p, q) => p[0] - q[0]);
    let w = 0, from = 0;
    for (const [x, d] of xs) {
      if (w === 0) from = x;
      w += d;
      if (w === 0) for (let k = Math.max(0, Math.ceil(from - 0.5)); k < n && k + 0.5 < x; k++) out[r * n + k] = 1;
    }
  });
  return out;
}
function makeGrid(polys, pad = 0.35, cells = 200) {
  const b = bbox(polys.flat()), side = Math.max(b.w, b.h), c = side * (1 + 2 * pad) / cells;
  const x0 = b.x0 - side * pad, y0 = b.y0 - side * pad;
  return { x0, y0, c, n: Math.ceil((b.w + 2 * side * pad) / c), m: Math.ceil((b.h + 2 * side * pad) / c) };
}
const mask = (polys, f, g) => polys.reduce((out, p) => raster(p, f, g, out), new Uint8Array(g.n * g.m));
// The target's area comes from its points, not the grid, so land that falls off the grid still counts.
function iouOf(D, R, area) {
  let i = 0, d = 0;
  for (let k = 0; k < D.length; k++) { i += D[k] & R[k]; d += D[k]; }
  return d + area > i ? i / Math.max(d + area - i, d) : 0;
}

// Position and size only (never rotation): move `polys` onto `drawn` for the best overlap.
export function fit(drawn, polys, cells = 150) {
  const g = makeGrid([drawn], 0.35, cells), D = mask([drawn], { s: 1, tx: 0, ty: 0 }, g);
  const t = areaCentroid(drawn), r = areaCentroid(polys[0]), db = bbox(drawn), rb = bbox(polys.flat());
  const at = (s, cx, cy) => ({ s, tx: cx - r.cx * s, ty: cy - r.cy * s });
  const own = polys.reduce((a, p) => a + areaCentroid(p).a, 0);
  const score = f => iouOf(D, mask(polys, f, g), own * (f.s / g.c) ** 2);
  const s0 = Math.sqrt(t.a / areaCentroid(polys[0]).a) || db.w / rb.w;
  const starts = [at(s0, t.cx, t.cy)];
  const sb = Math.min(db.w / rb.w, db.h / rb.h);
  starts.push({ s: sb, tx: db.cx - rb.cx * sb, ty: db.cy - rb.cy * sb });
  let best = starts[0], bv = -1;
  for (const f of starts) { const v = score(f); if (v > bv) { bv = v; best = f; } }
  let step = Math.max(db.w, db.h) * 0.08, ds = 0.1;
  while (step > g.c * 0.4) {
    let moved = false;
    const rc = [r.cx * best.s + best.tx, r.cy * best.s + best.ty];
    for (const [dx, dy, k] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const f = at(best.s * (1 + k * ds), rc[0] + dx * step, rc[1] + dy * step), v = score(f);
      if (v > bv + 1e-6) { bv = v; best = f; moved = true; break; }
    }
    if (!moved) { step /= 2; ds /= 2; }
  }
  return { ...best, iou: bv };
}

const circle = Array.from({ length: 96 }, (_, i) => [Math.cos(i / 96 * 2 * Math.PI), Math.sin(i / 96 * 2 * Math.PI)]);
const bases = new WeakMap();
// What the best-fitted circle overlaps with this outline: shown under the score, to read it against.
export function circleBase(outline, known) {
  if (known !== undefined) return known;
  if (!bases.has(outline)) bases.set(outline, fit(outline, [circle]).iou);
  return bases.get(outline);
}

function morph(A, n, m, r, want) { // want=0: erode, want=1: dilate (disc of radius r)
  const off = [];
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) off.push([x, y]);
  const out = new Uint8Array(n * m);
  for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) {
    let v = 1 - want;
    for (const [dx, dy] of off) {
      const X = x + dx, Y = y + dy;
      if ((X >= 0 && X < n && Y >= 0 && Y < m ? A[Y * n + X] : 0) === want) { v = want; break; }
    }
    out[y * n + x] = v;
  }
  return out;
}
// The biggest solid piece of a difference mask. Thin slivers from a wobbly line don't count.
function largest(A, g, r) {
  const { n, m } = g, B = morph(morph(A, n, m, r, 0), n, m, r, 1);
  for (let k = 0; k < B.length; k++) B[k] &= A[k];
  const seen = new Uint8Array(n * m);
  let best = [];
  for (let s = 0; s < n * m; s++) {
    if (!B[s] || seen[s]) continue;
    const comp = [s]; seen[s] = 1;
    for (let i = 0; i < comp.length; i++) {
      const k = comp[i], x = k % n;
      for (const j of [x > 0 ? k - 1 : -1, x < n - 1 ? k + 1 : -1, k - n, k + n])
        if (j >= 0 && j < n * m && B[j] && !seen[j]) { seen[j] = 1; comp.push(j); }
    }
    if (comp.length > best.length) best = comp;
  }
  if (!best.length) return null;
  let x = 0, y = 0;
  const M = new Uint8Array(n * m);
  for (const k of best) { M[k] = 1; x += k % n + 0.5; y += Math.floor(k / n) + 0.5; }
  return { cells: best, size: best.length, mask: M, x: g.x0 + x / best.length * g.c, y: g.y0 + y / best.length * g.c };
}

// A direction. On a tall thin country only up and down mean anything; on a wide one only left and right.
export function where(p, box) {
  const tall = box.h >= 1.8 * box.w, wide = box.w >= 1.8 * box.h;
  const nx = (p.x - box.cx) / (box.w / 2), ny = (p.y - box.cy) / (box.h / 2);
  const v = wide ? '' : ny < -0.3 ? 'top' : ny > 0.3 ? 'bottom' : '', h = tall ? '' : nx < -0.3 ? 'left' : nx > 0.3 ? 'right' : '';
  return [v, h].filter(Boolean).join(' ') || 'middle';
}

const BIG = 0.04; // share of the country's area an error needs before we say a sentence about it

// drawn: [[x,y],...] in screen units. country: an entry of data.json.
export function judge(drawn, country) {
  const solo = fit(drawn, [country.outline]);
  const base = circleBase(country.outline, country.base);
  const score = Math.round(solo.iou * 100); // the overlap itself, nothing taken off
  let f = solo, portugal = false;
  if (country.portugal) {
    const both = fit(drawn, [country.outline, country.portugal]);
    if (both.iou > solo.iou + 0.04 && both.iou >= 0.82) {
      const g = makeGrid([drawn]), D = mask([drawn], { s: 1, tx: 0, ty: 0 }, g), P = mask([country.portugal], both, g);
      let a = 0, i = 0;
      for (let k = 0; k < P.length; k++) { a += P[k]; i += P[k] & D[k]; }
      if (i / a > 0.6) { f = both; portugal = true; }
    }
  }
  const real = place(country.outline, f), box = bbox(real);
  const g = makeGrid([drawn, real], 0.08, 220);
  const one = { s: 1, tx: 0, ty: 0 };
  const D = mask([drawn], one, g), R = mask([real], one, g);
  const area = R.reduce((a, b) => a + b, 0), r = Math.max(1, Math.round(Math.sqrt(area) * 0.025));
  const missed = R.map((v, k) => v & (D[k] ^ 1)), added = D.map((v, k) => v & (R[k] ^ 1));
  let M = largest(missed, g, r), A = largest(added, g, r);
  if (portugal) {
    const P = mask([country.portugal], f, g);
    const cells = P.reduce((a, b) => a + b, 0);
    const c = areaCentroid(place(country.portugal, f));
    A = { size: cells, mask: P, x: c.cx, y: c.cy };
  }
  const share = e => (e ? e.size / area : 0);
  let kind = null, text = null, region = null, name = null; // name: the part of the sentence that is the place
  if (portugal) { kind = 'added'; name = 'Portugal'; text = `You took ${name}.`; }
  else if (Math.max(share(M), share(A)) >= BIG) {
    if (share(M) >= share(A)) {
      kind = 'missed';
      let best = 0;
      for (const reg of country.regions || []) {
        const G = mask([reg.outline], f, g);
        let total = 0, out = 0, inBlob = 0;
        for (let k = 0; k < G.length; k++) if (G[k]) { total++; out += missed[k]; inBlob += M.mask[k]; }
        if (total && out / total >= 0.5 && inBlob > best && inBlob / M.size >= 0.25) { best = inBlob; region = reg.name; }
      }
      name = region || `the ${where(M, box)}`;
      text = region ? `You left out ${name}.` : `You missed ${name}.`;
    } else { kind = 'added'; name = `the ${where(A, box)}`; text = `You made ${name} too big.`; }
  }
  const loud = kind === 'missed' ? M : kind === 'added' ? A : null;
  return {
    score, circle: Math.round(base * 100), iou: solo.iou, base, solo, fit: f, real, portugal: portugal ? place(country.portugal, f) : null,
    kind, text, region, name, grid: g,
    loud, // the one coloured thing
    shares: { missed: share(M), added: share(A) },
  };
}

// The server's cheap second opinion on a sent score: the same overlap, coarse, with the fit it was sent.
export function checkScore(drawn, country, f) {
  const g = makeGrid([drawn], 0.35, 64), D = mask([drawn], { s: 1, tx: 0, ty: 0 }, g);
  const iou = iouOf(D, mask([country.outline], f, g), areaCentroid(country.outline).a * (f.s / g.c) ** 2);
  return iou * 100;
}
