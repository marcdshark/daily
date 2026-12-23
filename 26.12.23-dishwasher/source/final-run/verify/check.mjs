// Checks every export: rests legally, nothing through plates or wires, score equals the white area in its own hit grid.
import fs from 'node:fs';
import { discSeg, dot, sub } from './geom.mjs';
import { wires, PLATE_T } from './machine.mjs';
import { clash } from './poses.mjs';
const dir = new URL('./out/', import.meta.url), J = f => JSON.parse(fs.readFileSync(new URL(f, dir)));
let bad = 0; const fail = m => { bad++; console.log('FAIL', m); };
function legalLoad(name, plates) {
  if (plates.length !== 12 || plates.filter(p => p.R === 0.125).length !== 6) fail(name + ': not 6 large and 6 small');
  plates.forEach((P, i) => {
    let left = false, right = false, worst = 1;
    for (const w of wires) {
      const h = discSeg(P, w.a, w.b), gap = h.d - w.r - PLATE_T / 2;
      worst = Math.min(worst, gap);
      if (gap <= 0.003 && w.kind !== 'floor') { const u = dot(sub(h.p, P.c), P.u); if (u > -0.008) right = true; if (u < 0.008) left = true; }
    }
    if (worst < -0.0005) fail(`${name}: plate ${i} goes ${(-worst * 1000).toFixed(1)} mm into a wire`);
    if (!left || !right) fail(`${name}: plate ${i} is not held`);
    for (let j = 0; j < i; j++) if (clash(P, plates[j])) fail(`${name}: plates ${i} and ${j} touch`);
  });
}
const inside = (g, i) => Math.hypot((Math.floor(i / g) + .5) / g * 2 - 1, (i % g + .5) / g * 2 - 1) < 1;
const scores = {};
for (const f of fs.readdirSync(dir).filter(f => /^(pub-|wall-|winner).*json$/.test(f))) {
  const e = J(f); legalLoad(f, e.plates);
  let H = 0, T = 0;
  e.plates.forEach((p, m) => { let n = 0, w = 0; for (let i = 0; i < e.G * e.G; i++) if (inside(e.G, i)) { n++; if (e.hit[m][i] >= 0) w++; } H += w * p.R ** 2; T += n * p.R ** 2; });
  if (Math.abs(100 * H / T - e.score) > 1e-9) fail(`${f}: score ${e.score} but white area ${100 * H / T}`);
  scores[f] = e.score;
}
const s = J('sample.json'); s.loads.forEach(l => legalLoad('sample ' + l.order, l.plates));
const win = scores['winner.json'], top = Math.max(...Object.entries(scores).filter(([f]) => f !== 'winner.json').map(([, v]) => v));
if (!(win > top)) fail('winner does not top every load on screen');
console.log(`${Object.keys(scores).length} exports and ${s.loads.length} sample loads checked, distinct ${s.distinct}, winner ${win.toFixed(2)} vs next on screen ${top.toFixed(2)}; ${bad} failures`);
