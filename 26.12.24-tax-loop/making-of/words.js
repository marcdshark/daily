// Every word that reaches the screen, built from loop.json. Node checks the same functions.
import { smooth, head } from './take.js';
export const TAG = 'US TAX CODE';
export const LATER = 'sections later';
export const CLOSING = ['The crude oil tax', 'needs an inflation', 'number. It’s in', 'section 1.'];
export const section = st => '§ ' + st.section;
export function clip(title, max, measure) {
  if (measure(title) <= max) return title;
  let n = title.length;
  while (n > 1 && measure(title.slice(0, n).trimEnd() + '…') > max) n--;
  return title.slice(0, n).trimEnd() + '…';
}
// Passing stops, 6 to 11 s: only names that fit whole, each as the path lands on it, one at a time; the rest are numbers on the counter.
export function passStops(L) {
  const PASS = [];
  for (let stop = 4, free = 6.55; stop < 184; stop++) {
    if (L[stop].title.length > 18) continue;
    let a = 6, b = 11.1; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (head(m) < stop) a = m; else b = m; }   // when head reaches it
    const from = b - .2;
    if (from < free || from > 10.75) continue;
    if (PASS.length) PASS.at(-1).to = Math.min(from, PASS.at(-1).from + .5);
    PASS.push({ from, to: from + .5, stop }); free = from + .27;
  }
  PASS.at(-1).to = Math.min(11.05, PASS.at(-1).to);
  return PASS;
}
// Held names: stop number (1-based), time window, title lines, largest size, and where on screen it would like to be.
export const LABELS = [
  { stop: 184, from: 11.0, to: 12.15, lines: ['Child tax', 'credit'], size: [130, 130], like: [460, 500] },
  { stop: 280, quick: .09, from: 12.105, to: 13.65, lines: ['Golden parachute', 'payments'], size: [82, 74], like: [0, -60], inRing: true },
  { stop: 388, from: 13.72, to: 14.85, lines: ['Small aircraft on', 'nonestablished lines'], size: [76, 76], like: [0, -60], inRing: true, num: 72 },
  { stop: 549, quick: .07, from: 14.835, to: 16.05, lines: ['Natural', 'wine'], size: [112, 112], like: [0, -40], inRing: true },
];
export const back = first => 'Back at ' + section(first);



// The cards, 0 to 6 s: each title and each slice of law is the file's own. ref is the words that fire the arrow.
export const CARDS = [
  { title: ['Tax imposed'], before: '…under paragraph (2)(A), ', ref: 'section 63', after: '(c)(4)…' },
  { title: ['Taxable income', 'defined'], before: '…the deduction provided in ', ref: 'section 225', after: '…' },
  { title: ['Qualified overtime', 'compensation'], before: '…tip (as defined in ', ref: 'section 224', after: '(d))…' },
  { title: ['Qualified tips'], before: '…pursuant to ', ref: 'section 6041', after: '(d)(3)…' },
];
export const NEXT_TITLE = ['Information at', 'source'];
// The last card: the pick's full phrase, broken as in the look.
export const LAST = { lines: ['the cost-of-living', 'adjustment', 'determined under'], ref: 'section 1', after: '(f)(3)' };
