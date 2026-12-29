// The lens. First frame and street view: the bottom right corner falls out of focus.
// Window view: the glass is sharp and what lies well behind or in front of it softens, over a graded sky.
import * as THREE from 'three';

export function makeLens(renderer) {
  const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
  target.depthTexture = new THREE.DepthTexture(1, 1);
  const material = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: target.texture }, uDepth: { value: target.depthTexture }, uPx: { value: new THREE.Vector2() }, uTall: { value: 1 }, uFocus: { value: 0 }, uShade: { value: 0 }, uCorner: { value: 1 }, uFine: { value: 1 }, uNear: { value: 0.5 }, uFar: { value: 1400 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy,0.,1.); }',
    fragmentShader: `
      uniform sampler2D uMap, uDepth; uniform vec2 uPx; uniform float uTall, uFocus, uNear, uFar, uShade, uCorner, uFine; varying vec2 vU;
      float dist(vec2 u){ float z = texture2D(uDepth,u).r*2.-1.; return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
      // the sky has no surface, so the background colour is replaced by a graded one
      vec3 pick(vec2 u){
        vec3 c = texture2D(uMap,u).rgb;
        if(uFocus>0. && texture2D(uDepth,u).r>.99999) c = mix(vec3(.920,.790,.750), vec3(.600,.590,.730), smoothstep(.45,1.,u.y));
        return c;
      }
      void main(){
        float m;
        if(uFocus>0.){
          float d = dist(vU);
          m = smoothstep(uFocus*1.9, uFocus*6., d)*.55*uFine;
        } else {
          float y = 1. - (1.-vU.y)*uTall; // height within the 4:5 frame, which a tall screen extends downward
          m = smoothstep(.73,.93,vU.x) * smoothstep(.34,.13,y) * smoothstep(-.35,0.,y) * uCorner;
        }
        vec3 c = pick(vU);
        if(m>.01){
          for(int i=1;i<24;i++){
            float r = sqrt(float(i)/24.), a = float(i)*2.39996;
            c += pick(vU + vec2(cos(a),sin(a))*r*m*uPx);
          }
          c /= 24.;
        }
        // the dryer's shadow, round like its body, sliding in from the right until it covers the frame
        if(uShade>0.){
          float edge = 2.1 - uShade*2.5 + .55*pow((vU.y-.45)*1.5, 2.);
          c *= mix(vec3(1.), vec3(.30,.33,.50), smoothstep(edge-.07, edge+.07, vU.x));
        }
        // a little noise, or the evening sky shows its steps
        c += (fract(52.98*fract(dot(gl_FragCoord.xy, vec2(.0671,.00584))))-.5)/160.;
        gl_FragColor = vec4(c,1.);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);
  let sharpW = 1, sharpH = 1;
  return {
    resize(w, h) {
      target.setSize(w, h);
      material.uniforms.uPx.value.set(0.014, (0.014 * w) / h);
      sharpW = w; sharpH = h;
      material.uniforms.uTall.value = Math.max(1, h / (w * 1.25));
    },
    material,
    render(world, eye, focus) {
      material.uniforms.uFocus.value = focus;
      // the near corner only softens: more than this and its chimney smears
      const r = focus > 0 ? 0.014 : 0.0055;
      material.uniforms.uPx.value.set(r, (r * sharpW) / sharpH);
      renderer.setRenderTarget(target);
      renderer.render(world, eye);
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    },
  };
}
