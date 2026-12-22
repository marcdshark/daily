// Santa / Satan, motion version. One engine, three worlds (window.WORLD).
// Everything is a function of t (seconds). ?t=<s> renders one frame; no Math.random.
(function () {
  const W = 1080, H = 1350, L = 40, E = 256, NP = 23;
  const P = ROUTES.pieces;
  const WORLD = window.WORLD;

  // ---- data: status per piece per expert: 0 none, 1 santa only, 2 satan only, 3 both
  const ST = [];
  const SHARE = [];
  for (let p = 0; p < NP; p++) {
    const s = new Uint8Array(L * E);
    let both = 0;
    for (let l = 0; l < L; l++) {
      for (const id of ROUTES.santa[l][p]) s[l * E + id] |= 1;
      for (const id of ROUTES.satan[l][p]) s[l * E + id] |= 2;
    }
    for (let i = 0; i < s.length; i++) if (s[i] === 3) both++;
    ST.push(s);
    SHARE.push(both / (L * 8));
  }
  let avg = 0, mx = 0;
  for (let p = 2; p < NP; p++) { avg += SHARE[p]; mx = Math.max(mx, SHARE[p]); }
  avg /= NP - 2;

  // ---- timeline (music: ~150 bpm, 0.4 s beat). Total 15.7 s, same as the track.
  const DUR = [];
  for (let p = 0; p < NP; p++) {
    if (p === 0) DUR.push(1.6);            // cold open: SANTA -> SATAN, "Dear", all white
    else if (p === 1) DUR.push(2.0);       // the name: the split
    else DUR.push(/^[,.]$/.test(P[p].trim()) ? 0.3 : 0.5);
  }
  const START = []; let T = 0; for (const d of DUR) { START.push(T); T += d; }
  const END = 15.7; // end hold until here

  // ---- helpers
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const sm = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const eo = x => 1 - Math.pow(1 - clamp(x), 3);
  const eio = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const spring = u => u <= 0 ? 0 : 1 - Math.exp(-9 * u) * Math.cos(16 * u);
  function hash(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; h = h ^ (h >>> 16); return (h >>> 0) / 4294967296; }
  const lerp = (a, b, x) => a + (b - a) * x;

  function pieceAt(t) {
    let i = 0; while (i < NP - 1 && START[i + 1] <= t) i++;
    return { i, u: t - START[i] };
  }

  // ---- geometry: 40 stacked discs (layers) of 256 experts each, phyllotaxis
  const GX = new Float32Array(L * E), GY = new Float32Array(L * E), GZ = new Float32Array(L * E);
  for (let l = 0; l < L; l++) for (let e = 0; e < E; e++) {
    const k = l * E + e, r = Math.sqrt((e + .5) / E), a = e * 2.399963;
    // one sunflower: all 10240 experts, layer 1 in the middle, layer 40 at the rim
    const n = k, rr = Math.sqrt((n + .5) / (L * E)), aa = n * 2.399963;
    GX[k] = rr * Math.cos(aa); GY[k] = rr * Math.sin(aa); GZ[k] = 0;
  }
  function proj(x, y, z, c) {
    const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
    const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
    const k = c.f / (c.dist - z2);
    return [c.cx + x1 * k, c.cy - y2 * k, k, z2];
  }

  // ---- canvases
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const NG = 8; // depth groups of 5 layers
  const groups = []; for (let g = 0; g < NG; g++) { const c = document.createElement('canvas'); c.width = W; c.height = H; groups.push(c); }
  const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; const tctx = tmp.getContext('2d');

  // grain and halftone textures, seeded
  function texture(kind) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    if (kind === 'grain') {
      const im = g.createImageData(W, H);
      for (let i = 0; i < W * H; i++) { const v = hash(i, 7) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
      g.putImageData(im, 0, 0);
    } else if (kind === 'halftone') {
      g.fillStyle = 'rgba(0,0,0,1)';
      const s = 9;
      for (let y = 0; y < H; y += s) for (let x = (y / s) % 2 ? s / 2 : 0; x < W; x += s) {
        const d = Math.hypot(x - W * .62, y - H * .34) / (W * .9);
        const r = clamp(.6 + d * 2.4, .4, 3.6);
        g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
      }
    }
    return c;
  }
  const GRAIN = texture('grain');
  const HALF = WORLD.halftone ? texture('halftone') : null;

  // ---- world-specific dot drawing
  function dotStyle(status) {
    return status === 3 ? WORLD.both : status === 1 ? WORLD.santa : WORLD.satan;
  }

  // ---- the frame
  function draw(t) {
    t = clamp(t, 0, END - 1e-6);
    const { i, u } = pieceAt(Math.min(t, T - 1e-6));
    const inEnd = t >= T;
    const prev = Math.max(0, i - 1);
    const w = i === 0 ? 1 : sm(u / .35);           // status crossfade, relaxed
    const pop = spring(u);                          // beat hit

    // camera: slow orbit, push-in through the letter, pull back at the end
    const prog = t / END;
    const endK = eio((t - T) / 1.2);
    const cam = {
      yaw: .22 * Math.sin(t * .32),
      pitch: lerp(.42, .26, eio(prog)) - endK * .12,
      dist: lerp(4.1, 3.45, eio(prog)) + endK * .5,
      f: 1290, cx: W / 2, cy: 640
    };
    // focus plane sweeps through the layers on each beat; at the end everything comes into focus
    const focusL = 19.5 + 19.5 * Math.sin(t * .55 - 1.2); // focus drifts slowly from the middle to the rim and back
    const spin = t * .045;
    const cS = Math.cos(spin), sS = Math.sin(spin);
    const dofK = (1 - endK) * WORLD.dof;

    // background
    WORLD.background(ctx, t);

    // giant display type (the anagram), behind the stack

    // field, by depth group, blurred by distance from the focus plane
    const cur = ST[i], pre = ST[prev];
    const order = [], lit = [];
    for (let g = 0; g < NG; g++) {
      const gc = groups[g], gx = gc.getContext('2d');
      gx.setTransform(1, 0, 0, 1, 0, 0); gx.clearRect(0, 0, W, H);
      gx.globalCompositeOperation = WORLD.blend || 'source-over';
      let zsum = 0, n = 0;
      for (let l = g * 5; l < g * 5 + 5; l++) {
        for (let e = 0; e < E; e++) {
          const k = l * E + e;
          const [x, y, s, z] = proj(GX[k] * cS - GY[k] * sS, GX[k] * sS + GY[k] * cS, GZ[k], cam);
          zsum += z; n++;
          const a = pre[k], b = inEnd ? cur[k] : cur[k];
          const sa = a ? 1 : 0, sb = b ? 1 : 0;
          const on = i === 0 ? sb : lerp(sa, sb, w);
          // idle expert
          WORLD.idle(gx, x, y, s);
          if (on > .02) {
            const st = ((w > .5 || i === 0) ? b : a) || b || a;
            const changed = a !== b && i > 0;
            const sc = s * (1 + (changed ? .15 * (1 - eo(u / .4)) : 0)) * on;
            lit.push([x, y, sc, st, k]);
          }
        }
      }
      order.push({ g, z: zsum / n });
    }
    order.sort((a, b) => a.z - b.z);
    for (let j = 0; j < order.length; j++) {
      const { g } = order[j];
      const d = Math.abs((g * 5 + 2) - focusL) / 5;
      const blur = Math.min(11, d * 2.6 * dofK);
      ctx.save();
      ctx.filter = blur > .3 ? `blur(${blur.toFixed(1)}px)` : 'none';
      ctx.globalAlpha = 1 - Math.min(.45, d * .07 * dofK);
      ctx.globalCompositeOperation = WORLD.groupBlend || 'source-over';
      ctx.drawImage(groups[g], 0, 0);
      ctx.restore();
    }
    // lit experts stay sharp: the blur is only on the flower around them
    if (WORLD.litGlow) {
      // a soft glow under each lit expert gives depth; the expert itself stays sharp on top
      tctx.setTransform(1, 0, 0, 1, 0, 0); tctx.clearRect(0, 0, W, H);
      for (const [x, y, sc, st, k] of lit) WORLD.dot(tctx, x, y, sc * 2.4, st, k);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.filter = 'blur(10px)'; ctx.globalAlpha = WORLD.litGlow; ctx.drawImage(tmp, 0, 0); ctx.restore();
    }
    ctx.save(); ctx.globalCompositeOperation = WORLD.blend || 'source-over';
    for (const [x, y, sc, st, k] of lit) WORLD.dot(ctx, x, y, sc, st, k);
    ctx.restore();
    if (WORLD.bloom) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.filter = 'blur(18px)'; ctx.globalAlpha = WORLD.bloom;
      ctx.drawImage(cv, 0, 0); ctx.restore();
    }

    if (WORLD.underText) WORLD.underText(ctx, cv, t);
    drawText(t, i, u, inEnd, endK);
    WORLD.finish(ctx, t);
    window.__t = t;
  }

  // ---- giant type: SANTA, the N walks to the end, SATAN
  const NAME_A = 'SANTA';
  // letter slots: S A N T A -> S A T A N
  const FROM = [0, 1, 2, 3, 4], TO = [0, 1, 4, 2, 3];
  function giantState(t, i, u) {
    // anagram between 0.35 and 1.25 s; afterwards the word stays SATAN with SANTA ghosted
    const k = eio((t - .35) / .9);
    const vis = i <= 1 ? 1 : lerp(1, WORLD.giantRest, eo((t - START[2]) / .6));
    return { k, vis };
  }
  function giantLetters(t) {
    const { k } = giantState(t, 0, 0);
    const size = 300, cw = 196, x0 = (W - cw * 5) / 2 + cw / 2, yb = 1010;
    return NAME_A.split('').map((ch, j) => {
      const x = lerp(x0 + FROM[j] * cw, x0 + TO[j] * cw, k);
      const lift = j === 2 ? -Math.sin(k * Math.PI) * 230 : 0;
      return { ch, x, y: yb + lift, j, k, size };
    });
  }
  function drawGiantType(t, i, u) { WORLD.giant(ctx, giantLetters(t), giantState(t, i, u), 'back', t); }
  function drawGiantTypeFront(t, i, u) { WORLD.giant(ctx, giantLetters(t), giantState(t, i, u), 'front', t); }

  // ---- counter, source, the letter, legend. Nothing overlaps: top band, flower, letter block.
  function drawText(t, i, u, inEnd, endK) {
    const M = 72;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    const share = inEnd ? lerp(SHARE[NP - 1], avg, endK) : (i === 0 ? 1 : lerp(SHARE[Math.max(0, i - 1)], SHARE[i], eo(u / .3)));
    ctx.font = `${WORLD.numWeight} 120px ${WORLD.font}`; ctx.fillStyle = WORLD.ink;
    ctx.fillText(Math.round(share * 100) + '%', M - 4, 168);
    ctx.font = `500 25px ${WORLD.font}`; ctx.fillStyle = WORLD.inkSoft;
    ctx.fillText(inEnd ? 'of the experts are the same in both letters, on average' : 'of the experts are the same in both letters', M, 210);
    if (inEnd && mx < 1) { ctx.globalAlpha = eo((t - T - .5) / .5); ctx.fillText('and never all of them', M, 244); ctx.globalAlpha = 1; }

    ctx.textAlign = 'right'; ctx.font = `500 22px ${WORLD.font}`; ctx.fillStyle = WORLD.inkSoft;
    ctx.fillText('Qwen4-35B-A3B', W - M, 104);
    ctx.fillText('40 layers × 256 experts', W - M, 134);
    ctx.fillText('8 experts per word in each layer', W - M, 164);
    ctx.textAlign = 'left';

    // the letter
    ctx.font = `600 21px ${WORLD.font}`; ctx.fillStyle = WORLD.inkSoft;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
    ctx.fillText('THE LETTER', M, 1058);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    const last = inEnd ? NP - 1 : i;
    const size = 42, lh = 54, maxX = W - M;
    let x = M, y = 1112;
    for (let p = 0; p <= last; p++) {
      const current = p === last && !inEnd;
      const a = current ? eo(u / .22) : 1;
      const parts = p === 1
        ? [[' Santa', WORLD.santaInk], [' /', WORLD.inkSoft], [' Satan', WORLD.satanInk]]
        : [[P[p], current ? WORLD.ink : WORLD.inkLetter]];
      ctx.font = `${current ? 600 : 400} ${size}px ${WORLD.font}`;
      for (let [txt, col] of parts) {
        if (x === M) txt = txt.trimStart();
        let tw = ctx.measureText(txt).width;
        if (x + tw > maxX) { x = M; y += lh; txt = txt.trimStart(); tw = ctx.measureText(txt).width; }
        ctx.globalAlpha = a; ctx.fillStyle = col; ctx.fillText(txt, x, y); ctx.globalAlpha = 1;
        x += tw;
      }
    }

    // legend: small, to the right, under the letter
    ctx.font = `500 20px ${WORLD.font}`;
    const leg = [['Santa only', WORLD.santa], ['Satan only', WORLD.satan], ['both', WORLD.both]];
    let lx = W - M;
    for (let k = leg.length - 1; k >= 0; k--) {
      const [txt, col] = leg[k];
      const tw = ctx.measureText(txt).width;
      ctx.fillStyle = WORLD.inkSoft; ctx.fillText(txt, lx - tw, 1300);
      lx -= tw + 12;
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(lx, 1293, 6, 0, 6.283); ctx.fill();
      lx -= 34;
    }
    ctx.restore();
  }

  // ---- shared world helpers
  window.MOTION = { W, H, GRAIN, HALF, hash, clamp, sm, eo, lerp, avg, END };

  // ---- mount: ?t= renders one frame; otherwise a player with the music
  function mount() {
    document.body.appendChild(cv);
    const q = new URLSearchParams(location.search);
    window.__render = draw;
    if (q.has('t')) { draw(parseFloat(q.get('t'))); document.body.classList.add('still'); return; }
    const audio = new Audio('music.m4a');
    let playing = false, t0 = 0, off = 0;
    const bar = document.createElement('div'); bar.className = 'bar';
    bar.innerHTML = '<button>play with music</button><input type="range" min="0" max="15.7" step="0.01" value="0"><span></span>';
    document.body.appendChild(bar);
    const btn = bar.querySelector('button'), rng = bar.querySelector('input'), lab = bar.querySelector('span');
    const now = () => playing ? (audio.currentTime) : off;
    btn.onclick = () => {
      if (playing) { off = audio.currentTime; audio.pause(); playing = false; btn.textContent = 'play with music'; }
      else { audio.currentTime = off >= END - .05 ? 0 : off; audio.play(); playing = true; btn.textContent = 'pause'; }
    };
    audio.onended = () => { playing = false; off = 0; btn.textContent = 'play with music'; };
    rng.oninput = () => { off = parseFloat(rng.value); if (playing) audio.currentTime = off; };
    const loop = () => { const t = now(); draw(t); rng.value = t; lab.textContent = t.toFixed(2) + ' s'; requestAnimationFrame(loop); };
    loop();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
