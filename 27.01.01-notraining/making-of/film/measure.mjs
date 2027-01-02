// The ticket's three measurements, read from the live page.
import { chromium } from 'playwright';
const root = new URL('..', import.meta.url).pathname;
const b = await chromium.launch();
const load = async (w, h) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.goto('file://' + root + 'dist/index.html'); await p.evaluate(() => document.fonts.ready); return p; };
const boxes = p => p.evaluate(() => [...document.querySelectorAll('.row')].map(r => { const q = e => { const b = r.querySelector(e).getBoundingClientRect(); return [Math.round(b.top + scrollY), Math.round(b.bottom + scrollY)]; }; const a = r.getBoundingClientRect(); return { id: r.dataset.id, row: [Math.round(a.top + scrollY), Math.round(a.bottom + scrollY)], light: q('.light'), name: q('.name') }; }));
// 1. first screen
for (const h of [844, 664]) { const p = await load(390, h); const r = await boxes(p);
  console.log(`first screen 390x${h}: full rows`, r.filter(x => x.row[1] <= h).map(x => x.id), 'lights visible', r.filter(x => x.light[1] <= h).map(x => x.id), 'row heights', r.map(x => x.row[1] - x.row[0]));
  if (h === 844) await p.screenshot({ path: root + 'out/first-screen.png' }); await p.close(); }
// 2. held frame (wide, s 1.60 and 1.63, nothing ticked), scrolled so the list is mid-flow under the counter
for (const s of [1.60, 1.63]) {
  const p = await load(1080, 1350);
  await p.addStyleTag({ content: `html,body{overflow:hidden}#page{position:absolute;left:0;top:0;width:390px;max-width:none;margin:0;transform-origin:0 0}#bar{position:relative;background:var(--paper)}` });
  const m = await p.evaluate(s => { const rows = [...document.querySelectorAll('.row')], page = document.querySelector('#page'), bar = document.querySelector('#bar');
    const scroll = rows[2].offsetTop - 64; // third row right under the counter
    page.style.transform = `translate(${540 - 195 * s}px, ${-scroll * s}px) scale(${s})`; bar.style.transform = `translateY(${scroll - bar.offsetTop}px)`;
    const barBottom = bar.getBoundingClientRect().bottom;
    return rows.map(r => { const n = r.querySelector('.name').getBoundingClientRect(); return { id: r.dataset.id, name: [Math.round(n.top), Math.round(n.bottom)], whole: n.top >= barBottom && n.bottom <= 1350 }; }); }, s);
  console.log('held', s, 'whole red names', m.filter(x => x.whole).map(x => x.id + ' ' + x.name.join('-')));
  await p.screenshot({ path: `${root}out/held-${s}.png` }); await p.close(); }
await b.close();
