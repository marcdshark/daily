// Is every plate in every exported load at rest where it stands? Two wires must touch it (0.3 mm) on the side it leans to,
// one on each side of its middle; nothing may pass through a wire or another plate.   node held.mjs [folder]
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { wires } from '../run/machine.mjs';
import { wireGap, stands } from './dish.mjs';
const dir = process.argv[2] ? pathToFileURL(process.argv[2] + '/') : new URL('./out/', import.meta.url), J = f => JSON.parse(fs.readFileSync(new URL(f, dir)));
export const held = P => { let l = false, r = false, through = 0; for (const w of wires) { const h = wireGap(P, w); through = Math.min(through, h.gap); if (w.kind === 'floor' || h.gap > .0003) continue; const q = h.p.map((v, i) => v - P.c[i]), dot = a => q[0] * a[0] + q[1] * a[1] + q[2] * a[2]; if (dot(P.n) * P.lean <= 0) continue; if (dot(P.u) > 0) r = true; else l = true; } return l && r && through > -.0001; };
let plates = 0, loose = 0, touching = 0, loads = 0;
const each = (name, L) => { loads++; const b = L.filter(p => !held(p)).length; plates += L.length; loose += b; if (!stands(L)) touching++; if (b && !name.startsWith('sample')) console.log(`${name}: ${b} of 12 plates not held`); };
for (const f of fs.readdirSync(dir).filter(f => /^(pub-|wall-|winner).*json$/.test(f))) each(f, J(f).plates);
for (const l of J('sample.json').loads) each('sample ' + l.order, l.plates);
console.log(`${loads} loads, ${plates} plates: ${loose} not held, ${touching} loads with plates touching`);
