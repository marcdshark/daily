// Roof snow is cut into stiff chunks, each with a number. A small texture holds how far each has gone:
// it cracks free, slides to the eave, tips over it, falls and bursts. The shader moves it rigidly.
import * as THREE from 'three';
import { rand } from './common.js';

const SIDE = 192;
const LAST = 0.55; // seconds from the first crack to the burst

export function makeSlabs() {
  const data = new Uint8Array(SIDE * SIDE * 4);
  const tex = new THREE.DataTexture(data, SIDE, SIDE);
  tex.needsUpdate = true;
  const list = [{ u: 0, v: 1e9 }]; // number 0 never moves
  const rnd = rand(53);
  let gone = 0, live = [];
  return {
    uniform: { value: tex },
    side: SIDE,
    // where it is, which way its eave lies and how far
    add(u, v, du, dv, w) { if (list.length >= SIDE * SIDE) return 0; list.push({ u, v, du, dv, w, age: null }); return list.length - 1; },
    reset() { gone = 0; live = []; for (const s of list) s.age = null; data.fill(0); tex.needsUpdate = true; },
    gone: () => gone,
    total: () => list.length - 1,
    hung: () => undefined,
    update(t, dt, meltedAt, run, spray) {
      for (let i = 1; i < list.length; i++) {
        const s = list[i];
        if (s.age !== null || meltedAt(s.u, s.v) < 0.4) continue;
        s.age = -rnd() * 0.07; // nearly together: one event, not a row of dominoes
        live.push(i);
        gone++;
      }
      let dirty = false;
      live = live.filter((i) => {
        const s = list[i], was = s.age;
        s.age += dt;
        const q = Math.min(1, Math.max(0, s.age) / LAST);
        data[i * 4] = Math.round(q * 255);
        dirty = true;
        if (was < LAST * 0.88 && s.age >= LAST * 0.88) {
          const d = s.w * 0.7 + 1.6, x = s.u + s.du * d, z = -(s.v + s.dv * d);
          if (run.fine > 0.5 || i % 3 === 0) spray.powder(t, x, -0.4, z, s.du, -s.dv);
          if (run.fine > 0.5 && i % 2 === 0) spray.snow(t, x, 0.2, z, s.du * 4, -s.dv * 4);
        }
        return q < 1;
      });
      if (dirty) tex.needsUpdate = true;
    },
  };
}
