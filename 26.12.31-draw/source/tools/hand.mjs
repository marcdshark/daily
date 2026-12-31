// Outline, flag and name of the likely countries, on one sheet, to look through by eye.
import fs from 'node:fs';
import { browser } from './shoot.mjs';
const root = new URL('..', import.meta.url).pathname;
const codes = (process.argv[2] || 'ES,IT,FR,GB,US,BR,DE,PT,MX,AR,CO,CL,NL,PL,SE,NO,DK,GR,TR,UA,RU,MA,EG,NG,ZA,IN,PK,CN,CA,AU').split(',');
const index = JSON.parse(fs.readFileSync(root + 'site/countries.json'));
const cells = codes.map(c => {
  const d = JSON.parse(fs.readFileSync(root + `site/c/${c}.json`)), e = index.find(x => x.code === c);
  const xs = d.outline.map(p => p[0]), ys = d.outline.map(p => p[1]), w = Math.max(...xs), h = Math.max(...ys), s = 270 / Math.max(w, h);
  return `<div><b>${e.flag} ${e.name}</b> <small>${e.note || ''} · Draw ${d.say}.</small><svg width="280" height="280"><path d="M${d.outline.map(([x, y]) => `${5 + x * s} ${5 + y * s}`).join('L')}Z" fill="#ddd" stroke="#111"/></svg></div>`;
});
const b = await browser(), page = await (await b.newContext({ viewport: { width: 1800, height: 320 * Math.ceil(codes.length / 6) } })).newPage();
await page.setContent(`<meta charset="utf-8"><body style="margin:0;display:grid;grid-template-columns:repeat(6,300px);grid-auto-rows:320px;font:16px sans-serif">${cells.join('')}</body>`);
await page.screenshot({ path: root + 'sheet/hand.png' });
await b.close();
