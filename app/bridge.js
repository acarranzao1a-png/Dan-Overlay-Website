/* What the app does for a skin, done here by the page that shows it (skins-live.js): it writes the numbers of the map in
   their places and hands over the same things the app does — the map, its dan, its timeline, the time of the song and the
   sound. There is no song here, so the sound is made from the note density of the map and the beat of its timing. */
var _settings = { j2Pulse: true, j2PulseBg: true, kForm: 'full' };
(() => {
  'use strict';
  const root = document.documentElement, all = q => document.querySelectorAll(q);
  const bind = (k, t) => all(`[data-bind="${k}"]`).forEach(e => { if (e.dataset.live) e.dataset.len = t; else e.textContent = t; });
  const call = (f, ...a) => { try { window[f]?.(...a); } catch (e) { console.error(e); } };
  const hud = () => document.querySelector('.proposal-hud');
  root.style.setProperty('--cfg-blur', '12px'); root.style.setProperty('--cfg-brightness', '.8235');

  // Enlarged by the page, a canvas needs that many more pixels to stay sharp
  let zoom = 1; { const real = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio'); Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => real.get.call(window) * zoom }); }

  let map = null, turn = 0, on = false, t0 = 0, timer = 0, ears = 0, owed = 0;

  /* ---------- A map is chosen, and a moment later its dan arrives ---------- */
  function choose(m) {
    const same = map && map.md5 === m.md5, my = ++turn; map = m; t0 = performance.now();
    if (!same) {
      bind('map-title', m.title); bind('map-artist', m.artist); bind('map-diff', m.diff);
      call('__danSkinMap', { md5: m.md5, mod_speed: m.rate, title: m.title, version: m.diff }); call('__danSkinBackground', m.picture); call('__danSkinCourse', m.course);
    } else call('__danSkinMap', { md5: m.md5, mod_speed: m.rate });
    hud().classList.add('is-computing');
    setTimeout(() => {
      if (my !== turn) return;
      const [a, b] = m.dan.dp.toFixed(2).split('.');
      bind('dan-title', m.dan.danTitle); bind('dp-int', a); bind('dp-dec', '.' + b); bind('tier-name', m.dan.tierName); bind('msd', m.msd); bind('sr', m.sr + '★'); bind('bpm', m.bpm); bind('len', m.len);
      all('[data-ticks]').forEach(e => [...e.children].forEach((t, i) => t.classList.toggle('on', i < m.dan.tierCount)));
      hud().classList.remove('is-computing'); call('__danSkinData', m.dan);
    }, m.now ? 0 : 620);
    if (on) report();
  }

  /* ---------- The song: where it is, and what is heard ---------- */
  const place = () => { const { first_ms: a, last_ms: z } = map.course, l = z - a + 1500; return a - 500 + (l * .3 + (performance.now() - t0) * map.rate) % l; };
  let held = 0;
  const report = () => map && call('__danSkinPlay', { ms: on ? held = Math.round(place()) : held, speed: map.rate, game_state: on ? 2 : 5, paused: !on, wall: Date.now() / 1000 });
  // 128 bands from 30 Hz to 10.8 kHz, in dB, as the app sends them
  const N = 128, LANE = [34, 58, 82, 104], heat = new Float32Array(N), spec = new Array(N); let beat = 0, was = 0;
  function hear() {
    if (!map) return;
    const ms = place(), g = map.course.timing[0], dt = Math.max(0, Math.min(100, ms - was)) / 1000; if (ms < was) beat = -1; was = ms;
    for (let i = 0; i < N; i++) heat[i] *= i < 26 ? .8 : .74;
    if (g) { const b = Math.floor((ms - g[0]) / g[1]); if (b !== beat) { beat = b; const s = b % 4 ? .82 : 1; for (let i = 0; i < 26; i++) heat[i] = Math.max(heat[i], s * Math.exp(-((i - 11) ** 2) / 90)); } }
    owed += (map.course.nps[Math.round(ms / map.course.step_ms)] || 0) / 10 * dt; // as many as the map has there
    for (; owed >= 1; owed--) { const c = LANE[Math.random() * 4 | 0] + Math.random() * 10 - 5; for (let i = 16; i < N; i++) heat[i] = Math.min(1, heat[i] + .74 * Math.exp(-((i - c) ** 2) / 70)); }
    for (let i = 0; i < N; i++) { const hz = 30 * 360 ** ((i + .5) / N); spec[i] = Math.round(-66 + heat[i] * 40 + Math.random() * 5 - 3 * Math.log2(hz / 1000)); }
    const now = Date.now(); call('__danSkinViz', spec, true, { type: 'visualizer', active: true, spectrum: spec.slice(), spectra: [spec.slice()], at: now + 20, now, step: 33 });
  }
  function run(v) {
    if (v === on) return; on = v; clearInterval(timer); clearInterval(ears);
    if (v) { t0 = performance.now(); report(); timer = setInterval(report, 120); ears = setInterval(hear, 33); }
    else { report(); setTimeout(() => { if (!on) report(); }, 260); call('__danSkinViz', [], false, { type: 'visualizer', active: false }); }
  }

  addEventListener('message', e => {
    if (e.source !== parent || !e.data || typeof e.data !== 'object') return;
    const d = e.data;
    if (d.zoom) zoom = d.zoom;
    if (d.calm != null) root.classList.toggle('reduce-motion', d.calm);
    if (d.open != null) hud().classList.toggle('expanded', d.open);
    if (d.form) { _settings.kForm = d.form; call('__danSkinVizRefresh'); }   // Kaleido: full, dan, icon or words
    if (d.map) choose(d.map);
    if (d.run != null) run(d.run);
  });
  addEventListener('load', () => parent.postMessage({ skin: 'ready' }, '*'));
})();
