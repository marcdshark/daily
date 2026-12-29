// Steam off the melt, snow flung by the blade and the powder a chunk bursts into: one pool of soft points,
// each moved by its age.
import * as THREE from 'three';
import { material, rand } from './common.js';

export function makeSpray() {
  const N = 4000, rnd = rand(31);
  const g = new THREE.BufferGeometry();
  const P = new THREE.BufferAttribute(new Float32Array(N * 3), 3), V = new THREE.BufferAttribute(new Float32Array(N * 3), 3);
  const B = new THREE.BufferAttribute(new Float32Array(N * 3), 3); // born, kind (0 steam, 1 snow, 2 powder), size
  for (let i = 0; i < N; i++) B.setX(i, -99);
  g.setAttribute('position', P); g.setAttribute('vel', V); g.setAttribute('born', B);
  const m = material(
    /* glsl */ `
    attribute vec3 vel, born; uniform float uH; varying float vA; varying float vKind; varying vec3 vW; varying float vSeed;
    void main(){
      float a = uTime - born.x, life = born.y<.5 ? 2.8 : born.y<1.5 ? .9 : .75, t = a/life;
      vec3 p = position + vel*a;
      float grow = 1.;
      if(born.y>1.5){ p = position + vel*(1.-exp(-a*5.))/5.; grow = .55 + 1.1*(1.-exp(-a*6.)); }
      else if(born.y>.5) p.y -= 11.*a*a;
      else { p.xz += vec2(sin(a*1.7+position.x), cos(a*1.3+position.z))*.9*a + vec2(1.5,-.6)*a; grow = .7+1.6*t; }
      vA = (a<0.||t>1.) ? 0. : born.y<.5 ? .3*smoothstep(0.,.3,t)*(1.-t)*(1.-t*.4) : born.y<1.5 ? .95*(1.-t*t) : .9*(1.-smoothstep(.25,1.,t));
      vKind = born.y; vW = p; vSeed = position.x*1.7 + position.z;
      vec4 mv = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
      gl_PointSize = min(born.z*grow*uH*projectionMatrix[1][1]/max(1.,-mv.z), 240.);
    }`,
    /* glsl */ `
    varying float vA; varying float vKind; varying vec3 vW; varying float vSeed;
    void main(){
      vec2 q = gl_PointCoord-.5; float d = length(q)*2.;
      float soft = 1.-smoothstep(.55, 1., d);
      if(vKind<.5){ // a wisp: narrow, leaning, curling as it goes up, with no edge anywhere
        float bend = sin(q.y*7. + vSeed + uTime*1.6)*.11;
        vec2 w = vec2((q.x + bend + q.y*.25)*2.3, q.y*1.05);
        d = length(w)*2.; soft = pow(max(0., 1.-d), 1.4)*(.75+.25*sin(q.y*13. + vSeed*3.));
      } else if(vKind>1.5){ // a burst of powder: lumpy, white on top
        d *= 1. + .09*sin(atan(q.y,q.x)*3. + vSeed) + .06*sin(atan(q.y,q.x)*5. - vSeed*2.);
        soft = 1.-smoothstep(.35, 1., d);
      }
      if(vA<=0.||d>1.) discard;
      vec3 c = mix(vec3(1.,.97,.95), vec3(.84,.87,.98), smoothstep(-.3,.4,q.y - q.x*.5));
      gl_FragColor = vec4(c, vA*soft);
    }`,
    { uH: { value: 1000 } }, { transparent: true, depthWrite: false },
  );
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  points.renderOrder = 3;
  let next = 0, dirty = false;
  const spawn = (t, kind, x, y, z, vx, vy, vz, size) => {
    const i = next++ % N;
    P.setXYZ(i, x, y, z); V.setXYZ(i, vx, vy, vz); B.setXYZ(i, t, kind, size);
    dirty = true;
  };
  return {
    points,
    steam(t, x, y, z) { spawn(t + rnd() * 0.3, 0, x + rnd() * 2 - 1, y + 1.5, z + rnd() * 2 - 1, rnd() - 0.5, 2.2 + rnd() * 1.6, rnd() - 0.5, 5.5 + rnd() * 4); },
    snow(t, x, y, z, vx, vz) { spawn(t + rnd() * 0.05, 1, x + rnd() - 0.5, y + rnd() * 0.4, z + rnd() - 0.5, vx + rnd() * 3 - 1.5, 5 + rnd() * 6, vz + rnd() * 3 - 1.5, 0.3 + rnd() * 0.55); },
    powder(t, x, y, z, dx, dz) { spawn(t, 2, x + rnd() * 2 - 1, y + rnd(), z + rnd() * 2 - 1, dx * 6 + rnd() * 5 - 2.5, 2 + rnd() * 6, dz * 6 + rnd() * 5 - 2.5, 4 + rnd() * 3); },
    flush() { if (dirty) { P.needsUpdate = V.needsUpdate = B.needsUpdate = true; dirty = false; } },
    clear() { for (let i = 0; i < N; i++) B.setX(i, -99); B.needsUpdate = true; },
  };
}
