// The wind, the dryer's roar and the whump of snow and houses, made from noise and sines. One synth for the page
// and, offline, for the clip's track.
import { rand } from './common.js';

function synth(ctx) {
  const rnd = rand(97);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  noise.getChannelData(0).forEach((_, i, a) => (a[i] = rnd() * 2 - 1));
  // nothing leaves above 0.8 of full scale, so no peak passes -1 dBTP
  const limit = ctx.createWaveShaper();
  limit.curve = Float32Array.from({ length: 1025 }, (_, i) => 0.8 * Math.tanh((i / 512 - 1) * 1.6));
  limit.oversample = '4x';
  const master = ctx.createGain();
  master.connect(limit).connect(ctx.destination);
  const filter = (type, f, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const gain = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const source = () => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; return s; };

  // the roar: a broad rush of air, its howl, and the motor under it
  const roar = gain(0);
  roar.connect(master);
  const air = source();
  air.connect(filter('lowpass', 2600)).connect(gain(0.42)).connect(roar);
  air.connect(filter('bandpass', 620, 1.4)).connect(gain(0.9)).connect(roar);
  air.start();
  for (const [type, f, v] of [['sawtooth', 92, 0.11], ['sawtooth', 93.4, 0.09], ['triangle', 368, 0.04]]) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = f;
    o.connect(filter('lowpass', 900)).connect(gain(v)).connect(roar);
    o.start();
  }

  // a faint wind over the snow until the coil lights, slowly breathing
  const wind = gain(0), gust = gain(1), sway = ctx.createOscillator(), depth = gain(0.35);
  const breeze = source();
  breeze.connect(filter('bandpass', 480, 0.8)).connect(gust).connect(wind).connect(master);
  sway.frequency.value = 0.23;
  sway.connect(depth).connect(gust.gain);
  breeze.start(0, 0.7); sway.start();

  return {
    master,
    wind(level, t) { wind.gain.setTargetAtTime(level * 0.16, t, 0.25); },
    roar(level, t) { roar.gain.setTargetAtTime(level * 0.55, t, 0.12); },
    whump(t, size = 1) {
      const o = ctx.createOscillator(), g = gain(0);
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(36, t + 0.4);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.9 * size, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      o.connect(g).connect(master);
      o.start(t); o.stop(t + 0.65);
      const s = source(), sg = gain(0);
      sg.gain.setValueAtTime(0, t);
      sg.gain.linearRampToValueAtTime(0.7 * size, t + 0.04);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      s.connect(filter('lowpass', 420)).connect(sg).connect(master);
      s.start(t); s.stop(t + 0.5);
    },
  };
}

// how loud the dryer is, from where the run stands
export function roarLevel(s) {
  if (!s || !s.phase || s.phase === 'done') return 0;
  if (s.phase === 'blast') return 1;
  if (s.phase === 'ending') return s.t - s.ending < 4.6 ? 0.7 : 0; // out with the last patch
  return s.hot * (s.phase === 'drive' ? 0.75 : 0.25); // ticking over until the first move
}

// the wind has the place to itself until the coil lights
export function windLevel(s) {
  if (!s || !s.phase) return 1;
  if (s.phase === 'entrance' || s.phase === 'ready' || s.phase === 'click') return Math.max(0, 1 - s.hot * 2);
  return 0;
}

export function makeSound(button) {
  let ctx = null, play = null, muted = false, waves = 0;
  const start = () => {
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      ctx = new Audio();
      play = synth(ctx);
      play.master.gain.value = muted ? 0 : 1;
    }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume();
  };
  // a browser lets sound start only from a tap or a key
  for (const n of ['pointerup', 'keydown', 'click']) addEventListener(n, start, { capture: true });
  document.addEventListener('visibilitychange', () => ctx && (document.hidden ? ctx.suspend() : ctx.resume()));
  button.addEventListener('click', () => {
    muted = !muted;
    button.classList.toggle('off', muted);
    button.setAttribute('aria-label', muted ? 'Sound is off. Turn it on' : 'Sound is on. Turn it off');
    button.setAttribute('aria-pressed', String(muted));
    if (play) play.master.gain.value = muted ? 0 : 1;
  });
  return {
    state: () => ctx?.state ?? 'not started',
    // the snow coming down on a new place
    drop(delay) { if (play) play.whump(ctx.currentTime + delay, 0.8); },
    update(run, finished) {
      if (!play) { waves = run?.waves || 0; return; }
      play.roar(roarLevel(run), ctx.currentTime);
      play.wind(finished ? 0 : windLevel(run), ctx.currentTime);
      const n = run?.waves || 0;
      if (n > waves) play.whump(ctx.currentTime + Math.max(0, run.waveAt - run.t), 0.8);
      waves = n;
    },
  };
}

// the clip's track: levels are [time, roar] and whumps are times, both in clip seconds
export async function renderTrack(seconds, levels, whumps, winds = []) {
  const ctx = new OfflineAudioContext(2, Math.round(seconds * 48000), 48000);
  const play = synth(ctx);
  for (const [t, level] of levels) play.roar(level, t);
  for (const t of whumps) play.whump(t, 0.8);
  for (const [t, level] of winds) play.wind(level, t);
  const out = await ctx.startRendering();
  const n = out.length, wav = new DataView(new ArrayBuffer(44 + n * 4));
  const text = (at, s) => [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); wav.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true); wav.setUint16(22, 2, true); wav.setUint32(24, 48000, true); wav.setUint32(28, 192000, true);
  wav.setUint16(32, 4, true); wav.setUint16(34, 16, true); text(36, 'data'); wav.setUint32(40, n * 4, true);
  const l = out.getChannelData(0), r = out.getChannelData(1);
  for (let i = 0; i < n; i++) { wav.setInt16(44 + i * 4, l[i] * 32767, true); wav.setInt16(46 + i * 4, r[i] * 32767, true); }
  let s = '';
  const b = new Uint8Array(wav.buffer);
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return btoa(s);
}
