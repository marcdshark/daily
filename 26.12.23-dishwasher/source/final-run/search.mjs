// The search. Written and run by Claude Opus 5.6.
//   node search.mjs [loads per restart, default 8000]        5 workers x 4 restarts; seeded, so the same code gives the same result
// 1. drop plates on the rack at random and keep where they come to rest  2. start from random loads, move plates, keep what
// helps (annealing), scoring every load on three tilts of the jets  3. score the best again, finely, with small shifts  4. export
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import fs from 'node:fs';
import * as D from './dish.mjs';
import { TILTS, LARGE, SMALL, RW, RD, wires, NOZZLES, ARM_Z, UPPER_Z, TINE_H } from '../run/machine.mjs';

const W = 5, RESTARTS = 4, G = 24, K = 240;             // the search's grid: cells across a face, arm angles per turn
const FG = 192, FK = 5760;                              // the grid of every number that is shown
const DROPS = 200000, OUT = new URL('./out/', import.meta.url), { RAD, rng } = D;
const log = s => { console.log(s); fs.appendFileSync(new URL('./run.log', import.meta.url), s + '\n'); };

// ---------- worker ----------
const sweeps = new Map(), sweepOf = (t, k, scale = 1) => { const key = `${JSON.stringify(t)} ${k} ${scale}`; if (!sweeps.has(key)) { if (sweeps.size > 8) sweeps.clear(); sweeps.set(key, D.sweep(Array.isArray(t) ? t : D.tiltedJets(TILTS[t]), k)); } return sweeps.get(key); };
const jobs = {
  drop({ seed, n }) {
    const r = rng(seed), out = [];
    for (let i = 0; i < n; i++) { const P = D.settle((r() - .5) * RW, (r() - .5) * RD, r() * D.TAU, i % 2 ? SMALL : LARGE, r() < .5 ? 1 : -1); if (P) out.push(P); }
    return out;
  },
  score({ plates, tilt, G, K, keep }) { const s = D.score(plates, sweepOf(tilt, K), G); return { score: s.score, each: s.each, hit: keep ? s.hit.map(h => Array.from(h)) : null }; },
  search,
};
function search({ poses, id, per, want, every, budget }) {
  const r = rng(5000 + id), nL = poses.findIndex(p => p.R === SMALL), mask = D.inside(G), index = new Int32Array(G * G); let C = 0; mask.forEach((m, i) => { if (m) index[i] = C++; }); index.count = C;
  const S = TILTS.map((_, t) => sweepOf(t, K)), XY = []; mask.forEach((m, i) => { if (m) XY.push([((i / G | 0) + .5) / G * 2 - 1, (i % G + .5) / G * 2 - 1]); });
  // what could reach each pose if it stood alone, worked out the first time it is used
  const memo = new Map(), info = p => {
    let e = memo.get(p); if (e) return e;
    const P = poses[p], pts = new Float64Array(C * 3); XY.forEach(([x, y], i) => { for (let q = 0; q < 3; q++) pts[i * 3 + q] = P.c[q] + P.R * (x * P.u[q] + y * P.v[q]); });
    e = { P, pts, reach: S.map(s => D.reach(P, s, G, index)) }; if (memo.size > 6000) memo.clear(); memo.set(p, e); return e;
  };
  const pairs = new Map(), clash = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let v = pairs.get(k); if (v === undefined) { if (pairs.size > 3e6) pairs.clear(); pairs.set(k, v = a === b || D.touch(poses[a], poses[b])); } return v; };
  // a load's state: for every tilt, plate and cell, the jet position that reaches it (-1: none)
  const nT = TILTS.length, find = (E, all, m, t, i) => {
    const { off, list } = E.reach[t], x = E.pts[i * 3], y = E.pts[i * 3 + 1], z = E.pts[i * 3 + 2]; let last = -1;
    for (let e = off[i]; e < off[i + 1]; e++) {
      const o = S[t][list[e]].o; if (last >= 0 && D.crosses(o, x, y, z, all[last].P)) continue;
      let ok = true; for (let j = 0; j < 12; j++) if (j !== m && j !== last && D.crosses(o, x, y, z, all[j].P)) { ok = false; last = j; break; }
      if (ok) return list[e];
    }
    return -1;
  };
  const measure = (L, old, moved) => {
    const all = L.map(info), via = new Int16Array(nT * 12 * C); let H = 0, A = 0;
    for (let m = 0; m < 12; m++) {
      const R2 = all[m].P.R ** 2; A += R2; const fresh = !old || moved.includes(m);
      for (let t = 0; t < nT; t++) for (let i = 0, a = (t * 12 + m) * C; i < C; i++, a++) {
        let v = -1;
        if (!fresh && old[a] >= 0) { v = old[a]; const o = S[t][v].o, p = all[m].pts; for (const j of moved) if (D.crosses(o, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], all[j].P)) { v = find(all[m], all, m, t, i); break; } }
        else v = find(all[m], all, m, t, i);
        via[a] = v; if (v >= 0) H += R2;
      }
    }
    return { s: 100 * H / (nT * C * A), via };
  };
  const pick = m => m < 6 ? r() * nL | 0 : nL + (r() * (poses.length - nL) | 0);
  const fits = (L, m) => { for (let j = 0; j < L.length; j++) if (j !== m && clash(L[j], L[m])) return false; return true; };
  const random = () => { for (;;) { const L = []; for (let t = 0; L.length < 12 && t < 5000; t++) { L.push(pick(L.length)); if (!fits(L, L.length - 1)) L.pop(); } if (L.length === 12) return L; } };
  // a nearby pose: the closest of n random ones, so a larger n moves the plate less
  const nearby = (p, m, n) => { const P = poses[p]; let best = p, bd = Infinity; for (let i = 0; i < n; i++) { const q = pick(m); if (q === p) continue; const Q = poses[q], a = D.turn(Q.yaw - P.yaw), d = (Q.c[0] - P.c[0]) ** 2 + (Q.c[1] - P.c[1]) ** 2 + (.07 * a) ** 2; if (d < bd) { bd = d; best = q; } } return best; };
  const zr = rng(31), Z = poses.map(() => [zr() * 2 ** 26 | 0, zr() * 2 ** 26 | 0]), name = L => { let a = 0, b = 0; for (const p of L) { a ^= Z[p][0]; b ^= Z[p][1]; } return a * 2 ** 26 + b; };
  const seen = new Set(), kept = {}, samples = [], bests = [], wanted = new Set(want); let it = 0, thrown = 0;
  const note = L => { seen.add(name(L)); const i = it * W + id; if (wanted.has(i)) kept[i] = [...L]; if (it % every === 0) samples.push([i, [...L]]); it++; };
  for (let q = 0; q < RESTARTS; q++) {
    let L = random(), cur = measure(L); note(L); let top = [{ s: cur.s, L: [...L] }];
    for (let k = 1; k < per;) {
      const f = k / per, T = 1.2 * .03 ** f, M = [...L], m = r() * 12 | 0, u = r(), moved = [m];
      if (u < .75) M[m] = nearby(L[m], m, 10 + 600 * f * r() | 0); else if (u < .9) M[m] = pick(m);
      else { let m2 = r() * 12 | 0; if (m2 === m) m2 = (m + 1) % 12; moved.push(m2); M[m] = nearby(L[m], m, 60); M[m2] = nearby(L[m2], m2, 60); }
      if (!moved.every(j => M[j] !== L[j] && fits(M, j))) { thrown++; continue; }
      const next = measure(M, cur.via, moved); note(M); k++;
      if (next.s > cur.s || r() < Math.exp((next.s - cur.s) / T)) {
        L = M; cur = next;
        if (cur.s > top[0].s) { top.unshift({ s: cur.s, L: [...L] }); top = top.slice(0, 8); }
      }
      if (id === 0 && k % 2000 === 0) parentPort.postMessage({ progress: `  restart ${q + 1} of ${RESTARTS}, ${k} loads, best ${top[0].s.toFixed(2)}%` });
    }
    bests.push(...top);
  }
  return { seen: Float64Array.from(seen), kept, samples, bests, thrown, scored: it };
}

if (!isMainThread) parentPort.on('message', m => { const out = jobs[m.job](m); parentPort.postMessage({ out }); });
else if (process.argv[1]?.endsWith("search.mjs")) main();

// ---------- main ----------
export function pool(n = W) {
  const ws = [...Array(n)].map(() => new Worker(new URL('./search.mjs', import.meta.url)));
  const one = (w, job) => new Promise((yes, no) => { w.removeAllListeners(); w.on('error', no); w.on('message', m => m.progress ? log(m.progress) : yes(m.out)); w.postMessage(job); });
  return { all: async list => { const out = new Array(list.length); let k = 0; await Promise.all(ws.map(async w => { while (k < list.length) { const i = k++; out[i] = await one(w, list[i]); } })); return out; }, end: () => ws.forEach(w => w.terminate()) };
}

// ---------- the published loads: the closest standing drawing of each piece of advice ----------
// the resting place nearest a wished one: 1 cm off costs as much as 5 degrees off
function nearest(x, y, yaw, R, side, others) {
  let best = null, bc = Infinity;
  const tries = []; for (let dx = -6; dx <= 6; dx++) for (let dy = -3; dy <= 3; dy++) for (let a = -4; a <= 4; a++) tries.push([dx * .005, dy * .005, a * 5 * RAD]);
  tries.sort((a, b) => Math.hypot(a[0], a[1]) / .01 + Math.abs(a[2]) / (5 * RAD) - Math.hypot(b[0], b[1]) / .01 - Math.abs(b[2]) / (5 * RAD));
  for (const [dx, dy, a] of tries) {
    if (Math.hypot(dx, dy) / .01 >= bc) continue;
    const P = D.settle(x + dx, y + dy, yaw + a, R, side); if (!P) continue;
    const c = Math.hypot(dx, dy) / .01 + Math.abs(D.turn(P.yaw - yaw)) / (5 * RAD);
    if (c < bc - 1e-9 && others.every(o => !D.touch(o, P))) { bc = c; best = { ...P, off: { mm: +(1000 * Math.hypot(dx, dy)).toFixed(1), deg: +(D.turn(P.yaw - yaw) / RAD).toFixed(1) } }; }
  }
  return best;
}
export function published(poses) {
  const slots = [-.18, -.12, -.06, .06, .12, .18];
  // two lines of six between the prong rows, each plate facing the middle of the rack; both ways of leaning
  const lines = (size, yaw) => [1, -1].map(side => { const out = []; [.125, -.125].forEach((y, li) => slots.forEach((x, i) => { const P = nearest(x, y, yaw(x, y), size(li, i), side, out); if (P) out.push(P); })); return out.length === 12 ? out : null; }).filter(Boolean);
  const facing = x => x < 0 ? 0 : Math.PI;
  const ring = () => {              // twelve resting poses round an oval, large and small in turn, each within 15 degrees of facing the middle
    let best = null, bc = Infinity; const r = rng(9);
    const choose = (out, k, o) => {   // the pose nearest plate k's place on the oval that clears the others
      const a = o.turn + k * 30 * RAD, x = o.rx * Math.cos(a), y = o.ry * Math.sin(a), face = Math.atan2(-y, -x), R = k % 2 ? SMALL : LARGE; let pick = null, pc = 14;
      for (const p of poses) { if (p.R !== R) continue; const dy = Math.abs(D.turn(p.yaw - face)); if (dy > 15 * RAD) continue; const mm = Math.hypot(p.c[0] - x, p.c[1] - y), c = mm / .01 + dy / (5 * RAD); if (c < pc && out.every((q, j) => j === k || !q || !D.touch(q, p))) { pc = c; pick = { ...p, off: { mm: +(mm * 1000).toFixed(1), deg: +(D.turn(p.yaw - face) / RAD).toFixed(1) }, cost: c * c }; } }
      return pick;
    };
    for (let t = 0; t < 800; t++) {
      const o = { rx: .12 + .07 * r(), ry: .12 + .07 * r(), turn: r() * 60 * RAD }, out = new Array(12).fill(null), sum = () => out.reduce((a, p) => a + (p ? p.cost : 0), 0);
      for (const k of [...Array(12).keys()].map(k => [r(), k]).sort((a, b) => a[0] - b[0]).map(a => a[1])) { out[k] = choose(out, k, o); if (!out[k]) break; }
      if (out.some(p => !p)) continue;
      for (let i = 0; i < 24; i++) { const k = i % 12, q = choose(out, k, o); if (q && q.cost < out[k].cost) out[k] = q; }
      if (sum() < bc) { bc = sum(); best = out; }
    }
    return best ? [best] : [];
  };
  return {
    'Facing the centre': lines(li => li ? SMALL : LARGE, facing),
    'Alternating': lines((li, i) => (i + li) % 2 ? SMALL : LARGE, facing),
    'Angled in': lines(li => li ? SMALL : LARGE, (x, y) => facing(x) + Math.sign(x) * Math.sign(y) * 20 * RAD),
    'In a circle': ring(),
  };
}
const bare = p => ({ x: p.x, y: p.y, yaw: p.yaw, lean: p.lean, R: p.R, c: p.c, n: p.n, u: p.u, v: p.v });

async function main() {
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(new URL('./run.log', import.meta.url), '');
  const t0 = Date.now(), secs = () => (Date.now() - t0) / 1000, per = +(process.argv[2] || 8000), P = pool(), mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  // poses: no two of one size and lean within 4 mm and 3 degrees, so two different loads really differ
  const grid = new Map(), poses = [];
  for (const p of (await P.all([...Array(20)].map((_, i) => ({ job: 'drop', seed: 100 + i, n: DROPS / 20 })))).flat()) {
    const g = [p.x, p.y].map(a => Math.floor(a / .004)), key = (a, b) => `${p.R} ${p.lean > 0} ${a} ${b}`; let twin = false;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of grid.get(key(g[0] + a, g[1] + b)) || []) if (Math.hypot(p.x - q.x, p.y - q.y) < .004 && Math.abs(D.turn(p.yaw - q.yaw)) < 3 * RAD) twin = true;
    if (twin) continue; poses.push(p); const k = key(...g); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p);
  }
  poses.sort((a, b) => b.R - a.R);
  log(`${DROPS} drops, ${poses.length} different places where a plate comes to rest (${poses.filter(p => p.R === LARGE).length} large), ${secs().toFixed(0)} s`);

  const total = W * RESTARTS * per, want = [...Array(11)].map((_, j) => Math.floor((j + .5) / 11 * total));
  const res = await P.all([...Array(W)].map((_, id) => ({ job: 'search', poses, id, per, want, every: Math.max(1, Math.round(RESTARTS * per / 98)) })));
  const seen = new Set(); for (const x of res) for (const h of x.seen) seen.add(h);
  const scored = res.reduce((a, x) => a + x.scored, 0), thrown = res.reduce((a, x) => a + x.thrown, 0), searchSeconds = secs();
  log(`${scored} loads scored, ${seen.size} of them different, ${thrown} thrown out because plates touched, ${searchSeconds.toFixed(0)} s`);

  // rank: the best loads again on a finer grid; then the leaders on three tilts and with every plate shifted a little and let rest again
  const uniq = new Map(); for (const b of res.flatMap(x => x.bests)) uniq.set([...b.L].sort((a, b) => a - b).join(), b);
  const cands = [...uniq.values()].map(b => ({ ...b, plates: b.L.map(i => poses[i]) })), fine = (plates, tilt) => ({ job: 'score', plates, tilt, G: 48, K: 720 });
  const f3 = await P.all(cands.flatMap(c => TILTS.map((_, t) => fine(c.plates, t)))); cands.forEach((c, i) => c.fine = mean(TILTS.map((_, t) => f3[i * 3 + t].score)));
  cands.sort((a, b) => b.fine - a.fine);
  const shifted = (plates, n, seed) => { const r = rng(seed), out = [plates]; for (let t = 0; t < 60 && out.length < n; t++) { const L = []; for (const p of plates) { let q = null; for (let a = 0; a < 60 && !q; a++) { q = D.settle(p.x + (r() - .5) * .006, p.y + (r() - .5) * .006, p.yaw + (r() - .5) * 4 * RAD, p.R, Math.sign(p.lean)); if (q && (Math.abs(q.lean - p.lean) > 5 * RAD || Math.abs(D.turn(q.yaw - p.yaw)) > 5 * RAD || L.some(o => D.touch(o, q)))) q = null; } if (!q) break; L.push(q); } if (L.length === 12) out.push(L); } return out; };
  const table = async vs => { const s = await P.all(vs.flatMap(v => TILTS.map((_, t) => fine(v, t)))); return vs.map((_, i) => TILTS.map((_, t) => s[i * 3 + t].score)); };
  const lead = cands.slice(0, 20); for (const c of lead) { c.variants = shifted(c.plates, 5, 77); c.table = await table(c.variants); c.rank = mean(c.table.flat()); }
  lead.sort((a, b) => b.rank - a.rank); log('ranked over tilts and shifts: ' + lead.slice(0, 6).map(c => `${c.rank.toFixed(2)} (${c.variants.length} versions)`).join(', '));
  fs.writeFileSync(new URL('candidates.json', OUT), JSON.stringify(cands.slice(0, 80).map(c => c.plates.map(bare))));

  // exports, all on the shown grid and the drawn jets
  const full = plates => ({ job: 'score', plates, tilt: 0, G: FG, K: FK, keep: true }), W3 = wires.map(w => ({ a: w.a, b: w.b, r: w.r, kind: w.kind })), J = D.tiltedJets(TILTS[0]);
  fs.writeFileSync(new URL('machine.json', OUT), JSON.stringify({ machine: 'Bosch SMS40E12EU (lower arm 00668148, lower rack 20002125)', folded: [], G: FG, K: FK, wires: W3, nozzles: NOZZLES, armZ: ARM_Z, upperZ: UPPER_Z, tineH: TINE_H, rack: [RW, RD] }));
  const write = (file, name, plates, e) => { fs.writeFileSync(new URL(file, OUT), JSON.stringify({ name, plates: plates.map(bare), folded: [], score: e.score, G: FG, K: FK, hit: e.hit, wires: W3, jets: J.map(({ down, ...j }) => j) })); log(`  ${file.padEnd(28)} ${name.padEnd(18)} ${e.score.toFixed(3)}%`); return e.score; };
  const named = published(poses), pub = {}, offsets = {}, otherLean = {}, pubPlates = {};
  for (const [name, ways] of Object.entries(named)) {
    if (!ways.length) { log(name + ': DOES NOT STAND'); continue; }
    const es = await P.all(ways.map(full)), i = es.length > 1 && es[1].score > es[0].score ? 1 : 0;       // the better way of leaning
    pubPlates[name] = ways[i]; offsets[name] = ways[i].map(p => p.off); if (es[1 - i]) otherLean[name] = es[1 - i].score;
    pub[name] = write(`pub-${name.toLowerCase().replaceAll(' ', '-')}.json`, name, ways[i], es[i]);
  }
  const wallL = want.map(i => res.map(x => x.kept[i]).find(Boolean).map(p => poses[p])), wallE = await P.all(wallL.map(full)), wall = wallL.map((L, j) => write(`wall-${String(j + 1).padStart(2, '0')}.json`, `order ${want[j]}`, L, wallE[j]));
  const bar = Math.max(...Object.values(pub), ...wall), leadE = await P.all(lead.map(c => full(c.plates))); let rank = leadE.findIndex(e => e.score > bar);
  if (rank < 0) { log('NO ranked load tops every load on screen: this goes to the producers'); rank = 0; }
  const win = lead[rank], winner = write('winner.json', 'winner', win.plates, leadE[rank]), [best, bestScore] = Object.entries(pub).sort((a, b) => b[1] - a[1])[0];
  const bt = await table(shifted(pubPlates[best], 5, 78)); let beats = 0, of = 0; for (const a of win.table) for (const b of bt) a.forEach((v, t) => { of++; if (v > b[t]) beats++; });
  fs.writeFileSync(new URL('sample.json', OUT), JSON.stringify({ distinct: seen.size, loads: res.flatMap(x => x.samples).sort((a, b) => a[0] - b[0]).map(([order, L]) => ({ order, plates: L.map(p => bare(poses[p])) })) }));
  fs.writeFileSync(new URL('summary.json', OUT), JSON.stringify({ poses: poses.length, evaluated: scored, distinct: seen.size, rejected: thrown, searchSeconds, totalSeconds: secs(), published: pub, otherLean, wall, winner, winnerRank: rank + 1, winnerRankScore: win.rank, variants: win.variants.length, best, margin: winner - bestScore, beats, of, offsets }, null, 1));
  log(`winner ${winner.toFixed(3)}% (rank ${rank + 1}); best published: ${best} ${bestScore.toFixed(3)}%; ahead in ${beats} of ${of} tilt and shift pairs; ${secs().toFixed(0)} s in all`);
  P.end();
}
