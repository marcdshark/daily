// Framing check, drawn live by mouse at 390x844: a low drawing, an oversized one, the Chile circle and square.
// Rows: just lifted, mid pull-back, finished. Also asserts everything on the sheet ends inside its area.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { serve, browser } from './shoot.mjs';
const root = new URL('..', import.meta.url).pathname;
const d = JSON.parse(fs.readFileSync(root + 'sheet/drawings.json'));
const it = d['it-misses'].points, mx = 540, my = 690;
const cases = [
  ['low', 'IT', it.map(([x, y, t]) => [x, y + 440, t])],
  ['oversized', 'IT', it.map(([x, y, t]) => [mx + (x - mx) * 1.4, 760 + (y - my) * 2.7, t])],
  ['chile-circle', 'CL', d['CL-circle'].points],
  ['chile-square', 'CL', d['CL-square'].points],
];
const server = await serve(), b = await browser(), url = `http://127.0.0.1:${server.address().port}/`;
const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
const tmp = root + 'sheet/tmp-f'; fs.mkdirSync(tmp, { recursive: true });
const sc = ([x, y]) => [x * 390 / 1080, 178 + y * 390 / 1080];
for (let c = 0; c < cases.length; c++) {
  const [name, country, pts] = cases[c];
  await page.goto(`${url}?c=${country}`); await page.waitForFunction(() => window.__ready);
  await page.mouse.move(...sc(pts[0])); await page.mouse.down();
  for (const p of pts.filter((_, i) => i % 2 === 0)) await page.mouse.move(...sc(p));
  await page.mouse.up();
  let was = 0;
  for (const [row, ms] of [[0, 250], [1, 800], [2, 4700]]) {
    await page.waitForTimeout(ms - was); was = ms;
    await page.screenshot({ path: `${tmp}/${row}${c}.png` });
  }
  const { v0, v1 } = await page.evaluate(() => window.__view);
  const { z, tx, ty, box: q, area: a } = v1;
  const edge = [q.x0 * z + tx - a[0], q.y0 * z + ty - a[1], a[2] - (q.x1 * z + tx), a[3] - (q.y1 * z + ty)].map(Math.round);
  console.log(name.padEnd(13), 'scale', z.toFixed(2), 'clear of edges (L T R B)', edge.join(' '), Math.min(...edge) >= 13 ? 'ok' : 'OUTSIDE', v0.z === 1 ? '' : 'v0 moved');
}
execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', '-pattern_type', 'glob', '-i', `${tmp}/*.png`, '-vf', 'tile=4x3:padding=10:color=red', '-frames:v', '1', `${root}sheet/check-framing.png`]);
fs.rmSync(tmp, { recursive: true });

// Replay of a stroke that ran outside the band: framed from the first frame.
await page.setViewportSize({ width: 390, height: 488 });
for (const [name, country, pts] of cases.slice(0, 2)) {
  await page.evaluate(([name, country, points]) => localStorage.setItem('strokes', JSON.stringify([{ id: name, country, points }])), [name, country, pts]);
  await page.goto(`${url}?replay=${name}&manual=1`); await page.waitForFunction(() => window.__ready);
  const { v0, v1 } = await page.evaluate(() => window.__view);
  const inside = pts.every(([x, y]) => { const X = x * v0.z + v0.tx, Y = y * v0.z + v0.ty; return X >= 0 && X <= 1080 && Y >= 0 && Y <= 1350; });
  console.log('replay', name, 'opening scale', v0.z.toFixed(2), 'final', v1.z.toFixed(2), 'whole stroke in from frame 1:', inside, 'never grows:', v1.z <= v0.z);
}
console.log('errors:', errors);
await b.close(); server.close();
