// The 13.6 s clip from the real page on Baker Street, in capture mode.
//   node tools/clip.mjs survey            step one scripted run to its finish and write down what happens
//   node tools/clip.mjs frames <fps>      render the clip's frames: 2 for the check, 30 for the final
//   node tools/clip.mjs track             the sound, from the same run's events
// Everything goes to ../clip/.
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync, readFileSync, copyFileSync } from 'fs';
import { execFileSync, spawnSync } from 'child_process';
const OUT = '../clip', SIM = 30, URL_ = 'http://localhost:5198/?capture';
const [cmd = 'frames', arg = '2'] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errs = [];
async function open(query, size = 2, height = 675) {
  // a phone's screen, so the page words itself for one: 540x675 doubled is 1080x1350, quadrupled 2160x2700
  const c = await b.newContext({ viewport: { width: 540, height }, deviceScaleFactor: size, hasTouch: true, isMobile: true });
  const p = await c.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL_ + query);
  await p.waitForFunction('window.__ready', null, { timeout: 90000 });
  await p.addScriptTag({ path: new URL('pilot.js', import.meta.url).pathname });
  return p;
}

// ---------------- the two takes, stepped at 30 a second
const LONG = 407 / 30; // the whole clip, seconds: 407 frames
const T0 = 2, ENTER = T0 + 1.5, STREET = ENTER + 2, SHADE = STREET + 2.3; // the window leaves at 3.7 s, where the entrance starts
const ADDRESS = '221B BAKER STREET';
// the front door: empty snow, the address typed into the field, Enter, the drop, the window, the shadow
const front = (p, to) => p.evaluate(async ([to, K]) => {
  const W = (window.__take ||= { f: 0, done: {} });
  const input = document.getElementById('address');
  const once = (name, t, at, fn) => { if (t >= at && !W.done[name]) { W.done[name] = true; fn(); } };
  const type = (s) => { input.value = s; input.dispatchEvent(new Event('input', { bubbles: true })); };
  for (; W.f <= to; W.f++) {
    const t = W.f / 30;
    window.__frame(t);
    once('clear', t, K.T0 - 0.1, () => { input.focus(); type(''); });
    // letters land two to a beat at first, then faster
    [...K.ADDRESS].forEach((ch, i) => { const at = K.T0 + 0.25 + 0.6 * Math.pow(i / (K.ADDRESS.length - 1), 0.7); if (ch !== ' ') once('k' + i, t, at, () => type(K.ADDRESS.slice(0, i + 1))); });
    once('enter', t, K.ENTER, () => window.__key('Enter'));
    once('street', t, K.STREET, () => window.__key('x'));
    once('shade', t, K.SHADE, () => window.__key('x'));
    await 0; // the page's own promises get to run between frames
  }
}, [to, { T0, ENTER, STREET, SHADE, ADDRESS }]);
// the run: Up pressed at 4.4 s and held, straight down Baker Street
const run = (p, to) => p.evaluate((to) => {
  const W = (window.__take ||= { f: 0, log: [] });
  for (; W.f <= to; W.f++) {
    const t = W.f / 30;
    window.__frame(t);
    const s = window.__run(), at = window.__state();
    if (s.phase === 'ready' && t >= 4.4) window.__drive(0, 1);
    const x = window.__sfx();
    W.log.push([x.level, x.phase, x.waves, x.waveAt, +at.u.toFixed(1), +at.v.toFixed(1), at.escape ? 1 : 0]);
  }
}, to);

if (cmd === 'survey') {
  const p = await open('&view=run');
  await run(p, 19 * SIM);
  const log = await p.evaluate(() => window.__take.log);
  const waves = [...new Map(log.filter((l) => l[2]).map((l) => [l[2], l[3]])).values()];
  const survey = { waves, levels: log.map((l) => +l[0].toFixed(3)), path: log.map((l) => [l[4], l[5], l[6]]) };
  writeFileSync(`${OUT}/run.json`, JSON.stringify(survey));
  console.log(JSON.stringify({ waves, escapes: log.filter((l) => l[6]).length, end: log.at(-1).slice(4, 6) }));
}

// ---------------- the clip, as stretches of the takes
function cuts() {
  const r = JSON.parse(readFileSync(`${OUT}/run.json`));
  // [clip from, clip to, take, take time at the start, punch]
  return { r, list: [
    [0, 0.5, 'front', T0 + 1.0],
    [0.5, 1.1, 'front', ENTER],
    // the window, until the dryer's shadow has all but covered it
    [1.1, 3.7, 'front', STREET + 0.5],
    // the entrance. tall: rendered on a phone's tall screen, which is what it is framed for, and cut to 4:5 from this row down
    [3.7, 5.5, 'run', 0.1, { tall: 420 }],
    // the wedge-shaped terrace goes. punch: where the middle of the window is (share of the frame) and how much closer
    [165 / 30, 227 / 30, 'run', 165 / 30, { x: [0.44, 0.44], y: [0.45, 0.45], z: [1.36, 1.412] }],
    // each of the rest runs only while the game's own camera rests on its block: take times are whole frames
    [227 / 30, 265 / 30, 'run', 310 / 30, { x: [0.58, 0.58], y: [0.48, 0.48], z: [1.17, 1.195] }],
    [265 / 30, 301 / 30, 'run', 374 / 30],
    // the red block with its two green courtyards, by the crossroads
    [301 / 30, 339 / 30, 'run', 432 / 30],
    // and the next one along, as the plough passes v -200
    [339 / 30, 377 / 30, 'run', 494 / 30],
    [377 / 30, LONG, 'front', T0],
  ] };
}
const at = (list, t) => list.find((c) => t >= c[0] - 1e-6 && t < c[1] - 1e-6);

if (cmd === 'frames') {
  // `frames 30 drive`: only the driving shots, to look at every frame of them, and where the plough is in each
  const only = process.argv[4] === 'drive', flash = process.argv[4] === 'flash', check = process.argv[4] === 'check', where = {};
  const fps = +arg, { list } = cuts();
  const dir = `${OUT}/f${fps}${only ? 'drive' : flash ? 'flash' : check ? 'check' : ''}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(`${dir}/raw`, { recursive: true });
  const wanted = Array.from({ length: Math.round(LONG * fps) }, (_, n) => {
    const t = n / fps, c = at(list, t);
    return { n, t, c, f: Math.round((c[3] + t - c[0]) * SIM), k: (t - c[0]) / (c[1] - c[0]) };
  }).filter((w) => (!only || (w.t >= 5.5 - 1e-6 && w.t < 377 / 30 - 1e-6)) && (!flash || (w.n >= 25 && w.n <= 27)) && (!check || (w.n >= 86 && w.n <= 116) || w.n <= 3 || w.n >= 403));
  const file = (n) => `${dir}/f${String(n).padStart(4, '0')}.png`;
  // the credit, as the page words and sets it, to lay back on the cropped shots
  {
    const p = await open('&view=run');
    await p.addStyleTag({ content: 'html,body{background:transparent!important}canvas,#still,#hint,#door,#note,#map,#finish{display:none!important}' });
    await p.screenshot({ path: `${dir}/credit.png`, omitBackground: true });
    await p.context().close();
  }
  const kind = (c) => (!c[4] ? 'full' : c[4].tall ? 'tall' : 'punched');
  for (const [take, how] of [['front', 'full'], ['run', 'tall'], ['run', 'full'], ['run', 'punched']]) {
    const these = wanted.filter((w) => w.c[2] === take && kind(w.c) === how).sort((a, b) => a.f - b.f);
    if (!these.length) continue;
    const p = await open(take === 'run' ? '&view=run' : '', how === 'punched' ? 4 : 2, how === 'tall' ? 960 : 675);
    // the page's own credit would be cut through by the crop: it is laid back on afterwards
    if (how !== 'full') await p.addStyleTag({ content: '#credit{visibility:hidden}' });
    for (const w of these) {
      await (take === 'run' ? run : front)(p, w.f);
      const out = how === 'full' ? file(w.n) : `${dir}/raw/${String(w.n).padStart(4, '0')}.png`;
      await p.screenshot({ path: out, timeout: 180000 });
      if (only) where[w.n] = await p.evaluate(() => { const s = window.__state(); return window.__screen(s.u, 0.2, s.v); }).then(([x, y]) => [x * 1080, y * 1350]);
      if (how === 'full') continue;
      const P = w.c[4];
      let crop = `crop=1080:1350:0:${P.tall}`;
      if (how === 'punched') {
        const mix = (a) => a[0] + (a[1] - a[0]) * w.k;
        const cw = Math.round(2160 / mix(P.z) / 2) * 2, ch = Math.round((cw * 5) / 4 / 2) * 2;
        const x = Math.max(0, Math.min(2160 - cw, Math.round(2160 * mix(P.x) - cw / 2))), y = Math.max(0, Math.min(2700 - ch, Math.round(2700 * mix(P.y) - ch / 2)));
        crop = `crop=${cw}:${ch}:${x}:${y},scale=1080:1350:flags=lanczos`;
        if (only) where[w.n] = [((where[w.n][0] * 2 - x) / cw) * 1080, ((where[w.n][1] * 2 - y) / ch) * 1350];
      }
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', out, '-i', `${dir}/credit.png`, '-filter_complex', `[0]${crop}[a];[a][1]overlay,format=rgb24`, '-frames:v', '1', file(w.n)]);
      rmSync(out); // the disk is small: a raw frame goes as soon as its finished one is written
    }
    await p.context().close();
    console.log(take, how, these.length, 'frames');
  }
  if (only) {
    writeFileSync(`${dir}/plough.json`, JSON.stringify(where));
    mkdirSync(`${dir}/close`);
    wanted.forEach((w, i) => {
      const [x, y] = where[w.n].map(Math.round);
      execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', '-i', file(w.n), '-vf', `pad=1480:1750:200:200:black,crop=280:280:${Math.max(0, x + 60)}:${Math.max(0, y + 60)},scale=200:200`, `${dir}/close/${String(i).padStart(4, '0')}.png`]);
    });
    execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', '-framerate', '1', '-i', `${dir}/close/%04d.png`, '-vf', 'tile=10x9:padding=4:color=white', `${OUT}/plough-%d.png`]);
    const xs = Object.values(where);
    console.log('plough', xs.length, 'frames; x', Math.round(Math.min(...xs.map((p) => p[0]))), Math.round(Math.max(...xs.map((p) => p[0]))), 'y', Math.round(Math.min(...xs.map((p) => p[1]))), Math.round(Math.max(...xs.map((p) => p[1]))));
    await b.close();
    process.exit(0);
  }
  // the powder flashes one letter dark for a frame at 0.87 s: that frame is the two beside it
  if (fps === 30 && !check) execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', '-i', file(25), '-i', file(27), '-filter_complex', 'blend=all_mode=average,format=rgb24', '-frames:v', '1', file(26)]);
  if (flash) { execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', '-i', file(25), '-i', file(26), '-i', file(27), '-filter_complex', 'hstack=3', '-frames:v', '1', `${dir}/flash.png`]); await b.close(); process.exit(0); }
  // on frame 0 the flag is mid-hop, all but behind a roof, and frame 0 is the picture shown before the video plays:
  // it holds the loop's last frame, the one just before it, with the flag open
  if (fps === 30 && !only && !flash) copyFileSync(file(Math.round(LONG * fps) - 1), file(0));
  if (check) { console.log('errors:', errs.length ? errs.slice(0, 3) : 'none'); await b.close(); process.exit(0); }
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '1', '-i', `${dir}/f%04d.png`, '-vf', `${fps > 2 ? `select=not(mod(n\\,${fps / 2})),` : ''}scale=360:450,tile=6x5:padding=8:color=black`, '-frames:v', '1', `${OUT}/sheet.png`]);
}

if (cmd === 'track') {
  const { r, list } = cuts();
  const levels = [], whumps = [];
  for (let n = 0; n < Math.round(LONG * SIM); n++) {
    const t = n / SIM, c = at(list, t);
    // the roar ends with the last patch
    levels.push([t, c[2] === 'run' ? r.levels[Math.round((c[3] + t - c[0]) * SIM)] ?? 0 : 0]);
  }
  for (const c of list) if (c[2] === 'run') for (const w of r.waves) if (w >= c[3] && w < c[3] + c[1] - c[0]) whumps.push(+(c[0] + w - c[3]).toFixed(3));
  whumps.unshift(1.0); // the snow coming down
  // wind until the coil lights, and again over the empty front door, where the loop begins
  const winds = [[0, 1], [5.3, 0], [377 / 30, 1]]; // the coil lights at 5.3
  const p = await open('');
  const raw = `${OUT}/track-raw.wav`, out = `${OUT}/track.wav`;
  writeFileSync(raw, Buffer.from(await p.evaluate(([l, w, v, s]) => window.__track(s, l, w, v), [levels, whumps, winds, LONG]), 'base64'));
  const measure = (f) => {
    const log = spawnSync('ffmpeg', ['-nostdin', '-i', f, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
    const last = (re) => +[...log.matchAll(re)].at(-1)[1];
    return { lufs: last(/I:\s+(-?[\d.]+) LUFS/g), peak: last(/Peak:\s+(-?[\d.]+) dBFS/g) };
  };
  // up to -14 LUFS; a limiter holds the whumps under -1 dB true peak
  const was = measure(raw), gain = -13.9 - was.lufs;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', raw, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.83:attack=2:release=60:level=disabled,afade=t=out:st=${(LONG - 0.15).toFixed(3)}:d=0.15`, '-ar', '48000', '-c:a', 'pcm_s16le', out]);
  console.log('gain', gain.toFixed(2), 'dB; now', JSON.stringify(measure(out)));
  console.log('whumps at', whumps);
}
console.log('errors:', errs.length ? [...new Set(errs)].slice(0, 3) : 'none');
await b.close();
