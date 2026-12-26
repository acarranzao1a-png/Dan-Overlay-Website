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
  // Dots spread sideways where they would cover each other (a beeswarm), a band with the middle 80% of each tier and its
  // median, and at the right edge how the errors stack up, so the four kinds of read are labelled where they are.
  function miss(box, { T, $, $$, tip, untip, calm, signed, fit: isFit }) {
    const D = window.BENCHMARK_SCATTER_DATA, FIT = window.BENCHMARK_FULLFIT_DATA.got, svg = S('svg', { 'aria-hidden': 'true' }, box), cv = document.createElement('canvas'), c = cv.getContext('2d');
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Error of each of the 1,295 maps against its tier');
    box.append(cv);
    // err and tx: where each map belongs. ey and px: where it is drawn now, on its way there
    const n = D.length, vis = new Float32Array(n).fill(1), px = new Float32Array(n), tx = new Float32Array(n), ey = new Float32Array(n), read = i => fit ? FIT[i] : D[i][1];
    let fit = isFit(), err, kind, order, trip = 0;
    let W, H, m, f = 'all', grow = calm.matches ? 1 : 0, hot = -1, base = '#050a18', ink = '#f6efe8', r = 3, side = 0;
    const X = v => m.l + (v - .5) / 18.2 * (W - m.l - m.r), Y = v => m.t + (1.75 - v) / 4.2 * (H - m.t - m.b);
    const css = () => { const s = getComputedStyle(box); base = s.getPropertyValue('--base').trim() || base; };
    // Four fixed colours from the main palette, one per kind of read
    const BAND = [['Exact', '#0fa3d1', 'within ±0.20'], ['Close', '#8b6bff', 'within ±0.50'], ['Moderate', '#d68a33', 'within ±1.00'], ['Miss', '#ea1560', 'further']];
    const band = e => e <= .200001 ? 0 : e <= .500001 ? 1 : e <= 1.000001 ? 2 : 3;
    const load = () => { err = D.map((r, i) => +(read(i) - r[0]).toFixed(5)); kind = err.map(e => band(Math.abs(e))); order = [...D.keys()].sort((a, b) => kind[a] - kind[b] || Math.abs(err[a]) - Math.abs(err[b])); cv.setAttribute('aria-label', `Miss of each of the 1,295 maps against its tier, ${fit ? 'Full Fit' : 'Unseen'}`); };
    load(); ey.set(err);
    const leg = $('#l-miss'), on = i => f === 'all' || D[i][2] === f;

    // Each dot as far sideways as it needs to be not to cover another of the same tier, never past a third of a tier
    function swarm() {
      const step = (W - m.l - m.r) / 18.2, cap = step * .36, d = r * 2 + 1.2, cols = new Map();
      for (const i of [...D.keys()].sort((a, b) => Math.abs(err[a]) - Math.abs(err[b]))) {
        const x0 = X(D[i][0]), y = Y(err[i]), k = Math.round(x0), col = cols.get(k) || cols.set(k, []).get(k);
        let dx = 0;
        for (let t = 0; t < 40; t++) {
          const o = (t & 1 ? 1 : -1) * Math.ceil(t / 2) * d * .62;
          if (Math.abs(o) > cap) break;
          if (!col.some(([x, yy]) => (x - x0 - o) ** 2 + (yy - y) ** 2 < d * d)) { dx = o; break; }
          dx = o;
        }
        tx[i] = x0 + dx; col.push([x0 + dx, y]);
      }
    }
    function axes() {
      W = box.clientWidth; H = tall(box); side = W >= 960 ? Math.min(200, W * .16) : 0;
      m = { l: 44, r: 8 + side, t: 12, b: 46 }; r = W < 560 ? 2.4 : 3.2;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.replaceChildren();
      const w = W - m.l - m.r;
      S('rect', { class: 'b1', x: m.l, width: w, y: Y(1), height: Y(-1) - Y(1) }, svg);
      S('rect', { class: 'b5', x: m.l, width: w, y: Y(.5), height: Y(-.5) - Y(.5) }, svg);
      S('rect', { class: 'b2', x: m.l, width: w, y: Y(.2), height: Y(-.2) - Y(.2) }, svg);
      [1, .5, 0, -.5, -1, -2].forEach(v => {
        S('line', { class: v ? 'gr' : 'ax', x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, svg);
        text(svg, m.l - 10, Y(v) + 4, v ? signed(v).replace(/\.?0+$/, '') : '0', { 'text-anchor': 'end' });
      });
      const skip = W < 560 ? 2 : 1;
      for (let t = 1; t <= 18; t++) if ((18 - t) % skip === 0) text(svg, X(t), H - 22, tickName(T, t), { 'text-anchor': 'middle', class: t > 10 ? 't-on' : '' });
      text(svg, m.l + 8, m.t + 14, 'reads too high'); text(svg, m.l + 8, H - m.b - 6, 'reads too low');
      text(svg, W - m.r, H - 2, 'dan players give it', { 'text-anchor': 'end' });
      trip++; swarm(); px.set(tx); ey.set(err); band8 = spread(); paint();
    }
    // The middle 80% of each tier and its median, from the maps on show
    function spread() {
      const by = Array.from({ length: 19 }, () => []);
      for (let i = 0; i < n; i++) if (on(i)) by[Math.min(18, Math.max(1, Math.round(D[i][0])))].push(ey[i]);
      const q = (a, p) => a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))];
      return by.map((a, t) => { if (a.length < 4) return null; a.sort((x, y) => x - y); return [t, q(a, .1), q(a, .5), q(a, .9)]; }).filter(Boolean);
    }
    let band8 = [];
    function paint() {
      c.clearRect(0, 0, W, H);
      const k = ease(grow);
      if (band8.length > 1) {
        // Smooth band through the tiers: the outline is drawn twice, once forward on top and back on the bottom
        const P = band8.map(([t, lo, md, hi]) => [X(t), Y(hi * k), Y(md * k), Y(lo * k)]);
        const curve = (pts, j, move) => { pts.forEach((p, i) => { if (!i) { move ? c.moveTo(p[0], p[j]) : c.lineTo(p[0], p[j]); return; } const a = pts[i - 1], mx = (a[0] + p[0]) / 2; c.bezierCurveTo(mx, a[j], mx, p[j], p[0], p[j]); }); };
        c.beginPath(); curve(P, 1, true); curve([...P].reverse(), 3, false); c.closePath();
        c.fillStyle = 'rgba(246,239,232,.07)'; c.fill();
        c.beginPath(); curve(P, 2, true); c.strokeStyle = 'rgba(246,239,232,.55)'; c.lineWidth = 1.5; c.setLineDash([5, 4]); c.stroke(); c.setLineDash([]);
      }
      // Each dot is a small lit diamond with a ring of the background, so overlapping maps stay apart
      const s = r * 1.3;
      c.strokeStyle = 'rgba(3,6,16,.38)'; c.lineWidth = .8; c.lineJoin = 'round';
      for (const i of order) {
        const v = vis[i]; if (v < .02) continue;
        const g = band(Math.abs(ey[i])), x = px[i], y = Y(ey[i] * k);
        c.globalAlpha = .12 + .88 * v;
        c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y); c.lineTo(x, y + s); c.lineTo(x - s, y); c.closePath(); c.fillStyle = BAND[g][1]; c.fill(); c.stroke();
        if (g && r > 2.5) { c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s * .5, y - s * .5); c.lineTo(x, y); c.lineTo(x - s * .5, y - s * .5); c.closePath(); c.fillStyle = 'rgba(255,255,255,.28)'; c.fill(); }
      }
      c.globalAlpha = 1;
      if (side) margin(k);
      if (hot >= 0) {
        const x = px[hot], y = Y(err[hot]);
        c.strokeStyle = 'rgba(246,239,232,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, Y(0)); c.lineTo(x, y); c.stroke();
        c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y - 10); c.lineTo(x + 10, y); c.lineTo(x, y + 10); c.lineTo(x - 10, y); c.closePath(); c.stroke();
      }
    }
    // At the right edge: how many maps land at each height, coloured by kind of read, and each kind named with its share
    let cnt = [0, 0, 0, 0], total = 1;
    function margin(k) {
      const x0 = W - side + 18, bw = side - 18 - 86, bins = new Map(); let top = 1;
      for (let i = 0; i < n; i++) if (on(i)) { const b = Math.round(ey[i] * 10); bins.set(b, (bins.get(b) || 0) + 1); }
      for (const v of bins.values()) top = Math.max(top, v);
      const h = Math.max(2, (Y(0) - Y(.1)) - 1.5);
      for (const [b, v] of bins) { const e = b / 10, y = Y(e * k); c.fillStyle = BAND[band(Math.abs(e))][1]; c.globalAlpha = .9; c.fillRect(x0, y - h / 2, Math.max(1.5, v / top * bw * k), h); }
      c.globalAlpha = 1; c.fillStyle = 'rgba(246,239,232,.4)'; c.fillRect(x0 - 1, Y(1.75), 1, Y(-2.45) - Y(1.75));
      const lx = W - 80, at = [[0, 0], [1, .35], [2, .75], [3, 1.42]];
      c.textBaseline = 'middle';
      for (const [g, y0] of at) {
        const y = Y(y0);
        c.font = `700 13px ${getComputedStyle(box).fontFamily}`; c.fillStyle = ink; c.fillText(BAND[g][0], lx, y - 8);
        c.font = `500 13px ${getComputedStyle(box).fontFamily}`; c.fillStyle = 'rgba(246,239,232,.82)'; c.fillText((cnt[g] / total * 100).toFixed(1) + '%', lx, y + 9);
        c.fillStyle = BAND[g][1]; c.beginPath(); c.moveTo(lx - 10, y - 13); c.lineTo(lx - 6, y - 9); c.lineTo(lx - 10, y - 5); c.lineTo(lx - 14, y - 9); c.closePath(); c.fill();
      }
      c.textBaseline = 'alphabetic';
    }
    function sum() {
      const s = []; for (let i = 0; i < n; i++) if (on(i)) s.push(Math.abs(err[i]));
      cnt = [0, 0, 0, 0]; s.forEach(e => cnt[band(e)]++); total = s.length; band8 = spread();
      leg.replaceChildren(...BAND.map(([nm, col, d], i) => { const li = document.createElement('li'), x = document.createElement('b'), y = document.createElement('span'); li.style.setProperty('--c', col); x.textContent = nm; y.textContent = ` ${d}, ${cnt[i].toLocaleString('en')} (${(cnt[i] / s.length * 100).toFixed(1)}%)`; li.append(x, y); return li; }), Object.assign(document.createElement('li'), { className: 'mid', textContent: 'Shade: the middle 80% of each tier. Dashes: its median.' }));
      const pct = q => (s.filter(x => x <= q + 1e-6).length / s.length * 100).toFixed(1) + '%';
      const p = $('#n-miss'), b = t => { const e = document.createElement('b'); e.textContent = t; return e; };
      p.replaceChildren(fit ? 'Full Fit, ' : 'Unseen, ', b(s.length.toLocaleString('en')), ` ${f === 'all' ? '' : f === 'course' ? 'course ' : f + ' '}maps. Average miss `, b((s.reduce((x, y) => x + y, 0) / s.length).toFixed(4)), '. Within ±0.20: ', b(pct(.2)), '. Within ±0.50: ', b(pct(.5)), '.');
    }
    $$('#fil-miss button').forEach(b => b.addEventListener('click', () => {
      $$('#fil-miss button').forEach(o => o.setAttribute('aria-pressed', o === b));
      f = b.dataset.f; hot = -1; sum();
      const from = vis.slice();
      tween(calm.matches ? 1 : 320, k => { for (let i = 0; i < n; i++) vis[i] = from[i] + ((on(i) ? 1 : 0) - from[i]) * k; paint(); });
    }));
    // The other exam: every dot slides to where that one puts it, and takes the colour of the bands it crosses
    document.addEventListener('exam', e => {
      fit = e.detail; load(); hot = -1; const me = ++trip; sum(); if (!W) { ey.set(err); return; }
      const y0 = ey.slice(), x0 = px.slice(), end = () => { px.set(tx); ey.set(err); band8 = spread(); paint(); }; swarm();
      if (!shown || calm.matches) return end();
      const t0 = performance.now(), step = now => { if (me !== trip) return; const k = Math.min(1, (now - t0) / 950); if (k >= 1) return end(); const q = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; for (let i = 0; i < n; i++) { ey[i] = y0[i] + (err[i] - y0[i]) * q; px[i] = x0[i] + (tx[i] - x0[i]) * q; } band8 = spread(); paint(); requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
    function look(e) {
      const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      let best = 30 * 30, id = -1;
      for (let i = 0; i < n; i++) { if (vis[i] < .5) continue; const dx = px[i] - x, dy = Y(err[i]) - y, d = dx * dx + dy * dy; if (d < best) { best = d; id = i; } }
      if (id !== hot) { hot = id; paint(); }
      if (id < 0) return untip();
      const [exp, , pat, name] = D[id], got = read(id);
      // Both scales: the overlay's DP, and the benchmark's own number (DP minus 0.5)
      const two = v => `${(v + .5).toFixed(2)} DP (${v.toFixed(2)})`;
      tip(b.left + px[id], b.top + Y(err[id]), name, [['Players say', two(exp)], [fit ? 'Full Fit' : 'Unseen', two(got)], ['Off by', signed(err[id])], ['Read', BAND[kind[id]][0].toLowerCase()], ['Skillset', pat]]);
    }
    cv.addEventListener('pointermove', look); cv.addEventListener('pointerdown', look);
    cv.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; hot = -1; untip(); paint(); });
    let shown = false, stale = false;
    new IntersectionObserver(e => { shown = e[0].isIntersecting; if (shown && stale) { stale = false; paint(); } }).observe(box);
    document.addEventListener('tint', e => { base = e.detail.base; if (!W) return; if (shown) paint(); else stale = true; });
    css(); sum(); onWidth(box, axes);
    onSee(box, () => { if (grow < 1) tween(1300, k => { grow = k; paint(); }); });
  }

  /* Distribution of the error against another engine */
  function hist(box, { $, $$, tip, untip, calm, fit: isFit }) {
    const D = window.BENCHMARK_DELTA_DATA, F = window.BENCHMARK_FULLFIT_DATA, svg = S('svg', { role: 'img', 'aria-label': 'Share of maps per error range, ISOR and another engine' }, box);
    const share = k => D[k].counts.map(v => v / D[k].n * 100);
    const edge = ['below −0.8', '−0.8 to −0.6', '−0.6 to −0.4', '−0.4 to −0.2', '−0.2 to 0', '0 to +0.2', '+0.2 to +0.4', '+0.4 to +0.6', '+0.6 to +0.8', 'above +0.8'];
    const own = share('ISOR'), studied = F.counts.map(v => v / F.n * 100); let fit = isFit(), cmp = 'Koishi', me = fit ? studied : own, cur = fit ? own : share(cmp), grow = calm.matches ? 1 : 0, trip = 0;
    const label = k => (k === 'Roxy' ? 'ROXY' : k);
    function draw() {
      const W = box.clientWidth, H = tall(box), m = { l: 38, r: 4, t: 18, b: 44 }, top = 52;
      const w = (W - m.l - m.r) / 10, X = i => m.l + i * w, Y = v => m.t + (1 - v / top) * (H - m.t - m.b);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.replaceChildren();
      [0, 10, 20, 30, 40, 50].forEach(v => { S('line', { class: v ? 'gr' : 'ax', x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }, svg); text(svg, m.l - 8, Y(v) + 4, v + (v === 50 ? '%' : ''), { 'text-anchor': 'end' }); });
      me.forEach((v, i) => S('rect', { class: 'isor', x: X(i) + 1, width: Math.max(1, w - 2), y: Y(v * ease(grow)), height: Math.max(0, Y(0) - Y(v * ease(grow))), rx: 3 }, svg));
      S('path', { class: 'cmp', d: cur.map((v, i) => `${i ? 'L' : 'M'}${X(i)} ${Y(v)}L${X(i + 1)} ${Y(v)}`).join('') }, svg);
      const small = W < 460;
      for (let i = 1; i < 10; i++) if (!small || i % 2) text(svg, X(i), H - 24, ['', '−.8', '−.6', '−.4', '−.2', '0', '+.2', '+.4', '+.6', '+.8'][i], { 'text-anchor': 'middle', class: i === 5 ? 't-on' : '' });
      text(svg, m.l, H - 4, 'reads too low'); text(svg, W - m.r, H - 4, 'reads too high', { 'text-anchor': 'end' });
      me.forEach((v, i) => {
        const r = S('rect', { class: 'hot', x: X(i), width: w, y: m.t, height: H - m.t - m.b }, svg);
        for (const ev of ['pointermove', 'pointerdown']) r.addEventListener(ev, e => tip(e.clientX, e.clientY, edge[i], fit ? [['Full Fit', `${studied[i].toFixed(1)}% (${F.counts[i]})`], ['Unseen', `${own[i].toFixed(1)}% (${D.ISOR.counts[i]})`]] : [['ISOR', `${own[i].toFixed(1)}% (${D.ISOR.counts[i]})`], [label(cmp), `${share(cmp)[i].toFixed(1)}% (${D[cmp].counts[i]})`]]));
        r.addEventListener('pointerleave', untip);
      });
    }
    function note() {
      const a = D.ISOR, b = D[cmp], p = $('#n-hist'), B = t => { const e = document.createElement('b'); e.textContent = t; return e; };
      if (fit) return p.replaceChildren('Within ±0.20: Full Fit ', B(F.exact.toFixed(1) + '%'), ', Unseen ', B(a.published.exact_pct.toFixed(1) + '%'), `, of the same ${F.n.toLocaleString('en')} maps.`);
      p.replaceChildren('Within ±0.20: ISOR ', B(a.published.exact_pct.toFixed(1) + '%'), ` of ${a.n.toLocaleString('en')} maps, ${label(cmp)} `, B(b.published.exact_pct.toFixed(1) + '%'), ` of ${b.n.toLocaleString('en')}. Average lean: ISOR `, B((a.bias < 0 ? '−' : '+') + Math.abs(a.bias).toFixed(3)), `, ${label(cmp)} `, B((b.bias < 0 ? '−' : '+') + Math.abs(b.bias).toFixed(3)), '.');
    }
    $$('#fil-hist button').forEach(b => b.addEventListener('click', () => {
      $$('#fil-hist button').forEach(o => o.setAttribute('aria-pressed', o === b));
      cmp = b.dataset.e; move();
    }));
    function move() {
      note(); const id = ++trip, a = cur, b = fit ? own : share(cmp), c = me, d = fit ? studied : own, go = (p, q, k) => q.map((v, i) => p[i] + (v - p[i]) * ease(k));
      tween(calm.matches ? 1 : 480, k => { if (id !== trip) return; cur = go(a, b, k); me = go(c, d, k); if (box.clientWidth) draw(); });
    }
    document.addEventListener('exam', e => { fit = e.detail; move(); });
    note(); onWidth(box, draw);
    onSee(box, () => { if (grow < 1) tween(900, k => { grow = k; draw(); }); });
  }

  return { 'c-miss': miss, 'c-hist': hist };
})();
