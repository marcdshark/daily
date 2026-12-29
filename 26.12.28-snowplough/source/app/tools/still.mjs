// The front door as the page renders it, saved as the picture shown before the page has loaded.
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] });
for (const [name, w, h, dpr] of [['still-tall', 390, 900, 2], ['still-wide', 1100, 500, 1.75]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://localhost:5198/?capture&still');
  await p.waitForFunction('window.__ready');
  await p.evaluate('window.__frame(0)');
  await p.locator('#c').screenshot({ path: `public/${name}.jpg`, quality: 78, style: '#still,#door,#lines,#credit{visibility:hidden}' });
}
// the link card: the same scene, cropped for a card, the map credit on it
{
  const p = await b.newPage({ viewport: { width: 800, height: 420 }, deviceScaleFactor: 1.5 });
  await p.goto('http://localhost:5198/?capture&still');
  await p.waitForFunction('window.__ready');
  await p.evaluate('window.__frame(0)');
  await p.screenshot({ path: 'public/card.jpg', quality: 86, type: 'jpeg', style: '#still,#door,#lines{visibility:hidden} #credit{font-size:12px}' });
}
await b.close();
