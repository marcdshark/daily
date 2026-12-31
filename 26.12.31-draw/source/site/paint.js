// One frame is a pure function of a scene: the live page, the replay, the share picture and the judging stills share it.
import { judge, bbox } from './core.js';

const INK = '#16140F', BLUE = '#1F3BFF', RED = '#FF4A1C', NAMED = '#CC3410', PAPER = '#F3EEE3';
const W = 1080, H = 1350; // the 4:5 band everything that matters sits in (390x488 pt)
const q = new URLSearchParams(location.search);

const canvas = document.getElementById('c');
const make = () => document.createElement('canvas');
let ctx = canvas.getContext('2d'), paper = make(), grid = make(), ink = make(), fx = make();
const wide = make(); // everyone's lines, painted once
let cw, ch, dpr, k, ox, oy; // design -> device: x*k+ox
export const layout = () => ({ k: k / dpr, left: ox / dpr, top: oy / dpr, width: W * k / dpr, height: H * k / dpr, dpr });

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const out3 = x => 1 - (1 - clamp(x)) ** 3;
export function bezier(x1, y1, x2, y2) {
  const f = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return x => { x = clamp(x); let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; f(x1, x2, m) < x ? lo = m : hi = m; } return f(y1, y2, lo); };
}
const inkEase = bezier(0.45, 0, 0.18, 1); // slows into the miss
const pullEase = bezier(0.65, 0, 0.35, 1);
// The sheet's place on screen, in band units: sheet point p shows at p*z + (tx,ty). Widths never scale.
const FLAT = { z: 1, tx: 0, ty: 0 };
const on = (v, p) => [p[0] * v.z + v.tx, p[1] * v.z + v.ty];
const sheet = (c, v) => c.setTransform(k * v.z, 0, 0, k * v.z, ox + k * v.tx, oy + k * v.ty);

function rng(seed) { return () => (seed = (seed * 48271) % 2147483647) / 2147483647; }
const grain = Array.from({ length: 12 }, (_, i) => {
  const c = make(); c.width = c.height = 256;
  const g = c.getContext('2d'), img = g.createImageData(256, 256), r = rng(1000 + i);
  for (let p = 0; p < img.data.length; p += 4) { const v = r() < 0.5 ? 0 : 255; img.data.set([v, v, v, Math.floor(r() * 255)], p); }
  g.putImageData(img, 0, 0);
  return c;
});

const design = c => c.setTransform(k, 0, 0, k, ox, oy);

function drawPaper() {
  const p = paper.getContext('2d');
  p.setTransform(1, 0, 0, 1, 0, 0);
  p.fillStyle = PAPER; p.fillRect(0, 0, cw, ch);
  design(p);
  const all = [-ox / k, -oy / k, cw / k, ch / k];
  let g = p.createRadialGradient(300, 240, 0, 300, 240, 900);
  g.addColorStop(0, '#F9F6EF'); g.addColorStop(1, 'rgba(249,246,239,0)');
  p.fillStyle = g; p.fillRect(...all);
  const mx = -ox / k + cw / k / 2, my = -oy / k + ch / k / 2, far = Math.hypot(cw, ch) / k / 2;
  g = p.createRadialGradient(mx, my, far * 0.45, mx, my, far);
  g.addColorStop(0, 'rgba(230,223,208,0)'); g.addColorStop(1, 'rgba(230,223,208,.9)');
  p.fillStyle = g; p.fillRect(...all);
}

// Squared paper, only inside the band, fading over its last 16 pt. It moves with the sheet; the window doesn't.
const EDGE = 16 * W / 390;
let gridKey = '';
function drawGrid(v) {
  const key = `${v.z} ${v.tx} ${v.ty}`;
  if (key === gridKey) return;
  gridKey = key;
  const p = grid.getContext('2d');
  p.setTransform(1, 0, 0, 1, 0, 0); p.clearRect(0, 0, cw, ch);
  design(p);
  p.lineWidth = 1.5; p.strokeStyle = '#2B4A6F';
  for (const axis of [0, 1]) {
    const shift = axis ? v.ty : v.tx, size = axis ? H : W, cell = 54 * v.z;
    for (let i = Math.floor(-shift / cell); i * cell + shift <= size; i++) {
      p.globalAlpha = i % 5 ? 0.09 : 0.14;
      const at = i * cell + shift;
      p.beginPath();
      if (axis) { p.moveTo(0, at); p.lineTo(W, at); } else { p.moveTo(at, 0); p.lineTo(at, H); }
      p.stroke();
    }
  }
  p.globalAlpha = 1;
  p.globalCompositeOperation = 'destination-in';
  for (const [x, y] of [[W, 0], [0, H]]) {
    const g = p.createLinearGradient(0, 0, x, y), e = EDGE / (x || y);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(e, '#000'); g.addColorStop(1 - e, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
    p.fillStyle = g; p.fillRect(-2, -2, W + 4, H + 4);
  }
  p.globalCompositeOperation = 'source-over';
}

// Four corner marks say where the picture ends. No box.
function corners(alpha = 1) {
  const len = 20 * W / 390, wide = 1.5 * W / 390, i = 8 * W / 390;
  ctx.fillStyle = `rgba(22,20,15,${.25 * alpha})`;
  for (const [x, y, dx, dy] of [[i, i, 1, 1], [W - i, i, -1, 1], [i, H - i, 1, -1], [W - i, H - i, -1, -1]]) {
    ctx.fillRect(x, y, dx * len, dy * wide);
    ctx.fillRect(x, y + dy * wide, dx * wide, dy * (len - wide));
  }
}

export function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, q.has('replay') ? 6 : 3);
  const vw = canvas.clientWidth, vh = canvas.clientHeight, band = Math.min(vw, vh * 0.8, 520);
  cw = Math.round(vw * dpr); ch = Math.round(vh * dpr);
  for (const c of [canvas, paper, grid, ink, fx, wide]) { c.width = cw; c.height = ch; }
  // the band sits high, so the buttons fit under it without moving the picture
  k = band * dpr / W; ox = (cw - W * k) / 2; oy = Math.round((ch - H * k) * 0.25);
  inked = 0; gridKey = ''; wideFor = null;
  drawPaper();
}

// ---- the felt-tip line, on its own layer. Widths, pools and crossings are worked out once per point.
let inked = 0, inkKey = '', marks = [];
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
function crosses(a, b, c, d) {
  const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
  if (!den) return null;
  const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den;
  const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
  return t > 0 && t < 1 && u > 0 && u < 1 ? [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] : null;
}
function dot(g, p, r, color) { g.fillStyle = color; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); }
// 18 where the finger is slow, 12 where it's fast
function mark(pts, i) {
  const a = pts[Math.max(0, i - 1)], b = pts[i];
  const v = i ? Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(8, b[2] - a[2]) : 0.5;
  const want = 18 - 6 * clamp((v - 0.45) / 0.55);
  const x = [];
  for (let j = 1; j < i - 3; j++) { const c = crosses(a, b, pts[j - 1], pts[j]); if (c) x.push(c); }
  return { w: i ? marks[i - 1].w * 0.65 + want * 0.35 : 16, pool: v < 0.4 && i % 3 === 0, x };
}
function inkUpTo(pts, n, v) {
  const g = ink.getContext('2d'), key = `${v.z} ${v.tx} ${v.ty}`;
  if (!inked) marks = [];
  if (n < inked || !inked || key !== inkKey) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch); inked = 0; inkKey = key; }
  design(g);
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = BLUE;
  for (let i = inked; i < n; i++) {
    const m = marks[i] ||= mark(pts, i);
    const b = on(v, pts[i]);
    if (!i) { dot(g, b, m.w / 2, BLUE); continue; }
    const a = on(v, pts[i - 1]), from = i > 1 ? mid(on(v, pts[i - 2]), a) : a, to = mid(a, b);
    g.lineWidth = m.w;
    g.beginPath(); g.moveTo(...from); g.quadraticCurveTo(a[0], a[1], ...to); g.lineTo(b[0], b[1]); g.stroke();
    if (m.pool) dot(g, a, m.w * 0.56, 'rgba(10,20,120,.18)'); // ink pools where the finger slows
    for (const c of m.x) dot(g, on(v, c), 8, 'rgba(10,20,110,.35)');
  }
  inked = n;
}

// ---- the reveal
function path(g, poly) { g.beginPath(); poly.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); }

// Two walks round the outline from the far side of the worst error, meeting on it.
function walks(real, target) {
  const n = real.length, len = [0];
  for (let i = 0; i < n; i++) len.push(len[i] + Math.hypot(real[(i + 1) % n][0] - real[i][0], real[(i + 1) % n][1] - real[i][1]));
  const L = len[n];
  let end = 0, d = Infinity;
  if (target) real.forEach((p, i) => { const e = Math.hypot(p[0] - target.x, p[1] - target.y); if (e < d) { d = e; end = i; } });
  else real.forEach((p, i) => { if (p[1] > real[end][1]) end = i; });
  const start = (len[end] + L / 2) % L;
  const at = u => {
    u = ((u % L) + L) % L;
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; len[m] <= u ? lo = m : hi = m; }
    const a = real[lo], b = real[(lo + 1) % n], t = (u - len[lo]) / (len[lo + 1] - len[lo] || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  return [1, -1].map(dir => {
    const steps = Math.ceil(L / 2 / 2.5);
    return Array.from({ length: steps + 1 }, (_, i) => at(start + dir * L / 2 * i / steps));
  });
}

function maskImage({ n, m }, cells) {
  const c = make(); c.width = n; c.height = m;
  const g = c.getContext('2d'), img = g.createImageData(n, m);
  for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) {
    let on = 0;
    for (let dy = -2; dy <= 2 && !on; dy++) for (let dx = -2; dx <= 2; dx++)
      if (x + dx >= 0 && x + dx < n && y + dy >= 0 && y + dy < m && cells[(y + dy) * n + x + dx]) { on = 1; break; }
    img.data[(y * n + x) * 4 + 3] = on ? 255 : 0;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// The named error, crisp: (the shape that has the land) minus (the one that hasn't), kept to the big piece.
function errorFill(round, flood, v) {
  const g = fx.getContext('2d'), { res } = round, { kind } = res;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, cw, ch);
  sheet(g, v);
  g.fillStyle = RED;
  path(g, res.portugal || (kind === 'missed' ? res.real : round.pts)); g.fill();
  if (!res.portugal) {
    g.globalCompositeOperation = 'destination-out';
    path(g, kind === 'missed' ? round.pts : res.real); g.fill();
    g.globalCompositeOperation = 'destination-in';
    const gr = res.grid;
    g.drawImage(res.loud.image, gr.x0, gr.y0, gr.n * gr.c, gr.m * gr.c);
  }
  if (flood < 1) { // rises from the outline
    g.globalCompositeOperation = 'destination-in';
    path(g, res.real); g.lineJoin = 'round'; g.lineWidth = Math.max(0.01, flood * 420); g.strokeStyle = '#000'; g.stroke();
  }
  g.globalCompositeOperation = 'source-atop';
  design(g);
  g.strokeStyle = 'rgba(22,20,15,.2)'; g.lineWidth = 4;
  g.beginPath();
  for (let u = -3 * H; u < W; u += 15) { g.moveTo(u, -H); g.lineTo(u + 3 * H, 2 * H); }
  g.stroke();
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.85; ctx.drawImage(fx, 0, 0); ctx.restore();
}

const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';
function text(str, x, y, font, color = INK, spacing = 0) {
  ctx.font = font; ctx.letterSpacing = `${spacing}px`; ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  const w = ctx.measureText(str).width; ctx.letterSpacing = '0px';
  return w;
}
const serif = (size, style = 'italic', weight = 400) => `${style} ${weight} ${size}px Fraunces, Georgia, serif`;

export function headAt(d) { // where the country's name lands, in design units
  ctx.font = serif(128, 'normal', 600); ctx.letterSpacing = '-2.5px';
  const draw = ctx.measureText('Draw ').width;
  ctx.font = serif(128);
  const name = `${d.say}.`, size = Math.min(128, 128 * (W - 72 - 40 - draw) / ctx.measureText(name).width);
  ctx.letterSpacing = '0px';
  return { x: 72 + draw, y: 212, size, name };
}
function headline(d, head) {
  const at = headAt(d);
  ctx.globalAlpha = head.draw;
  text('Draw ', 72, 212, serif(128, 'normal', 600), INK, -2.5);
  ctx.globalAlpha = 1;
  if (head.name) text(at.name, at.x, at.y, serif(at.size), INK, -2.5);
  ctx.globalAlpha = head.peek;
  text(head.dare === null ? 'No peeking.' : `No peeking. Your friend got ${head.dare}.`, 76, 272, serif(40), 'rgba(22,20,15,.55)');
  // a friend's score reads against the circle too, until the reveal's own line says it
  if (head.circle) text(`A circle gets ${head.circle}.`, 76, 314, `400 28px ${MONO}`, 'rgba(22,20,15,.55)');
  ctx.globalAlpha = 1;
}

// One line if it fits, else the two most even lines: never one lonely word.
function wrap(str, size, room) {
  ctx.font = serif(size); ctx.letterSpacing = '-1.5px';
  const width = t => ctx.measureText(t).width, words = str.split(' ');
  let lines = [str];
  if (width(str) > room) {
    let best = Infinity;
    for (let i = 1; i < words.length; i++) {
      const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')], w = Math.max(...two.map(width));
      if (w < best) { best = w; lines = two; }
    }
  }
  ctx.letterSpacing = '0px';
  return lines;
}

const SIZE = 104, LEAD = 112;
// The circle line sits under the verdict; with the crowd's facts below it, both move up to stay in the band.
const UNDER = 84, lineY = facts => facts ? Math.min(1290, 1336 - 48 - 34 * (facts - 1)) : 1290;
const verdictLines = round => wrap(round.res.text, SIZE, 920);
function verdict(round, r) {
  const { text: sentence, name } = round.res, from = sentence.indexOf(name), to = from + name.length;
  const lines = verdictLines(round), top = round.line - UNDER - (lines.length - 1) * LEAD;
  let n = 0, at = 0; // at: where this word starts in the sentence
  lines.forEach((line, i) => {
    const y = top + i * LEAD;
    let x = 72;
    for (const word of line.split(' ')) {
      ctx.font = serif(SIZE); ctx.letterSpacing = '-1.5px';
      const w = ctx.measureText(word).width, p = out3((r - 2.2 - n * 0.06) / 0.4);
      if (p > 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(x - 30, y - SIZE, w + 60, SIZE * 1.34); ctx.clip();
        const yy = y + (1 - p) * SIZE * 1.25;
        if (at >= from && at < to) { // a full stop stays in ink
          const core = word.slice(0, to - at);
          ctx.fillStyle = NAMED; ctx.fillText(core, x, yy);
          ctx.fillStyle = INK; ctx.fillText(word.slice(core.length), x + ctx.measureText(core).width, yy);
        } else { ctx.fillStyle = INK; ctx.fillText(word, x, yy); }
        ctx.restore();
      }
      x += w + ctx.measureText(' ').width; at += word.length + 1; n++;
    }
  });
  ctx.letterSpacing = '0px';
}

// A small circle, drawn by hand from the top.
function drawnCircle(cx, cy, p) {
  ctx.beginPath();
  for (let i = 0; i <= 60 * p; i++) {
    const a = -Math.PI / 2 + i / 60 * 2 * Math.PI, rr = 20.5 + 0.9 * Math.sin(2 * a + 1) + 0.5 * Math.sin(3 * a);
    ctx[i ? 'lineTo' : 'moveTo'](cx + rr * Math.cos(a), cy + rr * Math.sin(a));
  }
  ctx.strokeStyle = 'rgba(22,20,15,.8)'; ctx.lineWidth = 3; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke();
}
const SOFT = 'rgba(22,20,15,.8)';
// "70/100 (o) A circle gets 73." With no verdict the score is the big thing and only the circle part goes under it.
function score(round, r) {
  const { res } = round, y = round.line;
  let x = 72;
  if (res.text) {
    const p = clamp((r - 3.4) / 0.6);
    ctx.font = `400 52px ${MONO}`;
    const room = ctx.measureText(`${res.score}/100`).width;
    if (p > 0) text(`${Math.round(res.score * out3(p))}/100`, x, y, `400 52px ${MONO}`, SOFT);
    x += room + 28;
  } else {
    const p = clamp((r - 2.2) / 0.8);
    if (p <= 0) return;
    ctx.globalAlpha = clamp(p * 4);
    const w = text(`${Math.round(res.score * out3(p))}`, 66, y - UNDER, serif(250), INK, -6);
    text('/100', 66 + w + 14, y - UNDER, serif(90), 'rgba(22,20,15,.55)');
    ctx.globalAlpha = 1;
  }
  if (r > 4) drawnCircle(x + 22, y - 15, out3((r - 4) / 0.3));
  x += 44 + 16;
  ['A', 'circle', 'gets', `${res.circle}.`].forEach((word, i) => {
    ctx.font = serif(60);
    const w = ctx.measureText(word).width, p = out3((r - 4.2 - i * 0.05) / 0.3);
    if (p > 0) {
      ctx.save(); ctx.beginPath(); ctx.rect(x - 10, y - 60, w + 24, 80); ctx.clip();
      ctx.fillStyle = SOFT; ctx.fillText(word, x, y + (1 - p) * 75);
      ctx.restore();
    }
    x += w + ctx.measureText(' ').width;
  });
}

// ---- everyone else: their lines as a soft cloud, and two plain facts under the verdict
let wideFor = null, widened = 0;
function paintCrowd(round, share) { // lines join a few a frame, so they arrive staggered and no frame pays for them all
  const g = wide.getContext('2d'), v = round.v1, f = round.res.fit, lines = round.crowd.lines;
  const upto = Math.ceil(lines.length * share);
  if (wideFor !== round || upto < widened) { wideFor = round; widened = 0; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch); }
  design(g);
  g.filter = `blur(${0.75 * k}px)`;
  g.strokeStyle = 'rgba(22,20,15,.04)'; g.lineWidth = 1.5; g.lineJoin = 'round';
  for (const line of lines.slice(widened, upto)) { path(g, line.map(([x, y]) => on(v, [x * f.s + f.tx, y * f.s + f.ty]))); g.stroke(); }
  widened = upto;
  g.filter = 'none';
}
export function crowdFacts(crowd, score, say) {
  const sum = a => a.reduce((x, y) => x + y, 0), mean = a => Math.round(a.reduce((x, n, i) => x + n * i, 0) / sum(a));
  const facts = [], total = sum(crowd.all);
  if (total >= 20) facts.push(`Better than ${Math.floor(sum(crowd.all.slice(0, score)) / total * 100)}% of people who drew ${say}`);
  const other = crowd.all.map((n, i) => n - crowd.local[i]);
  if (sum(crowd.local) >= 10 && sum(other) >= 10) facts.push(`People in ${say}: ${mean(crowd.local)}. Everyone else: ${mean(other)}.`);
  return facts;
}
function facts(round, d, alpha) {
  ctx.globalAlpha = alpha;
  round.facts.forEach((line, i) => {
    const str = line.toUpperCase();
    ctx.font = `400 30px ${MONO}`; ctx.letterSpacing = '1.8px';
    const size = Math.min(30, 30 * 916 / ctx.measureText(str).width);
    text(str, 92, round.line + 48 + i * 34, `400 ${size}px ${MONO}`, 'rgba(22,20,15,.55)', size * 0.06);
  });
  ctx.globalAlpha = 1;
}

const marcOn = (round, f = round.res.fit) => round.marc.points.map(([x, y]) => [x * f.s + f.tx, y * f.s + f.ty]);
function marcLine(round, v, alpha) {
  path(ctx, marcOn(round).map(p => on(v, p)));
  ctx.strokeStyle = `rgba(31,59,255,${0.35 * alpha})`; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
}

// ---- framing: nothing drawn on the sheet ends up under the type or outside the band
const PAD = 14; // half a line, on screen
const HEAD = 300; // under "No peeking."
function placed(v, box, z, area) { // box at scale z (absolute), as near to where it was as `area` allows
  const half = [box.w * z / 2, box.h * z / 2], was = on(v, [box.cx, box.cy]);
  const [cx, cy] = [0, 1].map(i => clamp(was[i], area[i] + PAD + half[i], area[i + 2] - PAD - half[i]));
  return { z, tx: cx - box.cx * z, ty: cy - box.cy * z };
}
const fits = (box, area) => Math.min((area[2] - area[0] - 2 * PAD) / box.w, (area[3] - area[1] - 2 * PAD) / box.h);

// Where the sheet is while drawing: untouched, unless a replayed stroke ran outside the band.
function openingView(pts) {
  const box = bbox(pts);
  if (box.x0 >= PAD && box.x1 <= W - PAD && box.y0 >= PAD && box.y1 <= H - PAD) return FLAT;
  const area = [0, HEAD, W, H];
  return placed(FLAT, box, Math.min(1, fits(box, area)), area);
}
// Where it pulls back to: line, outline and Portugal all between the headline and the verdict.
function pulledView(round, v0) {
  const { res } = round;
  const box = bbox([...round.pts, ...res.real, ...(res.portugal || []), ...(round.marc ? marcOn(round) : [])]);
  const base = round.line - UNDER; // the verdict's last baseline, or the big score's
  const textTop = res.text ? base - (verdictLines(round).length - 1) * LEAD - SIZE * 0.8 : base - 200;
  const area = [0, round.marc ? HEAD + 36 : HEAD, W, textTop - 16]; // room for his label
  return { ...placed(v0, box, Math.min(0.98 * v0.z, fits(box, area)), area), area, box };
}
function viewAt(round, r) {
  const a = round.v0, b = round.v1, e = pullEase((r - 0.5) / 0.6);
  return e <= 0 ? a : { z: a.z + (b.z - a.z) * e, tx: a.tx + (b.tx - a.tx) * e, ty: a.ty + (b.ty - a.ty) * e };
}

// Everything the reveal needs, from a finished line.
export function makeRound(d, pts, replay, crowd = null) {
  const res = judge(pts.map(p => [p[0], p[1]]), d);
  const facts = crowd ? crowdFacts(crowd, res.score, d.say) : [];
  const round = { pts, res, walks: walks(res.real, res.loud), crowd, facts, line: lineY(facts.length), marc: (!replay && d.marc) || null }; // a replay shows only its own try
  if (res.loud) res.loud.image = maskImage(res.grid, res.loud.mask);
  round.v0 = replay ? openingView(pts) : FLAT;
  round.v1 = pulledView(round, round.v0);
  round.done = 4.9; // the circle line is fully in at about 4.65 s; nothing new before that
  return round;
}

// s: { d, pts, lift (ms or null), round, T (ms since the line began), head, extras (0..1 crowd), bare }
export function frame(s) {
  const T = s.T, lifted = s.lift !== null && T >= s.lift, r = lifted ? (T - s.lift) / 1000 : -1;
  const pts = s.pts, round = s.round;
  let n = pts.length;
  if (!lifted) { n = 0; while (n < pts.length && pts[n][2] <= T) n++; }
  const res = lifted && round ? round.res : null;
  const v = res ? viewAt(round, r) : s.replayView || FLAT;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(paper, 0, 0);
  // leaning in: only the paper grows 1% under the finger; the line never moves on it
  const lean = !n ? 0 : lifted ? 1 - out3(r / 0.3) : out3(T / 300);
  const z = 1 + 0.01 * lean;
  drawGrid(v);
  ctx.drawImage(grid, -(z - 1) * cw / 2, -(z - 1) * ch / 2, cw * z, ch * z);
  design(ctx);
  // the crowd's facts run close to the bottom marks, so the marks leave as the facts arrive
  const facted = res && s.extras > 0 && round.facts.length;
  if (!s.bare) corners((s.marks ?? 1) * (facted ? 1 - s.extras : 1));
  if (res && s.extras > 0 && round.crowd && round.crowd.lines.length >= 5) {
    paintCrowd(round, s.extras);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(wide, 0, 0); ctx.restore();
  }
  if (res && s.extras > 0 && round.marc) marcLine(round, v, s.extras);
  if (res && res.loud && r >= 1.7) errorFill(round, out3((r - 1.7) / 0.3), v);
  if (n) {
    inkUpTo(pts, n, v);
    const dim = res ? 1 - 0.2 * clamp((r - 0.5) / 0.6) : 1;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.92 * dim;
    ctx.drawImage(ink, 0, 0); ctx.restore();
    design(ctx);
    const last = on(v, pts[n - 1]), first = on(v, pts[0]);
    if (lifted) { // the line snaps closed
      const p = out3(r / 0.18);
      ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.92 * dim;
      ctx.strokeStyle = BLUE; ctx.lineWidth = 15; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(last[0] + (first[0] - last[0]) * p, last[1] + (first[1] - last[1]) * p); ctx.stroke(); ctx.restore();
    } else { // the soft nib just ahead of the head
      const prev = on(v, pts[Math.max(0, n - 5)]), dx = last[0] - prev[0], dy = last[1] - prev[1], d = Math.hypot(dx, dy) || 1;
      const x = last[0] + dx / d * 6, y = last[1] + dy / d * 6, g = ctx.createRadialGradient(x, y, 0, x, y, 56);
      g.addColorStop(0, 'rgba(22,20,15,.13)'); g.addColorStop(0.45, 'rgba(22,20,15,.09)'); g.addColorStop(1, 'rgba(22,20,15,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 56, y - 56, 112, 112);
    }
  }
  if (res && r > 0.5) {
    const p = inkEase((r - 0.5) / 1.2);
    ctx.strokeStyle = INK; ctx.lineWidth = 5.5; ctx.lineCap = ctx.lineJoin = 'round';
    for (const walk of round.walks) {
      const upto = p * (walk.length - 1), i = Math.floor(upto);
      ctx.beginPath(); ctx.moveTo(...on(v, walk[0]));
      for (let j = 1; j <= i; j++) ctx.lineTo(...on(v, walk[j]));
      if (i < walk.length - 1) ctx.lineTo(...on(v, [walk[i][0] + (walk[i + 1][0] - walk[i][0]) * (upto - i), walk[i][1] + (walk[i + 1][1] - walk[i][1]) * (upto - i)]));
      ctx.stroke();
    }
  }
  if (s.d) headline(s.d, s.head);
  if (res && res.text && r > 2.2) verdict(round, r);
  if (res && r > 2.2) score(round, r);
  if (res && s.extras > 0) facts(round, s.d, s.extras);
  if (res && s.extras > 0 && round.marc) {
    ctx.globalAlpha = s.extras;
    ctx.font = `400 30px ${MONO}`; ctx.fillStyle = 'rgba(31,59,255,.75)'; ctx.letterSpacing = '1.8px';
    ctx.fillText(`MARC, FROM SPAIN: ${round.marc.score}/100`, 76, 314);
    ctx.letterSpacing = '0px'; ctx.globalAlpha = 1;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 0.035;
  const pattern = ctx.createPattern(grain[Math.floor((s.clock ?? T) / 1000 * 12 + 1200) % 12], 'repeat');
  pattern.setTransform(new DOMMatrix().scale(Math.max(1, dpr / 2)));
  ctx.fillStyle = pattern; ctx.fillRect(0, 0, cw, ch);
  ctx.globalAlpha = 1;
}

export const openingFor = pts => openingView(pts);

// "Share mine": the finished reveal, clean, with the address, drawn off screen at 1080x1350.
export async function sharePicture(d, round, pts, lift) {
  const screen = { ctx, paper, grid, ink, fx, cw, ch, dpr, k, ox, oy };
  const out = make(); out.width = W; out.height = H;
  ctx = out.getContext('2d');
  paper = make(); grid = make(); ink = make(); fx = make();
  for (const c of [paper, grid, ink, fx]) { c.width = W; c.height = H; }
  cw = W; ch = H; dpr = 1; k = 1; ox = oy = 0; inked = 0; gridKey = '';
  drawPaper();
  const clean = { ...round, crowd: null, marc: null, facts: [], line: lineY(0) };
  clean.v1 = pulledView(clean, clean.v0);
  frame({ d, pts, lift, round: clean, T: lift + 10000, head: { draw: 1, name: true, peek: 1, dare: null }, extras: 0, bare: true });
  design(ctx);
  text('draw-daily.marcdshark.com', 72, 1338, `400 34px ${MONO}`, 'rgba(22,20,15,.75)');
  ({ ctx, paper, grid, ink, fx, cw, ch, dpr, k, ox, oy } = screen);
  inked = 0; gridKey = '';
  return new Promise(r => out.toBlob(r, 'image/png'));
}
export const resetInk = () => { inked = 0; };
