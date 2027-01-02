/* DanOverlay site. No dependencies. What moves on its own (the notes, a skin) stops when it is off screen. */
(() => {
  'use strict';

  // The release: version, files and sizes live here and nowhere else
  const REL = {
    version: '4.5.1',
    base: 'https://github.com/acarranzao1a-png/Dan-Overlay/releases/download/4.5.1/',
    win: { file: 'DanOverlay.4.5.1.exe', size: '44 MB', needs: 'Windows 10 and 11, one .exe' },
    linux: { file: 'DanOverlay-4.5.1-linux-x64.tar.gz', size: '191 MB', needs: 'x64, glibc 2.38 or newer' },
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  let tired = false; const still = () => calm.matches || tired || root.classList.contains('slow'); // a machine that cannot keep up (launch.js says so): the skins are shown without moving
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const signed = v => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  const { T, SUB, pal, pal7, danPal, danPal7, tierOf, subOf, ordinal, nameOf } = window.DAN;
  const palOf = t => t > 99 ? pal7(t - 100) : pal(t); // from 100 on, the dans of 7K

  let tint = 14;
  // Only blocks near the screen are recoloured; the others catch up when they come into view
  const blocks = $$('.tint:not(.pressg)'), near = new Set(), worn = new Map();
  const wear = el => {
    if (worn.get(el) === tint) return;
    worn.set(el, tint);
    const p = palOf(tint), s = el.style;
    s.setProperty('--a', p.a); s.setProperty('--b', p.b); s.setProperty('--wine', p.w); s.setProperty('--cy', p.c); s.setProperty('--base', p.base);
  };
  blocks.forEach(el => worn.set(el, 14));
  const eye = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { near.add(e.target); wear(e.target); } else near.delete(e.target); }), { rootMargin: '-1px 0px' });
  blocks.forEach(el => getComputedStyle(el).position === 'fixed' || el.classList.contains('top') ? near.add(el) : eye.observe(el));
  near.add($('#hero'));
  document.addEventListener('palette', () => { const t = tint; tint = -1; worn.clear(); paint(t); });
  function paint(t) {
    if (t === tint) return;
    tint = t;
    const p = palOf(t);
    near.forEach(wear);
    root.style.backgroundColor = p.base;
    $('meta[name="theme-color"]').content = p.base;
    document.dispatchEvent(new CustomEvent('tint', { detail: p }));
  }

  const loaded = {};
  const load = src => loaded[src] ||= new Promise((ok, no) => {
    const s = el('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s);
  });

  /* ---------- The maps ---------- */
  // Real notes from each map's .osu file, in real time. The rate is the only thing that changes their speed.
  const decode = m => {
    if (m.notes) return m.notes;
    let t = 0; m.notes = [];
    for (const row of m.x.split(' ')) {
      const [gap, rest] = row.split('.'), [mask, ...holds] = rest.split('~'), ends = {}, lanes = m.k7 ? 7 : 4;
      t += parseInt(gap, 36);
      for (const h of holds) ends[h[0]] = t + parseInt(h.slice(1), 36);
      for (let l = 0; l < lanes; l++) if (parseInt(mask, 16) >> l & 1) m.notes.push({ t, l, e: ends[l] || 0, x: -1 });
    }
    return m.notes;
  };
  const SPAN = 16000;

  // The road itself is in launch.js, and this is what is asked of it: load, rate, strike and visible
  const road = window.DAN.road;

  /* ---------- What dan is this map? ---------- */
  // maps.js: each map read by the engine at the same list of rates. The benchmark's scale is the overlay's DP minus 0.5.
  const MAPS = window.DAN_MAPS || [], SHOWN = 5;
  const SKILLS = ['stream', 'jumpstream', 'handstream', 'stamina', 'jackspeed', 'chordjack', 'technical'];
  const zip = a => Object.fromEntries(SKILLS.map((k, i) => [k, a[i]]));

  /* ---------- Four keys or seven ----------
     One choice for the whole page: the road, the reading, the overlay of the opening and the skins */
  const S7 = {
    on: false, k: 3,
    data() { const m = window.DAN_MAPS_7K[this.k], r = m.r.find(x => x[0] === 1); return { map: m, k7: true, dp: r[1], tier: Math.min(14, Math.floor(r[1])), sub: Math.max(0, SUB.indexOf(r[3])), dan: r[2], t: m.t, a: m.a, m: m.m, v: m.v, y: m.y, bpm: m.bpm, od: m.od, len: m.len * 1000, sr: r[4], rate: 1 }; },
    tell() { $$('[data-keys]').forEach(g => [...g.children].forEach((b, i) => b.setAttribute('aria-pressed', !!i === this.on))); document.dispatchEvent(new CustomEvent('keys')); },
    async set(v) { if (v === this.on) return; if (v) await Promise.all([load('js/home/maps-7k.js?v=2'), load('js/home/notes-7k.js?v=1')]); this.on = v; this.tell(); },
    pick(k) { this.k = k; this.tell(); },
  };
  $$('[data-keys]').forEach(g => [...g.children].forEach((b, i) => b.addEventListener('click', () => S7.set(!!i))));

  const reading = (() => {
    const ov = $('#ov'), input = $('#rate-in'), stops = $('#rate-st'), picks = $$('#strip button');
    const digits = $$('.dg', ov).map((d, i) => {
      const s = el('i'); for (let k = 0; k < 10; k++) s.append(el('b', '', k));
      s.style.setProperty('--d', d.dataset.d); s.style.setProperty('--dl', i * 55 + 'ms');
      d.textContent = ''; d.append(s); return d;
    });
    // The tape: all twenty dans on a strip that slides behind a fixed needle, like an altimeter
    const tape = $('#tape'), rows = {};
    const medal = k => `app/images/7k/k7-${k > 13 ? 15 : k}.webp`;
    function scale(n7) {
      if (!rows[n7]) rows[n7] = Array.from({ length: n7 ? 15 : 20 }, (_, i) => { const k = n7 ? 14 - i : 20 - i, li = el('li'); li.dataset.t = k; if (n7 || k > 10) { const m = el('img'); m.src = n7 ? medal(k) : `images/dan/${T[k].n.toLowerCase()}.webp`; m.alt = ''; m.width = m.height = n7 ? 256 : 176; li.append(m); } else li.append(el('b', '', k)); return li; });
      tape.replaceChildren(...rows[n7]); tape.style.setProperty('--n', n7 ? 15 : 21);
    }
    scale(0);
    $$('#ov-ticks i').forEach((i, k) => i.style.setProperty('--k', k));
    picks.forEach((b, k) => b.style.setProperty('--k', k));
    const RATES = MAPS.length ? MAPS[0].r.map(r => r[0]) : [1], home = RATES.indexOf(1.1);
    let map = 0, at = home, on = null;

    // The number, the name and the needle, the same for four keys and for seven
    function say(dp, tier, sub, name, colour, m, rate, kind) {
      const s = dp.toFixed(2).padStart(5, '0'), box = $('#ov-tier');
      [0, 1, 3, 4].forEach((at, i) => digits[i].firstChild.style.setProperty('--d', s[at]));
      digits[0].classList.toggle('off', dp < 10);
      box.textContent = box.dataset.t = name;
      box.style.setProperty('--tc', colour); // whatever the palette, the name of a dan wears the colours of that dan
      $('#ov-sub').textContent = SUB[sub];
      $$('#ov-ticks i').forEach((i, k) => i.classList.toggle('f', k <= sub));
      tape.style.setProperty('--v', dp);
      [...tape.children].forEach(n => n.classList.toggle('on', +n.dataset.t === tier));
      $('#ov-title').textContent = m.t; $('#ov-by').textContent = m.v ? `[${m.v}] by ${m.m}` : `by ${m.m}`;
      $('#ov-kind').textContent = `${kind}, ${Math.round(m.bpm * rate)} BPM`;
      $('#ov-live').textContent = `${m.t} ${rate}×: ${dp.toFixed(2)}, ${name} ${SUB[sub]}`;
    }
    function show() {
      if (S7.on) return show7();
      const m = MAPS[map], [rate, dp, said, msd, sr, j, sk, ms] = m.r[at], tier = tierOf(dp), sub = subOf(dp), name = nameOf(tier);
      say(clamp(dp, .5, 20.99), tier, sub, name, danPal(tier).a, m, rate, m.s && m.s !== 'Unsigned' ? m.s : m.p);
      // Players: the benchmark's human rating, where there is one for this rate
      for (const [id, v] of [['ov-e1', dp], ['ov-e2', dp - .5], ['ov-p1', said == null ? null : said + .5], ['ov-p2', said]]) $('#' + id).textContent = v == null ? '–' : v.toFixed(2);
      paint(tier); dial.set(dp); if (m !== on) { on = m; road.load(decode(m), m.b); } road.rate(rate);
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

    // The first time someone gets there, the map climbs through the rates, β to δ
    let timers = [], climbed = false;
    const stop = () => { timers.forEach(clearTimeout); timers = []; $('#ov-live').setAttribute('aria-live', 'polite'); };
    document.addEventListener('beat', e => {
      if (e.detail !== 'dan' || climbed || !MAPS.length) return;
      climbed = true; if (calm.matches || at !== home) return;
      const from = RATES.indexOf(.9); go(from); for (let i = from + 1; i <= home; i++) timers.push(setTimeout(() => go(i), 700 + (i - from) * 330));
    });
    // Seven keys: six maps of their own, read at the speed they have
    const strip = $('#strip'); let strip7 = null, picks7 = [];
    function show7() {
      const d = S7.data(), m = d.map; say(d.dp, d.tier, d.sub, d.dan, danPal7(d.dp).a, m, 1, d.y.toLowerCase()); paint(100 + d.tier);
      picks7.forEach((b, i) => b.setAttribute('aria-pressed', i === S7.k)); m.x ||= window.DAN_NOTES_7K[`${m.t}|${m.v}`].x; m.b = window.DAN_NOTES_7K[`${m.t}|${m.v}`].b; m.k7 = true;
      if (m !== on) { on = m; road.load(decode(m), m.b, 7); } road.rate(1.1);
    }
    document.addEventListener('keys', () => {
      stop(); const film = $('#film'); film.classList.toggle('is7', S7.on); scale(S7.on ? 1 : 0);
      if (S7.on && !strip7) {
        strip7 = strip.cloneNode(false); strip7.id = 'strip7'; strip7.setAttribute('aria-label', 'Pick a 7K map');
        picks7 = window.DAN_MAPS_7K.map((m, i) => { const b = el('button'), im = el('img'), t = el('span'); b.type = 'button'; im.src = medal(Math.min(14, Math.floor(m.r[0][1]))); im.alt = ''; im.width = im.height = 256; t.append(el('b', '', m.t), el('small', '', m.v ? `[${m.v}] by ${m.m}` : `by ${m.m}`)); b.append(im, t); b.addEventListener('click', () => S7.pick(i)); return b; });
        strip7.append(...picks7); strip.after(strip7);
      }
      $('#pick-p').textContent = S7.on ? 'Pick another map below. Seven keys, and medals instead of letters.' : 'Pick another map below, or move the rate. The dan moves with it.';
      show(); if (!S7.on) road.rate(RATES[at]);
    });
    const open = () => { if (MAPS.length) go(home); };
    // Used by the skins: the next map of the whole list
    return { open, next() { if (S7.on) return S7.pick((S7.k + 1) % 6); stop(); const n = (map + 1) % MAPS.length; map = n; picks.forEach((b, i) => b.setAttribute('aria-pressed', i === Math.min(n, SHOWN))); if (n >= SHOWN) $('small', picks[SHOWN]).textContent = MAPS[n].t; show(); } };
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
      'New: a tall card for the side of your playfield, made of the picture of the map itself. Press L: the picture alone, with the dan, complete, or only words.',
      'The one you start with: the note density of the whole map, with you moving through it. In Dan Reform marathons it follows every stage.',
      'The emblem beats with the song, over a visualizer. The song of its map is not here, so its bars follow the notes.',
      'The dan as big as it gets, to fill a stream. One map melts into the next: press “Next map”. Its pulse is optional, and on here.',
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
    // 7K: six maps of its own (maps-7k.js), in the four skins that are the app's own code
    const keys = $$('#sk-keys button'), NEW = 4; let k7 = false;
    const feed = () => { const d = k7 ? S7.data() : data; if (!d) return; view?.feed(d); $('#sk-map').textContent = `${d.t} ${d.rate}×`; };
    keys.forEach((b, i) => b.addEventListener('click', () => S7.set(!!i)));
    document.addEventListener('keys', () => {
      keys.forEach((x, i) => x.setAttribute('aria-selected', !!i === S7.on)); tabs.forEach((t, n) => { t.hidden = S7.on && n >= NEW; }); if (!view) { k7 = S7.on; if (k7 && cur >= NEW) go(0); return; }
      k7 = S7.on; if (k7 && cur >= NEW) go(0); feed(); // first a skin that can show it: the others do not know 7K
    });
    const label = () => { const l = view.layout(); btn.hidden = view.layouts() < 2; $('span', btn).textContent = l[3]; };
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
        const n = k7 ? NEW : tabs.length; if (k) { e.preventDefault(); go((i + k + n) % n, true); }
      });
    });
    const flip = () => { if (!view || !view.cycle()) return false; label(); return true; };
    btn.addEventListener('click', flip);
    $('#sk-next').addEventListener('click', () => reading.next());
    document.addEventListener('reading', e => {
      data = e.detail; if (!k7) feed();
    });
    // Opened a little before it is seen, or in a quiet moment of the last stops of the road, so nobody notices it being opened
    let opened = null; const quiet = f => (window.requestIdleCallback || setTimeout)(f);
    const get = () => Promise.all([load('js/home/skins.js?v=20'), load('app/charts.js?v=2'), load('js/home/maps-7k.js?v=2'), load('js/home/skins-live.js?v=26')]);
    const wake = () => opened ||= get().then(() => {
      view = window.DanSkins.mount(stage, still);
      feed();
      view.run(seen); go(cur); ask();
    });
    document.addEventListener('beat', e => { if (!fine.matches) return; if (e.detail === 'stream') quiet(get); if (e.detail === 'linux') quiet(wake); });
    document.addEventListener('spare', () => quiet(() => wake().then(() => setTimeout(() => { if (scrollY < innerHeight * .3) window.DAN.warm?.($('#gallery')); }, 900))));
    const near = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { near.disconnect(); wake(); } }, { rootMargin: '900px 0px' });
    near.observe($('#sk'));
    // A phone can draw the landscape and still choke on a skin: if it goes under 22 pictures a second with one on screen, from then on they stay still
    let asked = false;
    const ask = () => { if (asked || !view || !seen || fine.matches || still()) return; asked = true; setTimeout(() => { const g = []; let last = 0; const f = t => { if (!seen) { asked = false; return; } if (last) g.push(t - last); last = t; if (g.length < 30) return requestAnimationFrame(f); if (g.sort((a, c) => a - c)[15] > 45) { tired = true; go(cur); } }; requestAnimationFrame(f); }, 1800); };
    new IntersectionObserver(e => { seen = e[0].isIntersecting; view?.run(seen); ask(); }, { threshold: .15 }).observe($('#sk'));
    document.addEventListener('visibilitychange', () => view?.run(seen && !document.hidden));
    document.addEventListener('slow', () => { if (view) go(cur); });
    return { flip: () => seen && flip(), go, get };
  })();

  /* ---------- The overlay of the opening: the skin you start with, running, on the same map as the road ---------- */
  (() => {
    const box = $('#ho-v'), name = $('#ho-m'), wide = matchMedia('(min-width: 1081px)'); let view = null, data = null, here = true;
    const feed = () => { const d = S7.on ? S7.data() : data; if (!d) return; view?.feed(d); name.textContent = d.rate === 1 ? d.t : `${d.t} ${d.rate}×`; };
    document.addEventListener('reading', e => { data = e.detail; feed(); }); document.addEventListener('keys', feed);
    $('#ho-n').addEventListener('click', () => reading.next());
    const run = () => view?.run(here && !document.hidden);
    const open = () => { if (view || !wide.matches) return; skins.get().then(() => { if (view) return; view = window.DanSkins.mount($('#ho-s'), still, [14]); feed(); run(); view.show(0); setTimeout(() => box.classList.add('up'), 500); }); };
    if (root.classList.contains('ready')) open(); else document.addEventListener('ready', () => setTimeout(open, 250)); // a page that was already in the browser can be ready before this is read wide.addEventListener('change', open);
    document.addEventListener('beat', e => { here = e.detail === 'title'; run(); }); document.addEventListener('visibilitychange', run);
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
    const sec = $('#charts'); if (!sec) return { press: () => false }; // out until its pictures are made with the 4.0 engine
    const a = $('#pg .zoom'), base = $('#pg-a'), wipe = $('#pg-w'), top = $('#pg-b'), cap = $('#cap'), dots = $$('#pg-l button');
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
    const show = e => { const [title, ...p] = n.dataset.tip.split('|'), rows = []; for (let i = 0; i < p.length; i += 2) rows.push([p[i], p[i + 1]]); tip(e.clientX, e.clientY, title, rows); };
    for (const ev of ['pointermove', 'pointerdown']) n.addEventListener(ev, show);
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
    /* Rows that change places are seen moving */
    const glide = (rows, change) => {
      const top = new Map(rows.map(r => [r, r.getBoundingClientRect().top])); change();
      if (!calm.matches) rows.forEach((r, k) => {
        const d = top.get(r) - r.getBoundingClientRect().top;
        if (d) r.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 520, delay: k * 18, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
      });
    };
    const sorted = table => {
      const th = $('[aria-sort]', table), c = +$('button', th).dataset.c, dir = th.getAttribute('aria-sort') === 'ascending' ? 1 : -1, body = table.tBodies[1];
      [...body.rows].sort((p, q) => dir * (p.cells[c].dataset.v - q.cells[c].dataset.v)).forEach(r => body.append(r));
    };
    $$('.eng').forEach(table => $$('thead button', table).forEach(b => b.addEventListener('click', () => {
      const th = b.parentElement, was = th.getAttribute('aria-sort'), dir = was ? (was === 'ascending' ? -1 : 1) : +b.dataset.dir;
      $$('th', table).forEach(t => t.removeAttribute('aria-sort'));
      th.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending');
      glide([...table.tBodies[1].rows], () => sorted(table));
    })));

    /* Unseen or Full Fit. The second is never ranked against anyone: ISOR's row leaves the list while it is on */
    const sec = $('#benchmarks'), picks = $$('#exam button'), mine = $$('.eng .me').map(r => ({
      r, table: r.closest('table'), own: { cells: [...r.cells].map(c => c.dataset.v), text: [...r.cells].map(c => c.textContent), bar: $('.bar > span', r).style.cssText, tip: r.cells[1].dataset.tip },
      why: (() => { const t = el('tr', 'why'), d = el('td', '', 'Out of the list: ISOR had already studied these maps. The white mark is where it lands Unseen.'); d.colSpan = 5; t.append(d); return t; })(),
    }));
    $$('.mode').forEach(m => { m.setAttribute('role', 'group'); m.setAttribute('aria-label', 'Unseen or Full Fit'); for (const [k, t] of [['unseen', 'Unseen'], ['fit', 'Full Fit']]) { const b = el('button', '', t); b.type = 'button'; b.dataset.m = k; picks.push(b); m.append(b); } });
    const dress = ({ r, table, own, why }, fit) => {
      const [name, bar, half, miss] = r.cells, span = $('.bar > span', r), [e, c, m, x, mae, rmse] = r.dataset.fit.split('|');
      if (fit) {
        const was = el('u'); was.style.left = own.cells[1] + '%';
        name.append(el('small', '', 'Full Fit')); span.append(was);
        span.style.cssText = `--pe:${e};--pc:${(c - e).toFixed(2)};--pm:${m};--px:${x}`; $('b', bar).textContent = (+e).toFixed(1) + '%';
        half.textContent = (+c).toFixed(1) + '%'; miss.textContent = mae;
        bar.dataset.tip = `ISOR 4.0, Full Fit|Within ±0.20|${(+e).toFixed(2)}%|Within ±0.50|${(+c).toFixed(2)}%|Within ±1.00|${(+c + +m).toFixed(2)}%|Average miss|${mae}|RMSE|${rmse}`;
        table.tBodies[0].append(r, why);
      } else {
        $('small', name).remove(); $('u', span).remove(); span.style.cssText = own.bar; $('b', bar).textContent = own.text[1]; half.textContent = own.text[2]; miss.textContent = own.text[3]; bar.dataset.tip = own.tip;
        why.remove(); table.tBodies[1].append(r); sorted(table);
      }
    };
    const press = () => picks.forEach(b => b.setAttribute('aria-pressed', b.dataset.m === (sec.dataset.exam || 'unseen')));
    const pick = v => {
      if (v === (sec.dataset.exam || 'unseen')) return;
      const fit = v === 'fit'; untip(); sec.dataset.exam = v; press();
      mine.forEach(m => { const rows = [...m.table.tBodies].flatMap(b => [...b.rows]), go = () => dress(m, fit); m.table.offsetParent ? glide(rows, go) : go(); });
      $$('.mini .me').forEach(li => {
        const ul = li.parentElement, i = $('i', li), b = $('b', li); li.dataset.own ||= b.textContent;
        glide([...ul.children], () => {
          const n = fit ? li.dataset.fit : li.dataset.own; i.style.setProperty('--v', n); b.textContent = n;
          if (fit) ul.prepend(li); else { const v = q => +$('b', q).textContent; [...ul.children].sort((p, q) => v(p) - v(q)).forEach(q => ul.append(q)); }
        });
      });
      document.dispatchEvent(new CustomEvent('exam', { detail: fit }));
    };
    picks.forEach(b => b.addEventListener('click', () => pick(b.dataset.m))); press();
  })();

  /* ---------- Charts load when they are about to be seen ---------- */
  (() => {
    const kit = { $, $$, T, tip, untip, calm, signed, fit: () => $('#benchmarks').dataset.exam === 'fit' };
    const soon = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      soon.unobserve(e.target);
      const box = e.target;
      Promise.all([load('js/home/benchmark-charts.js?v=22'), load('js/home/benchmark-data.js?v=22')]).then(() => window.DanCharts[box.id](box, kit));
    }), { rootMargin: '700px 0px' });
    $$('.plot').forEach(p => soon.observe(p));
  })();

  /* ---------- Things entering the screen ---------- */
  (() => {
    if (calm.matches || !('IntersectionObserver' in window)) {
      $$('.eng, .h2h, .wo').forEach(n => n.classList.add('seen')); $('.con').classList.add('in');
      return;
    }
    $$('.msd i').forEach((n, k) => { n.classList.add('gx'); n.style.setProperty('--k', k); });
    $$('.eng tbody tr, .h2h li, .wo li, .mini li').forEach(n => n.style.setProperty('--k', [...n.parentElement.children].indexOf(n)));
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add(e.target.matches('.eng, .h2h, .wo, .mini') ? 'seen' : 'in');
      io.unobserve(e.target);
    }), { threshold: .12, rootMargin: '0px 0px -7% 0px' });
    $$('.msd, .eng, .h2h, .wo, .mini, .con').forEach(n => io.observe(n));
  })();

  /* ---------- Header and position ticks ---------- */
  (() => {
    const top = $('#top'), links = $$('.nav a'), keys = $$('.k4 a');
    const secs = links.map(a => $(a.hash)), fin = $('#download');
    let busy = false;
    function run() {
      busy = false;
      const y = scrollY, mid = innerHeight * .4;
      top.classList.toggle('on', y > 40);
      let cur = -1;
      secs.forEach((s, i) => { if (s.getBoundingClientRect().top <= mid) cur = i; }); { const r = fin.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) cur = -1; } // the download is not one of them
      links.forEach((a, i) => {
        if (i === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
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
      s.style.setProperty('--a', palOf(tint).a);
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
  })();

  /* ---------- Keyboard: the app's keys work here ---------- */
  (() => {
    const caps = {};
    $$('#keys kbd').forEach(k => (caps[k.dataset.k] ||= []).push(k));
    const id = e => ({ Control: 'ctrl', Tab: 'tab' }[e.key] || e.key.toLowerCase());
    addEventListener('keydown', e => {
      (caps[id(e)] || []).forEach(k => k.classList.add('dn'));
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest?.('input:not([type=range]), textarea, dialog')) return;
      const k = e.key.toLowerCase(), lane = (S7.on ? 'sdf_jkl' : 'dfjk').indexOf(k);
      if (k.length === 1 && lane >= 0 && road.visible()) road.strike(lane);
      else if (k === 'g') chart.press();
      if (k === 'l') skins.flip();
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
  if (!fine.matches && (navigator.share || navigator.clipboard)) for (const send of $$('[data-send]')) {
    send.hidden = false; const says = $('span', send) || send;
    send.addEventListener('click', async () => {
      const url = location.href.split('#')[0];
      try { if (navigator.share) await navigator.share({ title: 'DanOverlay', url }); else { await navigator.clipboard.writeText(url); says.textContent = 'Link copied'; } } catch { /* dismissed */ }
    });
  }
  /* ---------- Changelog: versions on the left, the one you pick on the right ---------- */
  const rel = (() => {
    const box = $('.rels'), items = $$(':scope > details', box), wide = matchMedia('(min-width: 861px)');
    const nav = el('div', 'rel-nav'); nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', 'Versions'); nav.setAttribute('aria-orientation', 'vertical');
    const tabs = items.map((d, i) => {
      const s = $('summary', d), v = $('b', s).textContent, title = $('span', s).textContent, b = el('button'); b.type = 'button'; b.setAttribute('role', 'tab');
      if (!i || v[0] !== $('summary b', items[i - 1]).textContent[0]) nav.append(el('p', 'era', `Version ${v[0]}`));
      b.append(el('b', '', v), el('span', '', title)); nav.append(b);
      const body = $(':scope > div', d), h = el('p', 'rel-h'), t = el('span'); t.append(title, el('time', '', $('time', s).textContent)); h.append(el('b', '', v), t);
      // Each part (New, Fixed...) with its name at one side and its list at the other
      for (const h4 of $$(':scope > h4', body)) { const g = el('div', 'grp'), r = el('div'); let n = h4.nextSibling; h4.before(g); while (n && !(n.nodeType === 1 && n.matches('h4, .links'))) { const q = n.nextSibling; r.append(n); n = q; } g.append(h4, r); }
      body.prepend(h);
      const foot = el('p', 'rel-f');
      for (const [k, label] of [[i - 1, 'Newer'], [i + 1, 'Older']]) { if (!items[k]) { foot.append(el('span')); continue; } const n = el('button', '', `${label}: ${$('summary b', items[k]).textContent}`); n.type = 'button'; n.addEventListener('click', () => { go(k); box.scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' }); }); foot.append(n); }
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
    return { go: d => { const i = items.indexOf(d); const n = wide.matches && i >= 0 ? box : d; if (n === box) go(i); else d.open = true; n.scrollIntoView(); return n; } };
  })();

  /* ---------- Links into something folded open it first ---------- */
  const unfold = h => {
    let n = null; try { n = h.length > 1 && $(h); } catch { /* not one of ours */ }
    const box = n && (n.matches('.fold') ? n : n.closest('.fold')); if (!box) return;
    box.open = true;
    requestAnimationFrame(() => travel(n));
  };
  // Near, it scrolls. Far, it fades and is there: nobody asked to see the whole page go by
  function travel(n) {
    const y = n.getBoundingClientRect().top; if (calm.matches || Math.abs(y) < innerHeight * 2.2) return n.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
    root.classList.add('jump'); setTimeout(() => { n.scrollIntoView({ behavior: 'instant' }); requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('jump'))); }, 150);
  }
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href^="#"]'); if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
    let n = null; try { n = a.hash.length > 1 && $(a.hash); } catch { /* not one of ours */ } if (!n) return;
    e.preventDefault(); if (a.hash !== location.hash) history.pushState(null, '', a.hash);
    if (n.matches('.fold') || n.closest('.fold')) unfold(a.hash); else travel(n);
  });

  /* ---------- The two downloads, the visitor's system first ---------- */
  for (const a of $$('[data-dl]')) { const f = REL[a.dataset.dl]; a.href = REL.base + f.file; a.title = `${f.needs}, ${f.size}`; const t = $('small', a); if (t) t.textContent = a.title; }
  if (/Linux|X11/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent)) { const [w, l] = $$('#dl .dl-n'); l.after(w); w.style.setProperty('--s', -1); l.style.setProperty('--s', 1); const [x, y] = $$('#hi-d .btn'); y.after(x); x.classList.add('btn-g'); y.classList.remove('btn-g'); $('span', y).textContent = 'Download for Linux'; $('span', x).textContent = 'Windows'; }

  const openHash = () => { const d = location.hash.startsWith('#cl-') && document.getElementById(location.hash.slice(1)); return d ? rel.go(d) : null; };
  addEventListener('hashchange', openHash);
  // Opened with a link to one of its places: the page still grows while it loads, so it is put there again until it settles, unless somebody moves first
  function hold(n) {
    let on = true, calmed = 0; for (const t of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(t, () => { on = false; }, { once: true, passive: true });
    const again = () => { if (!on) return; const off = n.getBoundingClientRect().top - (parseFloat(getComputedStyle(n).scrollMarginTop) || 0); if (Math.abs(off) > 4) n.scrollIntoView({ behavior: 'instant' }); if (!root.classList.contains('ready') || ++calmed < 12) setTimeout(again, 120); };
    again();
  }
  { let n = openHash(); if (!n && location.hash.length > 1) { try { n = $(location.hash); } catch { /* not one of ours */ } const box = n && (n.matches('.fold') ? n : n.closest('.fold')); if (box) box.open = true; else n = null; } if (n) hold(n); }

  /* ---------- A map dropped on the page goes to the test page, and is read there ----------
     It waits in the browser's own store on the way: nothing leaves this computer */
  (() => {
    const zone = $('#test'), input = $('#tb-f input'), says = $('#tb-s'); let deep = 0;
    async function hand(files) {
      const list = [...files].filter(f => /\.(osu|osz|zip|sm|ssc)$/i.test(f.name)); if (!list.length) { says.textContent = 'That is not a map. It has to be an .osu, an .osz, an .sm or a .zip with maps inside.'; return; }
      says.textContent = `Taking ${list[0].name} to the test page…`;
      try { await caches.delete('hand-over'); const c = await caches.open('hand-over'); await Promise.all(list.map((f, i) => c.put(`/hand-over/${i}/${encodeURIComponent(f.name)}`, new Response(f)))); location.href = 'try.html#dropped'; }
      catch { location.href = 'try.html'; }
    }
    input.addEventListener('change', () => hand(input.files));
    zone.addEventListener('dragenter', e => { e.preventDefault(); deep++; zone.classList.add('over'); });
    zone.addEventListener('dragleave', () => { if (--deep <= 0) { deep = 0; zone.classList.remove('over'); } });
    zone.addEventListener('dragover', e => e.preventDefault());
    zone.addEventListener('drop', e => { e.preventDefault(); deep = 0; zone.classList.remove('over'); hand(e.dataTransfer.files); });
  })();

  reading.open();
})();
