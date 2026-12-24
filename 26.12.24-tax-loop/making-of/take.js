// The whole take as numbers: every function here is pure in t. Node checks it, the page draws it.
export const W = 1920, H = 1080, CX = 960, CY = 536, R0 = 352, N = 766;
export const GAP = 30, G = GAP / R0;               // gap: 30 world units = 30 px at final framing
export const DTH = (2 * Math.PI - G) / (N - 1);    // angle between neighbouring stops
export const theta = s => Math.PI / 2 - G / 2 - s * DTH;   // stop index 0..765 (screen y is down)
export const ringPos = s => [R0 * Math.cos(theta(s)), R0 * Math.sin(theta(s))];
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = v => { v = clamp(v); return v * v * v * (v * (v * 6 - 15) + 10); };
export const mix = (a, b, w) => a + (b - a) * w;

// Head position (stop index = arrows landed). Speed: piecewise linear v0 -> mean -> v1, so it only rises,
// then brakes as (1-u)^n from 16 s to stop on 765 (the 766th stop) at 17.2 s.
const T = [6, 8, 11, 12.5, 13.75, 15, 16], S = [3, 19, 183, 279, 387, 548, 699], V = [0, 22, 60, 73, 103, 140, 158];
export function head(t) {
  if (t <= 6) return 3;
  if (t >= 17.2) return 765;
  if (t >= 16) { const n = 158 * 1.2 / 66 - 1; return 765 - 66 * Math.pow(1 - (t - 16) / 1.2, n + 1); }
  let i = 0; while (t > T[i + 1]) i++;
  const d = T[i + 1] - T[i], mean = (S[i + 1] - S[i]) / d, v0 = V[i], v1 = V[i + 1];
  const k = (v1 - mean) / (v1 - v0), x = (t - T[i]) / d;
  if (x <= k) return S[i] + d * (v0 * x + (mean - v0) * x * x / (2 * k));
  const y = x - k;
  return S[i] + d * (k * (v0 + mean) / 2 + mean * y + (v1 - mean) * y * y / (2 * (1 - k)));
}
export const HIT = 21.05;   // the last arrow lands
export const LEAVE = HIT + .15;   // the hit is seen, then the cards go and the camera pulls back
export const counter = t => t >= HIT ? 766 : t < 6 ? (t >= 5.3 ? 3 : t >= 3.7 ? 2 : t >= 2 ? 1 : 0) : Math.floor(head(t) + 1e-6);
// When arrow i (stop i to i+1) landed.
export const landTimes = Array.from({ length: N - 1 }, (_, i) => {
  let a = 6, b = 17.2;
  if (i + 1 <= 3) return 0;
  for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (head(m) < i + 1) a = m; else b = m; }
  return b;
});

// Zoom: monotone cubic through keys in log space.
const Z = [[6, 180], [7, 105], [8, 50], [9.5, 23], [10.2, 18], [11, 11], [11.7, 4.2], [12.3, 2.1], [13, 1.45], [13.75, 1.37], [14.3, 1.375], [14.85, 1.365], [15.4, 1.2], [16.2, .982], [18, 1]];
function pchip(keys, t) {
  const x = keys.map(k => k[0]), y = keys.map(k => Math.log(k[1])), n = x.length;
  if (t <= x[0]) return keys[0][1];
  if (t >= x[n - 1]) return keys[n - 1][1];
  const d = i => (y[i + 1] - y[i]) / (x[i + 1] - x[i]);
  const m = i => {
    if (i === 0) return d(0) * .3;
    if (i === n - 1) return 0;
    const a = d(i - 1), b = d(i); if (a * b <= 0) return 0;
    const h0 = x[i] - x[i - 1], h1 = x[i + 1] - x[i], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
    return (w1 + w2) / (w1 / a + w2 / b);
  };
  let i = 0; while (t > x[i + 1]) i++;
  const h = x[i + 1] - x[i], u = (t - x[i]) / h, u2 = u * u, u3 = u2 * u;
  return Math.exp((2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m(i) + (-2 * u3 + 3 * u2) * y[i + 1] + (u3 - u2) * h * m(i + 1));
}
export const zoom = t => pchip(Z, t);

// Camera. A target on the sheet, the screen point it sits at, a zoom, and two angles:
// pitch tips it down from straight above, yaw turns it. Keys are [t, degrees].
// Pitch keys are [t, degrees, degrees a second]. From 15 s it swings up to flat, fastest just before it stops at 16.2.
export const FOCAL = 1300, PITCH = [[6, 0, 0], [7.8, 60, 0], [10, 60, 0], [11.5, 50, -5], [13, 45, -4], [14, 40, -9], [15, 24, -12]];
const pitchAt = t => {
  if (t >= 16.2) return 0;
  if (t >= 15) { const u = (t - 15) / 1.2; return (24 - 14.4 * u - 9.6 * Math.pow(u, 2.2)) * Math.PI / 180; }
  if (t <= 6) return 0;
  let i = 0; while (t > PITCH[i + 1][0]) i++;
  const [a, b] = [PITCH[i], PITCH[i + 1]], h = b[0] - a[0], u = (t - a[0]) / h, u2 = u * u, u3 = u2 * u;
  return ((2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * a[2] + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * h * b[2]) * Math.PI / 180;
};
export const heading = s => -(G / 2 + s * DTH);   // direction of travel on the sheet, unwrapped
// How much the camera is chasing: it turns to hold the path running up and right, then turns back.
export const chase = t => smooth((t - 6.1) / 1.7) * (1 - smooth((t - 10.3) / 4));
function takeCam(t, z = zoom(t)) {
  const s = head(t), p = ringPos(s), h = heading(s), tan = [Math.cos(h), Math.sin(h)];
  const pitch = pitchAt(t), tip = clamp(pitch / (60 * Math.PI / 180));
  const yaw = chase(t) * (h + 40 * Math.PI / 180);
  const w = smooth((t - 10.9) / 2.1), back = mix(320, 400, tip);
  const off = [mix(back * tan[0], p[0] * z, w), mix(back * tan[1], p[1] * z, w)];
  return { s, z, c: [p[0] - off[0] / z, p[1] - off[1] / z], pitch, yaw, o: [-80 * tip * (1 - w), tip * mix(170, 25, w)] };
}
// 0 to 6 s the camera stands straight above one card, then whips to the next; the whips end as the arrows land.
export const ZC = 840, LANDS = [2, 3.7, 5.3], WHIP = .38;
export const whip = (i, t) => smooth((t - (LANDS[i] - WHIP)) / WHIP);
const push = t => { let p = smooth(t / 1.7); LANDS.forEach((l, i) => { p = mix(p, smooth((t - l) / 1.7), whip(i, t)); }); return p; };
const bez4 = u => 1 - Math.pow(1 - clamp(u), 4) * (1 + 4 * clamp(u));   // starts still, long ease out
const DEG = Math.PI / 180, DIVE_Z = 30, DIVE_Y = 866;
// 18 to 25 s the camera holds the gap: it dives to it, then pulls back to straight above.
function endCam(t) {
  const dive = bez4((t - 18) / 1.25), back = bez4((t - 21.25) / 1.05);
  const near = Math.log(DIVE_Z) * dive + .04 * clamp((t - 19.25) / 2);
  const hit = t > HIT && t < HIT + .16 ? .018 * Math.sin(Math.PI * (t - HIT) / .16) : 0;
  const z = Math.exp(near * (1 - back)) * (1 + hit), y = mix(mix(CY + R0, DIVE_Y, dive), CY + R0, back);
  if (t >= 22.3) return { s: 765, z: 1 + .012 * smooth((t - 22.9) / 2.1), c: [0, 0], pitch: 0, yaw: 0, o: [0, 0] };
  return { s: 765, z, c: [0, R0], pitch: 40 * DEG * dive * (1 - back), yaw: 0, o: [0, y - CY] };
}
export function camera(t) {
  if (t >= 18) return endCam(t);
  if (t >= 6.9) return takeCam(t);
  if (t >= 6) return takeCam(t, Math.exp(mix(Math.log(ZC * (1 + .03 * push(6))), Math.log(zoom(t)), smooth((t - 6) / .9))));
  const z = ZC * (1 + .03 * push(t)), h = heading(3), off = [320 * Math.cos(h), 320 * Math.sin(h)];
  let F = ringPos(0);
  for (let i = 0; i < 3; i++) { const w = whip(i, t), q = ringPos(i + 1); F = [mix(F[0], q[0], w), mix(F[1], q[1], w)]; }
  return { s: 3, z, c: [F[0] - off[0] / z, F[1] - off[1] / z], pitch: 0, yaw: 0, o: [0, 0] };
}
// Where a card's own stop sits on screen while the card is held.
export const ANCHOR = [CX + 320 * Math.cos(heading(3)), CY + 320 * Math.sin(heading(3))];
export const boost = t => 1 + .68 * smooth((t - 9.4) / .7) * (1 - smooth((t - 11) / .5));
// World [x, y, height] to screen [x, y, scale]. The shader in scene.js does the same sum.
export function toScreen(cam, p) {
  const ax = (p[0] - cam.c[0]) * cam.z, ay = (p[1] - cam.c[1]) * cam.z, h = (p[2] || 0) * cam.z;
  const cy = Math.cos(cam.yaw || 0), sy = Math.sin(cam.yaw || 0), C = Math.cos(cam.pitch || 0), S = Math.sin(cam.pitch || 0);
  const dx = ax * cy + ay * sy, dy = -ax * sy + ay * cy;
  const k = FOCAL / Math.max(150, FOCAL - dy * S - h * C);
  return [CX + cam.o[0] + dx * k, CY + cam.o[1] + (dy * C - h * S) * k, k];
}
export const headScreen = t => { const c = camera(t); return toScreen(c, ringPos(c.s)); };
