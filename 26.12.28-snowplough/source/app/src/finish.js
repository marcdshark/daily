// Before and after, side by side, to save or send. No name, pin or number unless the player asks.
const $ = (id) => document.getElementById(id);
const SIDE = 900, GAP = 24, FOOT = 96, HAZE = '227,198,200';
const CREDIT = ['© OpenStreetMap contributors, © OpenMapTiles, OpenFreeMap,', 'Overture Maps Foundation (incl. Microsoft, Google Open Buildings, Esri)'];

export function makeFinish({ again }) {
  const box = $('finish'), img = $('pic'), send = $('send'), show = $('showpin');
  let shots = null, file = null, url = null;

  function compose() {
    // a narrow screen gets them one above the other, each a little squarer, so they stay large
    const stack = innerWidth < 700 && innerWidth < innerHeight;
    const TALL = stack ? 820 : 1080, top = (shots.before.height - TALL) / 2;
    const c = document.createElement('canvas');
    c.width = stack ? SIDE : SIDE * 2 + GAP; c.height = stack ? TALL * 2 + GAP + FOOT : TALL + FOOT;
    const g = c.getContext('2d');
    g.fillStyle = '#F6F1F6'; g.fillRect(0, 0, c.width, c.height);
    [shots.before, shots.after].forEach((shot, i) => {
      const x = stack ? 0 : i * (SIDE + GAP), y = stack ? i * (TALL + GAP) : 0;
      g.drawImage(shot, 0, top, SIDE, TALL, x, y, SIDE, TALL);
      // the edges go off into haze
      const r = g.createRadialGradient(x + SIDE / 2, y + TALL / 2, SIDE * 0.45, x + SIDE / 2, y + TALL / 2, Math.max(SIDE, TALL) * 0.66);
      r.addColorStop(0, `rgba(${HAZE},0)`); r.addColorStop(1, `rgba(${HAZE},.95)`);
      g.fillStyle = r; g.fillRect(x, y, SIDE, TALL);
      if (show.checked && shots.pin) {
        const px = x + shots.pin[0], py = y + shots.pin[1] - top;
        g.strokeStyle = '#1E2C4F'; g.lineWidth = 8; g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - 110); g.stroke();
        g.fillStyle = '#E0301E'; g.beginPath(); g.moveTo(px, py - 114); g.lineTo(px + 76, py - 90); g.lineTo(px, py - 64); g.closePath(); g.fill();
      }
    });
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1E2C4F';
    if (show.checked && shots.road) {
      g.font = '92px BarlowX, system-ui'; g.strokeStyle = '#fff'; g.lineWidth = 14; g.lineJoin = 'round';
      g.strokeText(shots.road.toUpperCase(), c.width / 2, 86); g.fillText(shots.road.toUpperCase(), c.width / 2, 86);
    }
    g.font = `${stack ? 25 : 30}px BarlowM, system-ui`;
    CREDIT.forEach((line, i) => g.fillText(line, c.width / 2, c.height - FOOT / 2 + (i - 0.5) * 38));
    c.toBlob((blob) => {
      if (!shots) return;
      file = new File([blob], 'snowplough.jpg', { type: 'image/jpeg' });
      if (url) URL.revokeObjectURL(url);
      img.src = url = URL.createObjectURL(blob);
      send.textContent = navigator.canShare?.({ files: [file] }) ? 'Share' : 'Save picture';
      box.hidden = false;
      $('credit').hidden = true; // the picture carries it
    }, 'image/jpeg', 0.92);
  }
  send.addEventListener('click', async () => {
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = url; a.download = file.name; a.click();
  });
  show.addEventListener('change', compose);
  $('again').addEventListener('click', () => again());

  return {
    get up() { return !!shots; },
    show(taken) { shots = taken; show.checked = false; compose(); },
    hide() { shots = null; file = null; box.hidden = true; $('credit').hidden = false; },
  };
}
