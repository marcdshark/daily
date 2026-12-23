// The simulation: how a plate comes to rest in the rack, and which spots of its dirty face a jet reaches.
// Written by Claude Opus 5.6. Metres and radians, z up, rack floor at z = 0. The machine's measurements come from ../run/machine.mjs.
import { wires, NOZZLES, ARM_Z, UPPER_Z, RW, RD, PLATE_T, GAP } from '../run/machine.mjs';
export const RAD = Math.PI / 180, TAU = 2 * Math.PI;
export const rng = seed => () => { seed = seed + 0x9E3779B9 | 0; let t = seed ^ seed >>> 16; t = Math.imul(t, 0x21F0AAAD); t ^= t >>> 15; t = Math.imul(t, 0x735A2D97); return ((t ^ t >>> 15) >>> 0) / 4294967296; };
export const turn = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- a plate ----------
// Stands on the floor at (x, y); the dirty face looks along yaw; lean > 0 tips the dirty face downwards.
// u and v span the face, n points out of the dirty side.
export function plate(x, y, yaw, lean, R) {
  const c = Math.cos(yaw), s = Math.sin(yaw), cl = Math.cos(lean), sl = Math.sin(lean);
  const v = [c * sl, s * sl, cl];
  return { x, y, yaw, lean, R, c: [x + R * v[0], y + R * v[1], R * v[2] + PLATE_T / 2], n: [c * cl, s * cl, -sl], u: [-s, c, 0], v };
}

// ---------- distances ----------
// from a flat disc to a straight wire. The distance is convex along the wire, so bisect on the sign of its slope.
const at = [0, 0, 0];
function toDisc(P, x, y, z) {           // vector from the nearest disc point to (x, y, z), left in `at`; returns its length
  const { c, n, R } = P, wx = x - c[0], wy = y - c[1], wz = z - c[2], h = wx * n[0] + wy * n[1] + wz * n[2];
  const qx = wx - h * n[0], qy = wy - h * n[1], qz = wz - h * n[2], q = Math.sqrt(qx * qx + qy * qy + qz * qz), out = q > R ? 1 - R / q : 0;
  at[0] = h * n[0] + out * qx; at[1] = h * n[1] + out * qy; at[2] = h * n[2] + out * qz;
  return Math.sqrt(at[0] ** 2 + at[1] ** 2 + at[2] ** 2);
}
export function wireGap(P, w) {         // gap between the plate's body and the wire's surface, and where along the wire
  const { a, b } = w, ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
  let lo = 0, hi = 1;
  for (let i = 0; i < 22; i++) {
    const t = (lo + hi) / 2, d = toDisc(P, a[0] + t * ex, a[1] + t * ey, a[2] + t * ez);
    if (d < 1e-9) { lo = hi = t; break; }
    if (at[0] * ex + at[1] * ey + at[2] * ez > 0) hi = t; else lo = t;
  }
  const t = (lo + hi) / 2, p = [a[0] + t * ex, a[1] + t * ey, a[2] + t * ez];
  return { gap: toDisc(P, ...p) - w.r - PLATE_T / 2, p };
}
// do two plates touch, or come nearer than the 2 mm kept between them?
const NEAR = PLATE_T + GAP;
function rimNear(A, B) {                // closest approach of A's rim to disc B
  const d = t => { const c = A.R * Math.cos(t), s = A.R * Math.sin(t); return toDisc(B, A.c[0] + c * A.u[0] + s * A.v[0], A.c[1] + c * A.u[1] + s * A.v[1], A.c[2] + c * A.u[2] + s * A.v[2]); };
  const n = 60, D = []; for (let i = 0; i < n; i++) { D.push(d(i / n * TAU)); if (D[i] < NEAR) return true; }
  for (let i = 0; i < n; i++) if (D[i] <= D[(i + 1) % n] && D[i] <= D[(i + n - 1) % n] && D[i] < NEAR + A.R * TAU / n) {
    let lo = (i - 1) / n * TAU, hi = (i + 1) / n * TAU; const g = .381966;
    for (let k = 0; k < 26; k++) { const p = lo + g * (hi - lo), q = hi - g * (hi - lo), dp = d(p), dq = d(q); if (dp < NEAR || dq < NEAR) return true; if (dp < dq) hi = q; else lo = p; }
  }
  return false;
}
export function touch(A, B) {
  const x = B.c[0] - A.c[0], y = B.c[1] - A.c[1], z = B.c[2] - A.c[2];
  if (x * x + y * y + z * z > (A.R + B.R + NEAR) ** 2) return false;
  const m = A.n[0] * B.n[0] + A.n[1] * B.n[1] + A.n[2] * B.n[2], s = Math.sqrt(Math.max(0, 1 - m * m));
  if (Math.abs(x * A.n[0] + y * A.n[1] + z * A.n[2]) - B.R * s > NEAR) return false;     // all of B on one side of A
  if (Math.abs(x * B.n[0] + y * B.n[1] + z * B.n[2]) - A.R * s > NEAR) return false;
  return rimNear(A, B) || rimNear(B, A);
}
export const stands = plates => plates.every((p, i) => plates.every((q, j) => j >= i || !touch(p, q)));

// ---------- coming to rest ----------
// Put the plate down upright and let go. It tips until a wire stops it, then swivels on its foot around that wire
// and keeps falling until a second wire, on the other side of its middle, stops it too. That is the lowest its
// middle can get nearby, so it stays. side: +1 falls towards the dirty face, -1 away from it.
const HOLD = wires.filter(w => w.kind !== 'floor'), MAX = 35 * RAD, STEP = 1.5 * RAD, SWIVEL = 25 * RAD;
const segXY = (x, y, w) => { const ex = w.b[0] - w.a[0], ey = w.b[1] - w.a[1], l = ex * ex + ey * ey, t = l ? Math.min(1, Math.max(0, ((x - w.a[0]) * ex + (y - w.a[1]) * ey) / l)) : 0; return Math.hypot(x - w.a[0] - t * ex, y - w.a[1] - t * ey); };
export function settle(x, y, yaw0, R, side) {
  if (Math.abs(x) > RW / 2 || Math.abs(y) > RD / 2) return null;
  const near = HOLD.filter(w => segXY(x, y, w) < R * 1.2 + .01);
  const free = P => { for (const w of near) if (wireGap(P, w).gap < 0) return false; return true; };
  // how far it tips at this heading, starting from a lean it already has, and which side of its middle the stopping wire is on
  const tip = (yaw, from) => {
    let lo = from, hi = 0;
    while (!free(plate(x, y, yaw, side * lo, R))) { lo -= RAD / 4; if (lo < 0 || lo < from - 3 * RAD) return null; }     // wedged
    for (let a = lo + STEP; ; a += STEP) { if (a > MAX) return null; if (!free(plate(x, y, yaw, side * a, R))) { hi = a; break; } lo = a; }
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (free(plate(x, y, yaw, side * m, R))) lo = m; else hi = m; }
    const P = plate(x, y, yaw, side * lo, R); let g = Infinity, u = 0;
    for (const w of near) { const h = wireGap(P, w); if (h.gap < g) { g = h.gap; u = (h.p[0] - P.c[0]) * P.u[0] + (h.p[1] - P.c[1]) * P.u[1]; } }
    return { yaw, P, u, a: lo };
  };
  let A = tip(yaw0, 0); if (!A) return null;
  // the free half goes on falling: a stop at +u swivels the plate one way, a stop at -u the other
  const way = Math.sign(A.u) * side || 1;
  let B = null;
  for (let d = RAD; d <= SWIVEL; d += RAD) {
    const C = tip(yaw0 + way * d, A.a); if (!C) return null;
    if (Math.sign(C.u) !== Math.sign(A.u)) { B = C; break; }
    A = C;
  }
  if (!B) return null;
  for (let i = 0; i < 12; i++) { const C = tip((A.yaw + B.yaw) / 2, Math.min(A.a, B.a)); if (!C) return null; if (Math.sign(C.u) === Math.sign(A.u)) A = C; else B = C; }
  const P = A.P.lean * side > B.P.lean * side ? B.P : A.P;
  // both wires must really touch (0.3 mm), one each side of the middle, on the side it leans to
  let left = false, right = false;
  for (const w of near) {
    const h = wireGap(P, w); if (h.gap > .0003) continue;
    const q = [h.p[0] - P.c[0], h.p[1] - P.c[1], h.p[2] - P.c[2]], u = q[0] * P.u[0] + q[1] * P.u[1], t = q[0] * P.n[0] + q[1] * P.n[1] + q[2] * P.n[2];
    if (t * side <= 0) continue;
    if (u > 0) right = true; else left = true;
  }
  if (!left || !right) return null;
  const ex = R * Math.hypot(P.u[0], P.v[0]), ey = R * Math.hypot(P.u[1], P.v[1]);
  if (Math.abs(P.c[0]) + ex > RW / 2 - .002 || Math.abs(P.c[1]) + ey > RD / 2 - .002) return null;       // sticks out of the rack
  return P;
}

// ---------- jets ----------
// Each nozzle's place, axis and two half-widths in the arm's own frame. Round: 3 degrees each side of the axis.
// Tip slot: a fan, 10 degrees each side one way and 1.5 the other. scale narrows or widens the jet.
export function jets(turned = i => [0, 0], scale = 1) {
  return NOZZLES.map((z, i) => {
    const x = z.x / 1000, y = z.y / 1000, l = Math.hypot(x, y), [dt, dO] = turned(i), tan = z.tan + dt, out = z.out + dO;
    const rx = x / l, ry = y / l, o = Math.tan(out * RAD), t = -Math.tan(tan * RAD);          // r: outwards; the tilt is against an anticlockwise turn
    let d = [rx * o - ry * t, ry * o + rx * t, z.down ? -1 : 1]; const n = Math.hypot(...d); d = d.map(a => a / n);
    const k = rx * d[0] + ry * d[1]; let e1 = [rx - k * d[0], ry - k * d[1], -k * d[2]]; const m = Math.hypot(...e1); e1 = e1.map(a => a / m);
    const e2 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
    return { o: [x, y, z.down ? UPPER_Z : ARM_Z], d, e1, e2, wide: (z.slot ? 10 : 3) * scale * RAD, narrow: (z.slot ? 1.5 : 3) * scale * RAD, down: !!z.down };
  });
}
export const tiltedJets = t => jets(() => [t.tan, t.out]);

// Every jet at each of K arm angles over one anticlockwise turn, with the wires that can be in its way.
export function sweep(J, K) {
  const S = [];
  for (let k = 0; k < K; k++) {
    const c = Math.cos(k / K * TAU), s = Math.sin(k / K * TAU), rot = (a, m = 1) => [(c * a[0] - s * a[1]) * m, (s * a[0] + c * a[1]) * m, a[2] * m];
    for (const j of J) {
      const o = rot(j.o), d = rot(j.d), h = Math.max(j.wide, j.narrow), ch = Math.cos(h), sh = Math.sin(h);
      const W = wires.filter(w => {      // sampled along the wire; the margin covers what lies between two samples
        const n = 40, ex = (w.b[0] - w.a[0]) / n, ey = (w.b[1] - w.a[1]) / n, ez = (w.b[2] - w.a[2]) / n, lim = w.r + Math.hypot(ex, ey, ez) / 2;
        let x = w.a[0] - o[0], y = w.a[1] - o[1], z = w.a[2] - o[2];
        for (let i = 0; i <= n; i++, x += ex, y += ey, z += ez) { const al = x * d[0] + y * d[1] + z * d[2]; if (Math.sqrt(Math.max(0, x * x + y * y + z * z - al * al)) * ch - al * sh <= lim) return true; }
        return false;
      });
      S.push({ k, o, d, f: rot(j.e1, 1 / Math.tan(j.wide)), g: rot(j.e2, 1 / Math.tan(j.narrow)), ch, sh, W });
    }
  }
  return S;
}
function wireBlocks(o, x, y, z, W) {     // does the straight path from o to (x, y, z) meet a wire?
  const dx = x - o[0], dy = y - o[1], dz = z - o[2], a = dx * dx + dy * dy + dz * dz;
  for (let i = 0; i < W.length; i++) {
    const w = W[i], A = w.a, B = w.b, ex = B[0] - A[0], ey = B[1] - A[1], ez = B[2] - A[2], rx = o[0] - A[0], ry = o[1] - A[1], rz = o[2] - A[2];
    const e = ex * ex + ey * ey + ez * ez, b = dx * ex + dy * ey + dz * ez, c = dx * rx + dy * ry + dz * rz, f = ex * rx + ey * ry + ez * rz, q = a * e - b * b;
    let s = q > 1e-15 ? Math.min(1, Math.max(0, (b * f - c * e) / q)) : 0, t = (b * s + f) / e;
    if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    const X = rx + s * dx - t * ex, Y = ry + s * dy - t * ey, Z = rz + s * dz - t * ez;
    if (X * X + Y * Y + Z * Z < w.r * w.r) return true;
  }
  return false;
}
// does the straight path from o to (x, y, z) cross plate Q?
export function crosses(o, x, y, z, Q) {
  const { c, n, R } = Q, h0 = (o[0] - c[0]) * n[0] + (o[1] - c[1]) * n[1] + (o[2] - c[2]) * n[2], h1 = (x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2];
  if (h0 * h1 >= 0) return false;
  const s = h0 / (h0 - h1), X = o[0] + s * (x - o[0]) - c[0], Y = o[1] + s * (y - o[1]) - c[1], Z = o[2] + s * (z - o[2]) - c[2];
  return X * X + Y * Y + Z * Z < R * R;
}
// Walk the cells of plate P's dirty face that lie inside jet q: a cell is a*G + b, a along u, b along v.
// Inside means (w.f)^2 + (w.g)^2 <= (w.d)^2 in front of the nozzle: along one row of cells that is a quadratic, so solve it.
const inRack = (q, P) => { const x = P.c[0] - q.o[0], y = P.c[1] - q.o[1], z = P.c[2] - q.o[2], al = x * q.d[0] + y * q.d[1] + z * q.d[2]; return Math.sqrt(Math.max(0, x * x + y * y + z * z - al * al)) * q.ch - al * q.sh <= P.R; };
const facing = (q, P) => (q.o[0] - P.c[0]) * P.n[0] + (q.o[1] - P.c[1]) * P.n[1] + (q.o[2] - P.c[2]) * P.n[2] > 0;
function footprint(q, P, G, visit) {
  const w = [P.c[0] - q.o[0], P.c[1] - q.o[1], P.c[2] - q.o[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], { R, u, v } = P;
  const d0 = dot(q.d, w), dx = R * dot(q.d, u), dy = R * dot(q.d, v), f0 = dot(q.f, w), fx = R * dot(q.f, u), fy = R * dot(q.f, v), g0 = dot(q.g, w), gx = R * dot(q.g, u), gy = R * dot(q.g, v);
  const A = dy * dy - fy * fy - gy * gy;
  for (let a = 0; a < G; a++) {
    const x = (a + .5) / G * 2 - 1, rim = Math.sqrt(1 - x * x), D = d0 + x * dx, F = f0 + x * fx, E = g0 + x * gx, B = D * dy - F * fy - E * gy, C = D * D - F * F - E * E;
    const disc = B * B - A * C; let lo = -rim, hi = rim;
    if (A < 0) { if (disc < 0) continue; const r = Math.sqrt(disc); lo = Math.max(lo, (-B + r) / A); hi = Math.min(hi, (-B - r) / A); }
    for (let b = Math.max(0, Math.ceil((lo + 1) / 2 * G - .5)), e = Math.min(G - 1, Math.floor((hi + 1) / 2 * G - .5)); b <= e; b++) {
      const y = (b + .5) / G * 2 - 1, al = D + y * dy; if (x * x + y * y >= 1 || al <= 0) continue;
      if (A >= 0 && (F + y * fy) ** 2 + (E + y * gy) ** 2 > al * al) continue;
      visit(a * G + b, x * R, y * R);
    }
  }
}
export const inside = G => { const m = new Uint8Array(G * G); for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) m[a * G + b] = ((a + .5) / G * 2 - 1) ** 2 + ((b + .5) / G * 2 - 1) ** 2 < 1 ? 1 : 0; return m; };

// The score: the share of the dirty faces' area that some jet reaches in one turn, nothing in between.
// hit[plate][cell]: the first arm step that reaches it, or -1.
export function score(plates, S, G) {
  const cells = inside(G).reduce((a, b) => a + b, 0), hit = plates.map(() => new Int16Array(G * G).fill(-1)), n = plates.map(() => 0);
  for (const q of S) {
    const seen = plates.filter(P => inRack(q, P));
    for (const P of seen) {
      if (!facing(q, P)) continue;
      const m = plates.indexOf(P), h = hit[m], { c, u, v } = P;
      footprint(q, P, G, (i, x, y) => {
        if (h[i] >= 0) return;
        const X = c[0] + x * u[0] + y * v[0], Y = c[1] + x * u[1] + y * v[1], Z = c[2] + x * u[2] + y * v[2];
        for (const Q of seen) if (Q !== P && crosses(q.o, X, Y, Z, Q)) return;
        if (wireBlocks(q.o, X, Y, Z, q.W)) return;
        h[i] = q.k; n[m]++;
      });
    }
  }
  const all = plates.reduce((a, P) => a + P.R ** 2, 0);
  return { score: 100 * plates.reduce((a, P, m) => a + n[m] * P.R ** 2, 0) / (cells * all), hit, each: n.map(a => 100 * a / cells) };
}

// For the search: every (cell, jet position) that would reach plate P if no other plate were in the way, grouped by cell.
export function reach(P, S, G, index) {
  const cell = [], pos = [], { c, u, v } = P;
  S.forEach((q, i) => { if (facing(q, P) && inRack(q, P)) footprint(q, P, G, (at, x, y) => { if (!wireBlocks(q.o, c[0] + x * u[0] + y * v[0], c[1] + x * u[1] + y * v[1], c[2] + x * u[2] + y * v[2], q.W)) { cell.push(index[at]); pos.push(i); } }); });
  const n = index.count, off = new Uint32Array(n + 1), list = new Uint16Array(cell.length);
  for (const a of cell) off[a + 1]++; for (let i = 0; i < n; i++) off[i + 1] += off[i];
  const at = off.slice(); cell.forEach((a, i) => { list[at[a]++] = pos[i]; });
  return { off, list };
}
