// Deterministic: everything is a pure function of t (seconds). No clock, no CSS transitions.
const clamp = x => Math.max(0, Math.min(1, x));
const eo = x => 1 - Math.pow(1 - clamp(x), 3);
const ramp = (t, a, b) => eo((t - a) / (b - a));            // 0 -> 1, ease-out
const pulse = (t, a) => (t < a || t > a + 0.4) ? 1 : 1 + 0.04 * Math.sin(Math.PI * (t - a) / 0.4);
// ---- timing (s). Rule: no text moves through other text; every text change is an in-place fade.
const P = 0.18, T1 = 1.7, HOLD = 1.0;
const arrive = {}; let tt = T1;
D.rows.forEach(r => { if (!(r.run in arrive)) { arrive[r.run] = tt; tt += (r.run === "03" ? HOLD : P); } });
const T15 = arrive["15"];
const TIE0 = 6.0, TIE_DRAW = 6.9, SRC0 = 7.5, BACK0 = 9.0;
const B2 = 770, BASE = 1132;                                  // tie-position baseline, still baseline of line 2
// ---- static refs
const e = [...document.querySelectorAll(".e")], u = document.querySelector(".u"), tk = document.getElementById("tk");
const e2b = e[2].cloneNode(true), ub = u.cloneNode(true);    // copies of line 2 and its underline at the tie position
e2b.style.top = (parseFloat(e[2].style.top) + B2 - BASE) + "px"; ub.style.top = (parseFloat(u.style.top) + B2 - BASE) + "px";
e2b.id = "e2b"; ub.id = "ub"; e2b.style.opacity = ub.style.opacity = 0; document.body.appendChild(e2b); document.body.appendChild(ub);
const SLOT = 54, BOT = 5 * SLOT;
const rowEls = D.rows.map(r => { const d = document.createElement("div"); d.className = "r" + (r.run === "03" ? " y" : r.run === "15" ? " w" : ""); d.textContent = r.text; tk.appendChild(d); r.ta = arrive[r.run]; return d; });
const tiles = [...document.querySelectorAll(".t")], src = document.getElementById("src");
src.innerHTML = "<s>…</s>" + D.src.replace(/&/g, "&amp;").replace(/</g, "&lt;"); src.style.top = (B2 - 29) + "px";
const X1 = 536.4, X2 = 730, YT = 566, YB = 650, YS = 718;      // stem ends at YS, above the text
const SRCW = (D.src.length + 1) * 21.6, BX0 = 72 + 21.6, BX1 = 72 + SRCW;  // bracket spans the source text (not the leading ellipsis)
const seg = (id, x, y, w, h, o) => { const s = document.getElementById(id).style; s.left = x + "px"; s.top = y + "px"; s.width = w + "px"; s.height = h + "px"; s.opacity = o; };
function render(t) {
  const errOp = clamp(1 - ramp(t, 1.5, 1.65) + ramp(t, 6.15, 6.4));   // the three-line error block (still state)
  const tieIn = ramp(t, 6.4, 6.75), tieOut = ramp(t, BACK0, 9.8);
  const dim = clamp(tieIn - tieOut);                                    // lines 0,1 drop to 25%
  [0, 1].forEach(i => e[i].style.opacity = errOp * (1 - 0.75 * dim));
  const o2 = errOp * clamp(1 - ramp(t, 6.4, 6.55) + ramp(t, 9.15, 9.4)); // line 2 at its own place: out in place, back in place
  e[2].style.opacity = u.style.opacity = o2;
  const o2b = clamp(ramp(t, 6.65, 6.9) - ramp(t, SRC0, SRC0 + 0.15));    // its copy at the tie position
  e2b.style.opacity = ub.style.opacity = o2b;
  const srcOp = clamp(ramp(t, SRC0 + 0.15, SRC0 + 0.45) - ramp(t, BACK0, BACK0 + 0.15)); // full until the 9 s fade
  src.style.opacity = srcOp;
  tk.style.opacity = clamp(ramp(t, 1.65, 1.9) - ramp(t, TIE0, TIE0 + 0.15));
  let c = 0; D.rows.forEach(r => c += eo((t - r.ta) / 0.12));
  rowEls.forEach((d, k) => d.style.top = (BOT - (c - 1 - k) * SLOT) + "px");
  tiles.forEach((el, i) => {
    let s = pulse(t, T15); if (i === 2 || i === 3) s *= pulse(t, TIE_DRAW);
    el.style.transform = `scale(${s})`;
    if (i === 2 || i === 3) { const ol = document.getElementById("o" + i).style; ol.left = (72 + i * 190 - 5) + "px"; ol.opacity = clamp(ramp(t, TIE_DRAW, TIE_DRAW + 0.25) - tieOut); }
  });
  const draw = ramp(t, TIE_DRAW, TIE_DRAW + 0.35), fade = 1 - tieOut;
  const stem = clamp(draw * 3), bar = clamp(draw * 3 - 1), drop = clamp(draw * 3 - 2);
  seg("s0", X1 - 2, YB + 2 + (YS - YB - 2) * (1 - stem), 4, (YS - YB - 2) * stem, draw > 0 ? fade : 0);
  seg("s1", X1 - 2, YB - 2, (X2 - X1) * bar + 4, 4, bar > 0 ? fade : 0);
  seg("s2", X1 - 2, YB + 2 - (YB + 2 - YT) * drop, 4, (YB + 2 - YT) * drop, drop > 0 ? fade : 0);
  seg("s3", X2 - 2, YB + 2 - (YB + 2 - YT) * drop, 4, (YB + 2 - YT) * drop, drop > 0 ? fade : 0);
  // bracket over the source line: a bar across the text with two short ticks down; appears with the source line
  const bo = Math.min(srcOp, fade);
  seg("b0", BX0, YS - 2, BX1 - BX0, 4, bo); seg("b1", BX0 - 2, YS - 2, 4, 16, bo); seg("b2", BX1 - 2, YS - 2, 4, 16, bo);
}
const q = new URLSearchParams(location.search);
if (q.get("check")) {              // overprint check: step t, measure the real boxes, fail on overlap of two boxes both above 5%
  const els = () => [...document.querySelectorAll(".l,.e,.src")].map(n => ({ n, name: n.id || n.className + ":" + n.textContent.slice(0, 14) }))
    .concat(rowEls.map(n => ({ n, name: "row:" + n.textContent.trim().slice(0, 14), clip: tk })));
  const lines = ["s0", "s1", "s2", "s3", "b0", "b1", "b2"].map(id => ({ n: document.getElementById(id), name: id }));
  const out = []; let bad = 0, frames = 0, minGap = 1e9;
  for (let k = 0; k <= 100; k++) {
    const t = k / 10; render(t); frames++;
    const box = x => { const r = x.n.getBoundingClientRect(); let o = +getComputedStyle(x.n).opacity; if (x.clip) { o *= +getComputedStyle(x.clip).opacity; const c = x.clip.getBoundingClientRect(); const L = Math.max(r.left, c.left), T = Math.max(r.top, c.top), R = Math.min(r.right, c.right), B = Math.min(r.bottom, c.bottom); return { name: x.name, o, L, T, R, B, ok: R > L && B > T }; } return { name: x.name, o, L: r.left, T: r.top, R: r.right, B: r.bottom, ok: r.width > 0 && r.height > 0 }; };
    const txt = els().map(box).filter(b => b.ok && b.o > 0.05), ln = lines.map(box).filter(b => b.ok && b.o > 0.05);
    const hit = [];
    for (let i = 0; i < txt.length; i++) {
      for (let j = i + 1; j < txt.length; j++) if (txt[i].L < txt[j].R && txt[j].L < txt[i].R && txt[i].T < txt[j].B && txt[j].T < txt[i].B) hit.push(txt[i].name + " x " + txt[j].name);
      ln.forEach(l => { if (txt[i].L < l.R && l.L < txt[i].R && txt[i].T < l.B && l.T < txt[i].B) hit.push(txt[i].name + " x " + l.name); });
    }
    if (hit.length) { bad++; out.push("t=" + t.toFixed(1) + " FAIL " + hit.join("; ")); }
  }
  document.body.innerHTML = "<pre id=res>frames " + frames + " fail " + bad + "\n" + out.join("\n") + "</pre>";
} else render(parseFloat(q.get("t") || "0"));
