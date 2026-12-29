// The maps painted from the data: road, shade and window glow, street names, thawed colour.
import * as THREE from 'three';
import { EXT, rand } from './common.js';
import { ROAD_WIDTH } from './place.js';

const W = EXT.u1 - EXT.u0, H = EXT.v1 - EXT.v0;
function sheet(px, fill = '#000') {
  const c = document.createElement('canvas');
  c.width = px; c.height = Math.round((px * H) / W);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = fill; g.fillRect(0, 0, c.width, c.height);
  const s = px / W;
  g.setTransform(s, 0, 0, -s, -EXT.u0 * s, EXT.v1 * s); // draw in (u,v) metres
  return { c, g, s };
}
const trace = (g, pts, close) => { pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); };
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };
const widthOf = (p, r) => (ROAD_WIDTH[r.c] || 5);

export const texture = tex;

// one blur over the whole sheet: a filter on every stroke repaints the sheet every time
function blurred(s, px) {
  const c = document.createElement('canvas');
  c.width = s.c.width; c.height = s.c.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.filter = `blur(${px}px)`;
  g.drawImage(s.c, 0, 0);
  return { c, g };
}

export function paintFields(place) {
  // roads (R), softened
  const road = sheet(1024);
  road.g.lineCap = road.g.lineJoin = 'round';
  road.g.strokeStyle = '#fff';
  const STREETS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'];
  for (const r of place.roads) if (STREETS.includes(r.c)) { road.g.lineWidth = widthOf(place, r); road.g.beginPath(); trace(road.g, r.line); road.g.stroke(); }
  // the road we look up has its full mapped width near the camera
  road.g.lineWidth = place.mainWidth; road.g.beginPath(); trace(road.g, [[0, -70], [0, 80]]); road.g.stroke();

  const every = sheet(1024);
  every.g.lineCap = every.g.lineJoin = 'round';
  every.g.strokeStyle = '#fff';
  for (const r of place.roads) { every.g.lineWidth = widthOf(place, r); every.g.beginPath(); trace(every.g, r.line); every.g.stroke(); }
  every.g.lineWidth = place.mainWidth; every.g.beginPath(); trace(every.g, [[0, -70], [0, 80]]); every.g.stroke();

  const walls = sheet(1024);
  walls.g.fillStyle = walls.g.strokeStyle = '#fff';
  walls.g.lineWidth = 2.5;
  for (const b of place.buildings) { walls.g.beginPath(); b.rings.forEach((r) => trace(walls.g, r, true)); walls.g.fill('evenodd'); walls.g.stroke(); }

  const read = (s) => s.g.getImageData(0, 0, s.c.width, s.c.height).data;
  const R = read(blurred(road, 1)), A = read(blurred(walls, 5)), B = read(blurred(every, 2));
  const pw = road.c.width, ph = road.c.height;
  const data = new Uint8Array(pw * ph * 4);
  for (let y = 0; y < ph; y++)
    for (let x = 0; x < pw; x++) {
      const i = ((ph - 1 - y) * pw + x) * 4, o = (y * pw + x) * 4; // texture rows run south to north
      data[o] = R[i]; data[o + 1] = A[i]; data[o + 2] = B[i]; data[o + 3] = 255;
    }
  const field = new THREE.DataTexture(data, pw, ph);
  field.magFilter = field.minFilter = THREE.LinearFilter;
  field.needsUpdate = true;
  const sample = (u, v, ch) => {
    const x = Math.max(0, Math.min(pw - 1.001, ((u - EXT.u0) / W) * pw - 0.5)), y = Math.max(0, Math.min(ph - 1.001, ((v - EXT.v0) / H) * ph - 0.5));
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
    const g = (i, j) => data[(j * pw + i) * 4 + ch] / 255;
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
  };

  // street names, pressed shallow
  // a sharper sheet over the middle, where names are close enough to read
  const names = { c: document.createElement('canvas') };
  names.c.width = names.c.height = 2048;
  names.g = names.c.getContext('2d', { willReadFrequently: true });
  names.g.fillStyle = '#000'; names.g.fillRect(0, 0, 2048, 2048);
  names.g.setTransform(6.4, 0, 0, -6.4, 160 * 6.4, 240 * 6.4);
  const placed = [];
  const ng = names.g;
  const near = (n) => Math.min(...n.line.map(([x, y]) => Math.hypot(x, y - 25)));
  for (const n of [...place.names].sort((a, b) => near(a) - near(b))) {
    if (!['primary', 'trunk', 'secondary', 'tertiary', 'minor'].includes(n.c)) continue;
    const label = n.n.toUpperCase();
    const size = Math.min(5.2, (ROAD_WIDTH[n.c] || 8) * 0.55), need = label.length * size * 0.44;
    // walk the whole line: the map cuts streets into short pieces
    const at = [0];
    for (let i = 1; i < n.line.length; i++) at.push(at[i - 1] + Math.hypot(n.line[i][0] - n.line[i - 1][0], n.line[i][1] - n.line[i - 1][1]));
    const point = (d) => {
      let i = 1;
      while (i < at.length - 1 && at[i] < d) i++;
      const t = (d - at[i - 1]) / (at[i] - at[i - 1] || 1);
      return [n.line[i - 1][0] + (n.line[i][0] - n.line[i - 1][0]) * t, n.line[i - 1][1] + (n.line[i][1] - n.line[i - 1][1]) * t];
    };
    for (let d = 0; d + need <= at[at.length - 1]; d += 6) {
      const [ax, ay] = point(d), [bx, by] = point(d + need);
      if (Math.hypot(bx - ax, by - ay) < need * 0.94) continue; // too bent here
      const mu = (ax + bx) / 2, mv = (ay + by) / 2;
      if (placed.some((p) => Math.hypot(p[0] - mu, p[1] - mv) < (p[2] === label ? 55 : 22))) continue;
      let a = Math.atan2(by - ay, bx - ax);
      // read left to right, or away from the camera: never upside down
      if (a > Math.PI / 2 + 0.2) a -= Math.PI;
      if (a < -Math.PI / 2 + 0.2) a += Math.PI;
      placed.push([mu, mv, label]);
      ng.save(); ng.translate(mu, mv); ng.rotate(a); ng.scale(1, -1);
      ng.font = `${size}px BarlowX`; ng.textAlign = 'center'; ng.textBaseline = 'middle'; ng.fillStyle = '#fff';
      ng.fillText(label, 0, 0);
      ng.restore();
    }
  }

  const soft = blurred(names, 1);

  // colour under the snow
  const col = sheet(2048, '#5FB548');
  const g = col.g, rnd = rand(7);
  for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() < 0.5 ? '#54A53F' : '#6CC255'; const u = EXT.u0 + rnd() * W, v = EXT.v0 + rnd() * H; g.beginPath(); g.ellipse(u, v, 3 + rnd() * 7, 3 + rnd() * 7, 0, 0, 7); g.fill(); }
  g.fillStyle = '#469a3a';
  for (const p of place.parks) { g.beginPath(); p.rings.forEach((r) => trace(g, r, true)); g.fill(); }
  g.fillStyle = '#3FA7C9';
  for (const p of place.water) { g.beginPath(); p.rings.forEach((r) => trace(g, r, true)); g.fill(); }
  g.lineCap = g.lineJoin = 'round';
  for (const [extra, color] of [[3.2, '#c9bfb2'], [0, '#4A4E57']])
    for (const r of place.roads) { if (r.c === 'path' && extra) continue; g.strokeStyle = r.c === 'path' ? '#b8a890' : color; g.lineWidth = widthOf(place, r) + extra; g.beginPath(); trace(g, r.line); g.stroke(); }
  g.strokeStyle = '#e9e4d6'; g.lineWidth = 0.3; g.setLineDash([3, 4]);
  for (const r of place.roads) if (['primary', 'trunk', 'secondary', 'tertiary', 'minor'].includes(r.c)) { g.beginPath(); trace(g, r.line); g.stroke(); }

  return { field, sample, labels: placed, names: tex(soft.c), colour: tex(col.c) };
}
