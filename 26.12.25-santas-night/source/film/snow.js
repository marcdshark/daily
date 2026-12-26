// copied from ../roof/roof.js, the frame that passed
let flake, grain;
function rand(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const SNOW = {
  // far flakes stay in the sky: below the horizon every small bright point is a home
  far:  { n: 420, r: [1.8, 3.2], v: [26, 42], a: [.16, .34], drift: 8,  soft: .35, depth: .6, floor: 455 },
  mid:  { n: 75,  r: [4.5, 7.5], v: [70, 105], a: [.24, .42], drift: 18, soft: 1, depth: 1 },
  near: { n: 22,  r: [10, 20],   v: [160, 250], a: [.26, .5], drift: 40, soft: 1, depth: 1.6 },
};
function prepare() {
  let s = 7;
  for (const k in SNOW) {
    const c = SNOW[k], R = rand(s++); const u = (a) => a[0] + R() * (a[1] - a[0]);
    c.f = Array.from({ length: c.n }, () => ({ x: R() * (W + 200) - 100, y: R() * (H + 100), r: u(c.r), v: u(c.v), a: u(c.a), p: R() * 6.283, w: .6 + R() * 1.2 }));
  }
  flake = [0, .35, 1].map(soft => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(228,236,252,1)'); g.addColorStop(soft === 0 ? .7 : soft === 1 ? .15 : .5, `rgba(228,236,252,${soft === 1 ? .8 : .95})`); g.addColorStop(1, 'rgba(228,236,252,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c });
  const R = rand(99); grain = document.createElement('canvas'); grain.width = grain.height = 512;
  const gx = grain.getContext('2d'), d = gx.createImageData(512, 512);
  for (let i = 0; i < d.data.length; i += 4) { const v = R() * 255 | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255 }
  gx.putImageData(d, 0, 0);
}
function zoom(k, push) { const s = 1 + push * k; ctx.setTransform(s, 0, 0, s, VANISH[0] * (1 - s), VANISH[1] * (1 - s)) }
function snow(k, t, push) {
  const c = SNOW[k]; zoom(c.depth, push);
  const sprite = flake[c.soft === 1 ? 2 : 1];
  for (const f of c.f) {
    const y = (f.y + f.v * t) % (H + 100) - 50;
    const x = f.x - 12 * c.depth * t + Math.sin(f.p + t * f.w) * c.drift;
    const fade = c.floor ? Math.max(0, Math.min(1, (c.floor - y) / 60)) : 1;
    ctx.globalAlpha = f.a * fade; const r = f.r * 1.5; ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
}
