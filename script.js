/* DanOverlay site. No dependencies. What moves on its own (the notes, a skin) stops when it is off screen. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const signed = v => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  const { T, SUB, pal, danPal, tierOf, subOf, ordinal, nameOf } = window.DAN;

  let tint = 14;
  // Only blocks near the screen are recoloured; the others catch up when they come into view
  const blocks = $$('.tint:not(.pressg)'), near = new Set(), worn = new Map();
  const wear = el => {
    if (worn.get(el) === tint) return;
    worn.set(el, tint);
    const p = pal(tint), s = el.style;
    s.setProperty('--a', p.a); s.setProperty('--b', p.b); s.setProperty('--base', p.base); s.setProperty('--g', `linear-gradient(90deg,${p.g})`);
  };
  blocks.forEach(el => worn.set(el, 14));
  const eye = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { near.add(e.target); wear(e.target); } else near.delete(e.target); }), { rootMargin: '-1px 0px' });
  blocks.forEach(el => getComputedStyle(el).position === 'fixed' || el.classList.contains('top') ? near.add(el) : eye.observe(el));
  near.add($('#hero'));
  document.addEventListener('palette', () => { const t = tint; tint = -1; worn.clear(); paint(t); });
  function paint(t) {
    if (t === tint) return;
    tint = t;
    const p = pal(t);
    near.forEach(wear);
    root.style.backgroundColor = p.base;
    $('meta[name="theme-color"]').content = p.base;
    document.dispatchEvent(new CustomEvent('tint', { detail: p }));
  }

  const loaded = {};
  const load = src => loaded[src] ||= new Promise((ok, no) => {
    const s = el('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s);
  });

  /* ---------- Hero: the playfield ---------- */
  // Real notes from each map's .osu file, in real time. The rate is the only thing that changes their speed.
  const decode = m => {
    if (m.notes) return m.notes;
    let t = 0; m.notes = [];
    for (const row of m.x.split(' ')) {
      const [gap, rest] = row.split('.'), [mask, ...holds] = rest.split('~'), ends = {};
      t += parseInt(gap, 36);
      for (const h of holds) ends[h[0]] = t + parseInt(h.slice(1), 36);
      for (let l = 0; l < 4; l++) if (parseInt(mask, 16) >> l & 1) m.notes.push({ t, l, e: ends[l] || 0, x: 0 });
    }
    return m.notes;
  };
  const SPAN = 16000;

  const road = (() => {
    const cv = $('#hw'), hero = $('#hero'), stage = $('#stage'), btn = $('#play');
    const c = cv.getContext('2d');
    const LOOK = 946; // ms of song between the horizon and the line: the chart keeps its shape and the rate sets how fast it comes
    let W = 0, H = 0, G = null, raf = 0, seen = true, last = 0, playing = false, slept = false, touched = performance.now();
    let map = null, notes = [], ni = 0, song = 0, rate = 1, fx = [], holds = [], vx = 0, vxT = 0;
    const light = [0, 0, 0, 0];
    const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const ink = [246, 239, 232];
    let A = rgb(pal(14).a), At = A;
    const rgba = (k, o) => `rgba(${k[0] | 0},${k[1] | 0},${k[2] | 0},${o})`;
    const mix = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k);

    function fit() {
      const h = hero.getBoundingClientRect(), s = stage.getBoundingClientRect();
      const wide = innerWidth > 1080, dpr = Math.min(devicePixelRatio || 1, wide ? 1.5 : 1.75);
      W = h.width; H = h.height;
      cv.width = W * dpr; cv.height = H * dpr;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const x = s.left - h.left, y = s.top - h.top;
      G = wide
        ? { cx: W / 2, jy: y + s.height - 92, hy: (y + s.height) * .02, lw: clamp(W * .068, 72, 116), k: .3, far: 7.4 }
        : { cx: x + s.width / 2, jy: y + s.height - 88, hy: y + 30, lw: clamp(s.width * .215, 66, 132), k: .34, far: 8 };
      G.wide = wide; G.near = wide ? -.6 : -.4; G.top = Math.max(0, y - 40);
      G.cut = y + s.height * .2; G.veil = c.createLinearGradient(0, y - 6, 0, G.cut); G.veil.addColorStop(0, 'rgba(0,0,0,1)'); G.veil.addColorStop(1, 'rgba(0,0,0,0)');
      vxT = vx = G.cx;
      draw();
    }
    const px = (l, d) => vx + (G.cx + (l - 2) * G.lw - vx) / (1 + G.k * d);
    const py = d => G.hy + (G.jy - G.hy) / (1 + G.k * d);
    const quad = (l0, l1, d0, d1) => {
      c.beginPath(); c.moveTo(px(l0, d0), py(d0)); c.lineTo(px(l1, d0), py(d0));
      c.lineTo(px(l1, d1), py(d1)); c.lineTo(px(l0, d1), py(d1)); c.closePath();
    };
    const fade = (y0, y1, k, o) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, rgba(k, o)); g.addColorStop(1, rgba(k, 0)); return g; };

    function draw() {
      if (!G) return;
      const { far, lw, jy } = G, at = t => (t - song) / LOOK * far;
      c.clearRect(0, 0, W, H);
      quad(0, 4, G.near, far); c.fillStyle = fade(H, py(far), [6, 4, 8], .78); c.fill();
      for (let l = 0; l < 4; l++) if (light[l] > .01) { quad(l, l + 1, 0, far * .7); c.fillStyle = fade(jy, py(far * .7), A, .55 * light[l]); c.fill(); }
      c.lineWidth = 1.5;
      for (let l = 0; l <= 4; l++) {
        c.strokeStyle = fade(H, py(far), l % 4 ? ink : A, l % 4 ? .2 : .7);
        c.beginPath(); c.moveTo(px(l, G.near), py(G.near)); c.lineTo(px(l, far), py(far)); c.stroke();
      }
      if (map) {
        const [o, b] = map.b;
        for (let k = Math.ceil((song - o) / b), n = 0; n < 40; k++, n++) {
          const d = at(o + k * b); if (d > far) break;
          c.strokeStyle = rgba(ink, (k % 4 ? .07 : .2) * clamp((far - d) / 5, 0, 1));
          c.beginPath(); c.moveTo(px(0, d), py(d)); c.lineTo(px(4, d), py(d)); c.stroke();
        }
      }
      for (let l = 0; l < 4; l++) {
        quad(l + .07, l + .93, -.25, -.045);
        c.fillStyle = light[l] > .02 ? rgba(mix(A, ink, light[l] * .5), .2 + .8 * light[l]) : rgba(ink, .07); c.fill();
        c.strokeStyle = rgba(ink, .34); c.lineWidth = 1.5; c.stroke();
        if (fine.matches) {
          c.fillStyle = light[l] > .4 ? '#150c08' : rgba(ink, .8);
          c.font = '750 17px Archivo, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText('DFJK'[l], px(l + .5, -.15), py(-.148));
        }
      }
      for (const h of holds) { const d = Math.min(far, at(h.e)); if (d > 0) { quad(h.l + .2, h.l + .8, 0, d); c.fillStyle = rgba(h.l % 3 ? ink : A, .5); c.fill(); } }
      c.fillStyle = rgba(mix(A, ink, .35), .95);
      c.fillRect(px(0, 0), jy - 2, px(4, 0) - px(0, 0), 4);

      let z = ni; while (z < notes.length && at(notes[z].t) < far) z++;
      for (let i = z; i-- > ni;) {
        const n = notes[i]; if (n.x) continue;
        const d = at(n.t), o = clamp((far - d) / 3.2, 0, 1), k = n.l % 3 ? ink : A;
        c.globalAlpha = o;
        if (n.e) { quad(n.l + .2, n.l + .8, d, Math.min(far, at(n.e))); c.fillStyle = rgba(k, .42); c.fill(); }
        quad(n.l + .06, n.l + .94, d - .042, d); c.fillStyle = rgba(mix(k, [10, 6, 12], .5), 1); c.fill();
        quad(n.l + .06, n.l + .94, d, d + .115); c.fillStyle = rgba(k, 1); c.fill();
        quad(n.l + .06, n.l + .94, d + .093, d + .115); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill();
      }
      c.globalAlpha = 1;
      for (const f of fx) {
        const e = f.e, x = px(f.l + .5, 0), w = lw * (.55 + e * .75);
        c.fillStyle = rgba(mix(ink, A, e), (1 - e) * f.s);
        c.fillRect(x - w / 2, jy - 6 * (1 - e) - 3, w, 12 * (1 - e) + 4);
        for (let i = 0; i < f.p.length; i++) {
          const [a, v] = f.p[i], q = 1 - (1 - e) * (1 - e);
          c.fillStyle = rgba(i % 2 ? ink : A, (1 - e) * f.s);
          c.fillRect(x + Math.cos(a) * v * q - 3, jy - Math.abs(Math.sin(a)) * v * 1.5 * q - 2, 7, 4);
        }
      }
      // The notes come out from under the title instead of crossing it
      if (G.wide) { c.globalCompositeOperation = 'destination-out'; c.fillStyle = G.veil; c.fillRect(0, 0, W, G.cut); c.globalCompositeOperation = 'source-over'; }
    }

    function hit(l, s) {
      light[l] = Math.max(light[l], s);
      if (fx.length < 26) fx.push({ l, s, e: 0, p: Array.from({ length: s > .8 ? 9 : 2 }, () => [Math.random() * Math.PI, 26 + Math.random() * 70 * s]) });
    }
    const rewind = () => { song = -700 * rate; ni = 0; holds = []; for (const n of notes) n.x = 0; };

    function step(now) {
      raf = 0;
      const dt = Math.min(48, now - (last || now)); last = now;
      if (playing) {
        song += dt * rate;
        while (ni < notes.length && notes[ni].t <= song) { const n = notes[ni++]; if (!n.x) { hit(n.l, .7); if (n.e) holds.push(n); } }
        holds = holds.filter(h => { if (h.e <= song) return false; light[h.l] = Math.max(light[h.l], .6); return true; });
        if (song > SPAN + 500 * rate) rewind();
        if (now - touched > 60000) { slept = true; set(false); }
      }
      const s = dt / 1000;
      for (let l = 0; l < 4; l++) light[l] *= Math.exp(-s / .11);
      for (const f of fx) f.e += s / .34;
      fx = fx.filter(f => f.e < 1);
      const k = 1 - Math.exp(-s * 7);
      A = mix(A, At, k); vx += (vxT - vx) * k;
      draw();
      if (seen && !document.hidden && (playing || fx.length || light.some(v => v > .02) || Math.abs(vx - vxT) > .5 || A.some((v, q) => Math.abs(v - At[q]) > 1.5))) raf = requestAnimationFrame(step);
    }
    const wake = () => { if (!raf && seen && G) { last = 0; raf = requestAnimationFrame(step); } };
    function set(v) { playing = v; btn.setAttribute('aria-label', v ? 'Pause the notes' : 'Play the notes'); btn.classList.toggle('paused', !v); wake(); }
    btn.addEventListener('click', () => { slept = false; set(!playing); });

    function strike(l) {
      let best = -1, gap = 150;
      for (let i = ni; i < notes.length && (notes[i].t - song) / rate < 150; i++) if (notes[i].l === l && !notes[i].x && (notes[i].t - song) / rate < gap) { gap = (notes[i].t - song) / rate; best = i; }
      if (best >= 0) notes[best].x = 1;
      hit(l, best >= 0 ? 1.15 : .8); wake();
    }
    const laneAt = (x, y) => {
      const h = hero.getBoundingClientRect(), d = (x - h.left - px(0, 0)) / (px(4, 0) - px(0, 0)) * 4;
      return d > -.6 && d < 4.6 && y - h.top > 80 ? clamp(Math.floor(d), 0, 3) : -1;
    };

    document.addEventListener('tint', e => { At = rgb(e.detail.a); wake(); });
    document.addEventListener('visibilitychange', wake);
    new IntersectionObserver(e => { seen = e[0].isIntersecting; if (seen) wake(); }).observe(hero);
    new ResizeObserver(fit).observe(stage);
    addEventListener('resize', fit);
    document.fonts?.ready.then(() => draw());
    // After a minute without anyone there, it stops; the first sign of life resumes it
    const alive = () => { touched = performance.now(); if (slept) { slept = false; set(true); } };
    for (const e of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchmove']) addEventListener(e, alive, { passive: true });

    const ov = $('#ov');
    hero.addEventListener('pointermove', e => {
      if (!fine.matches || calm.matches || !G.wide) return;
      const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
      vxT = G.cx - x * 90; wake();
      ov.style.transform = `translate3d(${x * 14}px, ${y * 10}px, 0)`;
    });
    hero.addEventListener('pointerleave', () => { vxT = G.cx; ov.style.transform = ''; wake(); });
    hero.addEventListener('pointerdown', e => {
      if (e.target.closest('a, button, input, .ov, .rate')) return;
      const l = laneAt(e.clientX, e.clientY);
      if (l >= 0) strike(l);
    });
    return {
      load(m) { if (m === map) return; map = m; notes = decode(m); rewind(); if (calm.matches) { song = 1200; ni = Math.max(0, notes.findIndex(n => n.t > song)); } draw(); },
      rate(r) { rate = r; wake(); },
      start() { if (!calm.matches) set(true); else { set(false); draw(); } },
      strike, visible: () => seen,
      // position in the excerpt (ms), rate and notes hit so far
      state: cv.state = () => ({ song, rate, ni, playing }),
    };
  })();

  /* ---------- Hero: the reading ---------- */
  // maps.js: each map read by the engine at the same list of rates. The benchmark's scale is the overlay's DP minus 0.5.
  const MAPS = window.DAN_MAPS || [], SHOWN = 5;
  const SKILLS = ['stream', 'jumpstream', 'handstream', 'stamina', 'jackspeed', 'chordjack', 'technical'];
  const zip = a => Object.fromEntries(SKILLS.map((k, i) => [k, a[i]]));

  const reading = (() => {
    const ov = $('#ov'), rateBox = $('#rate'), input = $('#rate-in'), stops = $('#rate-st'), picks = $$('#strip button');
    const digits = $$('.dg', ov).map((d, i) => {
      const s = el('i'); for (let k = 0; k < 10; k++) s.append(el('b', '', k));
      s.style.setProperty('--d', d.dataset.d); s.style.setProperty('--dl', i * 55 + 'ms');
      d.textContent = ''; d.append(s); return d;
    });
    // The tape: all twenty dans on a strip that slides behind a fixed needle, like an altimeter
    const tape = $('#tape');
    for (let k = 20; k; k--) {
      const li = el('li'); li.dataset.t = k;
      if (k > 10) { const i = el('img'); i.src = `images/dan/${T[k].n.toLowerCase()}.webp`; i.alt = ''; i.width = i.height = 176; li.append(i); } else li.append(el('b', '', k));
      tape.append(li);
    }
    $$('#ov-ticks i').forEach((i, k) => i.style.setProperty('--k', k));
    picks.forEach((b, k) => b.style.setProperty('--k', k));
    const RATES = MAPS.length ? MAPS[0].r.map(r => r[0]) : [1], home = RATES.indexOf(1.1);
    let map = 0, at = home;

    function show() {
      const m = MAPS[map], [rate, dp, said, msd, sr, j, sk, ms] = m.r[at];
      const tier = tierOf(dp), sub = subOf(dp), s = dp.toFixed(2).padStart(5, '0'), name = nameOf(tier);
      [0, 1, 3, 4].forEach((at, i) => digits[i].firstChild.style.setProperty('--d', s[at]));
      digits[0].classList.toggle('off', dp < 10);
      const box = $('#ov-tier');
      box.textContent = box.dataset.t = name;
      // Whatever the palette, the name of a dan wears the colours of that dan
      box.style.setProperty('--g', `linear-gradient(90deg,${danPal(tier).g})`);
      $('#ov-sub').textContent = SUB[sub];
      $$('#ov-ticks i').forEach((i, k) => i.classList.toggle('f', k <= sub));
      tape.style.setProperty('--v', clamp(dp, .5, 20.99));
      [...tape.children].forEach(n => n.classList.toggle('on', +n.dataset.t === tier));
      $('#ov-title').textContent = m.t; $('#ov-by').textContent = `[${m.v}] by ${m.m}`;
      $('#ov-kind').textContent = `${m.s && m.s !== 'Unsigned' ? m.s : m.p}, ${Math.round(m.bpm * rate)} BPM`;
      // Players: the benchmark's human rating, where there is one for this rate
      for (const [id, v] of [['ov-e1', dp], ['ov-e2', dp - .5], ['ov-p1', said == null ? null : said + .5], ['ov-p2', said]]) $('#' + id).textContent = v == null ? '–' : v.toFixed(2);
      $('#ov-live').textContent = `${m.t} ${rate}×: ${dp.toFixed(2)}, ${name} ${SUB[sub]}`;
      ov.classList.remove('tear');
      if (tier > 14) { void ov.offsetWidth; ov.classList.add('tear'); }
      paint(tier); dial.set(dp); road.load(m); road.rate(rate);
      for (let i = 0; i < SHOWN && i < MAPS.length; i++) {
        const k = tierOf(MAPS[i].r[at][1]), im = $('img', picks[i]), n = $('.st-n', picks[i]);
        im.hidden = k < 11; n.hidden = k > 10; n.textContent = k;
        const src = `images/dan/${k > 10 ? T[k].n.toLowerCase() : ''}.webp`;
        if (k > 10 && im.getAttribute('src') !== src) im.src = src;
      }
      document.dispatchEvent(new CustomEvent('reading', { detail: {
        tier, dp, sub, dan: tier > 10 ? name : ordinal(tier) + ' Dan', t: m.t, a: m.a, m: m.m, v: m.v, p: m.s && m.s !== 'Unsigned' ? m.s : m.p, bpm: m.bpm * rate, od: m.od,
        len: m.len * 1000 / rate, msd, sr, j, sk: zip(sk), ms: zip(ms), rate, at: m.at, span: SPAN, notes: decode(m),
        g: m.gx ||= m.g.match(/../g).map(h => parseInt(h, 16)),
      } }));
    }

    stops.replaceChildren(...RATES.map((x, k) => { const s = el('span', '', x); s.style.setProperty('--x', k / (RATES.length - 1)); return s; }));
    input.max = RATES.length - 1;
    function go(i) {
      at = i; input.value = i;
      input.style.setProperty('--p', i / (RATES.length - 1) * 100 + '%');
      $$('span', stops).forEach((s, q) => s.classList.toggle('on', q === i));
      input.setAttribute('aria-valuetext', RATES[i] + '×');
      show();
    }
    function pick(k) {
      picks.forEach((b, i) => b.setAttribute('aria-pressed', i === k));
      if (k < SHOWN) map = k;
      else { let n; do n = SHOWN + Math.floor(Math.random() * (MAPS.length - SHOWN)); while (n === map); map = n; $('small', picks[SHOWN]).textContent = MAPS[n].t; }
      show();
    }
    picks.forEach((b, k) => b.addEventListener('click', () => { stop(); pick(k); }));
    input.addEventListener('input', () => { stop(); go(+input.value); });

    // Opening: the first map climbs through the rates, β to δ
    let timers = [];
    const stop = () => { timers.forEach(clearTimeout); timers = []; $('#ov-live').setAttribute('aria-live', 'polite'); };
    function open() {
      if (!MAPS.length) return;
      const from = RATES.indexOf(.9);
      if (calm.matches || scrollY > 300 || location.hash.length > 1) go(home);
      else { go(from); for (let i = from + 1; i <= home; i++) timers.push(setTimeout(() => go(i), 420 + (i - from) * 340)); }
      road.start();
    }
    // Used by the skins: the next map of the whole list
    return { open, next() { stop(); const n = (map + 1) % MAPS.length; map = n; picks.forEach((b, i) => b.setAttribute('aria-pressed', i === Math.min(n, SHOWN))); if (n >= SHOWN) $('small', picks[SHOWN]).textContent = MAPS[n].t; show(); } };
  })();

  // The skillset bars follow the selected map
  document.addEventListener('reading', e => {
    const d = e.detail, vals = SKILLS.map(k => d.ms[k]), top = Math.max(...vals);
    $$('.msd li').forEach((li, i) => { li.style.setProperty('--v', vals[i]); li.classList.toggle('top1', vals[i] === top); $('b', li).textContent = vals[i].toFixed(2); });
    const c = $('#msd-of'); if (c) c.textContent = `${d.t} ${d.rate}×, ${d.msd.toFixed(2)} overall (MinaCalc v527).`;
  });

  /* ---------- The dial ---------- */
  const dial = (() => {
    const tn = $('#tn'), items = $$('li', tn), num = $('#tn-num'), say = $('#tn-say');
    let w = 1, value = 0, own = false, busy = false, seen = false, late = false;
    items.forEach((li, i) => { li.dataset.v = i + 1; });
    const size = () => { const v = value; w = items[0].offsetWidth || 1; tn.scrollLeft = (v - 1) * w; scale(); };

    function scale() {
      const c = tn.scrollLeft / w;
      items.forEach((li, i) => {
        const d = Math.abs(i + .5 - c);
        if (d > 7 && li._far) return;
        li._far = d > 7;
        const k = Math.exp(-d * d * .9);
        li.style.setProperty('--s', (.56 + k * .72).toFixed(3));
        li.style.setProperty('--o', (.34 + k * .66).toFixed(3));
      });
    }
    function text(v) {
      const t = tierOf(v), s = subOf(v), p = T[t], next = T[t + 1];
      $('.tn-read').style.setProperty('--a', danPal(t).a);
      num.firstChild.nodeValue = t;
      num.lastChild.textContent = '.' + v.toFixed(2).split('.')[1];
      const b = el('b', '', `${nameOf(t)} ${SUB[s]}.`);
      const line = t < 11 ? (t === 10 ? ' The last numbered dan. Greek letters start at 11.' : ' One of the ten numbered dans.')
        : [` Just past the door of ${p.l}.`, ` Settling into ${p.l}.`, ` The middle of ${p.l}.`, ` Deep into ${p.l}.`,
        next ? ` The hard end of ${p.l}, one step from ${next.l}.` : ` The hard end of ${p.l}. There is no next one.`][s];
      say.replaceChildren(b, line);
      $('#tn-bm').textContent = `${v.toFixed(2)} DP in the overlay, ${(v - .5).toFixed(2)} on the benchmark scale`;
      tn.setAttribute('aria-valuenow', v.toFixed(2));
      tn.setAttribute('aria-valuetext', `${v.toFixed(2)}, ${nameOf(t)} ${SUB[s]}`);
    }
    tn.addEventListener('scroll', () => {
      if (busy) return; busy = true;
      requestAnimationFrame(() => {
        busy = false; scale();
        const v = clamp(1 + tn.scrollLeft / w, 1, 20.99);
        if (Math.abs(v - value) < .004) return;
        value = v; text(v);
        if (own) paint(tierOf(v));
      });
    }, { passive: true });
    const take = () => { own = true; };
    ['pointerdown', 'wheel', 'touchstart'].forEach(e => tn.addEventListener(e, take, { passive: true }));

    let drag = null, spin = 0;
    tn.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; cancelAnimationFrame(spin); drag = { x: e.clientX, v: 0, moved: 0 }; tn.setPointerCapture(e.pointerId); tn.classList.add('drag'); });
    tn.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; drag.x = e.clientX; drag.v = drag.v * .5 + dx * .5; drag.moved += Math.abs(dx); tn.scrollLeft -= dx; });
    const drop = e => {
      if (!drag) return;
      let v = drag.v; const { moved } = drag; drag = null; tn.classList.remove('drag');
      if (moved < 6) { const li = document.elementsFromPoint(e.clientX, e.clientY).find(n => n.matches?.('.tn li')); if (li) go(+li.dataset.v + .5); return; }
      const roll = () => { tn.scrollLeft -= v; v *= .94; if (Math.abs(v) > .4) spin = requestAnimationFrame(roll); };
      if (!calm.matches) roll();
    };
    tn.addEventListener('pointerup', drop); tn.addEventListener('pointercancel', () => { drag = null; tn.classList.remove('drag'); });
    const go = v => tn.scrollTo({ left: (clamp(v, 1, 20.99) - 1) * w, behavior: calm.matches ? 'auto' : 'smooth' });
    tn.addEventListener('keydown', e => {
      const k = { ArrowRight: .1, ArrowUp: .1, ArrowLeft: -.1, ArrowDown: -.1, PageUp: 1, PageDown: -1, Home: -99, End: 99 }[e.key];
      if (!k) return;
      e.preventDefault(); take(); go(Math.abs(k) < .5 ? Math.round((value + k) * 10) / 10 : value + k);
    });
    new ResizeObserver(size).observe(tn);
    const put = () => { late = false; text(value); tn.scrollLeft = (value - 1) * w; scale(); };
    new IntersectionObserver(e => { seen = e[0].isIntersecting; if (!seen) own = false; else if (late) put(); }, { rootMargin: '200px 0px' }).observe(tn);
    return { set(v) { if (own && seen) return; value = clamp(v, 1, 20.99); if (seen) put(); else late = true; } };
  })();

  /* ---------- Skins ---------- */
  const skins = (() => {
    const tabs = $$('#sk [role=tab]'), stage = $('#sk-live'), btn = $('#sk-l'), note = $('#sk-note');
    const NOTE = [
      'The map\'s own art behind it (left dark here), and the MSD where you can\'t miss it. Three layouts.',
      'The original bar: map on the left, dan in the middle, numbers on the right.',
      'Note density of the whole chart with a playhead. Inspired by the Daniel overlay.',
      'A vertical card with a ring that fills as you get deeper into the tier.',
      'A strip for the bottom of a stream: number on the left, dan on the right.',
      'Type as big as it gets.',
      'Built around Sunny\'s star rating, with the J, P, X and A strain peaks of the chart.',
      'A giant dan title, animated DP and neon pillars in the colours of the tier.',
      'A quiet HUD for streamers, with three densities and a clean chroma key.',
      'A capsule that grows into a drawer, with an orbit in the colours of the dan.',
      'Revs like a tachometer and lights up F1 shift lights.',
      'A grid, a ruler and a barcode. Shutters close while the numbers change.',
    ];
    let view = null, cur = 0, seen = false, data = null;
    const label = () => { const l = view.layout(); btn.hidden = view.layouts() < 2; $('span', btn).textContent = `layout: ${l[3].toLowerCase()}`; };
    function go(i, focus) {
      cur = i;
      tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });
      note.textContent = NOTE[i];
      if (focus) tabs[i].focus({ preventScroll: true });
      const t = tabs[i], l = t.parentElement;
      if (l.scrollWidth > l.clientWidth) l.scrollTo({ left: t.offsetLeft - l.clientWidth / 2 + t.offsetWidth / 2, behavior: calm.matches ? 'auto' : 'smooth' });
      if (view) { view.show(i); label(); }
    }
    tabs.forEach((t, i) => {
      t.tabIndex = i ? -1 : 0;
      t.addEventListener('click', () => go(i));
      t.addEventListener('keydown', e => {
        const k = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (k) { e.preventDefault(); go((i + k + tabs.length) % tabs.length, true); }
      });
    });
    const flip = () => { if (!view || !view.cycle()) return false; label(); return true; };
    btn.addEventListener('click', flip);
    $('#sk-next').addEventListener('click', () => reading.next());
    document.addEventListener('reading', e => {
      data = e.detail; view?.feed(data);
      $('#sk-map').textContent = `${data.t} ${data.rate}×`;
    });
    const near = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return;
      near.disconnect();
      Promise.all([load('skins.js?v=17'), load('skins-live.js?v=17')]).then(() => {
        view = window.DanSkins.mount(stage, () => calm.matches);
        if (data) view.feed(data);
        view.run(seen); go(cur);
      });
    }, { rootMargin: '900px 0px' });
    near.observe($('#sk'));
    new IntersectionObserver(e => { seen = e[0].isIntersecting; view?.run(seen); }, { threshold: .15 }).observe($('#sk'));
    document.addEventListener('visibilitychange', () => view?.run(seen && !document.hidden));
    return { flip: () => seen && flip(), go };
  })();

  /* ---------- Press G ---------- */
  const chart = (() => {
    const CH = [
      ['01-alpha', 'Odoru Mizushibuki', 'Alpha Mid-Low, tech. 31.4 NPS sustained, 50.0 peak.', 11],
      ['02-beta', 'Blue Planet', 'Beta High, stamina. 31.1 NPS sustained, 40.5 peak.', 12],
      ['03-gamma', 'Fastest Crash', 'Gamma Mid-High, speed. 31.1 NPS sustained, 50.0 peak.', 13],
      ['04-delta', 'Crescent Moon Boss Battle', 'Delta Mid, tech. 32.6 NPS sustained, 45.8 peak.', 14],
      ['05-epsilon', 'Forgotten', 'Epsilon High, tech. 39.4 NPS sustained, 65.0 peak.', 15],
      ['06-zeta', 'Apocalyptic Premonition', 'Zeta Mid, stamina. 42.8 NPS sustained, 67.2 peak.', 16],
      ['07-eta', 'Exitium', 'Eta Mid-High, tech. 46.8 NPS sustained, 71.4 peak.', 17],
      ['08-theta', 'Grinding Of The Teeth 1.35×', 'Theta Mid, tech. 47.8 NPS sustained, 58.3 peak.', 18],
      ['09-iota', 'Boogie 1.85×', 'Iota Low, tech. 52.0 NPS sustained, 83.3 peak.', 19],
      ['10-kappa', 'Magus night fever 1.35×', 'Kappa Mid-High, tech. 53.4 NPS sustained, 66.7 peak.', 20],
    ];
    const sec = $('#charts'), a = $('#pg .zoom'), base = $('#pg-a'), wipe = $('#pg-w'), top = $('#pg-b'), cap = $('#cap'), dots = $$('#pg-l button');
    let i = 0, seen = false, busy = false, queued = -1;
    const dress = p => { sec.style.setProperty('--a', p.a); sec.style.setProperty('--base', p.base); };
    dress(pal(CH[0][3])); document.addEventListener('palette', () => dress(pal(CH[i][3])));
    const small = f => `images/charts/${f}-1000.webp`;
    // Pictures are fetched and decoded before they are needed, so the key never waits for them
    const ready = {};
    const warm = k => ready[k] ||= (() => { const m = new Image(); m.src = small(CH[k][0]); return (m.decode ? m.decode() : Promise.resolve()).catch(() => { }); })();
    function go(k) {
      if (busy) { queued = k; return; }
      if (k === i) return;
      busy = true;
      const [f, t, s, tier] = CH[k], p = pal(tier);
      warm(k).then(() => {
        top.src = small(f);
        return (top.decode ? top.decode() : Promise.resolve()).catch(() => { });
      }).then(() => {
        i = k;
        $('#pg-t').textContent = t; $('#pg-s').textContent = s;
        a.href = `images/charts/${f}.webp`;
        dots.forEach((d, q) => d.setAttribute('aria-pressed', q === k));
        // Only this section changes colour: repainting the whole page here is what used to stutter
        dress(p);
        const end = () => {
          base.src = top.src; base.alt = `Density chart of ${t}. ${s}`;
          (base.decode ? base.decode() : Promise.resolve()).catch(() => { }).then(() => {
            wipe.classList.remove('run'); busy = false;
            warm((i + 1) % CH.length);
            if (queued >= 0) { const q = queued; queued = -1; go(q); }
          });
        };
        if (calm.matches) return end();
        void wipe.offsetWidth; wipe.classList.add('run');
        wipe.addEventListener('animationend', end, { once: true });
      });
    }
    function press() { cap.classList.add('dn'); setTimeout(() => cap.classList.remove('dn'), 150); go(((queued >= 0 ? queued : i) + 1) % CH.length); }
    cap.addEventListener('click', press);
    dots.forEach((d, k) => { d.addEventListener('click', () => go(k)); d.addEventListener('pointerenter', () => warm(k)); });
    const near = new IntersectionObserver(e => { if (e[0].isIntersecting) { near.disconnect(); base.decode?.().catch(() => { }).then(() => warm(1)); } }, { rootMargin: '500px 0px' });
    near.observe(sec);
    new IntersectionObserver(e => { seen = e[0].isIntersecting; }, { threshold: .3 }).observe(sec);

    const lb = $('#lb');
    a.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || !lb.showModal) return;
      e.preventDefault(); const im = $('img', lb); im.src = a.href; im.alt = base.alt; lb.showModal();
    });
    lb.addEventListener('click', () => lb.close());
    return { press: () => seen && (press(), true) };
  })();

  /* ---------- The test band: .osu files land on the keys and come out read ---------- */
  // Every result is a real one: a map of the list at 1×. Only transforms and opacity move.
  (() => {
    const tb = $('#test'), box = $('.tb-l', tb);
    const pool = MAPS.map(m => m.r.find(r => r[0] === 1)[1]).filter(d => tierOf(d) > 10);
    if (calm.matches || !pool.length || !box.animate) return;
    box.classList.add('live');
    const src = k => `images/dan/${T[k].n.toLowerCase()}.webp`, pics = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
    const lanes = $$('i', box).map(l => {
      const add = c => l.appendChild(el('span', c)), file = $('em', l), img = $('img', l);
      img.removeAttribute('loading'); img.style.opacity = 0;
      return { l, file, img, key: add('tb-key'), beam: add('tb-beam'), ring: add('tb-ring'), dp: add('tb-dp'), bits: Array.from({ length: 8 }, () => add('tb-bit')), run: 0, full: false };
    });
    const OUT = 'cubic-bezier(.16,1,.3,1)', SPRING = 'cubic-bezier(.3,1.7,.45,1)';
    // One bar: single notes, a jump, a small roll. Same beat for ever, like a chart.
    const BAR = [[0], [2], [1], [3], [0, 3], [], [1], [2], [3], [0], [1, 2], []];
    let on = false, hover = false, beat = 0, bag = [], timer = 0, warm = false;
    const next = () => { if (!bag.length) bag = [...pool].sort(() => Math.random() - .5); return bag.pop(); };

    function drop(a) {
      const id = ++a.run, H = a.l.offsetHeight, d = hover ? 560 : 860;
      // what the lane was showing leaves before the next file arrives
      if (a.full) for (const n of [a.img, a.dp]) n.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-26px) scale(.8)' }], { duration: 260, delay: d * .45, fill: 'forwards', easing: 'ease-in' });
      a.file.animate([{ transform: `translateY(${-H}px) scaleY(1.12)`, opacity: 1 }, { transform: 'translateY(0) scaleY(1)', opacity: 1 }], { duration: d, easing: 'cubic-bezier(.5,.05,.9,.6)' }).onfinish = () => { if (id === a.run && on) land(a, id); };
    }
    function land(a, id) {
      const v = next(), k = tierOf(v), c = danPal(k).a;
      for (const n of [a.beam, a.ring, a.dp, ...a.bits]) n.style.setProperty('--c', c);
      a.file.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.25,.2)' }], { duration: 130 });
      a.key.animate([{ transform: 'translateY(7px) scaleY(.6)', opacity: 1 }, { transform: 'none', opacity: 0 }], { duration: 420, easing: SPRING });
      a.beam.animate([{ opacity: .85, transform: 'scaleY(.35)' }, { opacity: .6, transform: 'none', offset: .3 }, { opacity: 0, transform: 'none' }], { duration: 720, easing: OUT });
      a.ring.animate([{ opacity: .9, transform: 'scale(.2,.1)' }, { opacity: 0, transform: 'scale(1.25,.9)' }], { duration: 560, easing: OUT });
      a.bits.forEach((b, i) => { const x = (i - 3.5) * 13 + Math.random() * 10 - 5, y = 46 + Math.random() * 80; b.animate([{ opacity: 1, transform: 'none' }, { opacity: 1, transform: `translate(${x * .8}px,${-y}px) rotate(${x * 4}deg)`, offset: .45 }, { opacity: 0, transform: `translate(${x}px,${-y * .55}px) rotate(${x * 9}deg) scale(.4)` }], { duration: 640 + i * 24, easing: 'ease-out' }); });
      // the engine makes up its mind: letters shuffle, the number climbs, then both snap into place
      a.img.src = src(k); a.full = true;
      a.img.animate([{ opacity: 0, transform: 'translateY(56px) scale(.35)' }, { opacity: 1, transform: 'translateY(-4px) scale(.82)' }], { duration: 300, easing: OUT, fill: 'forwards' });
      a.dp.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, fill: 'forwards' });
      let n = 0;
      const roll = () => {
        if (id !== a.run || !on) return;
        if (++n < 8) { a.img.src = src(pics[Math.random() * 10 | 0]); a.dp.textContent = (v - (8 - n) * .43).toFixed(2); setTimeout(roll, 44 + n * 5); return; }
        a.img.src = src(k); a.dp.textContent = v.toFixed(2);
        a.img.animate([{ opacity: 1, transform: 'translateY(-4px) scale(.82)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: SPRING, fill: 'forwards' });
        a.ring.animate([{ opacity: .5, transform: 'translateY(-84px) scale(.5,.75)' }, { opacity: 0, transform: 'translateY(-84px) scale(1,1.5)' }], { duration: 480, easing: OUT });
      };
      roll();
    }
    function tick() {
      if (!on || document.hidden) { timer = 0; return; }
      for (const k of BAR[beat++ % BAR.length]) drop(lanes[k]);
      timer = setTimeout(tick, hover ? 300 : 520);
    }
    const go = () => { if (on && !timer && !document.hidden) { if (!warm) { warm = true; pics.forEach(k => { new Image().src = src(k); }); } tick(); } };
    new IntersectionObserver(e => { on = e[0].isIntersecting; if (on) go(); else { clearTimeout(timer); timer = 0; } }, { threshold: .15 }).observe(box);
    document.addEventListener('visibilitychange', go);
    tb.addEventListener('pointerenter', e => { hover = e.pointerType === 'mouse'; });
    tb.addEventListener('pointerleave', () => { hover = false; });
  })();

  /* ---------- Backdrop ---------- */
  // A difficulty terrain printed in ASCII: each cell of the grid shows the glyph of its height (nothing, a dot, a diamond, a
  // lattice). It flows, lights up under the pointer, swells with the scroll and carries a wave from every click and every
  // change of dan. One fragment shader, at 30 fps, asleep when something covers it.
  (() => {
    const cv = $('#bg'), gl = cv.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return;
    const FS = `precision highp float;
      uniform vec2 R; uniform float T, S, V, C; uniform vec3 M, A, B; uniform vec3 W[4];
      vec2 h(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453) * 2. - 1.; }
      float n(vec2 p) { vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.);
        return mix(mix(dot(h(i), f), dot(h(i + vec2(1, 0)), f - vec2(1, 0)), u.x), mix(dot(h(i + vec2(0, 1)), f - vec2(0, 1)), dot(h(i + vec2(1, 1)), f - vec2(1, 1)), u.x), u.y); }
      void main() {
        vec2 o = vec2(gl_FragCoord.x, R.y - gl_FragCoord.y), id = floor(o / C), l = o - (id + .5) * C;
        vec2 ce = (id + .5) * C, uv = vec2(ce.x, R.y - ce.y) / R.y, p = uv * 1.15; p.y -= S;
        vec2 q = vec2(n(p + vec2(0, T * .11)), n(p + vec2(5.2, 1.3 - T * .09)));
        float e = n(p * .9 + q * 1.5 + vec2(T * .05, 0)) * (1. + V);
        vec2 d = uv - M.xy; e += M.z * .42 * exp(-dot(d, d) * 11.);
        float wave = 0.;
        for (int i = 0; i < 4; i++) { float r = length(uv - W[i].xy) - W[i].z * .75; wave += exp(-r * r * 160.) * exp(-W[i].z * 1.9) * step(.001, W[i].z); }
        float s = .36 + e * .85 + wave * .6, lv = floor(clamp(s, 0., .99) * 6.);
        float D = abs(l.x) + abs(l.y), px = C / 24.;
        float z = lv < 3. ? .3 : lv < 4. ? .31 : lv < 5. ? .4 : .5;
        float th = (lv < 3. ? .75 : lv < 4. ? 1.05 : 1.1) * max(px, .8);
        float g = lv < 1. ? 0. : lv < 2. ? 1. - smoothstep(.8, 1.7, length(l) / max(px, .8)) : 1. - smoothstep(th, th + 1.1, abs(D - z * C) * .7071);
        if (lv > 4.5) { vec2 q = abs(l); g = max(g, 1. - smoothstep(th, th + 1.1, abs(q.x + q.y - C * .5) * .7071)); }
        float hot = clamp(M.z * exp(-dot(d, d) * 16.) + wave, 0., 1.);
        float al = g * ((lv < 2. ? .3 : lv < 3. ? .1 : lv < 4. ? .2 : lv < 5. ? .23 : .25) + .2 * hot) * .76 * (1.02 - .55 * dot(A * A, vec3(.21, .72, .07)));
        float gl = .05 * smoothstep(1.1, 0., length(uv - vec2(R.x / R.y * .86, .95)));
        vec3 c = mix(mix(B, A, .45), A, clamp(lv / 5. + hot, 0., 1.));
        gl_FragColor = vec4(c * al + B * gl, al + gl);
      }`;
    const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.bindAttribLocation(pr, 0, 'a'); const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = Object.fromEntries(['R', 'T', 'S', 'V', 'C', 'M', 'A', 'B', 'W'].map(k => [k, gl.getUniformLocation(pr, k)]));
    const rgb = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16) / 255);

    let scale = 1, time = 20, last = 0, raf = 0, rest = false, still = calm.matches, ys = scrollY, vel = 0, slow = 0, seen = 0, wi = 0, dead = false;
    let c = [rgb(pal(tint).a), rgb(pal(tint).b)], goal = c;
    const m = [.5, .5, 0], to = [.5, .5, 0], W = new Float32Array(12);
    function size() { cv.width = Math.max(1, Math.round(innerWidth * scale)); cv.height = Math.max(1, Math.round(innerHeight * scale)); gl.viewport(0, 0, cv.width, cv.height); if (still) draw(); }
    function draw() {
      gl.uniform2f(u.R, cv.width, cv.height); gl.uniform1f(u.T, time); gl.uniform1f(u.S, ys / innerHeight * .3); gl.uniform1f(u.V, vel); gl.uniform1f(u.C, Math.round((innerWidth > 860 ? 24 : 20) * scale));
      gl.uniform3fv(u.M, m); gl.uniform3fv(u.A, c[0]); gl.uniform3fv(u.B, c[1]); gl.uniform3fv(u.W, W);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function step(now) {
      raf = 0;
      if (rest || still || dead || document.hidden) return;
      raf = requestAnimationFrame(step);
      if (now - last < 30) return;
      const gap = now - last, dt = Math.min(.08, gap / 1000); last = now;
      const k = 1 - Math.exp(-dt * 5);
      time += dt;
      const y0 = ys; ys += (scrollY - ys) * (1 - Math.exp(-dt * 9));
      vel += (Math.min(.45, Math.abs(ys - y0) / innerHeight * 4) - vel) * k;
      for (let i = 0; i < 3; i++) m[i] += (to[i] - m[i]) * k;
      c = c.map((v, i) => v.map((x, j) => x + (goal[i][j] - x) * k));
      for (let i = 2; i < 12; i += 3) if (W[i]) W[i] = W[i] > 3 ? 0 : W[i] + dt;
      draw();
      // A device that cannot keep up gets fewer pixels first, and then a still picture
      if (gap < 300 && ++seen) { if (gap > 48) slow++; if (seen === 60) { if (slow > 24) { if (scale > .5) { scale = scale > .8 ? .75 : .5; size(); } else still = true; } seen = slow = 0; } }
    }
    const wake = () => { if (!raf && !dead && !still) { last = performance.now(); seen = slow = 0; raf = requestAnimationFrame(step); } };
    const wave = (x, y) => { W.set([x / innerHeight, 1 - y / innerHeight, .02], wi); wi = (wi + 3) % 12; };
    addEventListener('resize', size);
    document.addEventListener('visibilitychange', wake);
    document.addEventListener('tint', e => { goal = [rgb(e.detail.a), rgb(e.detail.b)]; if (still || calm.matches) { c = goal; draw(); } else wave(innerWidth / 2, innerHeight * .5); });
    if (fine.matches) {
      addEventListener('pointermove', e => { to[0] = e.clientX / innerHeight; to[1] = 1 - e.clientY / innerHeight; to[2] = 1; }, { passive: true });
      document.documentElement.addEventListener('pointerleave', () => { to[2] = 0; });
    }
    addEventListener('pointerdown', e => wave(e.clientX, e.clientY), { passive: true });
    cv.addEventListener('webglcontextlost', () => { dead = true; cv.style.display = 'none'; });
    const over = new Map();
    const io = new IntersectionObserver(es => {
      es.forEach(e => over.set(e.target, e.intersectionRect.height / innerHeight));
      rest = [...over.values()].some(v => v > .9);
      cv.dataset.rest = rest; if (!rest) wake();
    }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
    $$('#hero, .pressg, .dl').forEach(n => io.observe(n));
    size(); if (still) draw(); else wake();
  })();

  /* ---------- Engine lanes ---------- */
  (() => {
    const lanes = $$('.lane');
    const on = l => lanes.forEach(n => n.classList.toggle('on', n === l));
    lanes.forEach(l => {
      l.addEventListener('pointerenter', e => e.pointerType === 'mouse' && on(l));
      l.addEventListener('click', () => on(l));
      l.addEventListener('focus', () => on(l));
    });
    // On phones there is no hover: the lane crossing the middle of the screen lights up
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && innerWidth <= 860) on(e.target); }), { rootMargin: '-48% 0px -48% 0px' });
    lanes.forEach(l => io.observe(l));
  })();

  /* ---------- Accuracy: sets, sorting, tooltips ---------- */
  const tipBox = $('#tip');
  function tip(x, y, title, rows) {
    tipBox.replaceChildren(el('b', '', title), ...rows.map(([k, v]) => { const s = el('span', '', k); s.append(el('em', '', v)); return s; }));
    tipBox.hidden = false;
    const w = tipBox.offsetWidth, h = tipBox.offsetHeight;
    const px = clamp(x + 18, 8, innerWidth - w - 8), py = y - h - 16 < 8 ? y + 22 : y - h - 16;
    tipBox.style.transform = `translate(${x + 18 + w > innerWidth - 8 ? Math.max(8, x - w - 18) : px}px, ${py}px)`;
  }
  // A finger leaves as soon as it lifts: there the tooltip stays until the next tap or scroll
  const untip = e => { if (!e?.pointerType || e.pointerType === 'mouse') tipBox.hidden = true; };
  $$('[data-tip]').forEach(n => {
    const [title, ...p] = n.dataset.tip.split('|'), rows = [];
    for (let i = 0; i < p.length; i += 2) rows.push([p[i], p[i + 1]]);
    for (const ev of ['pointermove', 'pointerdown']) n.addEventListener(ev, e => tip(e.clientX, e.clientY, title, rows));
    n.addEventListener('pointerleave', untip);
  });
  addEventListener('scroll', untip, { passive: true });
  addEventListener('pointerdown', e => { if (!e.target.closest?.('.plot, [data-tip]')) tipBox.hidden = true; });

  (() => {
    const tabs = $$('#seg button'), sets = $$('.set');
    tabs.forEach((b, i) => {
      b.tabIndex = i ? -1 : 0;
      const go = () => {
        tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });
        sets.forEach((s, k) => s.classList.toggle('on', k === i));
        const t = $('.eng', sets[i]); t.classList.remove('seen'); void t.offsetWidth; t.classList.add('seen');
      };
      b.addEventListener('click', go);
      b.addEventListener('keydown', e => {
        const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (k) { e.preventDefault(); const n = tabs[(i + k + tabs.length) % tabs.length]; n.focus(); n.click(); }
      });
    });
    $$('.eng').forEach(table => {
      const body = table.tBodies[0];
      $$('thead button', table).forEach(b => b.addEventListener('click', () => {
        const th = b.parentElement, c = +b.dataset.c, was = th.getAttribute('aria-sort');
        const dir = was ? (was === 'ascending' ? -1 : 1) : +b.dataset.dir;
        $$('th', table).forEach(t => t.removeAttribute('aria-sort'));
        th.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending');
        const rows = [...body.rows], top = new Map(rows.map(r => [r, r.getBoundingClientRect().top]));
        rows.sort((p, q) => dir * (p.cells[c].dataset.v - q.cells[c].dataset.v)).forEach(r => body.append(r));
        if (!calm.matches) rows.forEach((r, k) => {
          const d = top.get(r) - r.getBoundingClientRect().top;
          if (d) r.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 520, delay: k * 18, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
        });
      }));
    });
  })();

  /* ---------- Charts load when they are about to be seen ---------- */
  (() => {
    const kit = { $, $$, T, tip, untip, calm, signed };
    const soon = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      soon.unobserve(e.target);
      const box = e.target;
      Promise.all([load('benchmark-charts.js?v=17'), load('benchmark-data.js?v=17')]).then(() => window.DanCharts[box.id](box, kit));
    }), { rootMargin: '700px 0px' });
    $$('.plot').forEach(p => soon.observe(p));
  })();

  /* ---------- Things entering the screen ---------- */
  (() => {
    if (calm.matches || !('IntersectionObserver' in window)) {
      $$('.eng, .h2h, .wo').forEach(n => n.classList.add('seen')); $$('.sh .tk, .track').forEach(n => n.classList.add('in'));
      return;
    }
    const group = (sel, kids) => $$(sel).forEach(p => $$(kids, p).forEach((n, k) => { n.classList.add('rv'); n.style.setProperty('--k', Math.min(k, 9)); }));
    $$('.sh .lead, .pressg .lead, .cap, .row-t, .row-v, .pg-f, .sk-l, .sk-s, .duel-t, .duel-n, .seg, .leg, .chart-h, .ho-l, .ho blockquote, .who, .tn-read').forEach(n => n.classList.add('rv'));
    group('.keys', 'li'); group('.grades', 'li'); group('.duel-r', ':scope > div'); group('.compat', 'div'); group('.cred', 'div');
    $$('.grades li').forEach((n, k) => n.style.setProperty('--k', k));
    $$('.msd i').forEach((n, k) => { n.classList.add('gx'); n.style.setProperty('--k', k); });
    $$('.eng tbody tr, .h2h li, .wo li, .mini li').forEach(n => n.style.setProperty('--k', [...n.parentElement.children].indexOf(n)));
    $$('.track li').forEach(n => n.style.setProperty('--k', [...n.parentElement.children].indexOf(n)));
    $$('.dl-l i').forEach((n, k) => n.style.setProperty('--k', k));
    $$('.sh h2, .pressg h2, .foot-h').forEach(h => {
      const words = h.textContent.trim().split(/\s+/);
      h.replaceChildren(...words.flatMap((w, k) => { const o = el('span', 'wd'), i = el('span', '', w); i.style.setProperty('--k', k); o.append(i); return k ? [' ', o] : [o]; }));
    });
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add(e.target.matches('.eng, .h2h, .wo, .mini') ? 'seen' : 'in');
      io.unobserve(e.target);
    }), { threshold: .12, rootMargin: '0px 0px -7% 0px' });
    $$('.rv, .sh .tk, .sh h2, .pressg h2, .foot-h, .msd, .track, .eng, .h2h, .wo, .mini').forEach(n => io.observe(n));
  })();

  /* ---------- Header and position ticks ---------- */
  (() => {
    const top = $('#top'), links = $$('.nav a'), keys = $$('.k4 a');
    const secs = links.map(a => $(a.hash));
    let busy = false;
    function run() {
      busy = false;
      const y = scrollY, mid = innerHeight * .4;
      top.classList.toggle('on', y > 40);
      let cur = -1;
      secs.forEach((s, i) => { if (s.getBoundingClientRect().top <= mid) cur = i; });
      links.forEach((a, i) => {
        const on = i === cur, tk = a.lastElementChild;
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        const end = secs[i + 1] ? secs[i + 1].getBoundingClientRect().top : root.scrollHeight - y;
        const p = on ? clamp((mid - secs[i].getBoundingClientRect().top) / Math.max(1, end - secs[i].getBoundingClientRect().top), 0, 1) : 0;
        tk.style.setProperty('--n', on ? Math.min(5, 1 + Math.floor(p * 5)) : 0);
      });
      let k = -1;
      keys.forEach((a, i) => { const b = $(a.hash).getBoundingClientRect(); if (b.top < innerHeight * .6 && b.bottom > innerHeight * .4) k = i; });
      keys.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
    }
    addEventListener('scroll', () => { if (!busy) { busy = true; requestAnimationFrame(run); } }, { passive: true });
    addEventListener('resize', run);
    run();
  })();

  /* ---------- Hit light: every press on the page lands like a note ---------- */
  (() => {
    let n = 0;
    function spark(x, y, inv) {
      if (calm.matches || n > 8) return;
      const s = el('div', inv ? 'spark inv' : 'spark');
      s.style.transform = `translate(${x}px, ${y}px)`;
      s.style.setProperty('--a', pal(tint).a);
      for (let i = 0; i < 6; i++) {
        const c = el('i'), a = Math.PI * (1.08 + .84 * Math.random()), v = 40 + Math.random() * 62;
        c.style.cssText = `--x:${(Math.cos(a) * v).toFixed(1)}px;--y:${(Math.sin(a) * v * 1.3).toFixed(1)}px;--r:${(Math.random() * 240 - 120).toFixed(0)}deg`;
        s.append(c);
      }
      document.body.append(s); n++;
      setTimeout(() => { s.remove(); n--; }, 640);
    }
    const fire = e => {
      if (e.target.closest?.('.tn, input, dialog')) return;
      spark(e.clientX, e.clientY, !!e.target.closest?.('.pressg, .dl'));
    };
    addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) fire(e); });
    addEventListener('click', e => { if (e.pointerType && e.pointerType !== 'mouse') fire(e); });
    $('#dl').addEventListener('click', () => $$('.dl-l i').forEach((i, k) => setTimeout(() => { i.classList.remove('hit'); void i.offsetWidth; i.classList.add('hit'); }, k * 70)));
  })();

  /* ---------- Keyboard: the app's keys work here ---------- */
  (() => {
    const caps = {};
    $$('#keys kbd').forEach(k => (caps[k.dataset.k] ||= []).push(k));
    const id = e => ({ Control: 'ctrl', Tab: 'tab' }[e.key] || e.key.toLowerCase());
    addEventListener('keydown', e => {
      (caps[id(e)] || []).forEach(k => k.classList.add('dn'));
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest?.('input:not([type=range]), textarea, dialog')) return;
      const k = e.key.toLowerCase(), lane = 'dfjk'.indexOf(k);
      if (k.length === 1 && lane >= 0 && road.visible()) road.strike(lane);
      else if (k === 'g') chart.press();
      else if (k === 'l') skins.flip();
    });
    addEventListener('keyup', e => (caps[id(e)] || []).forEach(k => k.classList.remove('dn')));
    addEventListener('blur', () => $$('#keys .dn').forEach(k => k.classList.remove('dn')));
    $$('#keys kbd').forEach(k => k.addEventListener('pointerdown', () => { k.classList.add('dn'); setTimeout(() => k.classList.remove('dn'), 180); }));
  })();

  /* ---------- Odds and ends ---------- */
  $('#copy').addEventListener('click', async e => {
    const b = e.currentTarget, m = $('em', b);
    try { await navigator.clipboard.writeText(b.dataset.c); m.textContent = 'Copied'; } catch { m.textContent = b.dataset.c; }
    setTimeout(() => { m.textContent = ''; }, 1800);
  });
  // Nobody runs a Windows .exe on a phone: let them pass the link to their PC
  const send = $('#send');
  if (!fine.matches && (navigator.share || navigator.clipboard)) {
    send.hidden = false;
    send.addEventListener('click', async () => {
      const url = location.href.split('#')[0];
      try { if (navigator.share) await navigator.share({ title: 'DanOverlay', url }); else { await navigator.clipboard.writeText(url); send.textContent = 'Link copied'; } } catch { /* dismissed */ }
    });
  }
  /* ---------- Changelog: versions on the left, the one you pick on the right ---------- */
  const rel = (() => {
    const box = $('.rels'), items = $$(':scope > details', box), wide = matchMedia('(min-width: 861px)');
    const nav = el('div', 'rel-nav'); nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', 'Versions'); nav.setAttribute('aria-orientation', 'vertical');
    const tabs = items.map((d, i) => {
      const s = $('summary', d), v = $('b', s).textContent, b = el('button', /^\d+\.0(\.0)?$/.test(v) ? 'major' : ''); b.type = 'button'; b.setAttribute('role', 'tab');
      b.append(el('b', '', v), el('span', '', $('span', s).textContent)); nav.append(b);
      const body = $(':scope > div', d), h = el('p', 'rel-h'); h.append(el('b', '', v), el('time', '', $('time', s).textContent)); body.prepend(h);
      const foot = el('p', 'rel-f');
      for (const [k, label] of [[i - 1, 'Newer'], [i + 1, 'Older']]) if (items[k]) { const n = el('button', '', `${label}: ${$('b', items[k]).textContent}`); n.type = 'button'; n.addEventListener('click', () => { go(k); box.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); }); foot.append(n); }
      body.append(foot);
      b.addEventListener('click', () => go(i));
      b.addEventListener('keydown', e => { const k = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (k) { e.preventDefault(); const n = (i + k + items.length) % items.length; go(n); tabs[n].focus({ preventScroll: true }); } });
      return b;
    });
    box.prepend(nav);
    function go(i) {
      items.forEach((d, k) => { d.open = k === i; });
      tabs.forEach((b, k) => { b.setAttribute('aria-selected', k === i); b.tabIndex = k === i ? 0 : -1; });
      const b = tabs[i]; nav.scrollTo({ top: b.offsetTop - nav.clientHeight / 2 + b.offsetHeight / 2, behavior: calm.matches ? 'auto' : 'smooth' });
    }
    const sync = () => { if (wide.matches) go(Math.max(0, items.findIndex(d => d.open))); };
    wide.addEventListener('change', sync);
    go(0);
    return { go: d => { const i = items.indexOf(d); if (wide.matches && i >= 0) { go(i); box.scrollIntoView(); } else { d.open = true; d.scrollIntoView(); } } };
  })();

  const openHash = () => { const d = location.hash.startsWith('#cl-') && document.getElementById(location.hash.slice(1)); if (d) rel.go(d); };
  addEventListener('hashchange', openHash);
  openHash();

  reading.open();
})();
