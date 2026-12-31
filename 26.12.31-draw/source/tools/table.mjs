import fs from 'node:fs';
import { judge } from '../site/core.js';
const dir = new URL('..', import.meta.url).pathname;
const data = JSON.parse(fs.readFileSync(dir + 'sheet/data.json'));
const d = JSON.parse(fs.readFileSync(dir + 'sheet/drawings.json'));
const res = {};
for (const [id, s] of Object.entries(d)) {
  const t = performance.now(), r = judge(s.points.map(p => [p[0], p[1]]), data[s.country]);
  res[id] = { score: r.score, text: r.text, missed: +r.shares.missed.toFixed(3), added: +r.shares.added.toFixed(3), iou: +r.iou.toFixed(3), ms: Math.round(performance.now() - t) };
}
console.table(res);
