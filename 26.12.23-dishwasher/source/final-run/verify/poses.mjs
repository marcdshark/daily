// Resting poses: a plate stands on a point of the floor and tips until real wires stop it.
import { plate, discSeg, discDisc, dot, sub, RAD } from './geom.mjs';
import { wires, RW, RD, PLATE_T, GAP } from './machine.mjs';

const supports = wires.filter(w => w.kind !== 'floor');
const MAXLEAN = 35 * RAD;

function clearance(P, near) {
  let m = Infinity;
  for (const w of near) m = Math.min(m, discSeg(P, w.a, w.b).d - w.r - PLATE_T / 2);
  return m;
}

// dir: +1 tips towards the dirty side, -1 away from it. Returns the resting plate, or null if it would fall.
export function rest(x, y, yaw, R, dir) {
  const near = supports.filter(w => discSeg(plate(x, y, yaw, 0, R), w.a, w.b).d < 0.13);
  if (clearance(plate(x, y, yaw, 0, R), near) < 0) return null;   // cannot even be put there
  let lo = 0, hi = null;
  for (let a = 2 * RAD; a <= MAXLEAN; a += 2 * RAD) {
    if (clearance(plate(x, y, yaw, dir * a, R), near) < 0) { hi = a; break; }
    lo = a;
  }
  if (hi === null) return null;                                    // nothing catches it
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (clearance(plate(x, y, yaw, dir * m, R), near) < 0) hi = m; else lo = m; }
  const P = plate(x, y, yaw, dir * lo, R);
  // stable only if what holds it is on both sides of its middle (within 3 mm of touching)
  let left = false, right = false;
  for (const w of near) {
    const h = discSeg(P, w.a, w.b);
    if (h.d - w.r - PLATE_T / 2 > 0.003) continue;
    const u = dot(sub(h.p, P.c), P.u);
    if (u > -0.008) right = true;
    if (u < 0.008) left = true;
  }
  if (!left || !right) return null;
  // inside the rack
  const ex = R * Math.sqrt(P.u[0] ** 2 + P.v[0] ** 2), ey = R * Math.sqrt(P.u[1] ** 2 + P.v[1] ** 2);
  if (Math.abs(P.c[0]) + ex > RW / 2 - 0.002 || Math.abs(P.c[1]) + ey > RD / 2 - 0.002) return null;
  return P;
}

export const clash = (A, B) => discDisc(A, B, PLATE_T + GAP) < PLATE_T + GAP;

export function legal(plates) {
  for (let i = 0; i < plates.length; i++) for (let j = 0; j < i; j++) if (clash(plates[i], plates[j])) return false;
  return true;
}
