// Which way the plough goes when asked to go one way: that way if it is open, else the open way nearest
// to it, and it holds to the way it has taken, so it rounds a wall and never dithers in front of it.
const STEP = Math.PI / 18, WIDE = 1.9, NARROW = 1.15;

export function makeSteer(walls) {
  // open for the next `far` metres, wide enough to pass?
  function open(u, v, a, far, here) {
    const x = Math.sin(a), y = Math.cos(a), need = Math.min(NARROW, Math.max(0.2, here - 0.2));
    for (let d = Math.min(1.5, far); ; d = Math.min(far, d + 1.3)) {
      // close by it may brush a gap's sides; further on it wants room
      if (walls.clear(u + x * d, v + y * d) < (d > 5 ? Math.min(WIDE, Math.max(need, here)) : need)) return false;
      if (d >= far) return true;
    }
  }
  const turn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  return function steer(s, want) {
    const here = walls.clear(s.u, s.v);
    // having turned aside, it wants a longer clear run before turning back
    // and the way asked for has to stay clear for a moment before it is taken up again, so it never flicks
    const clear = open(s.u, s.v, want, s.aside ? 9 : 6, here);
    s.free = clear ? s.free + 1 : 0;
    if (clear && (!s.aside || s.free > 6)) { s.aside = false; return (s.way = want); }
    if (s.aside && open(s.u, s.v, s.way, 3.5, here)) {
      // keep the way taken, but bend towards what is asked as the wall allows
      const lean = Math.sign(turn(want, s.way));
      for (let k = 3; k >= 1; k--) if (Math.abs(turn(want, s.way)) > k * STEP && open(s.u, s.v, s.way + lean * k * STEP, 8, here)) return (s.way += lean * k * STEP);
      return s.way;
    }
    const from = s.aside ? s.way : s.dir;
    for (const far of [6, 3.5, 1.5]) {
      let best = null, score = -1e9;
      for (let k = -18; k < 18; k++) {
        const a = want + k * STEP, value = Math.cos(k * STEP) + 0.8 * Math.cos(turn(a, from));
        if (value > score && open(s.u, s.v, a, far, here)) { score = value; best = a; }
      }
      if (best !== null) { s.aside = true; return (s.way = best); }
    }
    s.aside = true;
    return (s.way = from + Math.PI);
  };
}
