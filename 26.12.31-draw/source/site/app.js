// The page: pick a country, draw it, see the real one. Live and replay build the same small scene each frame.
import * as paint from './paint.js';
import { bbox } from './core.js';

const q = new URLSearchParams(location.search);
const $ = s => document.querySelector(s);
const canvas = $('#c'), pick = $('#pick'), list = $('#list'), search = $('#q'), buttons = $('#buttons'), fly = $('#fly');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const { clamp, out3 } = paint;
const HOME = 'https://draw-daily.marcdshark.com/';
const UNDER = 214; // px the buttons and the line under them need
const TAP = 90, FLIGHT = 450; // ms from the tap to the flight, and the flight

const index = await (await fetch('countries.json')).json();
const byCode = Object.fromEntries(index.map(c => [c.code, c]));
const cache = {};
const get = f => fetch(f).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
// Spain carries one line more: Marc's, shown faint under a visitor's own
const load = code => cache[code] ||= Promise.all([get(`c/${code}.json`), code === 'ES' ? get('marc.json').catch(() => null) : null])
  .then(([d, marc]) => Object.assign(d, { marc })).catch(e => { delete cache[code]; throw e; });

// a spring from 0 to 1
function spring(t, stiffness, damping) {
  if (t <= 0) return 0;
  const w = Math.sqrt(stiffness), z = damping / (2 * w), wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + z * w / wd * Math.sin(wd * t));
}

// ---- the list
const SHORT = ['ES', 'IT', 'FR', 'GB', 'US', 'BR', 'DE', 'MX', 'AR', 'IN', 'CA', 'AU'];
let here = /^[A-Z]{2}$/.test(document.documentElement.dataset.cc || '') ? document.documentElement.dataset.cc : '';
const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const WHY = { islands: 'islands: not yet', 'too small': 'too small: not yet' };

function row(c, tag) {
  const b = document.createElement('button');
  b.className = 'row'; b.dataset.c = c.code; b.disabled = !!c.no;
  for (const [cls, str] of [['fl', c.flag], ['nm', c.name], ['tag', tag ?? (c.no ? WHY[c.no] : c.note || '')]]) {
    const s = document.createElement('span'); s.className = cls; s.textContent = str; b.append(s);
  }
  return b;
}
const para = (cls, str) => Object.assign(document.createElement('p'), { className: cls, textContent: str });
const NOTES = 'We keep your line, its score, which country you drew and which one you visit from, and the time. No account, no cookie. '
  + 'India, Pakistan, China, Morocco and Ukraine are drawn as their own maps show them; Russia without Crimea. '
  + 'One line means islands and other separate pieces are left out. Missing places: island countries, very small ones, and borders we couldn’t settle.';

function fillList() {
  const term = fold(search.value.trim());
  list.textContent = '';
  if (term) {
    const hits = index.filter(c => fold(`${c.name} ${c.find || ''}`).includes(term)).sort((a, b) => !!a.no - !!b.no);
    list.append(...hits.map(c => row(c)));
    if (!hits.length) list.append(para('note', 'No country by that name here. Some places are left out: island countries, very small ones, and borders we couldn’t settle.'));
    return;
  }
  const mine = byCode[here];
  const first = mine && !mine.no; // a country we can't draw waits with the others, however near it is
  const short = SHORT.filter(c => c !== here && byCode[c]).slice(0, first ? 11 : 12).map(c => byCode[c]);
  if (first) list.append(row(mine, 'you’re here'));
  list.append(...short.map(c => row(c)));
  list.lastElementChild.dataset.last = '1'; // where the replay's scroll comes to rest
  const shown = new Set([first && here, ...short.map(c => c.code)]);
  const rest = index.filter(c => !shown.has(c.code));
  list.append(para('label', 'All countries'), ...rest.filter(c => !c.no).map(c => row(c)),
    ...rest.filter(c => c.no).map(c => row(c, c.code === here ? `you’re here · ${WHY[c.no]}` : undefined)), para('note', NOTES));
}

// ---- layout: the picker, the canvas and the buttons share the band
function lay() {
  if (document.activeElement === search && innerWidth === lay.w) return; // the keyboard, not a new screen
  lay.w = innerWidth;
  paint.resize();
  const l = paint.layout(), s = document.documentElement.style;
  s.setProperty('--u', `${l.width / 1080}px`); s.setProperty('--left', `${l.left}px`); s.setProperty('--top', `${l.top}px`);
  s.setProperty('--buttons', `${Math.min(l.top + l.height + 4, innerHeight - UNDER)}px`);
}

// ---- the picker's motion, a pure function of time since it appeared and since the tap
function pickerAt(t, tap, since = t) {
  $('#head path').style.strokeDashoffset = 100 * (1 - out3((since + 100) / 600)); // the pen is mid-word from the first frame
  [...list.children].slice(0, 12).forEach((el, i) => {
    const p = still ? clamp((t - i * 20) / 150) : spring((t - i * 60) / 1000, 220, 24);
    const done = t > i * 60 + 900;
    el.style.opacity = done ? '' : clamp(p);
    el.style.filter = done || still ? '' : `blur(${Math.max(0, 1 - p) * 1.4}px)`;
    el.style.translate = done || still ? '' : `0 calc(var(--u)*${(1 - p) * 24})`;
  });
  const fall = tap ? clamp((tap.t - TAP) / 250) : 0;
  pick.style.opacity = fall ? 1 - fall : '';
  pick.style.translate = fall && !still ? `0 ${fall * fall * 60}px` : '';
  $('#head').style.opacity = tap ? 1 - clamp((tap.t - 40) / 100) : ''; // gone before the flying name arrives
}

// the tapped name leaves its row and grows into the headline
let flight = null; // { from: {x, y, h}, to: {x, y, size}, name }
function takeOff(button, d) {
  const u = paint.layout(), name = button.querySelector('.nm'), box = name.getBoundingClientRect(), at = paint.headAt(d);
  fly.textContent = at.name; fly.style.fontSize = `${at.size * u.k}px`;
  fly.hidden = false; fly.style.transform = 'none';
  const probe = Object.assign(document.createElement('i'), { style: 'display:inline-block;width:0;height:0' });
  fly.append(probe);
  const base = probe.offsetTop;
  probe.remove();
  flight = { from: { x: box.left, y: box.top, h: box.height }, to: { x: u.left + at.x * u.k, y: u.top + at.y * u.k - base }, h: fly.offsetHeight };
  fly.hidden = true;
}
function flyAt(t) {
  if (!flight || t < TAP || t >= TAP + FLIGHT) { fly.hidden = true; return; }
  fly.hidden = false;
  const p = still ? 1 : spring((t - TAP) / 1000, 260, 26), { from, to, h } = flight;
  const s = from.h / h + (1 - from.h / h) * p;
  fly.style.opacity = still ? clamp((t - TAP) / 150) : 1;
  fly.style.transform = `translate(${from.x + (to.x - from.x) * p}px, ${from.y + (to.y - from.y) * p}px) scale(${s})`;
}
function ripple(button, x, y, t) {
  let el = button.querySelector('.ripple');
  if (!el) { el = document.createElement('i'); el.className = 'ripple'; button.append(el); }
  const b = button.getBoundingClientRect(), p = clamp(t / 400);
  el.style.left = `${x - b.left}px`; el.style.top = `${y - b.top}px`;
  el.style.transform = `translate(-50%,-50%) scale(${still ? 1 : 0.15 + 0.85 * out3(p)})`; // a ring that opens and is gone
  el.style.opacity = 0.12 * (1 - p);
}

// ---- the buttons
function buttonsAt(t) { // t: ms since they arrived, negative: not yet
  buttons.hidden = t < 0;
  [...buttons.children].forEach((el, i) => {
    const p = still ? clamp(t / 150) : spring((t - i * 60) / 1000, 260, 24);
    el.style.opacity = clamp(p);
    el.style.translate = still ? '' : `0 ${(1 - p) * 32}px`;
  });
  // on a short screen the picture steps up and back to make room
  const l = paint.layout(), over = l.top + l.height + 4 + UNDER - innerHeight;
  const p = clamp(t / 400), up = Math.max(0, Math.min(over, l.top)) * out3(p);
  const size = 1 - Math.max(0, over - l.top) / l.height * out3(p);
  canvas.style.transform = over > 0 && t >= 0 ? `translateY(${-up}px) scale(${size})` : '';
}

// ---- one frame of the drawing sheet from the current scene
function drawScene(s, now) {
  const hold = s.round?.done ?? 0, lifted = s.lift !== null && s.T >= s.lift;
  const since = lifted ? (s.T - s.lift) / 1000 - hold : -1;
  paint.frame({ ...s, head: { name: s.landed >= 0, draw: clamp(1 + s.landed / FLIGHT), peek: clamp((s.landed - 120) / 200), dare: s.dare ?? null, circle: s.dare != null && !(lifted && since > -1) ? Math.round(s.d.base * 100) : null },
    extras: s.plain ? 0 : clamp(since / 0.8), clock: now });
  buttonsAt(lifted && since >= 0 ? since * 1000 : -1);
}
const blank = now => paint.frame({ d: null, pts: [], lift: null, round: null, T: 0, extras: 0, clock: now, bare: true }); // behind the picker: no corner marks

// ================================================================ replay: the whole shot list from one clock
async function replay(id) {
  const stored = JSON.parse(localStorage.getItem('strokes') || '[]');
  let take = id === 'last' ? stored.at(-1) : stored.find(s => s.id === id);
  if (!take && /^[\w-]+$/.test(id)) take = await fetch(`strokes/${id}.json`).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!take) { fillList(); lay(); return live(); } // never anyone else's: only this browser's strokes and the local test ones
  here = take.from || '';
  const d = await load(take.country);
  fillList(); lay();
  const pts = take.points, lift = take.lift ?? pts.at(-1)[2] + 60, round = paint.makeRound(d, pts, true);
  const TAPAT = 800, DRAW = TAPAT + TAP + FLIGHT + 460;          // the tap, then the first touch of the finger
  const SHOWN = DRAW + lift + round.done * 1000, AGAIN = SHOWN + 1800, END = AGAIN + 2900;
  const button = () => list.querySelector(`[data-c="${take.country}"]`);
  button().scrollIntoView({ block: 'nearest' });
  const top = list.scrollTop;
  list.scrollTop = 0; // measure the flight where the row will be at the tap
  list.scrollTop = top;
  pickerAt(2000, null);
  takeOff(button(), d);
  const rect = button().getBoundingClientRect(), at = { x: rect.left + rect.width * 0.4, y: rect.top + rect.height / 2 };
  const seek = T => {
    const inPicker = T < TAPAT + TAP + FLIGHT, back = T >= AGAIN;
    pick.hidden = !(inPicker || back);
    canvas.style.transform = '';
    if (inPicker) {
      list.scrollTop = top;
      const tap = T >= TAPAT ? { t: T - TAPAT } : null;
      pickerAt(T + 300, tap, T); flyAt(tap ? tap.t : -1); // +300: rows are already arriving on frame one
      const b = button(); b.classList.toggle('down', !!tap && tap.t < 160);
      if (tap) ripple(b, at.x, at.y, tap.t);
      buttonsAt(-1);
      if (!tap || tap.t < TAP) blank(T);
      else paint.frame({ d, pts, lift, round: null, T: -1, extras: 0, clock: T, marks: clamp((tap.t - TAP) / FLIGHT), head: { name: false, draw: clamp((tap.t - TAP) / FLIGHT), peek: 0, dare: null } });
    } else if (back) {
      flyAt(-1); buttonsAt(-1);
      button()?.querySelector('.ripple')?.remove();
      pickerAt(T - AGAIN, null);
      // one short, slow scroll that comes to rest with the last familiar row just inside the crop
      const p = clamp((T - AGAIN - 500) / 1900), l = paint.layout();
      const last = list.querySelector('[data-last]'), rest = last.offsetTop + last.offsetHeight - (l.top + l.height - list.getBoundingClientRect().top) + l.width * 0.02;
      list.scrollTop = (1 - Math.cos(Math.PI * p)) / 2 * Math.max(0, rest);
      blank(T);
    } else {
      flyAt(-1);
      drawScene({ d, pts, lift, round, T: T - DRAW, landed: T - (TAPAT + TAP + FLIGHT), plain: true, replayView: round.v0 }, T);
      $('#another').classList.toggle('down', T > AGAIN - 160);
    }
  };
  // a renderer steps time itself
  window.__seek = seek; window.__end = END; window.__view = { v0: round.v0, v1: round.v1 };
  window.__marks = { tap: TAPAT, draw: DRAW, lift: DRAW + lift, buttons: SHOWN, again: AGAIN };
  if (q.has('manual')) seek(0);
  else { const start = performance.now(); requestAnimationFrame(function tick(now) { seek(Math.min(END, Math.max(0, now - start))); requestAnimationFrame(tick); }); }
}

// ================================================================ live
function live() {
  const saved = new Set(), crowds = {}, first = {}; // first: the first try at each country, which sharing and daring carry
  const dareFor = code => q.get('c') === code && /^\d{1,3}$/.test(q.get('s') || '') && +q.get('s') <= 100 ? +q.get('s') : null;
  let screen = 'pick', picked = false, shownAt = performance.now(), tap = null;
  let d = null, pts = [], lift = null, round = null, pointer = null, t0 = 0, landedAt = 0, idle = 0;

  function clear() { pts = []; lift = null; round = null; paint.resetInk(); idle = performance.now(); canvas.style.transform = ''; $('#saved').hidden = true; buttonsAt(-1); }
  function toPicker() {
    screen = 'pick'; tap = null; flight = null; clear();
    pick.hidden = false; search.value = ''; fillList(); list.scrollTop = 0; shownAt = performance.now();
  }
  function toDraw(data, landed) {
    screen = 'draw'; d = data; clear();
    // asked for now, so the facts are in hand at the lift and the verdict can leave them room
    fetch(`/api/crowd/${data.code}`).then(r => r.ok ? r.json() : null).then(c => { if (c?.all) crowds[data.code] = c; }).catch(() => {}); landedAt = landed; pick.hidden = true; fly.hidden = true;
    search.blur();
  }

  list.addEventListener('click', async e => {
    const button = e.target.closest('.row');
    if (!button || button.disabled || tap) return;
    picked = true;
    const code = button.dataset.c, r = button.getBoundingClientRect();
    tap = { button, at: performance.now(), x: e.clientX || r.left + r.width / 2, y: e.clientY || r.top + r.height / 2 };
    const mine = tap;
    try {
      const data = await load(code);
      if (tap !== mine) return;
      takeOff(button, data);
      d = data; mine.data = data;
    } catch {
      if (tap === mine) { tap = null; button.querySelector('.tag').textContent = 'didn’t load: tap again'; }
    }
  });
  search.addEventListener('input', () => {
    // rows that stay slide up into the gaps
    const before = new Map([...list.querySelectorAll('.row')].slice(0, 12).map(el => [el.dataset.c, el.getBoundingClientRect().top]));
    fillList(); list.scrollTop = 0;
    if (!still) for (const el of [...list.querySelectorAll('.row')].slice(0, 12)) {
      el.style.opacity = el.style.filter = el.style.translate = '';
      const was = before.get(el.dataset.c);
      if (was !== undefined) el.animate([{ transform: `translateY(${was - el.getBoundingClientRect().top}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,1.3,.5,1)' });
    }
    shownAt = performance.now() - 5000;
  });
  search.addEventListener('keydown', e => { if (e.key === 'Enter') list.querySelector('.row:not(:disabled)')?.click(); });

  function point(e) {
    const rect = canvas.getBoundingClientRect(), l = paint.layout();
    return [Math.round((e.clientX - rect.left - l.left) / l.k * 10) / 10, Math.round((e.clientY - rect.top - l.top) / l.k * 10) / 10, Math.round(e.timeStamp - t0)];
  }
  const keep = lift => {
    try {
      const all = JSON.parse(localStorage.getItem('strokes') || '[]');
      all.push({ id: String(Date.now()), country: d.code, from: here, points: pts, lift });
      localStorage.setItem('strokes', JSON.stringify(all.slice(-30)));
    } catch { /* private window: the drawing still works */ }
  };

  canvas.addEventListener('pointerdown', e => {
    if (screen !== 'draw' || pointer !== null || lift !== null || e.button > 0) return;
    pointer = e.pointerId; canvas.setPointerCapture(pointer);
    t0 = e.timeStamp; pts = [point(e)]; paint.resetInk(); landedAt = Math.min(landedAt, performance.now() - 1000);
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== pointer) return;
    const events = e.getCoalescedEvents?.();
    for (const c of events?.length ? events : [e]) {
      const p = point(c), last = pts.at(-1);
      if (pts.length < 3900 && Math.hypot(p[0] - last[0], p[1] - last[1]) >= 3) pts.push(p);
    }
  });
  canvas.addEventListener('pointerup', e => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    const b = bbox(pts);
    if (pts.length < 8 || Math.max(b.w, b.h) < 150 || Math.min(b.w, b.h) < 20) return clear(); // a slip, not a country
    const T = e.timeStamp - t0;
    keep(Math.round(T)); // before judging, so no stroke is ever lost
    finish(T);
  });
  canvas.addEventListener('pointercancel', e => { if (e.pointerId === pointer) { pointer = null; if (pts.length > 20) keep(Math.round(e.timeStamp - t0)); clear(); } });
  for (const type of ['touchstart', 'touchmove']) canvas.addEventListener(type, e => e.preventDefault(), { passive: false });

  function finish(T) {
    lift = T;
    round = paint.makeRound(d, pts, false, crowds[d.code]);
    window.__view = { v0: round.v0, v1: round.v1 };
    const res = round.res, code = d.code, mine = round, data = d, line = pts;
    $('#say').textContent = `${res.text || ''} ${res.score} out of 100. A circle gets ${res.circle}.`;
    if (!saved.has(code)) { // only the first try at a country is kept
      saved.add(code);
      const { s, tx, ty } = res.solo;
      fetch('/api/draw', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ c: code, pts: line, s, tx, ty, score: res.score }) }).catch(() => {});
    }
    if (!first[code]) {
      const entry = first[code] = { score: res.score, file: null };
      // drawn well before the button shows, so the share sheet opens straight from the tap
      setTimeout(() => paint.sharePicture(data, mine, line, T).then(blob => { if (blob) entry.file = new File([blob], `draw-${code}.png`, { type: 'image/png' }); }), 2600);
    }
  }

  function showSaved(file) {
    const url = URL.createObjectURL(file), box = $('#saved');
    Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
    box.querySelector('img').src = url; box.hidden = false;
  }
  $('#saved button').addEventListener('click', () => { $('#saved').hidden = true; });
  $('#share').addEventListener('click', async () => {
    const file = first[d.code]?.file;
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], text: `${HOME}?c=${d.code}` }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    showSaved(file);
  });
  $('#dare').addEventListener('click', async e => {
    const button = e.currentTarget, url = `${HOME}?c=${d.code}&s=${first[d.code].score}`;
    const text = `I got ${first[d.code].score}/100 drawing ${d.say} from memory. A circle gets ${Math.round(d.base * 100)}. Beat it.`;
    if (navigator.share) {
      try { await navigator.share({ text, url }); return; }
      catch (err) { if (err.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); button.textContent = 'Link copied'; setTimeout(() => { button.textContent = 'Dare a friend'; }, 1600); }
    catch { prompt('Copy this link', url); }
  });
  $('#another').addEventListener('click', toPicker);
  $('#again').addEventListener('click', () => toDraw(d, performance.now() - 2000));

  addEventListener('resize', () => { lay(); });

  requestAnimationFrame(function tick(now) {
    if (screen === 'pick') {
      const t = tap?.data ? now - tap.at : -1;
      if (now - shownAt < 2000 || tap) pickerAt(now - shownAt, t >= 0 ? { t } : null);
      if (tap) ripple(tap.button, tap.x, tap.y, now - tap.at);
      flyAt(t);
      if (t >= TAP) {
        paint.frame({ d, pts: [], lift: null, round: null, T: 0, extras: 0, clock: now, marks: clamp((t - TAP) / FLIGHT), head: { name: t >= TAP + FLIGHT, draw: clamp((t - TAP) / FLIGHT), peek: 0, dare: null } });
        if (t >= TAP + FLIGHT) { toDraw(d, now); tap = null; }
      } else blank(now);
    } else {
      const active = pointer !== null || lift !== null;
      drawScene({ d, pts, lift, round, T: active ? Math.max(0, now - t0) : now - idle, landed: now - landedAt, dare: dareFor(d.code) }, now);
    }
    requestAnimationFrame(tick);
  });

  // a dare opens straight on that country
  const code = q.get('c');
  if (byCode[code] && !byCode[code].no) load(code).then(data => { if (screen === 'pick' && !picked) toDraw(data, performance.now()); }).catch(() => {}); // unless they've already picked
  ['ES', 'IT'].forEach(c => load(c).catch(() => {}));
}

await Promise.all(['400 40px Fraunces', '600 40px Fraunces', 'italic 400 40px Fraunces'].map(f => document.fonts.load(f))).catch(() => {});
const id = q.get('replay');
if (id) await replay(id);
else { fillList(); lay(); live(); }
window.__ready = true;
