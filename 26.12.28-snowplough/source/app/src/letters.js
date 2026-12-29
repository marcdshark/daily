// What is typed, pressed 2 m into the road: glyph outlines become walls, floor, lip and crumbs.
import * as THREE from 'three';
import earcut from 'earcut';
import { material, rand, BARE } from './common.js';

const RECT = new THREE.Vector4(-12, -20, 24, 92); // u0, v0, width, depth of the cut mask
const PX = 36;
const DEPTH = 2;
export const WIDTH = 16; // bank to bank

function contours(path) {
  const out = []; let c = [], x = 0, y = 0;
  const push = (px, py) => { const q = c[c.length - 1]; if (!q || Math.hypot(q[0] - px, q[1] - py) > 0.6) c.push([px, py]); };
  const end = () => { if (c.length > 2) { const a = c[0], b = c[c.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.6) c.pop(); out.push(c); } c = []; };
  for (const m of path.commands) {
    if (m.type === 'M') { end(); push(m.x, -m.y); }
    else if (m.type === 'L') push(m.x, -m.y);
    else if (m.type === 'Q' || m.type === 'C') {
      for (let i = 1; i <= 7; i++) {
        const t = i / 7, s = 1 - t;
        if (m.type === 'Q') push(s * s * x + 2 * s * t * m.x1 + t * t * m.x, -(s * s * y + 2 * s * t * m.y1 + t * t * m.y));
        else push(s ** 3 * x + 3 * s * s * t * m.x1 + 3 * s * t * t * m.x2 + t ** 3 * m.x, -(s ** 3 * y + 3 * s * s * t * m.y1 + 3 * s * t * t * m.y2 + t ** 3 * m.y));
      }
    } else end();
    if (m.x !== undefined) { x = m.x; y = m.y; }
  }
  end();
  return out;
}
const area = (r) => r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0) / 2;

// the outline of what the system draws: its pixels' edges, joined up and smoothed
function traced(word) {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  const face = '900 100px system-ui, sans-serif';
  g.font = face;
  const width = Math.ceil(g.measureText(word).width);
  c.width = width + 8; c.height = 150;
  g.font = face; g.fillText(word, 4, 105);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const on = (x, y) => x >= 0 && y >= 0 && x < c.width && y < c.height && d[(y * c.width + x) * 4 + 3] > 127;
  const next = new Map();
  const edge = (a, b) => { const k = a.join(); (next.get(k) || next.set(k, []).get(k)).push(b); };
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (!on(x, y)) continue;
    if (!on(x, y - 1)) edge([x, y], [x + 1, y]);
    if (!on(x + 1, y)) edge([x + 1, y], [x + 1, y + 1]);
    if (!on(x, y + 1)) edge([x + 1, y + 1], [x, y + 1]);
    if (!on(x - 1, y)) edge([x, y + 1], [x, y]);
  }
  const loops = [];
  for (const [key, ends] of next) {
    while (ends.length) {
      const loop = [];
      let p = key.split(',').map(Number), q = ends.pop();
      while (q) { loop.push(p); p = q; q = p.join() === key ? null : next.get(p.join())?.pop(); }
      // every third corner, averaged, takes the stairs out
      const s = loop.map((_, i) => [0, 1].map((k) => [-2, -1, 0, 1, 2].reduce((t, o) => t + loop[(i + o + loop.length * 2) % loop.length][k], 0) / 5)).filter((_, i) => i % 3 === 0);
      if (s.length > 5) loops.push(s.map(([x, y]) => [x - 4, 105 - y]));
    }
  }
  return { contours: loops, width };
}

// break what is typed into at most four lines
// a long one-word street name would come out tiny: it breaks before the word for "street"
const STREET = /^(.{4,}?)(VEIEN|VEGEN|GATEN|GATA|GATE|GATAN|VÄGEN|STRASSE|STRAAT|STRÆDE|GADE|PLASSEN|ALLEEN|ALLÉEN)$/;
function wrap(text, name) {
  let words = text.toUpperCase().trim().split(/\s+/).filter(Boolean);
  if (name) words = words.flatMap((w) => (w.length > 11 && w.match(STREET)?.slice(1)) || [w]);
  if (words.length <= 3) return words;
  const total = words.join(' ').length;
  for (let n = Math.max(2, Math.min(4, Math.ceil(total / 9))); n <= 4; n++) {
    const max = Math.ceil(total / n) + 2, lines = [''];
    for (const w of words) { const l = lines[lines.length - 1]; if (l && (l + ' ' + w).length > max) lines.push(w); else lines[lines.length - 1] = l ? l + ' ' + w : w; }
    if (lines.length <= n) return lines;
  }
  const per = Math.ceil(words.length / 4);
  return [0, 1, 2, 3].map((i) => words.slice(i * per, (i + 1) * per).join(' ')).filter(Boolean);
}

export function layout(font, text, { width: room = WIDTH, bottom = -11, anchored = false, u = 0 } = {}) {
  const lines = wrap(text, anchored);
  if (!lines.length) return [];
  const letters = [];
  const top = bottom + 53, capH = 70;
  const hh = Math.min(15, (top - bottom - 4 * (lines.length - 1)) / lines.length);
  const set = lines.map((line) => {
    const glyphs = [];
    let x = 0;
    for (const word of line.split(/( )/)) {
      // letters Barlow has not got are pressed a word at a time, traced from the heaviest font the system has
      if ([...word].some((ch) => ch !== ' ' && !font.charToGlyph(ch).index)) {
        const t = traced(word);
        glyphs.push(t.contours.map((c) => c.map(([px, py]) => [px + x, py])));
        x += t.width + 8;
        continue;
      }
      for (const ch of word) {
        const g = font.charToGlyph(ch);
        if (ch !== ' ') glyphs.push(contours(g.getPath(x, 0, 100)));
        x += (g.advanceWidth / font.unitsPerEm) * 100 + 8; // air, so one letter's lip never covers the next hole
      }
    }
    const xs = glyphs.flat(2).map((p) => p[0]);
    if (!xs.length) return null;
    const lo = Math.min(...xs), hi = Math.max(...xs), r = (hi - lo) / capH;
    // one long word gets shorter letters, not squashed ones
    const tall = Math.min(hh, room / (r * 0.3));
    return { glyphs, lo, hi, tall, width: Math.min(room, r * tall * 0.72) };
  }).filter(Boolean);
  // a metre of road looks shorter the farther off it is (camera 33 m up, 50 m back), so far gaps are longer
  const stack = (from, unit) => {
    let v = from;
    const bases = [];
    for (let i = set.length - 1; i >= 0; i--) {
      bases[i] = v;
      const above = v + set[i].tall;
      v = above + (i ? (unit * ((50 + above + 2) ** 2 + 33 ** 2)) / 5000 : 0);
    }
    return { bases, end: v };
  };
  let from = bottom, unit = 3.6;
  for (let k = 0; k < 6; k++) {
    const { end } = stack(from, unit);
    if (end - from > top - bottom && set.length > 1) unit *= 0.85;
    else if (!anchored) from += (top - end + bottom - from) / 2;
  }
  const { bases } = stack(from, unit);
  set.forEach(({ glyphs, lo, hi, tall, width }, i) => {
    for (const gl of glyphs) letters.push(gl.map((c) => c.map(([px, py]) => [u + ((px - lo) / (hi - lo)) * width - width / 2, bases[i] + (py / capH) * tall])));
  });
  return letters;
}

const VERT = /* glsl */ `
uniform float uPunch;
varying vec3 vW; varying vec3 vN; varying float vD; varying float vM;
void main(){
  vec3 p = position; vM = meltAt(p);
  float drop = smoothstep(0.,1.,vM)*${BARE.toFixed(1)};
  vD = clamp(-position.y/${DEPTH.toFixed(1)},0.,1.);
  if(p.y<-.001) p.y *= uPunch; // walls and floor sink as the letter punches in
  p.y = p.y<0. ? min(p.y, -drop) : p.y*(1.-vM) - drop;
  vW = p; vN = normal;
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const FRAG = /* glsl */ `
uniform float uKind, uPunch;
varying vec3 vW; varying vec3 vN; varying float vD; varying float vM;
void main(){
  vec3 n = normalize(vN)*(gl_FrontFacing?1.:-1.);
  vec3 c;
  if(uKind<.5){ // inside the hole: ice blue and in shade, lighter towards the lip
    vec3 ice = vec3(.247,.435,.769); // #3F6FC4
    float facing = smoothstep(-.3,.8,dot(n,uSun));
    c = mix(ice*(.70+.26*facing)*(1.-.22*smoothstep(.55,1.,vD)), vec3(.58,.69,.89), pow(1.-vD,5.)*.6);
    if(n.y>.9) c = ice*(.93 - .12*smoothstep(.0,1.,sin(vW.x*.9+vW.z*1.3)*.5+.5));
  } else c = snowLight(vW, n, 0.);
  c = mix(snowLight(vW, vec3(0.,1.,0.), 0.), c, clamp(uPunch*1.6, 0., 1.)); // filling in
  if(vM>.55+.3*hash(floor(vW*3.))) discard; // gone with the snow
  gl_FragColor = finish(c, vW, 1.);
}`;

export function makeLetters(font) {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = RECT.z * PX; canvas.height = RECT.w * PX;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter;
  const crumbGeo = new THREE.IcosahedronGeometry(1, 1); // already unshared corners; its corners point outwards
  let letters = [], deep = 1;

  const fill = (l) => {
    g.save(); g.setTransform(PX, 0, 0, -PX, -RECT.x * PX, (RECT.y + RECT.w) * PX);
    g.fillStyle = '#fff'; g.beginPath();
    for (const c of l.contours) { c.forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v))); g.closePath(); }
    g.fill('nonzero'); g.restore();
    texture.needsUpdate = true;
  };

  function build(contourList, li) {
    // lip and crumbs shrink with the letter, so small ones keep their shape
    const vsAll = contourList.flat().map((p) => p[1]);
    const k0 = Math.min(1, Math.max(0.35, (Math.max(...vsAll) - Math.min(...vsAll)) / 13));
    const rnd = rand(101 + li * 13);
    const wall = [], lip = [], crumbs = [], round = [];
    const tri = (arr, a, b, c) => arr.push(...a, ...b, ...c);
    const sorted = contourList.map((c) => ({ c, a: area(c) }));
    const sign = Math.sign(sorted.reduce((m, s) => (Math.abs(s.a) > Math.abs(m) ? s.a : m), 0));
    const wp = (p, y) => [p[0], y, -p[1]];
    for (const { c } of sorted) {
      // outward from the letter's solid, per vertex
      const out = c.map((p, i) => {
        const a = c[(i - 1 + c.length) % c.length], b = c[(i + 1) % c.length];
        const e = (x, y) => { const l = Math.hypot(x, y) || 1; return [(y / l) * sign, (-x / l) * sign]; };
        const n1 = e(p[0] - a[0], p[1] - a[1]), n2 = e(b[0] - p[0], b[1] - p[1]);
        const x = n1[0] + n2[0], y = n1[1] + n2[1], l = Math.hypot(x, y) || 1;
        return [x / l, y / l];
      });
      c.forEach((p, i) => {
        const j = (i + 1) % c.length, q = c[j];
        tri(wall, wp(p, 0), wp(q, 0), wp(q, -DEPTH)); tri(wall, wp(p, 0), wp(q, -DEPTH), wp(p, -DEPTH));
      });
      // lip and crumbs follow the outline in short steps, so both can be uneven
      const fine = [];
      c.forEach((p, i) => {
        const j = (i + 1) % c.length, q = c[j];
        const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.45));
        for (let s = 0; s < n; s++) {
          const t = s / n, ox = out[i][0] * (1 - t) + out[j][0] * t, oy = out[i][1] * (1 - t) + out[j][1] * t;
          fine.push({ p: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], o: [ox, oy], w: s ? 0.55 + rnd() * 0.65 : 0.7 });
        }
      });
      fine.forEach((a, i) => {
        const b = fine[(i + 1) % fine.length];
        const prof = [[0, 0], [0.05, 0.09], [0.13, 0.11], [0.25, 0.06], [0.4, 0.003]];
        for (let k = 1; k < prof.length; k++) {
          const at = (s, [o, h]) => wp([s.p[0] + s.o[0] * o * k0 * s.w, s.p[1] + s.o[1] * o * k0 * s.w], h * k0 * Math.min(1.3, s.w) + 0.004);
          const A = at(a, prof[k - 1]), B = at(b, prof[k - 1]), C = at(b, prof[k]), D = at(a, prof[k]);
          tri(lip, A, C, B); tri(lip, A, D, C);
        }
        // crumbs: many small, a few clods, some right on the brink
        const len = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]);
        for (let k = 0; k < len * 0.95 + rnd() - 0.5; k++) {
          const t = rnd(), clod = rnd() < 0.045;
          const o = (rnd() * rnd() * 0.5 - 0.02) * k0, r = (clod ? 0.13 + rnd() * 0.06 : 0.055 + rnd() * 0.05) * k0;
          const x = a.p[0] + (b.p[0] - a.p[0]) * t + a.o[0] * o, y = a.p[1] + (b.p[1] - a.p[1]) * t + a.o[1] * o;
          const s = crumbGeo.attributes.position;
          for (let v = 0; v < s.count; v++) {
            crumbs.push(x + s.getX(v) * r, (o < 0.22 ? 0.09 : 0.02) * k0 + s.getY(v) * r, -y + s.getZ(v) * r);
            round.push(s.getX(v), s.getY(v) + 0.5, s.getZ(v)); // leaning up, so none goes dark
          }
        }
      });
    }
    // floor: each outline with the holes that sit in it
    const floor = [];
    const outers = sorted.filter((s) => Math.sign(s.a) === sign), holes = sorted.filter((s) => Math.sign(s.a) !== sign);
    const inPoly = (r, [x, y]) => r.reduce((c, a, i) => { const b = r[(i + 1) % r.length]; return a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !c : c; }, false);
    for (const o of outers) {
      const hs = holes.filter((h) => inPoly(o.c, h.c[0]));
      const pts = [...o.c], starts = [];
      for (const h of hs) { starts.push(pts.length); pts.push(...h.c); }
      for (const i of earcut(pts.flat(), starts)) floor.push(pts[i][0], -DEPTH, -pts[i][1]);
    }
    const mesh = (arr, kind, uPunch, normals) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      if (normals) geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      else geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, material(VERT, FRAG, { uPunch, uKind: { value: kind } }, { side: THREE.DoubleSide }));
      m.frustumCulled = false;
      return m;
    };
    const uPunch = { value: 0 };
    const meshes = [mesh(wall, 0, uPunch), mesh(floor, 0, uPunch), mesh(lip, 1, uPunch), mesh(crumbs, 1, uPunch, round)];
    const us = contourList.flat().map((p) => p[0]), vs = contourList.flat().map((p) => p[1]);
    return { contours: contourList, meshes, uPunch, cut: false, u1: Math.max(...us), v0: Math.min(...vs), h: Math.max(...vs) - Math.min(...vs), c: [(Math.max(...us) + Math.min(...us)) / 2, (Math.max(...vs) + Math.min(...vs)) / 2] };
  }

  return {
    group,
    texture,
    rect: RECT,
    get letters() { return letters; },
    // depth 1 is pressed right through; keep is how many letters stay as they are while more are typed
    set(text, where, { depth = 1, keep = 0 } = {}) {
      deep = depth;
      for (const l of letters) for (const m of l.meshes) { group.remove(m); m.geometry.dispose(); m.material.dispose(); }
      letters = layout(font, text, where).map(build);
      RECT.y = where?.anchored ? where.bottom - 9 : -20; // the mask goes where the words are
      for (const l of letters) for (const m of l.meshes) { m.visible = false; group.add(m); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
      letters.forEach((l, i) => { if (i < keep) { l.cut = true; fill(l); l.uPunch.value = deep; for (const m of l.meshes) m.visible = true; } });
      texture.needsUpdate = true;
    },
    // k runs 1 to 0 as the snow closes over what was typed
    fillIn(k) { for (const l of letters) if (l.cut) l.uPunch.value = k * deep; },
    // when(i) is the moment letter i starts to land
    update(t, when) {
      let last = null;
      letters.forEach((l, i) => {
        const k = (t - when(i)) / 0.16;
        if (k < 0) return;
        if (!l.cut) { l.cut = true; fill(l); for (const m of l.meshes) m.visible = true; }
        l.uPunch.value = deep * (k >= 1 ? 1 : 1 - (1 - k) ** 3 + Math.sin(k * Math.PI) * 0.12);
        last = l;
      });
      return last;
    },
  };
}
