// The hero window: one real wall near the pin, dressed for a camera four metres away. Nothing behind it.
import * as THREE from 'three';
import { material, rand, BARE } from './common.js';
import { snowHeight } from './ground.js';

const YAW = (17 * Math.PI) / 180, DIST = 4.4;
const CREST = 0.7;
export const EAVE = CREST + 2.25; // the hero house's eave, above the snow out in front of it

function inRing(r, x, y) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[i], [bx, by] = r[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
  }
  return c;
}

// a wall near the pin that faces a road, with room for the camera and the street running away past its corner
export function chooseWall(place, sample) {
  const [pu, pv] = place.pin;
  const near = place.buildings.filter((b) => Math.hypot(b.cu - pu, b.cv - pv) < 170).map((b) => {
    const xs = b.rings[0].map((p) => p[0]), ys = b.rings[0].map((p) => p[1]);
    return { b, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
  const built = (x, y) => near.some((n) => x >= n.x0 && x <= n.x1 && y >= n.y0 && y <= n.y1 && inRing(n.b.rings[0], x, y));
  let best;
  for (const { b } of near) {
    if (Math.hypot(b.cu - pu, b.cv - pv) > 120) continue;
    const ring = b.rings[0];
    ring.forEach((p, k) => {
      const q = ring[(k + 1) % ring.length], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
      if (L < 4.5) return;
      const t = [dx / L, dy / L], n = [dy / L, -dx / L];
      const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      let road = 0;
      for (let d = 2; d < 24 && !road; d += 2) if (sample(mid[0] + n[0] * d, mid[1] + n[1] * d, 2) > 0.6) road = d;
      if (!road) return;
      for (const s of [1, -1]) {
        const corner = s > 0 ? q : p, tc = [t[0] * s, t[1] * s];
        const win = [corner[0] - tc[0] * 1.25 + n[0] * 0.05, corner[1] - tc[1] * 1.25 + n[1] * 0.05];
        const aim = [win[0] + tc[0] * 0.4, win[1] + tc[1] * 0.4];
        const dir = [-n[0] * Math.cos(YAW) + tc[0] * Math.sin(YAW), -n[1] * Math.cos(YAW) + tc[1] * Math.sin(YAW)];
        const cam = [aim[0] - dir[0] * DIST, aim[1] - dir[1] * DIST];
        // nothing between the camera and the glass
        let clear = true;
        for (let d = 0.5; d < 5.5 && clear; d += 0.5) for (const a of [-2, 0, 1]) if (built(win[0] + tc[0] * a + n[0] * d, win[1] + tc[1] * a + n[1] * d)) clear = false;
        if (!clear || built(cam[0], cam[1])) continue;
        // how far the eye gets past the corner, and how much of that is street
        const at = [corner[0] + tc[0] * 0.55, corner[1] + tc[1] * 0.55];
        const l = Math.hypot(at[0] - cam[0], at[1] - cam[1]);
        const ray = [(at[0] - cam[0]) / l, (at[1] - cam[1]) / l];
        let open = 0, street = 0;
        for (let d = l; d < l + 70; d += 1.5) {
          const x = cam[0] + ray[0] * d, y = cam[1] + ray[1] * d;
          if (built(x, y)) break;
          open = d - l;
          if (sample(x, y, 2) > 0.5) street++;
        }
        const sunny = n[0] * -0.54 + n[1] * -0.84; // how squarely the low sun hits this wall
        const score = Math.min(open, 45) + street * 1.6 - Math.hypot(mid[0] - pu, mid[1] - pv) * 0.25 - Math.max(0, sunny + 0.1) * 40 /* a wall in shade lets the window own the light */ - Math.max(0, road - 12) * 0.6;
        if (!best || score > best.score) best = { score, b, k, p, q, s, L, t, n, tc, corner, win, aim, cam, dir };
      }
    });
  }
  return best;
}

export function makeSetpiece(w, sample, halfFlat) {
  const group = new THREE.Group();
  const [nx, ny] = w.n, [tx, ty] = w.tc;
  const at = (a, o) => [w.win[0] + tx * a + nx * o, w.win[1] + ty * a + ny * o]; // a along the wall, o out from it
  const ground = (a, o) => { const [u, v] = at(a, o); return snowHeight(sample, u, v, halfFlat); };
  const g0 = ground(0, 0.6); // the snow the window stands in
  // one bank of snow stands in front of the window; its crest is the only snow line, and the eye is level with it
  const C = g0 + CREST;
  const sill = C - 0.5, head = C + 1.4, halfW = 0.72;
  const eave = g0 + EAVE;
  // local frame: x to the camera's right, y up, z out of the wall
  const frame = new THREE.Group();
  const right = -(tx * ny - ty * nx) > 0 ? 1 : -1;
  frame.position.set(w.win[0], 0, -w.win[1]);
  frame.rotation.y = Math.atan2(nx, -ny);
  group.add(frame);
  const toLocal = (a) => { const v = new THREE.Vector3(tx, 0, -ty).applyQuaternion(frame.quaternion.clone().invert()); return a * Math.sign(v.x); };
  const winA = { value: new THREE.Vector2(0, (sill + head) / 2) };

  const VERT = /* glsl */ `
    varying vec3 vW; varying vec3 vN; varying vec3 vL; varying float vTop;
    void main(){ vTop = uv.x; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vL = position; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`;
  const spill = /* glsl */ `
    uniform vec2 uWin;
    // light leaving the window, falling off around it
    float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      float a = hash(vec3(i,9.)), b = hash(vec3(i+vec2(1.,0.),9.)), c = hash(vec3(i+vec2(0.,1.),9.)), d = hash(vec3(i+vec2(1.,1.),9.));
      return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
    float spill(vec3 l){ vec2 d = max(abs(l.xy-uWin)-vec2(.66,.98), 0.); return exp(-dot(d,d)*3.2); }`;
  const mat = (frag, side = THREE.FrontSide, more = '') => material(VERT, spill + /* glsl */ `varying vec3 vW; varying vec3 vN; varying vec3 vL; ${more} void main(){ ${frag} }`, { uWin: winA }, { side });
  const depth = () => material(VERT, 'void main(){ gl_FragColor=vec4(1.); }', {}, { side: THREE.DoubleSide, colorWrite: false });
  const casters = [];
  const add = (geo, m, parent = frame, cast = true) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.frustumCulled = false;
    if (cast) { mesh.userData.depth = depth(); casters.push(mesh); }
    parent.add(mesh);
    return mesh;
  };
  const box = (x0, x1, y0, y1, z0, z1, m) => {
    const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    geo.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    geo.applyMatrix4(new THREE.Matrix4()); // positions are already in the wall's frame
    return add(geo, m);
  };

  // brickwork along the whole wall, so the close view has a real surface
  const far = toLocal(-(w.L - 1.25)), end = toLocal(1.25);
  const wall = new THREE.PlaneGeometry(Math.abs(end - far), eave + 3);
  wall.translate((end + far) / 2, (eave - 3) / 2, 0.04);
  add(wall, mat(/* glsl */ `
    vec2 p = vL.xy;
    float row = floor(p.y/.085); float x = p.x/.235 + .5*mod(row,2.);
    vec2 cell = vec2(fract(x), fract(p.y/.085));
    vec2 aa = fwidth(vec2(x, p.y/.085));
    float brick = smoothstep(.035-aa.x,.035+aa.x,cell.x)*(1.-smoothstep(.965-aa.x,.965+aa.x,cell.x))*smoothstep(.09-aa.y,.09+aa.y,cell.y)*(1.-smoothstep(.91-aa.y,.91+aa.y,cell.y));
    float tone = hash(vec3(floor(x), row, 1.));
    vec3 clay = mix(vec3(.549,.267,.196), vec3(.66,.36,.25), tone) * (.93+.1*hash(floor(vec3(p*55., 2.))));
    vec3 alb = mix(vec3(.66,.55,.50), clay, brick);
    vec3 c = solidLight(alb, vW, vec3(vN)) * 1.06;
    c *= 1. - .34*smoothstep(${(eave - 1).toFixed(2)}, ${(eave - 0.35).toFixed(2)}, vL.y); // shade under the eave
    float s = spill(vL);
    c += vec3(1.,.55,.18)*s*.34*(.55+.45*alb.r);
    gl_FragColor = finish(c, vW, 1.);`));

  // the bank's shadow on whatever stands just above it
  const contact = `(1.-smoothstep(0., .2, vL.y - ${C.toFixed(3)}))`;
  // glass: warm room light, a curtain each side, frost in the corners
  const glass = new THREE.PlaneGeometry(halfW * 2, head - sill);
  glass.translate(0, (head + sill) / 2, 0.07);
  add(glass, mat(/* glsl */ `
    vec2 p = vec2(vL.x/${halfW.toFixed(2)}, (vL.y-${sill.toFixed(3)})/${(head - sill).toFixed(3)});
    vec3 c = mix(vec3(1.,.60,.22), vec3(1.,.84,.50), exp(-dot(p-vec2(.15,.55), (p-vec2(.15,.55))*vec2(1.,4.))*1.6));
    float fold = .5+.5*sin(p.x*26.);
    float curtain = smoothstep(.52,.60, abs(p.x) - .22*smoothstep(.2,.55,abs(p.y-.55)) );
    c = mix(c, vec3(.82,.36,.16)*(.86+.22*fold), curtain*.85);
    // a table lamp: light spilling under a cloth shade, on a thin stem
    vec2 lp = p - vec2(.24,.68);
    vec2 glow = (lp + vec2(0.,.09))*vec2(3.4,7.);
    c += vec3(1.,.9,.65)*exp(-dot(glow,glow))*.6;
    c = mix(c, vec3(.55,.24,.10), (1.-smoothstep(.010,.022,abs(lp.x)))*step(lp.y,-.07)*.7);
    float halfAt = mix(.25,.13, clamp((lp.y+.07)/.15,0.,1.));
    float shade = (1.-smoothstep(halfAt-.012,halfAt+.012,abs(lp.x))) * smoothstep(-.078,-.066,lp.y) * (1.-smoothstep(.074,.086,lp.y));
    vec3 cloth = mix(vec3(1.,.74,.38), vec3(.78,.40,.17), clamp((lp.y+.07)/.15,0.,1.)) * (1. - .25*abs(lp.x)/halfAt);
    c = mix(c, cloth, shade);
    c = mix(c, vec3(1.,.96,.80), shade*(1.-smoothstep(-.066,-.045,lp.y)));
    vec2 pane = vec2(abs(fract((p.x+1.)*1.5)-.5)*.48, abs(fract(p.y*3.)-.5)*.66);
    float corner = smoothstep(.24,.33, pane.y) * smoothstep(.10,.24, pane.x) + smoothstep(.29,.33,pane.y)*.6;
    // soft, grown from the corners: no grain fine enough to read as pixels
    float frost = clamp(corner*smoothstep(.15,.9, vnoise(vL.xy*13.)*.65 + vnoise(vL.xy*31.)*.35)*.85, 0., .6);
    c = mix(c, vec3(1.,.93,.86), frost);
    c *= mix(vec3(1.), vec3(.80,.70,.70), ${contact});
    gl_FragColor = finish(c, vW, 1.);`), frame, false);

    const paint = (col, warm) => mat(/* glsl */ `
    vec3 n = normalize(vN);
    vec3 c = solidLight(vec3(${col}), vW, n);
    float inward = clamp(1.-abs(vL.x)/${(halfW + 0.02).toFixed(2)}, 0., 1.);
    c += vec3(1.,.62,.24)*${warm}*(.25+.75*smoothstep(.02,.2,.22-vL.z));
    c *= mix(vec3(1.), vec3(.66,.62,.74), ${contact});
    gl_FragColor = finish(c, vW, 1.);`);
  const stone = paint('.88,.64,.44', '.15'), cream = paint('.98,.76,.54', '.20'), reveal = paint('.66,.42,.28', '.50');
  // a deep frame: stone surround standing proud of the brick, warm reveals inside it
  for (const s of [-1, 1]) {
    box(Math.min(s * (halfW + 0.05), s * (halfW + 0.19)), Math.max(s * (halfW + 0.05), s * (halfW + 0.19)), sill - 0.1, head + 0.06, 0, 0.3, stone);
    box(Math.min(s * halfW, s * (halfW + 0.05)), Math.max(s * halfW, s * (halfW + 0.05)), sill, head, 0, 0.27, reveal);
  }
  box(-halfW - 0.05, halfW + 0.05, head, head + 0.06, 0, 0.27, reveal);
  box(-halfW - 0.26, halfW + 0.26, head + 0.06, head + 0.27, 0, 0.36, stone);
  box(-halfW - 0.24, halfW + 0.24, sill - 0.14, sill, 0, 0.38, stone);
  // glazing bars
  box(-0.04, 0.04, sill, head, 0.07, 0.15, cream);
  for (const x of [-halfW / 2, halfW / 2]) box(x - 0.016, x + 0.016, sill, head, 0.07, 0.115, cream);
  for (let k = 1; k < 3; k++) { const y = sill + ((head - sill) * k) / 3; box(-halfW, halfW, y - 0.022, y + 0.022, 0.07, 0.125, cream); }
  for (const x of [-halfW + 0.025, halfW - 0.025]) box(x - 0.025, x + 0.025, sill, head, 0.07, 0.13, cream);
  box(-halfW, halfW, head - 0.05, head, 0.07, 0.13, cream);

  const snowFrag = /* glsl */ `
    vec3 n = normalize(vN);
    vec3 c = snowLight(vW, n, 0.) * mix(vec3(.84,.87,.95), vec3(1.07,1.05,1.03), n.y*.5+.5); // round, not flat
    // the edge turning away from the eye catches the low sun
    float rim = pow(1.-clamp(abs(dot(n, normalize(cameraPosition-vW))),0.,1.), 2.2);
    float lip = smoothstep(.1,-.7,n.y);
    c = mix(c, vec3(1.,.83,.70), clamp(rim*.9 + lip*.45, 0., .85));
    c += vec3(.16,.07,0.)*spill(vL);
    gl_FragColor = finish(c, vW, 1.);`;
  // lumpy roll of snow on the lintel
  const roll = (len, r, x, y, z, sag, seed) => {
    const geo = new THREE.CapsuleGeometry(r, len, 8, 24, Math.ceil(len * 14));
    geo.rotateZ(Math.PI / 2);
    const rp = geo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const px = rp.getX(i), lump = 1 + 0.22 * Math.sin(px * 5.1 + seed) + 0.13 * Math.sin(px * 11.7 + seed * 2.3);
      const py = rp.getY(i);
      rp.setXYZ(i, px, py * (py > 0 ? lump : sag * lump), rp.getZ(i) * (0.9 + 0.1 * lump));
    }
    geo.computeVertexNormals();
    geo.translate(x, y, z);
    return add(geo, mat(snowFrag));
  };
  roll(halfW * 2 + 0.34, 0.11, 0, head + 0.3, 0.22, 0.4, 1);

  // the roof and the bank are each one surface: a profile (z, y) swept along the wall.
  // s runs along the wall towards the corner and the street; x is the same in the wall's own frame.
  const side = Math.sign(toLocal(1));
  const piece_eave = [];
  const sweep = (from, to, step, profile, point) => {
    const n = Math.ceil((to - from) / step), np = profile.length, pos = [], extra = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const s = from + ((to - from) * i) / n;
      for (const pr of profile) { const [z, y, top] = point(s, pr); pos.push(s * side, y, z); extra.push(top); }
    }
    for (let i = 0; i < n; i++)
      for (let k = 0; k < np - 1; k++) { const p = i * np + k, q = p + np; if (side > 0) idx.push(p, q + 1, p + 1, p, q, q + 1); else idx.push(p, p + 1, q + 1, p, q + 1, q); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(extra.flatMap((t) => [t, 0]), 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };
  // a smooth curve through the profile's few points
  const curve = (pts, n) => new THREE.SplineCurve(pts.map(([z, y]) => new THREE.Vector2(z, y))).getPoints(n).map((v) => [v.x, v.y]);
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // the house's own roof: thick icing with a drooping edge, rounded off where the house ends
  const END = 1.25 + 0.22;
  const roofShape = curve([[-0.4, 0.34], [0.05, 0.36], [0.34, 0.3], [0.52, 0.17], [0.575, 0.01], [0.54, -0.075], [0.44, -0.092], [0.02, -0.095]], 30);
  const roof = add(sweep(-14, END, 0.05, roofShape, (s, [z, y]) => {
    const round = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, s - (END - 0.45)) / 0.45, 2)));
    const lump = 1 + 0.14 * Math.sin(s * 4.3 + 1) + 0.09 * Math.sin(s * 9.7 + 2);
    return [0.04 + (z - 0.04) * (0.25 + 0.75 * round), eave + y * (y < 0 ? 1 : 0.9 + 0.1 * lump) * round, 0]; // flat underneath
  }), mat(snowFrag.replace('rim*.9', 'rim*.9*(1.-smoothstep(-.1,.45,n.y))'), THREE.DoubleSide));
  // the roof it sits on: a dark board and a round gutter just under the snow
  const lead = mat(/* glsl */ `
    vec3 n = normalize(vN);
    vec3 c = solidLight(vec3(.27,.19,.23), vW, n) + vec3(.16,.09,.04)*max(-n.y,0.);
    gl_FragColor = finish(c, vW, 1.);`);
  const eaveFrom = -14, eaveTo = END - 0.2, len = eaveTo - eaveFrom, mid = ((eaveFrom + eaveTo) / 2) * side;
  const board = new THREE.BoxGeometry(len, 0.07, 0.46); board.translate(mid, eave - 0.125, 0.23);
  const gutter = new THREE.CylinderGeometry(0.05, 0.05, len, 16); gutter.rotateZ(Math.PI / 2); gutter.translate(mid, eave - 0.14, 0.49);
  for (const geo of [board, gutter]) piece_eave.push(add(geo, lead));

  // the bank: highest across the window's foot, falling away towards the street, running out of the
  // frame both ways. Behind the crest it drops out of sight; in front it runs down past the bottom edge.
  const crest = (s) => C - 0.55 * ss(0.75, 2.2, s) - 0.13 * ss(0.8, 3.6, -s)
    + 0.03 * Math.sin(s * 2.9 + 0.6) + 0.014 * Math.sin(s * 7.3 + 2) - 0.02;
  const bankShape = curve([[0.42, -0.6], [0.44, -0.2], [0.5, -0.04], [0.6, 0], [0.72, -0.045], [0.86, -0.2], [1.0, -0.5], [1.12, -0.95], [1.22, -1.6], [1.28, -3.6]], 60);
  const bank = add(sweep(-16, 16, 0.06, bankShape, (s, [z, y]) => [z, crest(s) + y, crest(s)]), mat(/* glsl */ `
    vec3 n = normalize(vN);
    // soft hollows in the face: shading only, so the outline stays one line
    vec2 p = vec2(vL.x, vL.y - vL.z);
    float e = .06, f = vnoise(p*2.1)*.7 + vnoise(p*5.3)*.3;
    float fx = vnoise((p+vec2(e,0.))*2.1)*.7 + vnoise((p+vec2(e,0.))*5.3)*.3 - f;
    float fy = vnoise((p+vec2(0.,e))*2.1)*.7 + vnoise((p+vec2(0.,e))*5.3)*.3 - f;
    n = normalize(n + vec3(fx, fy, 0.)*.8);
    float below = vTop - vL.y;
    vec3 c = snowLight(vW, n, 0.) * mix(vec3(1.09,1.07,1.05), vec3(.80,.84,.94), smoothstep(.02, 1.25, below)); // light at the rim, deeper below
    // two soft swells: lit on top, shaded underneath
    for(int i=0;i<2;i++){
      vec2 d = i==0 ? vec2((vL.x+.85)/.8, (below-.55)/.3) : vec2((vL.x-1.15)/1.0, (below-.95)/.36);
      c *= 1. + .11*exp(-dot(d,d))*clamp(-d.y*1.6, -1., 1.) + .02*exp(-dot(d,d));
    }
    // a little of the lamp reaches the crest in front of the glass
    c += vec3(.15,.07,0.)*exp(-vL.x*vL.x*2.2)*(1.-smoothstep(.05,.45,below));
    // grain, and a few glints that come and go
    c *= .975 + .05*vnoise(vec2(vL.x, vL.y - vL.z)*38.);
    vec2 g = vec2(vL.x, vL.y - vL.z)*22.;
    vec2 cell = floor(g);
    float pick = hash(vec3(cell, 4.));
    vec2 at = fract(g) - .5 - (vec2(hash(vec3(cell,5.)), hash(vec3(cell,6.)))-.5)*.5;
    float glint = step(.955, pick) * (1.-smoothstep(.06,.2,length(at))) * (.55+.45*sin(uTime*2.3 + pick*400.));
    c += glint*vec3(.30,.27,.24);
    // the one warm rim
    c = mix(c, vec3(1.,.86,.72), (1.-smoothstep(.0,.11,below))*.95);
    gl_FragColor = finish(c, vW, 1.);`, THREE.DoubleSide, 'varying float vTop;'));

  // level with the snow, the lens raised to the glass. Far enough back that the whole window and the
  // roof stay in frame to the end of the drift.
  const eye = C - 0.04;
  const aim = new THREE.Vector3(w.win[0] + tx * 0.24, C + 0.98, -(w.win[1] + ty * 0.24));
  const tallAim = new THREE.Vector3(w.win[0] + tx * 0.12, C + 1.2, -(w.win[1] + ty * 0.12));
  const standBack = (at, more) => {
    const from = new THREE.Vector3(w.cam[0], eye, -w.cam[1]);
    return from.addScaledVector(new THREE.Vector3(from.x - at.x, 0, from.z - at.z).normalize(), more);
  };
  const cam = standBack(aim, 0.55), tallCam = standBack(tallAim, 1.35);
  // only one shadow edge here: shade along the wall, sun beyond it
  const edge = new THREE.Vector4(nx, -ny, w.win[0] * nx + w.win[1] * ny + 2.1, 1);
  return { group, casters, closeOnly: [roof, bank, ...piece_eave], edge, cam, aim, tallCam, tallAim, g0, eave };
}
