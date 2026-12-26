// The whole film, 900 frames at 30 fps. Everything from the frame number.
const FPS = 30, W = 1920, H = 1080, MX = 192, MY = 108;
const ctx = document.getElementById('c').getContext('2d');
const LAYERS = ['sky', 'ground', 'far', 'town_far', 'town_near', 'roof', 'sleigh', 'fore'];
const DEPTH = { sky: .25, ground: .4, far: .4, town_far: .55, town_near: .75, roof: 1, sleigh: 1, fore: 1.15 };
const DRIFT = { sky: -8, ground: -34, far: -16, town_far: -28, town_near: -44, roof: -80, sleigh: -80, fore: -98 };
const VANISH = [960, 600];
const CREAM = '#F4F1EA', INK = '#2A1408';

const cache = new Map();
function load(src) {
  if (!cache.has(src)) cache.set(src, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('no image ' + src)); i.src = src }));
  return cache.get(src);
}
const pad = n => String(n).padStart(4, '0');
const L = {}, G = {};
const ready = Promise.all([
  ...LAYERS.map(async n => L[n] = await load(`../roof/out/layers/${n}.png`)),
  ...LAYERS.filter(n => n !== 'sleigh').map(async n => G[n] = await load(n === 'sky' ? '../roof/out/layers/sky.png' : `../roof/out/go/${n}.png`)),
  document.fonts.load('700 100px B612'), document.fonts.load('400 28px B612'),
]).then(prepare);

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u) };
const out3 = (a, b, x) => 1 - Math.pow(1 - clamp((x - a) / (b - a)), 3);
const reset = () => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none'; ctx.shadowColor = 'transparent'; ctx.letterSpacing = '0px' };

// ---------------------------------------------------------------- type
// A line rises into its own band when it comes and rises out of it when it goes. `ti`/`to` are the seconds it starts.
function line(t, ti, to, x, y, size, text, o = {}) {
  const i = ti === null ? 1 : out3(ti, ti + .45, t), e = to === null ? 0 : Math.pow(clamp((t - to) / .3), 3);
  if (i <= 0 || e >= 1) return;
  ctx.save(); reset();
  ctx.font = `${o.weight || 700} ${size}px B612`; ctx.fillStyle = o.color || CREAM; ctx.textBaseline = 'alphabetic';
  const slots = !!o.slots, track = slots ? 0 : -.02 * size;
  ctx.beginPath(); ctx.rect(0, y - size * 1.0, W, size * 1.32); ctx.clip();
  const dy = (1 - i) * size * 1.25 - e * size * 1.25;
  if (o.color !== INK) { ctx.shadowColor = 'rgba(3,6,14,.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 4 }
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  if (!slots) {
    ctx.letterSpacing = `${track}px`;
    if (o.center) { ctx.textAlign = 'center' }
    ctx.fillText(text, x, y + dy);
  } else {
    // digits sit in fixed slots, so nothing jitters
    for (const part of text.split(/([0-9:]+)/)) {
      if (!part) continue;
      if (/^[0-9:]+$/.test(part)) for (const c of part) { const w = (c === ':' ? .3 : .64) * size; ctx.textAlign = 'center'; ctx.fillText(c, x + w / 2, y + dy); x += w }
      else { ctx.textAlign = 'left'; ctx.fillText(part, x, y + dy); x += ctx.measureText(part).width }
    }
  }
  ctx.restore();
}
// The old words leave their line before the new ones enter it: 3 frames out, 3 frames in.
// Lines swap at different moments, so the screen is never without words.
function swap(t, at, x, y, size, top, bottom, travel, before, after, o = {}) {
  const u = clamp((t - at) / .2), draw = (text, font, yy, dy, x_) => {
    ctx.save(); reset(); ctx.font = `700 ${font}px B612`; ctx.fillStyle = CREAM; ctx.beginPath(); ctx.rect(0, top, W, bottom - top); ctx.clip();
    ctx.shadowColor = 'rgba(3,6,14,.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 4;
    put(text, font, x_, yy + dy, o.slots);
    ctx.restore();
  };
  if (u < .5) draw(before.text, before.size || size, before.y || y, -travel * smooth(0, .5, u), before.x || x);
  else draw(after.text, size, y, travel * (1 - smooth(.5, 1, u)), x);
}
function put(text, size, x, y, slots) {
  if (!slots) { ctx.letterSpacing = `${-.02 * size}px`; ctx.fillText(text, x, y); return }
  for (const part of text.split(/([0-9:]+)/)) {
    if (!part) continue;
    if (/^[0-9:]+$/.test(part)) for (const c of part) { const w = (c === ':' ? .3 : .64) * size; ctx.textAlign = 'center'; ctx.fillText(c, x + w / 2, y); x += w }
    else { ctx.textAlign = 'left'; ctx.fillText(part, x, y); x += ctx.measureText(part).width }
  }
}
function title(t) {
  ctx.save(); reset();
  if (t < 3) {
    ctx.fillStyle = CREAM; ctx.shadowColor = 'rgba(3,6,14,.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 4;
    const l = (s, x, y, size) => { ctx.font = `700 ${size}px B612`; ctx.letterSpacing = `${-.02 * size}px`; ctx.fillText(s, x, y) };
    l('I made Opus 5.6 run', 68, 100, 68); l('Santa\u2019s night', 60, 270, 165); l('for real', 62, 436, 165);
  }
  ctx.restore();
  if (t >= 3) {       // swept up through the mask, line by line
    line(t, null, 3.0, 68, 100, 68, 'I made Opus 5.6 run');
    line(t, null, 3.1, 60, 270, 165, 'Santa\u2019s night');
    line(t, null, 3.2, 62, 436, 165, 'for real');
  }
}
function plan(t) {
  // the third fact is the one the whole night hangs on: biggest, and up for two full seconds
  const fact = (ti, to, label, big, size) => { line(t, ti, to, 68, 108, 60, label); line(t, ti + .07, to === null ? null : to + .05, 62, 130 + size * .9, size, big) };
  fact(3.4, 4.3, 'Children under 15', '2 billion', 210);
  fact(4.6, 5.55, 'Homes to reach, about', '970 million', 210);
  fact(5.9, null, 'Every home, their time', '21:00 to 06:00', 250);
}
function hhmm(utc, zone = 0) {
  // the big clock truncates, like a clock: 06:00 only once it is true
  let m = zone ? Math.floor(utc * 60 + 1e-3) + zone * 60 : Math.floor(utc * 60 + .5);
  m %= 1440;
  return String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}
const millions = h => Math.round(h / 1e7) * 10;
function planetType(t, n) {
  const [utc, homes] = TL[n], M = millions(homes), count = M >= 10 ? `${M} million` : '';
  const clockBeat = n >= 585 && n < 660;
  const bottomAt = f => f >= 645 ? 'On time.' : millions(TL[f][1]) + ' million homes reached';
  if (n >= 585 && n < 599) {          // to the big clock
    swap(t, 19.6, 68, 108, 60, 45, 135, 80, { text: 'Homes reached' }, { text: 'Central European time' });
    swap(t, 19.5, 56, 400, 330, 135, 450, 420, { text: millions(TL[584][1]) + ' million', size: 190, y: 300, x: 60 }, { text: hhmm(utc, 1) }, { slots: true });
    swap(t, 19.6, 68, 990, 60, 930, 1020, 90, { text: hhmm(TL[584][0]) + ' UTC' }, { text: bottomAt(n) }, { slots: true });
  } else if (clockBeat) {
    line(t, null, null, 68, 108, 60, 'Central European time');
    line(t, null, null, 56, 400, 330, hhmm(utc, 1), { slots: true });
    line(t, null, null, 68, 990, 60, bottomAt(n), { slots: true });
  } else if (n >= 660 && n < 674) {   // and back
    swap(t, 22.1, 68, 108, 60, 45, 135, 80, { text: 'Central European time' }, { text: 'Homes reached' });
    swap(t, 22.0, 60, 300, 176, 135, 450, 420, { text: '06:00', size: 330, y: 400, x: 56 }, { text: count }, { slots: true });
    swap(t, 22.1, 68, 990, 60, 930, 1020, 90, { text: 'On time.' }, { text: hhmm(utc) + ' UTC' }, { slots: true });
  } else {
    const a = n < 585 ? 11.0 : null, b = n < 585 ? null : 24.3;
    line(t, a, b, 68, 108, 60, 'Homes reached');
    if (count) line(t, a, b, 60, 300, n < 660 ? 190 : 176, count, { slots: true });    // smaller once the globe sits beside it
    line(t, a, b, 68, 990, 60, hhmm(utc) + ' UTC', { slots: true });
  }
}
function ending(t) {
  line(t, 26.0, null, 960, 390, 112, 'All presents delivered.', { color: INK, center: true });
  line(t, 27.0, null, 960, 590, 60, 'Heat from the sleigh: roughly 8 times', { color: INK, center: true });
  line(t, 27.1, null, 960, 668, 60, 'all the sunlight hitting Earth.', { color: INK, center: true });
  line(t, 27.2, null, 68, 1006, 28, 'Population data:', { weight: 400, alpha: .85 });
  line(t, 27.2, null, 68, 1040, 28, 'Kontur, CC BY', { weight: 400, alpha: .85 });
}

// ---------------------------------------------------------------- the roof
function pushAt(t) {
  if (t <= 3) return .02 * Math.pow(t / 3, 1.15);
  const u = clamp((t - 3) / 5), T = 5, m0 = .00767 * T, m1 = .004 * T, p0 = .02, p1 = .05;
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * m1;
}
const driftAt = t => smooth(3.0, 8.3, t);
function place(k, push, dx) { const s = 1 + push * k; ctx.setTransform(s, 0, 0, s, VANISH[0] * (1 - s) + dx, VANISH[1] * (1 - s)) }
function warmth(push, dx) {
  place(DEPTH.fore, push, dx); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(1570, 990, 30, 1570, 990, 430);
  g.addColorStop(0, 'rgba(255,138,30,.17)'); g.addColorStop(.45, 'rgba(255,120,20,.06)'); g.addColorStop(1, 'rgba(255,120,20,0)');
  ctx.fillStyle = g; ctx.fillRect(1100, 540, 940, 560); ctx.globalCompositeOperation = 'source-over';
}
function vignetteGrain(n, amount = 1) {
  reset();
  const g = ctx.createRadialGradient(960, 600, 560, 960, 600, 1240);
  g.addColorStop(0, 'rgba(2,4,10,0)'); g.addColorStop(1, `rgba(2,4,10,${.42 * amount})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const R = rand(1000 + n), ox = R() * 512 | 0, oy = R() * 512 | 0;
  ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = .055; ctx.fillStyle = ctx.createPattern(grain, 'repeat');
  ctx.translate(-ox, -oy); ctx.fillRect(ox, oy, W, H); reset();
}
function roof(n) {
  const t = n / FPS, push = pushAt(t), d = driftAt(t);
  const focus = smooth(4.6, 5.2, t) * (1 - smooth(6.3, 7.0, t)) * 6;   // to the town for the second fact, back to him for the third
  const stop = Math.min(t, 7.5);                   // the snow stops in the air
  const layer = k => {
    place(DEPTH[k], push, DRIFT[k] * d);
    ctx.filter = focus > .05 && (k === 'roof' || k === 'sleigh' || k === 'fore') ? `blur(${(k === 'fore' ? 1.2 : 1) * focus}px)` : 'none';
    ctx.drawImage(L[k], -MX, -MY, W + 2 * MX, H + 2 * MY); ctx.filter = 'none';
  };
  ['sky', 'ground', 'far', 'town_far'].forEach(layer);
  snow('far', stop, push);
  ['town_near', 'roof', 'sleigh', 'fore'].forEach(layer);
  warmth(push, DRIFT.fore * d);
  vignetteGrain(n);
  title(t);
  if (t >= 3) plan(t);
  snow('mid', stop, push);
  snow('near', stop, push);
}

// ---------------------------------------------------------------- he has left
const KICK = 241;
function lightLine(n) {
  const age = (n - KICK) / FPS, a = age < .12 ? 1 : Math.max(0, 1 - (age - .12) / .95);
  if (a <= 0) return;
  const P = [[1010, 915], [760, 735], [555, 590], [455, 512], [425, 488]];
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  const stroke = (color, w0, w1, blur) => {
    ctx.filter = blur ? `blur(${blur}px)` : 'none'; ctx.strokeStyle = color;
    for (let i = 0; i < P.length - 1; i++) { ctx.lineWidth = w0 + (w1 - w0) * i / (P.length - 2); ctx.beginPath(); ctx.moveTo(...P[i]); ctx.lineTo(...P[i + 1]); ctx.stroke() }
  };
  ctx.globalAlpha = a * .55; stroke('#FF8A1E', 60, 8, 18);
  ctx.globalAlpha = a * .9; stroke('#FFA53C', 20, 4, 5);
  ctx.globalAlpha = a; stroke('#FFF4DF', 7, 2, 0);
  const [hx, hy] = P[P.length - 1];
  ctx.filter = 'none';
  const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 90);
  g.addColorStop(0, `rgba(255,240,215,${a})`); g.addColorStop(.2, `rgba(255,170,80,${a * .55})`); g.addColorStop(1, 'rgba(255,138,30,0)');
  ctx.fillStyle = g; ctx.globalAlpha = 1; ctx.fillRect(hx - 90, hy - 90, 180, 180);
  ctx.restore();
}
function looseSnow(n) {
  const age = (n - KICK) / FPS; if (age < 0 || age > 1.1) return;
  const R = rand(4242), sprite = flake[2];
  for (let i = 0; i < 260; i++) {
    const born = R() * .33, x0 = 640 + R() * 560, y0 = 660 + Math.pow(R(), .6) * 260, vx = (R() - .5) * 90, vy = R() * 90 - 60, r = 2 + R() * R() * 9, al = .25 + R() * .6, a = age - born;
    if (a < 0) continue;
    const x = x0 + vx * a, y = y0 + vy * a + 420 * a * a, floor = 935 + (x0 % 37);
    ctx.globalAlpha = al * clamp(1 - (a - .35) / .45);
    if (ctx.globalAlpha <= 0) continue;
    ctx.drawImage(sprite, x - r, Math.min(y, floor) - r, 2 * r, 2 * r);
  }
  ctx.globalAlpha = 1;
}
function gone(n, forSnow = true) {
  const t = n / FPS;
  const settle = smooth(9.25, 9.95, t);            // back onto the camera that will climb
  const kick = 1 - out3(KICK / FPS, (KICK + 6) / FPS, t);
  const push = (pushAt(8) * kick + .018 * (1 - kick)) * (1 - settle);
  const d = driftAt(8.0) * (1 - settle);
  const layer = k => { place(DEPTH[k], push, DRIFT[k] * d); ctx.drawImage(G[k], -MX, -MY, W + 2 * MX, H + 2 * MY) };
  reset();
  ['sky', 'ground', 'far', 'town_far'].forEach(layer);
  if (forSnow) snow('far', 7.5 + Math.max(0, t - 8.35), push);     // the air starts moving again
  ['town_near', 'roof', 'fore'].forEach(layer);
  warmth(push, DRIFT.fore * d);
  place(1, push, DRIFT.roof * d); lightLine(n); looseSnow(n); ctx.setTransform(1, 0, 0, 1, 0, 0);
}
function speedType(t) {
  line(t, 8.45, 9.8, 68, 108, 60, 'About');
  line(t, 8.52, 9.85, 62, 320, 210, '840 km a second');
}
async function climbFrame(i) { return load(`../roof/out/climb/c_${pad(clamp(i, 0, 29))}.png`) }
// an image thrown outwards from the middle: the blur of a fast pull-away
function zoomBlur(im, scale, spread, alpha, taps = 48, cx = 960, cy = 540) {
  for (let i = 0; i < taps; i++) {
    const s = scale * (1 + spread * i / (taps - 1));
    ctx.setTransform(s, 0, 0, s, cx * (1 - s), cy * (1 - s));
    ctx.globalAlpha = alpha / (alpha === 1 ? i + 1 : i + 1 / alpha); ctx.drawImage(im, 0, 0, W, H);
  }
  reset();
}

// ---------------------------------------------------------------- the film
async function renderFrame(n) {
  const t = n / FPS;
  reset(); ctx.imageSmoothingQuality = 'high';
  if (n <= 240) roof(n);
  else if (n < 300) { gone(n); vignetteGrain(n); speedType(t); snowFront(n) }
  else if (n < 330) {
    const i = n - 300;
    const c = await climbFrame(i);
    gone(299, false);
    ctx.globalAlpha = clamp((i + 1) / 4); ctx.drawImage(c, 0, 0, W, H); reset();
    const x = smooth(22, 29, i);                     // hand over to the planet once the streaks are points
    if (x > 0) zoomBlur(c, 1 + .25 * x, .012 * x, 1);
    if (x > 0) {
      const p = await load(`../earth/out/frames/e_${pad(n)}.png`);
      zoomBlur(p, 1, .03 * (1 - x), x);
    }
    vignetteGrain(n, 1 - smooth(0, 29, i));
  } else {
    const p = await load(`../earth/out/frames/e_${pad(n)}.png`);
    ctx.drawImage(p, 0, 0); cache.delete(`../earth/out/frames/e_${pad(n - 1)}.png`);
    if (n < 750) planetType(t, n);
    else ending(t);
  }
  reset();
  return 1;
}
function snowFront(n) {
  const t = n / FPS, a = smooth(8.4, 9.2, t) * (1 - smooth(9.5, 10, t));
  if (a <= 0) return;
  // snow comes back only at the edges
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 330, H); ctx.rect(1590, 0, 330, H); ctx.clip();
  const s = t; snow('mid', s, 0); snow('near', s, 0); ctx.restore(); reset();
}
