// Records index.html (served from this folder: python3 -m http.server 8000) frame by frame from its ?t= clock: 942 frames at 60 fps = 15.7 s, muted.
import puppeteer from 'puppeteer-core';
import {spawn} from 'node:child_process';
const OUT = process.argv[2], FRAMES = 942;
const browser = await puppeteer.launch({executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--hide-scrollbars', '--window-size=1080,1350']});
const page = await browser.newPage(); await page.setViewport({width: 1080, height: 1350, deviceScaleFactor: 1});
await page.goto('http://localhost:8000/index.html?t=0', {waitUntil: 'networkidle0'});
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '60', '-i', '-', '-an', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '14', '-preset', 'slow', '-r', '60', '-fps_mode', 'cfr', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', OUT], {stdio: ['pipe', 'inherit', 'inherit']});
const t0 = Date.now();
for (let i = 0; i < FRAMES; i++) {
  await page.evaluate(t => window.__render(t), i / 60);
  const png = await page.screenshot({type: 'png', clip: {x: 0, y: 0, width: 1080, height: 1350}});
  if (!ff.stdin.write(png)) await new Promise(r => ff.stdin.once('drain', r));
  if (i % 120 === 0) console.log('frame', i, ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close(); console.log('done', ((Date.now() - t0) / 1000).toFixed(0) + 's');
