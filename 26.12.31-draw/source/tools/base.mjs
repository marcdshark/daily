// What the best circle scores against each outline, worked out once and stored with the outline.
import fs from 'node:fs';
import { circleBase } from '../site/core.js';
const root = new URL('..', import.meta.url).pathname;
const all = {};
for (const f of fs.readdirSync(root + 'site/c')) {
  const d = JSON.parse(fs.readFileSync(root + 'site/c/' + f));
  d.base = +circleBase(d.outline).toFixed(4);
  fs.writeFileSync(root + 'site/c/' + f, JSON.stringify(d));
  all[d.code] = { base: d.base, outline: d.outline };
}
fs.writeFileSync(root + 'worker/outlines.json', JSON.stringify(all));
const test = JSON.parse(fs.readFileSync(root + 'sheet/data.json'));
for (const c in test) test[c].base = all[c].base;
fs.writeFileSync(root + 'sheet/data.json', JSON.stringify(test));
console.log(Object.keys(all).length, 'outlines');
