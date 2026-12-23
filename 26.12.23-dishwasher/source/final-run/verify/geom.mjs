// Geometry shared by the catalog, the scorer and the checker. Metres, z up, rack floor wire tops at z = 0.
export const RAD = Math.PI / 180;
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = a => Math.hypot(a[0], a[1], a[2]);

// A plate standing on rim point (x, y), dirty face looking along yaw, tipped by lean
// (positive: the top goes towards the dirty side). u, v span the face.
export function plate(x, y, yaw, lean, R) {
  const h = [Math.cos(yaw), Math.sin(yaw), 0], cl = Math.cos(lean), sl = Math.sin(lean);
  const up = [h[0] * sl, h[1] * sl, cl], n = [h[0] * cl, h[1] * cl, -sl], u = [-h[1], h[0], 0];
  return { x, y, yaw, lean, R, c: [x + up[0] * R, y + up[1] * R, up[2] * R + 0.003], n, u, v: up };
}

// closest point of a disc (a convex set) to p
export function onDisc(P, p) {
  const w = sub(p, P.c), d = dot(w, P.n), q = sub(w, mul(P.n, d)), r = len(q);
  return add(P.c, r > P.R ? mul(q, P.R / r) : q);
}
export const discPoint = (P, p) => len(sub(p, onDisc(P, p)));

// distance disc to segment: convex along the segment, so ternary search is exact
export function discSeg(P, a, b) {
  const d = sub(b, a); let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) {
    const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    if (discPoint(P, add(a, mul(d, m1))) < discPoint(P, add(a, mul(d, m2)))) hi = m2; else lo = m1;
  }
  const p = add(a, mul(d, lo));
  return { d: discPoint(P, p), p };
}

// distance between two discs. Two flat convex sets are closest (or cross) at the rim of one of them,
// so walk each rim and refine around the closest point. Symmetric, and no slow convergence on near-parallel plates.
const STEPS = 72, COS = [], SIN = [];
for (let i = 0; i < STEPS; i++) { COS.push(Math.cos(i / STEPS * 2 * Math.PI)); SIN.push(Math.sin(i / STEPS * 2 * Math.PI)); }
function rimTo(A, B) {
  const at = (c, s) => discPoint(B, [A.c[0] + A.R * (c * A.u[0] + s * A.v[0]), A.c[1] + A.R * (c * A.u[1] + s * A.v[1]), A.c[2] + A.R * (c * A.u[2] + s * A.v[2])]);
  let best = Infinity, k = 0;
  for (let i = 0; i < STEPS; i++) { const d = at(COS[i], SIN[i]); if (d < best) { best = d; k = i; } }
  let lo = (k - 1) / STEPS * 2 * Math.PI, hi = (k + 1) / STEPS * 2 * Math.PI;
  for (let i = 0; i < 24; i++) {
    const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    if (at(Math.cos(m1), Math.sin(m1)) < at(Math.cos(m2), Math.sin(m2))) hi = m2; else lo = m1;
  }
  return Math.min(best, at(Math.cos(lo), Math.sin(lo)));
}
export function discDisc(A, B, limit) {
  if (len(sub(A.c, B.c)) > A.R + B.R + limit) return Infinity;
  const d = rimTo(A, B);
  return d < limit ? d : Math.min(d, rimTo(B, A));
}
