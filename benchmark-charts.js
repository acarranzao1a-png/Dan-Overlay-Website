/* Charts drawn from benchmark-data.js. Loaded by script.js when one is about to be seen. */
window.DanCharts = (() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const S = (n, at, p) => { const e = document.createElementNS(NS, n); for (const k in at) e.setAttribute(k, at[k]); if (p) p.append(e); return e; };
  const text = (p, x, y, s, at = {}) => { const t = S('text', { x, y, ...at }, p); t.textContent = s; return t; };
  const tall = box => +box.style.getPropertyValue('--h') || 340;
  const ease = k => 1 - Math.pow(1 - k, 4);
  const tween = (ms, fn, done) => { const t0 = performance.now(); const f = now => { const k = Math.min(1, (now - t0) / ms); fn(k); if (k < 1) requestAnimationFrame(f); else done && done(); }; requestAnimationFrame(f); };
  const onSee = (box, fn) => { const io = new IntersectionObserver(e => { if (e[0].isIntersecting) { io.disconnect(); fn(); } }, { threshold: .25 }); io.observe(box); };
  // Redraws only when the width really changes (phones fire resize while scrolling)
  const onWidth = (box, fn) => { let w = 0; new ResizeObserver(() => { if (Math.abs(box.clientWidth - w) > 1) { w = box.clientWidth; fn(); } }).observe(box); };
  const tickName = (T, t) => (T[t] && t ? T[t].l : String(t));

  /* Error of every map */
  function miss(box, { T, $, $$, tip, untip, calm, signed }) {
    const D = window.BENCHMARK_SCATTER_DATA, svg = S('svg', { 'aria-hidden': 'true' }, box), cv = document.createElement('canvas'), c = cv.getContext('2d');
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Error of each of the 1,280 maps against its tier');
    box.append(cv);
    const n = D.length, vis = new Float32Array(n).fill(1), err = D.map(r => +(r[1] - r[0]).toFixed(4));
    let W, H, m, f = 'all', grow = calm.matches ? 1 : 0, hot = -1, A = '', ink = '#f6efe8';
    const X = v => m.l + (v - .5) / 18.2 * (W - m.l - m.r), Y = v => m.t + (1.75 - v) / 4.2 * (H - m.t - m.b);
    const css = () => { A = getComputedStyle(box).getPropertyValue('--a').trim(); };

    function axes() {
      W = box.clientWidth; H = tall(box); m = { l: 44, r: 8, t: 12, b: 46 };
      const dpr = Math.min(devicePixelRatio || 1, 2);
      cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.replaceChildren();
      S('rect', { class: 'b1', x: m.l, width: W - m.l - m.r, y: Y(1), height: Y(-1) - Y(1) }, svg);
      S('rect', { class: 'b5', x: m.l, width: W - m.l - m.r, y: Y(.5), height: Y(-.5) - Y(.5) }, svg);
      S('rect', { class: 'b2', x: m.l, width: W - m.l - m.r, y: Y(.2), height: Y(-.2) - Y(.2) }, svg);
      [1, .5, 0, -.5, -1, -2].forEach(v => {
        S('line', { class: v ? 'gr' : 'ax', x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, svg);
        text(svg, m.l - 10, Y(v) + 4, v ? signed(v).replace(/\.?0+$/, '') : '0', { 'text-anchor': 'end' });
      });
      const skip = W < 560 ? 2 : 1;
      for (let t = 1; t <= 18; t++) if ((18 - t) % skip === 0) text(svg, X(t), H - 22, tickName(T, t), { 'text-anchor': 'middle', class: t > 10 ? 't-on' : '' });
      text(svg, m.l + 8, m.t + 14, 'reads too high'); text(svg, m.l + 8, H - m.b - 6, 'reads too low');
      text(svg, W - m.r, H - 2, 'dan players give it', { 'text-anchor': 'end' });
      paint();
    }
    // Four fixed colours from the main palette, one per kind of read
    const BAND = [['Exact', '#0fa3d1', 'within ±0.20'], ['Close', '#8b6bff', 'within ±0.50'], ['Moderate', '#e0913f', 'within ±1.00'], ['Miss', '#ff2468', 'further']];
    const band = e => e <= .2001 ? 0 : e <= .5001 ? 1 : e <= 1.0001 ? 2 : 3;
    const leg = $('#l-miss');
    function paint() {
      c.clearRect(0, 0, W, H);
      const r = W < 560 ? 2.1 : 2.9, k = ease(grow);
      for (let i = 0; i < n; i++) {
        const e = Math.abs(err[i]), v = vis[i];
        const g = band(e);
        c.globalAlpha = [.8, .85, .95, 1][g] * (.07 + .93 * v);
        c.fillStyle = BAND[g][1];
        c.beginPath(); c.arc(X(D[i][0]), Y(err[i] * k), e > .5 ? r + .7 : r, 0, 6.283); c.fill();
      }
      c.globalAlpha = 1;
      if (hot >= 0) { c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.arc(X(D[hot][0]), Y(err[hot]), 9, 0, 6.283); c.stroke(); }
    }
    function sum() {
      const s = []; for (let i = 0; i < n; i++) if (f === 'all' || D[i][2] === f) s.push(Math.abs(err[i]));
      const cnt = [0, 0, 0, 0]; s.forEach(e => cnt[band(e)]++);
      leg.replaceChildren(...BAND.map(([n, col, d], i) => { const li = document.createElement('li'), x = document.createElement('b'), y = document.createElement('span'); li.style.setProperty('--c', col); x.textContent = n; y.textContent = `${d}, ${cnt[i].toLocaleString('en')} (${(cnt[i] / s.length * 100).toFixed(1)}%)`; li.append(x, y); return li; }));
      const pct = k => (s.filter(x => x <= k + 1e-6).length / s.length * 100).toFixed(1) + '%';
      const p = $('#n-miss'), b = t => { const e = document.createElement('b'); e.textContent = t; return e; };
      p.replaceChildren(b(s.length.toLocaleString('en')), ` ${f === 'all' ? '' : f === 'course' ? 'course ' : f + ' '}maps. Average error `, b((s.reduce((x, y) => x + y, 0) / s.length).toFixed(4)), '. Within ±0.20: ', b(pct(.2)), '. Within ±0.50: ', b(pct(.5)), '.');
    }
    $$('#fil-miss button').forEach(b => b.addEventListener('click', () => {
      $$('#fil-miss button').forEach(o => o.setAttribute('aria-pressed', o === b));
      f = b.dataset.f; hot = -1; sum();
      const from = vis.slice();
      tween(calm.matches ? 1 : 320, k => { for (let i = 0; i < n; i++) { const to = f === 'all' || D[i][2] === f ? 1 : 0; vis[i] = from[i] + (to - from[i]) * k; } paint(); });
    }));
    function look(e) {
      const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      let best = 30 * 30, id = -1;
      for (let i = 0; i < n; i++) { if (vis[i] < .5) continue; const dx = X(D[i][0]) - x, dy = Y(err[i]) - y, d = dx * dx + dy * dy; if (d < best) { best = d; id = i; } }
      if (id !== hot) { hot = id; paint(); }
      if (id < 0) return untip();
      const [exp, got, pat, name] = D[id];
      // Both scales: the overlay's DP, and the benchmark's own number (DP minus 0.5)
      const two = v => `${(v + .5).toFixed(2)} DP (${v.toFixed(2)})`;
      tip(b.left + X(exp), b.top + Y(err[id]), name, [['Players say', two(exp)], ['Estimate', two(got)], ['Off by', signed(err[id])], ['Read', BAND[band(Math.abs(err[id]))][0].toLowerCase()], ['Skillset', pat]]);
    }
    cv.addEventListener('pointermove', look); cv.addEventListener('pointerdown', look);
    cv.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; hot = -1; untip(); paint(); });
    let shown = false, stale = false;
    new IntersectionObserver(e => { shown = e[0].isIntersecting; if (shown && stale) { stale = false; paint(); } }).observe(box);
    document.addEventListener('tint', e => { A = e.detail.a; if (!W) return; if (shown) paint(); else stale = true; });
    css(); sum(); onWidth(box, axes);
    onSee(box, () => { if (grow < 1) tween(1300, k => { grow = k; paint(); }); });
  }

  /* Distribution of the error against another engine */
  function hist(box, { $, $$, tip, untip, calm }) {
    const D = window.BENCHMARK_DELTA_DATA, svg = S('svg', { role: 'img', 'aria-label': 'Share of maps per error range, ISOR and another engine' }, box);
    const share = k => D[k].counts.map(v => v / D[k].n * 100);
    const edge = ['below −0.8', '−0.8 to −0.6', '−0.6 to −0.4', '−0.4 to −0.2', '−0.2 to 0', '0 to +0.2', '+0.2 to +0.4', '+0.4 to +0.6', '+0.6 to +0.8', 'above +0.8'];
    const me = share('ISOR'); let cmp = 'Koishi', cur = share(cmp), grow = calm.matches ? 1 : 0;
    const label = k => (k === 'Roxy' ? 'ROXY' : k);
    function draw() {
      const W = box.clientWidth, H = tall(box), m = { l: 38, r: 4, t: 18, b: 44 }, top = 42;
      const w = (W - m.l - m.r) / 10, X = i => m.l + i * w, Y = v => m.t + (1 - v / top) * (H - m.t - m.b);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.replaceChildren();
      [0, 10, 20, 30, 40].forEach(v => { S('line', { class: v ? 'gr' : 'ax', x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, svg); text(svg, m.l - 8, Y(v) + 4, v + (v === 40 ? '%' : ''), { 'text-anchor': 'end' }); });
      me.forEach((v, i) => S('rect', { class: 'isor', x: X(i) + 1, width: Math.max(1, w - 2), y: Y(v * ease(grow)), height: Math.max(0, Y(0) - Y(v * ease(grow))), rx: 3 }, svg));
      S('path', { class: 'cmp', d: cur.map((v, i) => `${i ? 'L' : 'M'}${X(i)} ${Y(v)}L${X(i + 1)} ${Y(v)}`).join('') }, svg);
      const small = W < 460;
      for (let i = 1; i < 10; i++) if (!small || i % 2) text(svg, X(i), H - 24, ['', '−.8', '−.6', '−.4', '−.2', '0', '+.2', '+.4', '+.6', '+.8'][i], { 'text-anchor': 'middle', class: i === 5 ? 't-on' : '' });
      text(svg, m.l, H - 4, 'reads too low'); text(svg, W - m.r, H - 4, 'reads too high', { 'text-anchor': 'end' });
      me.forEach((v, i) => {
        const r = S('rect', { class: 'hot', x: X(i), width: w, y: m.t, height: H - m.t - m.b }, svg);
        for (const ev of ['pointermove', 'pointerdown']) r.addEventListener(ev, e => tip(e.clientX, e.clientY, edge[i], [['ISOR', `${v.toFixed(1)}% (${D.ISOR.counts[i]})`], [label(cmp), `${share(cmp)[i].toFixed(1)}% (${D[cmp].counts[i]})`]]));
        r.addEventListener('pointerleave', untip);
      });
    }
    function note() {
      const a = D.ISOR, b = D[cmp], p = $('#n-hist'), B = t => { const e = document.createElement('b'); e.textContent = t; return e; };
      p.replaceChildren('Within ±0.20: ISOR ', B(a.published.exact_pct.toFixed(1) + '%'), ` of ${a.n.toLocaleString('en')} maps, ${label(cmp)} `, B(b.published.exact_pct.toFixed(1) + '%'), ` of ${b.n.toLocaleString('en')}. Average lean: ISOR `, B((a.bias < 0 ? '−' : '+') + Math.abs(a.bias).toFixed(3)), `, ${label(cmp)} `, B((b.bias < 0 ? '−' : '+') + Math.abs(b.bias).toFixed(3)), '.');
    }
    $$('#fil-hist button').forEach(b => b.addEventListener('click', () => {
      $$('#fil-hist button').forEach(o => o.setAttribute('aria-pressed', o === b));
      cmp = b.dataset.e; note();
      const from = cur, to = share(cmp);
      tween(calm.matches ? 1 : 420, k => { cur = to.map((v, i) => from[i] + (v - from[i]) * ease(k)); draw(); });
    }));
    note(); onWidth(box, draw);
    onSee(box, () => { if (grow < 1) tween(900, k => { grow = k; draw(); }); });
  }

  return { 'c-miss': miss, 'c-hist': hist };
})();
