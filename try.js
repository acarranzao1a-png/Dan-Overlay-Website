/* Put ISOR to the test. The engine (isor-engine.js) runs in a worker, so the page never freezes and no file leaves the browser. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const { T, SUB, pal, danPal, tierOf, subOf, nameOf } = window.DAN;
  const PY = 'https://cdn.jsdelivr.net/pyodide/v0.28.3/full/';
  const RATES = Array.from({ length: 17 }, (_, i) => Math.round((.7 + i * .05) * 100) / 100);
  const SKILLS = [['stream', 'Stream'], ['jumpstream', 'Jumpstream'], ['handstream', 'Handstream'], ['stamina', 'Stamina'], ['jackspeed', 'Jackspeed'], ['chordjack', 'Chordjack'], ['technical', 'Technical']];
  const STEPS = ['Downloading Python for the browser', 'Downloading numpy', 'Waking ISOR up'];
  const WHY = { not_mania: 'This is not an osu!mania map.', domain_rejected: 'The engine rejects this map: it is outside what it can read.', no_result: 'The engine gave no result for this map.' };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

  let worker = null, ready = null, maps = [], cur = null, rate = 1, jobs = [], busy = null, n = 0;
  const say = (text, k) => { $('#say').textContent = text; $('#state').classList.toggle('on', k != null); if (k != null) $('#tk').style.setProperty('--n', k); };

  /* ---------- The engine ---------- */
  const script = src => new Promise((ok, no) => { const s = el('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(src)); document.head.append(s); });
  const added = {};
  function boot() {
    return ready ||= (async () => {
      say(STEPS[0], 1);
      if (!window.ISOR_ENGINE) await script('isor-engine.js?v=15');
      const E = window.ISOR_ENGINE;
      worker = new Worker(URL.createObjectURL(new Blob([E.worker], { type: 'text/javascript' })));
      await new Promise((ok, no) => {
        worker.onerror = e => no(new Error(e.message));
        worker.onmessage = ({ data: d }) => {
          if (d.type === 'step') say(STEPS[d.at], 2 + d.at);
          else if (d.type === 'ready') { say('Ready.', 5); ok(); }
          else if (d.type === 'fail' && d.for === 'boot') no(new Error(d.text));
          else if (d.type === 'added') added[d.key](d.maps);
          else if (d.type === 'reading') done(d, d.out);
          else if (d.type === 'fail' && d.for === 'add') added[d.key]([]);
          else if (d.type === 'fail') done(d, { error: 'no_result' });
        };
        worker.postMessage({ type: 'boot', py: PY, eng: { glue: E.glue, wasm: E.wasm, zip: E.zip } });
      });
      window.ISOR_ENGINE = { loaded: true };
    })().catch(e => {
      ready = null; worker?.terminate();
      say('The engine could not start. It needs a connection to cdn.jsdelivr.net the first time: check it and drop the map again.');
      throw e;
    });
  }

  // One reading at a time; what is on screen goes first, and a rate nobody is looking at any more is skipped
  function want(m, r, first) {
    if (m.r[r] || (busy && busy.m === m && busy.r === r) || jobs.some(j => j.m === m && j.r === r)) return;
    jobs[first ? 'unshift' : 'push']({ m, r, first }); next();
  }
  function next() {
    if (busy || !ready) return;
    jobs = jobs.filter(j => !j.first || (j.m === cur && j.r === rate) || j.r === 1);
    busy = jobs.shift() || null;
    if (!busy) { say(maps.length > 1 ? `${maps.length} maps read.` : 'Done.', 5); return; }
    const { m, r } = busy; m.row.classList.add('busy');
    if (m === cur) $('#ov').classList.add('busy');
    say(`Reading ${m.title}${r === 1 ? '' : ` at ${r}×`}`, 2);
    worker.postMessage({ type: 'read', id: m.id, rate: r });
  }
  function done(d, out) {
    const m = maps.find(q => q.id === d.id); busy = null;
    if (m) { m.r[d.rate] = out; m.row.classList.remove('busy'); if (d.rate === 1) row(m); if (m === cur && d.rate === rate) show(); }
    next();
  }

  /* ---------- Files ---------- */
  async function take(files) {
    const ok = [...files].filter(f => /\.(osu|osz)$/i.test(f.name));
    if (!ok.length) { say('Only .osu and .osz files.'); return; }
    try { await boot(); } catch { return; }
    for (const f of ok) {
      const key = ++n, data = await f.arrayBuffer();
      const list = await new Promise(r => { added[key] = r; worker.postMessage({ type: 'add', key, name: f.name, data }, [data]); });
      if (!list.length) say(`${f.name} could not be opened.`);
      for (const m of list) {
        m.r = {}; maps.push(m);
        m.row = el('li'); const b = el('button'); b.type = 'button';
        m.ico = el('span', 'try-i', '…');
        const tx = el('span', 'try-x'); tx.append(el('b', '', m.title), el('small', '', `[${m.version}]${m.mapper ? ' by ' + m.mapper : ''}`));
        m.num = el('em', '', '');
        b.append(m.ico, tx, m.num); b.addEventListener('click', () => { pick(m); if (innerWidth <= 860) $('#ov').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }); m.row.append(b); $('#list').append(m.row);
        if (!cur) pick(m); else want(m, 1);
      }
    }
  }
  function row(m) {
    const o = m.r[1]; if (!o) return;
    if (o.error) { m.ico.textContent = '×'; m.num.textContent = 'not read'; return; }
    const t = tierOf(o.dp);
    if (o.name) m.ico.textContent = m.keys + 'K';
    else if (t > 10) { const i = el('img'); i.src = `images/dan/${T[t].n.toLowerCase()}.webp`; i.alt = T[t].n; i.width = i.height = 40; m.ico.replaceChildren(i); } else m.ico.textContent = t;
    m.num.textContent = o.dp.toFixed(2);
  }
  function pick(m) {
    cur = m;
    for (const q of maps) q.row.firstChild.setAttribute('aria-pressed', q === m);
    $('#rate').hidden = false;
    show();
  }

  /* ---------- The reading ---------- */
  const tints = [document.body];
  function tint(t) {
    const p = pal(t);
    for (const e of tints) { e.style.setProperty('--a', p.a); e.style.setProperty('--b', p.b); e.style.setProperty('--base', p.base); e.style.setProperty('--g', `linear-gradient(90deg,${p.g})`); }
    document.documentElement.style.backgroundColor = p.base;
    $('meta[name="theme-color"]').content = p.base;
  }
  function show() {
    const m = cur, o = m.r[rate], ov = $('#ov');
    $('#title').textContent = m.title; $('#by').textContent = `[${m.version}]${m.mapper ? ' by ' + m.mapper : ''}`;
    ov.classList.toggle('busy', !o);
    if (!o) { $('#kind').textContent = `Reading${rate === 1 ? '' : ` at ${rate}×`}…`; want(m, rate, true); if (!m.r[1] && rate !== 1) want(m, 1); return; }
    const bad = !!o.error;
    ov.classList.toggle('empty', bad); $('#more').hidden = bad;
    if (bad) {
      $('#n1').textContent = '?'; $('#n2').textContent = ''; $('#tier').textContent = 'Not read'; $('#sub').textContent = '';
      $('#let').hidden = true; $('#ticks').querySelectorAll('i').forEach(i => i.classList.remove('f'));
      $('#kind').textContent = WHY[o.error] || 'The engine could not read this map.'; $('#live').textContent = $('#kind').textContent; tint(0);
      return;
    }
    const t = tierOf(o.dp), s = o.sub ? Math.max(0, SUB.indexOf(o.sub)) : subOf(o.dp), name = o.name || nameOf(t), reform = !o.name, [i, d] = o.dp.toFixed(2).split('.');
    $('#n1').textContent = i; $('#n2').textContent = '.' + d;
    $('#tier').textContent = name; $('#tier').style.setProperty('--g', `linear-gradient(90deg,${danPal(reform ? t : 0).g})`); $('#sub').textContent = SUB[s];
    $('#ticks').querySelectorAll('i').forEach((e, k) => { e.style.setProperty('--k', k); e.classList.toggle('f', k <= s); });
    $('#let').hidden = t < 11 || !reform; if (t > 10 && reform) $('#let').src = `images/dan/${T[t].n.toLowerCase()}.webp`;
    $('#kind').textContent = `${m.keys}K, ${Math.round(o.bpm)} BPM, ${(o.notes || 0).toLocaleString('en')} notes, ${clock((o.dur || 0) / rate)}`;
    $('#live').textContent = `${m.title} ${rate}×: ${o.dp.toFixed(2)}, ${name} ${SUB[s]}`;
    const legacy = o.engine !== 'isor', w = $('#warn'); w.hidden = !legacy;
    if (legacy) w.textContent = m.keys === 7 ? 'Read by the legacy engine: ISOR does not cover 7K.' : 'Read by the legacy engine: ISOR only covers 4K rice, and more than 18% of this map is LN.';
    $('#d-dp').textContent = o.dp.toFixed(2); $('#d-bm').textContent = legacy && m.keys !== 4 ? '–' : (o.dp - .5).toFixed(2);
    $('#d-sr').textContent = (o.sr || 0).toFixed(2) + '★'; $('#d-msd').textContent = o.msd && o.msd.overall && m.keys === 4 ? o.msd.overall.toFixed(2) : '–';
    const top = m.keys !== 4 ? 0 : Math.max(...SKILLS.map(([k]) => o.msd?.[k] || 0));
    $('#skill').hidden = !top; $('#cap-m').textContent = top ? `${SKILLS.find(([k]) => (o.msd[k] || 0) === top)[1]} on top, ${o.msd.overall.toFixed(2)} overall` : '';
    $('#msd').replaceChildren(...SKILLS.map(([k, label]) => { const v = o.msd?.[k] || 0, li = el('li', v === top ? 'top1' : ''); li.style.setProperty('--v', Math.min(v, 45)); li.append(el('span', '', label), el('i'), el('b', '', v.toFixed(2))); return li; }));
    const g = o.g || []; $('.try-c').hidden = g.length < 4;
    if (g.length > 3) {
      const x = k => (k / (g.length - 1) * 600).toFixed(1), y = v => (118 - v * 108).toFixed(1), line = g.map((v, k) => `${k ? 'L' : 'M'}${x(k)} ${y(v)}`).join('');
      $('#curve').innerHTML = `<path class="ar" d="${line}L600 120L0 120Z"/><path class="ln" d="${line}"/>`;
      $('#cap').textContent = o.notes && o.dur ? `${(o.notes / o.dur * rate).toFixed(1)} notes per second on average` : '';
    }
    ov.classList.remove('tear'); void ov.offsetWidth; $('#tier').dataset.t = name; if (t > 14) ov.classList.add('tear');
    tint(t);
  }

  document.addEventListener('palette', () => { const o = cur && cur.r[rate]; tint(o && !o.error ? tierOf(o.dp) : 0); });

  /* ---------- Rate ---------- */
  const input = $('#rate-in');
  $('#rate-st').replaceChildren(...RATES.map((r, k) => { const s = el('span', '', r); s.style.setProperty('--x', k / (RATES.length - 1)); return s; }));
  let timer = 0;
  function mark() {
    const k = +input.value; rate = RATES[k];
    input.style.setProperty('--p', k / (RATES.length - 1) * 100 + '%'); input.setAttribute('aria-valuetext', rate + '×');
    $('#rate-st').querySelectorAll('span').forEach((s, q) => s.classList.toggle('on', q === k));
  }
  input.addEventListener('input', () => { mark(); clearTimeout(timer); timer = setTimeout(() => cur && show(), cur && cur.r[rate] ? 0 : 180); });
  mark();

  /* ---------- Dropping ---------- */
  const drop = $('#drop');
  $('#file').addEventListener('change', e => { take(e.target.files); e.target.value = ''; });
  let depth = 0;
  addEventListener('dragenter', e => { e.preventDefault(); depth++; drop.classList.add('over'); });
  addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; drop.classList.remove('over'); } });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); depth = 0; drop.classList.remove('over'); if (e.dataTransfer?.files.length) take(e.dataTransfer.files); });
  tint(0);
})();
