// Saves a first try, hands out one cached file of lines per country, and tells the page where you are.
import outlines from './outlines.json';
import { checkScore } from '../site/core.js';

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const where = request => /^[A-Z]{2}$/.test(request.cf?.country || '') ? request.cf.country : '';

async function save(request, env) {
  if (+request.headers.get('content-length') > 200_000) return json({ error: 'too big' }, 413);
  const raw = await request.text();
  if (raw.length > 200_000) return json({ error: 'too big' }, 413);
  let b;
  try { b = JSON.parse(raw); } catch { return json({ error: 'bad' }, 400); }
  const country = Object.hasOwn(outlines, b?.c) ? outlines[b.c] : null;
  const ok = country && Array.isArray(b.pts) && b.pts.length >= 8 && b.pts.length <= 4000
    && b.pts.every(p => Array.isArray(p) && num(p[0], -20000, 20000) && num(p[1], -20000, 20000) && num(p[2], 0, 600_000))
    && num(b.s, 0.001, 100) && num(b.tx, -100_000, 100_000) && num(b.ty, -100_000, 100_000)
    && Number.isInteger(b.score) && num(b.score, 0, 100);
  if (!ok) return json({ error: 'bad' }, 400);
  if (Math.abs(checkScore(b.pts, country, { s: b.s, tx: b.tx, ty: b.ty }) - b.score) > 15) return json({ error: 'score' }, 400);
  // Points are kept in the outline's own frame, so anyone's line can be laid over anyone's screen.
  const pts = b.pts.map(([x, y, t]) => [Math.round((x - b.tx) / b.s * 10) / 10, Math.round((y - b.ty) / b.s * 10) / 10, Math.round(t)]);
  await env.DB.prepare('INSERT INTO drawings (country, score, visitor, at, fit, points) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(b.c, b.score, where(request), Date.now(), JSON.stringify([b.s, b.tx, b.ty]), JSON.stringify(pts)).run();
  return json({ ok: true });
}

// The cut for joining everyone's faint lines follows the country: its circle's score less 3, and never under 30.
const LINES_FROM = cc => Math.max(30, Math.round(outlines[cc].base * 100) - 3);
async function build(cc, env) {
  const [counts, lines] = await env.DB.batch([
    env.DB.prepare('SELECT score, visitor = country AS local, COUNT(*) AS n FROM drawings WHERE country = ? GROUP BY score, local').bind(cc),
    env.DB.prepare('SELECT points FROM drawings WHERE country = ? AND score >= ? ORDER BY id DESC LIMIT 200').bind(cc, LINES_FROM(cc)),
  ]);
  const all = Array(101).fill(0), local = Array(101).fill(0);
  for (const r of counts.results) { all[r.score] += r.n; if (r.local) local[r.score] += r.n; }
  return {
    all, local,
    lines: lines.results.map(r => {
      const p = JSON.parse(r.points), step = Math.max(1, Math.ceil(p.length / 140));
      return p.filter((_, i) => i % step === 0).map(([x, y]) => [Math.round(x), Math.round(y)]);
    }),
  };
}

async function crowd(request, cc, env, ctx) {
  const key = new Request(new URL(`/api/crowd/${cc}`, request.url));
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;
  const res = json(await build(cc, env), 200, { 'cache-control': 'public, max-age=300' });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/draw' && request.method === 'POST') return save(request, env);
    const m = url.pathname.match(/^\/api\/crowd\/([A-Z]{2})$/);
    if (m && Object.hasOwn(outlines, m[1])) return crowd(request, m[1], env, ctx);
    if (url.pathname === '/') {
      // the visitor's country goes into the page, so their row is first from the first frame
      const page = await env.ASSETS.fetch(request);
      const res = new HTMLRewriter().on('html', { element: e => e.setAttribute('data-cc', where(request)) }).transform(page);
      res.headers.set('cache-control', 'no-store');
      res.headers.delete('etag');
      return res;
    }
    return env.ASSETS.fetch(request);
  },
};
