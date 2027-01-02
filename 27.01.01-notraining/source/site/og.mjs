// The link preview (1200x630) and the touch icon, drawn from the same data.
import { chromium } from 'playwright';
const root = new URL('..', import.meta.url).pathname;
const { ROWS, META } = await import('./data.mjs');
const names = ROWS.filter(r => r.group === 'on').slice(0, 10).map(r => r.name);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
const font = `@font-face{font-family:G;src:url(geist.woff2);font-weight:100 900}@font-face{font-family:M;src:url(geist-mono.woff2);font-weight:100 900}`;
const fs = await import('node:fs');
const shot = async (html, size, out) => { fs.writeFileSync(root + 'dist/_og.html', html); await p.setViewportSize(size); await p.goto('file://' + root + 'dist/_og.html'); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: root + out }); };
await shot(`<style>${font}body{margin:0;width:1200px;height:630px;background:#F3F0E8;color:#141414;display:flex;align-items:center;font-family:G}
ul{list-style:none;margin:0;padding:0 0 0 70px;width:470px}li{display:flex;align-items:center;gap:20px;height:56px;font:600 34px G;letter-spacing:-.02em}
li i{width:22px;height:22px;border-radius:50%;background:#E5322D;box-shadow:0 0 6px #E5322D,0 0 26px 6px rgba(229,50,45,.35)}
h1{margin:0;font:700 96px/.95 G;letter-spacing:-.03em}p{margin:28px 0 0;font:400 24px/1.5 M;color:rgba(20,20,20,.7)}</style>
<ul>${names.map(n => `<li><i></i>${n}</li>`).join('')}</ul><div><h1>Stop<br>training<br>on me</h1><p>the switches, app by app<br>checked ${META.date}</p></div>`, { width: 1200, height: 630 }, 'dist/og.png');
await shot(`<body style="margin:0;width:180px;height:180px;background:#F3F0E8;display:grid;place-items:center"><div style="width:100px;height:100px;border-radius:50%;background:#E5322D;box-shadow:0 0 30px 6px rgba(229,50,45,.4)"></div>`, { width: 180, height: 180 }, 'dist/apple-touch-icon.png');
fs.unlinkSync(root + 'dist/_og.html');
await b.close();
