// What each house looks like: what the map knows, then what Overture knows, then a guess from its kind, size
// and country. The same outline in the same country always gets the same house.
import * as THREE from 'three';

const c = (s) => s.split(' ').map((h) => new THREE.Color(h));
// One row per style, from look.md: walls (and how many of them one street uses), roofs, windows, what stands
// on the roof. `city` is for blocks and joined rows where they differ from small houses.
const win = (w, h, gap, more) => ({ w, h, gap, frame: null, shutter: null, balcony: null, skip: 0, ...more });
const PALE = new THREE.Color('#DCD6CA'), DARK = new THREE.Color('#4A4E57'), GREEN = new THREE.Color('#5F7263'), IRON = new THREE.Color('#3E3A38');
const BRICK = c('#7E4A3B #9C8462 #7C6A5C');
const STYLES = {
  british: { wall: c('#A88A5C #8C4F3C #A3968A #DCD6CA'), roof: c('#5B6470 #A85A3E'), win: win(0.72, 1.6, 3.2, { frame: PALE }), stack: 'british', stretch: 5.5 },
  nordic: { wall: c('#DEDAD0 #C2963F #6B4038 #D3A0A0'), city: c('#4F8060 #66404A #DDB65C #6C8CAE #A9BDB2 #E6DDC4'), roof: c('#4C525C #4C525C #A85F42'), win: win(0.95, 1.55, 2.4, { frame: PALE }), stack: 'slim', dormers: 0.25, stretch: 10 },
  northam: { wall: c('#E0DDD4 #C3D2DA #E6D8A8 #A9B79B'), odd: BRICK[2], roof: c('#7C7C7E #7A6F68 #55565A'), win: win(1.35, 1.05, 3.4, { shutter: DARK }), stack: 'ridge', stretch: 0 },
  central: { wall: c('#E8DDC0 #DDB95E #CFCBC4 #DEDAD1'), odd: BRICK[0], roof: c('#A3553C #A3553C #55585E'), win: win(0.8, 1.7, 2.3, { frame: PALE, shutter: GREEN }), stack: 'square', dormers: 0.7, stretch: 10 },
  south: { wall: c('#E0DACE #EBDDB8 #D2A04C #DDB3A0'), roof: c('#B5684A'), win: win(0.75, 2.05, 3.3, { balcony: IRON }), stack: 'square', chimneys: 0.45, stretch: 6, foot: 0.72 },
  latin: { wall: c('#D09A3C #5B86B8 #7FAE7C #D9A09A #A8694C'), roof: c('#B5684A #8E8C88'), win: win(0.75, 2.05, 3.3, { balcony: IRON }), stretch: 6, foot: 0.72, tank: 0.2 },
  japan: { wall: c('#D8D5CD #D3C6AE #B9BBBB'), odd: new THREE.Color('#8A6048'), roof: c('#5F6B78 #4E5155 #6E5A4C'), win: win(1.7, 1.15, 3.2, { balcony: PALE, skip: 0.4 }), stretch: 0 },
  plain: { wall: c('#E4D8BE #CDB896 #C6C3BC #DDD8CE'), odd: new THREE.Color('#9DB8B0'), roof: c('#7D6558 #8B8A86 #7D6558 #6E93AC'), win: win(1.1, 1.2, 2.7), stretch: 0, tank: 0.3 },
};
const COUNTRY = { gb: 'british', ie: 'british', no: 'nordic', se: 'nordic', dk: 'nordic', fi: 'nordic', is: 'nordic', us: 'northam', ca: 'northam', jp: 'japan' };
for (const k of 'mx gt hn sv ni cr pa cu do co ve ec pe bo cl ar uy py br'.split(' ')) COUNTRY[k] = 'latin';
for (const k of 'de at ch cz sk pl nl be lu hu si fr'.split(' ')) COUNTRY[k] = 'central';
for (const k of 'es pt it gr mt cy'.split(' ')) COUNTRY[k] = 'south';

const TALLEST = 16; // metres: 8 showing. Taller, the flag on the first frame goes behind a wall
const SHAPE = { gabled: 'gable', gambrel: 'gable', saltbox: 'gable', round: 'gable', hipped: 'hip', half_hipped: 'hip', pyramidal: 'hip', mansard: 'hip', skillion: 'lean', flat: 'flat' };
const BIG = ['commercial', 'retail', 'office', 'industrial', 'warehouse', 'school', 'university', 'hospital', 'library', 'supermarket', 'hotel'];
const SMALL = ['garage', 'garages', 'shed', 'carport', 'outbuilding', 'hut'];
const TALL = { house: 6.5, detached: 6.5, semidetached_house: 7, terrace: 8, bungalow: 4, apartments: 13, residential: 8, commercial: 9, retail: 7, office: 12, industrial: 8, church: 12 };

const hash = (x, y, n) => { const s = Math.sin(Math.round(x * 2) * 12.9898 + Math.round(y * 2) * 78.233 + n * 37.719) * 43758.5453; return s - Math.floor(s); };

// the smallest box round the outline, lined up with one of its sides
function frame(rings) {
  const ring = rings[0];
  let best;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 2) continue;
    const ax = (q[0] - p[0]) / l, ay = (q[1] - p[1]) / l;
    let a0 = 1e9, a1 = -1e9, c0 = 1e9, c1 = -1e9;
    for (const [x, y] of ring) { const a = x * ax + y * ay, b = y * ax - x * ay; a0 = Math.min(a0, a); a1 = Math.max(a1, a); c0 = Math.min(c0, b); c1 = Math.max(c1, b); }
    const size = (a1 - a0) * (c1 - c0);
    if (!best || size < best.size) best = { size, ax, ay, a: (a0 + a1) / 2, c: (c0 + c1) / 2, hl: (a1 - a0) / 2, hw: (c1 - c0) / 2 };
  }
  if (!best) return null;
  if (best.hw > best.hl) best = { ...best, ax: -best.ay, ay: best.ax, a: best.c, c: -best.a, hl: best.hw, hw: best.hl };
  let area = 0;
  for (const r of rings) r.forEach((p, i) => { const q = r[(i + 1) % r.length]; area += (p[0] * q[1] - q[0] * p[1]) / 2; });
  best.area = Math.abs(area);
  best.full = best.area / best.size;
  return best;
}

// The map's colours are typed by hand: hex, CSS names, and words like light_brown. A word not known here is
// no colour, and the house gets its style's.
const WORDS = { darkbrown: '#5C4033', lightbrown: '#B08968', redbrown: '#8A4B38', reddishbrown: '#8A4B38', yellowbrown: '#A8843F', orangebrown: '#B0683A', greybrown: '#8A7B6C', graybrown: '#8A7B6C', cream: '#EFE6C8', lightyellow: '#F0E2A0', darkred: '#8B2E2A', terracotta: '#B5684A', brick: '#8C4F3C', offwhite: '#E8E4DA', sand: '#D2BC8C', stone: '#B9B2A4' };
export function colourOf(v) {
  if (!v) return null;
  const first = String(v).split(';')[0].trim().toLowerCase();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(first)) return first;
  if (/^[0-9a-f]{6}$/.test(first)) return '#' + first;
  const word = first.replace(/[\s_-]/g, '');
  return WORDS[word] || (Object.hasOwn(THREE.Color.NAMES, word) ? word : null);
}

const cache = new WeakMap();
export function houseOf(b, cc, turn) {
  let h = cache.get(b);
  if (h) return h;
  const name = COUNTRY[cc] || 'plain', style = STYLES[name], x = b.x || {}, at = (n) => hash(b.cu, b.cv, n);
  const f = frame(b.rings), kind = x.t || '', size = f?.area || 100;
  // height: the map's (5 is its "don't know"), Overture's, its floors, then a guess
  const known = b.h !== 5 ? b.h : x.h ?? (x.f ? x.f * 3 + 1 : null);
  const guess = SMALL.includes(kind) || size < 30 ? 3.5 : (TALL[kind] || (size > 500 ? 9 : 7)) + (at(1) - 0.5) * 3;
  const height = Math.max(4, Math.min(TALLEST, known ?? guess));
  const top = 1.6 + 0.4 * height;
  // what kind of building the outline is: a small house, a row, a block, a large flat shed or a tower
  const shed = BIG.includes(kind) && size > 250 || (size > 1200 && b.rings.length === 1 && height <= 9 && f?.full > 0.75);
  const tower = !shed && (known ?? 0) >= 24 && size < 900;
  const joined = !!f && f.hl > 8 && f.hw < 8;
  const city = !shed && !tower && (size > 350 || b.rings.length > 1 || joined);
  const odd = at(6) < 1 / 15 && !shed && !tower; // one in fifteen is a small surprise
  // the roof: only an outline that is nearly a rectangle can carry a pitched one
  let shape = 'flat', pitch = 0.5;
  if (f && b.rings.length === 1 && f.full > (size < 300 ? 0.68 : 0.82) && f.hw > 1.5 && f.hw < 9 && !shed && !tower) {
    const r = at(2);
    if (SHAPE[x.rs]) shape = SHAPE[x.rs];
    else if (SMALL.includes(kind)) shape = r < 0.5 ? 'lean' : 'gable';
    else if (name === 'british') shape = city ? 'flat' : r < 0.65 ? 'gable' : 'hip';
    else if (name === 'nordic') shape = 'gable';
    else if (name === 'northam') shape = size > 220 && !joined && r < 0.5 ? 'hip' : 'gable';
    else if (name === 'central') shape = city || r < 0.65 ? 'gable' : 'hip';
    else if (name === 'south' || name === 'latin') shape = r < 0.33 ? 'flat' : 'gable';
    else if (name === 'japan') shape = size > 450 ? 'flat' : r < 0.37 ? 'hip' : r < 0.67 ? 'gable' : 'flat';
    else shape = city || height > 10 || size > 450 ? 'flat' : 'hip';
    if (odd && !SHAPE[x.rs] && at(7) < 0.4) shape = shape === 'flat' ? shape : 'flat';
  }
  pitch = { british: 0.65, nordic: city ? 0.32 : 1.0, northam: joined ? 0.38 : 0.6, central: city ? 0.9 : 1.0, south: 0.36, latin: 0.34, japan: 0.42, plain: 0.42 }[name];
  if (shape === 'hip' && f.hl - f.hw < 0.3) f.hl = f.hw + 0.3;
  let peak = shape === 'flat' ? 0 : shape === 'lean' ? Math.min(1.8, f.hw * pitch) : Math.min(3.4, f.hw * pitch);
  if (peak) peak = Math.max(0.5, peak + (at(3) - 0.5) * 1.0) * (odd ? 1.35 : 1); // no two ridges quite level
  // the planes the roof is made of, each with the half-planes [along, across, at least] that bound it
  const d = f ? f.hw - f.hl : 0;
  const planes = shape === 'gable' ? [[[0, 1, 0]], [[0, -1, 0]]]
    : shape === 'hip' ? [[[0, 1, 0], [-1, 1, d], [1, 1, d]], [[0, -1, 0], [-1, -1, d], [1, -1, d]], [[1, 0, 0], [1, -1, -d], [1, 1, -d]], [[-1, 0, 0], [-1, -1, -d], [-1, 1, -d]]]
      : [[]];
  const local = (u, v) => [u * f.ax + v * f.ay - f.a, v * f.ax - u * f.ay - f.c];
  const rise = !peak ? () => 0 : (u, v) => {
    const [a, c2] = local(u, v), side = Math.max(0, 1 - Math.abs(c2) / f.hw);
    if (shape === 'lean') return peak * Math.max(0, Math.min(1, (c2 + f.hw) / (2 * f.hw)));
    return peak * (shape === 'hip' ? Math.min(side, Math.max(0, (f.hl - Math.abs(a)) / f.hw)) : side);
  };
  // colour: the map's, Overture's, the style's. Never near the red of the flag
  const own = (v) => { const read = colourOf(v); if (!read) return null; const k = new THREE.Color(read); const l = {}; k.getHSL(l, THREE.SRGBColorSpace); const red = l.h < 0.085 || l.h > 0.95; return k.setHSL(l.h, Math.min(l.s, red ? 0.32 : 0.55), Math.max(red ? 0.34 : 0.42, Math.min(l.l, red ? 0.43 : 0.76)), THREE.SRGBColorSpace); };
  const wall = own(x.c) || own(x.wc), roof = own(x.rc);
  // a long outline reads as several houses, each its own colour
  const step = shed || tower || !city ? 0 : style.stretch;
  const stretch = f && step && f.hl * 2 > step * 1.6 ? step : 0;
  let walls = (city && style.city) || style.wall;
  if (shed || tower) walls = [walls.reduce((p, q) => (p.r + p.g + p.b > q.r + q.g + q.b ? p : q))]; // the palest one
  h = {
    name, style, top, height, shape, peak, rise, planes, local, f, stretch, shed, tower, city, size,
    // which of the street's colours this house takes: given by makeColours, so that neighbours differ
    at: Math.floor(at(11) * walls.length), odd: odd && style.odd && at(7) >= 0.4,
    walls,
    own: wall,
    wall: (i = 0) => wall || (h.odd && !i ? style.odd : h.walls[(((h.at + i) % h.walls.length) + h.walls.length) % h.walls.length]),
    roof: (i = 0) => roof || (name === 'british' // half and half, turn about along a row
      ? style.roof[Math.abs(Math.floor(at(12) * 2) + i) % 2]
      : style.roof[Math.floor(hash(b.cu, b.cv, 12 + i * 7) * style.roof.length)]),
    foot: style.foot ? { y: -1.1, k: style.foot } : name === 'british' && city && at(8) < 0.7 ? { y: 0.15, color: PALE } : null,
    chimney: !shed && !tower && (style.stack === 'british' || (style.stack === 'ridge' && !city && at(4) < 0.7) || (style.stack === 'slim' && at(4) < 0.45) || (style.stack === 'square' && at(4) < (style.chimneys ?? 0.6))),
    brick: BRICK[name === 'british' ? Math.floor(at(9) * 2) : 0],
    chance: at,
  };
  cache.set(b, h);
  return h;
}

// no two houses side by side the same colour: each takes one its neighbours have not
export function makeColours(buildings, cc) {
  const cell = 24, grid = new Map();
  for (const b of buildings) {
    const h = houseOf(b, cc), used = new Set(), i = Math.floor(b.cu / cell), j = Math.floor(b.cv / cell);
    const reach = Math.min(22, 9 + Math.sqrt(h.size) * 0.5);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (const o of grid.get(`${i + di},${j + dj}`) || []) if (o.h.walls === h.walls && Math.hypot(o.b.cu - b.cu, o.b.cv - b.cv) < reach) used.add(o.h.at);
    for (let k = 0; k < h.walls.length && used.has(h.at); k++) h.at = (h.at + 1) % h.walls.length;
    const key = `${i},${j}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push({ b, h });
  }
  oneColour(buildings, cc, grid, cell);
}

// Some places are mapped twice over: an outline, and inside it the parts it is made of. Where their walls
// meet they are drawn in the same spot, so in two colours they show as stripes. Where the map has a colour
// for a part and none for the outline, they all take the map's.
function oneColour(buildings, cc, grid, cell) {
  const within = (u, v, ring) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, ay] = ring[i], [bx, by] = ring[j]; if (ay > v !== by > v && u < ((bx - ax) * (v - ay)) / (by - ay) + ax) odd = !odd; } return odd; };
  const done = new Set();
  for (const o of [...buildings].sort((p, q) => houseOf(q, cc).size - houseOf(p, cc).size)) {
    if (done.has(o)) continue;
    const us = o.rings[0].map((p) => p[0]), vs = o.rings[0].map((p) => p[1]), parts = [];
    for (let i = Math.floor(Math.min(...us) / cell); i <= Math.floor(Math.max(...us) / cell); i++) for (let j = Math.floor(Math.min(...vs) / cell); j <= Math.floor(Math.max(...vs) / cell); j++)
      for (const { b, h } of grid.get(`${i},${j}`) || []) if (b !== o && !done.has(b) && h.size < houseOf(o, cc).size && within(b.cu, b.cv, o.rings[0]) && !o.rings.slice(1).some((yard) => within(b.cu, b.cv, yard))) parts.push(b);
    if (!parts.length) continue;
    const outline = houseOf(o, cc), wall = parts.map((b) => houseOf(b, cc).own).find(Boolean);
    if (outline.own || !wall) continue;
    for (const b of [o, ...parts]) {
      const h = houseOf(b, cc);
      h.wall = () => wall; h.stretch = 0;
      done.add(b);
    }
  }
}

// what is left of a polygon on the far side of each line [a, c, at least] in the house's own frame
export function clip(h, points, bounds) {
  let out = points;
  for (const [na, nc, k] of bounds) {
    const next = [], side = ([u, v]) => { const [a, c2] = h.local(u, v); return na * a + nc * c2 - k; };
    for (let i = 0; i < out.length; i++) {
      const p = out[i], q = out[(i + 1) % out.length], dp = side(p), dq = side(q);
      if (dp >= 0) next.push(p);
      if (dp >= 0 !== dq >= 0) { const t = dp / (dp - dq); next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    out = next;
    if (out.length < 3) return [];
  }
  return out;
}
