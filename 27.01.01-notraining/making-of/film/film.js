// The 12 s film over the real page. Everything on screen is a function of t: no wall clock, seeded grain.
const W = 1080, H = 1350, DUR = 12, CX = 540, CY = 600;
const $ = s => document.querySelector(s);
const page = $('#page'), bar = $('#bar');
const rows = [...document.querySelectorAll('.row')];
const row = id => document.querySelector(`.row[data-id=${id}]`);
const css = document.createElement('style');
css.textContent = `html,body{width:${W}px;height:${H}px;overflow:hidden}
#page{position:absolute;left:0;top:0;width:390px;max-width:none;margin:0;transform-origin:0 0}
#bar{position:relative}.inapp{display:none}html,body,#bar{background:var(--paper)!important}
#stage{position:fixed;inset:0;z-index:10;display:none}
#card{position:absolute;overflow:hidden;border-radius:34px;box-shadow:0 30px 80px rgba(20,20,20,.28),0 4px 14px rgba(20,20,20,.18)}
#card img{position:absolute;left:0;top:0;width:100%;height:100%;display:block}
#fx{position:fixed;inset:0;z-index:20;pointer-events:none}
#ring{position:fixed;z-index:15;border-radius:50%;pointer-events:none}`;
document.head.append(css);
document.body.insertAdjacentHTML('beforeend', `<div id="stage"><div id="card"><img id="still"><img id="sharp"></div></div><div id="ring"></div><canvas id="fx" width="${W}" height="${H}"></canvas>`);
{ const c = $('#fx').getContext('2d'); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const g = c.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.12)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const v = rnd(); c.fillStyle = v > .5 ? `rgba(255,255,255,${(v - .5) * .08})` : `rgba(0,0,0,${(.5 - v) * .08})`; c.fillRect(x, y, 2, 2); } }

const clamp = v => Math.max(0, Math.min(1, v));
const lerp = (a, b, p) => a + (b - a) * p;
const span = (t, a, b) => clamp((t - a) / (b - a));
const out = p => 1 - Math.pow(1 - clamp(p), 3);
function ease(x) { x = clamp(x); let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (3 * (1 - m) * (1 - m) * m * .2 + m * m * m < x) lo = m; else hi = m; } return 3 * (1 - lo) * lo * lo + lo * lo * lo; } // cubic-bezier(.2,0,0,1)
// page-space centre of an element, ignoring the camera
const at = el => { let x = el.offsetWidth / 2, y = el.offsetHeight / 2; for (let e = el; e !== page; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return [x, y]; };

const barTop = bar.offsetTop;
const xl = at(row('x').querySelector('.light'));
const xo = at(row('x').querySelector('.open'));
// a camera is (s, left, top): page point (x,y) lands on (left + x*s, top + y*s)
const closeCam = (s, ly) => ({ s, left: CX - 195 * s, top: ly - xl[1] * s });
const wideCam = (s, scroll) => ({ s, left: CX - 195 * s, top: -scroll * s });
const onLight = (id, s) => { const [x, y] = at(row(id).querySelector('.light')); return { s, left: CX - x * s, top: CY - y * s }; };
const apply = c => {
  page.style.transform = `translate(${c.left}px, ${c.top}px) scale(${c.s})`;
  bar.style.transform = `translateY(${Math.max(0, -c.top / c.s - barTop)}px)`; // sticky, by hand
  return p => [c.left + p[0] * c.s, c.top + p[1] * c.s];
};
const SCROLL0 = barTop, SCROLL1 = row('mistral').offsetTop - bar.offsetHeight; // stops mid "On by default"
const focus = (hero, b, barBlur) => { rows.forEach(r => r.style.filter = hero && r !== hero && b ? `blur(${b}px)` : 'none'); bar.style.filter = barBlur ? `blur(${barBlur}px)` : 'none'; };
const glow = (id, s, k) => { for (const r of rows.slice(0, 5)) { const l = r.querySelector('.light'); l.style.boxShadow = r.dataset.id === id && k ? `0 0 3px #E5322D, 0 0 ${100 / s}px ${30 / s}px rgba(229,50,45,${.45 * k})` : ''; } };

const T = { tap: 1.4, cutX: 1.5, push: 3.0, hold: 3.75, li: 4.0, liS: 4.75, gh: 6.0, ghS: 6.5, scroll: 7.25, held: 10 };

// a switch shot: the real still as a card on the paper, the ON knob on the centre point
function card(name, k, kx, ky, blur) {
  const S = STILLS[name], [nx, ny] = S.knob, [w, h] = S.size, [x0, y0, x1, y1] = S.pill;
  if ($('#still').dataset.n !== name) { $('#still').src = $('#sharp').src = `../stills/${name}-on.png`; $('#still').dataset.n = name; }
  Object.assign($('#card').style, { left: kx - nx * k + 'px', top: ky - ny * k + 'px', width: w * k + 'px', height: h * k + 'px' });
  $('#still').style.filter = blur ? `blur(${blur}px)` : 'none';
  $('#sharp').style.clipPath = `inset(${y0 * k}px ${(w - x1) * k}px ${(h - y1) * k}px ${x0 * k}px round ${S.round * k}px)`;
  $('#sharp').style.opacity = blur ? 1 : 0;
}

window.seek = async t => {
  let cam, name = null, press = false, ringAt = null;
  page.style.filter = 'none'; page.style.opacity = 1; glow('', 1, 0);
  if (t < T.cutX) {
    // 1: close on X's light, then out to the column
    const a = closeCam(lerp(2.77, 2.9, out(t / .8)), 432), b = wideCam(1.6, SCROLL0), q = ease(span(t, .8, 1.3));
    cam = { s: lerp(a.s, b.s, q), left: lerp(a.left, b.left, q), top: lerp(a.top, b.top, q) };
    const proj = apply(cam);
    focus(row('x'), 10 * (1 - q), 3 * (1 - q));
    glow('x', cam.s, 1);
    press = t >= T.tap;
    if (press) ringAt = proj(xo);
  } else if (t < T.li) {
    // 2: X's switch. Read with the card filling the width, then push onto the knob
    const a = ease(span(t, T.push, T.hold)), k0 = lerp(.912, .94, span(t, T.cutX, T.push)), k = lerp(k0, 1.4, a) * (1 + .01 * span(t, T.hold, T.li));
    const [nx, ny] = STILLS.x.knob, [w, h] = STILLS.x.size;
    name = 'x'; cam = onLight('x', 2.9); apply(cam);
    card('x', k, lerp(CX + (nx - w / 2) * k0, CX, a), lerp(CY + (ny - h / 2) * k0, CY, a), 14 * clamp(a / .6));
  } else if (t < T.scroll) {
    // 3: row light, then the app's own switch, on the same spot, each pair faster
    const shots = [['linkedin', T.li, T.liS, T.gh], ['github', T.gh, T.ghS, T.scroll]];
    const [id, a, b, c] = shots.findLast(s => t >= s[1]);
    if (t < b) { cam = onLight(id, lerp(2.9, 3.3, out(span(t, a, b)))); apply(cam); focus(row(id), 10 / cam.s, 3 / cam.s); glow(id, cam.s, 1); }
    else { name = id; cam = onLight(id, 3.3); apply(cam); card(id, STILLS[id].k * (1 + .025 * span(t, b, c)), CX, CY, 8); }
  } else {
    // 4 and 5: one real scroll down the red column, then the hold with a slow push, top fixed
    const q = out(span(t, T.scroll - .05, T.held)); // already at speed on the cut, easing to a stop
    cam = wideCam(lerp(1.6, 1.63, span(t, T.held, DUR)), lerp(SCROLL0, SCROLL1, q)); apply(cam);
    focus(null, 0, 0);
  }
  row('x').querySelector('.open').classList.toggle('press', press);
  $('#stage').style.display = name ? 'block' : 'none';
  if (name) { page.style.filter = 'blur(14px)'; page.style.opacity = .35; focus(null, 0, 0); await Promise.all([$('#still').decode(), $('#sharp').decode()]); }
  const ring = $('#ring');
  ring.style.display = ringAt ? 'block' : 'none';
  if (ringAt) { const q = span(t, T.tap, T.cutX), d = 44 * cam.s * (.8 + .5 * out(q)); Object.assign(ring.style, { width: d + 'px', height: d + 'px', left: ringAt[0] - d / 2 + 'px', top: ringAt[1] - d / 2 + 'px', background: `rgba(160,160,160,${.35 * (1 - q)})`, border: `4px solid rgba(160,160,160,${.9 * (1 - q * .6)})` }); }
};
