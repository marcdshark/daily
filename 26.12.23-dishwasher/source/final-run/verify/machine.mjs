// Bosch SMS40E12EU: lower spray arm 00668148 (460 mm), lower rack 20002125 (525 x 515 x 135 mm), upper arm 00668147/11012631.
// Nozzle places: measured from the part photos in build/references/machine. Jet angles, prong size and spacing, arm height: ASSUMED.
import { RAD } from './geom.mjs';

export const RW = 0.525, RD = 0.515, RH = 0.135, WIRE = 0.002;
export const PLATE_T = 0.006, GAP = 0.002, LARGE = 0.125, SMALL = 0.10;

// ---- rack. x: left to right, y: front (-) to back (+). Floor wire tops at z = 0.
export const ROWS = [-0.175, -0.075, 0.075, 0.175];   // prong rows, running left to right
export const TINE_H = 0.075, TINE_PITCH = 0.030;
export const wires = [];
const seg = (a, b, kind, r = WIRE) => wires.push({ a, b, r, kind });
for (let i = -4; i <= 4; i++) seg([i * 0.062, -RD / 2, -WIRE], [i * 0.062, RD / 2, -WIRE], 'floor');
for (const y of [-RD / 2, -0.175, -0.075, 0, 0.075, 0.175, RD / 2]) seg([-RW / 2, y, -3 * WIRE], [RW / 2, y, -3 * WIRE], 'floor');
export const tineX = []; for (let i = 0; i < 16; i++) tineX.push(+((i - 7.5) * TINE_PITCH).toFixed(4));
for (const y of ROWS) for (const x of tineX) seg([x, y, 0], [x, y, TINE_H], 'tine');
for (const z of [RH * 0.55, RH]) {
  seg([-RW / 2, -RD / 2, z], [RW / 2, -RD / 2, z], 'rim'); seg([-RW / 2, RD / 2, z], [RW / 2, RD / 2, z], 'rim');
  seg([-RW / 2, -RD / 2, z], [-RW / 2, RD / 2, z], 'rim'); seg([RW / 2, -RD / 2, z], [RW / 2, RD / 2, z], 'rim');
}
for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) {
  seg([i * 0.085, s * RD / 2, 0], [i * 0.085, s * RD / 2, RH], 'wall');
  seg([s * RW / 2, i * 0.082, 0], [s * RW / 2, i * 0.082, RH], 'wall');
}

// ---- arms. x, y: nozzle place in the arm's frame at angle 0 (mm). tan: tilt against the spin, out: tilt outwards (degrees).
export const ARM_Z = -0.045;
export const NOZZLES = [
  // one half: three round nozzles and the tip slot
  { x: -75, y: -15, tan: 12, out: -20 }, { x: -168, y: -15, tan: 8, out: 0 }, { x: -211, y: -11, tan: 10, out: 20 },
  { x: -228, y: -4, tan: 45, out: 10, slot: true },
  // other half: five round nozzles and the tip slot
  { x: 43, y: 5, tan: 10, out: -25 }, { x: 90, y: 9, tan: 5, out: -8 }, { x: 114, y: 10, tan: 12, out: 8 },
  { x: 139, y: 11, tan: 5, out: -12 }, { x: 190, y: 8, tan: 25, out: 18 }, { x: 228, y: -3, tan: 45, out: 10, slot: true },
  // upper arm: the one nozzle seen on its underside, spraying down
  { x: 50, y: 0, tan: 5, out: 5, down: true },
];
export const UPPER_Z = 0.30;
// plausible tilts: the middle one is drawn on screen
export const TILTS = [{ tan: 0, out: 0 }, { tan: -6, out: -4 }, { tan: 6, out: 4 }];

// Rays for K arm angles (one anticlockwise turn) and S rays across each jet's width. Returns [ox,oy,oz,dx,dy,dz] * n and the angle step of each.
export function rays(tilt, K, S) {
  const R = new Float64Array(NOZZLES.length * K * S * 6), step = new Uint16Array(NOZZLES.length * K * S);
  let n = 0;
  for (let k = 0; k < K; k++) {
    const a = k / K * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
    for (const z of NOZZLES) {
      const x = z.x / 1000, y = z.y / 1000, rl = Math.hypot(x, y);
      const er = [x / rl, y / rl], et = [-er[1], er[0]];   // outwards, and the way the arm turns
      for (let s = 0; s < S; s++) {
        // round jets: a thin cone (sunflower points, 3 degrees). Slots: a flat fan, 10 degrees each way, outwards-inwards.
        let dOut, dTan;
        if (z.slot) { dOut = ((s + 0.5) / S - 0.5) * 20; dTan = 0; }
        else { const q = 3 * Math.sqrt((s + 0.5) / S), th = s * 2.399963; dOut = q * Math.cos(th); dTan = q * Math.sin(th); }
        const o = Math.tan((z.out + tilt.out + dOut) * RAD), t = -Math.tan((z.tan + tilt.tan + dTan) * RAD);
        const hx = er[0] * o + et[0] * t, hy = er[1] * o + et[1] * t, hz = z.down ? -1 : 1, l = Math.hypot(hx, hy, hz);
        const ox = ca * x - sa * y, oy = sa * x + ca * y, dx = ca * hx - sa * hy, dy = sa * hx + ca * hy;
        R.set([ox, oy, z.down ? UPPER_Z : ARM_Z, dx / l, dy / l, hz / l], n * 6); step[n] = k; n++;
      }
    }
  }
  return { R, step, n };
}

// distance along each ray to the first wire (wires are never removed)
export function wireDistance({ R, n }) {
  const D = new Float32Array(n).fill(1e9);
  for (let i = 0; i < n; i++) {
    const o = i * 6, ox = R[o], oy = R[o + 1], oz = R[o + 2], dx = R[o + 3], dy = R[o + 4], dz = R[o + 5];
    for (const w of wires) {
      // closest approach between the ray and the wire segment
      const ex = w.b[0] - w.a[0], ey = w.b[1] - w.a[1], ez = w.b[2] - w.a[2], rx = ox - w.a[0], ry = oy - w.a[1], rz = oz - w.a[2];
      const b = dx * ex + dy * ey + dz * ez, e = ex * ex + ey * ey + ez * ez, c = dx * rx + dy * ry + dz * rz, f = ex * rx + ey * ry + ez * rz;
      const den = e - b * b;
      let s = den > 1e-12 ? (b * f - c * e) / den : 0;
      let t = (f + b * s) / e; t = t < 0 ? 0 : t > 1 ? 1 : t; s = b * t - c;
      if (s <= 0 || s >= D[i]) continue;
      const px = rx + dx * s - ex * t, py = ry + dy * s - ey * t, pz = rz + dz * s - ez * t;
      if (px * px + py * py + pz * pz < w.r * w.r) D[i] = s;
    }
  }
  return D;
}
