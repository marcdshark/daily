// The cards and the arrows that come out of their words: flat type, pinned to its stop on the sheet.
// 0 to 8.5 s: §§ 1, 63, 225, 224. 18.6 s on: § 4611, § 1 again, and the last arrow.
import { W, H, R0, N, ringPos, camera, toScreen, clamp, smooth, mix, head, whip, LANDS, ZC, ANCHOR, HIT, LEAVE } from './take.js';
import { CARDS, NEXT_TITLE, LAST, section } from './words.js';
const INK = '#0d3a2b', HOT = '#e5401b', CREAM = '#fffbea';
let L, x, arcPts;
export const init = (loop, ctx, path) => { L = loop; x = ctx; arcPts = path; };
export const boxes = [];   // what reached the screen, for the checks
const font = (w, s, track = 0) => { x.font = `${w} ${s}px Besley`; x.letterSpacing = track * s + 'px'; };
const text = (str, px, py) => {
  x.fillText(str, px, py);
  const m = x.measureText(str), T = x.getTransform(), a = T.transformPoint({ x: px - m.actualBoundingBoxLeft, y: py - m.actualBoundingBoxAscent }), b = T.transformPoint({ x: px + m.actualBoundingBoxRight, y: py + m.actualBoundingBoxDescent });
  boxes.push({ str, alpha: x.globalAlpha, box: [a.x, a.y, b.x, b.y] });
};
// A card's own screen: local coordinates are screen coordinates while the card is held. world() maps them
// onto the sheet under the camera, so zooming out shrinks the card into its stop.
function world(cam, stop, hold, anchor) {
  const o = toScreen(cam, ringPos(stop)), a = cam.z * o[2] / hold;   // upright and facing the camera: only its place and size come from the sheet
  return { m: [a, 0, 0, a, o[0] - a * anchor[0], o[1] - a * anchor[1]], scale: a };
}
const apply = (m, [px, py]) => [m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]];

// ---------- the four cards ----------
// Where each card's number and title stand: [x, baseline, size] each.
const SPEC = [
  { num: [66, 414, 250], rows: [[66, 684, 250]], quote: 880, thick: 30 },
  { num: [150, 430, 330], rows: [[156, 610, 176], [156, 780, 176]], quote: 930, thick: 42 },
  { num: [150, 430, 330], rows: [[156, 610, 160], [156, 775, 160]], quote: 930, thick: 42 },
  { num: [150, 430, 330], rows: [[156, 650, 200]], quote: 930, thick: 42 },
];
// The next section, soft, top right: where its number stands and how much smaller it is than on its own card.
const soft = i => i === 0 ? { at: [1320, 250], k: .34 } : { at: [1350, 340], k: .3 };
function group(i, titles, spec) {   // number and title of section i, around the number's own origin
  const [nx, ny, ns] = spec.num;
  font(900, ns, -.035); text(section(L[i]), 0, 0);
  titles.forEach((v, r) => { const [tx, ty, ts] = spec.rows[r]; font(900, ts, -.038); text(v, tx - nx, ty - ny); });
}
function block(i) {   // the slice of law and the red block on the referring words; returns where the arrow leaves
  const c = CARDS[i], q = SPEC[i].quote; let px = i ? 160 : 78;
  font(500, 66); const bw0 = x.measureText(c.before).width;
  font(800, 66); const bw = x.measureText(c.ref).width;
  return { c, q, px, bw0, bw, from: [px + bw0 + bw * .6 + (i ? bw * .1 : 0), q - 66] };
}
function law(i, lit) {
  const { c, q, px, bw0, bw } = block(i);
  x.fillStyle = INK; font(500, 66); text(c.before, px, q);
  x.save(); x.globalAlpha *= lit; x.fillStyle = HOT; x.fillRect(px + bw0 - 14, q - 66, bw + 28, 92); x.restore();
  x.fillStyle = lit > .5 ? CREAM : INK; font(800, 66); text(c.ref, px + bw0, q);
  x.fillStyle = INK; font(500, 66); text(c.after, px + bw0 + bw + 16, q);
}
// An arrow along a polyline, from a to b of its length, with the look's swept head and a soft shadow.
function arrow(P, a, b, thick, headSize, headAlpha = 1) {
  if (b <= a + .001) return;
  const len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = d => { let i = 1; while (i < P.length - 1 && len[i] < d) i++; const u = clamp((d - len[i - 1]) / (len[i] - len[i - 1] || 1)); return [mix(P[i - 1][0], P[i][0], u), mix(P[i - 1][1], P[i][1], u)]; };
  const total = len.at(-1), d0 = a * total, d1 = b * total, tip = at(d1), back = at(Math.max(0, d1 - headSize * .9)), ang = Math.atan2(tip[1] - back[1], tip[0] - back[0]);
  const end = Math.max(d0, d1 - headSize * .5 * headAlpha);
  x.save(); x.shadowColor = 'rgba(13,58,43,.4)'; x.shadowBlur = thick; x.shadowOffsetY = thick * .9;
  x.strokeStyle = HOT; x.fillStyle = HOT; x.lineWidth = thick; x.lineJoin = 'round'; x.lineCap = 'butt';
  x.beginPath(); x.moveTo(...at(d0)); for (let i = 1; i < P.length; i++) if (len[i] > d0 && len[i] < end) x.lineTo(...P[i]); x.lineTo(...at(end)); x.stroke();
  if (headAlpha > 0) {
    const s = headSize * headAlpha; x.translate(...tip); x.rotate(ang);
    x.beginPath(); x.moveTo(0, 0); x.lineTo(-s * 1.3, -s * .62); x.lineTo(-s, 0); x.lineTo(-s * 1.3, s * .62); x.closePath(); x.fill();
  }
  x.restore();
}
const bezier = (p0, p1, p2, p3, n = 40) => Array.from({ length: n + 1 }, (_, k) => { const t = k / n, u = 1 - t; return [0, 1].map(j => u * u * u * p0[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t * t * t * p3[j]); });

export const SWAP = 6.32;
// When card i's words light, when its arrow grows.
const LIT = [-1, 2.35, 4.05, 5.45];
const GROW = [t => mix(.72, 1, smooth(t / 1.3)), t => smooth((t - 2.6) / .7), t => smooth((t - 4.3) / .65), t => clamp(head(t) - 3)];
function opening(t, cam) {
  const cards = [];
  for (let i = 0; i < 4; i++) {
    const w = world(cam, i, ZC, ANCHOR), arrive = i ? whip(i - 1, t) : 1;
    cards.push({ i, w, arrive });
  }
  // text first, then every arrow over it
  for (const { i, w, arrive } of cards) {
    const spec = SPEC[i], fade = px => clamp((px * w.scale - 12) / 8) * (1 - smooth((t - 8.2) / .4));
    if (i && t < LANDS[i - 1] - .38) continue;
    // the law slides in with the card
    const q = fade(66);
    if (q > 0) { x.save(); x.setTransform(...w.m); x.globalAlpha = q; law(i, smooth((t - LIT[i]) / .15)); x.restore(); }
    const n = fade(spec.num[2]);
    if (n > 0) {
      x.save(); x.fillStyle = INK; x.globalAlpha = n;
      const own = apply(w.m, spec.num);
      if (i && arrive < 1) {   // the soft preview becomes the card: it travels and grows into place
        const s = soft(i - 1), k = mix(s.k, 1, arrive);
        x.translate(mix(s.at[0], spec.num[0], arrive), mix(s.at[1], spec.num[1], arrive)); x.scale(k, k);
        const blur = 5 * (1 - smooth(arrive * 1.2 - .2)); if (blur > .2) x.filter = `blur(${blur}px)`;
        x.globalAlpha = mix(.6, 1, arrive);
      } else x.translate(...own), x.scale(w.scale, w.scale);
      group(i, CARDS[i].title, spec); x.restore();
    }
    // the next one, soft, top right
    const next = i < 3 ? whip(i, t) : 0, appear = i ? smooth((t - LANDS[i - 1] - .05) / .25) : 1;
    if (next === 0 && appear > 0) {
      const s = soft(i), alpha = .6 * appear * fade(spec.num[2]) * (i === 3 ? 1 - smooth((t - 6) / .3) : 1);
      if (alpha > 0) {
        x.save(); x.fillStyle = INK; x.globalAlpha = alpha; x.filter = 'blur(5px)'; x.translate(...s.at); x.scale(s.k, s.k);
        group(i + 1, i < 3 ? CARDS[i + 1].title : NEXT_TITLE, SPEC[i < 3 ? i + 1 : 1]); x.restore();
      }
    }
  }
  for (const { i, w } of cards) {
    const from = apply(w.m, block(i).from), grow = GROW[i](t), spec = SPEC[i];
    let end, a = 0, headA = 1, over = 0;   // over: the arrow arches above the number it lands beside
    if (i < 3) {
      if (i && t < LIT[i]) continue;
      const nw = whip(i, t), s = soft(i), land = cards[i + 1].w, to = apply(land.m, [900, 165]);
      end = [mix(s.at[0] - 40, to[0], nw), mix(s.at[1] - 60, to[1], nw)]; over = nw;
      a = smooth((t - LANDS[i] + .03) / .2); headA = 1 - smooth((t - LANDS[i] - .08) / .1);
      if (a >= 1) continue;
    } else {
      if (t < 6 || t >= SWAP) continue;
      end = toScreen(cam, ringPos(Math.min(4, Math.max(3.35, head(t))))).slice(0, 2); a = 0;
    }
    const rise = Math.min(320, Math.abs(from[1] - end[1]) * .8) * Math.min(1, w.scale);
    const c1x = i ? 40 * w.scale : 0, c2 = [end[0] - mix(200, 700, over) * Math.min(1, w.scale), end[1] - mix(40, 150, over) * w.scale];
    if (i === 0) c2[0] = mix(from[0] + 8 * w.scale, c2[0], over), c2[1] = mix(end[1] - 10 * w.scale, c2[1], over);
    const P = bezier(from, [from[0] + c1x, from[1] - rise - 420 * over], c2, end);
    // the last one draws itself into the ring's first jump, solid red with its head on, and the ring's own takes over in one frame
    const m = i === 3 ? smooth((t - 6.08) / (SWAP - 6.1)) : 0, Q = m > 0 ? arcPts(cam, t, P.length).map((q, k) => [mix(P[k][0], q[0], m), mix(P[k][1], q[1], m)]) : P;
    x.save();
    arrow(Q, a, i === 3 ? 1 : grow, spec.thick * mix(1, .4, smooth((t - 6) / .35)), 100 * Math.min(1, Math.max(.45, w.scale)), headA);
    x.restore();
  }
}

// ---------- the end: the last card, § 1, the last arrow ----------
let diveAnchors;
const anchors = () => diveAnchors || (diveAnchors = [765, 0].map(s => toScreen(camera(19.25), ringPos(s)).slice(0, 2)));
function closing(t, cam) {
  const [a765, a1] = anchors(), w = world(cam, 765, 30, a765), v = world(cam, 0, 30, a1);
  const alpha = k => clamp((k - .2) / .35) * (1 - smooth((t - LEAVE) / .24));
  font(800, 62); const bw = x.measureText(LAST.ref).width;
  if (alpha(w.scale) > 0) {
    x.save(); x.setTransform(...w.m); x.fillStyle = INK; x.globalAlpha = alpha(w.scale); font(900, 150, -.035); text(section(L[N - 1]), 90, 330);
    x.globalAlpha = alpha(w.scale) * mix(.32, 1, smooth((t - 18.8) / .3)); font(600, 62); LAST.lines.forEach((s, i) => text(s, 96, 440 + i * 80));
    text(LAST.after, 96 + bw + 16, 680);
    x.fillStyle = HOT; x.globalAlpha = alpha(w.scale) * smooth((t - 19.8) / .3); x.fillRect(82, 616, bw + 28, 90);
    x.globalAlpha = alpha(w.scale); x.fillStyle = t > 19.95 ? CREAM : INK; font(800, 62); text(LAST.ref, 96, 680); x.restore();
  }
  if (alpha(v.scale) > 0) {
    x.save(); x.setTransform(...v.m); x.fillStyle = INK; x.globalAlpha = alpha(v.scale);
    font(900, 270, -.035); text(section(L[0]), 1290, 440); font(900, 112, -.035); L[0].title.split(' ').forEach((s, i) => text(s, 1295, 575 + i * 108)); x.restore();
  }
  if (t < HIT - .5) return;
  // the last arrow: out of the words, across the gap, onto § 1; after the hit it draws itself into the ring
  const from = apply(w.m, [96 + bw * .6, 706]), mid = apply(w.m, [1000, 560]);
  const big = [...bezier(from, apply(w.m, [420, 960]), apply(w.m, [860, 860]), mid), ...bezier(mid, apply(w.m, [1040, 470]), apply(v.m, [1102, 378]), apply(v.m, [1265, 354])).slice(1)];
  const m = smooth((t - LEAVE) / .2), g0 = toScreen(cam, ringPos(765)), g1 = toScreen(cam, ringPos(0)), size = Math.max(1, cam.z) ** .25;
  const flat = big.map((_, i) => { const u = i / (big.length - 1); return [mix(g0[0] - 12 * size, g1[0] + 33 * size, u), mix(g0[1], g1[1], u)]; });
  const P = big.map((p, i) => [mix(p[0], flat[i][0], m), mix(p[1], flat[i][1], m)]);
  arrow(P, 0, smooth((t - HIT + .5) / .5), mix(42, 14, m), mix(92, 38, m));
}

export const visible = t => t < 8.6 || t >= 18.55;
export function draw(t) {
  boxes.length = 0; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  const cam = camera(t);
  if (t < 8.6) opening(t, cam); else if (t >= 18.55) closing(t, cam);
  x.letterSpacing = '0px';
}
// How far the fastest card moves across the frame while the shutter is open, in px.
export function motion(t, h) {
  let worst = 0;
  const pts = t < 8.6 ? [0, 1, 2, 3].map(i => [ringPos(i), ZC]) : t >= 18.55 ? [[ringPos(765), 30], [ringPos(0), 30]] : [];
  const a = camera(t - h), b = camera(t + h);
  for (const [p, z] of pts) for (const off of [[0, 0], [-1000, -400]]) {
    const q = [p[0] + off[0] / z, p[1] + off[1] / z], u = toScreen(a, q), v = toScreen(b, q);
    const inside = r => r[0] > -2400 && r[0] < W + 2400 && r[1] > -1200 && r[1] < H + 1200;
    if (inside(u) || inside(v)) worst = Math.max(worst, Math.hypot(v[0] - u[0], v[1] - u[1]));
  }
  return worst;
}
