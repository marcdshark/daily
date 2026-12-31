// A real finger gives far more points than the scripted strokes: ~1500, pulled back a long way, at 4x CPU.
import fs from 'node:fs';
import { serve, browser } from './shoot.mjs';
const root = new URL('..', import.meta.url).pathname;
const src = JSON.parse(fs.readFileSync(root + 'sheet/drawings.json'))['CL-circle'].points;
const long = [];
for (let i = 1; i < src.length; i++) for (let j = 0; j < 8; j++) long.push(src[i - 1].map((v, k) => v + (src[i][k] - v) * j / 8));
const server = await serve(), b = await browser(), url = `http://127.0.0.1:${server.address().port}/`;
const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })).newPage();
await page.goto(url);
await page.evaluate(points => localStorage.setItem('strokes', JSON.stringify([{ id: 'long', country: 'CL', points }])), long);
await page.goto(url + '?replay=long&manual=1'); await page.waitForFunction(() => window.__ready);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const gaps = await page.evaluate(() => new Promise(done => {
  const lift = window.__marks.lift, out = [];
  let start, last;
  window.__seek(lift);
  requestAnimationFrame(function tick(now) {
    start ??= now; if (last) out.push(now - last); last = now;
    window.__seek(lift + now - start);
    now - start < 2000 ? requestAnimationFrame(tick) : done(out.sort((a, b) => a - b));
  });
}));
console.log(long.length, 'points; reveal frame gaps ms at 4x: median', Math.round(gaps[gaps.length >> 1]), 'p95', Math.round(gaps[Math.floor(gaps.length * 0.95)]), 'worst', Math.round(gaps.at(-1)));
await b.close(); server.close();
