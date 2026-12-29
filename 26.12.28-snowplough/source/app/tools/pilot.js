// A scripted player, loaded into the page: lanes across the neighbourhood, then the nearest patch still white.
window.__pilot = (() => {
  let wp = 0, since = 0, way = null;
  return () => {
    const s = window.__run(), [ou, ov] = window.__origin;
    if (!way) {
      way = [];
      [-115, -60, -5, 50, 110].forEach((x, i) => { const ends = [ov - 125, ov, ov + 125]; (i % 2 ? [...ends].reverse() : ends).forEach((v) => way.push([ou + x, v])); });
    }
    if (s.phase === 'ready') window.__drive(0, 1);
    if (s.phase !== 'drive') return s;
    let [u, v] = way[wp % way.length];
    if (wp >= way.length) {
      const left = window.__blocks().filter((b) => !b.snapped && Math.hypot(b.u, b.v) < 150).sort((a, b) => Math.hypot(a.u - s.u, a.v - s.v) - Math.hypot(b.u - s.u, b.v - s.v));
      if (left.length) ({ u, v } = left[wp % Math.min(3, left.length)]);
    }
    window.__aim(u, v);
    since += 0.05;
    if (Math.hypot(s.u - u, s.v - v) < 25 || since > 12) { wp++; since = 0; }
    return s;
  };
})();
