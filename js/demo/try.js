/* Put ISOR to the test. The engine (isor-engine.js and isor-engine.zip) runs in a worker, so the page never freezes and no file leaves the browser.
   try-files.js reads what is dropped, try-player.js plays it; this file puts both on screen and asks the engine. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const { T, SUB, pal, danPal, danPal7, pal7, seven, tierOf, subOf, nameOf, files: F } = window.DAN;
  const PY = 'https://cdn.jsdelivr.net/pyodide/v0.28.3/full/';
  const RATES = Array.from({ length: 17 }, (_, i) => Math.round((.7 + i * .05) * 100) / 100);
  const SKILLS = [['stream', 'Stream'], ['jumpstream', 'Jumpstream'], ['handstream', 'Handstream'], ['stamina', 'Stamina'], ['jackspeed', 'Jackspeed'], ['chordjack', 'Chordjack'], ['technical', 'Technical']];
  const STEPS = ['Downloading Python for the browser', 'Downloading numpy', 'Waking ISOR up'];
  const WHY = { not_mania: 'This is not an osu!mania map.', domain_rejected: 'The engine rejects this map: it is outside what it can read.', no_result: 'The engine gave no result for this map.', empty: 'This chart has no notes.' };
  const KIND = { pack: 'Etterna pack', osupack: 'osu! pack', set: 'osu! mapset', song: 'Etterna song', folder: 'osu! folder' };
  // Above this many charts, the engine only reads what you scroll to
  const EAGER = 120;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const clock = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
  const many = (n, one, more = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : more}`;
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 1080px)');
  const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } } };

  let worker = null, ready = null, up = false, groups = [], maps = [], cur = null, rate = 1, jobs = [], busy = null, taking = 0;
  const say = (text, k) => { $('#say').textContent = text; $('#state').classList.toggle('on', k != null); if (k != null) $('#tk').style.setProperty('--n', k); };
  const back = window.DAN.backdrop(pal(0), []);

  /* ---------- The engine ---------- */
  // 13 MB, only when the first map is dropped, and kept for the next visit
  async function engine(E) {
    const url = `engine/${E.zip}?v=${E.version}`, box = await caches?.open('isor-engine').catch(() => null), kept = await box?.match(url).catch(() => null);
    if (kept) return kept.arrayBuffer();
    const r = await fetch(url); if (!r.ok) throw new Error(url);
    const all = new Uint8Array(E.size), from = r.body.getReader(); let n = 0;
    for (let x; !(x = await from.read()).done;) { if (n + x.value.length > E.size) throw new Error('size'); all.set(x.value, n); n += x.value.length; say(`Downloading the engine, ${Math.round(n / 1e6)} of ${Math.round(E.size / 1e6)} MB`, 1); }
    if (n !== E.size) throw new Error('size');
    if (box) { for (const k of await box.keys()) await box.delete(k); await box.put(url, new Response(all.slice())).catch(() => { /* no room for it */ }); }
    return all.buffer;
  }
  const script = src => new Promise((ok, no) => { const s = el('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(src)); document.head.append(s); });
  function boot() {
    return ready ||= (async () => {
      say(STEPS[0], 1);
      if (!window.ISOR_ENGINE) await script('engine/isor-engine.js?v=24');
      const E = window.ISOR_ENGINE, zip = await engine(E);
      worker = new Worker(URL.createObjectURL(new Blob([E.worker], { type: 'text/javascript' })));
      await new Promise((ok, no) => {
        worker.onerror = e => no(new Error(e.message));
        worker.onmessage = ({ data: d }) => {
          if (d.type === 'step') say(STEPS[d.at], 2 + d.at);
          else if (d.type === 'ready') ok();
          else if (d.type === 'fail' && d.for === 'boot') no(new Error(d.text));
          else if (d.type === 'reading') done(d, d.out);
          else if (d.type === 'fail' && d.for === 'read') done(d, { error: 'no_result' });
        };
        worker.postMessage({ type: 'boot', py: PY, eng: { glue: E.glue, wasm: E.wasm, zip } }, [zip]);
      });
      window.ISOR_ENGINE = { loaded: true, ...E };
      return true;
    })().catch(() => {
      ready = null; worker?.terminate();
      say(location.protocol === 'file:' ? 'A page opened from a file cannot load the engine. Run "python -m http.server" in its folder and open http://localhost:8000/try.html. The preview works without it.'
        : 'The engine could not start. It needs a connection the first time: check it and drop the map again. The preview works without it.');
      return false;
    });
  }

  // One reading at a time; what is on screen goes first, and a rate nobody is looking at any more is skipped
  function want(m, r, first) {
    if (m.r[r] || (busy && busy.m === m && busy.r === r)) return;
    const k = jobs.findIndex(j => j.m === m && j.r === r);
    if (k >= 0) { if (!first) return; jobs.splice(k, 1); }
    jobs[first ? 'unshift' : 'push']({ m, r, first }); next();
  }
  const sent = new Set();
  async function next() {
    if (busy || !up) return;
    jobs = jobs.filter(j => maps.includes(j.m) && (!j.first || (j.m === cur && j.r === rate) || j.r === 1));
    const job = busy = jobs.shift() || null;
    progress();
    if (!job) return;
    const { m, r } = job; m.row?.classList.add('busy');
    if (!sent.has(m.id)) {
      sent.add(m.id);
      try { const data = await (await m.file.blob()).arrayBuffer(); worker.postMessage({ type: 'file', id: m.id, data }, [data]); }
      catch { sent.delete(m.id); done({ id: m.id, index: m.index, rate: r }, { error: 'no_result' }); return; }
    }
    worker.postMessage({ type: 'read', id: m.id, index: m.index, rate: r });
  }
  function progress() {
    const n = maps.filter(m => m.r[1]).length;
    if (busy) say(`Reading ${busy.m.group.kind === 'osupack' ? busy.m.version : busy.m.title}${busy.r === 1 ? '' : ` at ${busy.r}×`}${maps.length > 1 && busy.r === 1 ? ` (${Math.min(n + 1, maps.length)} of ${maps.length})` : ''}`, 5 * n / Math.max(1, maps.length));
    else if (up && maps.length) say(n < maps.length ? `${n} of ${many(maps.length, 'map')} read; the rest are read as you scroll to them.` : maps.length > 1 ? `${many(n, 'map')} read.` : 'Read.', 5);
  }
  function done(d, out) {
    const m = busy && busy.m.id === d.id && busy.m.index === d.index ? busy.m : null; busy = null;
    if (m && maps.includes(m)) { m.r[d.rate] = out; m.row?.classList.remove('busy'); if (d.rate === 1) { row(m); if (cur && m.group === cur.group) dots(); } if (m === cur && (d.rate === rate || out.error)) show(); }
    next();
  }

  /* ---------- Files ---------- */
  async function take(source) {
    const me = ++taking;
    let list, L;
    try { say('Looking inside'); list = await source; } catch { say('The browser did not let this page open it. Use "Choose a folder" instead.'); return; }
    try { L = await F.library(list, t => me === taking && say(t)); } catch { say('Something in there could not be read.'); return; }
    if (me !== taking) return;
    if (!L.groups.length) { say(L.lost.length ? `${L.lost[0]} could not be opened.` : 'There are no 4K .sm or .ssc charts, nor .osu maps, in there.'); return; }
    const first = !groups.length, fresh = L.groups.flatMap(g => g.charts);
    groups.push(...L.groups); maps = groups.flatMap(g => g.charts);
    for (const m of fresh) if (!m.count) m.r[1] = { error: 'empty' }; else if (m.kind === 'osu' && !m.mania) m.r[1] = { error: 'not_mania' };
    document.body.classList.add('has');
    $('#deck').hidden = $('#acts').hidden = false;
    wheel();
    pick(fresh.find(m => !m.r[1]) || fresh[0]);
    if (first) requestAnimationFrame(() => scrollTo({ top: Math.max(0, scrollY + $('#deck').getBoundingClientRect().top - ($('.top').offsetHeight || 72) - 12), behavior: 'instant' }));
    if (!up) { if (!await boot()) return; up = true; }
    if (maps.length <= EAGER) for (const m of fresh) if (!m.r[1]) want(m, 1);
    if (!busy) next();
    if (L.cut) say(`Too many maps: the first 600 were taken, ${L.cut} were left out.`);
  }
  function clear() {
    ++taking; groups = []; maps = []; jobs = []; cur = packed = null; play.clear();
    document.body.classList.remove('has');
    for (const id of ['deck', 'acts', 'more', 'meta', 'pack']) $('#' + id).hidden = true;
    $('#list').replaceChildren(); $('#find').value = ''; pictures(null); tint(0);
    say('Cleared.'); $('#dir').focus({ preventScroll: true });
  }

  /* ---------- The wheel ---------- */
  let order = 'file';
  const thumbs = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const x = e.target._; thumbs.unobserve(e.target);
    if (x.art) thumb(x.art, x.cv);
    if (x.m && maps.length > EAGER && !x.m.r[1]) want(x.m, 1);
  }), { root: $('#list'), rootMargin: '160px' });
  async function thumb(f, cv) {
    try {
      const b = await createImageBitmap(await F.typed(f)), k = Math.max(360 / b.width, 141 / b.height); cv.width = 360; cv.height = 141;
      const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, (360 - b.width * k) / 2, (141 - b.height * k) / 2, b.width * k, b.height * k); b.close(); cv.classList.add('on');
    } catch { /* not an image the browser knows */ }
  }
  function wheel() {
    const q = $('#find').value.trim().toLowerCase(), out = [];
    thumbs.disconnect();
    const hit = m => !q || [m.title, m.subtitle, m.artist, m.mapper, m.version].some(s => s && s.toLowerCase().includes(q));
    const head = (cls, t, s, art) => { const li = el('li', cls); if (art) { const cv = el('canvas', 'w-a'); li.append(cv); li._ = { art, cv }; thumbs.observe(li); } li.append(el('b', '', t)); if (s) li.append(el('small', '', s)); return li; };
    const make = (m, sub) => {
      const li = el('li', sub ? 'w-c' : ''), b = el('button'); b.type = 'button'; li._ = { m };
      if (!sub && m.song.art) { const cv = el('canvas', 'w-a'); b.append(cv); li._.art = m.song.art; li._.cv = cv; }
      m.row = li; m.ico = el('span', 'w-i', ''); m.num = el('em', '', '');
      const tx = el('span', 'w-x'), pk = m.group.kind === 'osupack' && m.title === m.group.name;
      tx.append(el('b', '', sub || pk ? m.version || m.title : m.title), el('small', '', sub ? `by ${m.mapper || 'unknown'}` : pk ? m.artist : [m.artist, m.version].filter(Boolean).join(', ')));
      b.append(tx, m.num, m.ico); b.setAttribute('aria-pressed', m === cur);
      b.addEventListener('click', () => { pick(m, true); if (narrow.matches) $('#stage').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' }); });
      li.append(b); thumbs.observe(li); row(m); return li;
    };
    for (const m of maps) m.row = null;
    if (order === 'dan') out.push(...maps.filter(hit).sort((a, b) => (b.r[1]?.dp ?? -1) - (a.r[1]?.dp ?? -1)).map(m => make(m)));
    else for (const g of groups) {
      const songs = g.songs.map(s => [s, s.charts.filter(hit)]).filter(x => x[1].length);
      if (!songs.length) continue;
      if (groups.length > 1) out.push(head('w-g', g.name, KIND[g.kind]));
      for (const [s, cs] of songs) if (s.charts.length > 1) out.push(head('w-s', s.title, s.artist, s.art), ...cs.map(m => make(m, true))); else out.push(make(cs[0]));
    }
    if (!out.length) out.push(el('li', 'w-0', 'No map matches that.'));
    $('#list').replaceChildren(...out);
    $('#wheel-h').hidden = maps.length < 6; $('#deck').classList.toggle('solo', maps.length < 2);
  }
  function row(m) {
    const o = m.r[1]; if (!m.row || !o) return;
    if (o.error) { m.num.textContent = o.error === 'empty' ? 'no notes' : 'not read'; m.row.classList.add('off'); return; }
    const t = tierOf(o.dp);
    if (o.name) m.ico.textContent = m.keys + 'K';
    else if (t > 10) { const i = el('img'); i.src = `images/dan/${T[t].n.toLowerCase()}.webp`; i.alt = T[t].n; i.width = i.height = 34; m.ico.replaceChildren(i); } else m.ico.textContent = t;
    m.num.textContent = o.dp.toFixed(2);
  }

  /* ---------- What was loaded: a pack, a mapset or one map ---------- */
  let packed = null, packUrl = '';
  function pack(g) {
    if (packed !== g) {
      packed = g;
      const img = $('#pack-b'), cv = $('#pack-c'), one = g.songs.length === 1, who = [...new Set(g.charts.map(c => c.mapper).filter(Boolean))];
      $('#pack').hidden = false;
      $('#pack-k').textContent = KIND[g.kind]; $('#pack-n').textContent = g.name; $('#pack-n').classList.toggle('long', g.name.length > 24);
      $('#pack-s').textContent = [one ? many(g.charts.length, 'difficulty', 'difficulties') : many(g.songs.length, 'song'), one || g.charts.length === g.songs.length ? '' : many(g.charts.length, 'chart'), who.length ? `by ${who.slice(0, 3).join(', ')}${who.length > 3 ? ` and ${who.length - 3} more` : ''}` : ''].filter(Boolean).join(', ');
      img.hidden = cv.hidden = true;
      if (packUrl) { URL.revokeObjectURL(packUrl); packUrl = ''; }
      if (g.banner) F.typed(g.banner).then(b => { if (packed === g) { img.src = packUrl = URL.createObjectURL(b); img.hidden = false; } }, () => { });
      // osu! has no pack banner: its maps' backgrounds, cut in slices
      else if (!one) slices(g, cv);
    }
    dots();
  }
  async function slices(g, cv) {
    const arts = [...new Set(g.songs.map(s => s.art).filter(Boolean))], N = Math.min(6, arts.length), W = 720, H = 282, w = W / N, k2 = 22;
    if (!N) return;
    cv.width = W; cv.height = H; const c = cv.getContext('2d');
    for (let i = 0; i < N; i++) {
      try {
        const b = await createImageBitmap(await F.typed(arts[Math.floor(i * arts.length / N)])); if (packed !== g) return b.close();
        const l = i ? i * w + 2 : -99, r = i < N - 1 ? (i + 1) * w - 2 : W + 99, k = Math.max((w + k2 * 2) / b.width, H / b.height);
        c.save(); c.beginPath(); c.moveTo(l + k2, 0); c.lineTo(r + k2, 0); c.lineTo(r - k2, H); c.lineTo(l - k2, H); c.clip();
        c.drawImage(b, (i + .5) * w - b.width * k / 2, (H - b.height * k) / 2, b.width * k, b.height * k); c.restore(); b.close();
      } catch { /* skip it */ }
    }
    if (packed === g) cv.hidden = false;
  }
  function dots() {
    const g = packed; if (!g) return;
    const L = g.charts.filter(m => m.r[1] && !m.r[1].error && !m.r[1].name), box = $('#dots');
    box.hidden = g.charts.length < 4 || L.length < 2; if (box.hidden) return;
    const ds = L.map(m => m.r[1].dp), lo = Math.max(1, Math.floor(Math.min(...ds))), hi = Math.max(lo + 1, Math.floor(Math.max(...ds)) + 1), bins = {}, cols = 46;
    $('#dots-p').replaceChildren(...L.map(m => {
      const b = Math.round((Math.max(lo, m.r[1].dp) - lo) / (hi - lo) * cols), k = bins[b] = (bins[b] || 0) + 1, d = el('i', m === cur ? 'on' : '');
      d.style.left = b / cols * 100 + '%'; d.style.bottom = (k - 1) * 11 + 'px'; d.title = `${m.group.kind === 'osupack' ? m.version : m.title}, ${m.r[1].dp.toFixed(2)}`; d.addEventListener('click', () => pick(m, true)); return d;
    }));
    $('#dots-p').style.height = Math.max(4, ...Object.values(bins)) * 11 + 'px';
    $('#dots-x').replaceChildren(...Array.from({ length: hi - lo + 1 }, (_, i) => { const li = el('li', '', T[lo + i]?.l || lo + i); li.style.left = i / (hi - lo) * 100 + '%'; return li; }));
  }

  /* ---------- The map on stage ---------- */
  let urls = [], turn = 0;
  function pictures(m) {
    const old = urls, me = ++turn; urls = [];
    const put = async (img, f, stay) => {
      if (!stay || !f) img.hidden = true;
      if (!f) return;
      try {
        const u = URL.createObjectURL(await F.typed(f)), t = new Image(); t.src = u; await t.decode();
        if (me !== turn) { URL.revokeObjectURL(u); return; }
        urls.push(u); img.src = u; img.hidden = false;
        if (stay && !calm.matches) img.animate([{ opacity: 0 }, { opacity: 1 }], 380);
      } catch { if (me === turn) img.hidden = true; }
    };
    Promise.all([put($('#deck-bg'), m?.bg, true), put($('#ban'), m?.song.banner), put($('#mark'), m?.song.mark)]).then(() => { if (me === turn) old.forEach(u => URL.revokeObjectURL(u)); else urls.push(...old); });
  }
  async function pick(m, byHand) {
    if (cur === m) { if (byHand) play.toggle(); return; }
    // Like a song select: once you have pressed play, choosing another map plays it
    const go = play.playing || (byHand && started);
    cur = m; play.pause();
    for (const q of maps) q.row?.firstChild.setAttribute('aria-pressed', q === m);
    if (m.row) { const l = $('#list'), r = m.row.getBoundingClientRect(), o = l.getBoundingClientRect(); if (r.top < o.top || r.bottom > o.bottom) l.scrollTop += r.top - o.top - (o.height - r.height) / 2; }
    const set = (id, t) => { $(id).textContent = t; $(id).hidden = !t; };
    // In an osu! pack every map has the pack's title: the song's name is in the difficulty
    const inPack = m.group.kind === 'osupack' && m.title === m.group.name && m.version, name = inPack ? m.version : m.title;
    $('#title').textContent = name; $('#title').classList.toggle('long', name.length > 22); set('#ver', inPack ? '' : m.version); set('#subt', m.subtitle);
    $('#artist').textContent = m.artist; $('#by-mus').hidden = !m.artist; $('#mapper').textContent = m.mapper; $('#by-map').hidden = !m.mapper && !m.song.mark;
    $('#data').replaceChildren(...m.data.map(([k, v]) => { const d = el('div', k === 'Tags' || k === 'File' ? 'w' : ''); d.append(el('dt', '', k), el('dd', '', String(v))); return d; })); $('#meta').hidden = false;
    $('#kind').textContent = ''; m.len = 0; m.span = null; curve = null; pictures(m); pack(m.group); show();
    let notes = [], blob = null, hs = null;
    try { notes = m.kind === 'osu' && !m.mania ? [] : await m.notes(); blob = m.audio ? await F.typed(m.audio) : null; hs = m.hit ? await F.typed(m.hit) : null; } catch { /* broken chart, or a file that is no longer there */ }
    if (cur !== m) return;
    const ln = notes.filter(n => n.e).length, len = notes.length ? (notes.at(-1).t - notes[0].t) / 1000 : 0;
    $('#kind').textContent = [m.keys && m.keys + 'K', m.bpm && m.bpm + ' BPM', many(notes.length, 'note'), ln ? `${(ln / notes.length * 100).toFixed(ln / notes.length < .1 ? 1 : 0)}% LN` : '', clock(len)].filter(Boolean).join(', ');
    m.len = len; m.heads = notes.length; m.span = notes.length ? [notes[0].t, Math.max(...notes.slice(-40).map(n => Math.max(n.t, n.e)))] : null; average();
    density(notes);
    $('#big').hidden = $('#pp').disabled = !notes.length; $('#big').hidden = !notes.length;
    if (!notes.length) { play.clear(); $('#now').textContent = $('#dur').textContent = '0:00'; return; }
    song.open(notes); play.load(notes, m, blob, go, hs); ways(); strain();
  }

  /* ---------- The preview ---------- */
  let started = false, bars = [], peak = 1, colour = pal(0), beat = false, curve = null;
  const song = window.DAN.beat({ art: $('#deck-bg'), scrim: $('#deck-s'), light: $('#deck-l'), emblem: $('#let-w'), word: $('#tier'), onHit: s => { if (!calm.matches) back.pulse(.025 + .035 * s); } });
  const vis = window.DAN.vis($('#vis'), { ears: () => play.ears, beat: song, playing: () => play.playing });
  const text = (id, t) => { const n = $(id); if (n.textContent !== t) n.textContent = t; };
  const play = window.DAN.player($('#field'), {
    state(s) {
      const on = s === 'play';
      if (on || s === 'pause') { $('#stage').classList.toggle('on', on); for (const b of [$('#pp'), $('#big')]) b.setAttribute('aria-label', on ? 'Pause' : 'Play'); }
      if (on) { started = true; vis.wake(); }
      if (s === 'load') $('#snd').hidden = true;
      if (s === 'mute' || s === 'bad') { $('#snd').hidden = false; $('#snd').textContent = s === 'mute' ? 'No music file came with this map: the notes play in silence.' : 'This browser cannot play the music file: the notes play in silence.'; }
      $('#stage').classList.toggle('wait', s === 'load');
    },
    time(t, end) {
      const k = end ? t / end : 0, i = Math.min(bars.length - 1, Math.floor(k * bars.length)), L = play.notes, a = L[0]?.t || 0, len = L.length ? L.at(-1).t - a : 0;
      $('#seek').value = Math.round(k * 1000); $('#seek').setAttribute('aria-valuetext', clock(t / 1000));
      text('#now', clock(t / 1000 / rate)); text('#dur', clock(end / 1000 / rate)); text('#nps', bars.length ? `${(bars[i] * rate).toFixed(1)} notes per second` : '');
      paint(k); strain(t);
      if (cur?.len && L.length) { const i0 = near(L, t - 500), i1 = near(L, t + 500); text('#cap', `${(cur.heads / cur.len * rate).toFixed(1)} notes per second on average, ${Math.round((i1 - i0) * rate)} now`); }
    },
    hit() { },
    song: (buf, lag) => song.song(buf, lag), clock: (t, r, on) => song.clock(t, r, on),
    span(end) { density(play.notes, end); },
    own() { const o = $('#hs-k option[value="map"]'); o.disabled = !play.own; o.textContent = play.own ? "The map's own" : "The map's own (none here)"; }
  });
  function density(notes, upTo) {
    const end = upTo || Math.max(1, (notes.length ? Math.max(...notes.slice(-40).map(n => Math.max(n.t, n.e))) : 0) + 900), n = Math.min(160, Math.max(40, Math.round($('#dens').clientWidth / 6))), w = end / n;
    bars = Array(notes.length ? n : 0).fill(0);
    for (const x of notes) if (x.t >= 0) bars[Math.min(n - 1, Math.floor(x.t / w))] += 1000 / w;
    peak = Math.max(1, ...bars); paint(0);
  }
  // The higher, the hotter: blue, wine and the accent
  const heat = (c, H, o = 1) => { const g = c.createLinearGradient(0, H, 0, 0); g.addColorStop(0, rgba(colour.b, o)); g.addColorStop(.5, rgba(colour.w, o)); g.addColorStop(.92, rgba(colour.a, o)); return g; };
  function paint(k) {
    const cv = $('#dens'), D = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    if (cv.width !== Math.round(W * D)) { cv.width = Math.round(W * D); cv.height = Math.round(H * D); }
    const c = cv.getContext('2d'), w = W / Math.max(1, bars.length); c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H);
    const lit = heat(c, H); bars.forEach((v, i) => { const h = Math.max(2, v / peak * (H - 4)); c.fillStyle = (i + .5) / bars.length < k ? lit : '#ffffff40'; c.fillRect(i * w, H - h, Math.max(1, w - 1.5), h); });
    if (bars.length) { c.fillStyle = '#fff'; c.fillRect(Math.round(k * W) - 1, 0, 2, H); }
  }
  for (const id of ['#pp', '#big', '#field']) $(id).addEventListener('click', () => play.toggle());
  $('#seek').addEventListener('input', e => play.seek(e.target.value / 1000 * play.end));
  const knob = (id, key, f) => { const i = $(id), set = () => { f(+i.value); i.style.setProperty('--p', (i.value - i.min) / (i.max - i.min) * 100 + '%'); store.set(key, i.value); }; i.value = store.get(key, i.value); i.addEventListener('input', set); set(); };
  knob('#vol', 'vol', v => { play.volume = (v / 100) ** 2; $('#vol-o').textContent = v + '%'; }); knob('#scr', 'scroll', v => { play.scroll = v / 10; $('#scr-o').textContent = (v / 10).toFixed(1); });
  addEventListener('keydown', e => {
    if (!cur || e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.('input, button, a, summary')) return;
    const r = $('#stage').getBoundingClientRect(); if (r.bottom < 80 || r.top > innerHeight - 80) return;
    if (e.key === ' ') { e.preventDefault(); play.toggle(); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); play.seek(play.time + (e.key === 'ArrowLeft' ? -5000 : 5000)); }
  });

  /* ---------- The reading ---------- */
  function tint(t) {
    const p = typeof t === 'object' ? t : pal(t), s = document.body.style;
    s.setProperty('--a', p.a); s.setProperty('--b', p.b); s.setProperty('--wine', p.w); s.setProperty('--cy', p.c); s.setProperty('--base', p.base); s.setProperty('--g', `linear-gradient(90deg,${p.g})`);
    document.documentElement.style.backgroundColor = p.base; $('meta[name="theme-color"]').content = p.base;
    if (colour !== p) { colour = p; document.dispatchEvent(new CustomEvent('tint', { detail: p })); }
    play.colour = p; vis.colour = p; strain();
  }
  function blank(n, tier) {
    $('#n1').textContent = n; $('#n2').textContent = ''; $('#tier').textContent = tier; $('#tier').parentElement.style.removeProperty('--tc'); $('#sub').textContent = ''; $('#let').hidden = true; $('#warn').hidden = true;
    $('#ticks').querySelectorAll('i').forEach(i => i.classList.remove('f')); for (const k of ['ty', 'bm', 'sr', 'msd']) $('#d-' + k).textContent = '–';
  }
  let shown = null;
  const average = () => { $('#cap').textContent = cur?.len ? `${(cur.heads / cur.len * rate).toFixed(1)} notes per second on average` : ''; };
  function show() {
    const m = cur, o = m.r[rate] || (m.r[1]?.error ? m.r[1] : null), ov = $('#ov');
    ov.classList.toggle('busy', !o);
    if (!o) {
      if (shown !== m) { blank('?', 'Reading'); $('#more').hidden = true; }
      want(m, rate, true); if (rate !== 1) want(m, 1);
      return;
    }
    shown = m; $('#more').hidden = !!o.error;
    if (o.error) { blank('–', 'Not read'); $('#warn').hidden = false; $('#warn').textContent = $('#live').textContent = WHY[o.error] || 'The engine could not read this map.'; tint(0); return; }
    const t = tierOf(o.dp), s = o.sub ? Math.max(0, SUB.indexOf(o.sub)) : subOf(o.dp), name = o.name || nameOf(t), reform = !o.name, k7 = m.keys === 7, [i, d] = o.dp.toFixed(2).split('.');
    $('#n1').textContent = i; $('#n2').textContent = '.' + d;
    $('#tier').textContent = name; $('#tier').parentElement.style.setProperty('--tc', (k7 ? danPal7(o.dp) : danPal(reform ? t : 0)).a); $('#sub').textContent = SUB[s];
    $('#ticks').querySelectorAll('i').forEach((e, k) => { e.style.setProperty('--k', k); e.classList.toggle('f', k <= s); });
    $('#let').hidden = !k7 && (t < 11 || !reform); if (k7) $('#let').src = `app/images/7k/k7-${seven(o.dp) > 13 ? 15 : seven(o.dp)}.webp`; else if (t > 10 && reform) $('#let').src = `images/dan/${T[t].n.toLowerCase()}.webp`;
    $('#live').textContent = `${m.title} ${rate}×: ${o.dp.toFixed(2)}, ${name} ${SUB[s]}`;
    const legacy = o.engine !== 'isor', w = $('#warn'); w.hidden = !legacy; $('#by').textContent = legacy ? 'Estimated by the older engine' : k7 ? 'Estimated by ISOR 7K' : 'Estimated by ISOR 4.0';
    if (legacy) w.textContent = 'Read by the older engine: ISOR covers rice and hybrids, and more than 18% of this map is LN.';
    $('#d-bm').textContent = m.keys !== 4 ? '–' : (o.dp - .5).toFixed(2);
    $('#d-ty').textContent = o.type || '–'; $('#d-sr').textContent = (o.sr || 0).toFixed(2) + '★'; $('#d-msd').textContent = o.msd && o.msd.overall && m.keys === 4 ? o.msd.overall.toFixed(2) : '–';
    // only the rows that have something to say
    for (const [k, on] of [['ty', o.type && !legacy], ['bm', m.keys === 4], ['msd', m.keys === 4]]) $('#d-' + k).parentElement.style.display = on ? '' : 'none';
    const top = m.keys !== 4 ? 0 : Math.max(...SKILLS.map(([k]) => o.msd?.[k] || 0));
    $('#skill').hidden = !top; $('#cap-m').textContent = top ? `${SKILLS.find(([k]) => (o.msd[k] || 0) === top)[1]} on top, ${o.msd.overall.toFixed(2)} overall` : '';
    $('#msd').replaceChildren(...SKILLS.map(([k, label]) => { const v = o.msd?.[k] || 0, li = el('li', v === top ? 'top1' : ''); li.style.setProperty('--v', Math.min(v, 45)); li.append(el('span', '', label), el('i'), el('b', '', v.toFixed(2))); return li; }));
    const g = o.gv?.length > 3 ? o.gv : o.g || []; $('.try-c').hidden = g.length < 4;
    if (g.length > 3) { curve = o; strain(); average(); }
    ov.classList.remove('tear'); void ov.offsetWidth; $('#tier').dataset.t = name; if (t > 14) ov.classList.add('tear');
    tint(k7 ? pal7(o.dp) : t);
  }
  document.addEventListener('palette', () => { const o = cur && cur.r[rate]; tint(!o || o.error ? 0 : cur.keys === 7 ? pal7(o.dp) : tierOf(o.dp)); paint(play.end ? play.time / play.end : 0); strain(); });

  /* ---------- Rate ---------- */
  const input = $('#rate-in');
  $('#rate-st').replaceChildren(...RATES.map((r, k) => { const s = el('span', '', r); s.style.setProperty('--x', k / (RATES.length - 1)); return s; }));
  let timer = 0;
  function mark() {
    const k = +input.value; rate = RATES[k]; play.rate = rate; document.dispatchEvent(new Event('rate'));
    input.style.setProperty('--p', k / (RATES.length - 1) * 100 + '%'); input.setAttribute('aria-valuetext', rate + '×'); $('#rate-o').textContent = rate.toFixed(2) + '×';
    $('#rate-st').querySelectorAll('span').forEach((s, q) => s.classList.toggle('on', q === k));
  }
  input.addEventListener('input', () => { mark(); clearTimeout(timer); timer = setTimeout(() => cur && show(), cur && cur.r[rate] ? 0 : 180); });
  mark();

  /* ---------- Strain along the map, drawn under the notes that make it ---------- */
  // The engine samples its strain at its own corners, which crowd where the notes crowd: each sample goes at its time, not at
  // its place in the list, or a dense stretch is drawn wide and a quiet one narrow, and the line runs ahead of the music
  const near = (L, ms) => { let a = 0, b = L.length; while (a < b) { const m = a + b >> 1; if (L[m].t < ms) a = m + 1; else b = m; } return a; };
  const rgba = (hex, k) => { const n = parseInt(hex.slice(1, 7), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${k})`; };
  function strain(t = play.time) {
    const cv = $('#curve'), o = curve, m = cur; if (!o || !m?.span || $('#more').hidden) return;
    const D = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    if (cv.width !== Math.round(W * D) || cv.height !== Math.round(H * D)) { cv.width = Math.round(W * D); cv.height = Math.round(H * D); }
    const c = cv.getContext('2d'), timed = o.gv?.length > 3 && o.gt?.length === o.gv.length, v = timed ? o.gv : o.g;
    let x;
    // At another rate the engine reads a map whose times are divided by it
    if (timed) { const z = o.gt.at(-1) || 1, k = Math.abs(z * rate - m.span[1]) < Math.abs(z - m.span[1]) ? rate : 1; x = o.gt.map(q => q * k); }
    else x = v.map((_, i) => m.span[0] + i / (v.length - 1) * (m.span[1] - m.span[0]));
    const a = x[0], z = x.at(-1), X = q => (q - a) / (z - a || 1) * W, Y = q => H - 3 - q * (H - 12), hx = Math.max(0, Math.min(W, X(t)));
    const line = () => { c.beginPath(); v.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](X(x[i]), Y(q))); }, area = () => { line(); c.lineTo(X(z), H); c.lineTo(X(a), H); c.closePath(); };
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H);
    area(); c.fillStyle = heat(c, H, .16); c.fill();
    c.save(); c.beginPath(); c.rect(0, 0, hx, H); c.clip(); area(); c.fillStyle = heat(c, H, .5); c.fill(); c.restore();
    line(); c.lineWidth = 2; c.lineJoin = 'round'; c.strokeStyle = heat(c, H); c.stroke();
    if (t <= a || t >= z) return;
    let i = 1; while (i < x.length - 1 && x[i] < t) i++;
    const f = (t - x[i - 1]) / (x[i] - x[i - 1] || 1), y = Y(v[i - 1] + (v[i] - v[i - 1]) * Math.max(0, Math.min(1, f)));
    c.fillStyle = '#f6efe8'; c.fillRect(hx - 1, 0, 2, H);
    c.beginPath(); c.arc(hx, y, 5.5, 0, 7); c.fillStyle = colour.a; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#f6efe8'; c.stroke();
  }

  /* ---------- How it plays: scroll, hitsounds, pitch, visualizer ---------- */
  const press = (b, v) => b.setAttribute('aria-pressed', v);
  let way = store.get('dir', '');
  function ways() { play.dir = way || null; const u = play.up; $('#way').querySelectorAll('button').forEach(b => press(b, (b.dataset.d === 'up') === u)); }
  $('#way').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { way = b.dataset.d; store.set('dir', way); ways(); }));
  ways();

  const hsB = $('#hs'), hsK = $('#hs-k');
  let hsOn = store.get('hs', '0') === '1';
  hsK.value = store.get('hsk', 'click'); if (!hsK.value) hsK.value = 'click';
  const hsShow = () => { press(hsB, hsOn); hsB.lastChild.textContent = hsOn ? 'On' : 'Off'; $('#opts').classList.toggle('hs-off', !hsOn); };
  hsB.addEventListener('click', () => { hsOn = !hsOn; store.set('hs', hsOn ? '1' : '0'); play.hitsounds = { on: hsOn }; hsShow(); if (hsOn) play.preview(hsK.value); });
  hsK.addEventListener('change', () => { store.set('hsk', hsK.value); play.hitsounds = { kind: hsK.value }; play.preview(hsK.value); });
  knob('#hs-v', 'hsv', v => { play.hitsounds = { volume: (v / 100) ** 2 }; });
  play.hitsounds = { on: hsOn, kind: hsK.value }; hsShow();

  // Tied, the pitch is the rate's (1.5× is seven semitones up) and moving one moves the other; apart, it moves alone
  const pin = $('#pitch'), lockB = $('#lock'), st = r => 12 * Math.log2(r);
  let lock = store.get('lock', '0') === '1', semis = +store.get('pitch', '0') || 0;
  function pitchShow() {
    const v = lock ? st(rate) : semis, txt = `${v > .05 ? '+' : v < -.05 ? '−' : ''}${Math.abs(v).toFixed(1)} st`;
    pin.value = v; pin.style.setProperty('--p', (v + 12) / 24 * 100 + '%'); pin.setAttribute('aria-valuetext', txt + (lock ? ', tied to the rate' : ''));
    $('#pitch-o').textContent = txt; press(lockB, lock);
  }
  pin.addEventListener('input', () => {
    const v = +pin.value;
    if (lock) { let k = 0; RATES.forEach((r, i) => { if (Math.abs(st(r) - v) < Math.abs(st(RATES[k]) - v)) k = i; }); if (+input.value !== k) { input.value = k; input.dispatchEvent(new Event('input')); } }
    else { semis = Math.round(v * 10) / 10; store.set('pitch', semis); play.pitch = { lock, semis }; }
    pitchShow();
  });
  pin.addEventListener('dblclick', () => { if (lock) return; semis = 0; store.set('pitch', 0); play.pitch = { lock, semis }; pitchShow(); });
  lockB.addEventListener('click', () => { lock = !lock; store.set('lock', lock ? '1' : '0'); play.pitch = { lock, semis }; pitchShow(); });
  document.addEventListener('rate', pitchShow);
  play.pitch = { lock, semis }; pitchShow();

  const vb = $('#v-bars'), vt = $('#v-beat');
  let showBars = store.get('bars', calm.matches ? '0' : '1') === '1'; beat = store.get('beat', calm.matches ? '0' : '1') === '1';
  const visShow = () => { press(vb, showBars); press(vt, beat); vis.bars = showBars; vis.beat = beat; };
  vb.addEventListener('click', () => { showBars = !showBars; store.set('bars', showBars ? '1' : '0'); visShow(); });
  vt.addEventListener('click', () => { beat = !beat; store.set('beat', beat ? '1' : '0'); visShow(); });
  visShow();

  /* ---------- Dropping and choosing ---------- */
  for (const i of [$('#dir'), $('#file')]) i.addEventListener('change', () => { const list = [...i.files].map(f => F.real(f)); i.value = ''; if (list.length) take(list); });
  if (!('webkitdirectory' in $('#dir'))) $('.dir').hidden = $('#add-d').hidden = true;
  $('#add-d').addEventListener('click', () => $('#dir').click()); $('#add-f').addEventListener('click', () => $('#file').click()); $('#clear').addEventListener('click', clear);
  $('#find').addEventListener('input', wheel);
  document.querySelectorAll('.sort button').forEach((b, _, all) => b.addEventListener('click', () => { order = b.dataset.o; all.forEach(x => x.setAttribute('aria-pressed', x === b)); wheel(); }));
  let depth = 0; const over = v => { $('#drop').classList.toggle('over', v); $('#over').classList.toggle('on', v && groups.length > 0); };
  addEventListener('dragenter', e => { e.preventDefault(); depth++; over(true); });
  addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; over(false); } });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); depth = 0; over(false); if (e.dataTransfer?.items.length) take(F.dropped(e.dataTransfer)); });
  addEventListener('resize', () => { if (cur) { paint(play.end ? play.time / play.end : 0); strain(); } });
  // A map dropped on the first page waits in the browser's own store: read it, and leave the store empty
  if (location.hash === '#dropped' && window.caches) take((async () => {
    const c = await caches.open('hand-over'), list = [];
    for (const q of await c.keys()) { const r = await c.match(q); list.push(F.real(new File([await r.blob()], decodeURIComponent(q.url.split('/').pop())))); }
    await caches.delete('hand-over'); history.replaceState(null, '', location.pathname); return list;
  })());
  tint(0);
})();
