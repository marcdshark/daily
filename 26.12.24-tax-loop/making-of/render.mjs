// node render.mjs <still|clip|times=6,7,8> <out.png|out.mp4|dir>   : headless Chrome draws, ffmpeg encodes.
import http from 'node:http';
import { readFile, writeFile, mkdtemp, rm, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import os from 'node:os';
import path from 'node:path';
const here = import.meta.dirname, [job, out] = process.argv.slice(2);
const files = { '/loop.json': path.join(here, '../source/loop.json') };
const types = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.woff2': 'font/woff2' };
const ff = args => spawn('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1920x1080', ...args], { stdio: ['pipe', 'inherit', 'inherit'] });
let enc, count = 0;
const times = job.startsWith('times=') ? job.slice(6).split(',') : [];
if (job === 'clip') enc = ff(['-r', '60', '-i', '-', '-vf', 'vflip,scale=out_color_matrix=bt709', '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', out]);
if (times.length) await mkdir(out, { recursive: true });
let finish; const done = new Promise(r => finish = r);
const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  if (req.method === 'POST') {
    const chunks = []; for await (const c of req) chunks.push(c); const body = Buffer.concat(chunks);
    if (url === '/gpu') console.log('GPU:', body.toString());
    if (url === '/json') await writeFile(out, body);
    if (url === '/done') finish(body.toString());
    if (url === '/frame') {
      if (enc) { if (!enc.stdin.write(body)) await once(enc.stdin, 'drain'); }
      else { const file = times.length ? path.join(out, `t${times[count]}.png`) : out; const p = ff(['-i', '-', '-vf', 'vflip', '-frames:v', '1', '-update', '1', file]); p.stdin.end(body); await once(p, 'close'); }
      if (++count % 60 === 0) console.log(count, 'frames');
    }
    return res.end();
  }
  try {
    const f = files[url] || path.join(here, path.normalize(url));
    const data = await readFile(f); res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
server.listen(0); await once(server, 'listening');
const q = job === 'clip' ? 'clip=1' : job === 'still' ? 'still=1' : job === 'measure' ? 'measure=1' : job.startsWith('ink=') ? job : job;
const profile = await mkdtemp(path.join(os.tmpdir(), 'ring-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--use-angle=metal', '--enable-gpu', '--no-first-run', '--mute-audio', `--user-data-dir=${profile}`, '--window-size=1920,1080', `http://127.0.0.1:${server.address().port}/page.html?${q}`], { stdio: 'ignore' });
const t0 = Date.now(), result = await done;
if (enc) { enc.stdin.end(); await once(enc, 'close'); }
chrome.kill(); server.close(); await once(chrome, 'close').catch(() => {}); await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
console.log(result, count, 'frames in', ((Date.now() - t0) / 1000).toFixed(1), 's');
if (result !== 'ok') process.exit(1);
