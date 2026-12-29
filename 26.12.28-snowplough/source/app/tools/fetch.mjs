// Fetch OpenFreeMap z14 tiles around a point and write local metres JSON (x east, y north).
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader as Pbf } from 'pbf';
import fs from 'fs';
import { execFileSync } from 'child_process';
// curl, because node's fetch stalls on this Mac
const get = (u) => execFileSync('curl', ['-sf', '-m', '30', '--compressed', u], { maxBuffer: 1 << 26 });
const places = { baker: [51.52376, -0.15846], levittown: [40.7259, -73.5143] };
const tj = JSON.parse(get('https://tiles.openfreemap.org/planet'));
for (const [name, [lat, lon]] of Object.entries(places)) {
  const Z = 14, n = 2 ** Z, R = 420;
  const tx = (l) => ((l + 180) / 360) * n, ty = (a) => ((1 - Math.asinh(Math.tan((a * Math.PI) / 180)) / Math.PI) / 2) * n;
  const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110574;
  const d = R / ky, dl = R / kx;
  const out = { lat, lon, buildings: [], roads: [], names: [], water: [], parks: [] };
  for (let X = Math.floor(tx(lon - dl)); X <= Math.floor(tx(lon + dl)); X++)
    for (let Y = Math.floor(ty(lat + d)); Y <= Math.floor(ty(lat - d)); Y++) {
      const vt = new VectorTile(new Pbf(new Uint8Array(get(tj.tiles[0].replace('{z}', Z).replace('{x}', X).replace('{y}', Y)))));
      const local = (ext, p) => {
        const lo = ((X + p.x / ext) / n) * 360 - 180;
        const la = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (Y + p.y / ext)) / n))) * 180) / Math.PI;
        return [+((lo - lon) * kx).toFixed(2), +((la - lat) * ky).toFixed(2)];
      };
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
                if (!geom[ri].some(([x, y]) => Math.hypot(x, y) < R)) { cur = null; return; }
                cur = null;
                // the tile that holds the middle owns it, so buffers don't double up
                if (cx >= 0 && cx < L.extent && cy >= 0 && cy < L.extent) out.buildings.push((cur = { h: p.render_height ?? 5, rings: [geom[ri]] }));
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
    }
  fs.writeFileSync(`public/data/${name}.json`, JSON.stringify(out));
  console.log(name, Object.entries(out).filter(([, v]) => Array.isArray(v)).map(([k, v]) => k + ':' + v.length).join(' '), fs.statSync(`public/data/${name}.json`).size);
}
