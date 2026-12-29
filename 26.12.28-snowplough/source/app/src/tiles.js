// OpenFreeMap vector tiles, and the data one place is built from. Nothing is stored; no referrer goes out.
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader as Pbf } from 'pbf';

export const quiet = (ms) => ({ referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(ms) });

let template = null;
const cache = new Map();
export function tile(z, x, y) {
  const key = `${z}/${x}/${y}`;
  if (!cache.has(key)) {
    const got = (async () => {
      template ||= (await (await fetch('https://tiles.openfreemap.org/planet', quiet(5000))).json()).tiles[0];
      const r = await fetch(template.replace('{z}', z).replace('{x}', x).replace('{y}', y), quiet(6000));
      if (!r.ok) throw new Error('tile ' + r.status);
      return new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer())));
    })();
    got.catch(() => cache.delete(key)); // a failed tile may be asked for again
    cache.set(key, got);
  }
  return cache.get(key);
}

export const mercX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
export const mercY = (lat, z) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z;
export const lonOf = (x, z) => (x / 2 ** z) * 360 - 180;
export const latOf = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

// everything within 420 m of a point, as local metres (x east, y north): the shape public/data/*.json has
export async function fetchPlace(lat, lon) {
  const Z = 14, R = 420;
  const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110574;
  const d = R / ky, dl = R / kx;
  const out = { lat, lon, buildings: [], roads: [], names: [], water: [], parks: [] };
  const wanted = [];
  for (let X = Math.floor(mercX(lon - dl, Z)); X <= Math.floor(mercX(lon + dl, Z)); X++)
    for (let Y = Math.floor(mercY(lat + d, Z)); Y <= Math.floor(mercY(lat - d, Z)); Y++) wanted.push([X, Y]);
  const tiles = await Promise.all(wanted.map(([X, Y]) => tile(Z, X, Y)));
  tiles.forEach((vt, t) => {
    const [X, Y] = wanted[t];
    const local = (ext, p) => [(lonOf(X + p.x / ext, Z) - lon) * kx, (latOf(Y + p.y / ext, Z) - lat) * ky];
    for (const [ln, key] of [['building', 'buildings'], ['transportation', 'roads'], ['transportation_name', 'names'], ['water', 'water'], ['landcover', 'parks'], ['park', 'parks']]) {
      const L = vt.layers[ln];
      if (!L) continue;
      for (let i = 0; i < L.length; i++) {
        const f = L.feature(i), p = f.properties;
        if (ln === 'landcover' && !['grass', 'wood'].includes(p.class)) continue;
        const raw = f.loadGeometry();
        const geom = raw.map((r) => r.map((q) => local(L.extent, q)));
        if (!geom.some((r) => r.some(([x, y]) => Math.hypot(x, y) < R))) continue;
        if (key === 'buildings') {
          // outer rings have positive area in tile space; holes follow their outer
          let cur = null;
          raw.forEach((r, ri) => {
            let a = 0, cx = 0, cy = 0;
            r.forEach((q, k) => { const s = r[(k + 1) % r.length]; a += q.x * s.y - s.x * q.y; cx += q.x / r.length; cy += q.y / r.length; });
            if (a > 0) {
              cur = null;
              if (!geom[ri].some(([x, y]) => Math.hypot(x, y) < R)) return;
              // the tile that holds the middle owns it, so buffers don't double up
              if (cx >= 0 && cx < L.extent && cy >= 0 && cy < L.extent) out.buildings.push((cur = { h: p.render_height ?? 5, rings: [geom[ri]], ...(p.colour && { x: { c: p.colour } }) }));
            } else if (cur) cur.rings.push(geom[ri]);
          });
        } else if (key === 'roads') {
          if (p.brunnel === 'tunnel' || ['rail', 'transit', 'ferry'].includes(p.class) || f.type !== 2) continue;
          for (const line of geom) if (line.some(([x, y]) => Math.hypot(x, y) < R)) out.roads.push({ c: p.class, line });
        } else if (key === 'names') {
          if (p.name && f.type === 2) for (const line of geom) out.names.push({ n: p['name:latin'] || p.name, c: p.class, line });
        } else if (f.type === 3) out[key].push({ rings: geom });
      }
    }
  });
  return out;
}
