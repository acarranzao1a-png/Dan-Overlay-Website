/* Draws the sixteen skins, one isolated frame at a time, and feeds them the map selected on the page.
   The twelve of skins.js are the overlay's own HTML and CSS, moved by the rules of overlay.js, which are the ones below.
   The four new ones run their own scripts, copied from the app (app/): they only have to be told what the app tells them. */
window.DanSkins = (() => {
  'use strict';
  const PAL = {
    '1st Dan': ['118,199,255', '231,244,255'], '2nd Dan': ['113,180,255', '196,236,255'], '3rd Dan': ['115,166,255', '180,224,255'],
    '4th Dan': ['120,155,255', '168,205,255'], '5th Dan': ['139,152,255', '211,224,255'], '6th Dan': ['166,146,255', '238,221,255'],
    '7th Dan': ['196,143,255', '255,226,239'], '8th Dan': ['235,160,114', '255,224,163'], '9th Dan': ['255,175,99', '255,235,170'],
    '10th Dan': ['255,199,108', '255,248,200'], Alpha: ['70,60,180', '220,65,80', '245,225,45'], Beta: ['255,245,180', '255,165,0'],
    Gamma: ['255,0,0', '0,60,255', '0,255,90'], Delta: ['95,60,125', '215,130,50'], Epsilon: ['215,45,95', '30,80,150', '245,240,215'],
    Zeta: ['240,130,105', '130,190,225'], Eta: ['145,0,0', '200,80,70'], Theta: ['105,5,5', '170,65,55'], Iota: ['75,10,10', '145,50,50'],
    Kappa: ['125,125,125', '190,190,200'],
  };
  const SYM = { Alpha: 'α', Beta: 'β', Gamma: 'γ', Delta: 'δ', Epsilon: 'ε', Zeta: 'ζ', Eta: 'η', Theta: 'θ', Iota: 'ι', Kappa: 'κ' };
  // 7K, as in the overlay (PALETTES_7K)
  const PAL7 = {
    '0th Dan': ['142,147,156', '195,200,209'], '1st Dan': ['127,154,184', '180,203,228'], '2nd Dan': ['95,159,202', '157,210,242'], '3rd Dan': ['72,169,184', '143,224,234'],
    '4th Dan': ['79,176,138', '148,230,196'], '5th Dan': ['95,178,90', '165,232,157'], '6th Dan': ['148,184,63', '211,238,133'], '7th Dan': ['211,178,58', '255,229,136'],
    '8th Dan': ['221,143,53', '255,198,135'], '9th Dan': ['220,100,64', '255,171,143'], '10th Dan': ['207,63,76', '255,150,160'], Gamma: ['111,99,220', '184,176,255'],
    Azimuth: ['154,79,208', '219,169,255'], Zenith: ['197,70,168', '255,159,228'], Aphelion: ['184,188,193', '242,244,245'], Stellium: ['127,178,255', '229,139,255', '255,141,122'], 'Beyond Stellium': ['127,178,255', '229,139,255', '255,141,122'], Aeternium: ['143,111,255', '204,148,255', '200,192,255'],
  };
  const medal = dan => `../images/7k/k7-${dan.includes('Dan') ? parseInt(dan) : 11 + ['Gamma', 'Azimuth', 'Zenith', 'Aphelion', 'Stellium', 'Aeternium'].findIndex(n => dan.includes(n))}.webp`;
  const APP = [
    { n: 16, name: 'Kaleido', src: 'app/ui-16/index.html', L: [['full', 255, 480, 'Complete'], ['dan', 255, 417, 'With the dan'], ['icon', 255, 315, 'Only the picture'], ['words', 255, 204, 'Only words']] },
    { n: 14, name: 'Course', src: 'app/ui-14/index.html', L: [['expanded', 572, 320, 'Expanded'], ['collapsed', 572, 188, 'Compact']] },
    { n: 13, name: 'Pulse', src: 'app/ui-13/index.html', L: [['expanded', 540, 340, 'Expanded'], ['collapsed', 540, 176, 'Compact']] },
    { n: 15, name: 'Josh type shit v2', src: 'app/ui-15/index.html', L: [['default', 640, 360, 'Full']] },
  ];
  const MOD = ['--', '-', '', '+', '++'], SUB = ['Low', 'Mid-Low', 'Mid', 'Mid-High', 'High'];
  const rgb = s => `rgb(${s})`, nums = s => s.split(',').map(Number);
  const lum = k => { const [r, g, b] = nums(k).map(c => (c /= 255) <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const clock = ms => { const s = Math.floor(Math.max(0, ms) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const STAR = [[0, 170, 170, 170], [.9, 75, 179, 253], [2, 79, 255, 213], [3, 211, 245, 87], [4, 253, 162, 101], [5, 249, 77, 121], [6, 182, 76, 193], [7, 86, 84, 202], [8, 20, 17, 125], [9, 0, 0, 0]];
  const starBg = sr => {
    if (sr >= 9) return '0,0,0';
    let i = 0; while (i < STAR.length - 2 && sr > STAR[i + 1][0]) i++;
    const [p, q] = [STAR[i], STAR[i + 1]], t = (sr - p[0]) / (q[0] - p[0]);
    return [1, 2, 3].map(k => Math.round(p[k] + t * (q[k] - p[k]))).join();
  };
  const starTxt = sr => sr < 6.5 ? '#000000' : sr < 9 ? '#ffd966' : sr < 10 ? '#f6f05c' : sr < 11 ? '#ff7a69' : sr < 12 ? '#e74a95' : '#6563de';

  /* The picture behind a map. The real ones belong to their songs, so each map gets a night of its own, in the colours of its dan */
  const nights = new Map();
  // Painted in a worker: the page never waits for it
  const painter = async e => {
    const { id, name, pal } = e.data;
    const w = 960, h = 540, cv = new OffscreenCanvas(w, h), c = cv.getContext('2d', { willReadFrequently: true }), cols = pal.map(p => p.split(',').map(Number)), hot = cols.reduce((a, b) => b[0] + b[1] + b[2] > a[0] + a[1] + a[2] ? b : a), far = cols[0];
    let r = 7; for (const x of name) r = (r * 31 + x.charCodeAt(0)) % 2147483646 + 1; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
    const mix = (a, b, k) => `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * k)).join()})`, deep = [7, 10, 24], y0 = h * (.5 + rnd() * .1), x0 = w * (.25 + rnd() * .5);
    const sky = c.createLinearGradient(0, 0, 0, y0 + 60); sky.addColorStop(0, mix(deep, far, .12)); sky.addColorStop(.62, mix(deep, far, .42)); sky.addColorStop(1, mix(deep, hot, .62)); c.fillStyle = sky; c.fillRect(0, 0, w, h);
    const sun = c.createRadialGradient(x0, y0, 0, x0, y0, w * .42); sun.addColorStop(0, `rgba(${hot},.75)`); sun.addColorStop(1, `rgba(${hot},0)`); c.fillStyle = sun; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { c.globalAlpha = .1 + rnd() * .5; const q = 1 + rnd() * 1.6, x = rnd() * w, y = rnd() ** 1.5 * y0 * .8; c.beginPath(); c.moveTo(x, y - q); c.lineTo(x + q, y); c.lineTo(x, y + q); c.lineTo(x - q, y); c.fill(); } c.globalAlpha = 1;
    for (let l = 0; l < 4; l++) {
      const a = [1, 2, 3].map(() => [rnd() * 6.3, .002 + rnd() * .006 * (l + 1) * .6, (34 - l * 3) * (.4 + rnd())]), top = x => y0 + l * 56 - 22 + a.reduce((q, [p, f, m]) => q + Math.sin(x * f * 2 + p) * m, 0);
      c.fillStyle = mix(deep, l % 2 ? hot : far, .3 - l * .08); c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 8) c.lineTo(x, top(x)); c.lineTo(w, h); c.fill();
      for (let x = 6; x < w; x += 12) for (let k = 0; k < 7; k++) { const q = 4.2 - k * .55, y = top(x) + 6 + k * 12; c.globalAlpha = (.7 - k * .1) * (1 - l * .16); c.fillStyle = mix(hot, far, k / 6); c.beginPath(); c.moveTo(x, y - q); c.lineTo(x + q, y); c.lineTo(x, y + q); c.lineTo(x - q, y); c.fill(); } c.globalAlpha = 1;
    }
    const b = await cv.convertToBlob({ type: 'image/jpeg', quality: .86 }); postMessage({ id, url: new FileReaderSync().readAsDataURL(b) });
  };
  let hand = null; const asked = new Map();
  function night(name, pal) {
    const key = name + pal; if (nights.has(key)) return nights.get(key);
    const url = new Promise(ok => {
      try { if (!hand) { hand = new Worker(URL.createObjectURL(new Blob([`onmessage = ${painter}`], { type: 'text/javascript' }))); hand.onmessage = ({ data: d }) => { asked.get(d.id)?.(d.url); asked.delete(d.id); }; hand.onerror = () => { asked.forEach(f => f('')); asked.clear(); }; } } catch { return ok(''); }
      asked.set(key, ok); hand.postMessage({ id: key, name, pal });
    });
    if (nights.size > 8) nights.delete(nights.keys().next().value); nights.set(key, url); return url;
  }

  // which: the skins to show, by number.  The four of the app are the ones that can show a 7K map (d.k7)
  function mount(stage, calm, which) {
    const S = [...APP, ...(window.DAN_SKINS || [])].filter(s => !which || which.includes(s.n));
    let cur = -1, lay = 0, D = null, frame = null, doc = null, on = false, raf = 0, song = 0, last = 0, ni = 0, shown = 0;
    let late = false, bars = [], energy = new Float32Array(12), graph = null, tri = null, textAt = 0;
    const $ = id => doc && doc.getElementById(id);
    const all = q => doc ? [...doc.querySelectorAll(q)] : [];
    const put = (id, t) => { const e = $(id); if (e) e.textContent = t; };
    const anims = {};
    // Numbers roll to their value with the overlay's own easing
    function roll(key, from, to, ms, fn) {
      cancelAnimationFrame(anims[key]);
      if (calm() || !on) { fn(to); return; }
      let t0 = 0; const d = doc;
      const f = t => { if (d !== doc) return; t0 ||= t; const p = Math.min(1, (t - t0) / ms); fn(p === 1 ? to : from + (to - from) * (1 - 2 ** (-10 * p))); if (p < 1) anims[key] = requestAnimationFrame(f); };
      anims[key] = requestAnimationFrame(f);
    }

    function size() {
      if (!frame) return;
      const s = S[cur], [, w, h] = s.L[lay], g = getComputedStyle(stage), W = stage.clientWidth - parseFloat(g.paddingLeft) - parseFloat(g.paddingRight), cap = innerWidth <= 720 ? 420 : Math.min(470, Math.max(340, innerHeight * .56));
      const k = Math.min(innerWidth <= 720 ? 1.2 : s.src ? 1.5 : 1.34, W / w, cap / h);
      frame.style.cssText = s.n > 14 ? `width:${Math.floor(w * k)}px;height:${Math.ceil(h * k)}px` : `width:${w}px;height:${h}px;transform:scale(${k})`; // these two fill whatever they are given
      tell({ zoom: s.n > 14 ? 1 : k });
      frame.parentElement.style.cssText = `width:${Math.floor(w * k)}px;height:${Math.ceil(h * k)}px`;
    }

    // The new skins are pages of their own, and are told things
    let own = false; const tell = m => { if (own) frame.contentWindow.postMessage(m, '*'); };
    addEventListener('message', e => {
      if (!frame || e.source !== frame.contentWindow || e.data?.skin !== 'ready') return;
      if (S[cur].n === 16) try { frame.contentDocument.querySelector('.kl').style.background = 'none'; } catch { /* opened from a folder, a page cannot reach into its frames */ }
      own = true; tell({ calm: calm(), open: S[cur].L[lay][0] === 'expanded', form: S[cur].n === 16 ? S[cur].L[lay][0] : '' }); size(); send(true); tell({ run: on && !calm() });
    });
    let sent = 0;
    async function send(now) {
      if (!own || !D) return;
      const my = ++sent, colours = (D.k7 ? PAL7 : PAL)[D.dan], picture = await night(D.t, colours); if (my !== sent || !own) return;
      const id = `${D.t}|${D.v}`, c = ((D.k7 ? window.DAN_CHARTS_7K : window.DAN_CHARTS) || {})[id];
      tell({ map: {
        md5: id, title: D.t, artist: D.a, diff: D.v, rate: D.rate, now: now && calm(), picture,
        msd: D.k7 ? '--.--' : D.msd.toFixed(2), sr: D.sr.toFixed(2), bpm: Math.round(D.bpm), len: clock(D.len),
        course: c ? { md5: id, available: true, marathon: false, step_ms: c.s, nps: c.n.match(/../g).map(x => parseInt(x, 36)), first_ms: c.a, last_ms: c.z, stages: [{ start: c.a, end: c.z }], breaks: c.b, timing: c.g, kiai: c.k, drops: c.d } : { md5: id, available: false, timing: [], nps: [], step_ms: 100, first_ms: 0, last_ms: D.len * D.rate },
        dan: { category: D.k7 ? '7K MANIA' : 'REFORM 4K', danTitle: D.dan.toUpperCase(), symbol: D.k7 ? '★' : SYM[D.dan] || D.dan.split(' ')[0], emblem: D.k7 ? medal(D.dan) : '', dp: D.dp, tierCount: D.sub + 1, tierName: SUB[D.sub], palette: colours.map(rgb), reformLabel: D.k7 ? '' : D.dan,
          chartType: D.y || c?.y || '', mod: D.rate === 1 ? '' : `${D.rate > 1 ? 'DT' : 'HT'} ${D.rate}×` },
      } });
    }

    function show(i, l = 0) {
      cur = i; lay = l; doc = null; graph = tri = null; bars = [];
      const s = S[i], box = document.createElement('div'); box.className = 'sk-box';
      frame = document.createElement('iframe');
      frame.title = `${s.name} skin`; frame.tabIndex = -1; frame.setAttribute('scrolling', 'no'); frame.setAttribute('aria-hidden', 'true');
      const f = frame; own = false;
      if (s.src) { frame.src = s.src; box.append(frame); stage.replaceChildren(box); size(); return; }
      frame.addEventListener('load', () => { if (f !== frame) return; doc = f.contentDocument; ready(); });
      frame.srcdoc = `<!doctype html><html lang="en" style="zoom:${s.zoom}"><head><meta charset="utf-8"><meta name="color-scheme" content="dark">${s.fonts.map(u => `<link rel="stylesheet" href="${u}">`).join('')}<style>${s.css}html{color-scheme:dark}html,body{background:transparent!important}.off,.off *,.off *::before,.off *::after{animation-play-state:paused!important}@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}</style></head><body>${s.html}</body></html>`;
      box.append(frame); stage.replaceChildren(box); size();
    }

    function ready() {
      const R = doc.documentElement.style;
      for (const [k, v] of Object.entries({ '--cfg-blur': '12px', '--cfg-brightness': '.8235', '--logo-size': '300px', '--logo-size-cel': '222px', '--logo-opacity': '.14', '--dan-scale': '1', '--cfg-bcast-border-thick': '1px', '--cfg-bcast-border-bright': '.75', '--p2-left-width': '220px', '--p2-bar-height': '131px', '--p2-drawer-height': '180px' })) R.setProperty(k, v);
      const panel = $('danPanel'); if (panel && S[cur].n < 4) panel.style.background = '#0b0e15';
      const mv = $('miniViz'); if (mv) for (let i = 0; i < 12; i++) { const b = doc.createElement('div'); b.className = 'viz-bar'; mv.append(b); bars.push(b); }
      doc.documentElement.classList.toggle('off', !on);
      layout(); shown = D ? D.dp : 0;
      if (D) paint(true);
      const cv = $('bg-canvas'); if (cv) triangles(cv);
      doc.fonts?.ready.then(marquees);
      go();
    }

    function layout() {
      const s = S[cur], k = s.L[lay][0], n = s.n, o = $('overlay'), p = $('danPanel');
      if (s.src) { tell({ open: k === 'expanded', form: n === 16 ? k : '' }); size(); return; }
      const open = k === 'expanded';
      if (n >= 4 && n <= 6 || n === 8) (p || o).classList.toggle('is-expanded', open), o.classList.toggle('expanded', open);
      else if (n >= 10) all('.proposal-hud').forEach(e => e.classList.toggle('expanded', open));
      else if (n === 9) { o.className = o.className.replace(/\b(view|layout)-\w+/g, '').trim(); o.classList.add({ complete: 'view-full', simplified: 'view-compact', compact: 'view-symbol' }[k], 'layout-' + k); }
      else if (p) { p.classList.remove('layout-simplified', 'layout-compact'); if (k !== 'complete' && k !== 'default') p.classList.add('layout-' + k); }
      size();
      setTimeout(() => { if (doc) { marquees(); if (S[cur].n === 3) plot(); } }, 60);
    }

    function marquees() {
      for (const pre of ['mapTitle', 'skinMapTitle']) {
        const w = $(pre + 'Wrap'), t = $(pre + 'Track'), a = $(pre), g = $(pre + 'Ghost');
        if (!w || !t || !a || !g) continue;
        w.classList.remove('has-marquee'); t.classList.remove('is-marquee');
        if (!w.clientWidth || a.scrollWidth <= w.clientWidth + 6 || calm()) continue;
        const shift = a.scrollWidth + 40;
        t.style.setProperty('--title-shift', shift + 'px'); t.style.setProperty('--title-duration', Math.max(10, shift / 38).toFixed(2) + 's');
        t.classList.add('is-marquee'); w.classList.add('has-marquee');
      }
    }
    const retitle = t => { for (const id of ['mapTitle', 'mapTitleGhost', 'skinMapTitle', 'skinMapTitleGhost']) put(id, t); marquees(); };

    // One difficulty number per skin here: the optional second one stays hidden
    function second() { for (const id of ['danSecondaryMetric', 'danSecondaryMetricGhost', 'danSecDot']) { const e = $(id); if (e) e.style.display = 'none'; } }
    const family = () => {
      const y = (window.DAN_CHARTS || {})[`${D.t}|${D.v}`]?.y || '';
      return { text: y, fam: y.split('/')[0], first: y };
    };

    /* Skins 1 to 6 share one painter, as in overlay.js */
    function six(n) {
      const pal = PAL[D.dan], R = doc.documentElement.style, p = pal[0], last = pal[pal.length - 1];
      const s = n > 3 && pal.length > 2 ? pal[1] : last, mid = pal[Math.floor(pal.length / 2)], grad = pal.map(rgb);
      const set = { '--dan-gradient': `linear-gradient(90deg, ${grad.join()})`, '--dan-gradient-anim': `linear-gradient(90deg, ${[...grad, ...grad, grad[0]].join()})`, '--line-color': rgb(mid), '--dan-primary': rgb(p), '--dan-secondary': rgb(s), '--dan-primary-raw': p, '--dan-secondary-raw': s, '--dan-glow': `rgba(${p},.45)`, '--dan-border': `rgba(${p},.35)`, '--dan-bg-tint': `rgba(${p},.08)`, '--dan-solid': rgb(nums(mid).map(c => Math.min(255, Math.round(c * 1.3))).join()) };
      for (const k in set) R.setProperty(k, set[k]);
      $('overlay').classList.toggle('dan-dark', (lum(p) + lum(s)) / 2 < .18);
      const s1 = $('p1-stop-1'), s2 = $('p1-stop-2'); if (s1) { s1.setAttribute('stop-color', rgb(p)); s2.setAttribute('stop-color', rgb(s)); }
      const bar = lum(p) < .15 ? pal.reduce((a, b) => lum(b) > lum(a) ? b : a) : p;
      for (const q of ['.p1-bar', '.p2-sbar', '.p3-sbar']) all(q).forEach((b, i) => { b.style.backgroundColor = i <= D.sub ? rgb(bar) : 'rgba(255,255,255,.08)'; b.style.boxShadow = i <= D.sub ? `0 0 15px rgba(${bar},.8)` : 'none'; });
      const left = doc.querySelector('.left-panel'); if (left) left.style.background = `linear-gradient(135deg, ${rgb(p)}, ${rgb(s)})`;
      const panel = $('danPanel'); panel.classList.remove('revealing'); void panel.offsetWidth; panel.classList.add('revealing');
      put('danName', D.dan); put('danSub', SUB[D.sub]);
      const f = family(), cf = $('chartFamily'); if (cf) { cf.textContent = f.text; cf.dataset.family = f.fam; }
      put('danMetrics', D.msd.toFixed(2));
      all('[data-mirror="danMetrics"]').forEach(e => { e.textContent = D.msd.toFixed(2); });
      const g = $('danGreekBg'); if (g) { const l = D.tier > 10; g.style.opacity = l ? '' : '0'; if (l) g.src = `images/dan/${D.dan.toLowerCase()}.webp`; else g.removeAttribute('src'); }
      const dec = $('danDpDec'), frac = Math.min(1, Math.max(0, D.dp - D.tier));
      const row = $('danDpRow'); if (row) row.style.display = '';
      roll('dp', shown, D.dp, 600, v => { const t = v.toFixed(2); if (dec) { put('danDpValue', t.split('.')[0]); dec.textContent = '.' + t.split('.')[1]; } else put('danDpValue', t); });
      const fill = $('intensityFill'), th = $('intensityThumb');
      if (fill && fill.tagName.toLowerCase() === 'circle') { fill.style.filter = `drop-shadow(0 0 15px rgba(${p},.8))`; fill.style.strokeDashoffset = 816.8 * (1 - frac); }
      else if (fill) fill.style.width = frac * 100 + '%';
      if (th) th.style.left = frac * 100 + '%';
      put('mapArtist', 'Mapped by ' + D.m);
      const bpm = Math.round(D.bpm) + ' BPM', od = 'OD ' + D.od.toFixed(1), sr = D.sr.toFixed(2) + '★';
      put('mapBpm', n > 3 ? Math.round(D.bpm) : bpm); put('mapOd', od); put('mapSr', sr);
      for (const [k, v] of [['mapSr', sr], ['mapBpm', bpm], ['mapOd', od]]) all(`[data-mirror="${k}"]`).forEach(e => { e.textContent = v; });
      const mb = $('modBadge'); if (mb) { mb.textContent = D.rate === 1 ? '' : D.rate + 'x'; mb.style.display = D.rate === 1 ? 'none' : ''; }
      retitle(`${D.a ? D.a + ' — ' : ''}${D.t} [${D.v}]`);
      if (n === 3) plot();
    }

    const seven = () => {
      const R = doc.documentElement.style, bg = rgb(starBg(D.sr)), tx = starTxt(D.sr);
      R.setProperty('--star-bg', bg); R.setProperty('--star-text', tx); R.setProperty('--star-accent', D.sr >= 8 ? tx : bg);
      const was = parseFloat($('ui-sr-num').textContent) || 0;
      roll('sr', was, D.sr, 800, v => put('ui-sr-num', v.toFixed(2)));
      ['jbar', 'pbar', 'xbar', 'abar'].forEach((k, i) => roll(k, parseFloat($('val-' + k).textContent) || 0, D.j[i], 800, v => { put('val-' + k, v.toFixed(1)); $('fill-' + k).style.width = Math.min(100, v) + '%'; }));
      put('danMetrics', D.msd.toFixed(2)); put('ui-skillset', family().text); put('ui-status', 'READY'); put('msdStatLbl', 'MINACALC MSD'); put('ui-key-mode', 'MANIA 4K');
      retitle(`${D.t} [${D.v}]`);
    };

    const eight = () => {
      const pal = PAL[D.dan].map(rgb), R = doc.documentElement.style, name = D.dan.toUpperCase();
      R.setProperty('--c1', pal[0]); R.setProperty('--c2', pal[pal.length - 1]); R.setProperty('--c-pillar-grad', `linear-gradient(180deg, ${[...pal, pal[0]].join()})`);
      put('ui-category', 'REFORM 4K'); put('ui-dan-name', name); put('ui-tier', SUB[D.sub].toUpperCase());
      $('ui-dan-name').style.cssText = name.length >= 9 ? 'font-size:31px;letter-spacing:1.5px' : '';
      $('ui-pills').replaceChildren(...[0, 1, 2, 3, 4].map(i => {
        const e = doc.createElement('div'), act = i <= D.sub; e.className = 'pill' + (act ? ' active' : '');
        if (act) { const t = D.sub ? i / D.sub : 1, c = pal[Math.min(pal.length - 1, Math.floor(t * (pal.length - 1)))]; e.style.cssText = `background-color:${c};opacity:${(.5 + t * .5).toFixed(2)};box-shadow:0 0 ${Math.round(3 + t * 9)}px ${c}`; }
        return e;
      }));
      roll('dp', shown, D.dp, 800, v => { const [a, b] = v.toFixed(2).split('.'); put('ui-dp-int', a); put('ui-dp-dec', '.' + b); });
      put('danMetrics', D.msd.toFixed(2)); put('ui-sr', D.sr.toFixed(2) + '★'); put('ui-bpm', Math.round(D.bpm));
      retitle(`${D.t} [${D.v}]`);
    };

    const nine = () => {
      const pal = PAL[D.dan], c = { Alpha: 1, Beta: 1, Gamma: 1, Delta: 1, Zeta: 1, Theta: 1, Iota: 1 }[D.dan] || 0, greek = SYM[D.dan];
      doc.documentElement.style.setProperty('--dan-color', rgb(pal[c]));
      put('ui-symbol', (greek || D.dan.split(' ')[0].toUpperCase()) + MOD[D.sub]); put('ui-dan-name', greek ? D.dan.toUpperCase() : 'DAN'); put('ui-tier-tag', SUB[D.sub].toUpperCase());
      put('danMetrics', D.msd.toFixed(2));
      const h = $('hud-main'); if (h) { h.classList.remove('glitch'); void h.offsetWidth; h.classList.add('glitch'); }
      retitle(`${D.t} [${D.v}]`);
    };

    function flap(el, text) {
      if (calm() || !on) { el.textContent = text; return; }
      const ch = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/_'; let k = 0; const d = doc;
      const t = setInterval(() => { if (d !== doc) return clearInterval(t); el.textContent = [...text].map((c, i) => i < k ? c : ch[Math.random() * ch.length | 0]).join(''); if ((k += 1.6) >= text.length) { clearInterval(t); el.textContent = text; } }, 28);
    }
    function last3(n) {
      const hud = doc.querySelector('.proposal-hud');
      hud.classList.remove('map-transition'); void hud.offsetWidth; hud.classList.add('map-transition');
      setTimeout(() => hud.classList.remove('map-transition'), 650);
      const apply = () => {
        if (!doc) return;
        const pal = PAL[D.dan], R = doc.documentElement.style, [r, g, b] = nums(pal[0]), bg = rgb(starBg(D.sr));
        for (const [k, v] of Object.entries({ '--c1': pal[0], '--c2': pal[1] || pal[0], '--c3': pal[2] || pal[1] || pal[0], '--contrast-on-c1': (.299 * r + .587 * g + .114 * b) / 255 > .62 ? '#08090d' : '#ffffff', '--sr-bg': bg, '--sr-txt': starTxt(D.sr), '--sr-accent': bg, '--dec-prog': (D.dp - D.tier).toFixed(3), '--tier-pct': String((D.sub + 1) * 20) })) R.setProperty(k, v);
        const a1 = $('svg-stop-1'); if (a1) { a1.setAttribute('stop-color', rgb(pal[0])); $('svg-stop-2').setAttribute('stop-color', rgb(pal[1] || pal[0])); }
        const name = D.dan.toUpperCase(), sym = (SYM[D.dan] || D.dan.split(' ')[0].toUpperCase()) + MOD[D.sub], el = $('ui-dan-name');
        if (n === 11) flap(el, name); else el.textContent = name;
        const se = $('ui-symbol'); se.textContent = sym;
        if (n === 10) { const L = sym.length; se.style.fontSize = (L >= 5 ? 12 : L === 4 ? 14 : L === 3 ? 17 : 20) + 'px'; se.style.letterSpacing = (L >= 5 ? -.6 : L === 4 ? -.4 : L === 3 ? -.2 : -.5) + 'px'; }
        put('ui-tier', SUB[D.sub].toUpperCase()); put('ui-category', n === 12 ? 'REFORM_4K' : 'REFORM 4K');
        roll('dp', shown, D.dp, 600, v => { const [p, q] = v.toFixed(2).split('.'); put('ui-dp-int', p); put('ui-dp-dec', '.' + q); });
        put('skinMapTitle', `${D.a ? D.a + ' — ' : ''}${D.t} [${D.v}]`); put('ui-skillset', family().first);
        put('danMetrics', D.msd.toFixed(2)); put('ui-sr', D.sr.toFixed(2) + '★'); put('ui-sr-stat', D.sr.toFixed(2) + '★'); put('ui-bpm', Math.round(D.bpm)); put('ui-len', clock(D.len));
        all('#p4-leds .p4-led').forEach((e, i) => { e.className = 'p4-led' + (i <= D.sub ? ' active ' + (i < 2 ? 'g' : i < 4 ? 'y' : 'r') : ''); });
        all('#p5-bars .p5-bbar').forEach((e, i) => e.classList.toggle('active', i <= D.sub));
        for (const [k, v] of [['j', 'jumpstream'], ['p', 'handstream'], ['x', 'stream'], ['a', 'stamina']]) { const e = $('jpxa-' + k); if (e) e.style.width = Math.min(95, Math.max(15, Math.round(D.sk[v] * 3.5))) + '%'; }
      };
      if (n === 12) setTimeout(apply, 60); else apply();
    }

    function paint(first) {
      if (!doc || !D) return;
      const n = S[cur].n;
      if (first) shown = calm() ? D.dp : Math.max(0, D.dp - 1.4);
      if (n <= 6) six(n); else if (n === 7) seven(); else if (n === 8) eight(); else if (n === 9) nine(); else last3(n);
      second(); shown = D.dp; ni = 0; tick(0, true);
    }

    /* Graph skin: density curve with the part already played lit up */
    function plot() {
      const c = $('densityGraph'); if (!c || !D) return;
      const r = Math.min(2, devicePixelRatio || 1) * (frame ? 1.3 : 1), w = Math.round(c.clientWidth * r), h = Math.round(c.clientHeight * r);
      if (!w || !h) return;
      c.width = w; c.height = h;
      graph = { c: c.getContext('2d'), w, h, r, p: PAL[D.dan][0], pts: D.g.map((v, i) => [4 + i / (D.g.length - 1) * (w - 8), h - 2 - v / 255 * (h - 4)]), x: -1 };
      tick(0, true);
    }
    function density(frac) {
      const { c, w, h, r, p, pts } = graph, x = Math.round(pts[0][0] + frac * (pts[pts.length - 1][0] - pts[0][0]));
      if (x === graph.x) return; graph.x = x;
      const line = () => { c.beginPath(); pts.forEach(([a, b], i) => i ? c.lineTo(a, b) : c.moveTo(a, b)); };
      const area = () => { c.beginPath(); c.moveTo(pts[0][0], h - 2); pts.forEach(([a, b]) => c.lineTo(a, b)); c.lineTo(pts[pts.length - 1][0], h - 2); c.closePath(); };
      c.clearRect(0, 0, w, h);
      c.fillStyle = `rgba(${p},.05)`; area(); c.fill(); c.strokeStyle = `rgba(${p},.18)`; c.lineWidth = 1.5 * r; line(); c.stroke();
      c.save(); c.beginPath(); c.rect(0, 0, x, h); c.clip();
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, `rgba(${p},.55)`); g.addColorStop(1, `rgba(${p},.04)`);
      c.fillStyle = g; area(); c.fill(); c.strokeStyle = `rgba(${p},.8)`; c.lineWidth = 2 * r; line(); c.stroke(); c.restore();
      c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.5 * r; c.beginPath(); c.moveTo(x, 2); c.lineTo(x, h - 2); c.stroke();
    }

    /* Triangles of Sunny Rebirth and Hero-Dan Lazer */
    function triangles(cv) {
      cv.width = cv.parentElement.clientWidth; cv.height = cv.parentElement.clientHeight;
      tri = { cv, c: cv.getContext('2d'), p: Array.from({ length: 55 }, (_, i) => { const d = Math.random(); return { x: Math.random() * cv.width, y: Math.random() * cv.height, s: d * 28 + 8, v: d * .5 + .08, f: Math.random() * 6.28, d, i }; }) };
      drift(0, 0);
    }
    function drift(now, dt) {
      const { cv, c, p } = tri; if (!D) return;
      const pal = S[cur].n === 7 ? [D.sr >= 8 ? starTxt(D.sr) : rgb(starBg(D.sr))] : PAL[D.dan].map(rgb);
      c.clearRect(0, 0, cv.width, cv.height);
      for (const q of p) {
        q.y -= q.v * dt / 16.7; if (q.y < -q.s) { q.y = cv.height + q.s; q.x = Math.random() * cv.width; }
        const h = q.s * .866, col = pal[q.i % pal.length];
        c.beginPath(); c.moveTo(q.x, q.y - h / 2); c.lineTo(q.x - q.s / 2, q.y + h / 2); c.lineTo(q.x + q.s / 2, q.y + h / 2); c.closePath();
        c.fillStyle = c.strokeStyle = col;
        c.globalAlpha = .06 + q.d * .09; c.fill();
        c.globalAlpha = Math.max(.1, (.28 + Math.sin(now * .002 + q.f) * .15) * (q.d * .8 + .2)); c.lineWidth = q.d > .6 ? 1.5 : 1; c.stroke();
      }
      c.globalAlpha = 1;
    }

    /* One clock for everything that moves with the song */
    function tick(now, force) {
      if (!doc || !D) return;
      const at = (D.at + song) / D.rate, total = D.len;
      if (force || now - textAt > 180) {
        textAt = now; const t = `${clock(at)} / ${clock(total)}`;
        put('mapDuration', t); if (S[cur].n === 8) put('ui-len', t);
        const bar = $('drainBar'); if (bar) bar.style.width = Math.min(100, at / total * 100).toFixed(2) + '%';
      }
      if (graph) density(Math.min(1, at / total));
    }
    function loop(now) {
      raf = 0; if (!on || !doc) return;
      const dt = Math.min(60, now - (last || now)); last = now;
      song += dt * (D ? D.rate : 1);
      if (song > D.span) { song = 0; ni = 0; }
      while (ni < D.notes.length && D.notes[ni].t <= song) { const n = D.notes[ni++]; for (let k = 0; k < 3; k++) energy[n.l * 3 + k] = Math.min(1, energy[n.l * 3 + k] + .5 + Math.random() * .4); }
      if (bars.length) bars.forEach((b, i) => { energy[i] *= Math.exp(-dt / 150); b.style.height = Math.round(2 + energy[i] * 10) + 'px'; });
      if (tri) drift(now, dt);
      tick(now);
      raf = requestAnimationFrame(loop);
    }
    function go() { if (on && doc && D && !raf && !calm()) { last = 0; raf = requestAnimationFrame(loop); } }

    new ResizeObserver(size).observe(stage);
    return {
      show, names: S.map(s => s.name),
      layout: () => S[cur].L[lay], layouts: () => S[cur].L.length,
      cycle() { if (cur < 0 || S[cur].L.length < 2) return false; lay = (lay + 1) % S[cur].L.length; layout(); return true; },
      feed(d) { D = d; song = 0; ni = 0; if (S[cur]?.src) { if (on) send(calm()); else late = true; return; } if (on || !doc) paint(); else late = true; go(); },
      run(v) {
        on = v;
        if (S[cur]?.src) { if (v && late) { late = false; send(); } tell({ run: v && !calm() }); return; }
        doc?.documentElement.classList.toggle('off', !v);
        if (!v) { cancelAnimationFrame(raf); raf = 0; return; }
        if (late) { late = false; paint(); }
        go();
      },
    };
  }
  return { mount };
})();
