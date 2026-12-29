import * as THREE from 'three';
import opentype from 'opentype.js';
import { shared, EXT, SUN } from './common.js';
import { loadPlace, localise } from './place.js';
import { snowHeight } from './ground.js';
import { makeLetters } from './letters.js';
import { buildWorld } from './world.js';
import { fetchPlace } from './tiles.js';
import { makeDoor } from './door.js';
import { fetchFacts } from './overture.js';
import { matchFacts } from './facts.js';
import { makeFinish } from './finish.js';
import { makeSound, renderTrack, roarLevel } from './sound.js';
import { makeCurtain } from './curtain.js';
import { makeLens } from './lens.js';
import { makeCollar, makeFlag, makeFlakes, makePuffs } from './extras.js';
import { loadVehicles } from './vehicles.js';

const q = new URLSearchParams(location.search);
const name = q.get('place') === 'levittown' ? 'levittown' : 'baker';
const VIEWS = ['front', 'street', 'window', 'run'];
const wanted = q.get('view') === 'low' ? 'window' : q.get('view');
let view = VIEWS.includes(wanted) ? wanted : 'front';
const PROMPT = 'TYPE YOUR ADDRESS', SHALLOW = 0.45;
let text = q.get('text') ?? (name === 'levittown' ? 'LEVITTOWN' : '');

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: q.has('capture') });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor('#E3C6C8');
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

const T = [], mark = (n) => T.push(`${n}:${Math.round(performance.now())}`);
const [home_, fontBuf] = await Promise.all([loadPlace(name), fetch('/fonts/BarlowCondensed-ExtraBold.ttf').then((r) => r.arrayBuffer()), document.fonts.load('10px BarlowX')]);
mark('fetched');
const font = opentype.parse(fontBuf);

const MW = 512, MH = 640;
const meltData = new Uint8Array(MW * MH);
const melt = new THREE.DataTexture(meltData, MW, MH, THREE.RedFormat);
melt.magFilter = melt.minFilter = THREE.LinearFilter;
melt.needsUpdate = true;
shared.uMelt.value = melt;

const letters = makeLetters(font);
const scene = new THREE.Scene();
let world = buildWorld({ place: home_, meltData, melt, letters });
mark('world');
const flag = makeFlag();
const collar = makeCollar();
const flakes = makeFlakes(), puffs = makePuffs();
scene.add(world.group, letters.group, flag, puffs.points, collar);
// the models come after the first frame: nothing on it needs them
let vehicles = null;
const vehiclesReady = loadVehicles().then((v3) => {
  vehicles = v3;
  scene.add(v3.group);
  v3.group.visible = true;
  renderer.compileAsync(v3.group, camera, scene);
  // and their shadow passes, or the dryer's entrance stalls while they compile
  const mats = v3.casters.map((o) => o.material);
  v3.casters.forEach((o) => (o.material = o.userData.depth));
  renderer.compileAsync(v3.group, camera, scene);
  v3.casters.forEach((o, i) => (o.material = mats[i]));
  v3.group.visible = view === 'run';
});
const camera = new THREE.PerspectiveCamera(45, 0.8, 0.5, 1400);
camera.add(flakes);
scene.add(camera);

// one sun shadow map, redrawn only when something on the ground moves
const shadowRT = new THREE.WebGLRenderTarget(2048, 2048);
shadowRT.depthTexture = new THREE.DepthTexture(2048, 2048, THREE.FloatType);
shadowRT.depthTexture.compareFunction = THREE.LessEqualCompare;
shadowRT.depthTexture.magFilter = shadowRT.depthTexture.minFilter = THREE.LinearFilter;
const sunCam = new THREE.OrthographicCamera(-170, 170, 150, -150, 1, 900);
// wide over the neighbourhood, tight round the hero window so its shadows stay soft and clean
function aimSun(focus, half) {
  sunCam.left = -half; sunCam.right = half; sunCam.top = half * 0.88; sunCam.bottom = -half * 0.88;
  sunCam.position.copy(focus).addScaledVector(SUN, 420);
  sunCam.lookAt(focus);
  sunCam.updateProjectionMatrix();
  sunCam.updateMatrixWorld();
  shared.uShadowMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(sunCam.projectionMatrix).multiply(sunCam.matrixWorldInverse);
  shadowsDirty = true;
}
const casters = () => [world.built.mesh, world.things, ...flag.children, ...(world.piece?.casters || [])];
const dummy = new THREE.DepthTexture(1, 1); // stands in while the map itself is being drawn
dummy.compareFunction = THREE.LessEqualCompare;
function drawShadows() {
  const all = view === 'run' && vehicles ? [...casters(), ...vehicles.casters] : casters();
  shared.uShadow.value = dummy;
  const hidden = [];
  if (!flagCasts) flag.children.forEach((o) => { if (o.visible) { o.visible = false; hidden.push(o); } });
  const flagWas = flag.visible;
  scene.traverse((o) => { if ((o.isMesh || o.isPoints) && o.visible && !all.includes(o)) { o.visible = false; hidden.push(o); } });
  const mats = all.map((o) => o.material);
  all.forEach((o) => (o.material = o.userData.depth));
  renderer.setRenderTarget(shadowRT);
  renderer.clear();
  renderer.render(scene, sunCam);
  renderer.setRenderTarget(null);
  all.forEach((o, i) => (o.material = mats[i]));
  hidden.forEach((o) => (o.visible = true));
  flag.visible = flagWas;
  shared.uShadow.value = shadowRT.depthTexture;
}

const lens = makeLens(renderer);
const curtain = makeCurtain(renderer);
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  const aspect = w / h, near = 0.5;
  camera.aspect = aspect;
  camera.near = near;
  if (view === 'run') {
    // the run sets its own lens every frame
  } else if (view !== 'window') {
    // 45° tall at 4:5. A taller screen keeps that width and top edge and grows downward.
    const t = Math.tan((22.5 * Math.PI) / 180) * near, half = t * 0.8;
    if (aspect <= 0.8) camera.projectionMatrix.makePerspective(-half, half, t, t - (2 * half) / aspect, near, 1400);
    else camera.projectionMatrix.makePerspective(-t * aspect, t * aspect, t, -t, near, 1400);
  } else {
    camera.fov = aspect < 0.6 ? 60 : 50;
    camera.updateProjectionMatrix();
    const piece = world.piece, tall = aspect < 0.6, aim = tall ? piece.tallAim : piece.aim, from = tall ? piece.tallCam : piece.cam;
    camera.projectionMatrix.elements[9] = (aim.y - from.y) / Math.hypot(aim.x - from.x, aim.z - from.z) / Math.tan((camera.fov * Math.PI) / 360);
  }
  // over a phone's keyboard the whole picture moves up, so the letters stay in sight
  if (view === 'front' && lift) camera.projectionMatrix.elements[9] -= (2 * lift) / h;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  const px = h * renderer.getPixelRatio();
  lens.resize(Math.round(w * renderer.getPixelRatio()), Math.round(px));
  flakes.material.uniforms.uH.value = puffs.points.material.uniforms.uH.value = world.spray.points.material.uniforms.uH.value = px / 2;
  lastPx = px / 2;
}
addEventListener('resize', resize);

let viewStart = 0, lastPx = 500, lift = 0, typed = null;
let stillUp = false;
const when = (i) => (q.has('still') || stillUp ? -1 : typed ? typed.at + (i - typed.keep) * 0.05 : viewStart + 0.35 + i * 0.13);
let landed = 0, flagFrom = null, flagAt = 0;
const flagPos = new THREE.Vector2(), flagTo = new THREE.Vector2();
const HOP = 0.09; // shorter than the gap between letters, so it has landed before the next one
const home = new THREE.Vector3(1e9, 0, 0);
function flagUpdate(t, last) {
  // the pole stands clear of the widest line, so the pennant never crosses a letter, and hops down that side
  const side = Math.min(Math.max(...letters.letters.map((l) => l.u1)) + 0.75, 9.2);
  const target = new THREE.Vector2(side, last ? last.v0 + 0.5 : Math.max(...letters.letters.map((l) => l.v0)));
  if (!target.equals(flagTo)) { flagFrom = flagFrom ? flagPos.clone() : target.clone(); flagTo.copy(target); flagAt = t; }
  const k = Math.min(1, Math.max(0, (t - flagAt) / HOP));
  flagPos.lerpVectors(flagFrom, flagTo, k * k * (3 - 2 * k));
  flag.position.set(flagPos.x, Math.sin(k * Math.PI) * 1.5, -flagPos.y);
  // stretched in the air, squashed on landing, then a short wobble
  const s = t - flagAt - HOP;
  const squash = s > 0 ? Math.exp(-s * 16) * Math.cos(s * 34) : 0;
  flag.scale.set(1 + 0.12 * squash, s > 0 ? 1 - 0.2 * squash : 1 + 0.1 * Math.sin(k * Math.PI), 1);
  flag.rotation.z = s > 0 ? -0.13 * Math.exp(-s * 9) * Math.sin(s * 30) : -0.1 * Math.sin(k * Math.PI);
  // its shadow goes where it goes
  const pose = new THREE.Vector3(flag.position.x + flag.position.y * 7, flag.position.z + flag.scale.y * 9, flag.rotation.z * 9);
  if (pose.distanceTo(home) > 0.02) { home.copy(pose); shadowsDirty = true; }
}

let shadowsDirty = true, flagCasts = true, camStart = 0, shade = -1;
const hint = document.getElementById('hint');
hint.textContent = matchMedia('(pointer: coarse)').matches ? 'Drag to drive' : 'Arrow keys or drag to drive';

// ---------------- the run
const held = new Set();
let drag = null, forced = null, latch = null; // latch: a flick shorter than a frame still counts
const input = () => {
  if (forced) return forced;
  let x = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0), y = (held.has('ArrowUp') ? 1 : 0) - (held.has('ArrowDown') ? 1 : 0);
  if (drag && (drag.x || drag.y)) { x = drag.x; y = drag.y; }
  if (!x && !y && latch) [x, y] = latch;
  latch = null;
  const l = Math.hypot(x, y);
  return l > 1 ? [x / l, y / l] : [x, y];
};
let runFocus = 0, peek = null;
// on a slow phone things are given up in order: blur, sparkle and grain; plumes; bending; shadow quality
let level = 0, slowFor = 0, lastReal = 0, shadowTick = 0;
function quality() {
  if (q.has('capture')) return;
  const real = performance.now(), ms = real - lastReal;
  lastReal = real;
  if (ms > 400 || (world.run.s.phase !== 'drive' && world.run.s.phase !== 'blast')) return; // only the run's own frames count, not a load or a compile
  slowFor = ms > 21 ? slowFor + ms / 1000 : Math.max(0, slowFor - ms / 2000);
  if (slowFor > 1.5 && level < 4) { level++; slowFor = 0; }
}
function runFrame(t) {
  if (!vehicles) return;
  quality();
  vehicles.group.visible = true;
  shared.uFine.value = lens.material.uniforms.uFine.value = level >= 1 ? 0 : 1;
  world.run.s.fine = level >= 2 ? 0.4 : 1;
  world.run.update(t, input());
  world.run.pose(vehicles);
  const c = world.run.camera(t, vehicles, canvas.clientWidth / canvas.clientHeight), tall = canvas.clientWidth / canvas.clientHeight < 0.6;
  camera.aspect = canvas.clientWidth / canvas.clientHeight;
  camera.fov = tall ? c.tallFov : c.fov;
  camera.position.copy(c.pos);
  camera.lookAt(c.aim);
  if (peek) { camera.position.set(...peek[0]); camera.lookAt(...peek[1]); }
  camera.updateProjectionMatrix();
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld();
  runFocus = c.focus;
  lens.material.uniforms.uCorner.value = 0;
  shared.uHaze.value = 1 - Math.max((c.top || 0) * 0.92, (c.far || 0) * 0.85); // a block seen from high up is seen in its own colours
  const phase = world.run.s.phase, driving = phase === 'blast' || phase === 'drive';
  // buildings in the way of the plough thin out, and only when one is: the hole opens and closes over a fifth of a second
  if (driving) {
    const p = vehicles.plough.position.clone().add(new THREE.Vector3(0, 1, 0)), size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const n = p.clone().project(camera);
    const covered = world.covers(camera.position, [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].map(([x, z]) => new THREE.Vector3(p.x + x, p.y, p.z + z)));
    const step = Math.max(0, Math.min(0.1, t - hideAt)) * 5;
    hole = covered ? Math.min(1, hole + step) : Math.max(0, hole - step);
    shared.uHide.value.set(((n.x + 1) / 2) * size.x, ((n.y + 1) / 2) * size.y, camera.position.distanceTo(p), size.y * 0.11 * hole);
  } else { shared.uHide.value.w = 0; hole = 0; }
  hideAt = t;
  shared.uBlast.value.set(vehicles.dryer.position.x + Math.sin(world.run.s.dyaw) * 18, vehicles.dryer.position.z - Math.cos(world.run.s.dyaw) * 18, level >= 3 ? 0 : world.run.s.hot, 0);
  hint.hidden = phase !== 'ready';
  // the run is over: a moment on the last view, then the two pictures of it
  if (phase !== 'done') doneAt = -1;
  else if (doneAt < 0) doneAt = t;
  else if (t - doneAt > 0.7 && !finish.up && (!q.has('capture') || q.has('finish'))) finish.show(pictures());
  flakes.material.uniforms.uThin.value = phase === 'ending' || phase === 'done' ? 1 : driving ? Math.min(1, 0.3 + world.run.s.share * 3) : 0;
  // the sun map travels with what is being looked at
  if (phase === 'entrance' || phase === 'ready' || phase === 'click') aimSun(new THREE.Vector3(vehicles.dryer.position.x * 0.5, 0, vehicles.dryer.position.z + 10), 70);
  else if (c.top > 0.5) { if (shadowTick++ % 20 === 0) aimSun(new THREE.Vector3(c.aim.x, 0, c.aim.z), 230); }
  else if (level < 4 || shadowTick++ % 3 === 0) aimSun(new THREE.Vector3(Math.round(c.aim.x / 4) * 4, 0, Math.round(c.aim.z / 4) * 4), 100);
}
// the finish camera takes the neighbourhood twice: under an empty melt map with every roof chunk in place,
// and as the player left it. Both square, to the same pixel
let doneAt = -1, hole = 0, hideAt = 0;
function pictures() {
  const W = 900, H = 1080, height = camera.position.y;
  const was = { fov: camera.fov, aspect: camera.aspect, melt: shared.uMelt.value, slab: world.slabs.uniform.value, blast: shared.uBlast.value.z, ratio: renderer.getPixelRatio() };
  const gone = [vehicles.group, flag, collar, letters.group, puffs.points, flakes, world.spray.points].filter((o) => o.visible);
  gone.forEach((o) => (o.visible = false));
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  lens.resize(W, H);
  camera.aspect = W / H;
  camera.fov = (Math.atan(175 / height) * 360) / Math.PI; // the cleared circle and a rim of what lies round it
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  shared.uBlast.value.z = 0;
  const take = () => {
    drawShadows();
    lens.render(scene, camera, 0);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    c.getContext('2d').drawImage(canvas, 0, 0);
    return c;
  };
  const empty = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat);
  const still = new THREE.DataTexture(new Uint8Array(was.slab.image.data.length), was.slab.image.width, was.slab.image.height);
  empty.needsUpdate = still.needsUpdate = true;
  shared.uMelt.value = empty;
  world.slabs.uniform.value = still;
  const before = take();
  shared.uMelt.value = was.melt;
  world.slabs.uniform.value = was.slab;
  const after = take();
  const [pu, pv] = world.place.pin;
  const p = new THREE.Vector3(pu, 0, -pv).project(camera);
  empty.dispose(); still.dispose();
  gone.forEach((o) => (o.visible = true));
  shared.uBlast.value.z = was.blast;
  camera.fov = was.fov;
  renderer.setPixelRatio(was.ratio);
  resize();
  camera.aspect = was.aspect;
  camera.updateProjectionMatrix();
  shadowsDirty = true;
  return { before, after, road: world.roadName, pin: Math.abs(p.x) < 1 && Math.abs(p.y) < 1 ? [((p.x + 1) / 2) * W, ((1 - p.y) / 2) * H] : null };
}

let flight = null;
function flagToPin(t) {
  const k = Math.min(1, (t - flight.t0) / 0.85), e = k * k * (3 - 2 * k);
  const stand = world.stand;
  flag.position.lerpVectors(flight.pos, stand.pos, e);
  flag.position.y += Math.sin(k * Math.PI) * 9;
  const s = t - flight.t0 - 0.85, squash = s > 0 ? Math.exp(-s * 12) * Math.cos(s * 28) : 0;
  flag.scale.lerpVectors(flight.scale, stand.scale, e);
  flag.scale.x *= 1 + 0.14 * squash;
  flag.scale.y *= s > 0 ? 1 - 0.22 * squash : 1;
  flag.rotation.z = s > 0 ? -0.1 * Math.exp(-s * 8) * Math.sin(s * 26) : -0.22 * Math.sin(k * Math.PI);
  flag.children[1].scale.x = 1 + (stand.face - 1) * e; // turns in the air
  collar.visible = k >= 1;
  shadowsDirty = shadowsDirty || (world.inRoad && s < 0.5);
}

// every view but the run is buried: what was melted comes back
function bury() {
  meltData.fill(0); melt.needsUpdate = true; world.slabs.reset(); world.spray.clear(); shadowsDirty = true;
}

function setView(v) {
  view = v;
  finish.hide();
  doneAt = -1;
  const { built, piece, stand, inRoad, roadName, streetName } = world;
  typed = null;
  if (v !== 'front') stillUp = false;
  if (v !== 'run') bury();
  const named = q.get('names') !== '0';
  letters.set(v === 'street' ? (named ? roadName : '') : v === 'front' ? text || PROMPT : '', v === 'street' ? streetName : undefined, { depth: v === 'front' && !text ? SHALLOW : 1 });
  puffs.clear();
  landed = 0; flagFrom = null; flagTo.set(1e9, 0); home.set(1e9, 0, 0);
  flag.visible = v === 'front' || v === 'street';
  flag.scale.set(1, 1, 1); flag.rotation.z = 0;
  flag.children[1].scale.x = 1;
  collar.visible = false;
  collar.position.set(stand.pos.x, stand.ground - 0.08, stand.pos.z);
  collar.scale.setScalar(stand.scale.x);
  if (v === 'street' && !flight) {
    flag.position.copy(stand.pos); flag.scale.copy(stand.scale); flag.children[1].scale.x = stand.face;
    collar.visible = true;
  }
  if (v !== 'street') flight = null;
  if (v === 'front') flag.position.set(-6, 0, -34);
  built.quiet.set(stand.pos.x, stand.pos.z, v === 'street' && !inRoad ? 1 : 0);
  // a flag at a wall would throw its shadow loose across the road, so it casts none there
  flagCasts = !(v === 'street' && !inRoad);
  shared.uRaise.value = v === 'window' ? 0.75 : 0;
  // close up, the set piece brings its own roof, and no warm pools or ground lie in front of the wall
  built.pools.visible = v !== 'window';
  for (const o of piece?.closeOnly || []) o.visible = v === 'window';
  built.roofOff.value = v === 'window' ? 1 : 0;
  if (piece) {
    shared.uClip.value.set(piece.edge.x, piece.edge.y, piece.edge.z - 2.15, v === 'window' ? 1 : 0); // just behind the wall's face: the raised snow must not show in front of it
    shared.uEdge.value.copy(piece.edge).setW(v === 'window' ? 1 : 0);
  } else { shared.uClip.value.w = 0; shared.uEdge.value.w = 0; }
  flakes.material.uniforms.uNear.value = v === 'window' ? 0 : 1; // nothing big between the eye and the glass
  if (v === 'run') world.run.reset(now);
  else { camera.fov = 45; camera.updateProjectionMatrix(); shared.uHaze.value = 1; shared.uHide.value.w = 0; shared.uBlast.value.z = 0; lens.material.uniforms.uCorner.value = 1; shared.uFine.value = lens.material.uniforms.uFine.value = 1; }
  if (vehicles) vehicles.group.visible = v === 'run';
  hint.hidden = true;
  flakes.material.uniforms.uThin.value = 0;
  lens.material.uniforms.uShade.value = 0; shade = -1;
  door.show(v);
  if (v === 'window') aimSun(piece.aim.clone(), 24);
  else aimSun(new THREE.Vector3(0, 0, -60), 170);
  resize();
}

function frame(t) {
  shared.uTime.value = t;
  sound.update(view === 'run' ? world.run.s : null, finish.up);
  curtain.update(t);
  world.ground.material.uniforms.uNamesOn.value = 0; // the big words are the only names
  const k_ = filling ? 1 - (t - filling) / 0.35 : 0;
  if (filling) { if (k_ > 0) letters.fillIn(k_); else filling = 0; }
  const last = filling ? null : letters.update(t, when);
  const count = letters.letters.filter((l) => l.cut).length;
  if (count > landed && !q.has('still') && !stillUp && last && (view !== 'front' || text)) puffs.burst(last, t);
  landed = count;
  if (flight) flagToPin(t);
  if (view === 'run') runFrame(t);
  else if (view !== 'window') {
    if (view === 'front' && letters.letters.length && !filling && !flight) flagUpdate(t, last);
    // the camera carries on from where it was, through Enter
    const push = Math.min(Math.max(0, t - camStart), 12) * 0.22;
    camera.position.set(0, 33, 50);
    const aim = new THREE.Vector3(0, 1, -17);
    camera.lookAt(aim);
    camera.position.addScaledVector(aim.clone().sub(camera.position).normalize(), q.has('still') ? 0 : push);
    if (view === 'street') {
      const k = flight ? Math.min(1, (t - flight.t0) / 0.85) : 1;
      camera.position.z -= world.streetShift * k * k * (3 - 2 * k);
      // the streets come up through the powder: the eye settles down onto them
      const rise = q.has('still') || !camStart ? 0 : Math.max(0, 1 - (t - camStart) / 1.1);
      camera.position.y += 11 * rise * rise;
    }
  } else {
    // a slow drift towards the glass
    const k = Math.min(1, Math.max(0, t - viewStart) / 9) * 0.3;
    // a tall screen is narrow: it looks further round the corner
    const piece = world.piece, tall = camera.aspect < 0.6, aim = tall ? piece.tallAim : piece.aim, from = tall ? piece.tallCam : piece.cam;
    // level, so the eye never rises above the snow
    camera.position.copy(from).addScaledVector(new THREE.Vector3(aim.x - from.x, 0, aim.z - from.z).normalize(), k);
    camera.lookAt(aim.x, from.y, aim.z);
  }
  // the street is held long enough to be read, then the powder takes the eye to one window
  // held 0.5 s from when the road's last letter has landed, however long its name
  const held1 = Math.max(1.8, 0.35 + letters.letters.length * 0.13 + 0.5);
  if (view === 'street' && !q.has('capture') && !curtain.busy && t - viewStart > held1 && world.piece) curtain.start(t, () => powder('window'));
  // after the hold, something very large comes between the window and the sun. With no houses the street is held instead
  if ((view === 'window' || (view === 'street' && !world.piece && t - viewStart > held1)) && !q.has('still') && !curtain.busy) {
    if (shade < 0 && t - viewStart > (view === 'street' ? held1 : 1.8)) shade = t;
    if (shade >= 0) {
      const k = (t - shade) / 0.7;
      lens.material.uniforms.uShade.value = Math.min(1, k);
      if (k >= 1.12 && vehicles) { viewStart = t; setView('run'); runFrame(t); }
    }
  }
  if (shadowsDirty) { drawShadows(); shadowsDirty = false; }
  lens.render(scene, camera, view === 'window' ? camera.position.distanceTo(world.piece.aim) : view === 'run' ? runFocus : 0);
  curtain.render(t);
}

resize();
let t0 = performance.now(), now = 0;
let filling = 0;
// from the door the sky of snow drops; behind it the place is built, and its streets come up through the powder
const powder = (v) => { flight = null; viewStart = camStart = now; setView(v); };
function drop(next) {
  if (curtain.busy) return;
  let built = null, failed = false;
  door.busy(true);
  sound.drop(0.5);
  filling = now || 0.001;
  const from = { pos: flag.position.clone(), scale: flag.scale.clone() };
  const started = next();
  started.then((place) => (built = place), () => (failed = true));
  curtain.start(now, () => {
    door.busy(false);
    if (failed) { powder('front'); door.fail('The map did not load. Try again, or try Baker Street.'); return; }
    if (built !== world.place) {
      scene.remove(world.group);
      world.dispose();
      world = buildWorld({ place: built, meltData, melt, letters });
      scene.add(world.group);
      world.spray.points.material.uniforms.uH.value = lastPx;
      renderer.compileAsync(scene, camera);
    }
    viewStart = camStart = now;
    flight = { t0: now + 0.25, ...from };
    setView('street');
    flag.position.copy(from.pos); flag.scale.copy(from.scale); flag.visible = true;
    if (world.bare) door.note('The map has no houses here yet.');
  }, () => failed || built !== null);
}
let baker = name === 'baker' ? home_ : null;
const toBaker = () => drop(async () => (baker ||= await loadPlace('baker')));
// the map's tiles, and alongside them Overture's facts, waited for at most half a second more
async function visit(lat, lon, cc) {
  const late = new AbortController();
  const facts = fetchFacts(lat, lon, late.signal).catch(() => null);
  const data = await fetchPlace(lat, lon);
  const others = await Promise.race([facts, new Promise((done) => setTimeout(done, 500, null))]);
  if (others) matchFacts(data.buildings, others);
  else late.abort();
  data.cc = cc;
  return data;
}
const toPin = (lat, lon, cc) => drop(async () => localise('here', await visit(lat, lon, cc)));
const toDoor = () => {
  if (curtain.busy) return;
  let ready = !!baker && world.place === baker;
  const get = baker ? Promise.resolve(baker) : loadPlace('baker').then((p) => (baker = p));
  get.then(() => (ready = true));
  curtain.start(now, () => {
    if (world.place !== baker) { scene.remove(world.group); world.dispose(); world = buildWorld({ place: baker, meltData, melt, letters }); scene.add(world.group); world.spray.points.material.uniforms.uH.value = lastPx; }
    text = ''; door.clear(); powder('front');
  }, () => ready || !!baker);
};
const door = makeDoor({
  // every keystroke is pressed into the snow
  typing(value, focused) {
    if (view !== 'front' || filling) return;
    stillUp = false;
    const before = text ? letters.letters.length : 0, was = text;
    text = value;
    if (!value && !focused) { letters.set(PROMPT, undefined, { depth: SHALLOW, keep: 99 }); return; }
    const keep = value.startsWith(was) ? before : Math.max(0, value.replace(/\s/g, '').length - 1);
    typed = { at: now, keep };
    landed = keep;
    letters.set(value, undefined, { keep });
    if (!letters.letters.length) flagTo.set(1e9, 0);
    shadowsDirty = true;
  },
  keyboard(px) { lift = px; resize(); },
  letterArea() {
    // where the lettering stands on screen, for the field under it and for the keyboard
    if (view !== 'front' || !letters.letters.length) return null;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    camera.updateMatrixWorld();
    for (const l of letters.letters) for (const c of l.contours) for (const [u, v] of c) {
      const p = new THREE.Vector3(u, 0, -v).project(camera);
      const x = ((p.x + 1) / 2) * canvas.clientWidth, y = ((1 - p.y) / 2) * canvas.clientHeight + lift;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return { x0, x1, y0, y1 };
  },
  find: toPin,
  baker: toBaker,
});
const finish = makeFinish({ again: () => toDoor() });
const sound = makeSound(document.getElementById('mute'));
// capture mode leaves out the privacy line, "Try Baker Street" and the mute button; the field stays, unseen
if (q.has('capture')) document.body.classList.add('capture');
function act(key) {
  if (curtain.busy || filling) return;
  if (key === 'v' && q.has('capture')) { flight = null; viewStart = camStart = now; setView(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]); }
  else if (view === 'front') { if (key === 'Enter' && text) toBaker(); } // only a scripted take arrives here with its text given
  else if (view === 'street') { if (world.piece) curtain.start(now, () => powder('window')); }
  else if (view === 'window') { if (shade < 0) shade = now; }
}
addEventListener('keydown', (e) => { if (view === 'run') world.run.s.skip = true; if (door.typingNow(e)) return; if (e.key.startsWith('Arrow')) { e.preventDefault(); held.add(e.key); latch = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (view === 'run') return; } if (!e.repeat) act(e.key); });
addEventListener('keyup', (e) => held.delete(e.key));
addEventListener('blur', () => { held.clear(); drag = null; });
canvas.addEventListener('pointerdown', (e) => {
  if (view === 'run') { world.run.s.skip = true; drag = { at: [e.clientX, e.clientY], x: 0, y: 0 }; canvas.setPointerCapture(e.pointerId); }
  else act('tap');
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  // where the finger is from where it went down; the start trails behind a long drag
  let dx = e.clientX - drag.at[0], dy = e.clientY - drag.at[1];
  const d = Math.hypot(dx, dy);
  if (d > 60) { drag.at[0] += (dx / d) * (d - 60); drag.at[1] += (dy / d) * (d - 60); dx *= 60 / d; dy *= 60 / d; }
  drag.x = d < 8 ? 0 : dx / 45; drag.y = d < 8 ? 0 : -dy / 45;
  if (d >= 8) latch = [drag.x, drag.y];
});
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => (drag = null));

if (view === 'run' || q.has('capture')) await vehiclesReady;
// the page's own still is on screen already, with the line pressed: the first live frame matches it
if (view === 'front' && !text) stillUp = true;
setView(view);
curtain.warm();
door.ready();
// and the window's own roof and bank, or the first way through the powder stalls while they compile
if (world.piece) {
  const piece = world.piece, was = piece.closeOnly.map((o) => o.visible);
  piece.closeOnly.forEach((o) => (o.visible = true));
  renderer.compileAsync(scene, camera);
  piece.closeOnly.forEach((o, i) => (o.visible = was[i]));
}
frame(q.has('t') ? +q.get('t') : 0);
mark('first frame');
window.__marks = T.join(' ');
window.__world = () => ({ road: world.roadName, pin: world.place.pin.map(Math.round), houses: world.place.buildings.length, slide: world.slide, window: !!world.piece });
window.__drop = toPin;
window.__ready = performance.now();
window.__sfx = () => (view === 'run' ? { level: roarLevel(world.run.s), waves: world.run.s.waves, waveAt: world.run.s.waveAt, ending: world.run.s.ending, phase: world.run.s.phase, t: world.run.s.t } : { level: 0 });
window.__track = renderTrack;
window.__audio = () => sound.state();
window.__frame = (t) => { now = t; frame(t); };
window.__run = () => world.run.stats();
// for the tests, which run on this machine only
if (location.hostname === 'localhost') Object.assign(window, { __state: () => world.run.s, __hole: () => hole, __place: () => world.place, __fetch: visit, __thaw: () => { meltData.fill(255); melt.needsUpdate = true; }, __melted: (u, v) => world.run.meltedAt(u, v), __step: (t, x, y) => { now = t; forced = x === null ? null : [x, y]; world.run.update(t, input()); }, __screen: (u, y, v) => { const p = new THREE.Vector3(u, y, -v).project(camera); return [(p.x + 1) / 2, (1 - p.y) / 2]; } });
window.__peek = (from, at) => (peek = from ? [from, at] : null);
window.__hung = () => world.slabs.hung();
window.__drive = (x, y) => (forced = x === null ? null : [x, y]);
window.__end = () => world.run.endNow();
window.__blocks = () => world.run.list();
window.__aim = (u, v) => (forced = world.run.toward(u, v));
window.__origin = world.run.origin;
window.__level = () => level;
window.__key = act;
window.__view = () => view;
window.__info = () => renderer.info.render;
// where a point of the ground (u right, v up the road) lands on screen, for reading pixels
window.__project = (u, v) => {
  const p = new THREE.Vector3(u, snowHeight(world.fields.sample, u, v, world.halfFlat), -v).project(camera);
  return [((p.x + 1) / 2) * canvas.width, ((1 - p.y) / 2) * canvas.height];
};
window.__road = (u, v) => [world.fields.sample(u, v, 0), world.fields.sample(u, v, 1)];
// cost of one frame with and without the shadow pass, waiting for the GPU each time
window.__bench = (n = 90) => {
  const gl = renderer.getContext(), px = new Uint8Array(4);
  const run = (shadows) => {
    const from = performance.now();
    for (let i = 0; i < n; i++) { shadowsDirty = shadows; frame(now); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    return +((performance.now() - from) / n).toFixed(2);
  };
  return { frameMs: run(false), withShadowMs: run(true) };
};
if (!q.has('t') && !q.has('capture'))
  renderer.setAnimationLoop(() => {
    let next = (performance.now() - t0) / 1000;
    // outside the run a long stall (a place being built, a shader compiling) stops the clock, so no hold or fall is skipped
    if (view !== 'run' && next - now > 0.1) { t0 += (next - now - 0.02) * 1000; next = now + 0.02; }
    frame((now = next));
  });
