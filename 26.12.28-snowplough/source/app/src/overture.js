// Overture's buildings, read by range requests from its public PMTiles file: only the facts, matched later to
// the map's own outlines. No key, no referrer. A late or failed answer is simply done without.
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader as Pbf } from 'pbf';
import { mercX, mercY, lonOf, latOf } from './tiles.js';

const Z = 14, R = 420;
const STAC = 'https://stac.overturemaps.org/catalog.json', TILES = 'https://tiles.overturemaps.org';

const unzip = async (bytes, kind) => (kind === 2 ? new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : bytes);

async function range(url, at, length, signal, meter) {
  const r = await fetch(url, { referrerPolicy: 'no-referrer', signal, headers: { Range: `bytes=${at}-${at + length - 1}` } });
  if (r.status !== 206) throw new Error('overture ' + r.status);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (meter) meter.bytes += bytes.length;
  return bytes;
}

function directory(bytes) {
  let at = 0;
  const next = () => { let n = 0, m = 1, b; do { b = bytes[at++]; n += (b & 127) * m; m *= 128; } while (b & 128); return n; };
  const list = Array.from({ length: next() }, () => ({}));
  let id = 0;
  for (const e of list) e.id = id += next();
  for (const e of list) e.run = next();
  for (const e of list) e.length = next();
  list.forEach((e, i) => { const v = next(); e.offset = v === 0 && i ? list[i - 1].offset + list[i - 1].length : v - 1; });
  return list;
}

// the tile's place along the Hilbert curve, after all the tiles of the zooms above it
export function tileId(z, x, y) {
  let id = (4 ** z - 1) / 3;
  for (let s = 2 ** (z - 1); s >= 1; s /= 2) {
    const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0;
    id += s * s * ((3 * rx) ^ ry);
    if (!ry) { if (rx) { x = s - 1 - x; y = s - 1 - y; } [x, y] = [y, x]; }
  }
  return id;
}

async function archive(signal, meter) {
  const catalog = await (await fetch(STAC, { referrerPolicy: 'no-referrer', signal })).json();
  const url = `${TILES}/${catalog.latest}/buildings.pmtiles`;
  const head = await range(url, 0, 16384, signal, meter), v = new DataView(head.buffer);
  const u64 = (i) => Number(v.getBigUint64(i, true));
  const inside = head[97], data = head[98], leaves = u64(40), body = u64(56);
  const root = directory(await unzip(head.slice(u64(8), u64(8) + u64(16)), inside));
  const find = (list, id) => { let lo = 0, hi = list.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m].id <= id) lo = m + 1; else hi = m - 1; } return list[hi]; };
  return async (z, x, y, signal, meter) => {
    const id = tileId(z, x, y);
    let e = find(root, id);
    for (let depth = 0; e && e.run === 0 && depth < 3; depth++) e = find(directory(await unzip(await range(url, leaves + e.offset, e.length, signal, meter), inside)), id);
    if (!e || !e.run || id >= e.id + e.run) return null;
    return new VectorTile(new Pbf(await unzip(await range(url, body + e.offset, e.length, signal, meter), data)));
  };
}

let opened = null;
// the file's catalog and header: the same for every address, so they can be read before one is confirmed
export function warm(meter) {
  if (!opened) {
    opened = archive(AbortSignal.timeout(8000), meter);
    opened.catch(() => (opened = null));
  }
  return opened;
}
// every Overture building within reach of a point, as local metres with the facts it has
export async function fetchFacts(lat, lon, signal, meter) {
  const read = await warm(meter);
  const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110574, d = R / ky, dl = R / kx;
  const wanted = [];
  for (let X = Math.floor(mercX(lon - dl, Z)); X <= Math.floor(mercX(lon + dl, Z)); X++)
    for (let Y = Math.floor(mercY(lat + d, Z)); Y <= Math.floor(mercY(lat - d, Z)); Y++) wanted.push([X, Y]);
  const out = [];
  await Promise.all(wanted.map(async ([X, Y]) => {
    const layer = (await read(Z, X, Y, signal, meter))?.layers.building;
    if (!layer) return;
    for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i), p = f.properties;
      const local = (q) => [(lonOf(X + q.x / layer.extent, Z) - lon) * kx, (latOf(Y + q.y / layer.extent, Z) - lat) * ky];
      const rings = f.loadGeometry().map((r) => r.map(local));
      if (!rings.some((r) => r.some(([x, y]) => Math.hypot(x, y) < R + 20))) continue;
      out.push({ rings, p });
    }
  }));
  return out;
}
