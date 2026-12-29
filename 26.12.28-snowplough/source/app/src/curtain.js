// Falling powder between two views: it drops over the frame, the view changes behind it, and it falls away.
import * as THREE from 'three';
import { shared } from './common.js';

const LENGTH = 1.1;

export function makeCurtain(renderer) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uP: { value: 0 }, uTime: shared.uTime, uAspect: { value: 1 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy,0.,1.); }',
    fragmentShader: `
      uniform float uP, uTime, uAspect; varying vec2 vU;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      // one layer of falling flakes: every cell differs in whether, where, how big, how soft and how stretched
      float fall(vec2 p, float cells, float speed, float share, float seed){
        p += vec2(n(p*3.1+seed), n(p*2.7-seed))*.09; // bends the grid away
        vec2 g = p*vec2(cells, cells*.34);
        g.y += uTime*speed + h(vec2(floor(g.x), seed))*9.;
        vec2 i = floor(g), f = fract(g);
        float a = h(i+seed), b = h(i+seed+19.3), c = h(i+seed+41.7);
        vec2 d = (f - vec2(.3+.4*a, .3+.4*b)) * vec2(1., 1./(.34*(1.6+2.6*c))); // long downwards
        float r = .07 + .3*c*c;
        return step(1.-share, h(i+seed+4.7)) * (1.-smoothstep(r*(.1+.8*a), r+.04, length(d))) * (.45+.55*b);
      }
      float fbm(vec2 p){ return n(p)*.55 + n(p*2.3)*.3 + n(p*5.1)*.15; }
      void main(){
        vec2 p = vec2(vU.x*uAspect, vU.y);
        float billow = fbm(p*vec2(4.,2.6) + vec2(0., uTime*2.6));
        float front = vU.y + (billow-.5)*.65;
        // the leading edge falls until the frame is white, then the trailing edge falls
        float cover = smoothstep(-.12,.12, front - (1.45 - min(uP*2.,1.)*1.95));
        float clear = smoothstep(-.12,.12, front - (1.45 - max(uP*2.-1.,0.)*1.95));
        float a = cover*(1.-clear);
        // clouds drawn out downwards
        vec3 c = mix(vec3(.82,.855,.965), vec3(.99,.96,.95), smoothstep(.25,.8,fbm(p*vec2(8.,2.4) + vec2(0., uTime*5.))));
        float far = fall(p, 46., 17., .5, 1.), mid = fall(p, 23., 13., .42, 2.), near = fall(p, 9., 10., .34, 3.);
        c *= 1. - .035*fall(p, 31., 15., .4, 5.);
        c = mix(c, vec3(1.), clamp(far*.55 + mid*.8 + near*.9, 0., 1.));
        // loose flakes running ahead of the cloud
        float lead = smoothstep(-.45,0., front - (1.45 - min(uP*2.,1.)*1.95)) * (1.-clear);
        a = max(a, clamp(mid + near, 0., 1.)*lead*.9);
        gl_FragColor = vec4(c, a);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);
  let from = null, to = null, ready = null;
  return {
    get busy() { return from !== null; },
    // until() says when what lies behind is built: till then the powder keeps falling over the whole frame
    start(t, swap, until = () => true) { from = t; to = swap; ready = until; },
    // drawn once, unseen, so its shader is ready before the first key
    warm() { renderer.autoClear = false; renderer.render(scene, camera); renderer.autoClear = true; },
    update(t) {
      if (from === null) return false;
      let p = (t - from) / LENGTH;
      if (to && p >= 0.5 && !ready()) { from = t - 0.5 * LENGTH; p = 0.5; }
      material.uniforms.uP.value = p;
      if (to && p >= 0.5) { to(); to = null; }
      if (p >= 1) from = null;
      return false;
    },
    render() {
      if (from === null) return;
      const s = renderer.getSize(new THREE.Vector2());
      material.uniforms.uAspect.value = s.x / s.y;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = true;
    },
  };
}
