// The plough and the dryer (modelled in ../blender/vehicles.py), their paint, and the two cables.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { material, depthMaterial } from './common.js';

const uHot = { value: 0 }, uBeacon = { value: 0 };
const VERT = /* glsl */ `
varying vec3 vW; varying vec3 vN;
void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = mat3(modelMatrix)*normal; gl_Position = projectionMatrix*viewMatrix*w; }`;
// what a shiny thing sees: snow below, a pink evening above, one long soft window of light and the sun
const ENV = /* glsl */ `
vec3 env(vec3 r){
  vec3 c = mix(vec3(.66,.71,.87), vec3(.98,.93,.91), smoothstep(-.6,-.02,r.y));
  c = mix(c, vec3(.91,.76,.74), smoothstep(.0,.12,r.y));
  c = mix(c, vec3(.42,.47,.70), smoothstep(.15,.9,r.y));
  c += vec3(1.,.95,.9)*smoothstep(.34,.42,r.y)*smoothstep(.66,.56,r.y)*smoothstep(-.2,.6,-r.x)*.55;
  c += vec3(1.,.86,.7)*pow(max(dot(r,uSun),0.),90.)*1.6;
  return c;
}`;
function paint(kind, hex) {
  const uniforms = { uCol: { value: new THREE.Color(hex) }, uHot, uBeacon };
  const body = {
    // glossy: the only glossy thing in a matte world
    gloss: `float sun = max(dot(n,uSun),0.)*shadowAt(vW,n);
      c = uCol*(.80 + .08*n.y + .24*sun);
      float fr = .05 + .9*pow(1.-max(dot(n,v),0.),4.);
      c = mix(c, env(rf), fr*.75);
      c += vec3(1.,.9,.82)*pow(max(dot(rf,uSun),0.),60.)*.9;
      c += vec3(1.)*smoothstep(.42,.50,rf.y)*smoothstep(.70,.60,rf.y)*.28;`,
    chrome: `c = env(rf)*vec3(.92,.93,.96); c *= .55 + .45*smoothstep(-.5,.3,rf.y + .3*n.x);`,
    matte: `float sun = max(dot(n,uSun),0.)*shadowAt(vW,n);
      c = uCol*(.70 + .18*n.y + .42*sun) + uCol*pow(1.-max(dot(n,v),0.),3.)*.25;`,
    glass: `c = mix(uCol, env(rf), .35 + .5*pow(1.-max(dot(n,v),0.),3.));`,
    coil: `c = mix(uCol, vec3(1.,.46,.08), uHot) + vec3(.5,.42,.2)*uHot*pow(max(dot(n,v),0.),3.);`,
    beacon: `c = uCol*(.85 + .55*uBeacon*(.5+.5*sin(uTime*11.)));`,
  }[kind];
  const m = material(VERT, /* glsl */ `
    uniform vec3 uCol; uniform float uHot, uBeacon; varying vec3 vW; varying vec3 vN;
    ${ENV}
    void main(){
      vec3 n = normalize(vN)*(gl_FrontFacing?1.:-1.), v = normalize(cameraPosition-vW), rf = reflect(-v,n);
      vec3 c;
      ${body}
      gl_FragColor = finish(c, vW, 1.);
    }`, uniforms, { side: THREE.DoubleSide });
  return m;
}

export async function loadVehicles() {
  const paints = {
    red: paint('gloss', '#E0301E'), chrome: paint('chrome', '#d8d8e0'), black: paint('matte', '#24222b'), dark: paint('matte', '#1a1014'),
    coil: paint('coil', '#4a2c22'), yellow: paint('matte', '#FFC21A'), glass: paint('glass', '#2b4a70'), beacon: paint('beacon', '#FF8A14'),
  };
  const loader = new GLTFLoader();
  const casters = [], depth = depthMaterial(VERT);
  const get = async (name) => {
    const g = (await loader.loadAsync(`/models/${name}.glb`)).scene;
    g.traverse((o) => {
      if (!o.isMesh) return;
      o.material = paints[o.material.name] || paints.black;
      o.userData.depth = depth;
      o.frustumCulled = false;
      casters.push(o);
    });
    g.rotation.order = 'YXZ';
    return g;
  };
  const [plough, dryer] = await Promise.all([get('plough'), get('dryer')]);
  // the tow line, and the flex that trails off down the street, plugged into nothing
  const cable = (n, r) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 7 * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((n + 1) * 7 * 3), 3));
    const idx = [];
    for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) { const a = i * 7 + k; idx.push(a, a + 1, a + 8, a, a + 8, a + 7); }
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, paints.black);
    mesh.frustumCulled = false;
    mesh.userData.depth = depth;
    casters.push(mesh);
    const set = (points) => {
      const curve = new THREE.CatmullRomCurve3(points), P = g.attributes.position, N = g.attributes.normal;
      const d = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), o = new THREE.Vector3();
      for (let i = 0; i <= n; i++) {
        const c = curve.getPoint(i / n);
        curve.getTangent(i / n, d);
        side.set(-d.z, 0, d.x).normalize(); up.crossVectors(side, d).normalize();
        for (let k = 0; k <= 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          o.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
          P.setXYZ(i * 7 + k, c.x + o.x * r, c.y + o.y * r, c.z + o.z * r);
          N.setXYZ(i * 7 + k, o.x, o.y, o.z);
        }
      }
      P.needsUpdate = N.needsUpdate = true;
    };
    return { mesh, set };
  };
  const tow = cable(12, 0.16), flex = cable(60, 0.38);
  const group = new THREE.Group();
  group.add(plough, dryer, tow.mesh, flex.mesh);
  group.visible = false;
  return { group, plough, dryer, tow, flex, casters, hot: uHot, beacon: uBeacon };
}
