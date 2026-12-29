// The end of the world, seen coming: a high bank of drifted snow with heavy snow falling on it.
import * as THREE from 'three';
import { material, rand } from './common.js';

export function makeRim([cu, cv]) {
  const r = rand(7741), group = new THREE.Group();
  // a drift, not a ball: lopsided, with a few broad swellings
  const ball = new THREE.IcosahedronGeometry(1, 2), at = ball.attributes.position, p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    p.multiplyScalar(1 + 0.16 * Math.sin(p.x * 3.1 + p.z * 1.7) * Math.sin(p.z * 2.6 - p.y) + 0.09 * Math.sin(p.x * 5.3 - p.z * 4.1 + p.y * 2));
    at.setXYZ(i, p.x, p.y, p.z);
  }
  // three rows, each higher than the one in front
  const rows = [[311, 3, 8], [320, 9, 10], [332, 15, 13]];
  const lumps = [];
  for (const [radius, lift, size] of rows) {
    const n = Math.round((2 * Math.PI * radius) / (size * 0.8));
    for (let i = 0; i < n; i++) lumps.push({ a: ((i + r() * 0.6) / n) * Math.PI * 2, radius: radius + r() * 4, y: lift + r() * 3 - 1.5, s: size * (0.75 + r() * 0.5) });
  }
  const bank = new THREE.InstancedMesh(ball, material(/* glsl */ `
    varying vec3 vW; varying vec3 vN; varying float vUp;
    void main(){
      vec4 w = modelMatrix*instanceMatrix*vec4(position,1.);
      vW = w.xyz; vUp = position.y;
      vN = normalize(mat3(instanceMatrix)*(position/vec3(1.,.3,1.)));
      gl_Position = projectionMatrix*viewMatrix*w;
    }`, /* glsl */ `
    varying vec3 vW; varying vec3 vN; varying float vUp;
    void main(){
      // deep blue in the folds between the drifts, pale on the crowns
      float fold = 1.-smoothstep(-.1,.75,vUp);
      vec3 c = snowLight(vW, normalize(vN), 0.);
      c = mix(c, vec3(.47,.56,.80), fold*.85);
      gl_FragColor = finish(c, vW, 1.);
    }`), lumps.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  lumps.forEach((l, i) => {
    const u = cu + Math.sin(l.a) * l.radius, v = cv + Math.cos(l.a) * l.radius;
    bank.setMatrixAt(i, m.compose(new THREE.Vector3(u, l.y, -v), q.setFromAxisAngle(up, l.a + (r() - 0.5) * 0.7), new THREE.Vector3(l.s * 1.2, l.s * (0.4 + r() * 0.3), l.s * 0.9)));
  });
  bank.frustumCulled = false;

  // the snowfall that stands over it
  const N = 14000, seed = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) seed.set([r() * Math.PI * 2, 294 + r() * 30, r(), r()], i * 4);
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.instanceCount = N;
  const snow = new THREE.Mesh(geo, material(/* glsl */ `
    attribute vec4 seed; uniform vec2 uPin; varying vec2 vQ; varying float vA; varying vec3 vW;
    void main(){
      float fall = fract(seed.z - uTime*(.16+.12*seed.w));
      float a = seed.x + .006*sin(uTime*1.3+seed.w*20.);
      vec3 w = vec3(uPin.x + sin(a)*seed.y, fall*44., -(uPin.y + cos(a)*seed.y));
      vec4 v = viewMatrix*vec4(w,1.);
      v.xy += position.xy*vec2(.9, 1.6)*(.6+seed.w);
      vQ = position.xy*2.; vW = w;
      vA = smoothstep(0.,.08,fall)*(1.-smoothstep(.6,1.,fall));
      gl_Position = projectionMatrix*v;
    }`, /* glsl */ `
    varying vec2 vQ; varying float vA; varying vec3 vW;
    void main(){
      float d = length(vQ);
      float a = (1.-smoothstep(.45,1.,d))*vA;
      if (a < .01) discard;
      gl_FragColor = vec4(mix(vec3(1.), vec3(.82,.87,1.), d), a);
    }`, { uPin: { value: new THREE.Vector2(cu, cv) } }, { transparent: true, depthWrite: false }));
  snow.frustumCulled = false;
  snow.renderOrder = 5;
  group.add(bank, snow);
  return group;
}
