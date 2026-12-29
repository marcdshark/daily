// The front door's real controls under the snow drawing, and our own flat map for the pin.
import { quiet } from './tiles.js';
import { makeMap } from './map.js';
import { warm } from './overture.js';

const $ = (id) => document.getElementById(id);

export function makeDoor({ typing, keyboard, letterArea, find, baker }) {
  const form = $('door'), input = $('address'), lines = $('lines'), say = $('say'), findButton = $('find'), tryButton = $('try');
  const early = window.__early || {}; // what was asked of the page before the game had loaded
  let front = true, busy = false, lift = 0, asking = 0, ran = false;
  const map = makeMap({
    confirm: (lat, lon) => { map.close(); find(lat, lon, near(lat, lon)); },
    back: () => map.close(),
    baker: () => { map.close(); baker(); },
  });

  // the country the search found, for as long as the pin stays near what was found
  let country = null;
  const near = (lat, lon) => (country && Math.abs(lat - country.lat) < 0.5 && Math.abs(lon - country.lon) < 0.7 ? country.cc : undefined);

  function place() {
    if (!front) return;
    const a = letterArea(), view = window.visualViewport;
    const open = document.activeElement === input && view && view.height < innerHeight - 100;
    let want = 0;
    if (a) {
      form.style.top = `${Math.max(0, a.y0 - lift - 12)}px`;
      form.style.height = `${a.y1 - a.y0 + 24}px`;
      if (open) want = Math.max(0, Math.min(a.y1 + 76 - (view.height + view.offsetTop), a.y0 - 8 - view.offsetTop));
    }
    // with the keyboard up the plain lines stand right under the words
    lines.style.top = open && a ? `${a.y1 - want + 6}px` : '';
    lines.style.bottom = open && a ? 'auto' : '';
    lines.classList.toggle('typing', !!open);
    if (Math.abs(want - lift) > 1) { lift = want; keyboard(lift); if (a) form.style.top = `${a.y0 - lift - 12}px`; }
  }
  const press = () => {
    findButton.hidden = !input.value.trim();
    input.classList.toggle('full', !!input.value);
    typing(input.value, document.activeElement === input);
    place();
  };
  input.addEventListener('input', () => { say.textContent = ''; asking++; press(); });
  input.addEventListener('focus', () => { press(); setTimeout(place, 350); });
  input.addEventListener('blur', () => { if (front && !busy) press(); setTimeout(place, 100); });
  window.visualViewport?.addEventListener('resize', place);
  window.visualViewport?.addEventListener('scroll', place);
  addEventListener('resize', () => setTimeout(place, 50));

  async function search() {
    const words = input.value.trim();
    if (!words || busy) return;
    const mine = ++asking;
    input.blur();
    say.textContent = 'Looking…';
    let found = null, down = false;
    try {
      // the one place the address goes: no referrer, nothing kept here
      const r = await fetch(`https://photon.komoot.io/api/?limit=1&q=${encodeURIComponent(words)}`, quiet(6000));
      if (!r.ok) throw new Error(r.status);
      found = (await r.json()).features[0];
    } catch { down = true; }
    if (mine !== asking || !front) return; // typed on since
    say.textContent = '';
    country = null;
    warm();
    if (!found) {
      map.open({ message: down ? 'Search is down. Zoom in and drop the pin on your street.' : 'Not found. Zoom in and drop the pin, or go back and add the town.' });
      return;
    }
    const p = found.properties, [lon, lat] = found.geometry.coordinates;
    country = { cc: p.countrycode?.toLowerCase(), lat, lon };
    const what = p.name && p.name !== p.street ? p.name : [p.street, p.housenumber].filter(Boolean).join(' ');
    map.open({ lat, lon, caption: [...new Set([what, p.district || p.locality, p.city || p.county, p.country].filter(Boolean))].join(' · ') });
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); search(); });
  findButton.addEventListener('click', search);
  tryButton.addEventListener('click', () => { if (!busy) baker(); });

  return {
    show(view) {
      front = view === 'front';
      form.hidden = lines.hidden = !front;
      if (!front) { input.blur(); if (lift) { lift = 0; keyboard(0); } map.close(); }
      else requestAnimationFrame(() => requestAnimationFrame(place));
    },
    busy(yes) { busy = yes; asking++; tryButton.hidden = yes; if (yes) findButton.hidden = true; if (yes) { say.textContent = ''; input.blur(); } input.readOnly = yes; },
    fail(message) { say.textContent = message; findButton.hidden = !input.value.trim(); },
    note(message) { const n = $('note'); n.textContent = message; n.hidden = false; clearTimeout(n.timer); n.timer = setTimeout(() => (n.hidden = true), 6000); },
    clear() { input.value = ''; input.classList.remove('full'); findButton.hidden = true; say.textContent = ''; },
    // keys that belong to the controls are left to them; a letter typed anywhere on the front door goes into the field
    typingNow(e) {
      if (map.isOpen()) return true;
      if (e.target === input || e.target instanceof HTMLButtonElement) return true;
      if (front && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && !new URLSearchParams(location.search).has('capture')) { input.focus(); return true; }
      return false;
    },
    ready() {
      if (ran) return;
      ran = true;
      say.textContent = '';
      $('c').addEventListener('click', () => { if (front && !busy) input.focus(); });
      if (early.baker) baker();
      else if (input.value) { press(); if (early.submit) search(); }
      place();
    },
  };
}
