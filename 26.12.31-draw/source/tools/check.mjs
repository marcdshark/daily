// Live page by mouse and touch, the slip rule, no scroll; a filmstrip of each stored take.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { serve, browser } from './shoot.mjs';
const root = new URL('..', import.meta.url).pathname;
const server = await serve(), b = await browser(), url = `http://127.0.0.1:${server.address().port}/`;
const errors = [];
const open = async (opts, query = '') => {
  const ctx = await b.newContext(opts), page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && !m.text().includes('404') && errors.push(m.text())); // the static server has no /api
  await page.goto(url + query); await page.waitForFunction(() => window.__ready); await page.waitForTimeout(600);
  return page;
};
const stored = p => p.evaluate(() => JSON.parse(localStorage.getItem('strokes') || '[]'));
const take = JSON.parse(fs.readFileSync(root + 'site/strokes/it-misses.json'));
const toScreen = async page => { const l = await page.evaluate(() => Object.fromEntries(['--top', '--left', '--u'].map(v => [v, parseFloat(document.documentElement.style.getPropertyValue(v))]))); return ([x, y]) => [l['--left'] + x * l['--u'], l['--top'] + y * l['--u']]; };

const mouse = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }, '?c=IT');
const screen = await toScreen(mouse);
await mouse.mouse.move(100, 400); await mouse.mouse.down(); await mouse.mouse.move(108, 405); await mouse.mouse.up();
console.log('slip stored:', (await stored(mouse)).length);
await mouse.mouse.move(...screen(take.points[0])); await mouse.mouse.down();
for (const p of take.points.filter((_, i) => i % 3 === 0)) await mouse.mouse.move(...screen(p));
await mouse.screenshot({ path: root + 'sheet/live-mouse-drawing.png' });
await mouse.mouse.up(); await mouse.waitForTimeout(4600);
await mouse.screenshot({ path: root + 'sheet/live-mouse.png' });
const s = await stored(mouse);
console.log('stored:', s.length, s[0].country, s[0].points.length, 'points, last t', s[0].points.at(-1)[2], 'ms');
await mouse.goto(url + '?replay=last&manual=1'); await mouse.waitForFunction(() => window.__ready);
console.log('replay last lift at', await mouse.evaluate(() => window.__end));

const phone = await open({ viewport: { width: 390, height: 750 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, '?c=IT');
const cdp = await phone.context().newCDPSession(phone);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
await touch('touchStart', [[195, 150]]); for (let y = 160; y < 700; y += 20) await touch('touchMove', [[195, y]]); await touch('touchEnd', []);
console.log('down-stroke: scrollY', await phone.evaluate(() => scrollY), 'stored', (await stored(phone)).length, '(a straight line is a slip)');
await phone.evaluate(() => { window.__gaps = []; let last = performance.now(); (function t(n) { window.__gaps.push(n - last); last = n; requestAnimationFrame(t); })(last); });
const sc = await toScreen(phone);
await touch('touchStart', [sc(take.points[0])]);
for (const p of take.points.filter((_, i) => i % 3 === 0)) await touch('touchMove', [sc(p)]);
const pct = () => phone.evaluate(() => { const g = window.__gaps.splice(0).sort((a, b) => a - b); return { frames: g.length, median: Math.round(g[g.length >> 1]), p95: Math.round(g[Math.floor(g.length * 0.95)]), worst: Math.round(g.at(-1)) }; });
console.log('drawing at 4x throttle, frame gaps ms', await pct());
await touch('touchEnd', []); await phone.waitForTimeout(4600);
console.log('reveal at 4x throttle, frame gaps ms', await pct());
await phone.screenshot({ path: root + 'sheet/live-touch.png' });
console.log('touch stored:', (await stored(phone)).length, 'scrollWidth', await phone.evaluate(() => document.documentElement.scrollWidth));

const film = await open({ viewport: { width: 390, height: 488 }, deviceScaleFactor: 1 });
for (const id of ['it-misses', 'it-adds', 'it-close']) {
  await film.goto(`${url}?replay=${id}&manual=1`); await film.waitForFunction(() => window.__ready);
  const end = await film.evaluate(() => window.__marks.lift);
  const times = [end - 1500, end - 40, end + 400, end + 900, end + 1500, end + 1850, end + 2350, end + 2900, end + 3900, end + 5000];
  const tmp = `${root}sheet/tmp`; fs.mkdirSync(tmp, { recursive: true });
  for (let i = 0; i < times.length; i++) { await film.evaluate(t => window.__seek(t), times[i]); await film.screenshot({ path: `${tmp}/${i}.png` }); }
  execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', '-pattern_type', 'glob', '-i', `${tmp}/*.png`, '-vf', 'tile=5x2:padding=8:color=black', '-frames:v', '1', `${root}sheet/film-${id}.png`]);
  fs.rmSync(tmp, { recursive: true });
}
// same instant twice = same pixels
await film.evaluate(t => window.__seek(t), 6000); await film.waitForTimeout(100); const one = await film.screenshot();
await film.evaluate(t => window.__seek(t), 12000); await film.evaluate(t => window.__seek(t), 6000); await film.waitForTimeout(100); const two = await film.screenshot();
console.log('deterministic:', one.equals(two));
console.log('errors:', errors);
await b.close(); server.close();
