// Ticket 02's two checks on the exports, and three of our own. Written by Claude Opus 5.6.   node checks.mjs
import fs from 'node:fs';
import * as D from './dish.mjs';
import { TILTS } from '../run/machine.mjs';
import { pool } from './search.mjs';
const P = pool(), load = f => JSON.parse(fs.readFileSync(new URL(`out/${f}.json`, import.meta.url))), five = ['winner', 'pub-facing-the-centre', 'pub-alternating', 'pub-angled-in', 'pub-in-a-circle'].map(load);
const run = async (sets, G = 96, K = 1440) => { const s = await P.all(sets.flatMap(j => five.map(l => ({ job: 'score', plates: l.plates, tilt: j, G, K })))); return sets.map((_, i) => s.slice(i * 5, i * 5 + 5).map(x => x.score)); };
const named = t => Object.fromEntries(five.map((l, i) => [l.name, t[i]]));
// 20 sets: every nozzle's two angles moved by up to 15 degrees either way; every second set mirrored, for a clockwise arm
const r = D.rng(20261222), J0 = D.jets(), { NOZZLES } = await import('../run/machine.mjs');
const sets = [...Array(20)].map((_, s) => { const d = NOZZLES.map(() => [30 * r() - 15, 30 * r() - 15]); return D.jets(i => [s % 2 ? -(NOZZLES[i].tan + d[i][0]) - NOZZLES[i].tan : d[i][0], d[i][1]]); });
const rows = (await run(sets)).map((t, s) => { const best = Math.max(...t.slice(1)); return { set: s + 1, clockwise: !!(s % 2), winner: t[0], best, bestName: five[t.indexOf(best, 1)].name, margin: t[0] - best }; }), by = [...rows].sort((a, b) => a.margin - b.margin);
const [noUpper] = await run([J0.filter(j => !j.down)], 192, 5760), [narrow] = await run([D.jets(() => [0, 0], .5)], 192, 5760), [fine] = await run([D.tiltedJets(TILTS[0])], 384, 11520);
P.end();
const out = { wins: rows.filter(x => x.margin > 0).length, middleMargin: (by[9].margin + by[10].margin) / 2, worstMargin: by[0].margin, middle: [by[9], by[10]], rows, noUpper: named(noUpper), halfWidthJets: named(narrow), finerGrid: named(fine) };
fs.writeFileSync(new URL('out/checks.json', import.meta.url), JSON.stringify(out, null, 1));
const f = o => Object.entries(o).map(([n, v]) => `${n} ${v.toFixed(3)}`).join(', ');
rows.forEach(x => console.log(`set ${x.set}${x.clockwise ? ' (clockwise)' : ''}: winner ${x.winner.toFixed(1)}, ${x.bestName} ${x.best.toFixed(1)}, margin ${x.margin.toFixed(1)}`));
console.log(`winner ahead in ${out.wins} of 20; middle margin ${out.middleMargin.toFixed(2)}, worst ${out.worstMargin.toFixed(2)}\nmiddle sets: ${out.middle.map(x => `winner ${x.winner.toFixed(1)} vs ${x.bestName} ${x.best.toFixed(1)}`).join('; ')}`);
console.log('without the upper nozzle:', f(out.noUpper)); console.log('jets half as wide:', f(out.halfWidthJets)); console.log('384 cells, 11,520 steps:', f(out.finerGrid));
