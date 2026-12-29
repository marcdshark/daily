import * as THREE from 'three';
import { BARE, material, depthMaterial } from './common.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function noise(u, v) {
  return Math.sin(u * 0.13 + 1.3 + 2 * Math.sin(v * 0.07)) * Math.cos(v * 0.11 + 0.7 + 2 * Math.sin(u * 0.05)) * 0.6 + Math.sin(u * 0.41 + v * 0.23 + 3 * Math.sin(v * 0.031)) * 0.25 + Math.sin(u * 0.9 - v * 0.77) * 0.08;
}
// height of the snow surface: roads lie lower than gardens, drifts climb the walls, the lettering stays flat
export function snowHeight(sample, u, v, halfFlat) {
  const road = smooth(0.3, 0.7, sample(u, v, 0)), wall = sample(u, v, 1);
  const flat = halfFlat ? (1 - smooth(halfFlat, halfFlat + 2.5, Math.abs(u))) * smooth(-30, -22, v) * (1 - smooth(halfFlat > 10 ? 68 : 52, halfFlat > 10 ? 76 : 60, v)) : 0;
  const garden = 0.45 + noise(u, v) * 0.2; // a slight dip: enough to feel, too little to throw a dark bank
  let h = garden * (1 - road) + noise(u * 1.7, v * 1.7) * 0.05 * road;
  h += smooth(0.03, 0.55, wall) * (0.35 + 0.6 * road) * (1 + 0.3 * noise(u * 2.1, v * 2.1));
  return h * (1 - flat);
}

function axis(stops) { // [from, to, step]
  const out = [];
  for (const [a, b, s] of stops) { const n = Math.ceil((b - a) / s); for (let i = 0; i < n; i++) out.push(a + ((b - a) * i) / n); }
  out.push(stops[stops.length - 1][1]);
  return out;
}

const VERT = /* glsl */ `
attribute vec3 snowN; uniform float uRaise;
varying vec3 vW; varying vec3 vN; varying float vM;
void main(){
  vec3 p = position;
  vM = meltAt(p);
  // beside melted ground the snow does not stand as a wall: it slumps to a low rounded bank
  float e1 = meltAt(p+vec3(1.6,0.,0.)), w1 = meltAt(p-vec3(1.6,0.,0.)), n1 = meltAt(p-vec3(0.,0.,1.6)), s1 = meltAt(p+vec3(0.,0.,1.6));
  float ne = meltAt(p+vec3(2.6,0.,-2.6)), nw = meltAt(p+vec3(-2.6,0.,-2.6)), se = meltAt(p+vec3(2.6,0.,2.6)), sw = meltAt(p+vec3(-2.6,0.,2.6));
  float near = max(max(max(e1,w1),max(n1,s1))*.5 + (e1+w1+n1+s1)*.2, (ne+nw+se+sw)*.3);
  float slump = smoothstep(0.,.75,near);
  p.y = mix(p.y, min(p.y, ${(-BARE + 0.55).toFixed(2)}), slump);
  float depth = p.y + ${BARE.toFixed(2)};
  // a rounded wet bead at the edge, then down to the ground
  p.y -= smoothstep(.16,.86,vM)*depth;
  p.y += .24*exp(-pow((vM-.15)/.11, 2.));
  // close up, the street past the corner stands as deep as the bank under the window
  p.y += uRaise;
  vec3 lean = vec3(e1-w1 + (ne+se-nw-sw)*.5, 0., s1-n1 + (se+sw-ne-nw)*.5)*(1.-slump)*slump*2.;
  vW = p; vN = normalize(mix(snowN, vec3(0.,1.,0.), max(vM, slump)) + lean);
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
}`;

export function makeGround(fields, halfFlat, cut, pin) {
  const us = axis([[-460, -330, 7], [-330, -170, 2.6], [-170, -70, 1.8], [-70, 70, 0.7], [70, 170, 1.8], [170, 330, 2.6], [330, 460, 7]]);
  const vs = axis([[-430, -340, 7], [-340, -45, 2.6], [-45, 130, 0.7], [130, 250, 1.8], [250, 360, 2.6], [360, 560, 7]]);
  const nu = us.length, nv = vs.length;
  const pos = new Float32Array(nu * nv * 3), nor = new Float32Array(nu * nv * 3);
  const idx = new Uint32Array((nu - 1) * (nv - 1) * 6);
  // a high bank rings the end of the world, seen coming from far off
  const bank = (u, v) => smooth(302, 326, Math.hypot(u - pin[0], v - pin[1]) + 5 * noise(u * 0.4, v * 0.4)) * (15 + 5 * noise(u * 0.25 + 9, v * 0.25));
  const h = (u, v) => snowHeight(fields.sample, u, v, halfFlat) + bank(u, v);
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const u = us[i], v = vs[j], k = (j * nu + i) * 3;
      pos.set([u, h(u, v), -v], k);
      const e = 0.5, n = new THREE.Vector3(h(u - e, v) - h(u + e, v), 2 * e, h(u, v + e) - h(u, v - e)).normalize();
      nor.set([n.x, n.y, n.z], k);
    }
  let t = 0;
  for (let j = 0; j < nv - 1; j++)
    for (let i = 0; i < nu - 1; i++) { const a = j * nu + i; idx.set([a, a + 1, a + nu + 1, a, a + nu + 1, a + nu], t); t += 6; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('snowN', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));

  const uniforms = { uField: { value: fields.field }, uNames: { value: fields.names }, uColour: { value: fields.colour }, uCut: { value: cut.texture }, uCutRect: { value: cut.rect }, uNamesOn: { value: 1 } };
  const mat = material(VERT, /* glsl */ `
    uniform sampler2D uField, uNames, uColour, uCut; uniform vec4 uCutRect; uniform float uNamesOn;
    varying vec3 vW; varying vec3 vN; varying float vM;
    uniform vec4 uClip;
    void main(){
      if(uClip.w>.5 && dot(vW.xz, uClip.xy)>uClip.z) discard;
      vec2 uv = fieldUv(vW);
      vec4 f = texture(uField, uv);
      float alpha = 1.;
      vec2 cu = (vec2(vW.x,-vW.z)-uCutRect.xy)/uCutRect.zw;
      // sampled and differenced for every pixel: a derivative taken inside a branch drew a line at the mask's edge
      float c0 = texture(uCut, clamp(cu,0.,1.)).r * step(abs(cu.x-.5),.5) * step(abs(cu.y-.5),.5);
      float cw = max(fwidth(c0), 1e-4);
      if(vM<.5 && c0>0.){
        alpha = clamp((.5-c0)/cw+.5, 0., 1.);
        if(alpha<=0.) discard;
      }
      vec2 px = 1./vec2(textureSize(uNames,0));
      vec2 nuv = (vec2(vW.x,-vW.z)-vec2(-160.,-80.))/320.;
      float inN = step(abs(nuv.x-.5),.5)*step(abs(nuv.y-.5),.5);
      float n0 = texture(uNames, nuv).r*uNamesOn*inN;
      float nx = texture(uNames, nuv+vec2(px.x,0.)).r - texture(uNames, nuv-vec2(px.x,0.)).r;
      float ny = texture(uNames, nuv+vec2(0.,px.y)).r - texture(uNames, nuv-vec2(0.,px.y)).r;
      vec3 n = normalize(vN + vec3(nx,0.,-ny)*.8*(1.-vM)*uNamesOn*inN);
      // on and beside a street the snow is lit as if flat, so no bank can read darker than the road
      vec2 m2 = vec2(2.2/640.);
      float by = max(max(texture(uField, uv+vec2(m2.x,0.)).r, texture(uField, uv-vec2(m2.x,0.)).r), max(texture(uField, uv+vec2(0.,m2.y)).r, texture(uField, uv-vec2(0.,m2.y)).r));
      float street = smoothstep(.35,.65,f.r);
      n = normalize(mix(n, vec3(0.,1.,0.), smoothstep(.02,.3,max(by,f.r))*.9));
      vec3 c = snowLight(vW, n, smoothstep(0.,.9,f.g)*.45*(1.-street));
      // one cool ribbon the whole width of the street
      c *= mix(vec3(1.), vec3(.907,.965,1.056), street);
      // a building's shadow may cross a street, but never so hard that the street reads as two
      c = mix(c, max(c, vec3(.79,.845,.968)), street);
      c = mix(c, vec3(.545,.627,.824), n0*.58);
      vec3 bare = thawLight(texture(uColour, uv).rgb, vW, n)*(1.-f.g*.3);
      float m = smoothstep(.42,.72,vM + .05*sin(vW.x*.9+2.*sin(vW.z*.5))*sin(vW.z*.7+2.*sin(vW.x*.4)));
      c = mix(c, bare, m);
      // the edge is wet: darker, bluer, and it catches the low sun
      float wet = smoothstep(.03,.16,vM)*(1.-smoothstep(.5,.72,vM));
      if(wet>0.){
        vec3 nn = normalize(cross(dFdx(vW), dFdy(vW))), view = normalize(cameraPosition-vW);
        c = mix(c, c*vec3(.74,.84,.98), wet*.8);
        c += vec3(1.,.93,.86)*wet*(pow(max(dot(reflect(-view,nn), uSun),0.),10.)*.55 + .2*smoothstep(.1,.16,vM)*(1.-smoothstep(.16,.24,vM)));
      }
      gl_FragColor = finish(c, vW, alpha);
    }`, uniforms);
  mat.alphaToCoverage = true;
  const mesh = new THREE.Mesh(g, mat);
  mesh.userData.depth = depthMaterial(VERT);
  mesh.frustumCulled = false;
  return mesh;
}
