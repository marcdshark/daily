// Writes what the map and Overture know into the two places that ship with the page: only the matched facts,
// never an outline changed.
//   node tools/ship-facts.mjs
import { readFileSync, writeFileSync } from 'fs';
import { fetchPlace } from '../src/tiles.js';
import { fetchFacts } from '../src/overture.js';
import { matchFacts } from '../src/facts.js';
for (const [name, cc] of [['baker', 'gb'], ['levittown', 'us']]) {
  const file = `public/data/${name}.json`, data = JSON.parse(readFileSync(file));
  const outlines = JSON.stringify(data.buildings.map((b) => b.rings));
  // the tiles' own colour, carried over to the outline it came with
  const fresh = await fetchPlace(data.lat, data.lon);
  const colour = new Map(fresh.buildings.filter((b) => b.x?.c).map((b) => [String(b.rings[0][0].map(Math.round)), b.x.c]));
  for (const b of data.buildings) {
    delete b.x;
    const c = colour.get(String(b.rings[0][0].map(Math.round)));
    if (c) b.x = { c };
  }
  const n = matchFacts(data.buildings, await fetchFacts(data.lat, data.lon, AbortSignal.timeout(60000)));
  if (JSON.stringify(data.buildings.map((b) => b.rings)) !== outlines) throw new Error('outlines moved');
  data.cc = cc;
  writeFileSync(file, JSON.stringify(data));
  console.log(name, data.buildings.length, 'outlines,', n, 'with Overture facts,', data.buildings.filter((b) => b.x?.c).length, 'with a tile colour,', (JSON.stringify(data).length / 1024).toFixed(0), 'KB');
}
