import * as THREE from 'three';
THREE.ColorManagement.enabled = false; // the look's hex values go to the screen as written

export const EXT = { u0: -320, u1: 320, v0: -340, v1: 480 }; // area the fields cover, metres
export const BARE = 2.1; // how far the ground drops when the snow goes
const el = (23 * Math.PI) / 180;
export const SUN = new THREE.Vector3(-0.54 * Math.cos(el), Math.sin(el), 0.84 * Math.cos(el)).normalize();

export const rand = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
export const hex = (h) => new THREE.Color(h);

export const shared = {
  uSun: { value: SUN },
  uTime: { value: 0 },
  uMelt: { value: null },
  uShadow: { value: null },
  uShadowMat: { value: new THREE.Matrix4() },
  uClip: { value: new THREE.Vector4() }, // window view: no ground in front of the wall (world normal, offset, on)
  uRaise: { value: 0 }, // window view: the far street stands as deep as the bank
  uHaze: { value: 1 }, // 0 from straight overhead
  uFine: { value: 1 }, // sparkle and grain: the first things a slow phone gives up
  uHide: { value: new THREE.Vector4() }, // what stands between the eye and the plough fades: screen x, y, its distance, radius
  uBlast: { value: new THREE.Vector4() }, // the dryer's wind: x, z, strength
  uEdge: { value: new THREE.Vector4() }, // the window view's single shadow edge: world normal, offset, on
};

// uv into the field textures from world x,z (z is south)
export const PARS = /* glsl */ `
uniform vec3 uSun; uniform float uTime; uniform sampler2D uMelt;
uniform highp sampler2DShadow uShadow; uniform mat4 uShadowMat;
vec2 fieldUv(vec3 w){ return vec2((w.x-(${EXT.u0.toFixed(1)}))/${(EXT.u1 - EXT.u0).toFixed(1)}, (-w.z-(${EXT.v0.toFixed(1)}))/${(EXT.v1 - EXT.v0).toFixed(1)}); }
float meltAt(vec3 w){ return texture(uMelt, fieldUv(w)).r; }
`;

export const LIGHT = /* glsl */ `
float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
uniform vec4 uEdge; uniform float uHaze, uFine;
float shadowAt(vec3 w, vec3 n){
  if(uEdge.w>.5){ float out_ = dot(w.xz, uEdge.xy) - uEdge.z;
    return max(smoothstep(-.7,.7, out_ + .12*sin(w.x*1.3+w.z*.9)), smoothstep(-8.,-14., out_)); }
  vec4 s = uShadowMat*vec4(w+n*.25,1.); vec3 p = s.xyz/s.w;
  if(p.x<0.||p.x>1.||p.y<0.||p.y>1.) return 1.;
  float a=0.; const float r=1.6/2048.;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) a+=texture(uShadow, vec3(p.xy+vec2(i,j)*r, p.z-.0015));
  return a/9.;
}
vec3 snowLight(vec3 w, vec3 n, float ao){
  float d = dot(n,uSun), lit = smoothstep(-.06,.26,d)*shadowAt(w,n);
  vec3 warm = mix(vec3(1.,.851,.761), vec3(.965,.937,.922), smoothstep(.1,.4,d));
  vec3 cool = mix(vec3(.545,.627,.824), vec3(.690,.745,.890), clamp(n.y,0.,1.));
  vec3 c = mix(cool, warm, lit);
  c = mix(c, vec3(.56,.62,.82), ao*(1.-.5*lit));
  c *= 1. + .018*sin(w.x*.53+2.*sin(w.z*.31))*sin(w.z*.47);
  vec3 q = w*22.; float s = step(.992, hash(floor(q))) * (1.-smoothstep(.15,.4,length(fract(q.xz)-.5))) * (1.-smoothstep(14.,32.,length(w-cameraPosition)));
  return c + s*lit*.35*uFine;
}
vec3 solidLight(vec3 albedo, vec3 w, vec3 n){
  float sun = max(dot(n,uSun),0.)*shadowAt(w,n);
  return albedo*(vec3(.80,.84,1.08)*(.82+.2*n.y) + vec3(1.35,1.0,.68)*sun);
}
// colour under the snow: a flat lit surface shows exactly its own hex
vec3 thawLight(vec3 albedo, vec3 w, vec3 n){ return solidLight(albedo, w, n)/vec3(1.34,1.25,1.37); }
vec4 finish(vec3 c, vec3 w, float a){
  float dist = length(w-cameraPosition);
  float haze = smoothstep(75.,430.,dist)*uHaze;
  c = mix(c, vec3(.890,.776,.784), haze*(1.-smoothstep(8.,60.,w.y)*.5));
  c += (hash(vec3(gl_FragCoord.xy, fract(uTime)*60.))-.5)*.022*uFine;
  return vec4(c,a);
}
`;

export function material(vertexShader, fragmentShader, uniforms = {}, extra = {}) {
  return new THREE.ShaderMaterial({ uniforms: { ...shared, ...uniforms }, vertexShader: PARS + vertexShader, fragmentShader: PARS + LIGHT + fragmentShader, ...extra });
}
export const depthMaterial = (vertexShader, uniforms = {}) =>
  new THREE.ShaderMaterial({ uniforms: { ...shared, uShadow: { value: null }, ...uniforms }, vertexShader: PARS + vertexShader, fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }', side: THREE.DoubleSide, colorWrite: false });
