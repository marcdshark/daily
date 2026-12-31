// The replay of a stored stroke, frame by frame, at 2160x2700 and 60 fps.
//   node tools/render.mjs <id> --sheet            a contact sheet of the whole take (do this first)
//   node tools/render.mjs <id> --video out.mp4    the render (needs wrangler dev or the live site: --url)
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { browser } from './shoot.mjs';
const root = new URL('..', import.meta.url).pathname;
const args = process.argv.slice(2), id = args[0], opt = n => args.includes(n) ? args[args.indexOf(n) + 1] : null;
const url = opt('--url') || 'http://localhost:8787/';
const b = await browser();
// a phone-sized page, cropped to its 4:5 band: what a phone recording of the take is cropped to
const context = await b.newContext({ viewport: { width: 432, height: 900 }, deviceScaleFactor: 5 });
const stored = opt('--take'); // a take.json from outside the site (Marc's), never uploaded
if (stored) await context.addInitScript(t => localStorage.setItem('strokes', t), JSON.stringify([{ ...JSON.parse(fs.readFileSync(stored)), id }]));
const page = await context.newPage(), errors = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
await page.goto(`${url}?replay=${id}&manual=1`); await page.waitForFunction(() => window.__ready && window.__seek);
const { end, marks } = await page.evaluate(() => ({ end: window.__end, marks: window.__marks }));
const tmp = fs.mkdtempSync(root + 'sheet/tmp-r');
// two painted frames after the seek, or a screenshot can catch the one before
const seek = ms => page.evaluate(t => new Promise(r => { window.__seek(t); requestAnimationFrame(() => requestAnimationFrame(r)); }), ms);
const clip = await page.evaluate(() => ({ x: 0, y: parseFloat(document.documentElement.style.getPropertyValue('--top')), width: 432, height: 540 }));
const at = async (ms, file) => { await seek(ms); await page.screenshot({ path: file, type: 'jpeg', quality: 95, clip }); };
if (args.includes('--video')) {
  const frames = Math.ceil(end / 1000 * 60);
  for (let i = 0; i < frames; i++) await at(i * 1000 / 60, `${tmp}/${String(i).padStart(5, '0')}.jpg`);
  execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', '-framerate', '60', '-i', `${tmp}/%05d.jpg`, '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', opt('--video')]);
} else {
  const { tap, draw, lift, buttons, again } = marks;
  const times = [0, 500, tap + 60, tap + 250, tap + 700, (draw + lift) / 2, lift + 250, lift + 800, lift + 1500, lift + 2000, lift + 2500, buttons + 100, buttons + 900, again - 80, again + 900, end - 100];
  for (let i = 0; i < times.length; i++) await at(times[i], `${tmp}/${String(i).padStart(2, '0')}.jpg`);
  execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', '-pattern_type', 'glob', '-i', `${tmp}/*.jpg`, '-vf', 'scale=432:-1,tile=8x2:padding=8:color=black', '-frames:v', '1', `${root}sheet/replay-${id}.png`]);
  // the same instant twice, seen from either side, is the same picture (a few antialiased pixels may move by one level)
  const grab = async (t, f) => { await seek(t); await page.screenshot({ path: f, clip }); };
  for (const t of [500, tap + 250, lift + 2500]) {
    await grab(t, `${tmp}/a.png`); await seek(end - 100); await seek(0); await grab(t, `${tmp}/b.png`);
    const r = spawnSync('ffmpeg', ['-nostdin', '-i', `${tmp}/a.png`, '-i', `${tmp}/b.png`, '-lavfi', 'psnr', '-f', 'null', '-'], { encoding: 'utf8' });
    console.log('same at', Math.round(t), 'PSNR', r.stderr.match(/average:(\S+)/)?.[1]);
  }
  await at(lift + 2500, `${root}sheet/replay-${id}-full.jpg`);
}
fs.rmSync(tmp, { recursive: true });
console.log('take', (end / 1000).toFixed(2), 's', marks, 'errors:', errors);
await b.close();
