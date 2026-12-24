// node sound.mjs out.wav : the press ticks, the hum they rise into, silence at the gap, one stamp on closing.
import { writeFileSync } from 'node:fs';
import { landTimes, LANDS, HIT } from './take.js';
const R = 48000, N = 25 * R, a = new Float64Array(N);
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1;
function tick(t, gain) { let last = 0; const at = Math.round(t * R); for (let i = 0; i < .035 * R && at + i < N; i++) { const n = rnd(), hp = n - last; last = n; a[at + i] += gain * Math.exp(-i / (.004 * R)) * (.6 * hp + .5 * Math.sin(2 * Math.PI * 1850 * i / R)); } }
let prev = -1;
for (const t of [...LANDS, ...landTimes.filter(t => t >= 6 && t < 17.2)]) if (t - prev >= 1 / 32) { tick(t, t < 6 ? .5 : .5 - .28 * Math.min(1, (t - 6) / 9)); prev = t; }
let ph = 0;
for (let i = 8.5 * R; i < 17.2 * R; i++) {   // the hum the ticks turn into
  const t = i / R, u = (t - 8.5) / 8.7, f = 74 * Math.pow(2, 1.35 * u * u); ph += 2 * Math.PI * f / R;
  const env = .2 * Math.pow(u, 1.6) * Math.min(1, (17.2 - t) / .08);
  a[i] += env * (Math.sin(ph) + .45 * Math.sin(2 * ph) + .22 * Math.sin(3 * ph + 1));
}
for (let i = 0; i < 2.2 * R; i++) {   // the stamp
  const t = i / R, body = Math.sin(2 * Math.PI * (52 * t + 38 * .05 * (1 - Math.exp(-t / .05)))) * Math.exp(-t / .5), thud = rnd() * Math.exp(-t / .012);
  a[Math.round(HIT * R) + i] += .85 * body + .3 * thud;
}
const pcm = Buffer.alloc(44 + N * 2);
pcm.write('RIFF'); pcm.writeUInt32LE(36 + N * 2, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(R, 24); pcm.writeUInt32LE(R * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(N * 2, 40);
let peak = 0; for (const v of a) peak = Math.max(peak, Math.abs(v));
a.forEach((v, i) => pcm.writeInt16LE(Math.round(v / Math.max(1, peak / .89) * 32767), 44 + i * 2));
writeFileSync(process.argv[2], pcm);
