import { W, H, CX, CY, R0, N, GAP, DTH, G, theta, ringPos, clamp, smooth, mix, head, counter, landTimes, zoom, camera, toScreen, heading, FOCAL, boost, whip, HIT } from './take.js';
import { TAG, CLOSING, LATER, back, section, clip, LABELS, passStops } from './words.js';
import * as cards from './cards.js';
const q = new URLSearchParams(location.search);
const INK = [13 / 255, 58 / 255, 43 / 255], HOT = [229 / 255, 64 / 255, 27 / 255], PAPER = [228 / 255, 236 / 255, 218 / 255];
const css = { ink: '#0d3a2b', hot: '#e5401b', paper: '#e4ecda' };
const SS = 2, SHUTTER = .5 / 60, END = 25;
const data = await (await fetch('loop.json')).json(), L = data.loop, PASS = passStops(L);
for (const w of [500, 600, 700, 800, 900]) { const f = new FontFace('Besley', `url(fonts/besley-${w}.woff2)`, { weight: w }); document.fonts.add(await f.load()); }

const num = s => parseInt(s, 10);
const jump = i => Math.log1p(Math.abs(num(L[i].section) - num(L[(i + 1) % N].section))) / Math.log1p(9800);
const J = Array.from({ length: N }, (_, i) => jump(i));

// ---------- GL ----------
const gl = c.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float targets');
function prog(vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
    gl.attachShader(p, o);
  }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = n => gl.getUniformLocation(p, n); return { p, u };
}
// The camera in GLSL: toScreen() of take.js, and its inverse on the sheet. Points arrive relative to the target.
const camera3 = `uniform float z;uniform vec2 yaw,pitch,target,pivot;  // yaw, pitch as (cos, sin)
vec3 proj(vec3 p){vec3 a=p*z;vec2 d=vec2(a.x*yaw.x+a.y*yaw.y,-a.x*yaw.y+a.y*yaw.x);
 float k=${FOCAL}./max(150.,${FOCAL}.-d.y*pitch.y-a.z*pitch.x);return vec3(vec2(${CX}.,${CY}.)+pivot+vec2(d.x,d.y*pitch.x-a.z*pitch.y)*k,k);}
vec2 sheetAt(vec2 s){vec2 q=s-vec2(${CX}.,${CY}.)-pivot;float dy=q.y*${FOCAL}./(pitch.x*${FOCAL}.+q.y*pitch.y);
 float dx=q.x*(${FOCAL}.-dy*pitch.y)/${FOCAL}.;return vec2(dx*yaw.x-dy*yaw.y,dx*yaw.y+dy*yaw.x);}  /* screen px on the sheet, unturned */`;
const bez = `vec3 B(float t){float u=1.-t;return u*u*u*a0+3.*u*u*t*a1+3.*u*t*t*a2+t*t*t*a3;}`;
const clipGap = `uniform float gapOn;  // the gap is a slot in the world, so nothing on the sheet or above it enters
void cut(vec2 wp,float up){vec2 w;if(up>.01)w=target+wp;else{vec2 s=vec2(gl_FragCoord.x/${SS}.,${H}.-gl_FragCoord.y/${SS}.);w=target+sheetAt(s)/z;}
 if(gapOn>0.&&abs(w.x)<${GAP / 2}.&&w.y>${R0 * .6})discard;}`;
const toClip = `vec4 clipPos(vec2 s){return vec4(s.x/${W}.*2.-1.,1.-s.y/${H}.*2.,0,1);}`;
const SEG = 40;
const attrs = `layout(location=0)in vec3 a0;layout(location=1)in vec3 a1;layout(location=2)in vec3 a2;layout(location=3)in vec3 a3;layout(location=4)in vec4 col;layout(location=5)in vec3 fw;`;
// Things blur by their distance from the head, and fade into haze far away, as much as the camera is tipped.
const air = `uniform float tip;uniform vec2 headAt;`;
const stroke = prog(`${attrs}
out float d;out float hw;out float bl;out vec4 vc;out vec2 wp;out float up;${camera3}${air}${bez}${toClip}
void main(){float t=float(gl_VertexID/2)/${SEG}.*fw.x;float side=float(gl_VertexID%2)*2.-1.;vec3 q=B(t),p=proj(q);
 vec2 g=proj(B(t+.004)).xy-proj(B(t-.004)).xy;if(dot(g,g)<1e-6)g=proj(a3).xy-proj(a0).xy;
 vec2 n=normalize(vec2(-g.y,g.x));hw=fw.y*p.z*.5;
 bl=fw.z+tip*4.*clamp((length(q.xy-headAt)*z-650.)/750.,0.,1.);
 float e=hw+bl+1.;d=side*e;vc=col;vc.a*=mix(1.,smoothstep(.25,.72,p.z),tip*.75);wp=q.xy;up=q.z;gl_Position=clipPos(p.xy+n*side*e);}`,
  `in float d;in float hw;in float bl;in vec4 vc;in vec2 wp;in float up;out vec4 o;${camera3}${clipGap}
void main(){cut(wp,up);float a;
 if(bl<.6)a=clamp((min(hw,abs(d)+.25)-max(-hw,abs(d)-.25))*2.,0.,1.);
 else a=smoothstep(0.,1.,clamp((hw+bl-abs(d))/(2.*bl),0.,1.))*min(1.,(2.*hw+1.5)/(bl+2.*hw));
 a*=vc.a;o=vec4(vc.rgb*a,a);}`);
const fill = prog(`${attrs}
out vec4 vc;out vec2 wp;out float up;${camera3}${bez}${toClip}
void main(){int k=gl_VertexID;vec3 p=(k%3==0)?mix(a0,a3,.5):B(float(k/3+(k%3==2?1:0))/${SEG}.);vc=col;wp=p.xy;up=p.z;gl_Position=clipPos(proj(p).xy);}`,
  `in vec4 vc;in vec2 wp;in float up;out vec4 o;${camera3}${clipGap}void main(){cut(wp,up);o=vec4(vc.rgb*vc.a,vc.a);}`);
const solid = prog(`layout(location=0)in vec2 p;${toClip}void main(){gl_Position=clipPos(p);}`, `uniform vec4 col;out vec4 o;void main(){o=vec4(col.rgb*col.a,col.a);}`);
const quad = `out vec2 uv;void main(){vec2 p=vec2(gl_VertexID%2,gl_VertexID/2);uv=p;gl_Position=vec4(p*2.-1.,0,1);}`;
const paperP = prog(quad, `uniform sampler2D ghost,ghostNear,ghostCard,ghostEnd;uniform float cardK,endK;uniform vec2 headPx;uniform vec3 g;in vec2 uv;out vec4 o;uniform float tip;${camera3}
void main(){vec2 s=vec2(uv.x*${W}.,(1.-uv.y)*${H}.);vec3 c=vec3(${PAPER});
 // sketch's pool of light: warm near-white at 42%,40%, grey-green corners
 float r=length(s-mix(vec2(${W * .42},${H * .4}),vec2(${W * .5},${H * .5}),clamp((length(s-vec2(${W * .42},${H * .4}))-100.)/1150.,0.,1.)));
 float k=clamp((r-100.)/1150.,0.,1.);
 vec4 st=k<.55?mix(vec4(1.,1.,.957,.75),vec4(.894,.925,.855,0.),k/.55):mix(vec4(.894,.925,.855,0.),vec4(.47,.588,.47,.55),(k-.55)/.45);
 c=mix(c,st.rgb,st.a);
 vec2 t=(sheetAt(s)/g.z+vec2(${CX},${CY})-g.xy)/vec2(4096.,2048.);
 float near=tip*(1.-smoothstep(250.,800.,length(s-headPx)));
 float a=mix(texture(ghost,t,tip*abs(uv.y-.45)).a*.11,texture(ghostNear,t).a*.12,near);a=mix(a,texture(ghostCard,t).a*.15,cardK);a=mix(a,texture(ghostEnd,t).a*.115,endK);c=mix(c,vec3(${INK}),a);
 // tipped: the far side lifts into haze, the near side falls into shade
 float v=1.-uv.y;c=mix(c,vec3(.98,.99,.93),tip*.9*(1.-smoothstep(0.,.55,v)));c=mix(c,vec3(.24,.37,.29),tip*.3*smoothstep(.6,1.,v));o=vec4(c,1);}`);
const copyP = prog(quad, `uniform sampler2D tex;uniform float k;uniform int box;in vec2 uv;out vec4 o;
void main(){o=texture(tex,uv)*k;}`);
const finalP = prog(quad, `uniform sampler2D acc,text,grain,sharp,card;uniform float k;in vec2 uv;out vec4 o;
void main(){vec3 c=texture(acc,uv).rgb*k;vec4 h=texture(sharp,uv);c=c*(1.-h.a)+h.rgb;vec4 q=texture(card,vec2(uv.x,1.-uv.y));c=c*(1.-q.a)+q.rgb;vec4 t=texture(text,vec2(uv.x,1.-uv.y));c=c*(1.-t.a)+t.rgb;
 c+=(texelFetch(grain,ivec2(gl_FragCoord.xy),0).r-.5)*(14./255.);const vec3 ink=vec3(13.,58.,43.)/255.,lum=vec3(.2126,.7152,.0722);if(dot(c,lum)<dot(ink,lum))c=ink;o=vec4(c,1);}`);

function tex(w, h, internal, format, type, filter, data = null, wrap = gl.CLAMP_TO_EDGE) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}
const fbo = t => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };
const sceneT = tex(W * SS, H * SS, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR), sceneF = fbo(sceneT);
const accT = tex(W, H, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR), accF = fbo(accT);
const sharpT = tex(W * SS, H * SS, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR), sharpF = fbo(sharpT);
const textT = tex(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gn = new Uint8Array(W * H * 4); for (let i = 0; i < gn.length; i += 4) { gn[i] = rnd() * 256; gn[i + 3] = 255; }
const grainT = tex(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST, gn);

// Ghost law text: the file's quotes, blurred past reading. A repeating tile, in two blurs: the lighter one near the head.
const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
function ghost(blur, size = 58, rows = 24) {
  const gh = new OffscreenCanvas(4096, 2048), gx = gh.getContext('2d', { willReadFrequently: true });
  gx.filter = `blur(${blur}px)`; gx.fillStyle = '#000'; gx.font = `400 ${size}px Besley`;
  for (let row = 0, i = 20; row < rows; row++) {
    let s = ''; while (gx.measureText(s).width < 4400) s += L[i++ % N].quote + ' ';
    const y = row * 2048 / rows + size, x = -(row * 397 % 900);
    for (const dx of [0, 4096]) for (const dy of [-2048, 0, 2048]) gx.fillText(s, x + dx, y + dy);
  }
  const t = tex(4096, 2048, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, null, gl.REPEAT);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, gh);
  gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 16);
  return t;
}
const ghostT = ghost(11), ghostNearT = ghost(5), ghostCardT = ghost(8), ghostEndT = ghost(4, 58, 22);
// The ghost slides with a fraction of the head's screen travel (a table, so it stays a function of t).
const slide = [[0, 0]];
for (let k = 1; k <= 18 * 120; k++) {
  const t = k / 120, ds = head(t) - head(t - 1 / 120), a = theta(head(t)), px = ds * R0 * DTH * zoom(t) * .06;
  const p = slide[k - 1]; slide.push([p[0] - Math.sin(a) * px, p[1] + Math.cos(a) * px]);
}
const ghostAt = t => { const k = clamp(t * 120, 0, slide.length - 1), i = Math.floor(k), j = Math.min(i + 1, slide.length - 1); return [mix(slide[i][0], slide[j][0], k - i), mix(slide[i][1], slide[j][1], k - i)]; };

// ---------- geometry ----------
const MAX = 8000, inst = new Float32Array(MAX * 19), buf = gl.createBuffer(), vao = gl.createVertexArray();
gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
[[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 3, 36], [4, 4, 48], [5, 3, 64]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 76, o); gl.vertexAttribDivisor(l, 1); });
const solidVao = gl.createVertexArray(), solidBuf = gl.createBuffer();
gl.bindVertexArray(solidVao); gl.bindBuffer(gl.ARRAY_BUFFER, solidBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const empty = gl.createVertexArray();

// Tallest petal in world units by zoom: about 300-450 px on screen all the way out, 150 at the final framing.
const CROWN = [[1, 150], [3, 82], [6, 50], [13, 27], [30, 13], [60, 6.6], [180, 3.0]].map(k => k.map(Math.log));
function crown(z) {
  const x = clamp(Math.log(z), CROWN[0][0], CROWN.at(-1)[0]); let i = 0; while (x > CROWN[i + 1][0]) i++;
  return Math.exp(mix(CROWN[i][1], CROWN[i + 1][1], (x - CROWN[i][0]) / (CROWN[i + 1][0] - CROWN[i][0])));
}
// Petal i's four control points in the world at zoom z: flat up close, rising as the camera pulls back.
const farness = z => smooth(Math.log(40 / z) / Math.log(40 / 1.3));
// al is how far the arc stands off the sheet: 90 degrees in flight, 0 once it has fallen into its loop.
function petal(i, z, al = 0, tall = 1) {
  const a = theta(i), b = theta(i + 1), m = (a + b) / 2, u = farness(z);
  const h = crown(z) * (.12 + .88 * J[i]);
  const wide = mix(.2 * DTH, .105, u * u * u), narrow = mix(.14 * DTH, wide, u * u * u * u);
  const low = z > 90 && al > .2 ? Math.min(1, 300 / (h * z)) : 1;   // the first jumps stay under the counter
  const w = mix(wide, narrow, Math.max(0, Math.sin(al))), q = h * low * 1.333 * mix(1, tall, Math.max(0, Math.sin(al))), r = R0 + q * Math.cos(al), up = q * Math.sin(al);
  const P = (t, rad, hh) => [Math.cos(t) * rad, Math.sin(t) * rad, hh];
  return [P(a, R0, 0), P(m + w, r, up), P(m - w, r, up), P(b, R0, 0)];
}
const FALL = .35;
function stand(i, t) {
  const u = (t - landTimes[i]) / FALL;
  if (u < 0) return Math.PI / 2;
  if (u < 1) return Math.PI / 2 * (1 - Math.pow(u, 2.2));
  return u < 1.7 ? .11 * Math.sin(Math.PI * (u - 1) / .7) : 0;   // the small settle
}
const bezAt = (P, t) => { const u = 1 - t; return [0, 1, 2].map(k => u * u * u * P[0][k] + 3 * u * u * t * P[1][k] + 3 * u * t * t * P[2][k] + t * t * t * P[3][k]); };
let n = 0;
// Control points go up relative to the camera's target, so float precision holds at 180x.
function push(cam, pts, col, alpha, f, width, blur = 0) {
  // drop anything that reaches behind the camera
  const S = Math.sin(cam.pitch), cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  for (const p of pts) if (FOCAL - (-(p[0] - cam.c[0]) * sy + (p[1] - cam.c[1]) * cy) * cam.z * S < 180) return;
  if (n >= MAX) throw new Error('too many instances');
  let o = n * 19; for (const p of pts) { inst[o++] = p[0] - cam.c[0]; inst[o++] = p[1] - cam.c[1]; inst[o++] = p[2] || 0; }
  inst.set([col[0], col[1], col[2], alpha, f, width, blur], o); n++;
}
const tipOf = cam => clamp(cam.pitch / (60 * Math.PI / 180));
function look(p, cam, gapOn) {
  gl.useProgram(p.p); gl.uniform1f(p.u('z'), cam.z); gl.uniform2f(p.u('yaw'), Math.cos(cam.yaw), Math.sin(cam.yaw));
  gl.uniform2f(p.u('pitch'), Math.cos(cam.pitch), Math.sin(cam.pitch)); gl.uniform2f(p.u('target'), ...cam.c); gl.uniform2f(p.u('pivot'), ...cam.o);
  gl.uniform1f(p.u('gapOn'), gapOn); gl.uniform1f(p.u('tip'), tipOf(cam));
  const hp = ringPos(cam.s); gl.uniform2f(p.u('headAt'), hp[0] - cam.c[0], hp[1] - cam.c[1]);
}
function draw(p, verts, mode, cam, gapOn) {
  look(p, cam, gapOn); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, n * 19); gl.drawArraysInstanced(mode, 0, verts, n);
}
function poly(pts, col, a = 1) {
  gl.useProgram(solid.p); gl.uniform4f(solid.u('col'), col[0], col[1], col[2], a);
  gl.bindVertexArray(solidVao); gl.bindBuffer(gl.ARRAY_BUFFER, solidBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts.flat()), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, pts.length);
}
// Arrow head with its tip at p: it trails behind, so it never pokes past the stop it has reached.
function arrowHead(p, ang, s, col, floor) {
  const R = ([x, y]) => [p[0] + Math.cos(ang) * x - Math.sin(ang) * y, p[1] + Math.sin(ang) * x + Math.cos(ang) * y];
  const tip = R([0, 0]), up = R([-s, -s * .48]), notch = R([-s * .76, 0]), dn = R([-s, s * .48]);
  let pts = [tip, up, notch, tip, notch, dn];
  if (floor) { const low = Math.min(...pts.map(q => (q[0] - floor.at[0]) * floor.n[0] + (q[1] - floor.at[1]) * floor.n[1])); if (low < 0) pts = pts.map(q => [q[0] - low * floor.n[0], q[1] - low * floor.n[1]]); }
  poly(pts, col);
}

// The arrowhead rides the tip of the arc being drawn, then moves to the ring in one go, as an arrow lands near 7.7 s.
export const HEAD_TO_RING = landTimes[Math.floor(head(7.7)) - 1];
// How much of arrow i belongs to the sharp layer: the ones by the head, while the camera is tipped and on the move.
const sharpness = (i, s, z, tip) => (1 - smooth(((s - i - 1) * R0 * DTH * z - 260) / 220)) * clamp(tip * 3);   // not used past 17.8 s: the dive needs its blur

// The re-run: a bright head runs all 766 stops once the whole ring is in frame.
export const rerun = t => 850 * clamp((t - 22.02) / .9);
const TRAIL = 80;
// ---------- one moment of lines ----------
// pass 'take' is averaged over the shutter; pass 'sharp' is drawn once, at the middle of the frame, over it.
function lines(t, pass) {
  const cam = camera(t), { s, z } = cam, sharp = pass === 'sharp', tip = tipOf(cam);
  const S = p => toScreen(cam, p), vis = smooth((t - 6.25) / .55), closed = smooth((t - 21.4) / .7), run = rerun(t);
  gl.bindFramebuffer(gl.FRAMEBUFFER, sharp ? sharpF : sceneF); gl.viewport(0, 0, W * SS, H * SS);
  if (sharp) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  else {
    gl.disable(gl.BLEND); look(paperP, cam, 0);
    [['ghost', ghostT], ['ghostNear', ghostNearT], ['ghostCard', ghostCardT], ['ghostEnd', ghostEndT]].forEach(([name, tx], k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, tx); gl.uniform1i(paperP.u(name), k); });
    gl.activeTexture(gl.TEXTURE0);
    const gz = Math.pow(z, .045), gs = ghostAt(t), pan = -700 * (whip(0, t) + whip(1, t) + whip(2, t));
    gl.uniform2f(paperP.u('headPx'), ...S(ringPos(s)).slice(0, 2));
    gl.uniform1f(paperP.u('cardK'), 1 - smooth((t - 6) / .9)); gl.uniform1f(paperP.u('endK'), smooth((t - 21.3) / .9));
    gl.uniform3f(paperP.u('g'), gs[0] + pan, gs[1] - (t >= 18 ? cam.o[1] / gz : 0), gz); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);   // ink over ink: overlaps go to ink and no further
  if (vis <= 0) return;
  const part = i => { const w = sharpness(i, s, z, tip) * (1 - smooth((t - 17.6) / .4)); return sharp ? w : 1 - w; }, share = i => part(i) * vis;

  // which arrows: all that have started
  const cur = Math.min(Math.floor(s), N - 2), f = s - cur, ids = [], tall = boost(t);
  for (let i = 0; i <= cur; i++) if ((i < cur || f > 0) && share(i) > 0) {
    const al = i < cur ? stand(i, t) : (t >= 17.2 ? stand(i, t) : Math.PI / 2), W3 = petal(i, z, al, tall), P = W3.map(S);
    if (Math.max(...P.map(p => p[0])) < -60 || Math.min(...P.map(p => p[0])) > W + 60 || Math.max(...P.map(p => p[1])) < -60 || Math.min(...P.map(p => p[1])) > H + 60) continue;
    ids.push([i, W3, i < cur ? 1 : f, al, share(i)]);
  }
  const close = smooth(Math.log(z / 1.3) / Math.log(60 / 1.3));
  const lw = mix(1.8, 8, Math.pow(close, 1.5));
  const hot = i => {
    if (run > i && run < i + TRAIL) return 1 - (run - i) / TRAIL;
    if (t >= 17.2 + FALL) return 0;
    return i + 1 > s ? 1 : 1 - smooth((t - landTimes[i]) / FALL);
  };
  // From 13 s the crown keeps one weight: the same ink and the same line, apart from the camera's own scale.
  const one = smooth((t - 12) / 1.1);
  const landedA = mix(mix(mix(.72, .95, tip), .7, one), .68, closed), landedW = mix(mix(lw * (1 + .7 * tip), 1.5 * Math.pow(Math.max(1, z), .4), one), 1.4, closed);

  n = 0; for (const [i, P, fr, al, w] of ids) if (fr === 1) push(cam, P, INK, .035 * clamp(1 - al / 1.2) * w, 1, 0);
  if (n) draw(fill, SEG * 3, gl.TRIANGLES, cam, t < HIT ? 1 : 0);
  n = 0; for (const [i, P, fr, al, w] of ids) if (hot(i) === 0) push(cam, P, INK, landedA * w, fr, landedW);
  if (n) draw(stroke, (SEG + 1) * 2, gl.TRIANGLE_STRIP, cam, t < HIT ? 1 : 0);

  // a soft shadow under the arc being drawn
  n = 0; for (const [i, P, fr, al, w] of ids) if (i === cur && fr < 1) {
    const flat = petal(i, z, 0).map(p => [p[0], p[1], 0]);
    push(cam, flat, INK, .09 * w, fr, lw * 1.6, 8);
  }
  if (n) draw(stroke, (SEG + 1) * 2, gl.TRIANGLE_STRIP, cam, 1);

  // the ring itself: ink where the path has been, pale where it hasn't, open at the gap until the last arrow lands
  const circW = mix(5, 9, close), pale = PAPER.map((v, k) => mix(v, INK[k], .24)), done = PAPER.map((v, k) => mix(v, INK[k], mix(.84, 1, closed)));
  const half = 9000 / z / R0, mid = theta(s);
  const seg = (lo, hi, col, width) => {
    if (hi <= lo) return;
    const k = Math.min(2500, Math.max(4, Math.ceil((hi - lo) / .006)));
    for (let j = 0; j < k; j++) {
      const t0 = mix(hi, lo, j / k), t1 = mix(hi, lo, (j + 1) / k);
      const P = [0, 1 / 3, 2 / 3, 1].map(q => { const th = mix(t0, t1, q); return [R0 * Math.cos(th), R0 * Math.sin(th)]; });
      push(cam, P, col, vis, 1, width);
    }
  };
  const arc = (a, b, col, width = circW) => z < 8 ? seg(b, a, col, width) : seg(Math.max(b, mid - half), Math.min(a, mid + half), col, width);
  n = 0;
  if (!sharp) {
    arc(theta(s), theta(765), pale); arc(theta(0), theta(s), done);
    if (z >= 8 && s > 760) seg(theta(0) - Math.min(half, 1.5), theta(0), done, circW);   // the far bank of the gap, at § 1
    if (t >= HIT) arc(theta(0) + G, theta(0), done);
    if (run > 0 && run < 850) seg(theta(Math.min(765, run)), theta(clamp(run - 60, 0, 765)), HOT, circW + 3);
  } else if (tip > .05 && t < 18) arc(Math.min(theta(0), theta(s) + 400 / z / R0), theta(s), done);
  if (n) draw(stroke, (SEG + 1) * 2, gl.TRIANGLE_STRIP, cam, t < HIT ? 1 : 0);

  // the moving arrow, the ones still cooling and the ones the re-run has just passed: red, on top
  n = 0; for (const [i, P, fr, al, w] of ids) { const h = t < cards.SWAP && i >= 3 ? 0 : hot(i); if (h > 0) push(cam, P, INK.map((v, k) => mix(v, HOT[k], h)), mix(landedA, 1, h) * (t < 6.8 && t >= cards.SWAP ? mix(w, part(i), h) : w), fr,   // red is solid from the start, the rest fades in
       mix(landedW, Math.max(lw, 3.4) * 2, h * (.3 + .7 * close))); }
  if (n) draw(stroke, (SEG + 1) * 2, gl.TRIANGLE_STRIP, cam, t < HIT ? 1 : 0);

  if (sharp) {
    if (t >= cards.SWAP && t < 18.5) arrowhead(cam, t);
    if (run > 0 && run < 752) { const k = run, p = ringPos(k), th = heading(k), a = S(p), b = S([p[0] + Math.cos(th) * 4, p[1] + Math.sin(th) * 4]); arrowHead([a[0] + 18 * Math.cos(Math.atan2(b[1] - a[1], b[0] - a[0])), a[1] + 18 * Math.sin(Math.atan2(b[1] - a[1], b[0] - a[0]))], Math.atan2(b[1] - a[1], b[0] - a[0]), 40, HOT); }
  }
}
// The head, drawn once a frame and always on the tip, so it is never double: on the tip of its arc, or on the ring. It lands pointing
// down and turns over in the first 3 frames of the next jump, held above the line all the way.
const turn = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u;
function headAtT(cam, t) {
  const { s, z } = cam, cur = Math.min(Math.floor(s), N - 2), f = s - cur, S = p => toScreen(cam, p);
  const along = k => { const p = ringPos(k), th = heading(k), a = S(p), b = S([p[0] + Math.cos(th) * 4 / z, p[1] + Math.sin(th) * 4 / z]); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  if (t >= HEAD_TO_RING) return { p: S(ringPos(s)), ang: along(s) };
  const P = petal(cur, z, Math.PI / 2, boost(t)), a = S(bezAt(P, Math.max(0, f - .03))), b = S(bezAt(P, Math.min(1, Math.max(f, .03))));
  let p = S(bezAt(P, f)), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const foot = S(ringPos(cur)), top = S(bezAt(P, .5)), base = S(ringPos(cur + .5)), way = along(cur);
  let nx = -Math.sin(way), ny = Math.cos(way); if (nx * (top[0] - base[0]) + ny * (top[1] - base[1]) < 0) nx = -nx, ny = -ny;
  const u = cur > 3 ? (t - landTimes[cur - 1]) * 60 / 3 : 1;
  if (u < 1) {
    const Q = petal(cur - 1, z, Math.PI / 2, boost(t)), c = S(bezAt(Q, .96)), d = S(bezAt(Q, 1)), down = Math.atan2(d[1] - c[1], d[0] - c[0]);
    ang = u < .5 ? turn(down, way, 2 * u) : turn(way, ang, 2 * u - 1);
  }
  return { p, ang, floor: cur > 3 ? { at: foot, n: [nx, ny] } : undefined };   // nothing to turn over before stop 4: stay on the tip
}
function arrowhead(cam, t) {
  // on the first jumps the line grows fast under the zoom: the head sits on the end the shutter leaves, not on the middle of it
  const first = t < 6.7, late = first ? t + SHUTTER / 2 : t, h = headAtT(first ? camera(late) : cam, late), leave = 1 - smooth((t - 18.15) / .3);
  if (leave > 0) arrowHead(h.p, h.ang, clamp(40 * Math.pow(cam.z, .25), 40, 105) * h.p[2] * leave, HOT, h.floor);
}

// ---------- type, drawn once per frame, sharp ----------
const tc = new OffscreenCanvas(W, H), x = tc.getContext('2d', { willReadFrequently: true });   // drawn on the CPU, so two renders match
const font = (w, s) => { x.font = `${w} ${s}px Besley`; x.letterSpacing = '0px'; };
const tight = (w, s) => { font(w, s); x.letterSpacing = (-.035 * s) + 'px'; };   // held names, tracked as in the look
export const shown = [];
function say(str, px, py, kind) {
  x.fillText(str, px, py);
  const m = x.measureText(str), T = x.getTransform();
  const a = T.transformPoint({ x: px - m.actualBoundingBoxLeft, y: py - m.actualBoundingBoxAscent });
  const b = T.transformPoint({ x: px + m.actualBoundingBoxRight, y: py + m.actualBoundingBoxDescent });
  shown.push({ str, kind: kind || tagged, alpha: x.globalAlpha, box: [a.x, a.y, b.x, b.y] });
}
let tagged = 'other';
function halo(str, px, py, w = 14) { x.save(); x.strokeStyle = 'rgba(232,239,223,.92)'; x.lineWidth = w; x.lineJoin = 'round'; x.strokeText(str, px, py); x.restore(); say(str, px, py); }
function digits(value, right, base, size, centre) {   // fixed-width slots, so the count doesn't jitter
  font(900, size); const slot = Math.max(...'0123456789'.split('').map(d => x.measureText(d).width)) * .98;
  const s = String(value), total = slot * s.length; let px = centre !== undefined ? centre - total / 2 : right - total;
  x.textAlign = 'center';
  for (const d of s) { say(d, px + slot / 2, base); px += slot; }
}
const ease = v => 1 - Math.pow(1 - clamp(v), 3);
// A line rising out of a mask at its baseline.
function rise(str, px, py, size, u, width) {
  if (u <= 0) return;
  x.save(); x.beginPath(); x.rect(px - (x.textAlign === 'center' ? width / 2 : 0) - 40, py - size * 1.02, width + 80, size * 1.34); x.clip();
  halo(str, px, py + (1 - ease(u)) * size * 1.2, size * .1); x.restore();
}
function passing(t, cam) {
  tagged = 'passing';
  const k = PASS.findIndex(p => t >= p.from && t < p.to); if (k < 0) return;
  const p = PASS[k], st = L[p.stop], H0 = toScreen(cam, ringPos(cam.s)), u = (t - p.from) / .06;
  const px = Math.min(H0[0] + 70, 1280), py = clamp(H0[1] + 190, 420, 900);
  x.textAlign = 'left'; x.fillStyle = p.stop === 0 ? css.hot : css.ink;
  font(900, 150); rise(section(st), px, py, 150, u, x.measureText(section(st)).width);
  font(600, 56); const title = clip(st.title, 1848 - px, v => x.measureText(v).width); rise(title, px, py + 78, 56, (t - p.from - .065) / .05, x.measureText(title).width);   // after the number
  const nx = PASS[k + 1]; if (nx) {   // the next one, soft, further along
    x.save(); x.filter = 'blur(5px)'; x.globalAlpha = .45; font(900, 84); say(section(L[nx.stop]), Math.min(H0[0] + 250, 1600), H0[1] - 200); x.restore();
  }
}
// The goal, § 1: just inside the ring above the gap. It comes further in while the camera is tipped.
function goal(cam) {
  const tip = tipOf(cam), P = toScreen(cam, [0, 242 - 55 * tip]), C = toScreen(cam, [0, 0]);
  return { x: mix(P[0], C[0], .85 * tip), y: P[1], size: 38 * clamp(cam.z * toScreen(cam, [0, 250])[2], 1, 1.45) };
}
// Where the lines are at time t: the ring, and the outer part of the petals.
function lineWork(t) {
  const cam = camera(t), pts = [];
  for (let k = 0; k <= 1800; k++) { const a = theta(0) - k / 1800 * (2 * Math.PI - G); pts.push(toScreen(cam, [R0 * Math.cos(a), R0 * Math.sin(a)])); }
  for (let i = 0; i < Math.min(N - 1, Math.floor(cam.s)); i++) { const P = petal(i, cam.z, stand(i, t)); for (const u of [.25, .5, .75]) { const q = toScreen(cam, bezAt(P, u)); if (q[2] < 3) pts.push(q); } }
  return pts.filter(q => q[0] > -100 && q[0] < W + 100 && q[1] > -100 && q[1] < H + 100);
}
// Nearest distance from a box to a set of screen points (0 when a point is inside the box).
const near = (box, pts) => pts.reduce((m, p) => Math.min(m, Math.hypot(Math.max(box[0] - p[0], 0, p[0] - box[2]), Math.max(box[1] - p[1], 0, p[1] - box[3]))), 1e9);
const block = (l, size) => {   // rows of a name: [text, weight, size, baseline], centred on 0,0
  const small = l.num || Math.max(54, size * .56), tall = size * l.lines.length * 1.1 + small, top = -tall / 2 + small * .8;
  return [[section(L[l.stop - 1]), 800, small, top], ...l.lines.map((v, i) => [v, 900, size, top + size * (1.02 + i * 1.1)])];
};
// The middle of the ring on screen.
function hollow(cam) {
  const P = (a, b) => toScreen(cam, [a * R0, b * R0]), l = P(-1, 0), r = P(1, 0), top = P(0, -1), bot = P(0, 1);
  return { x: (l[0] + r[0]) / 2, y: (top[1] + bot[1]) / 2 };
}
const anchor = (l, cam) => l.inRing ? hollow(cam) : { x: 0, y: 0 };
// One place and size for the whole hold, found once: 46 px or more off every line at every moment.
// Names inside the ring ride its middle; the first has a fixed place on screen.
const placed = new Map();
function place(l) {
  if (placed.has(l)) return placed.get(l);
  const times = []; for (let t = l.from + .1; t < l.to - .13; t += .05) times.push(t); times.push(l.to - .13);
  const scenes = times.map(t => ({ pts: lineWork(t), one: t > 12.45 ? goal(camera(t)) : null, at: anchor(l, camera(t)) }));
  let best = null;
  for (let size = l.size[0]; size >= l.size[1] && !best; size -= 4) {
    const rows = block(l, size).map(([v, w, sz, base]) => { tight(w, sz); const half = x.measureText(v).width * .512; return [-half, base - sz * .76, half, base + sz * .24]; });
    font(900, 42); const gw = x.measureText(section(L[0]) + ' ' + L[0].title).width / 2;
    let dist = 1e9;
    const [x0, x1, y0, y1] = l.inRing ? [-200, 200, -240, 200] : [160, 1760, 240, 860];
    for (let cy = y0; cy <= y1; cy += 10) for (let cx = x0; cx <= x1; cx += 10) {
      const d = Math.hypot(cx - l.like[0], cy - l.like[1]); if (d >= dist) continue;
      const ok = scenes.every(({ pts, one, at }) => rows.every(r => {
        const b = [at.x + cx + r[0], at.y + cy + r[1], at.x + cx + r[2], at.y + cy + r[3]];
        return b[0] >= 72 && b[2] <= W - 72 && b[1] >= 170 && b[3] <= H - 60 && near(b, pts) >= 45 &&
          !(one && b[0] < one.x + gw + 20 && b[2] > one.x - gw - 20 && b[1] < one.y + 52 && b[3] > one.y - one.size - 42);   // 40 px of air round the red label
      }));
      if (ok) { dist = d; best = { cx, cy, size }; }
    }
  }
  if (!best) throw new Error('no clear place for ' + l.lines.join(' '));
  placed.set(l, best); return best;
}
function names(t, cam) {
  tagged = 'name';
  for (const l of LABELS) {
    if (t < l.from || t > l.to) continue;
    const { cx, cy, size } = place(l), grow = 1 + .04 * (t - l.from) / (l.to - l.from), at = anchor(l, cam);
    const out = clamp((t - (l.to - .13)) / .13);   // it leaves the way it came, back under its own line: nothing crosses the ring
    x.save(); x.translate(at.x + cx, at.y + cy); x.scale(grow, grow);
    x.textAlign = 'center'; x.fillStyle = css.ink;
    block(l, size).forEach(([v, w, sz, base], i) => {
      const u = out > 0 ? 1 - out : (t - l.from - (l.quick ? .015 : .06) * i) / (l.quick || .25);   // quick: it takes over as the last name leaves
      tight(w, sz); tagged = u < 1 ? 'moving' : 'name'; rise(v, 0, base, sz, u, x.measureText(v).width);
    });
    x.restore(); x.letterSpacing = '0px';
  }
}
const P2k = cam => toScreen(cam, [0, 250])[2];
function type(t) {
  x.clearRect(0, 0, W, H); shown.length = 0;
  const cam = camera(t);
  x.textBaseline = 'alphabetic';
  if (t >= 6.55 && t < 18) { passing(t, cam); names(t, cam); }
  // the goal: § 1, in red, just above the gap
  tagged = 'one';
  const reveal = smooth((t - 12.5) / .35) * (1 - smooth((t - 18) / .3));
  if (reveal > 0) {
    const g = goal(cam);
    x.globalAlpha = reveal; x.textAlign = 'center'; x.fillStyle = css.hot; font(900, g.size); halo(section(L[0]) + ' ' + L[0].title, g.x, g.y, 14);
    x.globalAlpha = 1;
  }
  tagged = 'other'; x.fillStyle = css.ink; x.textAlign = 'left'; font(700, 48); halo(TAG, 72, 96, 12);
  // the count: in its corner, then in the middle of the ring, between the last two cards, and over the closing line
  const n = counter(t), num = (size, base, alpha, centre, kind) => {
    if (alpha <= 0 || !n) return;
    x.globalAlpha = alpha; x.fillStyle = css.ink; tagged = kind; digits(n, 1848, base, size, centre); x.globalAlpha = 1;
  };
  if (t < 18) {
    num(130, 146, 1 - smooth((t - 16.15) / .3), undefined, 'corner');
    const here = smooth((t - 16) / .3); num(236 * mix(.85, 1, here), 620, here, CX, 'inside');
  } else {
    const up = smooth((t - 18) / 1.1), end = smooth((t - 21.25) / .9);
    num(mix(mix(236, 130, up), 170, end), mix(mix(620, 250, up), 415, end), 1, CX, 'inside');
  }
  if (t >= HIT) {
    tagged = 'inside'; x.textAlign = 'center';
    const line = (str, py, size, from) => { const u = (t - from) / .2; rise(str, CX, py, size, u, x.measureText(str).width); };
    x.fillStyle = css.ink; font(900, 52); line(LATER, 470, 52, 21.25);
    font(600, 54); CLOSING.forEach((v, i) => line(v, 542 + i * 57, 54, 21.34 + i * .025));
    x.fillStyle = css.hot; font(900, 46); line(back(L[0]), 790, 46, 21.4);
  }
}

// ---------- a frame ----------
const cc = new OffscreenCanvas(W, H), cx = cc.getContext('2d', { willReadFrequently: true });
// the path from stop 3 to the head, as screen points: the card's last arrow turns into it
cards.init(L, cx, (cam, t, count) => Array.from({ length: count }, (_, k) => { const u = (Math.max(3.05, cam.s) - 3) * k / (count - 1), i = 3 + Math.min(Math.floor(u), Math.max(0, Math.ceil(cam.s) - 4)); return toScreen(cam, bezAt(petal(i, cam.z, Math.PI / 2, boost(t)), Math.min(1, u - (i - 3)))).slice(0, 2); }));
const cardT = tex(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR), cardAccT = tex(W, H, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR), cardAccF = fbo(cardAccT);
const upload = (t, canvas) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); };
function add(target, source, k) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  gl.useProgram(copyP.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, source);
  gl.uniform1i(copyP.u('tex'), 0); gl.uniform1f(copyP.u('k'), k); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
// How far the fastest line moves on screen while the shutter is open, in px.
function lineMotion(t) {
  const h = SHUTTER / 2, a = camera(t - h), b = camera(t + h), s = camera(t).s;
  if (t < 6.25) return 0;
  let worst = 0;
  const see = (p, q) => { const u = toScreen(a, p), v = toScreen(b, q), inside = r => r[0] > 0 && r[0] < W && r[1] > 0 && r[1] < H && r[2] < 3; if (inside(u) || (inside(v) && u[2] < 3)) worst = Math.max(worst, Math.hypot(v[0] - u[0], v[1] - u[1])); };
  const one = i => { if (i < 0 || i > N - 2) return; const P = petal(i, a.z, stand(i, t - h), boost(t)), Q = petal(i, b.z, stand(i, t + h), boost(t)); for (const u of [.5, .8]) see(bezAt(P, u), bezAt(Q, u)); };
  for (let i = Math.floor(s) - 90; i < s; i++) one(i);
  for (let i = 0; i < s - 90; i += i < 40 || t >= 18 ? 1 : 5) one(i);
  for (let k = 0; k < 90; k++) see(ringPos(k / 90 * 765), ringPos(k / 90 * 765));
  return worst;
}
export const subsAt = t => [clamp(Math.ceil(lineMotion(t) / 1.3), 8, t >= 18 ? 128 : 96), cards.visible(t) ? clamp(Math.ceil(cards.motion(t, SHUTTER / 2) / 1.5), 1, 48) : 0];
function frame(t) {
  const [subs, cs] = subsAt(t), at = (k, m) => t + (m > 1 ? ((k + .5) / m - .5) * SHUTTER : 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, accF); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  for (let k = 0; k < subs; k++) { lines(at(k, subs), 'take'); add(accF, sceneT, 1); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, cardAccF); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  for (let k = 0; k < cs; k++) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, W, H); cards.draw(at(k, cs)); upload(cardT, cc); add(cardAccF, cardT, 1 / cs); }
  lines(t, 'sharp');
  type(t);
  gl.activeTexture(gl.TEXTURE1); upload(textT, tc);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.useProgram(finalP.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, accT); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, grainT);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, sharpT); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, cardAccT);
  [['acc', 0], ['text', 1], ['grain', 2], ['sharp', 3], ['card', 4]].forEach(([nm, k]) => gl.uniform1i(finalP.u(nm), k)); gl.uniform1f(finalP.u('k'), 1 / subs);
  gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.activeTexture(gl.TEXTURE0);
}
function measure() {
  const worst = {}, keep = (k, v, t, str) => { if (!(k in worst) || v < worst[k][0]) worst[k] = [+v.toFixed(0), +t.toFixed(2), str]; };
  const ringAt = (cam, a0, a1) => { const out = []; for (let k = 0; k <= 2400; k++) { const a = mix(a0, a1, k / 2400); out.push(toScreen(cam, [R0 * Math.cos(a), R0 * Math.sin(a)])); } return out; };
  let still = [9e9, 0], prev = null;
  for (let f = 0; f <= 19 * 60; f++) {
    const t = 6 + f / 60, cam = camera(t);
    // the camera: how far the ring's own points move between frames from 13 to 16.2 s
    const marks = [0, 1, 2, 3].map(k => toScreen(cam, [R0 * Math.cos(k * Math.PI / 2), R0 * Math.sin(k * Math.PI / 2)]));
    if (prev && t > 13 && t <= 16.15) { const d = Math.max(...marks.map((p, i) => Math.hypot(p[0] - prev[i][0], p[1] - prev[i][1]))); if (d < still[0]) still = [d, t]; }
    prev = marks;
    if (f % 2) continue;
    type(t);
    const seen = shown.filter(o => o.alpha > .25), tall = boost(t), s = cam.s;
    const ring = ringAt(cam, theta(0), theta(765));
    const marked = [], arcs = [];   // every petal and arc; the recent ones alone
    for (let i = 0; i < Math.min(N - 1, Math.ceil(s)); i++) {
      const al = i + 1 <= s ? stand(i, t) : Math.PI / 2, P = petal(i, cam.z, al, tall);
      for (let k = 0; k <= 10; k++) { const u = k / 10 * Math.min(1, s - i), q = toScreen(cam, bezAt(P, u)); if (q[2] < 3) { marked.push(q); if (i > s - 40) arcs.push(q); } }
    }
    if (t >= 10.1 && t <= 11) {   // the tallest arc standing inside the frame, tip to foot, and how far up it reaches
      let tallest = 0, top = H;
      for (let k = Math.max(0, Math.floor(s) - 30); k < Math.floor(s); k++) { const P = petal(k, cam.z, stand(k, t), tall), a = toScreen(cam, bezAt(P, .5)), b = toScreen(cam, ringPos(k + .5)); if (a[0] > 0 && a[0] < W) { tallest = Math.max(tallest, Math.min(H, b[1]) - Math.max(0, a[1])); top = Math.min(top, a[1]); } }
      keep('tallest arc px, least from 10.1 to 11 s', tallest, t, ''); keep('arc tip y, highest from 10.1 to 11 s', top, t, '');
    }
    const red = marked.concat(ringAt(cam, theta(0), theta(s)), [headAtT(cam, t).p]);
    const one = seen.filter(o => o.kind === 'one');
    for (const o of seen) {
      if (o.kind === 'name' || o.kind === 'one' || (o.kind === 'inside' && t > 12.3)) keep(o.kind + ' to ring', near(o.box, ring), t, o.str);
      if (o.kind === 'corner') keep('corner number to crown, ink path or head', near(o.box, red), t, o.str);
      if (o.kind === 'name') for (const q of one) keep('name to § 1 label', Math.max(q.box[0] - o.box[2], o.box[0] - q.box[2], q.box[1] - o.box[3], o.box[1] - q.box[3]), t, o.str);
      if (o.kind !== 'other' && o.kind !== 'moving') keep(o.kind + ' to frame edge', Math.min(o.box[0], o.box[1], W - o.box[2], H - o.box[3]), t, o.str);
    }
  }
  // every card word to the right edge, frame by frame: while a card is held, and the whole dive
  for (const [name, lo, hi, only] of [['held 0 to 1.6 s', 0, 1.6], ['held 2.2 to 3.3 s', 2.2, 3.3], ['held 3.9 to 5 s', 3.9, 5], ['held 5.5 to 6 s', 5.5, 6], ['imposed, 19 s until gone', 19, 21.45, 'imposed'], ['dive, any word, 19 to 21.45 s', 19, 21.45]])
    for (let f = Math.round(lo * 60); f <= hi * 60; f++) { cx.setTransform(1, 0, 0, 1, 0, 0); cards.draw(f / 60); for (const b of cards.boxes) if (b.alpha > .03 && (!only || b.str === only)) keep('right edge, ' + name, W - b.box[2], f / 60, b.str); }
  const w = t => { const c = camera(t); return (toScreen(c, [R0, 0])[0] - toScreen(c, [-R0, 0])[0]) / (2 * R0); };
  worst['ring size at 14 s, times final'] = +w(14).toFixed(2);
  worst['gap at 14 s on screen'] = [-GAP / 2, GAP / 2].map(g => toScreen(camera(14), [g, R0]).slice(0, 2).map(Math.round));
  worst['pitch at 13, 14, 15, 16.2 s'] = [13, 14, 15, 16.2].map(t => +(camera(t).pitch * 180 / Math.PI).toFixed(1));
  worst['slowest camera frame 13 to 16.15 s, px'] = [+still[0].toFixed(2), +still[1].toFixed(2)];
  worst['head moves to the ring at'] = +HEAD_TO_RING.toFixed(3);
  worst['name sizes px'] = [...placed].map(([l, p]) => l.stop + ':' + p.size);
  let most = [0, 0], sum = 0; for (let f = 0; f < END * 60; f++) { const [a, b] = subsAt(f / 60); sum += a + b; if (a > most[0]) most = [a, f / 60]; } worst['samples in time: most lines, mean per frame'] = [most, +(sum / END / 60).toFixed(1)];
  return worst;
}
// Where to look for ink in a finished frame: loop tips and path points near the head, at time t.
function inkPoints(t) {
  const cam = camera(t), s = cam.s, z = cam.z; type(t);
  const free = q => q[0] > 20 && q[0] < W - 20 && q[1] > 20 && q[1] < H - 20 && !shown.some(o => q[0] > o.box[0] - 20 && q[0] < o.box[2] + 20 && q[1] > o.box[1] - 20 && q[1] < o.box[3] + 20);
  const petals = [], path = [];
  for (let i = 0; i < Math.floor(s); i++) if (t - landTimes[i] > FALL) for (const u of [.35, .5, .65]) { const q = toScreen(cam, bezAt(petal(i, z, stand(i, t)), u)); if (free(q) && q[2] < 3) petals.push([q[0], q[1]]); }
  for (let k = 0; k < s - 1; k += Math.max(.25, 12 / (R0 * DTH * z))) { const q = toScreen(cam, ringPos(k)); if (free(q)) path.push([q[0], q[1]]); }
  return { petals, path };
}
const px = new Uint8Array(W * H * 4);
async function send(name) {
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  await fetch('/' + name, { method: 'POST', body: px });
}
const dbg = gl.getExtension('WEBGL_debug_renderer_info');
const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
try {
  await fetch('/gpu', { method: 'POST', body: gpu });
  // a job: ?times=6,7,8 (stills of the clip), ?clip=1 (6..18 s at 60), ?still=1
  if (q.get('measure')) await fetch('/gpu', { method: 'POST', body: JSON.stringify(measure(), null, 1) });
  else if (q.get('ink')) await fetch('/json', { method: 'POST', body: JSON.stringify(q.get('ink').split(',').map(Number).map(t => ({ t, ...inkPoints(t) }))) });
  else if (q.get('still')) { frame(END - 1 / 60); await send('frame'); }
  else if (q.get('times')) for (const t of q.get('times').split(',').map(Number)) { frame(t); await send('frame'); }
  else if (q.get('clip')) for (let k = 0; k < END * 60; k++) { frame(k / 60); await send('frame'); }
  const err = gl.getError();
  await fetch('/done', { method: 'POST', body: err ? 'GL error ' + err : 'ok' });
} catch (e) { await fetch('/done', { method: 'POST', body: String(e.stack || e) }); }
