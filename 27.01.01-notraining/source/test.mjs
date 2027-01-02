// What would show on camera or on a phone if it broke.
import { chromium } from 'playwright';
const b = await chromium.launch();
let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); bad += !c; };
for (const [w, h, tz] of [[402, 714, 'America/New_York'], [390, 664, 'Europe/Madrid'], [390, 844, 'Europe/London'], [360, 640, 'Europe/Oslo']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, timezoneId: tz });
  const p = await ctx.newPage(); await p.goto('http://localhost:8765/index.html'); await p.evaluate(() => document.fonts.ready);
  const m = await p.evaluate(() => { const rows = [...document.querySelectorAll('.row')];
    return { sw: document.documentElement.scrollWidth, full: rows.filter(r => r.getBoundingClientRect().bottom <= innerHeight).length,
      heights: rows.map(r => Math.round(r.getBoundingClientRect().height)), twoLineMeta: rows.filter(r => r.querySelector('.meta').getBoundingClientRect().height > 20).map(r => r.dataset.id),
      bigText: rows.filter(r => [...r.querySelectorAll('.text')].some(t => t.getBoundingClientRect().height > 50)).map(r => r.dataset.id),
      boxes: document.querySelectorAll('.tick').length, total: +document.getElementById('total').textContent, eu: document.body.classList.contains('in-eu') }; });
  console.log(w + 'x' + h, tz, 'full rows', m.full, 'row heights', [...new Set(m.heights)].join(','), '\n   meta wraps:', m.twoLineMeta.join(' ') || 'none', '| text > 2 lines:', m.bigText.join(' ') || 'none', '| EU', m.eu);
  ok(m.sw <= w, 'no sideways scroll'); ok(m.full >= 2, 'two full rows on the first screen'); ok(m.boxes === m.total, `counter total ${m.total} = tick boxes ${m.boxes}`);
  await p.screenshot({ path: `out/page-${w}x${h}.png` });
  await p.locator('[data-id=x] .tick').tap(); await p.locator('[data-id=linkedin] .tick').tap(); await p.waitForTimeout(500);
  await p.reload(); await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.getElementById('count').textContent === '2' && document.querySelector('[data-id=x]').offsetHeight <= 66), 'ticks survive reload, folded');
  await p.locator('[data-id=x] .tick').tap(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.getElementById('count').textContent === '1'), 'untick undoes');
  const [tab] = await Promise.all([ctx.waitForEvent('page'), (async () => { await ctx.route(/^https:/, r => r.abort()); await p.locator('[data-id=gemini] .open').tap(); })()]); await tab.close();
  ok(await p.evaluate(() => document.querySelector('[data-id=gemini]').classList.contains('last')), 'returned-to row is highlighted');
  const form = await p.locator('[data-id=meta] .open.eu').isVisible();
  ok(form === (tz.startsWith('Europe') && tz !== 'Europe/Oslo'), `Meta link ${form ? 'shown' : 'hidden'} for ${tz}`);
  await p.locator('#eu').click(); ok((await p.locator('[data-id=meta] .open.eu').isVisible()) === !form, 'EU box corrects it');
  await p.screenshot({ path: `out/page-${w}-full.png`, fullPage: true });
  await ctx.close();
}
await b.close(); process.exit(bad ? 1 : 0);
