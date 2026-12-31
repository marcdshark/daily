import fs from 'node:fs';
import { browser } from './shoot.mjs';
const root = new URL('..', import.meta.url).pathname;
const take = JSON.parse(fs.readFileSync(root + 'site/strokes/it-misses.json'));
const b = await browser(), errors = [];
for (const [w, h, name] of [[390, 844, 'crowd'], [375, 553, 'crowd-short']]) {
  const page = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })).newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/api/draw', r => r.fulfill({ body: '{}' }));
  await page.goto('http://localhost:8787/?c=IT'); await page.waitForFunction(() => window.__ready); await page.waitForTimeout(700);
  const l = await page.evaluate(() => ({ top: parseFloat(document.documentElement.style.getPropertyValue('--top')), left: parseFloat(document.documentElement.style.getPropertyValue('--left')), u: parseFloat(document.documentElement.style.getPropertyValue('--u')) }));
  const to = ([x, y]) => [l.left + x * l.u, l.top + y * l.u];
  await page.mouse.move(...to(take.points[0])); await page.mouse.down();
  for (const p of take.points.filter((_, i) => i % 3 === 0)) await page.mouse.move(...to(p));
  const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.mouse.up(); await page.waitForTimeout(3400);
  await page.evaluate(() => { window.__gaps = []; let last = performance.now(); (function t(n) { window.__gaps.push(n - last); last = n; requestAnimationFrame(t); })(last); });
  await page.waitForTimeout(3000);
  const g = await page.evaluate(() => window.__gaps.slice(1).sort((a, b) => a - b));
  console.log(name, 'crowd joining, 4x throttle: median', Math.round(g[g.length >> 1]), 'p95', Math.round(g[Math.floor(g.length * 0.95)]), 'worst', Math.round(g.at(-1)));
  await page.screenshot({ path: `${root}sheet/${name}.png` });
}
console.log('errors', errors);
await b.close();
