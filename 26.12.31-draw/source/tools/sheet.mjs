// The judging sheet: the page's own final frame for every test drawing, ranked by score within a country.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { serve, browser } from './shoot.mjs';
import { judge } from '../site/core.js';
const root = new URL('..', import.meta.url).pathname;
const data = JSON.parse(fs.readFileSync(root + 'sheet/data.json'));
const d = JSON.parse(fs.readFileSync(root + 'sheet/drawings.json'));
const server = await serve(), b = await browser();
const page = await b.newPage({ viewport: { width: 390, height: 488 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
const url = `http://127.0.0.1:${server.address().port}/`;
await page.goto(url);
for (const c of ['ES', 'IT', 'FR', 'CL', 'GB']) {
  const rows = Object.entries(d).filter(([, s]) => s.country === c)
    .map(([id, s]) => ({ id, s, score: judge(s.points.map(p => [p[0], p[1]]), data[c]).score }))
    .sort((a, z) => z.score - a.score);
  const tmp = `${root}sheet/tmp-${c}`;
  fs.mkdirSync(tmp, { recursive: true });
  for (let i = 0; i < rows.length; i++) {
    const { id, s } = rows[i];
    await page.evaluate(([id, s]) => localStorage.setItem('strokes', JSON.stringify([{ id, ...s }])), [id, s]);
    await page.goto(`${url}?replay=${id}&manual=1`);
    await page.waitForFunction(() => window.__ready);
    await page.evaluate(() => window.__seek(window.__end + 6000));
    await page.screenshot({ path: `${tmp}/${String(i).padStart(2, '0')}.png` });
  }
  const cols = 4;
  execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', '-pattern_type', 'glob', '-i', `${tmp}/*.png`, '-vf', `tile=${cols}x${Math.ceil(rows.length / cols)}:padding=8:color=black`, '-frames:v', '1', `${root}sheet/${c}.png`]);
  fs.rmSync(tmp, { recursive: true });
  console.log(c, rows.map(r => `${r.id.slice(c.length + 1)}=${r.score}`).join('  '));
}
console.log('errors:', errors);
await b.close(); server.close();
