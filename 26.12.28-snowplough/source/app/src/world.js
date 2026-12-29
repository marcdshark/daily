// Everything that stands on one place's ground, built from its map data and thrown away for the next.
import { makeRim } from './rim.js';
import { houseOf } from './style.js';
import * as THREE from 'three';
import { paintFields } from './fields.js';
import { makeGround, snowHeight } from './ground.js';
import { insideAny, makeBuildings, makeStreetThings, makePools } from './buildings.js';
import { WIDTH } from './letters.js';
import { chooseWall, makeSetpiece, EAVE } from './setpiece.js';
import { makeSpray } from './particles.js';
import { makeSlabs } from './slabs.js';
import { makeRun } from './run.js';

export function buildWorld({ place, meltData, melt, letters }) {
  // Levittown's name spills into its front yards; a visitor's street gives it only the room there is between
  // the walls, less a place for the flag, so no house stands in front of a letter
  let nameWidth = place.name === 'levittown' ? 22 : WIDTH;
  if (place.name === 'here') {
    let half = 13;
    for (let v = -12; v <= 44; v += 1.5) for (const side of [-1, 1]) for (let u = 2; u < half; u += 0.5) if (insideAny(place, side * u, v)) half = u;
    nameWidth = Math.max(7, Math.min(22, half * 2 - 3.5));
  }
  const halfFlat = nameWidth / 2 + 0.8;
  meltData.fill(0);
  melt.needsUpdate = true;
  const fields = paintFields(place);
  const hero = chooseWall(place, fields.sample);
  // its roof comes down to where a camera four metres off can see it
  if (hero) hero.top = snowHeight(fields.sample, hero.win[0] + hero.n[0] * 0.6, hero.win[1] + hero.n[1] * 0.6, halfFlat) + EAVE;
  const slabs = makeSlabs();
  const built = makeBuildings(place, fields.sample, halfFlat, hero, slabs);
  const ground = makeGround(fields, halfFlat, letters, place.pin);
  // no post or tree anywhere the close camera looks
  const sight = hero ? (u, v) => {
    const du = u - hero.cam[0], dv = v - hero.cam[1], along = du * hero.dir[0] + dv * hero.dir[1];
    return along > -3 && along < 50 && Math.abs(du * hero.dir[1] - dv * hero.dir[0]) < 6 + along * 0.7;
  } : undefined;
  const piece = hero ? makeSetpiece(hero, fields.sample, halfFlat) : null;
  built.pools = makePools(built.windows, fields.sample, halfFlat);
  const spray = makeSpray();
  const group = new THREE.Group();
  group.add(built.pools, ground, built.mesh, spray.points);
  group.add(makeRim(place.pin));
  if (piece) group.add(piece.group);

  // how high the dryer must ride to clear what stands at a point
  const roofs = new Map();
  for (const b of place.buildings) {
    const house = houseOf(b, place.cc), top = house.top + house.peak;
    const xs = b.rings[0].map((p) => p[0]), ys = b.rings[0].map((p) => p[1]);
    for (let x = Math.floor(Math.min(...xs) / 4); x <= Math.max(...xs) / 4; x++)
      for (let y = Math.floor(Math.min(...ys) / 4); y <= Math.max(...ys) / 4; y++) if (fields.sample(x * 4 + 2, y * 4 + 2, 1) > 0.5) roofs.set(x + ',' + y, top);
  }
  const run = makeRun({ place, sample: fields.sample, halfFlat, meltData, melt, slabs, spray, lift: (u, v) => roofs.get(Math.floor(u / 4) + ',' + Math.floor(v / 4)) ?? -99 });

  // and none between the camera and the plough coming in, where it starts away from the road up from the pin
  const clearOf = run.start.moved ? (u, v) => sight?.(u, v) || (Math.abs(u - run.start.at[0]) < 9 && v > run.start.at[1] - 24 && v < run.start.at[1] + 62) : sight;
  const things = makeStreetThings(place, fields.sample, halfFlat, clearOf, slabs);
  group.add(things);

  // is there a house between the eye and any of these points? Only then do buildings thin out
  const walls = new Map();
  for (const b of place.buildings) {
    const h = houseOf(b, place.cc), xs = b.rings[0].map((p) => p[0]), ys = b.rings[0].map((p) => p[1]);
    const one = { only: { buildings: [b] }, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), high: h.top + h.peak };
    for (let i = Math.floor(one.x0 / 24); i <= Math.floor(one.x1 / 24); i++) for (let j = Math.floor(one.y0 / 24); j <= Math.floor(one.y1 / 24); j++) {
      const key = `${i},${j}`;
      if (!walls.has(key)) walls.set(key, []);
      walls.get(key).push(one);
    }
  }
  const highest = Math.max(0, ...place.buildings.map((b) => { const h = houseOf(b, place.cc); return h.top + h.peak; }));
  const covers = (eye, points) => points.some((p) => {
    const dx = eye.x - p.x, dy = eye.y - p.y, dz = eye.z - p.z;
    // from the point towards the eye, a metre of ground at a time, until above every roof
    const end = Math.min(1, (highest - p.y) / (dy || 1)), steps = Math.ceil(Math.hypot(dx, dz) * end);
    for (let k = 0; k <= steps; k++) {
      const t = steps ? (k / steps) * end : 0, u = p.x + dx * t, v = -(p.z + dz * t), y = p.y + dy * t;
      if ((walls.get(`${Math.floor(u / 24)},${Math.floor(v / 24)}`) || []).some((w) => y < w.high && u >= w.x0 && u <= w.x1 && v >= w.y0 && v <= w.y1 && insideAny(w.only, u, v))) return true;
    }
    return false;
  });

  // the road nearest the pin, by name
  let roadName = '', nearest = 1e9;
  for (const n of place.names) {
    if (!['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'].includes(n.c)) continue;
    for (let i = 1; i < n.line.length; i++) {
      const [ax, ay] = n.line[i - 1], dx = n.line[i][0] - ax, dy = n.line[i][1] - ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(ax + dx * t, ay + dy * t);
      if (d < nearest) { nearest = d; roadName = n.n; }
    }
  }
  const inRoad = Math.abs(place.pin[0]) < nameWidth / 2 + 1;
  // where the flag stands for the pin: in the road where the pin is, else in the snow at the foot of the wall facing the road
  const stand = (() => {
    const [pu, pv] = place.pin;
    let u = pu;
    if (!inRoad) {
      const side = Math.sign(pu);
      let wall = 2;
      while (wall < Math.abs(pu) && !insideAny(place, side * wall, pv)) wall += 0.25;
      u = side * Math.min(Math.abs(pu), wall - 1.3);
    }
    return {
      pos: new THREE.Vector3(u, inRoad ? 0.4 : 0, -pv),
      scale: new THREE.Vector3(inRoad ? 0.5 : 0.85, inRoad ? 0.5 : 0.85, 1),
      face: !inRoad && pu < 0 ? -1 : 1, // the pennant flies away from the words
      ground: snowHeight(fields.sample, u, pv, halfFlat),
    };
  })();

  // the name is moved to where no house stands between it and the eye: along the road, the eye going with it,
  // and if that is not enough, to one side and a size down
  const slide = (() => {
    const low = inRoad ? place.pin[1] + 12 : -11, shift = inRoad ? 14 : 0;
    const deep = 16 * Math.min(3, Math.max(1, roadName.trim().split(/\s+/).length + (roadName.length > 11 ? 1 : 0)));
    // roof heights over the ground in question, a metre at a time, each worked out once when first looked at
    const near = place.buildings.filter((b) => Math.abs(b.cu) < 90 && b.cv > low - 110 && b.cv < low + deep + 100).map((b) => {
      const xs = b.rings[0].map((p) => p[0]), ys = b.rings[0].map((p) => p[1]), h = houseOf(b, place.cc);
      return { only: { buildings: [b] }, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), high: h.top + h.peak + 1.6 };
    });
    const seen = new Map();
    const roof = (u, v) => {
      const i = Math.round(u), j = Math.round(v), key = (i + 512) * 4096 + j + 2048;
      let y = seen.get(key);
      if (y === undefined) { y = -9; for (const b of near) if (i >= b.x0 && i <= b.x1 && j >= b.y0 && j <= b.y1 && insideAny(b.only, i, j)) { y = b.high; break; } seen.set(key, y); }
      return y;
    };
    const hidden = (dv, du, width) => {
      let n = 0;
      for (let i = 0; i < 13; i++) for (let j = 0; j < 7; j++) {
        const u = du + (i / 12 - 0.5) * width * 0.98, v = low + dv + 1 + (j / 6) * (deep - 3);
        // from the letter up to the eye, 33 m up and 50 m back from where it stands
        for (let k = 0; k <= 40; k++) { const t = (k / 40) * 0.6, y = -1 + 34 * t; if (roof(u * (1 - t), v + (shift + dv - 50 - v) * t) > y) { n++; break; } }
      }
      return n / 91;
    };
    let best = { dv: 0, du: 0, width: nameWidth }, share = hidden(0, 0, nameWidth);
    if (share < 0.04) return best;
    let score = share;
    for (const size of [1, 0.8, 0.65]) for (const du of [0, -3, 3, -6, 6]) for (let dv = -44; dv <= 44; dv += 4) {
      const flag = place.pin[1] - (shift + dv); // it has to stay in the picture
      if (flag < -20 || flag > 50) continue;
      // a little dearer for every metre moved and every size lost
      const h = hidden(dv, du, nameWidth * size), cost = h + Math.abs(dv) * 0.001 + Math.abs(du) * 0.006 + (1 - size) * 0.15;
      if (cost < score - 0.01) { score = cost; best = { dv, du, width: nameWidth * size }; }
    }
    return best;
  })();

  return {
    place, group, fields, hero, halfFlat, slabs, built, ground, things, piece, spray, run, roadName, inRoad, stand,
    // the name takes the address's place in the frame; past a pin in the road, the camera moves up with it
    streetShift: (inRoad ? 14 : 0) + slide.dv,
    streetName: { width: slide.width, u: slide.du, bottom: (inRoad ? place.pin[1] + 12 : -11) + slide.dv, anchored: true },
    slide, covers,
    // a place where the map holds no outlines
    bare: !place.buildings.some((b) => Math.hypot(b.cu, b.cv) < 170),
    dispose() {
      group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); o.userData.depth?.dispose(); });
      fields.field.dispose(); fields.names.dispose(); fields.colour.dispose(); slabs.uniform.value.dispose();
    },
  };
}
