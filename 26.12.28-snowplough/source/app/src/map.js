// Our own flat map on the snow: water, parks, roads, houses, names, and one red pin to drag.
import { tile, mercX, mercY, lonOf, latOf } from './tiles.js';

const $ = (id) => document.getElementById(id);
const INK = '#1E2C4F';
const WIDE = { motorway: 7, trunk: 6, primary: 5.5, secondary: 5, tertiary: 4.5, minor: 3.5, service: 1.8, path: 0.8, track: 1 };

export function makeMap({ confirm, back, baker }) {
  const box = $('map'), canvas = $('mapc'), g = canvas.getContext('2d');
  const sayEl = $('mapsay'), go = $('go'), tryButton = $('maptry');
  let x = 0.5, y = 0.38, z = 2, pin = null, open = false, drawn = 0, queued = false, stall = 0, caption = '';
  const shapes = new Map(); // tile key -> paths in tile units, or null while it is on its way

  const prepare = (vt) => {
    const out = { fills: { water: new Path2D(), parks: new Path2D(), houses: new Path2D() }, roads: new Map(), names: [], places: [], edges: new Path2D(), extent: 4096 };
    const trace = (path, rings, closed) => rings.forEach((r) => { r.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y))); if (closed) path.closePath(); });
    for (const [layer, into] of [['water', 'water'], ['park', 'parks'], ['landcover', 'parks'], ['building', 'houses']]) {
      const L = vt.layers[layer];
      for (let i = 0; L && i < L.length; i++) {
        const f = L.feature(i);
        if (f.type === 3 && (layer !== 'landcover' || ['grass', 'wood'].includes(f.properties.class))) trace(out.fills[into], f.loadGeometry(), true);
      }
    }
    const each = (layer, fn) => { const L = vt.layers[layer]; for (let i = 0; L && i < L.length; i++) fn(L.feature(i)); };
    each('transportation', (f) => {
      const c = f.properties.class;
      if (f.type !== 2 || !WIDE[c]) return;
      if (!out.roads.has(c)) out.roads.set(c, new Path2D());
      trace(out.roads.get(c), f.loadGeometry(), false);
    });
    each('boundary', (f) => { if (f.type === 2 && f.properties.admin_level <= 4 && !f.properties.maritime) trace(out.edges, f.loadGeometry(), false); });
    each('transportation_name', (f) => {
      const n = f.properties['name:latin'] || f.properties.name;
      if (n && f.type === 2) for (const line of f.loadGeometry()) out.names.push({ n, line });
    });
    each('place', (f) => {
      const n = f.properties['name:latin'] || f.properties.name;
      if (n) out.places.push({ n, c: f.properties.class, rank: f.properties.rank ?? 20, p: f.loadGeometry()[0][0] });
    });
    return out;
  };

  const redraw = () => { if (open && !queued) { queued = true; requestAnimationFrame(draw); } };
  const size = () => 256 * 2 ** z; // the whole world's width in CSS pixels
  const toScreen = (mx, my) => [canvas.clientWidth / 2 + (mx - x) * size(), canvas.clientHeight / 2 + (my - y) * size()];

  function draw() {
    queued = false;
    if (!open) return;
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
    if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#F6F1F6'; g.fillRect(0, 0, w, h);
    const iz = Math.max(0, Math.min(14, Math.floor(z))), n = 2 ** iz, px = size() / n;
    const x0 = Math.floor((x - w / 2 / size()) * n), x1 = Math.floor((x + w / 2 / size()) * n);
    const y0 = Math.max(0, Math.floor((y - h / 2 / size()) * n)), y1 = Math.min(n - 1, Math.floor((y + h / 2 / size()) * n));
    const here = [];
    for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) {
      const wx = ((tx % n) + n) % n, key = `${iz}/${wx}/${ty}`;
      if (!shapes.has(key)) {
        shapes.set(key, null);
        tile(iz, wx, ty).then((vt) => { shapes.set(key, prepare(vt)); drawn++; redraw(); }, () => { shapes.delete(key); broken(); });
      }
      const s = shapes.get(key);
      if (s) { const [sx, sy] = toScreen(tx / n, ty / n); here.push({ s, sx, sy, k: px / s.extent }); }
    }
    // each tile is clipped to its square, so overlaps don't double up
    const each = (fn) => { for (const t of here) { g.save(); g.translate(t.sx, t.sy); g.beginPath(); g.rect(-0.5, -0.5, px + 1, px + 1); g.clip(); g.scale(t.k, t.k); fn(t.s, t.k); g.restore(); } };
    each((s) => { g.fillStyle = '#E4E9EC'; g.fill(s.fills.parks, 'nonzero'); g.fillStyle = '#AFC6EE'; g.fill(s.fills.water, 'nonzero'); if (z >= 14.5) { g.fillStyle = '#DCCFDD'; g.fill(s.fills.houses, 'nonzero'); } });
    const grow = Math.max(0.35, Math.min(3, 2 ** (z - 15.5)));
    each((s, k) => {
      g.lineCap = g.lineJoin = 'round';
      g.strokeStyle = '#8C9CC4'; g.lineWidth = 1 / k; if (z < 9) g.stroke(s.edges);
      for (const [c, path] of s.roads) { g.strokeStyle = c === 'path' || c === 'service' ? '#C3CBE0' : '#9FAED1'; g.lineWidth = (WIDE[c] * Math.max(grow, 0.5)) / k; g.stroke(path); }
    });

    const taken = [];
    const free = (cx, cy, hw, hh) => {
      if (taken.some((t) => Math.abs(t[0] - cx) < t[2] + hw && Math.abs(t[1] - cy) < t[3] + hh)) return false;
      taken.push([cx, cy, hw, hh]);
      return true;
    };
    g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.strokeStyle = '#F6F1F6'; g.lineJoin = 'round';
    const write = (text, cx, cy, turn) => { g.save(); g.translate(cx, cy); g.rotate(turn); g.lineWidth = 4; g.strokeText(text, 0, 0); g.fillText(text, 0, 0); g.restore(); };
    const places = here.flatMap((t) => t.s.places.map((p) => ({ ...p, at: [t.sx + p.p.x * t.k, t.sy + p.p.y * t.k] }))).sort((a, b) => a.rank - b.rank);
    for (const p of places) {
      const big = ['continent', 'country', 'state', 'city', 'town'].includes(p.c);
      g.font = `${big ? 20 : 16}px BarlowM, system-ui`;
      const name = big ? p.n : p.n.toUpperCase(), hw = g.measureText(name).width / 2 + 6;
      if (p.at[0] > 0 && p.at[0] < w && p.at[1] > 0 && p.at[1] < h && free(p.at[0], p.at[1], hw, 12)) write(name, p.at[0], p.at[1], 0);
    }
    if (z >= 14) {
      g.font = '16px BarlowM, system-ui';
      const said = new Set();
      for (const t of here) for (const r of t.s.names) {
        if (said.has(r.n)) continue;
        const long = g.measureText(r.n).width;
        for (let i = 1; i < r.line.length; i++) {
          const ax = t.sx + r.line[i - 1].x * t.k, ay = t.sy + r.line[i - 1].y * t.k, bx = t.sx + r.line[i].x * t.k, by = t.sy + r.line[i].y * t.k;
          const cx = (ax + bx) / 2, cy = (ay + by) / 2;
          if (Math.hypot(bx - ax, by - ay) < long * 0.6 || cx < 20 || cx > w - 20 || cy < 20 || cy > h - 20) continue;
          let turn = Math.atan2(by - ay, bx - ax);
          if (turn > Math.PI / 2) turn -= Math.PI;
          if (turn < -Math.PI / 2) turn += Math.PI;
          const cs = Math.abs(Math.cos(turn)), sn = Math.abs(Math.sin(turn));
          if (!free(cx, cy, (long / 2) * cs + 9 * sn, (long / 2) * sn + 9 * cs)) continue;
          write(r.n, cx, cy, turn);
          said.add(r.n);
          break;
        }
      }
    }
    if (pin && stall !== 2) {
      const [px_, py] = toScreen(pin[0], pin[1]);
      g.fillStyle = '#1E2C4F33'; g.beginPath(); g.ellipse(px_ + 7, py, 13, 4, 0, 0, 7); g.fill();
      g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(px_, py); g.lineTo(px_, py - 46); g.stroke();
      g.fillStyle = '#E4383F'; g.beginPath(); g.moveTo(px_, py - 48); g.lineTo(px_ + 32, py - 38); g.lineTo(px_, py - 27); g.closePath(); g.fill();
    }
    const near = !!pin && z >= 12.5 && stall !== 2;
    go.disabled = !near;
    sayEl.textContent = stall === 2 ? 'The map is not loading.' : !pin ? caption || 'Tap to drop the pin.' : !near ? 'Zoom in to your street.' : caption || 'Drag the pin to your door.';
  }
  function broken() { if (!drawn && open) { stall = 2; tryButton.hidden = false; redraw(); } }

  const zoomAt = (by, sx = canvas.clientWidth / 2, sy = canvas.clientHeight / 2) => {
    const mx = x + (sx - canvas.clientWidth / 2) / size(), my = y + (sy - canvas.clientHeight / 2) / size();
    z = Math.max(1.5, Math.min(17.5, z + by));
    x = mx - (sx - canvas.clientWidth / 2) / size(); y = my - (sy - canvas.clientHeight / 2) / size();
    redraw();
  };
  const fromScreen = (sx, sy) => [x + (sx - canvas.clientWidth / 2) / size(), y + (sy - canvas.clientHeight / 2) / size()];

  const fingers = new Map();
  let grabbed = false, moved = 0, two = false;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (fingers.size > 1) { two = true; grabbed = false; return; }
    two = false; moved = 0;
    const p = pin && toScreen(pin[0], pin[1]);
    grabbed = !!p && Math.hypot(e.offsetX - p[0] - 8, e.offsetY - (p[1] - 28)) < 38;
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const at = [e.offsetX, e.offsetY];
    if (fingers.size > 1) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
      const d0 = Math.hypot(was[0] - other[0], was[1] - other[1]), d1 = Math.hypot(at[0] - other[0], at[1] - other[1]);
      if (d0 > 10 && d1 > 10) zoomAt(Math.log2(d1 / d0), (at[0] + other[0]) / 2, (at[1] + other[1]) / 2);
    } else {
      moved += Math.hypot(at[0] - was[0], at[1] - was[1]);
      if (grabbed) { pin = [pin[0] + (at[0] - was[0]) / size(), pin[1] + (at[1] - was[1]) / size()]; caption = ''; }
      else { x -= (at[0] - was[0]) / size(); y -= (at[1] - was[1]) / size(); }
      redraw();
    }
    fingers.set(e.pointerId, at);
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => {
    if (!fingers.delete(e.pointerId)) return;
    // a tap puts the pin there
    if (n === 'pointerup' && !two && !grabbed && moved < 8) { pin = fromScreen(e.offsetX, e.offsetY); caption = ''; redraw(); }
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(-e.deltaY / (e.ctrlKey ? 100 : 400), e.offsetX, e.offsetY); }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step) {
      // arrows walk the pin, the map under it following
      e.preventDefault();
      pin = pin ? [pin[0] + (step[0] * 16) / size(), pin[1] + (step[1] * 16) / size()] : [x, y];
      [x, y] = pin; caption = ''; redraw();
    } else if (e.key === '+' || e.key === '=') zoomAt(1);
    else if (e.key === '-') zoomAt(-1);
    else if (e.key === 'Enter') go.click();
  });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') back(); });
  $('zin').addEventListener('click', () => zoomAt(1));
  $('zout').addEventListener('click', () => zoomAt(-1));
  $('back').addEventListener('click', back);
  tryButton.addEventListener('click', baker);
  go.addEventListener('click', () => { if (pin && z >= 12.5) confirm(latOf(pin[1], 0), lonOf(pin[0], 0)); });
  addEventListener('resize', redraw);

  return {
    open({ lat, lon, caption: words, message }) {
      open = true; box.hidden = false; drawn = 0; stall = 0; tryButton.hidden = true;
      caption = words || message || '';
      if (lat !== undefined) { x = mercX(lon, 0); y = mercY(lat, 0); z = 16.2; pin = [x, y]; }
      else { x = 0.52; y = 0.36; z = 2; pin = null; }
      shapes.clear();
      // nothing after six seconds: say so and offer the street that needs no map
      clearTimeout(this.timer);
      this.timer = setTimeout(broken, 6000);
      redraw();
      canvas.focus();
    },
    close() { if (!open) return; open = false; box.hidden = true; clearTimeout(this.timer); shapes.clear(); pin = null; caption = ''; },
    isOpen: () => open,
  };
}
