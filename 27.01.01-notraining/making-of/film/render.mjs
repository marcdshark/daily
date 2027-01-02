// node film/render.mjs sheet | preview | film     (film is the final render: after checkpoint 2)
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const root = new URL('..', import.meta.url).pathname, mode = process.argv[2] || 'sheet', FPS = 40, N = 12 * FPS;
// knob: the ON knob or box in each still; pill: what stays sharp; k: the scale that makes it at least 20% of the width
const STILLS = {
  x: { size: [1096, 870], knob: [928, 450], pill: [776, 368, 1010, 532], round: 24, k: 1.4 },
  linkedin: { size: [980, 612], knob: [865, 143], pill: [600, 73, 935, 213], round: 60, k: 1.3 },
  github: { size: [1176, 560], knob: [940, 139], pill: [751, 76, 1129, 202], round: 20, k: 1.4 },
};
const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
await p.goto('file://' + root + 'dist/index.html');
await p.evaluate(() => document.fonts.ready);
await p.addScriptTag({ content: `window.STILLS=${JSON.stringify(STILLS)};` });
await p.addScriptTag({ path: root + 'film/film.js' });
const frames = root + 'raw/frames'; fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames, { recursive: true });
const shoot = async (t, file, opts) => { await p.evaluate(t => seek(t), t); await p.screenshot({ path: file, ...opts }); };
const ff = a => execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', ...a]);
if (mode === 'check') {
  // type sizes in the 1080-wide frame, and one full-size frame of the hold
  await shoot(11, root + 'out/full-frame.png');
  console.log(await p.evaluate(() => { const s = new DOMMatrix(getComputedStyle(document.querySelector('#page')).transform).a, px = q => +(parseFloat(getComputedStyle(document.querySelector(q)).fontSize) * s).toFixed(1); return { scale: +s.toFixed(3), name: px('.row[data-id=mistral] h3, .row[data-id=mistral] .name'), sentence: px('.row[data-id=mistral] .text'), count: px('#count') }; }));
  // the first frame and the end of its push: nothing cut by the top edge
  for (const t of [0, .8]) { await p.evaluate(t => seek(t), t); console.log(t, await p.evaluate(() => { const r = q => { const b = document.querySelector(q).getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; }; const h1 = document.querySelector('h1'); return { title: r('h1'), subtitle: r('header p'), light: r('.row[data-id=x] .light') }; })); }
} else if (mode === 'sheet') {
  const ts = [0, .75, 1.45, 1.6, 2.9, 3.9, 4.4, 5.4, 6.25, 6.9, 7.25, 7.275, 7.6, 8.5, 10.0, 11.975];
  for (const [i, t] of ts.entries()) await shoot(t, `${frames}/${String(i).padStart(2, '0')}.png`);
  ff(['-framerate', '1', '-i', `${frames}/%02d.png`, '-vf', 'scale=360:-1,tile=8x2:padding=8:color=0x444444', '-frames:v', '1', root + 'out/film-sheet.png']);
} else {
  const preview = mode === 'preview';
  for (let i = 0; i < N; i++) await shoot(i / FPS, `${frames}/${String(i).padStart(3, '0')}.${preview ? 'jpg' : 'png'}`, preview ? { quality: 80 } : {});
  // sound: room tone to 10 s and one soft press on X's button; the last 2 s are silent
  const audio = "anoisesrc=color=brown:seed=7:amplitude=0.012:sample_rate=48000:duration=12,afade=t=out:st=9.8:d=0.2,volume=0:enable='gte(t,10)'[room];" +
    "aevalsrc='if(gte(t,1.4), 0.22*exp(-(t-1.4)*70)*sin(2*PI*190*(t-1.4)) + 0.05*exp(-(t-1.4)*300)*sin(2*PI*1700*(t-1.4)), 0)':s=48000:d=12[press];" +
    "[room][press]amix=inputs=2:normalize=0,aformat=channel_layouts=stereo[a]";
  ff(['-framerate', String(FPS), '-i', `${frames}/%03d.${preview ? 'jpg' : 'png'}`, '-filter_complex', audio, '-map', '0:v', '-map', '[a]', '-vf', preview ? 'scale=540:-2' : 'null',
    '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', preview ? '26' : '18', '-r', String(FPS), '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', root + `out/${preview ? 'preview' : 'video'}.mp4`]);
}
fs.rmSync(frames, { recursive: true, force: true });
await b.close();
