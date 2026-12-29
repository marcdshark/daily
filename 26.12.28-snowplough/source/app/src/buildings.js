// Real footprints: walls, icing caps with dips, roofs under them, chimneys, windows.
import * as THREE from 'three';
import earcut from 'earcut';
import { houseOf, clip, makeColours } from './style.js';
import { material, depthMaterial, rand, hex, BARE } from './common.js';
import { snowHeight } from './ground.js';

const WALL = ['#8C4432', '#B98A6B', '#9c5a40', '#a97a62'].map(hex);
const ROOF = ['#C4593A', '#5B6B80'].map(hex);
const SNOW = hex('#ffffff'), GLOW = hex('#FFB65C');
const LEDGE = hex('#d9c6ae'), SKYLIGHT = hex('#8fc3dd');
const POT = hex('#B5684A'), BRICKRED = hex('#7E4A3B'), UNIT = hex('#9A9A97'), TANK = hex('#6F7378');
const HERO_WIN = { w: 1.12, h: 1.95, gap: 2.6, frame: null, shutter: null, balcony: null, skip: 0 }, SHED_WIN = { ...HERO_WIN, w: 2.2, h: 1.1, gap: 4.5 };
const K = { wall: 0, cap: 1, window: 2, roof: 3 };
const OVER = 0.45, THICK = 1.9, ROUND = 1.35;

export class Builder {
  constructor() { this.slab = []; this.slide = []; this.cur = 0; this.dir = [0, 0]; this.pos = []; this.nor = []; this.col = []; this.kind = []; this.centre = []; this.idx = []; }
  vert(p, n, c, k, centre = [0, 0, 0]) {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(c.r, c.g, c.b); this.kind.push(k); this.centre.push(centre[0], centre[1], centre[2] || 0); this.slab.push(this.cur); this.slide.push(this.dir[0], this.dir[1]);
    return this.pos.length / 3 - 1;
  }
  quad(a, b, c, d, n, col, k, centre) {
    const i = [a, b, c, d].map((p) => this.vert(p, n, col, k, centre));
    this.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]);
  }
  add(geo, col, k = K.wall, centre) {
    const p = geo.attributes.position, n = geo.attributes.normal, base = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) this.vert([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], col, k, centre);
    const ix = geo.index ? geo.index.array : [...Array(p.count).keys()];
    for (const i of ix) this.idx.push(base + i);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('kind', new THREE.Float32BufferAttribute(this.kind, 1));
    g.setAttribute('centre', new THREE.Float32BufferAttribute(this.centre, 3));
    g.setAttribute('slab', new THREE.Float32BufferAttribute(this.slab, 1));
    g.setAttribute('slide', new THREE.Float32BufferAttribute(this.slide, 2));
    g.setIndex(this.idx);
    return g;
  }
}

const SLAB_SIDE = 192;
const VERT = /* glsl */ `
attribute vec3 color; attribute float kind; attribute vec3 centre; attribute float slab; attribute vec2 slide;
uniform vec3 uQuiet; // x, z of the pinned flag, and whether to clear the chimneys behind it
uniform float uRoofOff; // the hero house's slab, kind 6
uniform sampler2D uSlab; uniform vec4 uBlast; uniform float uBend, uRaise;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying float vK; varying float vM; varying vec3 vL; varying float vS;
void main(){
  vec3 p = position; vL = position;
  float k = kind>5.5 ? 1. : kind;
  vM = 0.;
  vec3 nn = normal;
  if(k>.5 && k<1.5 && slab>.5){ // a chunk of roof snow: cracks free, slides, tips over the eave, drops. Never bends.
    float q = texelFetch(uSlab, ivec2(int(mod(slab,${SLAB_SIDE}.)), int(slab/${SLAB_SIDE}.)), 0).r;
    if(q>0.){
      float j = fract(slab*.6180339), w = length(slide); vec2 dir = slide/max(w,.001), perp = vec2(-dir.y, dir.x);
      float crack = smoothstep(0.,.14,q), go = smoothstep(.06,.6,q), tip = smoothstep(.3,1.,q), fall = max(0., (q-.34)/.66);
      vec3 pivot = vec3(centre.x, centre.z, centre.y), r = p - pivot;
      // a turn of its own as it breaks away, then over forwards
      float yaw = crack*(j-.5)*.5, cy = cos(yaw), sy = sin(yaw);
      r.xz = mat2(cy, sy, -sy, cy)*r.xz; nn.xz = mat2(cy, sy, -sy, cy)*nn.xz;
      float an = tip*(1.1+j*.9), ca = cos(an), sa = sin(an);
      float a = dot(r.xz, dir), side = dot(r.xz, perp), h = r.y - .7;
      float na = dot(nn.xz, dir), ns = dot(nn.xz, perp), ny = nn.y;
      r.xz = dir*(a*ca + h*sa) + perp*side; r.y = -a*sa + h*ca + .7;
      nn = vec3(dir.x*(na*ca+ny*sa) + perp.x*ns, -na*sa+ny*ca, dir.y*(na*ca+ny*sa) + perp.y*ns);
      p = pivot + r;
      p.xz += dir*(crack*.6 + go*(w*.8+1.4)) + perp*(j-.5)*crack*1.8;
      p.y += crack*(.6+j*1.1) - fall*fall*(centre.z + ${BARE.toFixed(1)} - .5);
      if(q>.99) p.y = -30.;
    }
  } else vM = meltAt(p);
  // trees and posts bend away from the dryer
  if(uBend>.5 && uBlast.z>0.){
    vec2 away = p.xz - uBlast.xy; float d = length(away), w = clamp((p.y+1.)/7., 0., 1.);
    float push = uBlast.z*w*w*(1.-smoothstep(16.,48.,d));
    p.xz += away/max(d,1.)*push*(2.3 + .8*sin(uTime*17.+position.x*.7+position.z)); p.y -= push*.5;
  }
  if(kind>3.5 && uQuiet.z>.5 && p.x<uQuiet.x+3. && distance(p.xz, uQuiet.xy)<34.) p = vec3(uQuiet.x, -30., uQuiet.y);
  if(kind>5.5 && uRoofOff>.5) p.y = -30.;
  // close up, far trees only blur into scratches: they stay out of the window shot
  if(uBend>.5 && uRaise>0. && ((kind>.2 && kind<.3) || kind>4.5)) p.y = -30.;
  vW = p; vN = nn; vC = color; vK = k; vS = slab;
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const FRAG = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying float vK; varying float vM; varying vec3 vL; varying float vS;
uniform vec4 uHide;
void main(){
  float alpha = 1.;
  if(uHide.w>0. && length(cameraPosition-vW)<uHide.z-5.) alpha = mix(.22, 1., smoothstep(uHide.w*.55, uHide.w, length(gl_FragCoord.xy-uHide.xy)));
  vec3 n = normalize(vN) * (gl_FrontFacing?1.:-1.);
  vec3 c;
  if(vK>4.5){ if(vM>.5) discard; c = snowLight(vW, n, 0.); }
  else if(vK<.5 || vK>3.5){
    c = solidLight(vC, vW, n);
    if(vK>.1 && vK<.2){ // a British wall out of the sun is a clear brown, never nearly black
      float shade = 1. - clamp(3.*max(dot(n,uSun),0.)*shadowAt(vW,n), 0., 1.);
      vec3 brown = vec3(.478,.353,.306) * (.88 + .35*dot(vC, vec3(.33)));
      c = mix(c, max(c, brown), shade);
    }
    // courses of brick, soft enough never to shimmer
    float fade = 1.-smoothstep(18.,45.,length(vW-cameraPosition));
    c *= 1. - .09*fade*smoothstep(.55,.95,sin(vW.y*22.)) - .05*fade*hash(floor(vec3((vW.x+vW.z)*2.6, vW.y*3.5, 0.)));
  }
  else if(vK<1.5){ if(vS<.5 && vM>.5) discard; c = snowLight(vW, n, 0.); }
  else if(vK<2.5) c = vC*(1.04+.04*sin(uTime*1.7+vL.x));
  else {
    // tiles in courses
    vec3 tile = thawLight(vC, vW, n) * (1. - .13*smoothstep(.6,.95,sin((vW.x*.34+vW.z*.94)*5.2))*(1.-smoothstep(60.,150.,length(vW-cameraPosition))));
    c = mix(snowLight(vW,n,0.), tile, smoothstep(.3,.7,vM));
  }
  gl_FragColor = finish(c, vW, alpha);
}`;

function inside(rings, x, y) {
  let c = false;
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[i], [bx, by] = r[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
    }
  return c;
}
function sdf(rings, x, y) {
  let d = 1e9;
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[i], dx = r[j][0] - ax, dy = r[j][1] - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      d = Math.min(d, (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2);
    }
  return Math.sqrt(d) * (inside(rings, x, y) ? 1 : -1);
}

// signed distance over a grid, shifted by the overhang. Each edge only visits the cells near it, since
// nothing further than the rounding from an edge needs more than its sign.
function distances(rings, x0, y0, nx, ny, cell) {
  const reach = ROUND + cell * 1.5, D = new Float32Array(nx * ny).fill(reach * reach), crossings = [];
  for (let j = 0; j < ny; j++) crossings.push([]);
  for (const r of rings)
    for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
      const [ax, ay] = r[i], [bx, by] = r[k], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach - x0) / cell)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + reach - x0) / cell));
      const j0 = Math.max(0, Math.floor((Math.min(ay, by) - reach - y0) / cell)), j1 = Math.min(ny - 1, Math.ceil((Math.max(ay, by) + reach - y0) / cell));
      for (let j = j0; j <= j1; j++)
        for (let c = i0; c <= i1; c++) {
          const x = x0 + c * cell, y = y0 + j * cell, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L));
          const d = (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2, at = j * nx + c;
          if (d < D[at]) D[at] = d;
        }
      for (let j = 0; j < ny; j++) { const y = y0 + j * cell; if (ay > y !== by > y) crossings[j].push((dx * (y - ay)) / dy + ax); }
    }
  for (let j = 0; j < ny; j++) {
    const xs = crossings[j].sort((a, b) => a - b);
    for (let i = 0, n = 0; i < nx; i++) {
      while (n < xs.length && xs[n] <= x0 + i * cell) n++;
      D[j * nx + i] = Math.sqrt(D[j * nx + i]) * (n % 2 ? 1 : -1) + OVER;
    }
  }
  return D;
}

function cap(out, b, top, cell, slabs, kind = K.cap) {
  const { rings } = b;
  // long axis, for the dips that split a long roof into houses
  let ax = [1, 0], best = 0;
  rings[0].forEach((p, i) => { const q = rings[0][(i + 1) % rings[0].length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; ax = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; } });
  const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1]);
  const x0 = Math.min(...xs) - OVER - cell, y0 = Math.min(...ys) - OVER - cell;
  const nx = Math.ceil((Math.max(...xs) + OVER + cell - x0) / cell) + 1, ny = Math.ceil((Math.max(...ys) + OVER + cell - y0) / cell) + 1;
  if (nx * ny > 90000) return cap(out, b, top, cell * 1.6, slabs, kind);
  const D = distances(rings, x0, y0, nx, ny, cell);
  const across = [-ax[1], ax[0]];
  const base = top - 0.1;
  const rise = b.roof ? b.roof.rise : () => 0;
  const height = (x, y, d) => {
    const e = 1 - Math.min(1, Math.max(0, d) / ROUND);
    const s = (((x - b.cu) * ax[0] + (y - b.cv) * ax[1]) % 6.5 + 6.5) % 6.5 - 3.25;
    const dip = best > 11 ? Math.exp(-((s / 0.55) ** 2)) : 0;
    return rise(x, y) + 0.28 + (THICK - 0.28) * Math.sqrt(1 - e * e) * (1 - 0.5 * dip) + Math.sin(x * 0.7 + y * 0.9) * 0.04;
  };
  const verts = [], map = new Map(), tris = [], edges = [];
  // the roof is cut into chunks along straight breaks, a little askew: about 4.5 m along, and each
  // side of a deep roof goes over its own eave
  const chunked = kind === K.cap && Math.hypot(b.cu, b.cv) < 215;
  const LONG = 4.6, WIDE = 6;
  const cuts = [
    { f: (x, y) => (x - b.cu) * ax[0] + (y - b.cv) * ax[1] + 0.3 * ((x - b.cu) * across[0] + (y - b.cv) * across[1]), step: LONG, from: 0.6 },
    { f: (x, y) => (x - b.cu) * across[0] + (y - b.cv) * across[1], step: WIDE, from: 0 },
  ];
  // a cell's outline, split wherever a break crosses it
  const slice = (poly, cut) => {
    const vals = poly.map((p) => (cut.f(p.x, p.y) - cut.from) / cut.step);
    const lo = Math.floor(Math.min(...vals) + 1e-6), hi = Math.floor(Math.max(...vals) - 1e-6);
    if (hi <= lo) return [poly];
    const keep = (list, line, sign) => {
      const out_ = [];
      for (let k = 0; k < list.length; k++) {
        const p = list[k], q = list[(k + 1) % list.length];
        const dp = sign * ((cut.f(p.x, p.y) - cut.from) / cut.step - line), dq = sign * ((cut.f(q.x, q.y) - cut.from) / cut.step - line);
        if (dp >= 0) out_.push(p);
        if (dp >= 0 !== dq >= 0) { const t = dp / (dp - dq); out_.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, d: p.d + (q.d - p.d) * t, edge: p.edge && q.edge }); }
      }
      return out_;
    };
    const parts = [];
    for (let n = lo; n <= hi; n++) { const part = keep(keep(poly, n, 1), n + 1, -1); if (part.length > 2) parts.push(part); }
    return parts;
  };
  const houseOf = (poly) => {
    if (!chunked) return '0';
    let x = 0, y = 0;
    for (const p of poly) { x += p.x / poly.length; y += p.y / poly.length; }
    return cuts.map((c) => Math.floor((c.f(x, y) - c.from) / c.step)).join(',');
  };
  const houses = new Map();
  let house = '0';
  const vid = (x, y, d, edge) => {
    const key = house + ';' + Math.round(x * 500) + ',' + Math.round(y * 500);
    let i = map.get(key);
    if (i === undefined) { i = verts.length; verts.push({ x, y, h: height(x, y, d), edge, house }); map.set(key, i); }
    return i;
  };
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, q]) => ({ x: x0 + a * cell, y: y0 + q * cell, d: D[q * nx + a] }));
      if (c.every((p) => p.d < 0)) continue;
      const whole = [];
      for (let k = 0; k < 4; k++) {
        const p = c[k], q = c[(k + 1) % 4];
        if (p.d >= 0) whole.push({ x: p.x, y: p.y, d: p.d, edge: false });
        if (p.d >= 0 !== q.d >= 0) { const t = p.d / (p.d - q.d); whole.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, d: 0, edge: true }); }
      }
      if (whole.length < 3) continue;
      let parts = [whole];
      if (chunked) for (const cut of cuts) parts = parts.flatMap((part) => slice(part, cut));
      for (const part of parts) {
        house = houseOf(part);
        const poly = part.map((p) => vid(p.x, p.y, p.d, p.edge));
        if (!houses.has(house)) houses.set(house, []);
        houses.get(house).push(...poly);
        for (let k = 2; k < poly.length; k++) tris.push(poly[0], poly[k - 1], poly[k]);
        for (let k = 0; k < poly.length; k++) { const a = poly[k], q = poly[(k + 1) % poly.length]; if (verts[a].edge && verts[q].edge) edges.push([a, q]); }
      }
    }
  if (!tris.length) return;
  // smooth normals over the whole roof, shared across the cuts so nothing shows until it breaks
  const at = (v) => Math.round(v.x * 500) + ',' + Math.round(v.y * 500), sum = new Map();
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  const P = (v, t) => t.set(v.x, base + v.h, -v.y);
  for (let i = 0; i < tris.length; i += 3) {
    P(verts[tris[i]], A); P(verts[tris[i + 1]], B); P(verts[tris[i + 2]], C);
    B.sub(A); C.sub(A); B.cross(C);
    for (let k = 0; k < 3; k++) { const key = at(verts[tris[i + k]]); if (!sum.has(key)) sum.set(key, new THREE.Vector3()); sum.get(key).add(B); }
  }
  // each chunk has its number, its middle and the way it goes: across the long axis, to its own eave
  const own = new Map();
  for (const [id, ids] of houses) {
    let x = 0, y = 0;
    for (const i of ids) { x += verts[i].x; y += verts[i].y; }
    x /= ids.length; y /= ids.length;
    const s = (x - b.cu) * across[0] + (y - b.cv) * across[1] >= 0 ? 1 : -1;
    const dx = across[0] * s, dy = across[1] * s;
    let w = 0;
    for (const i of ids) w = Math.max(w, (verts[i].x - x) * dx + (verts[i].y - y) * dy);
    w = Math.min(5.5, Math.max(1, w));
    own.set(id, { id: chunked ? slabs.add(x, y, dx, dy, w) : 0, centre: [x, -y, base + rise(x, y)], dir: [dx * w, -dy * w] });
  }
  const start = out.pos.length / 3;
  const use = (h) => { const o = own.get(h); out.cur = o.id; out.dir = o.dir; return o.centre; };
  verts.forEach((v) => { const n = sum.get(at(v))?.clone().normalize() || new THREE.Vector3(0, 1, 0); const centre = use(v.house); out.vert([v.x, base + v.h, -v.y], [n.x, n.y, n.z], SNOW, kind, centre); });
  for (const i of tris) out.idx.push(start + i);
  // a chunk is a solid: an underside, and broken faces along its cuts
  if (chunked) {
    const under = new Map();
    const low = (i) => { if (!under.has(i)) { const v = verts[i], centre = use(v.house); under.set(i, out.vert([v.x, base + rise(v.x, v.y), -v.y], [0, -1, 0], SNOW, kind, centre)); } return under.get(i); };
    for (let i = 0; i < tris.length; i += 3) out.idx.push(low(tris[i]), low(tris[i + 2]), low(tris[i + 1]));
    const used = new Set();
    for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) used.add(tris[i + k] + '>' + tris[i + ((k + 1) % 3)]);
    for (const e of used) {
      const [i, j] = e.split('>').map(Number);
      if (used.has(j + '>' + i) || (verts[i].edge && verts[j].edge)) continue;
      const a = verts[i], q = verts[j], l = Math.hypot(q.x - a.x, q.y - a.y) || 1;
      const n = [(q.y - a.y) / l, 0, (q.x - a.x) / l];
      out.quad([a.x, base + a.h, -a.y], [a.x, base + rise(a.x, a.y), -a.y], [q.x, base + rise(q.x, q.y), -q.y], [q.x, base + q.h, -q.y], n, SNOW, kind, use(a.house));
    }
  }
  // the lip hanging over the edge
  for (const [i, j] of edges) {
    const a = verts[i], q = verts[j];
    let ex = q.x - a.x, ey = q.y - a.y; const l = Math.hypot(ex, ey) || 1; ex /= l; ey /= l;
    const ox = ey, oy = -ex; // tris are CCW, so this points out
    const n = [ox, 0.15, -oy];
    const ring = (v, k, dy) => [v.x - ox * k, base + v.h + dy, -(v.y - oy * k)];
    const centre = use(a.house);
    out.quad(ring(a, 0, 0), ring(a, 0.02, -0.34), ring(q, 0.02, -0.34), ring(q, 0, 0), n, SNOW, kind, centre);
    out.quad(ring(a, 0.02, -0.34), ring(a, 0.5, -0.5), ring(q, 0.5, -0.5), ring(q, 0.02, -0.34), [ox * 0.4, -0.9, -oy * 0.4], SNOW, kind, centre);
  }
  out.cur = 0; out.dir = [0, 0];
}

// what a big roof has on it: a ridge along its length, or rows of skylights. All low enough to sit under the snow.
function dressRoof(out, b, top, tone, rnd) {
  const ring = b.rings[0];
  let ax = [1, 0], best = 0;
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; ax = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; } });
  const across = [-ax[1], ax[0]];
  const at = (a, c, h) => [b.cu + ax[0] * a + across[0] * c, top + h, -(b.cv + ax[1] * a + across[1] * c)];
  const room = (a, c) => { const [x, , z] = at(a, c, 0); return inside(b.rings, x, -z) ? sdf(b.rings, x, -z) : -1; };
  const along = ring.map((p) => (p[0] - b.cu) * ax[0] + (p[1] - b.cv) * ax[1]);
  const lo = Math.min(...along), hi = Math.max(...along);
  if (hi - lo < 8) return;
  const ridge = rnd() < 0.55, step = 2.6;
  for (let a = lo + 2; a + step < hi - 1.5; a += step) {
    if (ridge) {
      const half = Math.min(2.6, Math.min(room(a, 0), room(a + step, 0)) - 0.9);
      if (half < 0.9) continue;
      const h = 0.34 + half * 0.13, rise = h / half, len = Math.hypot(1, rise);
      for (const side of [-1, 1]) {
        const n = [(across[0] * side * rise) / len, 1 / len, (-across[1] * side * rise) / len];
        out.quad(at(a, side * half, 0.02), at(a + step, side * half, 0.02), at(a + step, 0, h), at(a, 0, h), n, tone.clone().multiplyScalar(side > 0 ? 1.12 : 0.84), K.roof);
      }
    } else {
      for (const c of [-2, 2]) {
        if (rnd() < 0.45 || room(a + 0.6, c) < 1.6) continue;
        const pane = (h, grow, col, lift) => out.quad(at(a - grow, c - 0.7 - grow, h), at(a + 1.2 + grow, c - 0.7 - grow, h), at(a + 1.2 + grow, c + 0.7 + grow, h + lift), at(a - grow, c + 0.7 + grow, h + lift), [0, 1, 0], col, K.roof);
        pane(0.16, 0.18, LEDGE, 0.2);
        pane(0.2, 0, SKYLIGHT, 0.2);
      }
    }
  }
}

// A thing standing on the roof, from the roof itself up past the snow, so that nothing hangs in the air once it
// has gone. Kind 4 goes when it would stand behind the flag; its snow hat, kind 5, goes with the melt.
function furnish(out, box, b, h, top, dist, buried) {
  const { f } = h, turn = Math.atan2(f.ay, f.ax);
  // from the house's own frame back to the map
  const at = (a, c) => [(a + f.a) * f.ax - (c + f.c) * f.ay, (a + f.a) * f.ay + (c + f.c) * f.ax];
  const stands = (a, c, room) => { const [x, y] = at(a, c); return inside(b.rings, x, y) && sdf(b.rings, x, y) >= room ? [x, y] : null; };
  const block = (x, y, along, across, from, to, colour, kind = 4) => { const g = box.clone(); g.scale(along, to - from, across); g.rotateY(turn); g.translate(x, (from + to) / 2, -y); out.add(g, colour, kind); };
  const roofAt = (x, y) => top + h.rise(x, y) - 0.4;
  const stack = (a, c, along, across, up, colour, pots) => {
    const p = stands(a, c, 0.45);
    if (!p) return;
    const [x, y] = p, head = top + h.rise(x, y) + up;
    if (buried(b, x, y, head)) return;
    block(x, y, along, across, roofAt(x, y), head, colour);
    block(x, y, along + 0.45, across + 0.3, head, head + 0.3, SNOW, 5);
    if (pots && dist < 180) for (let k = 0; k < pots; k++) { const [px, py] = at(a, c + (k - (pots - 1) / 2) * 0.55); block(px, py, 0.3, 0.3, head + 0.25, head + 0.85, POT); }
  };
  const long = f.hl * 2, kind = h.style.stack;
  if (h.tower) { const p = stands(0, 0, 1.6); if (p) { block(p[0], p[1], 3, 2.6, top - 0.2, top + 3.4, h.wall(0)); block(p[0], p[1], 3.4, 3, top + 3.4, top + 3.7, SNOW, 5); } return; }
  if (h.shed) { for (let k = 0; k < 3; k++) { const p = stands((h.chance(20 + k) - 0.5) * long * 0.7, (h.chance(30 + k) - 0.5) * f.hw, 1.4); if (p) block(p[0], p[1], 2, 1.4, top - 0.2, top + 2.2, UNIT); } return; }
  if (h.chimney && kind === 'british') { // fat stacks on the walls between houses, with their clay pots
    const step = h.stretch || long;
    for (let m = Math.ceil((500 - f.hl) / step); m * step - 500 <= f.hl + 0.01; m++) stack(Math.max(-f.hl + 0.55, Math.min(f.hl - 0.55, m * step - 500)), 0, 0.85, Math.min(1.9, f.hw * 0.7), 2.5, h.brick, 3);
    if (!h.stretch) for (const a of [-f.hl + 0.55, f.hl - 0.55]) stack(a, 0, 0.85, Math.min(1.8, f.hw * 0.7), 2.5, h.brick, 3);
  } else if (h.chimney && kind === 'ridge') stack((h.chance(13) - 0.5) * f.hl * 0.4, 0, 0.75, 0.75, 2.4, BRICKRED, 0);
  else if (h.chimney) for (let k = 0, n = h.city ? Math.max(1, Math.round(long / 12)) : 1; k < n; k++) stack(-f.hl + ((k + 0.3 + 0.4 * h.chance(14 + k)) * long) / n, f.hw * 0.18, kind === 'slim' ? 0.55 : 0.8, kind === 'slim' ? 0.55 : 0.8, 2.6, kind === 'slim' ? h.brick : h.wall(0), 0);
  if (h.style.dormers && h.peak > 1 && h.chance(15) < h.style.dormers && dist < 180) // small gabled windows in the roof
    for (let k = 0, n = Math.max(1, Math.round(long / 6)); k < n; k++)
      for (const side of [-1, 1]) {
        const p = stands(-f.hl + ((k + 0.5) * long) / n, side * f.hw * 0.55, 0.5);
        if (!p) continue;
        const [x, y] = p, head = top + h.rise(x, y) + 1.75;
        block(x, y, 1.4, 1.3, roofAt(x, y), head, h.wall(0));
        block(x, y, 1.75, 1.7, head, head + 0.35, SNOW, 5);
        if (h.name === 'nordic') break;
      }
  if (!h.peak && h.style.tank && h.chance(16) < h.style.tank && dist < 200) { const p = stands((h.chance(17) - 0.5) * f.hl, (h.chance(18) - 0.5) * f.hw, 1.2); if (p) { block(p[0], p[1], 1.5, 1.5, top - 0.2, top + 2.5, TANK); block(p[0], p[1], 1.8, 1.8, top + 2.5, top + 2.75, SNOW, 5); } }
}

const uQuiet = { value: new THREE.Vector3() };
const uRoofOff = { value: 0 };

export function makeBuildings(place, sample, halfFlat, hero, slabs) {
  const out = new Builder(), windows = [], rnd = rand(11);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const list = place.buildings;
  const jobs = [];
  makeColours(list, place.cc);
  // outlines can overlap: what would stand inside a taller neighbour is left out, or its tip pokes through
  const cells = new Map();
  for (const b of list) {
    const xs = b.rings[0].map((p) => p[0]), ys = b.rings[0].map((p) => p[1]);
    for (let i = Math.floor(Math.min(...xs) / 24); i <= Math.floor(Math.max(...xs) / 24); i++)
      for (let j = Math.floor(Math.min(...ys) / 24); j <= Math.floor(Math.max(...ys) / 24); j++) (cells.get(`${i},${j}`) || cells.set(`${i},${j}`, []).get(`${i},${j}`)).push(b);
  }
  const buried = (b, x, y, head) => (cells.get(`${Math.floor(x / 24)},${Math.floor(y / 24)}`) || []).some((o) => o !== b && houseOf(o, place.cc).top > head - 2 && inside(o.rings, x, y));
  list.forEach((b, bi) => {
    const isHero = hero && b === hero.b;
    const h = houseOf(b, place.cc);
    // the hero wall's roof sits where the close camera can see it, and stays as the set piece draws it
    const top = isHero ? hero.top : h.top, rise = isHero ? () => 0 : h.rise;
    b.roof = isHero ? null : h;
    const dist = Math.hypot(b.cu, b.cv);
    const stretch = isHero ? 0 : h.stretch;
    const stripe = (u, v) => (stretch ? Math.floor((h.local(u, v)[0] + 500) / stretch) : 0);
    const wallAt = (i) => (isHero ? WALL[bi % 4] : h.wall(i));
    const col = wallAt(0), WALLKIND = !isHero && h.name === 'british' ? 0.15 : K.wall;
    for (const ring of b.rings)
      ring.forEach((p, k) => {
        const q = ring[(k + 1) % ring.length], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
        if (L < 0.2) return;
        const n = [dy / L, 0, dx / L]; // outward in world space
        // the wall in pieces: cut where the roof creases and where one house's colour gives way to the next
        const cuts = [0, 1];
        if (h.f && !isHero) {
          const [a0, c0] = h.local(p[0], p[1]), [a1, c1] = h.local(q[0], q[1]);
          const cross = (d0, d1) => { if (d0 >= 0 !== d1 >= 0) cuts.push(d0 / (d0 - d1)); };
          if (h.peak) for (const plane of h.planes) for (const [na, nc, k2] of plane) cross(na * a0 + nc * c0 - k2, na * a1 + nc * c1 - k2);
          if (stretch) for (let m = Math.ceil((Math.min(a0, a1) + 500) / stretch); m * stretch - 500 < Math.max(a0, a1); m++) cross(a0 - (m * stretch - 500), a1 - (m * stretch - 500));
          cuts.sort((s, t) => s - t);
        }
        for (let i = 1; i < cuts.length; i++) {
          if (cuts[i] - cuts[i - 1] < 1e-4) continue;
          const x0 = p[0] + dx * cuts[i - 1], y0 = p[1] + dy * cuts[i - 1], x1 = p[0] + dx * cuts[i], y1 = p[1] + dy * cuts[i];
          const tone = wallAt(stripe((x0 + x1) / 2, (y0 + y1) / 2)), foot = isHero ? null : h.foot, y = foot ? foot.y : -3;
          if (foot) out.quad([x0, -3, -y0], [x1, -3, -y1], [x1, y, -y1], [x0, y, -y0], n, foot.color || tone.clone().multiplyScalar(foot.k), WALLKIND);
          out.quad([x0, y, -y0], [x1, y, -y1], [x1, top + rise(x1, y1), -y1], [x0, top + rise(x0, y0), -y0], n, tone, WALLKIND);
        }
        if (dist > 340 || L < 2.4) return;
        if (hero && ring === b.rings[0] && b === hero.b && k === hero.k) return; // the set piece is the only window on its wall
        const w = isHero ? HERO_WIN : h.shed ? SHED_WIN : h.style.win, far = dist > 180;
        const m = Math.floor(L / w.gap), ux = dx / L, uy = dy / L, nx = uy, ny = -ux;
        for (let j = 0; j < m; j++) {
          if (w.skip ? rnd() < w.skip : (isHero || h.city) && (j * 7 + 3) % 5 < (isHero ? 2 : 1)) continue;
          const d = ((j + 0.5) * L) / m, cx = p[0] + ux * d + nx * 0.07, cy = p[1] + uy * d + ny * 0.07;
          if (hero && Math.hypot(cx - hero.win[0], cy - hero.win[1]) < 6) continue;
          // one quad on the wall, s along it from the window's middle, a little out for what lies over another
          const flat = (s0, s1, a, z, colour, kind, lift = 0) => { const x = cx + nx * lift, y = cy + ny * lift; out.quad([x + ux * s0, a, -(y + uy * s0)], [x + ux * s1, a, -(y + uy * s1)], [x + ux * s1, z, -(y + uy * s1)], [x + ux * s0, z, -(y + uy * s0)], n, colour, kind); };
          // half swallowed: the sill sits under the drift
          const half = Math.min(w.w, L / m - 0.5) / 2, z0 = snowHeight(sample, cx + nx * 0.5, cy + ny * 0.5, halfFlat) - 0.55, z1 = Math.min(z0 + w.h, top - 0.3);
          const window = (a, z) => {
            if (far) return flat(-half, half, a, z, GLOW, K.window);
            if (w.frame) flat(-half - 0.13, half + 0.13, a - 0.13, z + 0.13, w.frame, K.wall);
            const mid = a + (z - a) * 0.63;
            if (half > 0.55) for (const s of [-1, 1]) flat(s * 0.04, s * half, a, z, GLOW, K.window, 0.02); // two lights side by side
            else for (const [a2, z2] of [[a, mid - 0.04], [mid + 0.04, z]]) flat(-half, half, a2, z2, GLOW, K.window, 0.02);
            if (w.shutter && !(h.city && w.frame)) for (const s of [-1, 1]) flat(s * (half + 0.14), s * (half + 0.5), a, z, w.shutter, K.wall, 0.03);
          };
          window(z0, z1);
          // and a row for every floor the house has above that
          for (let y = z0 + w.h + 0.75; y + Math.min(w.h, 1.3) <= top - 0.35; y += w.h + 0.6) {
            const z = Math.min(y + w.h, top - 0.35);
            window(y, z);
            if (w.balcony && !far) { flat(-half - 0.3, half + 0.3, y - 0.28, y - 0.14, w.balcony, K.wall, 0.3); flat(-half - 0.3, half + 0.3, y + 0.36, y + 0.46, w.balcony, K.wall, 0.3); }
          }
          // the ground floor, under the snow until it goes
          flat(-half, half, -1.6, Math.min(-0.5, z0 - 0.45), GLOW, K.window);
          windows.push([cx, cy, ux, uy, nx, ny]);
        }
      });
    // the roof under the snow, seen once it has gone: flat, or its planes, each house along it in its own tone
    const start0 = out.pos.length / 3;
    const tone = (isHero ? ROOF[bi % 2] : h.roof(0)).clone().multiplyScalar(0.86 + rnd() * 0.26);
    if (!h.peak && !stretch || isHero) {
      const flat = b.rings.flat(), holes = [];
      let at = 0;
      b.rings.forEach((r, i) => { if (i) holes.push(at); at += r.length; });
      for (const [x, y] of flat) out.vert([x, top, -y], [0, 1, 0], tone, K.roof);
      for (const i of earcut(flat.flat(), holes)) out.idx.push(start0 + i);
    } else if (b.rings.length === 1) {
      const lo = stretch ? Math.floor((500 - h.f.hl) / stretch) - 1 : 0, hi = stretch ? Math.ceil((500 + h.f.hl) / stretch) : 0;
      for (let i = lo; i <= hi; i++) {
        const strip = stretch ? clip(h, b.rings[0], [[1, 0, i * stretch - 500], [-1, 0, 500 - (i + 1) * stretch]]) : b.rings[0];
        if (strip.length < 3) continue;
        const shade = h.roof(i).clone().multiplyScalar(0.86 + 0.26 * ((i * 0.618) % 1));
        for (const plane of h.planes) {
          const part = h.peak ? clip(h, strip, plane) : strip;
          if (part.length < 3) continue;
          const lift = part.map(([x, y]) => [x, top + rise(x, y), -y]);
          const tri = earcut(part.flat());
          if (!tri.length) continue;
          const nn = new THREE.Vector3();
          lift.forEach((p, k) => { const q = lift[(k + 1) % lift.length]; nn.x += (p[1] - q[1]) * (p[2] + q[2]); nn.y += (p[2] - q[2]) * (p[0] + q[0]); nn.z += (p[0] - q[0]) * (p[1] + q[1]); });
          if (nn.lengthSq() < 1e-6) nn.set(0, 1, 0);
          nn.normalize();
          if (nn.y < 0) nn.negate();
          const s0 = out.pos.length / 3;
          for (const v of lift) out.vert(v, [nn.x, nn.y, nn.z], shade, K.roof);
          for (const j of tri) out.idx.push(s0 + j);
        }
      }
    } else {
      const flat = b.rings.flat(), holes = [];
      let at = 0;
      b.rings.forEach((r, i) => { if (i) holes.push(at); at += r.length; });
      for (const [x, y] of flat) out.vert([x, top, -y], [0, 1, 0], tone, K.roof);
      for (const i of earcut(flat.flat(), holes)) out.idx.push(start0 + i);
    }
    jobs.push([b, top, dist]);
    if (!isHero && !h.peak && (h.shed || (h.city && h.name === 'plain' && h.chance(5) < 0.3))) dressRoof(out, b, top, tone, rnd);
    // a low parapet, found once the slab has gone: it gives the bare roof an edge and a shadow
    if (dist < 340 && !isHero && !h.peak)
      for (const ring of b.rings)
        ring.forEach((p, k) => {
          const q = ring[(k + 1) % ring.length], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
          if (L < 0.8) return;
          const ox = dy / L, oy = -dx / L, y = top + 0.38;
          const at = (v, k2, h) => [v[0] - ox * k2, h, -(v[1] - oy * k2)];
          out.quad(at(p, 0, top), at(q, 0, top), at(q, 0, y), at(p, 0, y), [ox, 0, -oy], col, K.wall);
          out.quad(at(p, 0, y), at(q, 0, y), at(q, 0.35, y), at(p, 0.35, y), [0, 1, 0], LEDGE, K.wall);
          out.quad(at(p, 0.35, top), at(q, 0.35, top), at(q, 0.35, y), at(p, 0.35, y), [-ox, 0, oy], col, K.wall);
        });
    // what stands on the roof: the country's chimneys, dormers, tanks, a lift's box
    if (dist < 340 && !isHero && h.f) furnish(out, box, b, h, top, dist, buried);
  });
  for (const [b, top, dist] of jobs) cap(out, b, top, hero && b === hero.b ? 0.24 : dist < 75 ? 0.55 : dist < 170 ? 1.1 : 2.6, slabs, hero && b === hero.b ? 6 : K.cap);
  const g = out.geometry();
  const mesh = new THREE.Mesh(g, material(VERT, FRAG, { uQuiet, uRoofOff, uSlab: slabs.uniform, uBend: { value: 0 } }, { side: THREE.DoubleSide, alphaToCoverage: true }));
  mesh.userData.depth = depthMaterial(VERT, { uQuiet, uRoofOff, uSlab: slabs.uniform, uBend: { value: 0 } });
  mesh.frustumCulled = false;
  return { mesh, windows, quiet: uQuiet.value, roofOff: uRoofOff };
}

// lamp posts along the roads and bare tree tops poking out of the snow
export function insideAny(place, u, v) {
  return place.buildings.some((b) => Math.abs(b.cu - u) < 90 && Math.abs(b.cv - v) < 90 && inside(b.rings, u, v));
}

export function makeStreetThings(place, sample, halfFlat, keepOut = () => false, slabs) {
  const out = new Builder(), rnd = rand(23);
  const dark = hex('#2c2a35'), bark = hex('#5a3b33'), lamp = hex('#FFD9A0');
  const wet = (u, v) => place.water.some((w) => inside(w.rings, u, v));
  const free = (u, v) => !keepOut(u, v) && !wet(u, v) && sample(u, v, 1) < 0.04 && !(Math.abs(u) < (halfFlat || 0) + 1 && v > -30 && v < 75);
  const stick = (from, dir, len, r0, r1, col, tag) => {
    const g = new THREE.CylinderGeometry(r1, r0, len, 5, 1, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    g.translate(from.x, from.y, from.z);
    out.add(g, col, tag);
    return from.clone().addScaledVector(dir, len);
  };
  const UP = new THREE.Vector3(0, 1, 0);
  let n = 0;
  for (const r of place.roads) {
    if (['path', 'service', 'track'].includes(r.c)) continue;
    let gone = 8;
    for (let i = 1; i < r.line.length; i++) {
      const [ax, ay] = r.line[i - 1], [bx, by] = r.line[i], L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L;
      for (; gone < L; gone += 36) {
        const side = n++ % 2 ? 1 : -1, off = (place.name === 'baker' ? 9 : 6.2) * side;
        const u = ax + ux * gone - uy * off, v = ay + uy * gone + ux * off;
        if (Math.hypot(u, v) > 150 || !free(u, v)) continue;
        const top = stick(new THREE.Vector3(u, -2, -v), UP, snowHeight(sample, u, v, halfFlat) + 4.9, 0.13, 0.09, dark);
        const g = new THREE.SphereGeometry(0.3, 8, 6); g.translate(top.x, top.y + 0.15, top.z); out.add(g, lamp, K.window);
        const hat = new THREE.SphereGeometry(0.34, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2); hat.translate(top.x, top.y + 0.32, top.z); out.add(hat, SNOW, K.cap, [0, 9999, 0]);
      }
      gone -= L;
    }
  }
  const tree = (u, v) => {
    const y = snowHeight(sample, u, v, halfFlat);
    const top = stick(new THREE.Vector3(u, -2, -v), UP, y + 3, 0.22, 0.14, bark, 0.25);
    const branch = (p, dir, len, r, depth) => {
      const end = stick(p, dir, len, r, r * 0.6, bark, 0.25);
      if (depth < 2) { const g = new THREE.SphereGeometry(0.2 + rnd() * 0.22, 6, 4); g.scale(1.5, 0.55, 1.5); g.translate(end.x, end.y, end.z); out.add(g, SNOW, 5); }
      if (!depth) return;
      for (let k = 0; k < 3; k++) {
        const d = dir.clone().add(new THREE.Vector3(rnd() - 0.5, rnd() * 0.35, rnd() - 0.5).multiplyScalar(1.5)).normalize();
        branch(p.clone().addScaledVector(dir, len * (0.5 + rnd() * 0.5)), d, len * 0.66, r * 0.55, depth - 1);
      }
    };
    for (let k = 0; k < 4; k++) branch(top, new THREE.Vector3(rnd() - 0.5, 0.7, rnd() - 0.5).normalize(), 1.5 + rnd(), 0.12, 2);
  };
  for (let k = 0, made = 0; k < 3000 && made < (place.name === 'baker' ? 36 : 150); k++) {
    const u = (rnd() - 0.5) * 220, v = rnd() * 220 - 30;
    if (!free(u, v) || sample(u, v, 2) > 0.03 || Math.abs(u) < 13) continue;
    tree(u, v); made++;
  }
  // shrubs in the gardens, where the map has nothing: hidden until the melt
  const leaf = [hex('#2f7d3a'), hex('#46963c'), hex('#2e6b45')];
  for (let k = 0, made = 0; k < 9000 && made < 700; k++) {
    const u = (rnd() - 0.5) * 320, v = rnd() * 320 - 110;
    if (keepOut(u, v) || sample(u, v, 1) > 0.1 || sample(u, v, 2) > 0.03 || wet(u, v)) continue;
    if (Math.abs(u) < halfFlat + 1.5 && v > -70 && v < 115) continue; // where the street's name is pressed, two metres down
    made++;
    for (let j = 0; j < 3; j++) { const r = 0.45 + rnd() * 0.45, g = new THREE.IcosahedronGeometry(r, 1); g.translate(u + rnd() * 1.4 - 0.7, -2.1 + r * 0.6, -v + rnd() * 1.4 - 0.7); out.add(g, leaf[made % 3], 0.25); }
  }
  const mesh = new THREE.Mesh(out.geometry(), material(VERT, FRAG, { uQuiet, uRoofOff, uSlab: slabs.uniform, uBend: { value: 1 } }, { side: THREE.DoubleSide, alphaToCoverage: true }));
  mesh.userData.depth = depthMaterial(VERT, { uQuiet, uRoofOff, uSlab: slabs.uniform, uBend: { value: 1 } });
  mesh.frustumCulled = false;
  return mesh;
}

// warm light on the snow under each window: brightest against the glass, gone 1.6 m out
export function makePools(windows, sample, halfFlat) {
  const pos = [], uv = [], idx = [];
  const ALONG = [-1.05, -0.35, 0.35, 1.05], OUT = [0, 0.4, 0.95, 1.6];
  for (const [x, y, ux, uy, nx, ny] of windows) {
    const start = pos.length / 3;
    for (const o of OUT)
      for (const a of ALONG) {
        const u = x + ux * a + nx * o, v = y + uy * a + ny * o;
        pos.push(u, snowHeight(sample, u, v, halfFlat) + 0.07, -v);
        uv.push(a / 1.05, o / 1.6);
      }
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 3; i++) { const k = start + j * 4 + i; idx.push(k, k + 1, k + 5, k, k + 5, k + 4); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const mat = material(/* glsl */ `
    varying vec2 vU; varying vec3 vW; varying float vM;
    void main(){
      vec3 p = position; vM = meltAt(p); p.y -= smoothstep(0.,1.,vM)*(p.y+${BARE.toFixed(2)});
      vU = uv; vW = p; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
    }`, /* glsl */ `
    varying vec2 vU; varying vec3 vW; varying float vM;
    void main(){
      float d = length(vec2(vU.x*vU.x*vU.x*.5 + vU.x*.55, vU.y));
      float a = pow(1.-smoothstep(0.,1.,d), 1.3);
      vec3 c = mix(vec3(1.,.60,.24), vec3(1.,.80,.46), a);
      gl_FragColor = finish(c, vW, a*.88*(1.-vM));
    }`, {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  return mesh;
}
