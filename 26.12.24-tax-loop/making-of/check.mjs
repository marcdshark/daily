// node --test check.mjs : the things a viewer would catch.
import test from 'node:test'; import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import * as k from './take.js';
import { LABELS, clip, CLOSING, CARDS, NEXT_TITLE, LAST, passStops } from './words.js';
const L = JSON.parse(readFileSync(new URL('../source/loop.json', import.meta.url))).loop;
test('766 stops in one loop', () => { assert.equal(L.length, 766); L.forEach((s, i) => assert.equal(s.next, L[(i + 1) % 766].section)); });
test('head and counter follow the pacing table', () => {
  for (const [t, stop] of [[6, 4], [8, 20], [11, 184], [12.5, 280], [13.75, 388], [15, 549], [16, 700], [17.2, 766], [18, 766]]) assert.ok(Math.abs(k.head(t) - (stop - 1)) < 1e-6, `t=${t}`);
  assert.equal(k.counter(17.2), 765); assert.equal(k.counter(6), 3);
});
test('speed only rises until the brake', () => {
  let last = 0; for (let t = 6.01; t < 15.999; t += 1 / 60) { const v = k.head(t + 1 / 120) - k.head(t - 1 / 120); assert.ok(v >= last - 1e-6, `t=${t.toFixed(2)}`); last = v; }
});
test('§ 1 is inside the frame by 13 s', () => { const [x, y] = k.toScreen(k.camera(13), k.ringPos(0)); assert.ok(x > 0 && x < k.W && y > 0 && y < k.H); });
test('head never leaves the frame', () => { for (let t = 6; t <= 18; t += 1 / 60) { const [x, y] = k.headScreen(t); assert.ok(x > 40 && x < k.W - 40 && y > 40 && y < k.H - 40, `t=${t.toFixed(2)} ${x} ${y}`); } });
test('the gap is 30 px at final framing', () => { assert.ok(Math.abs(k.ringPos(0)[0] - k.ringPos(765)[0] - 30) < .1); });
test('names and titles are the file’s own words', () => {
  for (const l of LABELS) assert.equal(l.lines.join(' '), L[l.stop - 1].title);
  for (const s of L) { const c = clip(s.title, 12, v => v.length); assert.ok(s.title.startsWith(c.replace('…', ''))); }
  assert.equal(CLOSING.join(' '), 'The crude oil tax needs an inflation number. It’s in section 1.');
});
test('the counter: 1 at 2.0 s, 2 at 3.7 s, 3 from 5.3 s, 765 from 17.2 s, 766 when the last arrow lands', () => {
  for (const [t, n] of [[0, 0], [1.9, 0], [2, 1], [3.69, 1], [3.7, 2], [5.3, 3], [6, 3], [17.2, 765], [21.04, 765], [21.05, 766], [24.9, 766]]) assert.equal(k.counter(t), n, `t=${t}`);
});
test('every slice of law on a card is in its section, cut at words, 8 at most, with the words that send you on', () => {
  CARDS.forEach((c, i) => {
    assert.equal(c.title.join(' '), L[i].title);
    const slice = (c.before + c.ref + c.after).replace(/^…|…$/g, '').trim(), q = L[i].quote, at = q.indexOf(slice);
    assert.ok(at >= 0, `card ${i}: ${slice}`); assert.ok(slice.split(/\s+/).length <= 8);
    assert.ok(at === 0 || /[\s(]/.test(q[at - 1]), 'starts inside a word');
    assert.equal(c.ref, 'section ' + L[i].next);
  });
  assert.equal(NEXT_TITLE.join(' '), L[4].title);
  assert.ok(L[765].quote.includes([...LAST.lines, LAST.ref].join(' ') + LAST.after)); assert.equal(LAST.ref, 'section ' + L[765].next);
});
test('the camera never jumps', () => {
  let prev;
  for (let t = 0; t < 25; t += 1 / 60) {
    const c = k.camera(t), p = k.toScreen(c, k.ringPos(c.s > 700 ? 765 : c.s));
    if (prev && t > 8) assert.ok(Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 200, `t=${t.toFixed(2)}`);
    prev = p;
  }
});
test('passing names are whole titles, each shown as the path lands on its stop, one at a time', () => {
  const P = passStops(L); assert.ok(P.length >= 5);
  P.forEach((p, i) => { assert.ok(L[p.stop].title.length <= 18); assert.ok(Math.abs(k.head(p.from + .2) - p.stop) < 1e-3); assert.ok(p.to > p.from && (!P[i + 1] || p.to <= P[i + 1].from)); });
});
