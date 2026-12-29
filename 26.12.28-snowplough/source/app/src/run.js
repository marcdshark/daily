// The run: the plough turns the corner dragging the dryer, which shows itself side on and then turns its
// mouth; the first move blasts one whole block; the player drives, each block going in one wave when the
// cone is on it; at 90% the camera goes straight up over the last patch.
// Everything moves on the time it is given and on inputs passed in, so a stepped run repeats exactly.
import * as THREE from 'three';
import { EXT, BARE, rand, shared } from './common.js';
import { snowHeight } from './ground.js';
import { makeWalls } from './walls.js';
import { makeSteer } from './steer.js';
import { wayOut } from './escape.js';
import { findStart } from './start.js';

const TOW = 28; // plough to the middle of the dryer
const DRAWN = 2; // the plough, once the camera is up: at its own size a phone cannot tell what it is
const STAND = 26; // the body's axis above the ground, standing on its handle
const RADIUS = 9; // and lying on its side
const PORTRAIT = 62; // the biggest a block may be across, so it fits a portrait frame
const WAVE = 0.42; // seconds for the front to cross a block
const LONG = 36; // the line pays out as it gets going, so the camera sees the plough past the dryer
const IN = 24; // how far along its way the plough is when the shot opens, past the tow length
const HALF = 150; // the neighbourhood: this far each way from where it starts
const SPEED = 24;
const ARRIVE = 2, RUNIN = 46; // the entrance, seconds; and how far the plough runs in
const END = 300, BODY = 1.5; // the end of the world, from the pin; half the plough
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const back = (t, k) => 1 + (k + 1) * (t - 1) ** 3 + k * (t - 1) ** 2; // past the mark, and home
const turnTo = (a, b, max) => { let d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + clamp(d, -max, max); };
const world = (u, v, y) => new THREE.Vector3(u, y, -v);

export function makeRun({ place, sample, halfFlat, meltData, melt, slabs, spray, lift }) {
  const MW = 512, MH = 640, TX = (EXT.u1 - EXT.u0) / MW, TY = (EXT.v1 - EXT.v0) / MH;
  const rnd = rand(41);
  const texel = (u, v) => clamp(Math.floor((v - EXT.v0) / TY), 0, MH - 1) * MW + clamp(Math.floor((u - EXT.u0) / TX), 0, MW - 1);
  const uOf = (i) => EXT.u0 + (i + 0.5) * TX, vOf = (j) => EXT.v0 + (j + 0.5) * TY;

  // the corner it turns: where another street meets this one, a little way up the road
  const corner = (() => {
    let best = null;
    for (const r of place.roads) {
      if (['path', 'track'].includes(r.c)) continue;
      for (let i = 1; i < r.line.length; i++) {
        const [ax, ay] = r.line[i - 1], [bx, by] = r.line[i];
        if (ax <= 0 === bx <= 0 || Math.abs(bx - ax) < Math.abs(by - ay)) continue;
        const v = ay + ((0 - ax) / (bx - ax)) * (by - ay);
        if (v < 30 || v > 130) continue;
        const reach = (s) => Math.max(0, ...r.line.map(([x]) => x * s));
        const s = reach(1) >= reach(-1) ? 1 : -1;
        // a corner is only a corner if something stands on it
        let built = 0;
        for (let u = 6; u <= 28; u += 2) for (let w = -16; w <= 16; w += 4) for (const side of [-1, 1]) built += sample(side * u, v + w, 1) > 0.5;
        const score = (r.c === 'service' ? 40 : 0) + Math.abs(v - 60) - Math.min(built, 60) * 1.6;
        if (!best || score < best.score) best = { v, s, score };
      }
    }
    return best || { v: 60, s: 1 };
  })();
  const walls = makeWalls(place.buildings, place.pin, END + 2), steer = makeSteer(walls);
  const [pu, pv] = place.pin; // the world ends this far round the pin
  const cs = corner.s, start = findStart(walls, sample, place.pin, [0.3, corner.v - 24]);
  const [su, stopV] = start.at, cv = stopV + 24, mid0 = start.moved ? su : 0;
  // the plough's way in: along the side street, round the bend, down the road towards the camera; straight
  // down to where it stops, when the corner is not there to turn
  const curve = (pts) => new THREE.CatmullRomCurve3(pts.map(([u, v]) => world(u, v, 0)), false, 'centripetal');
  let way = curve([[cs * 62, cv], [cs * 34, cv], [cs * 13, cv], [cs * 3, cv - 5], [0.6, cv - 14], [su, stopV]]);
  if (start.moved || way.getSpacedPoints(40).slice(20).some((q) => walls.clear(q.x, -q.z) < 1.2)) way = curve([[su, stopV + 60], [su, stopV + 30], [su, stopV]]);
  const L = way.getLength();
  const at = (d) => way.getPointAt(clamp(d / L));
  const cam0 = { u: mid0 - cs * 2.4, v: stopV - 18 };

  // blocks: ground with streets all round, and every footprint whole inside one of them. Found once.
  const origin = [mid0, stopV];
  // round, so there are no far corners to hunt down
  const inside = (u, v) => (u - origin[0]) ** 2 + (v - origin[1]) ** 2 <= HALF * HALF;
  const reach = (u, v) => Math.hypot(u - place.pin[0], v - place.pin[1]) <= END + 40; // all that can be driven over
  const house = new Int32Array(MW * MH).fill(-1);
  place.buildings.forEach((b, id) => {
    const xs = b.rings[0].map((p) => p[0]), ys = b.rings[0].map((p) => p[1]);
    for (let j = Math.max(0, Math.floor((Math.min(...ys) - EXT.v0) / TY)); j <= Math.min(MH - 1, (Math.max(...ys) - EXT.v0) / TY); j++)
      for (let i = Math.max(0, Math.floor((Math.min(...xs) - EXT.u0) / TX)); i <= Math.min(MW - 1, (Math.max(...xs) - EXT.u0) / TX); i++) {
        const u = uOf(i), v = vOf(j);
        let odd = false;
        for (const r of b.rings) for (let a = 0, c = r.length - 1; a < r.length; c = a++)
          if (r[a][1] > v !== r[c][1] > v && u < ((r[c][0] - r[a][0]) * (v - r[a][1])) / (r[c][1] - r[a][1]) + r[a][0]) odd = !odd;
        if (odd) house[j * MW + i] = id;
      }
  });
  // one texel more all round, so a roof's eave never melts with the street beside it
  const tight = house.slice();
  for (let j = 1; j < MH - 1; j++)
    for (let i = 1; i < MW - 1; i++) {
      const k = j * MW + i;
      if (tight[k] < 0) house[k] = Math.max(tight[k - 1], tight[k + 1], tight[k - MW], tight[k + MW]);
    }
  const block = new Int16Array(MW * MH).fill(-1), blocks = [];
  let total = 0;
  const seen = new Uint8Array(MW * MH), open_ = (k) => sample(uOf(k % MW), vOf((k / MW) | 0), 0) <= 0.5;
  const comps = [], touching = new Map(); // building -> how much of it each component holds
  for (let j = 0; j < MH; j++)
    for (let i = 0; i < MW; i++) {
      const u = uOf(i), v = vOf(j), start = j * MW + i;
      if (seen[start] || !reach(u, v) || !open_(start)) continue;
      // everything reachable from here without crossing a street
      const cells = [start];
      seen[start] = 1;
      for (let h = 0; h < cells.length; h++) {
        const k = cells[h], x = k % MW, y = (k / MW) | 0;
        for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          const n = b * MW + a;
          if (a < 0 || b < 0 || a >= MW || b >= MH || seen[n] || !reach(uOf(a), vOf(b)) || !open_(n)) continue;
          seen[n] = 1; cells.push(n);
        }
      }
      for (const k of cells) if (house[k] >= 0) { const at = touching.get(house[k]) || new Map(); at.set(comps.length, (at.get(comps.length) || 0) + 1); touching.set(house[k], at); }
      comps.push(cells);
    }
  // a building belongs, whole, to the ground most of it stands on, however it overlaps a street
  const home = new Map();
  for (const [id, at] of touching) home.set(id, [...at].sort((a, b) => b[1] - a[1])[0][0]);
  const units = comps.map(() => []), houses = new Map();
  comps.forEach((cells, c) => { for (const k of cells) if (house[k] < 0) units[c].push({ x: uOf(k % MW), y: vOf((k / MW) | 0), cells: [k] }); });
  for (let k = 0; k < MW * MH; k++) if (house[k] >= 0 && home.has(house[k])) { if (!houses.has(house[k])) houses.set(house[k], []); houses.get(house[k]).push(k); }
  for (const [id, cells] of houses) {
    let x = 0, y = 0;
    for (const k of cells) { x += uOf(k % MW); y += vOf((k / MW) | 0); }
    units[home.get(id)].push({ x: x / cells.length, y: y / cells.length, cells, house: true });
  }
  // too big for a portrait frame: halve it between houses until it is not
  function split(list) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const n of list) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y); }
    const size = list.reduce((n, x) => n + x.cells.length, 0);
    if (Math.max(x1 - x0, y1 - y0) > PORTRAIT && list.length > 1 && size > 700) {
      const key = x1 - x0 > y1 - y0 ? 'x' : 'y', mid = key === 'x' ? (x0 + x1) / 2 : (y0 + y1) / 2;
      const a = list.filter((n) => n[key] <= mid), b = list.filter((n) => n[key] > mid);
      const enough = (l) => l.reduce((n, x) => n + x.cells.length, 0) > 350;
      if (enough(a) && enough(b)) { split(a); split(b); return; }
    }
    const id = blocks.length, cells = list.flatMap((n) => n.cells);
    for (const k of cells) block[k] = id;
    // a park or a car park with no house never snaps: it melts where the cone goes
    const built = list.some((n) => n.house);
    blocks.push({ cells, done: 0, wave: -1, built });
  }
  units.forEach((list) => { if (list.length) split(list); });
  // what there is to clear: everything in the circle that can go
  total = 0;
  for (let k = 0; k < MW * MH; k++) if (inside(uOf(k % MW), vOf((k / MW) | 0))) total++;
  const hits = new Int32Array(blocks.length);
  const middle = (b) => {
    if (b.mid) return b.mid;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const k of b.cells) { const u = uOf(k % MW), v = vOf((k / MW) | 0); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    return (b.mid = [(x0 + x1) / 2, (y0 + y1) / 2]);
  };

  const s = {};
  let melted = 0, steamAt = 0;
  const lo = { i: MW, j: MH, i1: 0, j1: 0 };
  // one texel towards gone, by this much
  function thaw(k, amount) {
    const was = meltData[k];
    if (was === 255 || amount <= 0) return;
    // the snowbank at the end of the world never goes
    if (Math.hypot(uOf(k % MW) - place.pin[0], vOf((k / MW) | 0) - place.pin[1]) > END + 8) return;
    const now = Math.min(255, was + Math.ceil(amount));
    meltData[k] = now;
    s.dirty = true;
    if (was < 128 && now >= 128) {
      const u = uOf(k % MW), v = vOf((k / MW) | 0);
      const b = block[k];
      if (b >= 0) blocks[b].done++;
      if (inside(u, v)) melted++;
      if ((steamAt++ & 15) === 0 && rnd() < s.fine) spray.steam(s.t, u, snowHeight(sample, u, v, halfFlat) - 0.4, -v);
    }
  }
  // the hot cone: out from the plough along the way it faces, about 60 m across
  function cone(u, v, yaw, reach, dt) {
    const fx = Math.sin(yaw), fy = Math.cos(yaw), r = reach + 34;
    hits.fill(0);
    for (let j = Math.floor((v - r - EXT.v0) / TY); j <= (v + r - EXT.v0) / TY; j++)
      for (let i = Math.floor((u - r - EXT.u0) / TX); i <= (u + r - EXT.u0) / TX; i++) {
        if (i < 0 || j < 0 || i >= MW || j >= MH) continue;
        const du = uOf(i) - u, dv = vOf(j) - v;
        const along = du * fx + dv * fy, across = Math.abs(du * fy - dv * fx);
        const wob = 3 * Math.sin(du * 0.23 + dv * 0.11) + 2 * Math.sin(dv * 0.41 - du * 0.17);
        const half = Math.min(27, 9 + Math.max(0, along) * 0.66) + wob;
        const a = clamp((reach + wob - along) / 9) * clamp((along + 9 + wob) / 6) * clamp((half - across) / 6);
        if (a <= 0) continue;
        const k = j * MW + i, b = block[k];
        if (b < 0 || !blocks[b].built) thaw(k, a * dt * 560);
        else if (a > 0.5 && along < 34) hits[b]++;
      }
  }

  // the block the cone is most on, if any
  function under() {
    let best = -1, n = 9;
    for (let b = 0; b < blocks.length; b++) if (hits[b] > n && blocks[b].wave < 0) { n = hits[b]; best = b; }
    return best;
  }
  // the first one: a good square of houses just ahead of the plough, to fill the middle of the frame
  function ahead() {
    const fx = Math.sin(s.yaw), fy = Math.cos(s.yaw);
    let best = -1, score = 1e9;
    blocks.forEach((b, id) => {
      if (!b.built) return;
      const [u, v] = middle(b), du = u - s.u, dv = v - s.v, along = du * fx + dv * fy, across = Math.abs(du * fy - dv * fx);
      const value = Math.abs(along - 30) * 1.6 + across * 0.8 - Math.min(b.cells.length, 1200) / 40 + (along < 14 ? 60 : 0);
      if (value < score) { score = value; best = id; }
    });
    return best;
  }
  // a snap: the camera frames the block, holds, the wave crosses it, holds on the colour, goes back
  function snap(id, lead, beat, after) {
    const b = blocks[id], [mu, mv] = middle(b);
    const d = Math.hypot(mu - s.u, mv - s.v) || 1, dir = [(mu - s.u) / d, (mv - s.v) / d];
    let lo = 1e9, hi = -1e9;
    const proj = b.cells.map((k) => uOf(k % MW) * dir[0] + vOf((k / MW) | 0) * dir[1]);
    for (const p of proj) { lo = Math.min(lo, p); hi = Math.max(hi, p); }
    // what the frame must hold: the block with its roofs, the plough, and the dryer with its handle
    const [mu2, mv2] = middle(b), points = [];
    for (let i = 0; i < b.cells.length; i += 5) { const k = b.cells[i]; points.push([uOf(k % MW), vOf((k / MW) | 0), sample(uOf(k % MW), vOf((k / MW) | 0), 1) > 0.5 ? 7 : 0]); }
    const hx = Math.sin(s.dyaw), hy = Math.cos(s.dyaw);
    const others = [[s.u + 3, s.v + 3, 3], [s.u - 3, s.v - 3, 3]];
    for (const [along, side, h] of [[14, 0, 9], [-18, 0, 9], [-6, 25, 9], [0, -8, 9]]) others.push([s.du + hx * along + hy * side, s.dv + hy * along - hx * side, h]);
    // aim part of the way from the block's middle to the middle of everything
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [u, v] of [...points, ...others]) { x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    s.snap = {
      id, t0: s.t, lead, beat, after, wave: s.t + lead + beat,
      delay: proj.map((p) => ((p - lo) / (hi - lo || 1)) * WAVE),
      // across the frame the block stays near the middle; up and down it gives way to the dryer
      aim: (() => {
        const fx = Math.sin(s.camYaw), fy = Math.cos(s.camYaw), du = (x0 + x1) / 2 - mu2, dv = (y0 + y1) / 2 - mv2;
        const across = (du * fy - dv * fx) * 0.25, along = (du * fx + dv * fy) * 0.65;
        return [mu2 + across * fy + along * fx, mv2 - across * fx + along * fy];
      })(),
      points: points.concat(others),
    };
    b.wave = s.snap.wave;
    s.waves++; s.waveN = b.cells.length; s.waveAt = s.snap.wave; s.waveId = id;
  }
  function snapping(dt) {
    const n = s.snap;
    if (!n) return;
    const age = s.t - n.wave;
    if (age < 0) return;
    const b = blocks[n.id];
    if (age <= WAVE + 0.2)
      b.cells.forEach((k, i) => {
        const past = age - n.delay[i];
        if (past < 0) return;
        thaw(k, dt * 2600);
        // the front of the wave throws up its own steam
        if (past < dt && rnd() < 0.02 * s.fine) { const u = uOf(k % MW), v = vOf((k / MW) | 0); spray.steam(s.t, u, 2 + rnd() * 3, -v); spray.snow(s.t, u, 3, -v, 0, 0); }
      });
    if (age > WAVE + n.after) { s.snap = null; s.gap = s.t + 0.3; }
  }

  function reset(t) {
    Object.assign(s, {
      phase: 'entrance', t0: t, t, last: t, d: 0, u: at(L - RUNIN).x, v: -at(L - RUNIN).z, lie: 0, hop: 0, snap: null, gap: 0, waveId: -1, shot: null, line: TOW, yaw: -Math.PI / 2 * cs, speed: 0, vu: 0, vv: 0,
      du: 0, dv: 0, dyaw: 0, dy: 0, camYaw: Math.PI, input: [0, 0], moved: -1, hot: 0, squat: 0, roll: 0, lastSpeed: 0, fine: 1, slow: 0,
      ending: -1, patch: null, early: false, held: null, size: 1, dir: 0, way: 0, aside: false, skip: false, past: [], about: -99, escape: null, loop: null, swing: false, free: 0, trail: [], dirty: true, waves: 0, waveAt: -9, hung: false,
    });
    meltData.fill(0); melted = 0;
    for (const b of blocks) { b.done = 0; b.wave = -1; }
    slabs.reset(); spray.clear();
    s.du = cs * 70; s.dv = stopV + 52; s.dyaw = -cs * Math.PI / 2;
  }

  const meltedAt = (u, v) => meltData[texel(u, v)] / 255;
  const floorAt = (u, v) => { const h = snowHeight(sample, u, v, halfFlat), m = ease(meltedAt(u, v)); return h - m * (h + BARE); };

  function drive(dt, ix, iy) {
    const len = Math.hypot(ix, iy), going = len > 0.15;
    let steered = false; // the player has just asked for something else
    if (going) {
      // read against the camera as it stood when the stick was last moved, not as it swings:
      // otherwise a held left or right chases its own camera round in circles
      const stick = Math.atan2(ix, iy);
      if (!s.held || Math.abs(Math.atan2(Math.sin(stick - s.held.stick), Math.cos(stick - s.held.stick))) > 0.2) {
        if (!s.held || Math.abs(Math.atan2(Math.sin(stick - s.held.stick), Math.cos(stick - s.held.stick))) > 0.5) { s.aside = false; steered = true; }
        s.held = { stick, cam: s.camYaw };
      }
    }
    if (!going) s.held = null;
    if (!going || steered) { s.escape = null; s.loop = null; }
    // near the end of the world it slows, and is turned round: back towards the pin until well clear
    const far = Math.hypot(s.u - pu, s.v - pv), slow = 1 - 0.45 * ease((far - (END - 40)) / 30);
    const top = going ? SPEED * Math.min(1, len) * slow : 0;
    s.speed += clamp(top - s.speed, -dt * 70, dt * 45);
    if (s.speed > 0.01) {
      let want = going ? s.held.cam + s.held.stick : s.dir;
      const home = Math.atan2(pu - s.u, pv - s.v);
      // once the game has turned the plough itself, what is held means the new way, and the camera comes round
      // behind: otherwise the same key sends it straight back. After the edge the new way is always inward
      const adopt = () => {
        let to = s.yaw;
        const home = Math.atan2(pu - s.u, pv - s.v);
        if (Math.hypot(s.u - pu, s.v - pv) > END - 120 && Math.cos(to - home) < 0.7) to = home + (Math.sin(to - home) >= 0 ? 0.6 : -0.6);
        if (s.held) s.held.cam = to - s.held.stick;
        s.dir = s.way = to; s.swing = true; s.aside = false;
      };
      const route = (goal, enough) => { const pts = wayOut(walls, place.pin, END, s.u, s.v, goal, enough); if (pts) { s.escape = { pts, i: 0 }; s.loop = null; s.past = []; s.about = -99; } return pts; };
      // the end of the world: it turns, and finds its own way well back in
      if (!s.escape && far > END - 30 && Math.cos(want - Math.atan2(pu - s.u, pv - s.v)) < 0.3) route(END - 70);
      // turned about twice in a few seconds with the same thing held: it is bouncing in something too big for
      // the test below, a dead end or a pocket, so it takes a long way out
      if (!going || steered) { s.past = []; s.about = -99; }
      else if (!s.escape && s.t - (s.past.at(-1)?.t ?? -99) > 0.25) {
        s.past.push({ t: s.t, way: s.yaw });
        if (s.past.length > 4) s.past.shift();
        if (s.past.length > 3 && Math.cos(s.yaw - s.past[0].way) < -0.64) {
          if (s.t - s.about < 6 || far > END - 70) route(far > END - 100 ? END - 100 : undefined, 44);
          else { s.about = s.t; s.past = []; }
        }
      }
      // going round in one spot: far driven and still within 15 m of where that began
      if (going && !s.escape) {
        const l = (s.loop ||= { u: s.u, v: s.v, far: 0 });
        l.far += s.speed * dt;
        if (Math.hypot(s.u - l.u, s.v - l.v) > 15) s.loop = null;
        else if (l.far > 34) { route(far > END - 80 ? END - 80 : undefined); s.loop = null; }
      }
      const step = s.speed * dt, p = { u: s.u, v: s.v };
      let way;
      if (s.escape) { // after the path, which is open all the way: turning into it, not sliding
        const { pts } = s.escape, last = pts.length - 1;
        while (s.escape.i < last && Math.hypot(pts[s.escape.i][0] - s.u, pts[s.escape.i][1] - s.v) < 3) s.escape.i++;
        const [x, y] = pts[s.escape.i], d = Math.hypot(x - s.u, y - s.v);
        way = Math.atan2(x - s.u, y - s.v);
        s.yaw = turnTo(s.yaw, way, dt * 7);
        // swung round: it goes where it faces; still swinging: it creeps along the path while it turns
        const facing = Math.max(0, Math.cos(way - s.yaw)), go = Math.min(step, d) * (0.35 + 0.65 * facing);
        s.dir = s.way = facing > 0.9 ? s.yaw : way;
        p.u += Math.sin(s.dir) * go; p.v += Math.cos(s.dir) * go;
        if (walls.clear(p.u, p.v) < 0.8 && d > 0.01) { p.u = s.u + ((x - s.u) / d) * go; p.v = s.v + ((y - s.v) / d) * go; }
        s.u = p.u; s.v = p.v;
        if (s.escape.i === last && Math.hypot(x - s.u, y - s.v) < 2) { s.escape = null; adopt(); }
        s.vu = Math.sin(s.dir) * s.speed; s.vv = Math.cos(s.dir) * s.speed;
        return;
      }
      // the way asked for, bent round whatever is in it
      way = steer(s, want);
      s.yaw = turnTo(s.yaw, way, dt * 8);
      s.dir = turnTo(s.dir, s.yaw, dt * 14); // the tracks bite a moment late
      p.u += Math.sin(s.dir) * step; p.v += Math.cos(s.dir) * step;
      walls.out(p, BODY);
      // and the blade, out in front, does not go into a wall either
      const nose = { u: p.u + Math.sin(s.yaw) * 2.4, v: p.v + Math.cos(s.yaw) * 2.4 }, was = { ...nose };
      walls.out(nose, 0.4);
      p.u += nose.u - was.u; p.v += nose.v - was.v;
      walls.out(p, BODY);
      // caught in a tight spot: take the way that is open
      if (Math.hypot(p.u - s.u, p.v - s.v) < step * 0.5) { s.dir = way; p.u = s.u + Math.sin(way) * step; p.v = s.v + Math.cos(way) * step; walls.out(p, BODY * 0.6); }
      s.u = p.u; s.v = p.v;
    } else s.dir = s.way = s.yaw;
    s.vu = Math.sin(s.dir) * s.speed;
    s.vv = Math.cos(s.dir) * s.speed;
  }

  // the dryer is dragged: it follows at the end of the line
  function tow() {
    const dx = s.du - s.u, dy = s.dv - s.v, d = Math.hypot(dx, dy) || 1;
    s.du = s.u + (dx / d) * s.line; s.dv = s.v + (dy / d) * s.line;
    s.dyaw = Math.atan2(-dx, -dy);
  }

  const waveFrom = (b) => { s.waveN = b.cells.length; b.wave = s.t; b.from = [s.u, s.v]; s.waves++; s.waveAt = s.t; b.far = 1; for (const k of b.cells) b.far = Math.max(b.far, Math.hypot(uOf(k % MW) - s.u, vOf((k / MW) | 0) - s.v)); };

  function update(t, input) {
    let dt = clamp(t - s.last, 0, 0.05);
    s.last = t;
    const since = t - s.t0;
    s.t = t;
    const [ix, iy] = input, pressed = Math.hypot(ix, iy) > 0.15;

    if (s.phase === 'entrance' || s.phase === 'ready') {
      // any key, tap or drag: straight to the end of the entrance
      if (s.phase === 'entrance' && (pressed || s.skip)) s.t0 = t - ARRIVE;
      s.skip = false;
      const n = Math.min(ARRIVE, t - s.t0);
      // the plough comes in fast and brakes past its mark, then rocks back
      const d = L - RUNIN * (1 - back(clamp(n / 0.75), 1.3));
      const p = at(d), next = at(Math.min(d + 2, L));
      s.u = p.x; s.v = -p.z - (d > L ? d - L : 0);
      if (next.distanceTo(p) > 0.3) s.yaw = Math.atan2(next.x - p.x, -(next.z - p.z)); else s.yaw = Math.PI;
      // what it drags swings in behind, heavy: past its place and back, side on to be seen
      const come = back(clamp((n - 0.1) / 0.6), 1.5);
      let du = mid0 + cs * 55 * (1 - come), dv = stopV + 52, yaw = -cs * (Math.PI / 2 + 0.27 + 0.5 * (1 - come));
      s.hop = 8 * clamp(Math.abs(du - mid0) / 20); // over the roofs on the way
      // then snaps its mouth round to the street
      const turn = clamp((n - 1.3) / 0.35), snapped = back(turn, 2.2);
      du += (s.u - du) * ease(turn); dv += (s.v + 37 - dv) * ease(turn);
      yaw += Math.atan2(Math.sin(Math.PI - yaw), Math.cos(Math.PI - yaw)) * snapped;
      s.du = du; s.dv = dv; s.dyaw = yaw;
      if (s.phase === 'entrance' && n >= ARRIVE) s.phase = 'ready';
      s.early ||= pressed; // a move made while it is still arriving counts the moment it is there
      if (s.phase === 'ready' && s.early) { s.phase = 'click'; s.moved = t; }
    } else if (s.phase === 'click') {
      drive(dt, ix, iy); // it moves the moment it is asked to
      if (t - s.moved > 0.2) {
        s.phase = 'blast'; s.moved = t; s.camYaw = s.held ? s.held.cam : s.yaw;
        snap(ahead(), 1.0, 0.4, 1.05);
      }
    } else if (s.phase === 'blast') {
      // nothing else melts until this block has gone; the plough is already free to drive
      drive(dt, ix, iy);
      s.lie = ease((t - s.moved) / 0.9);
      tow();
      snapping(dt);
      if (!s.snap) { s.phase = 'drive'; if (s.shot) Object.assign(s.shot, { k: 1, at: t }); }
    } else if (s.phase === 'drive') {
      drive(dt, ix, iy);
      if (s.speed > 2) s.line = Math.min(LONG, s.line + dt * 8); // the line pays out once it is away
      tow();
      if (pressed) {
        cone(s.u, s.v, s.yaw, 40, dt);
        if (!s.snap && t > s.gap) { const b = under(); if (b >= 0) snap(b, 0.4, 0.15, 0.7); }
      }
      snapping(dt);
      if (!s.snap && melted > total * 0.9) startEnding();
    } else if (s.phase === 'ending' || s.phase === 'done') {
      s.speed = 0;
      const e = t - s.ending, R = s.patch.r * (1 - ease((e - 2.6) / 2.2));
      if (s.phase === 'ending') {
        const [pu, pv] = s.patch.at, grow = dt * 900;
        for (let j = 0; j < MH; j++) {
          const dv = vOf(j) - pv;
          for (let i = 0; i < MW; i++) {
            const k = j * MW + i;
            if (meltData[k] === 255) continue;
            const du = uOf(i) - pu, d = Math.sqrt(du * du + dv * dv);
            const edge = R + 3 * Math.sin(Math.atan2(dv, du) * 5 + 1) * Math.min(1, R / 15);
            if (e > 4.9) thaw(k, grow);
            else if (d > edge && d > s.patch.far - ((e - 0.3) / 2.1) * (s.patch.far - s.patch.r)) thaw(k, grow * 0.4);
          }
        }
        if (e > 5.6) s.phase = 'done';
      }
    }
    if (s.dirty) melt.needsUpdate = true;
    s.share = melted / total;

    // the camera swings round behind, slowly
    if (s.phase === 'drive' && s.swing && !s.snap) { // after a turn of its own, quickly round behind
      const off = Math.atan2(Math.sin(s.yaw - s.camYaw), Math.cos(s.yaw - s.camYaw));
      s.camYaw += clamp(off, -dt * 1.6, dt * 1.6);
      if (Math.abs(off) < 0.06) s.swing = false;
    } else if (s.phase === 'drive' && s.speed > 2 && !s.snap) { // never while a block is going // eased: quick while it is far behind, gentle as it arrives
      const off = Math.atan2(Math.sin(s.yaw - s.camYaw), Math.cos(s.yaw - s.camYaw));
      s.camYaw += clamp(off * (1 - Math.exp(-dt * 0.9)), -dt * 0.9, dt * 0.9);
    }

    // roofs: each slab goes when its ground does
    slabs.update(t, dt, meltedAt, s, spray);

    // snow off the blade, steam in the blast
    const fx = Math.sin(s.yaw), fy = Math.cos(s.yaw);
    if (s.speed > 3 && meltedAt(s.u + fx * 2.5, s.v + fy * 2.5) < 0.5)
      for (let k = 0; k < Math.round(4 * s.fine); k++) {
        const side = k % 2 ? 1 : -1, g = s.size || 1, u = s.u + (fx * 2.3 + fy * side * 1.4) * g, v = s.v + (fy * 2.3 - fx * side * 1.4) * g;
        spray.snow(t, u, floorAt(u, v) + 0.4, -v, fy * side * 5 + s.vu * 0.55, fx * side * 5 - s.vv * 0.55);
      }
    spray.flush();

    // weight
    const accel = dt > 0 ? (s.speed - s.lastSpeed) / dt : 0;
    s.lastSpeed = s.speed;
    const k = 1 - Math.exp(-dt * 8);
    s.squat += (clamp(accel / 60, -0.12, 0.12) - s.squat) * k;
    const slide = s.vu * Math.cos(s.yaw) - s.vv * Math.sin(s.yaw);
    s.roll += (clamp(slide * 0.025, -0.14, 0.14) - s.roll) * k;

    // the coil lights as it turns its mouth
    const hot = s.phase === 'entrance' ? ease((since - 1.65) / 0.25) : s.phase === 'ready' || s.phase === 'click' || s.phase === 'blast' || (s.phase === 'drive' && pressed) || s.phase === 'ending' ? 1 : 0;
    s.hot += (hot - s.hot) * (s.phase === 'entrance' ? 1 : 1 - Math.exp(-dt * 6));
  }

  function startEnding() {
    s.phase = 'ending'; s.ending = s.t;
    let su = 0, sv = 0, n = 0;
    for (let j = 0; j < MH; j += 2) for (let i = 0; i < MW; i += 2) if (meltData[j * MW + i] < 128 && inside(uOf(i), vOf(j))) { su += uOf(i); sv += vOf(j); n++; }
    const at0 = n ? [clamp(su / n, origin[0] - 60, origin[0] + 60), clamp(sv / n, origin[1] - 60, origin[1] + 60)] : [...origin];
    s.patch = { at: at0, r: 40, far: 430 };
  }

  // where everything stands, for the models
  function pose(v3) {
    s.size = s.phase === 'blast' ? 1 + (DRAWN - 1) * ease((s.t - s.moved) / 1.2) : s.phase === 'drive' || s.phase === 'ending' || s.phase === 'done' ? DRAWN : 1;
    v3.plough.scale.setScalar(s.size);
    const y = floorAt(s.u, s.v), back = floorAt(s.u - Math.sin(s.yaw) * 2, s.v - Math.cos(s.yaw) * 2);
    v3.plough.position.set(s.u, y + 0.02 + (s.speed > 1 ? Math.abs(Math.sin(s.t * 31)) * 0.05 : 0), -s.v);
    v3.plough.rotation.set(s.squat + clamp((y - back) * 0.12, -0.2, 0.2), -s.yaw, s.roll);
    // the dryer stands on its handle to arrive, and lies on its side to be seen from above
    const fx = Math.sin(s.dyaw), fy = Math.cos(s.dyaw), lie = s.lie;
    let over = -99;
    if (lie > 0.5) for (const a of [-14, -7, 0, 7, 14]) for (const b of [-7, 0, 7, 14]) over = Math.max(over, lift(s.du + fx * a + fy * b, s.dv + fy * a - fx * b));
    const want = Math.max(floorAt(s.du, s.dv), over - 0.8);
    s.dy = lie <= 0.5 || s.dy === 0 ? want : s.dy + (want - s.dy) * 0.14;
    const shake = s.hot > 0.5 ? Math.sin(s.t * 47) * 0.07 : 0;
    const axis = STAND + s.hop + (RADIUS - STAND - s.hop) * lie;
    v3.dryer.position.set(s.du + shake, s.dy + axis, -s.dv);
    // rolled so the handle sticks out to the plough's right
    v3.dryer.rotation.set(-0.03, -s.dyaw, lie * Math.PI / 2 + s.roll * 0.3 + Math.sin(s.t * 5.1) * 0.006 * Math.min(1, s.speed / 8));
    v3.dryer.updateMatrixWorld();
    const hitch = world(s.u - Math.sin(s.yaw) * 2.5 * s.size, s.v - Math.cos(s.yaw) * 2.5 * s.size, y + 0.9 * s.size);
    // towed by the foot of the handle while it stands, by the nose once it lies
    const collar = new THREE.Vector3(0, -26.4, 7.6).lerp(new THREE.Vector3(0, -5.2, -11), s.lie).applyMatrix4(v3.dryer.matrixWorld);
    const mid = hitch.clone().lerp(collar, 0.5); mid.y = Math.min(mid.y, floorAt(mid.x, -mid.z) + 1.2);
    v3.tow.set([hitch, mid, collar]);
    // the flex lies where the dryer has been, and off down the side street before it started
    const end = new THREE.Vector3(0, -26.6, 8.5).applyMatrix4(v3.dryer.matrixWorld);
    if (!s.trail.length) for (let i = 1; i <= 16; i++) s.trail.push([end.x + cs * i * 5, s.dv + Math.sin(i * 1.3) * 2.2 * Math.min(1, i / 3)]);
    if (Math.hypot(end.x - s.trail[0][0], -end.z - s.trail[0][1]) > 4) { s.trail.unshift([end.x, -end.z]); if (s.trail.length > 40) s.trail.pop(); }
    v3.flex.set([end, ...s.trail.map(([u, v], i) => world(u, v, floorAt(u, v) + 0.3 + (i < 2 ? 0.3 : 0)))]);
    v3.hot.value = s.hot;
    v3.beacon.value = s.phase === 'done' ? 0 : 1;
  }

  // ---------------- cameras
  const tmp = { pos: new THREE.Vector3(), aim: new THREE.Vector3() };
  function entranceCam(t, aspect = 0.46) {
    const since = t - s.t0;
    const y = floorAt(cam0.u, cam0.v);
    // it rises a little as the big thing arrives, so the plough sits below the handle and hides none of it
    const pos = world(cam0.u, cam0.v - 1.5 * ease(since / 1.6), Math.max(y, 0) + 1.6 + 2.4 * ease((since - 0.1) / 0.6));
    const corner3 = world(mid0 - cs * 1, cv - 4, 3);
    // up to take in all of it side on, then on to the mouth
    const side = world(mid0 + (cam0.u - mid0) * 0.3, stopV + 52, 0);
    const reach = Math.hypot(side.x - pos.x, side.z - pos.z);
    side.y = pos.y + Math.tan(0.185) * reach;
    const n = new THREE.Vector3(0, 0, -14.7).applyMatrix4(dryerMatrix);
    const rise = Math.atan2(n.y - pos.y, Math.hypot(n.x - pos.x, n.z - pos.z));
    const mouth = world(mid0 + (cam0.u - mid0) * 0.3, stopV, 0);
    mouth.y = pos.y + Math.tan(rise * (aspect < 0.6 ? 0.48 : 0.39)) * Math.hypot(mouth.x - pos.x, mouth.z - pos.z);
    const aim = corner3.lerp(side, ease((since - 0.1) / 0.55)).lerp(mouth, ease((since - 1.3) / 0.4));
    const pull = ease((since - 0.35) / 0.3);
    return { pos, aim, fov: 52, tallFov: 68, focus: pos.distanceTo(world(s.u, s.v, 1)) * (1 - pull) + pos.distanceTo(world(s.du, s.dv, STAND)) * pull };
  }
  // a block framed: from the same side as the chase, as far back as it takes to hold everything
  function frameCam(n, aspect) {
    const c = chaseCam(), tall = aspect < 0.6;
    const half = Math.tan(((tall ? c.tallFov : c.fov) * Math.PI) / 360), pitch = Math.atan2(104, 62);
    const cp = Math.cos(pitch), sp = Math.sin(pitch), fx = Math.sin(s.camYaw), fy = Math.cos(s.camYaw), [au, av] = n.aim;
    const fits = (d) => n.points.every(([u, v, h]) => {
      const x = (u - au) * fy - (v - av) * fx, z = (u - au) * fx + (v - av) * fy;
      const depth = d + z * cp - h * sp, up = z * sp + h * cp;
      return depth > 0 && Math.abs(x) < depth * half * aspect * 0.92 && up < depth * half * 0.9 && -up < depth * half * 0.86;
    });
    let near = 95, far = 420;
    if (fits(near)) far = near;
    else for (let i = 0; i < 12; i++) { const m = (near + far) / 2; if (fits(m)) far = m; else near = m; }
    return { pos: world(au - fx * far * cp, av - fy * far * cp, far * sp), aim: world(au, av, 0), fov: c.fov, tallFov: c.tallFov };
  }
  function chaseCam() {
    const fx = Math.sin(s.camYaw), fy = Math.cos(s.camYaw);
    // between the plough and what it drags, so a turn does not lose either
    const au = s.u + (s.du - s.u) * 0.3 + fx * 9, av = s.v + (s.dv - s.v) * 0.3 + fy * 9;
    return { pos: world(au - fx * 62, av - fy * 62, 104), aim: world(au, av, 0), fov: 46, tallFov: 59, focus: 0 };
  }
  let dryerMatrix = new THREE.Matrix4();
  function camera(t, v3, aspect) {
    dryerMatrix = v3.dryer.matrixWorld;
    if (s.phase === 'entrance' || s.phase === 'ready' || s.phase === 'click') return entranceCam(t, aspect);
    if (s.phase === 'blast') {
      // thrown back and up, over the top of it, to where the block fits; then it holds
      const b = t - s.moved, k = ease(b / 1.0), a = entranceCam(s.moved, aspect), f = s.snap ? (s.shot = frameCam(s.snap, aspect)) : s.shot;
      a.pos.lerp(f.pos, k); a.pos.y += Math.sin(k * Math.PI) * 22;
      a.aim.lerp(f.aim, ease(b / 0.8));
      const shake = Math.exp(-b * 3.4) * 1.2;
      a.pos.x += Math.sin(t * 61) * shake; a.pos.y += Math.sin(t * 47) * shake;
      return { pos: a.pos, aim: a.aim, fov: f.fov, tallFov: f.tallFov, focus: 0, far: k };
    }
    const c = chaseCam();
    { // a snap's frame is let go of gently, whatever comes next
      // eases to the block before its wave, holds, and lets go after
      const n = s.snap;
      if (n) {
        // a block taken while the last one's frame is still being let go: on from there, never back to the chase first
        if (s.shot?.n !== n) s.from = s.shot && { pos: s.shot.pos.clone(), aim: s.shot.aim.clone(), k: s.shot.now ?? s.shot.k ?? 0 };
        const f = frameCam(n, aspect), e = ease((s.t - n.t0) / n.lead), from = s.from;
        s.shot = { pos: from ? from.pos.clone().lerp(f.pos, e) : f.pos, aim: from ? from.aim.clone().lerp(f.aim, e) : f.aim, k: from ? from.k + (1 - from.k) * e : e, n, at: s.t };
      }
      if (s.shot) {
        const k = n ? s.shot.k : (s.shot.k ?? 1) * (1 - ease((s.t - s.shot.at) / 0.8));
        s.shot.now = k;
        c.pos.lerp(s.shot.pos, k); c.aim.lerp(s.shot.aim, k); c.far = k;
        if (!n && k <= 0) s.shot = null;
      }
    }
    if (s.phase === 'drive') return c;
    // straight up and straight down, turning slowly
    const e = t - s.ending, k = ease(e / 2.6);
    const [pu, pv] = s.patch.at;
    const spin = s.camYaw + Math.max(0, e - 0.4) * 0.09;
    const aim = c.aim.clone().lerp(world(pu, pv, 0), k);
    const fx = Math.sin(spin), fy = Math.cos(spin);
    const back = (1 - k) * 60 + 0.5, height = 100 + (470 - 100) * k;
    return { pos: new THREE.Vector3(aim.x - fx * back, height, aim.z + fy * back), aim, fov: c.fov, tallFov: c.tallFov, focus: 0, top: k };
  }

  const stats = () => (!s.phase ? { phase: '', waves: 0 } : { waveAt: s.waveAt, snapping: !!s.snap, block: s.waveId, chunks: slabs.total(), yaw: +s.yaw.toFixed(2), cam: +s.camYaw.toFixed(2), phase: s.phase, melted: +(melted / total).toFixed(3), waves: s.waves, waveN: s.waveN, blocks: blocks.length, u: +s.u.toFixed(1), v: +s.v.toFixed(1), du: +s.du.toFixed(1), dv: +s.dv.toFixed(1), slabs: slabs.gone() });
  const list = () => blocks.map((b, id) => {
    let u = 0, v = 0;
    for (const k of b.cells) { u += uOf(k % MW); v += vOf((k / MW) | 0); }
    return { id, u: u / b.cells.length, v: v / b.cells.length, n: b.cells.length, done: b.done, snapped: b.wave >= 0 };
  }).filter((b) => blocks[b.id].built);
  // which way to push the stick to head for a point, for driving it from a script
  const toward = (u, v) => { const d = Math.atan2(u - s.u, v - s.v) - (s.held ? s.held.cam : s.camYaw); return [Math.sin(d), Math.cos(d)]; };
  return { s, meltedAt, start, reset, update, pose, camera, stats, endNow: startEnding, corner, origin, list, toward };
}
