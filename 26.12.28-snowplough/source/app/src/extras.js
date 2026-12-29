// The red flag, falling flakes and the puff under each letter.
import * as THREE from 'three';
import { material, depthMaterial, rand } from './common.js';

export function makeFlag() {
  const group = new THREE.Group();
  const flat = (col, vert) => {
    const m = material(vert, /* glsl */ `
      uniform vec3 uCol; varying vec3 vW; varying float vS;
      void main(){ gl_FragColor = finish(uCol*(.93+.13*vS), vW, 1.); }`, { uCol: { value: col } }, { side: THREE.DoubleSide });
    return m;
  };
  const world = /* glsl */ `varying vec3 vW; varying float vS; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; vS=normalize(mat3(modelMatrix)*normal).x*-1.; gl_Position=projectionMatrix*viewMatrix*w; }`;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 14, 8), flat(new THREE.Color('#23202c'), world));
  pole.position.y = 5;
  const n = 20, pos = [], idx = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pos.push(t * 5.2, 1.7 * (1 - t), 0, t * 5.2, -1.7 * (1 - t), 0); }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const WAVE = /* glsl */ `
    varying vec3 vW; varying float vS;
    void main(){
      vec3 p = position; float ph = p.x*1.25 - uTime*7.;
      p.z += sin(ph)*.5*(p.x/5.2); p.y += sin(ph*.6)*.14*(p.x/5.2); vS = cos(ph)*(p.x/5.2);
      vec4 w = modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
    }`;
  const cloth = new THREE.Mesh(g, flat(new THREE.Color('#E0301E'), WAVE));
  cloth.position.set(0.1, 10.1, 0);
  pole.userData.depth = depthMaterial(/* glsl */ `void main(){
    vec3 p = position; p.xz *= max(1., .2/(.18*length(modelMatrix[0].xyz)));
    gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(p,1.); }`);
  cloth.userData.depth = depthMaterial(WAVE.replace(/varying vec3 vW; varying float vS;/, '').replace(/ vS = [^;]+;/, '').replace('vW=w.xyz; ', ''));
  group.add(pole, cloth);
  return group;
}

// snow banked round the foot of the pole, so it stands in the ground
export function makeCollar() {
  const g = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(1.25, 0.5, 1.25);
  const m = new THREE.Mesh(g, material(
    /* glsl */ `varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(normal/vec3(1.25,.5,1.25)); gl_Position=projectionMatrix*viewMatrix*w; }`,
    /* glsl */ `varying vec3 vW; varying vec3 vN; void main(){ gl_FragColor = finish(snowLight(vW, normalize(vN), 0.)*mix(vec3(.9,.92,.98), vec3(1.), normalize(vN).y), vW, 1.); }`,
  ));
  m.visible = false;
  return m;
}

export function makeFlakes() {
  const rnd = rand(5), N = 340, pos = [], size = [];
  for (let i = 0; i < N; i++) {
    const layer = i < 15 ? 0 : i < 130 ? 1 : 2; // near and soft, middle, far
    const z = layer === 0 ? 3 + rnd() * 7 : layer === 1 ? 14 + rnd() * 30 : 45 + rnd() * 90;
    pos.push(rnd(), rnd(), z);
    size.push(layer === 0 ? 0.08 + rnd() * 0.08 : layer === 1 ? 0.09 : 0.14);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
  const m = material(
    /* glsl */ `
    attribute float size; uniform float uH, uNear, uThin; varying float vSoft; varying vec3 vW;
    void main(){
      float z = position.z; float h = z*1.3;
      float x = fract(position.x + sin(uTime*.6+position.y*30.)*.015 + uTime*.006)*2.-1.;
      float y = fract(position.y - uTime*(.55+position.x*.3)/h)*2.-1.;
      if(z<12. && y>-.45) x = sign(x)*(.62+.38*abs(x)); // the middle stays clear above the foreground
      vec4 mv = vec4(x*1.08*z/projectionMatrix[0][0], y*1.08*z/projectionMatrix[1][1], -z, 1.); // fills the lens, whatever its shape
      vW = cameraPosition; vSoft = z<12. ? 1. : 0.;
      gl_Position = projectionMatrix*mv;
      gl_PointSize = size*uH*projectionMatrix[1][1]/z*(1.+vSoft*1.4);
      if(z<14. && uNear<.5) gl_PointSize = 0.;
      // once the colour is up: the big near ones go, and most of the rest
      if(uThin>0. && fract(position.x*91.7 + position.y*47.3) < uThin*(z<14. ? 1.3 : .75)) gl_PointSize = 0.;
    }`,
    /* glsl */ `
    varying float vSoft; varying vec3 vW;
    void main(){
      float d = length(gl_PointCoord-.5)*2.;
      float a = (1.-smoothstep(vSoft>.5?.15:.45, 1., d))*(vSoft>.5?.6:.85);
      // near ones carry their blue shade side, or they vanish on white snow
      vec3 c = vSoft>.5 ? mix(vec3(1.,.985,.98), vec3(.74,.80,.95), smoothstep(-.3,.45,gl_PointCoord.y-.5+(gl_PointCoord.x-.5)*.5)) : vec3(1.,.985,.98);
      gl_FragColor = vec4(c, a);
    }`,
    { uH: { value: 1000 }, uNear: { value: 1 }, uThin: { value: 0 } },
    { transparent: true, depthWrite: false },
  );
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  return p;
}

export function makePuffs() {
  const rnd = rand(9), N = 900, seed = [];
  for (let i = 0; i < N; i++) seed.push(rnd() * 2 - 1, rnd(), rnd() * 2 - 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  g.setAttribute('born', new THREE.BufferAttribute(new Float32Array(N).fill(-99), 1));
  const m = material(
    /* glsl */ `
    attribute float born; uniform float uH; varying float vA;
    void main(){
      float a = uTime-born; vec3 p = position; p.y += a*2.2 - a*a*2.4;
      vA = (a<0.||a>.9) ? 0. : (1.-a/.9)*.85;
      vec4 mv = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
      gl_PointSize = (.3+a*.5)*uH*projectionMatrix[1][1]/-mv.z*.5;
    }`,
    /* glsl */ `varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; if(vA<=0.) discard; gl_FragColor=vec4(.98,.96,.97,(1.-smoothstep(.2,1.,d))*vA); }`,
    { uH: { value: 1000 } },
    { transparent: true, depthWrite: false },
  );
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  let next = 0;
  const burst = (l, t) => {
    const P = g.attributes.position, B = g.attributes.born;
    for (let i = 0; i < 40; i++) {
      const k = (next++ % N), x = seed[k * 3], y = seed[k * 3 + 1], z = seed[k * 3 + 2];
      P.setXYZ(k, l.c[0] + x * 1.8, 0.2 + y * 1.1, -(l.c[1] + z * l.h * 0.55));
      B.setX(k, t + y * 0.05);
    }
    P.needsUpdate = B.needsUpdate = true;
  };
  return { points: p, burst, clear() { g.attributes.born.array.fill(-99); g.attributes.born.needsUpdate = true; } };
}
