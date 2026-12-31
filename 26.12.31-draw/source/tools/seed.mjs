// Made-up drawings for the LOCAL database only, to see the crowd lines and facts. Writes SQL to stdout.
import fs from 'node:fs';
const root = new URL('..', import.meta.url).pathname, code = process.argv[2] || 'IT';
const { outline } = JSON.parse(fs.readFileSync(root + `site/c/${code}.json`));
let seed = 7; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
console.log('DELETE FROM drawings;');
for (let i = 0; i < +(process.argv[3] || 60); i++) {
  const local = i % 2 === 0, amp = (local ? 25 : 70) * (0.4 + rnd()), a = rnd() * 6.28, b = rnd() * 6.28;
  const pts = outline.filter((_, j) => j % Math.ceil(outline.length / 120) === 0)
    .map(([x, y], j) => [Math.round(x + amp * Math.sin(j / 9 + a)), Math.round(y + amp * Math.cos(j / 13 + b)), j * 20]);
  const score = Math.max(5, Math.min(95, Math.round(95 - amp)));
  console.log(`INSERT INTO drawings (country, score, visitor, at, fit, points) VALUES ('${code}', ${score}, '${local ? code : 'DK'}', 0, '[1,0,0]', '${JSON.stringify(pts)}');`);
}
