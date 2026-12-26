// node render.mjs <outdir> [first] [last]  -  steps the page frame by frame in headless Chrome
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(process.argv[2] || here + '/out/frames'), first = +(process.argv[3] ?? 0), last = +(process.argv[4] ?? 89);
mkdirSync(out, { recursive: true });
const profile = mkdtempSync(path.join(tmpdir(), 'film-chrome-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--disable-accelerated-2d-canvas', '--num-raster-threads=1', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--allow-file-access-from-files', '--hide-scrollbars', '--force-device-scale-factor=1', '--force-color-profile=srgb', '--window-size=1920,1080', 'about:blank']);
try {
  const port = await new Promise((ok, no) => { let s = ''; chrome.stderr.on('data', d => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)/); if (m) ok(m[1]) }); setTimeout(() => no(new Error('chrome did not start')), 30000) });
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(ok => ws.onopen = ok);
  let id = 0; const wait = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); wait.get(m.id)?.(m); wait.delete(m.id) };
  const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, m => m.error ? no(new Error(m.error.message)) : ok(m.result)); ws.send(JSON.stringify({ id, method, params })) });
  const run = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception.description); return r.result.value };
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable');
  await send('Page.navigate', { url: pathToFileURL(here + '/index.html').href + '?render' });
  for (let i = 0; i < 200 && !(await run('typeof ready!=="undefined"')); i++) await new Promise(r => setTimeout(r, 100));
  await run('ready.then(()=>1)');
  for (let n = first; n <= last; n++) {
    await run(`renderFrame(${n}).then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))`);
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${out}/f_${String(n).padStart(4, '0')}.png`, Buffer.from(data, 'base64'));
  }
  ws.close();
} finally { chrome.kill(); await new Promise(r => chrome.on('exit', r)); await new Promise(r => setTimeout(r, 500)); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
