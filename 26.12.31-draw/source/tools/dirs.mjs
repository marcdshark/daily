// A missed north of Chile and a missed Scotland must both say "the top".
import fs from 'node:fs';
import { judge } from '../site/core.js';
const root = new URL('..', import.meta.url).pathname;
const data = JSON.parse(fs.readFileSync(root + 'sheet/data.json'));
for (const [c, cut] of [['CL', 0.28], ['GB', 0.36]]) {
  const o = data[c].outline, lim = Math.max(...o.map(p => p[1])) * cut;
  const drawn = o.map(([x, y]) => [300 + x * 0.6, 350 + Math.max(y, lim) * 0.6]);
  const r = judge(drawn, data[c]);
  console.log(c, r.score, r.text, r.text?.includes('the top.') ? 'ok' : 'WRONG');
}
