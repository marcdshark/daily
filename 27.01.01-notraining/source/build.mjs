// node build.mjs: one data file (site/data.mjs) -> dist/index.html. Counter, groups, numbers all come from it.
import fs from 'node:fs';
const here = new URL('.', import.meta.url).pathname;
const { ROWS, GROUPS, META } = await import('./site/data.mjs');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const total = ROWS.filter(r => r.tick).length;
let n = 0;
const row = r => {
  n++;
  const a = (href, cls, label) => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`;
  const src = a(r.src, 'src', r.srcLabel || 'source');
  const meta = `<p class="meta">${r.path ? `<span>${esc(r.path)}</span> · ` : ''}${src}</p>`;
  return `<section class="row${r.meta ? ' metarow' : ''}" data-id="${r.id}" id="r-${r.id}">
<span class="n">${String(n).padStart(2, '0')}</span>
<div class="head"><span class="light"></span><h3 class="name">${esc(r.name)}${r.admin ? ' <small>admin only</small>' : ''}</h3>${r.tick ? `<span class="off">OFF</span><button class="tick" aria-pressed="false" aria-label="Mark ${esc(r.name)} as off"><i>✓</i></button>` : ''}</div>
${r.meta ? `<p class="text out">${esc(r.text)}</p><p class="text eu">${esc(r.euText)}</p>${a(r.euUrl, 'open eu', 'Open Meta’s AI page')}<label class="where"><input type="checkbox" id="eu"> I’m in the EU or UK</label>` : `<p class="text">${esc(r.text)}</p>${r.url ? a(r.url, 'open', r.button || 'Open the switch') : ''}`}
${meta}</section>`;
};
const groups = GROUPS.map(g => `<h2 class="g-${g.id}">${g.title}</h2>\n<div class="group g-${g.id}">${ROWS.filter(r => r.group === g.id).map(row).join('\n')}</div>`).join('\n');
const grain = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='7'/%3E%3CfeColorMatrix values='0 0 0 0 .08 0 0 0 0 .08 0 0 0 0 .08 0 0 0 .12 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E";
const html = fs.readFileSync(here + 'site/template.html', 'utf8')
  .replaceAll('{{GRAIN}}', grain).replaceAll('{{TOTAL}}', total).replace('{{GROUPS}}', groups).replaceAll('{{DATE}}', META.date).replaceAll('{{URL}}', META.url);
fs.writeFileSync(here + 'dist/index.html', html);
const count = g => ROWS.filter(r => r.group === g).length;
console.log(`rows ${ROWS.length}, tick boxes ${total}, on ${count('on')}, check ${count('check')}, none ${count('none')}, no ${count('no')}, ${Buffer.byteLength(html)} bytes`);
