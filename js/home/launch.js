/* The way down the page is a road of notes, and scrolling is playing it.
   world.js draws. This file says where the road is, what comes along it and what happens when it lands. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, part = (v, a, b) => clamp((v - a) / (b - a));
  const soft = u => u * u * (3 - 2 * u), out = u => 1 - (1 - u) ** 3, into = u => u * u * u, lin = u => u;
  const land = u => u < .58 ? (u / .58) ** 2.6 : 1 - .055 * Math.sin(Math.PI * (u - .58) / .42) * (1 - (u - .58) / .42); // falls, hits, hops
  const show = (n, v) => { v = v ? 'inherit' : 'hidden'; if (n.style.visibility !== v) n.style.visibility = v; };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), tone = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

  const trip = $('#hero'), film = $('#film'), end = $('#download'), fin = $('#fin'), line = $('.song'), BT = $$('.bt', film), NAME = BT.map(b => b.dataset.n), N = BT.length;
  const cv = $('#bg'); let G = window.DAN.world(cv); if (!G) root.classList.add('flat');
  const PLACES = [['gallery', '#gallery'], ['test', '#test'], ['benchmarks', '#benchmarks'], ['seven', '#seven'], ['more', '#more'], ['changelog', '#changelog'], ['credits', '#credits']].map(([n, q]) => [n, $(q)]);
  const at = n => NAME.indexOf(n), LOOK = .0112, GATE = 8.4; // units of road per ms of song, and between one stop and the next

  /* ---------- What each stop looks like ----------
     hy horizon, jy the line, lw lane (all as shares), cx road, amp hills, dim, blue and warm light, road, flow of the song */
  const BASE = { hy: .53, jy: .86, lw: 1, cx: .5, amp: 3.6, inn: 2.6, off: 9, dim: 1, blue: 1, warm: .8, road: 1, flow: .22 };
  const CAM = {
    title: { hy: .5, warm: 1, cx: .7, lw: 1.18, jy: .84 }, isor: { hy: .72, jy: .94, warm: 1, amp: 4.4, flow: .5 },
    dan: { hy: .33, jy: .755, lw: .94, amp: 1.7, warm: .6, flow: .8, dim: .5 },
    covered: { flow: .72 }, inside: { flow: .72 }, stream: { hy: .5, dim: .6, warm: .5, road: .35, flow: .6 },
    linux: { hy: .42, jy: .9, lw: 1.1, flow: .42, warm: 1, road: .8 }, light: { hy: .64, jy: .92, amp: 4, warm: 1.1, flow: .4 },
    mid: { hy: .2, jy: 1.1, lw: 1.2, amp: 1.9, inn: -1, off: .5, dim: .5, blue: .55, warm: 0, road: 0, flow: .1 },
    // Behind each section, another look at the same land: it gets darker on the way down, and the credits are already at night
    gallery: { hy: .40, amp: 3.1, inn: .4, off: 5, dim: .62, blue: .8, warm: .5, flow: .2 }, test: { hy: .70, amp: 4.6, inn: 1, off: 6, dim: .66, blue: .9, warm: .6, flow: .3 },
    benchmarks: { hy: .14, amp: 1.7, dim: .5, blue: .6, warm: .1, flow: .12 }, seven: { hy: .56, amp: 3.4, inn: .6, off: 6, dim: .6, blue: .5, warm: .85, flow: .25 },
    more: { hy: .22, amp: 1.9, dim: .46, blue: .5, warm: .1 }, changelog: { hy: .78, amp: 2.4, dim: .5, blue: .6, warm: .22, flow: .15 }, credits: { hy: .90, amp: 2.2, inn: 1, off: 5, dim: .8, blue: .55, warm: .4, flow: .2 },
    end: { hy: .43, jy: .77, lw: 3, amp: 1.35, inn: 2.3, off: 6, warm: 1.25, flow: .3 },
  };
  // What is written on the road, half way to the next stop
  const SIGN = { dan: 'Your map', isor: 'How?', covered: 'Your game', linux: 'A window', light: 'Memory' };
  const DISTROS = ['Fedora', 'Bazzite', 'Ubuntu', 'Mint', 'Debian', 'Arch'];

  let W = 1, H = 1, HL = 1, phone = false, step = 1, y0 = 0, y1 = 0, lane = 100, scale = 1;
  let P = 0, p = 0, b = 0, zone = '', spot = 'gallery', raf = 0, last = 0, alive = performance.now(), go = 1, first = true, now = 0;
  const INK = [.965, .937, .91], NIGHT = [.012, .02, .045], STEEL = [.52, .6, .72];
  let A = rgb('#ff6a3d'), B = rgb('#1f8fe6'), NN = rgb('#050a18'), WN = rgb('#d3164f'), CY = rgb('#12acd8'), At = A, Bt = B, Nt = NN, Wt = WN, Ct = CY;

  /* ---------- Things that take their time, and can turn back half way ---------- */
  const X = { flat: 0, old: 0, broke: 0, wall: 0, boom: 0, fin: 0, sign: 1 }, run = {};
  function to(k, v, ms, ease = soft, wait = 0) {
    if (run[k] ? run[k].v === v : X[k] === v) return;
    if (first || calm) { delete run[k]; X[k] = v; return; }
    run[k] = { a: X[k], v, t: -wait, ms: ms * Math.max(.35, Math.abs(v - X[k])), ease };
  }
  // Heavy things follow with a spring
  const spring = (o, t, dt, w, z) => { let live = false; for (const k in t) { const s = o[k] ||= { x: t[k], v: 0 }; if (first || calm) { s.x = t[k]; s.v = 0; continue; } for (let n = Math.ceil(dt / 8), h = dt / n / 1000; n--;) { s.v += (w * w * (t[k] - s.x) - 2 * z * w * s.v) * h; s.x += s.v * h; } if (Math.abs(t[k] - s.x) > .05 || Math.abs(s.v) > .5) live = true; else { s.x = t[k]; s.v = 0; } } return live; };

  /* ---------- The song ---------- */
  let notes = [], len = 1, bar = [0, 348], song = 900, gi = 0, rate = 1.1, rush = 0, kick = 0, Z = 0;
  // Four lanes or seven, in the same road
  let LN = 4, lanes = 1, next_ = null; const X0 = l => -2 + l * 4 / LN, LW = () => 4 / LN, KEYS = { 4: 'DFJK', 7: 'SDF_JKL' }, colour = l => LN === 7 ? [INK, A, INK, CY, INK, A, INK][l] : l % 3 ? INK : A;
  const lit = [0, 0, 0, 0, 0, 0, 0], LOOP = 16400, wrap = i => ((i % len) + len) % len, time = i => Math.floor(i / len) * LOOP + notes[wrap(i)].t;
  const seek = () => { if (!notes.length) return; gi = Math.floor(song / LOOP) * len; while (time(gi) <= song) gi++; };
  const waves = new Float32Array(16), sparks = []; let wi = 0, wj = 0;
  if (calm) { $('#gv-n').textContent = '0684210'; $('#gv-a').textContent = '99.12%'; $('#gv-k').textContent = '128'; $('#gv-j').textContent = 'PERFECT'; }
  const wave = (x, d, s) => { const i = s > .7 ? (wi = (wi + 1) % 2) : 2 + (wj = (wj + 1) % 2); waves.set([x, d, .1, s], i * 4); };
  const burst = (x0, x1, y, d, n, c, v = 1) => { for (let i = 0; i < n && sparks.length < 150; i++) sparks.push({ x: mix(x0, x1, Math.random()), y, d, vx: (Math.random() - .5) * 3.4 * v, vy: (1.6 + Math.random() * 3) * v, vd: Math.random() * 2.2, e: 0, c: i % 3 ? c : INK, s: .035 + Math.random() * .045 }); };
  const gem = $('#h1 .dm'); let beaten = 0;
  const pulse_ = s => { if (!gem?.animate || calm || ql > 1 || now - beaten < 130) return; beaten = now; gem.animate([{ transform: `scale(${1 + .32 * s})` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, .7, .3, 1)' }); };
  function hit(l, s = 1, quiet = deck.song) {
    if (!b && zone === 'trip') pulse_(Math.min(1.2, s)); // quiet: the wave is not its business
    lit[l] = Math.max(lit[l], s); if (calm) return;
    const flat = X.flat > .5; if (!flat || rect.w.x > W * .6) burst(X0(l) + .1 * LW(), X0(l) + .9 * LW(), .05, 0, s > 1 ? 14 : flat ? 2 : 4, colour(l), s > 1 ? 1.5 : .8);
    if (!flat && !quiet) wave(X0(l) + LW() / 2, 0, s > 1 ? 1.3 : .34);
    score(l);
  }

  /* ---------- The music of the page, if it is on ----------
     Then the road is its chart: each note reaches the line when the song strikes it, and the wave on the ground is that beat and not the note.
     The notes of a map come back without music, and at the stop where you pick one. To change, or to catch up after a scroll, they go out and in again */
  const ear = { now: new Float32Array(4), echo: new Float32Array(96), since: 0, much: 0, count: 0 }, deck = { song: false, show: 1, slip: 0, still: 0, v: [], seen: {}, hit: {} }; let hot = false, heard = null;
  const paceOf = () => clamp(cam.flow ? cam.flow.x : .3, .26, .5) * LOOK * 1000; // units of road per second of song
  function listen(dt) {
    const h = heard = calm ? null : window.DAN.music?.hear() || null; if (!h && !ear.much) { deck.v = []; return; }
    if (h) { ear.now.set(h.now); ear.echo.set(h.echo); G?.hear(h.wide); } else for (const a of [ear.now, ear.echo]) for (let q = 0; q < a.length; q++) a[q] *= Math.exp(-dt / 260);
    if (ear.now[3] > .4 && !hot) { hot = true; ear.count++; } else if (ear.now[3] < .22) hot = false;
    ear.much = h ? Math.min(1, ear.much + dt / 900) : Math.max(0, ear.much - dt / 1700); deck.v = h ? h.voices : [];
    for (const v of deck.v) for (const [from, move, act] of [[deck.seen, 0, beat], [deck.hit, deck.slip / paceOf(), tap]]) {
      const t = v.t + move, was = from[v.q], id = v.run; from[v.q] = { t, id }; if (!was || was.id !== id || t < was.t || t - was.t > .4) continue;
      for (const e of between(v, was.t, t)) { act(e, v); if (act === beat && (e[1] > 3 || e[2] > 5)) hop(Math.max(e[1], e[2]) / 9); }
    }
  }
  // The attacks of a voice from one moment to another
  function between(v, a, z) { const E = v.ev, out = []; let lo = 0, hi = E.length; a = Math.max(a, v.from); z = Math.min(z, v.to); while (lo < hi) { const c = lo + hi >> 1; if (E[c][0] <= a * 1000) lo = c + 1; else hi = c; } for (; lo < E.length && E[lo][0] <= z * 1000; lo++) out.push(E[lo]); return out; }
  const keysOf = e => [0, 1, 2, 3].filter(l => e[3] >> l & 1), mid4 = e => { const k = keysOf(e); return k.reduce((s, l) => s + l - 1.5, 0) / k.length; };
  function beat(e) { if (!deck.song || X.flat > .5 || cam.road && cam.road.x < .3) return; const s = e[1] / 9; if (s > .5) kick = Math.max(kick, .42 * s); wave(mid4(e), 0, s > .5 ? .75 + .55 * s : .2 + .3 * Math.max(s, e[2] / 9)); }
  function tap(e, v) { if (!deck.song || deck.show < .5) return; const s = .55 + .5 * Math.max(e[1], e[2]) / 9; for (const l of keysOf(e)) if (e.x !== v.run) hit(l, s, true); }
  // Which notes are on the road. From the stop where you pick a map until its game is out of sight, that map's
  const MINE = { has: n => LN === 7 || n === 'dan' || n === 'covered' || n === 'inside' || n === 'stream' };
  function deal(dt, move, wants) {
    if (deck.song) deck.slip += move; deck.still = Math.abs(P - p) < .004 && Math.abs(rush) < .03 ? deck.still + dt : 0;
    const change = wants !== deck.song, late = deck.song && Math.abs(deck.slip) > .02 && deck.still > 60;
    if (change || late) { deck.show = Math.max(0, deck.show - dt / 130); if (!deck.show) { deck.song = wants; deck.slip = 0; deck.hit = {}; } } else deck.show = Math.min(1, deck.show + dt / 260);
  }

  /* ---------- What the game writes over its notes ---------- */
  const gvS = $('#gv-s'), gvC = $('#gv-c'), gvN = $('#gv-n'), gvA = $('#gv-a'), gvK = $('#gv-k'), gvJ = $('#gv-j'); let pts = 0, combo = 0, acc = [], said = 0, seq = 0;
  function score() {
    const n = NAME[b]; if (zone !== 'trip' || b < at('covered') || b > at('stream')) return;
    const miss = n === 'covered' && X.old > .5 && Math.sin(++seq * 91.7) > -.25; combo = miss ? 0 : combo + 1; pts += miss ? 0 : 320 + Math.min(combo, 100) * 3; acc.push(+!miss); if (acc.length > 70) acc.shift();
    if (now - said < 80 && !miss) return; said = now;
    gvN.textContent = String(pts % 1e7).padStart(7, '0'); gvA.textContent = (acc.reduce((a, c) => a + c, 0) / acc.length * 100).toFixed(2) + '%'; gvA.classList.toggle('bad', miss);
    gvK.textContent = combo > 1 ? combo : ''; gvJ.textContent = miss ? 'MISS' : 'PERFECT'; gvJ.classList.toggle('bad', miss);
  }

  /* ---------- What travels in front: the overlay, OBS, two windows ---------- */
  const obs = $('#obs'), ovl = $('#ovl'), flip = $('#ovl-c'), chat = $('#chat');
  const rect = {}, card = {}; let R = {}, K = {}, F = null, was = {};
  const put = (n, k, x, y, s, r = 0) => { const t = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(4)})${r ? ` rotate(${r.toFixed(2)}deg)` : ''}`; if (was[k] !== t) { was[k] = t; n.style.transform = t; } };

  function fit() {
    const full = { x: 0, y: 0, w: W, h: HL }, head = headOf;
    const cue = phone ? 128 : H < 560 ? 62 : 104, low = H - cue;
    // OBS: a preview of the game, the chat beside it (or below, on a phone)
    const top = Math.max(H * (phone ? .2 : .16), head('stream') + 14), oh = Math.max(180, low - top), talk = phone ? 0 : clamp(W * .17, 190, 320);
    const gh = phone ? W * .56 : Math.min((oh - 38) * (oh > 330 ? .76 : .97), (W * .9 - talk) * .56), gwid = phone ? W * .9 : gh / .5625, ow = gwid + talk + (phone ? 20 : 28), ox = (W - ow) / 2, ph = phone ? Math.min(oh, gh + 38 + 190) : oh;
    F = { obs: [ox, top, ow, ph], in: { x: ox + (phone ? 10 : 14), y: top + 38, w: gwid, h: gh } };
    Object.assign(obs.style, { width: ow + 'px', height: ph + 'px' }); obs.style.setProperty('--ph', gh + 'px'); obs.style.setProperty('--chat', talk + 'px');
    const t0 = head('covered') + 20, w0 = phone ? W * .86 : Math.min(W * .46, (low - t0 - 30) * 1.72), side = W / 2 - 2 * laneFlat({ w: W, h: HL });
    F.old = { w: w0, h: w0 * .55, x: W / 2, y: t0 + 34 + (low - t0 - 34) / 2 };
    R = { full, stream: F.in, gone: { ...F.in, y: H * 1.25 } };
    const iw = phone ? Math.min(W * .74, 330) : Math.min(side * .8, 520), lx = phone ? W * .88 : Math.min(W * .4, (low - head('linux') - 50) * 1.7);
    K = {
      covered: { x: W / 2, y: F.old.y, w: w0 }, inside: { x: phone ? W / 2 : W - side / 2, y: phone ? head('inside') + 20 + iw * .275 : H * .56, w: iw },
      stream: { x: F.in.x + F.in.w * (phone ? .22 : .205), y: F.in.y + F.in.h * .3, w: F.in.w * .37 },
      linux: { x: W / 2, y: head('linux') + 50 + (low - head('linux') - 50) * .47, w: lx }, away: { x: W / 2, y: H * 1.5, w: lx }, above: { x: W / 2, y: -H * .6, w: w0 },
    };
    crack();
  }
  const laneFlat = r => Math.min(r.w * .17, r.h * .088);

  /* The old window, and the lines it breaks along: slanted, like everything here */
  let cells = [], cracks = [];
  function crack() {
    const nx = phone ? 5 : 9, ny = phone ? 5 : 6, f = v => v - Math.floor(v), J = (i, j) => [f(Math.sin(i * 12.9 + j * 78.2) * 43758.5) - .5, f(Math.sin(i * 39.3 + j * 11.1) * 24634.6) - .5];
    const V = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => { const [a, d] = J(i + 1, j + 1); let x = i / nx, y = j / ny; if (i && i < nx) x += a * .07 - (y - .5) * .09; if (j && j < ny) y += d * .1; return [x, y]; }));
    cells = []; cracks = []; const far = q => Math.hypot(q[0] - .5, (q[1] - .42) * .7) / .62, line = (a, c) => { if (far(a) > far(c)) [a, c] = [c, a]; cracks.push([a, c, far(a)]); };
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      if (i < nx && j && j < ny) line(V[j][i], V[j][i + 1]); if (j < ny && i && i < nx) line(V[j][i], V[j + 1][i]);
      if (i < nx && j < ny) { const q = [V[j + 1][i], V[j + 1][i + 1], V[j][i], V[j][i + 1]], c = [q.reduce((s, v) => s + v[0], 0) / 4, q.reduce((s, v) => s + v[1], 0) / 4], [a, d] = J(i + 9, j + 5); cells.push({ q, c, vx: (c[0] - .5) * 1.15 + a * .5, vy: (c[1] - .5) * .5 - .5 + d * .6, w: a * 7 + (c[0] - .5) * 3, g: .5 + d, late: Math.hypot(c[0] - .5, c[1] - .42) * .09 }); }
    }
  }
  function oldWindow() {
    const { w, h, x, y } = F.old, x0 = x - w / 2, y0 = y - h / 2 - 34 - (1 - X.old) * H * 1.2, hh = h + 34, { plate, as, ink, words } = G, t = X.broke * 1.35;
    const px = (u, v) => [x0 + u * w, y0 + v * hh, 0], o = X.broke ? clamp((1 - X.broke) * 3) : 1, body = ink([.035, .05, .09], .94 * o), bar_ = ink([.9, .905, .925], o), red = ink([.77, .17, .11], o), edge = ink([.42, .47, .58], o), rim = ink([.72, .84, 1], .8 * o);
    as(0, 1);
    if (!X.broke) {
      const m = 34 / hh; plate([x0 - 1.5, y0 + hh + 1.5, 0], [x0 + w + 1.5, y0 + hh + 1.5, 0], [x0 - 1.5, y0 - 1.5, 0], [x0 + w + 1.5, y0 - 1.5, 0], edge, edge); plate(px(0, 1), px(1, 1), px(0, m), px(1, m), ink([.035, .05, .09], 1), ink([.05, .075, .13], 1)); plate(px(0, m), px(1, m), px(0, 0), px(1, 0), bar_, bar_);
      const bw = 46 / w; plate(px(1 - bw, m), px(1, m), px(1 - bw, 0), px(1, 0), red, red); text('DanOverlay', x0 + 14, y0 + 17, 15, ink([.1, .11, .14], 1)); as(0, 1);
      const cx = x0 + w - 23, cy = y0 + 17, thin = (a, c, e, f2, k) => { const dx = e - a, dy = f2 - c, l = Math.hypot(dx, dy) || 1, nx = -dy / l * .9, ny = dx / l * .9; plate([a - nx, c - ny, 0], [a + nx, c + ny, 0], [e - nx, f2 - ny, 0], [e + nx, f2 + ny, 0], k, k); }, dk = ink([.1, .11, .14], 1), wh = ink([1, 1, 1], 1);
      thin(cx - 5, cy - 5, cx + 5, cy + 5, wh); thin(cx - 5, cy + 5, cx + 5, cy - 5, wh); thin(cx - 97, cy, cx - 87, cy, dk); thin(cx - 51, cy - 5, cx - 41, cy - 5, dk); thin(cx - 51, cy + 5, cx - 41, cy + 5, dk); thin(cx - 51, cy - 5, cx - 51, cy + 5, dk); thin(cx - 41, cy - 5, cx - 41, cy + 5, dk);
      // it cracks as you go on
      const f = part(p, at('covered') + .1, at('covered') + .47); if (f) for (const [a, c, d] of cracks) { const u = part(f, d * .8, d * .8 + .2); if (u) { const q = px(...a), r = px(mix(a[0], c[0], u), mix(a[1], c[1], u)); thin(q[0], q[1], r[0], r[1], ink([1, 1, 1], .9)); } }
      return;
    }
    for (const s of cells) { const u = Math.max(0, t - s.late), c = px(...s.c), dx = s.vx * W * .5 * u, dy = s.vy * H * .62 * u + H * 1.28 * u * u, a = s.w * u, co = Math.cos(a), si = Math.sin(a), q = s.q.map(v => { const z = px(...v), ex = z[0] - c[0], ey = z[1] - c[1]; return [c[0] + dx + ex * co - ey * si, c[1] + dy + ex * si + ey * co, 0]; }), bar = s.c[1] < .13, k = bar ? s.c[0] > .9 ? red : bar_ : ink(tone([.07, .1, .17], [.2, .3, .46], s.g), .96 * o), grow = v => { const ex = v[0] - c[0] - dx, ey = v[1] - c[1] - dy, l = Math.hypot(ex, ey) || 1; return [v[0] + ex / l * 1.6, v[1] + ey / l * 1.6, 0]; }; plate(...q.map(grow), rim, rim); plate(...q, k, k); }
  }
  const text = (s, x, y, h, c, mid) => { const w = G.words[s]; if (!w) return; const l = w[4] * h; if (mid) x -= l / 2; G.as(2, 1); G.plate([x, y + h * .55, 0], [x + l, y + h * .55, 0], [x, y - h * .5, 0], [x + l, y - h * .5, 0], c, c, w[0], w[3], w[2], w[1]); };

  /* About 270 MB as 272 notes, around one megabyte each. 75 stay: the release notes of 4.0, playing osu! */
  const pile = Array.from({ length: 272 }, (_, i) => { const r = Math.sin(i * 127.1) * 43758.5, q = r - Math.floor(r), s = Math.sin(i * 311.7) * 24634.6, u = s - Math.floor(s); return { c: i % 17, r: Math.floor(i / 17), q, u }; });
  { const order = [...pile].sort((a, c) => Math.hypot(a.c - 8, (a.r - 7.5) * 1.6) - Math.hypot(c.c - 8, (c.r - 7.5) * 1.6)); order.forEach((n, i) => { n.k = i < 75 ? i : -1; }); }
  function wall() {
    const top = headOf('light') + 20, low = H - (phone ? 136 : 118), room = low - top, gw_ = Math.min(W * (phone ? .92 : .62), room * 2.3), u = gw_ / 17, v = Math.min(u * .56, room / 16.4), cx = W / 2, cy = top + room * .5, { as, ink, plate } = G; as(0, 1);
    for (const n of pile) {
      // they rain into place, column by column
      const t = clamp(X.wall * 1.9 - (15 - n.r) * .039 - n.q * .28 - .05), a = land(clamp(t)); if (t <= 0) continue;
      let x = cx + (n.c - 8) * u, y = cy + (n.r - 7.5) * v - (1 - a) * H * 1.1, o = 1, r = 0, w = u * .84, h = v * .72, c = n.k >= 0 ? A : STEEL, dark = tone(c, NIGHT, .55);
      if (X.boom) {
        if (n.k >= 0) { const e = soft(part(X.boom, .16 + n.q * .16, .66 + n.q * .3)), kx = n.k % 15, ky = Math.floor(n.k / 15), bu = u * 1.06, bv = v * 1.3; x = mix(x, cx + (kx - 7) * bu, e); y = mix(y, cy + (ky - 2) * bv, e); w = mix(w, bu * .86, e); h = mix(h, bv * .76, e); }
        else { const e = X.boom * 1.25, dx = (n.c - 8) / 8.5 + (n.q - .5) * .8, dy = (n.r - 7.5) / 8 - .5 + (n.u - .5) * .7; x += dx * W * .62 * e; y += dy * H * .5 * e + H * 1.25 * e * e; r = (n.q - .5) * 9 * e; o = clamp(3.2 - 3.2 * X.boom); if (o <= 0) continue; }
      }
      const co = Math.cos(r), si = Math.sin(r), sk = h * .22, q = (ex, ey) => [x + ex * co - ey * si, y + ex * si + ey * co, 0], k = ink(c, o), e = h * .26;
      plate(q(-w / 2 - sk, h / 2 + e), q(w / 2 - sk, h / 2 + e), q(-w / 2 - sk * .4, h / 2 - e), q(w / 2 - sk * .4, h / 2 - e), ink(dark, o), ink(dark, o)); plate(q(-w / 2 - sk, h / 2), q(w / 2 - sk, h / 2), q(-w / 2 + sk, -h / 2), q(w / 2 + sk, -h / 2), k, k);
    }
  }
  const heads = {}, headOf = n => heads[n] ||= (() => { const t = $('.tx', BT[at(n)]); return t.offsetTop + t.offsetHeight; })();

  /* ---------- The road, from the far end to the feet ---------- */
  const ROWS = 14;
  function road(o, far, view) {
    const { lie, stand, as, ink, words } = G; if (o < .01) return; as(0, 0);
    const near = view.q[0] > .01 ? -2.7 : -3, dep = i => near + (far - near) * (i / ROWS) ** 1.7, gone = d => Math.max(0, 1 - (Math.max(0, d) / far) ** 1.4), strip = (x0, x1, y, c, a, far_ = c) => { for (let i = ROWS; i--;) { const q = dep(i), r = dep(i + 1), at = d => ink(far_ === c ? c : tone(c, far_, clamp(d / 11)), a * o * gone(d)); lie(x0, x1, q, r, y, at(q), at(r)); } };
    strip(-2.02, 2.02, 0, NIGHT, .86);
    for (let l = 0; l < LN; l++) if (lit[l] > .02) lie(X0(l), X0(l + 1), 0, 7, .002, ink(LN === 7 ? tone(A, colour(l), .6) : l % 3 ? tone(A, INK, .45) : A, .42 * lit[l] * o), ink(WN, 0));
    for (let l = 1; l < LN; l++) strip(X0(l) - .008, X0(l) + .008, .003, INK, .2 * lanes);
    for (const x of [-2.02, 2.02]) { strip(x - .07, x + .07, .003, A, .15, WN); strip(x - .017, x + .017, .004, A, .95, WN); }
    const pace = paceOf(), V = deck.song && deck.v[0], [bo, bl] = V ? [V.first, 60000 / V.bpm] : bar, at_ = V ? V.t * 1000 : song, U = V ? pace / 1000 : LOOK, T4 = bl * 4; for (let k = Math.ceil((at_ - bo) / T4), i = 0; i < 12; i++, k++) { const d = (bo + k * T4 - at_) * U - deck.slip; if (d > far) break; if (d > near) lie(-2, 2, d - .012, d + .012, .003, ink(INK, .15 * o * gone(d) * deck.show)); }
    // keys
    for (let l = 0, u = LW(); l < LN; l++) {
      const x = X0(l), k = lit[l]; as(0, 0); lie(x + .06 * u, x + .94 * u, -.82, -.2, .003, ink(INK, .2 * o)); lie(x + .06 * u + .015, x + .94 * u - .015, -.805, -.215, .004, ink(tone(NIGHT, colour(l), .07 + .85 * clamp(k)), o));
      const g = words[KEYS[LN][l]], c = ink(k > .4 ? [.08, .05, .03] : INK, .82 * o * lanes); if (g) { as(2, 0); const w = .15 * g[4] * Math.min(1, u * 1.25), h = .3 * Math.min(1, u * 1.25), m = x + u / 2; G.plate([m - w, .006, -.51 - h / 2], [m + w, .006, -.51 - h / 2], [m - w, .006, -.51 + h / 2], [m + w, .006, -.51 + h / 2], c, c, g[0], g[3], g[2], g[1]); } else lie(x + u * .28, x + u * .72, -.56, -.5, .006, c);
    }
    // notes and signs, far ones first
    const signs = []; if (view.signs) for (let i = b; i < Math.min(N - 1, b + 1); i++) { const s = SIGN[NAME[i + 1]], d = (i + .5 - p) * GATE - lean; if (s && d > -1.2 && d < far) signs.push([d, s]); }
    signs.sort((a, c) => a[0] - c[0]);
    const note = (l, d, hold) => {
      while (signs.length && signs[signs.length - 1][0] > d) sign(...signs.pop(), far, o);
      const a = clamp((far - d) / (far * .3)) * o * deck.show * lanes, c = colour(l), u = LW(), x = X0(l) + .07 * u, q = x + .86 * u, s = tone(c, NIGHT, .6), h = .12; as(0, 0);
      if (hold) lie(x + .14 * u, q - .14 * u, d, Math.min(far, d + hold), .02, ink(c, .4 * a));
      if (d < 11 && !view.small) { as(1, 0); lie(x - .22, q + .22, d - .32, d + .55, .005, ink(c, .17 * a)); as(0, 0); }
      stand(x, q, 0, h, d, ink(tone(c, NIGHT, .72), a), ink(s, a)); lie(x, q, d, d + .3, h, ink(c, a)); lie(x, q, d + .245, d + .3, h + .002, ink([1, 1, 1], .4 * a));
    };
    if (deck.song) for (let j = deck.v.length; j--;) { const v = deck.v[j], go_ = v.t + deck.slip / pace, E = between(v, go_, go_ + far / pace); for (let i = E.length; i--;) if (E[i].x !== v.run) for (const l of keysOf(E[i])) note(l, (E[i][0] / 1000 - v.t) * pace - deck.slip); }
    else { let z = gi; while (notes.length && z - gi < 400 && (time(z) - song) * LOOK < far) z++; for (let i = z; i-- > gi;) { const n = notes[wrap(i)]; if (n.x !== i) note(n.l, (time(i) - song) * LOOK, n.e ? (n.e - n.t) * LOOK : 0); } }
    while (signs.length) sign(...signs.pop(), far, o);
    if (view.names) names(far, o);
    // the line
    const hot = Math.max(...lit); as(3, 0); lie(-2.5, 2.5, -.26, .26, .006, ink(A, (.5 + .4 * hot) * o)); as(0, 0); lie(-2.03, 2.03, -.034, .034, .012, ink(tone(A, INK, .5 + .3 * hot), o));
    for (const s of sparks) { const e = 1 - s.e, r = s.s * (.4 + e); stand(s.x - r * 1.5, s.x + r * 1.5, s.y, s.y + r * 1.3, s.d, ink(s.c, e * o), ink(s.c, e * o)); }
  }
  function sign(d, s, far, o) {
    const g = G.words[s]; if (!g) return; const a = clamp((far - d) / 6) * clamp((d + 1) * 1.3) * o * X.sign, { stand, as, ink } = G, h = .86, w = Math.min(1.86, g[4] * h * .5), hh = w / g[4] * 2;
    as(0, 0); stand(-2.02, 2.02, .16, 1.3, d, ink(NIGHT, .9 * a), ink(NIGHT, .78 * a)); stand(-2.02, 2.02, .14, .2, d, ink(A, a)); stand(-2.02, 2.02, 1.27, 1.31, d, ink(A, .8 * a)); stand(-2.02, -1.96, 0, 1.31, d, ink(A, a)); stand(1.96, 2.02, 0, 1.31, d, ink(A, a));
    as(2, 0); stand(-w, w, .735 - hh * .52, .735 + hh * .5, d, ink(INK, a), ink(INK, a), g[0], g[3], g[2], g[1]);
  }
  // The systems it runs on go by at both sides
  let trip_ = 0; function names(far, o) { const { stand, as, ink, words } = G, gap = 4.4, L = gap * DISTROS.length; DISTROS.map((s, i) => [(((i * gap - trip_) % L) + L) % L - 1.2, s, i]).sort((a, c) => c[0] - a[0]).forEach(([d, s, i]) => { const g = words[s]; if (!g) return; const a = clamp((L - 1.2 - d) / 7) * clamp((d + 1.2) * 1.4) * o, h = .95, w = g[4] * h, u = phone ? 2.5 : 6, x = i % 2 ? u : -u - w; as(2, 0); stand(x, x + w, .35, .35 + h * 1.06, d, ink(INK, a), ink(INK, a), g[0], g[3], g[2], g[1]); as(0, 0); stand(x, x + w, .16, .22, d, ink(A, a)); }); }

  /* ---------- One frame ---------- */
  const cam = {}, mouse = [0, 0, 0], ptr = { x: 0, y: 0, on: 0 };
  // The name, where the heading is. It rises from behind the line of the horizon, and sets when you leave
  const persp = c => { const jy = c.jy * H, hy = c.hy * H, l = lane * c.lw * (1 + .05 * kick), q = .26; return { p: [c.cx * W, jy + kick * 7, l, (jy - hy) * q], q: [q, sway * W * .05, bend, 0], glow: [c.cx * W + sway * W * .03, hy, c.blue, c.warm * (1 + .1 * ear.now[0] + .4 * ear.now[1]) + kick * .4] }; };
  const flatly = r => { const l = laneFlat(r); return { p: [r.x + r.w / 2, r.y + r.h * .82, l, r.h * .085], q: [0, 0, 0, 0], glow: [r.x + r.w / 2, r.y + r.h * .5, .8, 0] }; };
  let sway = 0, swayT = 0, bend = 0, lean = 0, idle = 0;
  function view(r, v, o) {
    const e = { ...r, ...v, z: Z, t: calm ? 3 : now / 1000, stars: Math.min(1, .3 + .7 * o.dim) * (zone === 'mid' && spot !== 'credits' ? .8 : 1), ear, a: A, b: B, n: NN, w3: WN, c3: CY, body: zone === 'mid' ? .42 : 1, land: o.land, cell: o.cell, dim: o.dim, mouse: o.mouse || [0, 0, 0], waves: o.waves || QUIET };
    G.begin(); road(o.road, o.far, { q: v.q, signs: o.signs, names: o.names, small: o.small }); if (o.more) o.more(); G.paint(e);
  }
  const QUIET = new Float32Array(16), FAR = 20;
  let fresh = false;
  function draw() {
    if (!G) return; if (!fresh) sizeNow();
    const c = {}; for (const k in cam) c[k] = cam[k].x;
    const back = persp(c), r = { x: rect.x.x, y: rect.y.x, w: rect.w.x, h: rect.h.x }, whole = r.w > W - 1 && r.h > H - 1 && Math.abs(r.x) < 1, inn = zone === 'trip' && r.y < H && b >= at('covered') - 1 && b <= at('linux'), cell = (phone ? 12 : W > 2200 ? 19 : 15) * QL[ql].cell;
    const m = soft(X.flat), alone = zone !== 'trip' || !inn || whole;
    const extra = () => { if (X.old > 0 && X.broke < 1 && F) oldWindow(); if (X.wall > 0) wall(); };
    // pointer: where it falls on the ground
    const e = back.p[1] - ptr.y, fall = back.p[3] - .26 * e; if (ptr.on && fall > 2) { const d = e / fall; mouse[0] = ((ptr.x - back.p[0] - back.q[1]) * (1 + .26 * d) + back.q[1]) / back.p[2]; mouse[1] = d; mouse[2] = mix(mouse[2], .8, .08); } else mouse[2] *= .92;
    if (alone && (!inn || !m)) view({ x: 0, y: 0, w: W, h: HL }, back, { land: [c.amp, c.inn, c.off, 1], cell, dim: c.dim, road: c.road, far: FAR, signs: zone === 'trip', names: NAME[b] === 'linux' && zone === 'trip', mouse, waves, more: extra });
    else {
      if (!alone) view({ x: 0, y: 0, w: W, h: HL }, back, { land: [c.amp, c.inn, c.off, 1], cell, dim: c.dim, road: c.road, far: FAR, names: NAME[b] === 'linux', mouse, waves });
      // the road stands up and becomes the game
      const f = flatly(whole ? { x: 0, y: 0, w: W, h: HL } : r), u = whole ? m : 1, mx = (a, d) => a.map((v, i) => mix(v, d[i], u)), v = { p: mx(back.p, f.p), q: mx(back.q, f.q), glow: mx(back.glow, f.glow) }, s = r.h / H;
      view(whole ? { x: 0, y: 0, w: W, h: HL } : r, v, { land: [mix(c.amp, 1.9, u), mix(c.inn, 3, u), mix(c.off, 5, u), 1], cell: Math.max(6, cell * (whole ? 1 : clamp(s * 1.15, .4, 1))), dim: mix(c.dim, .62, u), road: 1, far: mix(FAR, whole ? (v.p[1] - headOf(NAME[b] === 'covered' || NAME[b] === 'inside' ? NAME[b] : 'covered') + 8) / (H * .085) : 11.5, u), small: s < .7, signs: !m, more: whole ? extra : null });
    }
  }

  function places() {
    if (!F) return;
    const r = { x: rect.x.x, y: rect.y.x, w: rect.w.x, h: rect.h.x }, on = zone === 'trip', n = NAME[b], s = r.w / R.stream.w;
    // OBS comes in with the game as the camera steps back, and falls out of the way
    const near = on && (n === 'stream' || n === 'inside' && r.w < W - 2 || n === 'linux' && r.y < H && r.w < W - 2); show(obs, near); if (near) put(obs, 'obs', F.obs[0] + r.x - R.stream.x - (F.obs[0] - R.stream.x) * (1 - s), F.obs[1] + r.y - R.stream.y - (F.obs[1] - R.stream.y) * (1 - s), s);
    // what the game writes, at the size of the game
    const game = on && (n === 'covered' || n === 'inside' || n === 'stream') && X.flat > .6, z = laneFlat({ w: r.w, h: Math.min(r.h, H) }) / laneFlat({ w: W, h: H }), zs = Math.max(z, phone ? .5 : z); show(gvS, game); show(gvC, game && n !== 'covered');
    if (game) { put(gvS, 'gs', r.x + (phone ? 14 : 26 * z + r.w * .012), r.y + Math.min(r.h, H) - 92 * zs - (r.w > W - 2 ? phone ? 60 : 24 : 0), zs); put(gvC, 'gc', r.x + r.w / 2, r.y + Math.min(r.h, H) * (phone && r.w > W - 2 ? .56 : .4), z); }
    const v = card.w ? card.w.x : 1; show(ovl, on && b >= at('covered') && b <= at('light') && card.y.x < H * 1.4 && card.y.x > -H * .59);
    put(ovl, 'ov', card.x.x - v / 2, card.y.x - v * .275 - (n === 'covered' ? (1 - X.old) * H * 1.2 : 0), v / W0); if (was.ry !== card.ry.x) { was.ry = card.ry.x; flip.style.transform = `rotateY(${card.ry.x.toFixed(1)}deg)`; }
  }
  // The big words: each one floats on its own (launch.css), and with music each beat is for the next one
  const WORDS = BT.map(n => {
    const out = [];
    for (const h of $$('.tx :is(h1, h2, .big)', n)) {
      if (h.matches('.isor')) { out.push(...$$('span', h)); continue; }
      for (const c of [...h.childNodes]) {
        if (c.nodeType === 1) { if (c.tagName !== 'BR') { c.classList.add('w'); out.push(c); } continue; }
        c.replaceWith(...c.textContent.split(/(\s+)/).filter(Boolean).map(t => { if (!t.trim()) return ' '; const w = document.createElement('span'); w.className = 'w'; w.textContent = t; out.push(w); return w; }));
      }
    }
    out.forEach((w, i) => { w.style.setProperty('--w', i); if (w.classList.contains('w')) w.style.setProperty('--dr', Math.min(1.15, 6.5 / w.textContent.length).toFixed(2) + 'deg'); w.e = 0; }); return out;
  });
  let turnOf = 0, moved = null;
  function hop(s) { const w = zone === 'trip' && WORDS[b]; if (w && w.length) w[turnOf++ % w.length].e = .45 + .55 * s; }
  function pulse(dt) {
    const ws = zone === 'trip' && ear.much ? WORDS[b] : null; if (moved && moved !== ws) { for (const w of moved) { w.style.scale = ''; w.e = w.s = 0; } } moved = ws; if (!ws) return;
    for (const w of ws) { w.e *= Math.exp(-dt / 230); w.s = mix(w.s || 0, w.e, 1 - Math.exp(-dt / 28)); w.style.scale = (1 + .006 * ear.now[1] + .042 * w.s).toFixed(4); }
  }
  const W0 = 900; let dozing = false, resting = false, covered = 0;
  const bar_w = () => { if (was.top !== scrollY) { was.top = scrollY; line.style.transform = `scaleX(${(scrollY / Math.max(1, root.scrollHeight - innerHeight)).toFixed(4)})`; } };

  function frame(t) {
    raf = 0; if (document.hidden) return;
    // Behind the long sections, a phone keeps the picture it has: nobody is looking at it, and reading should cost nothing
    if (resting && !first) { turn(); if (zone === 'mid' && resting) return bar_w(); resting = false; last = 0; }
    const cap = QL[ql].f; if (cap && last && t - last < cap - 6 && !first) { raf = requestAnimationFrame(frame); return; }
    // Nobody around: the road stops and only the stars go on, at a slower pace
    if (dozing && last && t - last < (ear.much ? 30 : 40) && !first) { raf = requestAnimationFrame(frame); return; }
    if (zone === 'mid' && P === p && last && t - last < (phone ? 46 : 30) && !first) { raf = requestAnimationFrame(frame); return; }
    const gap = t - (last || t), dt = Math.min(50, gap || 16); last = t; now = t; let live = false;
    if (!dozing && gap && zone !== 'mid') sense(gap);
    if (Math.abs(P - p) > 1.6) p = P - Math.sign(P - p) * .7; const p0 = p; p = calm ? Math.round(P) : Math.abs(P - p) < .0006 ? P : p + (P - p) * (1 - Math.exp(-dt / 62)); if (p !== P) live = true;
    turn(); const n = zone === 'trip' ? NAME[b] : zone, tgt = { ...BASE, ...CAM[n], ...(n === 'mid' ? CAM[spot] : null) };
    if (phone) { tgt.lw *= n === 'end' ? .78 : 1; if (n === 'title') { tgt.cx = .5; tgt.hy = H < 720 ? .7 : .62; tgt.jy = .93; tgt.lw = .86; } if (n === 'dan') { tgt.hy = H < 720 ? .64 : .56; tgt.jy = .81; } if (n === 'isor') { tgt.hy = .63; tgt.jy = .9; } } else if (n === 'dan' && W <= 1080) { tgt.cx = .32; tgt.hy = .36; }
    const k = first || calm ? 1 : 1 - Math.exp(-dt / (n === 'mid' ? 260 : 210)); for (const q in tgt) { const s = cam[q] ||= { x: tgt[q] }, d = tgt[q] - s.x; if (Math.abs(d) > .0008) { s.x += d * k; live = true; } else s.x = tgt[q]; }
    for (const q in run) { const r = run[q]; r.t += dt; const u = clamp(r.t / r.ms); X[q] = mix(r.a, r.v, r.ease(u)); if (u >= 1) { X[q] = r.v; delete run[q]; } live = true; }
    // the song: its own pace, and what you scroll
    listen(dt); const rest = t - alive > 15000 && !heard; go = calm ? 0 : clamp(go + (rest ? -dt / 1400 : dt / 500)); rush *= Math.exp(-dt / 170); kick *= Math.exp(-dt / 150); if (Math.abs(rush) < .01) rush = 0; if (kick < .004) kick = 0;
    const ds = dt * cam.flow.x * go * (n === 'dan' ? rate / 1.1 : 1) + (p - p0) * GATE / LOOK + rush * dt, m = soft(X.flat); deal(dt, ((p - p0) * GATE + rush * dt * LOOK) * (MINE.has(n) ? 0 : 1), !!(heard && heard.voices.length && !MINE.has(n))); song += ds; Z += ds * LOOK * mix(1, .16, m); trip_ += ds * LOOK;
    if (next_) { lanes -= dt / 170; if (lanes <= 0) { lanes = 0; notes = next_.list; len = notes.length || 1; bar = next_.bar || bar; LN = next_.n; next_ = null; lit.fill(0); seek(); } live = true; } else if (lanes < 1) { lanes = Math.min(1, lanes + dt / 260); live = true; }
    if (notes.length) { let q = 0; while (time(gi) <= song && q++ < 60) { const i = gi++; if (notes[wrap(i)].x !== i && !deck.song) hit(notes[wrap(i)].l, .8); } while (gi && time(gi - 1) > song && q++ < 200) gi--; }
    for (let l = 0; l < 7; l++) lit[l] = lit[l] < .015 ? 0 : lit[l] * Math.exp(-dt / 110);
    for (let i = 0; i < 16; i += 4) if (waves[i + 3] > .01) { waves[i + 1] -= ds * LOOK; waves[i + 2] += dt * .0088; waves[i + 3] *= Math.exp(-dt / 620); live = true; } else waves[i + 3] = 0;
    for (let i = sparks.length; i--;) { const s = sparks[i], h = dt / 1000; s.e += h / .62; s.vy -= 9 * h; s.x += s.vx * h; s.y = Math.max(0, s.y + s.vy * h); s.d += s.vd * h; if (s.e >= 1) sparks.splice(i, 1); }
    sway += (swayT - sway) * (1 - Math.exp(-dt / 260)); if (Math.abs(swayT - sway) > .002) live = true; bend = calm ? 0 : Math.sin(Z * .045) * .5 * (1 - m);
    if (F) {
      const q = n === 'stream' ? R.stream : zone === 'trip' && b > at('stream') ? R.gone : R.full; if (spring(rect, q, dt, q === R.full ? 11 : 8.5, .86)) live = true;
      const c = K[n] || (b < at('covered') ? K.above : K.away); if (spring(card, { x: c.x, y: c.y, w: c.w, ry: n === 'linux' && (calm || Math.floor((t - came) / 3200) % 2) ? 180 : 0 }, dt, 9.5, .8)) live = true;
    }
    idle = b || p > .02 || zone !== 'trip' ? 0 : idle + dt; { const u = (idle - 2600) % 4400 / 1500; lean = calm || idle < 2600 || u > 1 ? 0 : 1.7 * Math.sin(Math.PI * u) ** 2; }
    draw(); places(); pulse(dt); first = false; bar_w(); live ||= sparks.length > 0 || lit.some(v => v) || kick > 0 || rush !== 0;
    if (zone !== 'mid') covered = t; resting = t - covered > 1500 && ql > 2 && !heard; if (resting) { last = 0; return; }
    dozing = !calm && (heard ? t - alive > 15000 : !(go > 0 || live)); if (!calm || live) raf = requestAnimationFrame(frame); else last = 0; if ((dozing || !raf) && !root.classList.contains('still')) root.classList.add('still');
  }
  const wake = () => { if (dozing) { dozing = false; root.classList.remove('still'); } if (raf) return; raf = requestAnimationFrame(frame); root.classList.remove('still'); }, touch = () => { alive = performance.now(); wake(); };

  /* ---------- From one stop to the next ---------- */
  // Someone going down in a hurry is not shown the words of every stop on the way, only those of the one where they slow down: those words are
  // huge, and drawing eleven screens of them at once is what made the page choke
  let passing = false, came = 0;
  const dress = () => BT.forEach((n, i) => { n.classList.toggle('on', i === b && zone === 'trip' && !passing); n.classList.toggle('gone', i < b); n.inert = i !== b; root.classList.toggle('at-start', zone === 'trip' && !b); });
  function turn() {
    const y = scrollY, r = end.getBoundingClientRect(), z = y > y1 + H * .34 ? r.top < H * .6 && r.bottom > H * .4 ? 'end' : 'mid' : 'trip', on = fin.classList.contains('on'), here = r.top < H * (on ? .45 : .12); if (here !== on) finish(here);
    if (z !== zone) { const was_ = zone; zone = z; dress(); root.classList.toggle('in-trip', z === 'trip'); root.classList.toggle('at-end', z === 'end'); to('sign', +(z === 'trip'), 200); arrive(was_ && !first); }
    if (zone === 'mid') { let s = PLACES[0][0]; for (const [n, el_] of PLACES) if (el_.getBoundingClientRect().top < H * .55) s = n; if (s !== spot) { spot = s; covered = now; resting = false; } }
    if (zone !== 'trip') { passing = false; return; }
    const lag = Math.abs(P - p), hurry = !calm && !first && (passing ? lag > .1 : lag > .34); if (hurry !== passing) { passing = hurry; dress(); }
    let i = b; while (i < N - 1 && p > i + .51) i++; while (i > 0 && p < i - .51) i--;
    if (i === b && !first) return; const d = i - b, one = Math.abs(d) === 1 && !first && !calm; b = i; dress(); arrive(one, d); ticks(); document.dispatchEvent(new CustomEvent('beat', { detail: NAME[b] }));
  }
  function arrive(one, d = 1) {
    const n = zone === 'trip' ? NAME[b] : zone, i = zone === 'trip' ? b : -1, game = i >= at('covered') && i <= at('stream'); came = now;
    if (one && zone === 'trip') {
      rush = d > 0 ? 1.1 : -.9;
      if (d > 0) { kick = 1; for (let l = 0; l < 4; l++) n === 'isor' ? setTimeout(() => { if (NAME[b] === 'isor') { hit(LN === 7 ? l * 2 : l, 1.4); kick = .8; wake(); } }, 210 + l * 95) : lit[l] = 1; if (n !== 'isor' && !game) { wave(0, 0, 1.4); burst(-2, 2, .1, 0, 34, A, 1.7); } }
    }
    to('flat', +game, 620, soft);
    to('old', +(i >= at('covered') && (n === 'covered' || X.broke > 0 || run.broke || n === 'inside')), n === 'covered' ? 620 : 300, n === 'covered' ? land : soft, n === 'covered' && one ? 260 : 0);
    to('broke', +(i > at('covered')), i > at('covered') ? 1350 : 520, lin);
    if (n === 'inside' && one && d > 0) { kick = 1.3; combo = 0; }
    // All of it falls first, and a moment later most of it is gone
    const falls = n === 'light' && one && d > 0; to('wall', +(n === 'light'), falls ? 1500 : 420, lin, falls ? 120 : 0); to('boom', +(n === 'light'), n === 'light' ? 1500 : 620, n === 'light' ? out : soft, falls ? 2100 : 0);
    chat.classList.toggle('on', n === 'stream'); ovl.classList.toggle('framed', i >= at('linux')); ovl.classList.toggle('picked', n === 'stream');
    cueing();
  }
  function finish(on) {
    fin.classList.toggle('on', on); if (!on) return; root.classList.add('got'); if (!first && !calm && zone === 'end') [430, 610].forEach((ms, k) => setTimeout(() => { kick = 1.2; for (const l of [k * 2, k * 2 + 1]) lit[l] = 1.3; burst(k * 2 - 2, k * 2, .1, 0, 40, k ? INK : A, 2); wave(k ? 1 : -1, 0, 1.5); touch(); }, ms));
  }

  /* ---------- What comes next, said when someone stops ---------- */
  const cue = $('#cue'), word = $('span', cue), tk = $$('#tks a'); let timer = 0;
  const ticks = () => tk.forEach((a, i) => { a.classList.toggle('f', i <= b); if (i === b) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current'); });
  function cueing() { cue.classList.remove('on'); clearTimeout(timer); if (zone !== 'trip') return; const s = BT[b].dataset.next; if (s) timer = setTimeout(() => { word.textContent = fine ? s : s.replace('Scroll', 'Swipe'); cue.classList.add('on'); cue.classList.toggle('first', !b); }, first ? 700 : b ? 2300 : 500); }
  const stop = i => scrollTo({ top: y0 + i * step, behavior: calm || Math.abs(i - b) > 2 ? 'instant' : 'smooth' });
  cue.addEventListener('click', e => { e.preventDefault(); if (b < N - 1) stop(b + 1); else end.scrollIntoView(); });
  tk.forEach((a, i) => a.addEventListener('click', e => { e.preventDefault(); stop(i); }));
  const byName = h => { const i = at(h.slice(1)); if (i >= 0) { stop(i); return true; } };
  $$('a[href^="#"]').forEach(a => { if (!a.closest('#tks, #cue')) a.addEventListener('click', e => { if (byName(a.hash)) e.preventDefault(); }); });

  /* ---------- Size, input, start ---------- */
  // Changing the size of a canvas empties it, so it is done just before it is painted again and never in between
  function size() { fresh = false; }
  /* How much this machine can do. It starts where it looks reasonable and goes down as soon as the frames say so: fewer pixels, shorter rays, fewer
     stars, larger diamonds, and in the end fewer frames. What counts is the usual frame, not the worst one: a single long wait says nothing */
  const QL = [{ s: 1, y: [19, 6], c: 1, cell: 1, f: 0 }, { s: .82, y: [15, 5], c: .7, cell: 1, f: 0 }, { s: .64, y: [12, 4], c: .5, cell: 1.25, f: 0 }, { s: .5, y: [10, 3], c: .3, cell: 1.5, f: 32 }, { s: .4, y: [8, 2], c: .15, cell: 2, f: 60 }];
  let ql = 0, gaps = [], skip = 60, slowly = 0, was_slow = false; const last_ = QL.length - 1;
  function level(n) { ql = Math.min(last_, n); const q = QL[ql]; scale = q.s; if (G) { G.steps = q.y; G.crowd = q.c; } gaps = []; skip = 12; root.classList.toggle('lite', ql > 1); if (root.classList.toggle('slow', ql > 2) !== was_slow) { was_slow = ql > 2; document.dispatchEvent(new Event('slow')); } try { sessionStorage.setItem('q', ql); } catch { /* private window */ } size(); }
  function sense(gap) { if (skip) { skip--; return; } gaps.push(gap); if (gaps.length < 18) return; const m = [...gaps].sort((a, c) => a - c)[9]; gaps = []; slowly = m > Math.max(24, QL[ql].f * 1.4) ? slowly + 1 : 0; if (ql < last_ && slowly > (m > 45 ? 0 : 2)) { slowly = 0; level(ql + (m > 90 ? 3 : m > 45 ? 2 : 1)); } }
  function sizeNow() { fresh = true; G.size(W, HL, scale * Math.min(devicePixelRatio || 1, phone ? 1.5 : 1.25, Math.sqrt(G.pixels / (W * HL)))); }
  function lay() {
    const w = root.clientWidth, h = film.offsetHeight, l = cv.offsetHeight || h; W = w; H = h; HL = Math.max(h, l); phone = W <= 1080 && H > W; lane = phone ? W * .16 : Math.min(W * .062, H * .112);
    y0 = trip.offsetTop; step = (trip.offsetHeight - H) / (N - 1); y1 = y0 + (N - 1) * step; for (const k in heads) delete heads[k]; was = {}; size(); first = true; fit(); read(); wake();
  }
  const read = () => { P = clamp((scrollY - y0) / step, 0, N - 1); };
  addEventListener('scroll', () => { read(); touch(); }, { passive: true });
  let sized = '', rt = 0; const resized = () => { const s = [root.clientWidth, film.offsetHeight, cv.offsetHeight].join(); if (s === sized) return; sized = s; const keep = zone === 'trip' && scrollY > 4 ? p : -1; lay(); if (keep >= 0) { scrollTo({ top: y0 + keep * step, behavior: 'instant' }); read(); first = true; wake(); } };
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resized, 90); });
  if (fine) { addEventListener('pointermove', e => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = 1; swayT = -(e.clientX / W - .5); touch(); }, { passive: true }); root.addEventListener('pointerleave', () => { ptr.on = 0; swayT = 0; }); }
  for (const e of ['pointerdown', 'keydown', 'touchmove']) addEventListener(e, touch, { passive: true });
  addEventListener('pointerdown', e => { if (e.target.closest('a, button, input, .ov, .sk, table, details')) return; const v = cam.jy && persp(Object.fromEntries(Object.entries(cam).map(([k, s]) => [k, s.x]))); if (!v) return; const d = (v.p[1] - e.clientY) / Math.max(4, v.p[3] - .26 * (v.p[1] - e.clientY)); if (d > -2 && d < 20) wave((e.clientX - v.p[0]) * (1 + .26 * d) / v.p[2], d, 1.1); }, { passive: true });
  document.addEventListener('visibilitychange', () => { last = 0; wake(); });
  document.addEventListener('tint', e => { At = rgb(e.detail.a); Bt = rgb(e.detail.b); Nt = rgb(e.detail.base); Wt = rgb(e.detail.w); Ct = rgb(e.detail.c); let n = 0; const f = () => { const k = calm ? 1 : .16; A = tone(A, At, k); B = tone(B, Bt, k); NN = tone(NN, Nt, k); WN = tone(WN, Wt, k); CY = tone(CY, Ct, k); wake(); if (++n < 30 && !calm) requestAnimationFrame(f); }; f(); });
  // If the driver takes the canvas away, the page goes on without it and builds it again as soon as it is given back
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); G = null; root.classList.add('flat'); });
  cv.addEventListener('webglcontextrestored', () => { G = window.DAN.world(cv); if (!G) return; root.classList.remove('flat'); letters(); first = true; size(); wake(); });

  window.DAN.road = {
    load(list, b_, n = 4) { if (n !== LN || next_) next_ = { list, bar: b_, n }; else { notes = list; len = list.length || 1; bar = b_ || bar; seek(); } wake(); }, rate(r) { rate = r; touch(); },
    strike(l) {
      if (deck.song) { let near = .16, best = null; for (const v of deck.v) for (const e of between(v, v.t, v.t + near)) if (e[3] >> l & 1 && e.x !== v.run && e[0] / 1000 - v.t < near) { near = e[0] / 1000 - v.t; best = [e, v]; } if (best) best[0].x = best[1].run; hit(l, 1.15, false); return touch(); }
      if (l >= LN) return; if (!notes.length) return; let best = -1, near = 150; for (let i = gi; i < gi + 40; i++) { const g = (time(i) - song) / Math.max(.3, cam.flow ? cam.flow.x : 1); if (g > near) break; if (notes[wrap(i)].l === l && notes[wrap(i)].x !== i) { near = g; best = i; } } if (best >= 0) notes[wrap(best)].x = best; hit(l, 1.15, false); touch(); },
    visible: () => zone === 'trip' && !document.hidden,
  };
  window.DAN.state = () => ({ q: ql, LN, b: NAME[b], zone, p, P, X, scale, go, song, kick, deck: { song: deck.song, show: deck.show, slip: deck.slip, t: deck.v[0]?.t }, raf: !!raf, plates: G ? G.plates : 0 });

  const LIST = ['S', 'D', 'F', 'J', 'K', 'L', 'DanOverlay', ...Object.values(SIGN), ...DISTROS];
  const sheet = new Promise(r => { const f = $('#ff'); !f || f.dataset.ok ? r() : addEventListener('ff', r, { once: true }); });
  const fonts = Promise.race([sheet.then(() => Promise.all(['80px "Dan Cut"', '700 20px "Golos Text"'].map(f => document.fonts.load(f).catch(() => { })))), new Promise(r => setTimeout(r, 1800))]);
  const letters = () => { if (G) { G.write(LIST, s => `${s}px "Dan Cut", "Arial Black", sans-serif`); wake(); } };
  { let was_ = 0; try { was_ = +sessionStorage.getItem('q') || 0; } catch { /* private window */ } const few = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3; level(Math.max(was_, !fine ? few ? 2 : 1 : 0, G && G.slow ? 3 : 0)); }
  sized = [root.clientWidth, film.offsetHeight, cv.offsetHeight].join(); lay(); dress(); ticks(); letters();
  /* ---------- Getting ready ----------
     The first time a graphics card meets a shadow, a mask or a sheet of glass it has to build the program that draws it, and everything waits meanwhile: up
     to a quarter of a second each. Met one after another on the way down, that is a page that freezes. So each part is shown to it here first, at one
     hundredth of its strength, in front of the visitor and without being seen. A browser keeps those programs: the next visit is ready at once */
  const beat_ = () => new Promise(r => requestAnimationFrame(() => r())), boot = $('#boot'), bar_ = $('#boot-n');
  async function show_(el_, dy) { el_.style.setProperty('--wy', dy + 'px'); el_.classList.add('warm'); await beat_(); await beat_(); el_.classList.remove('warm'); el_.style.removeProperty('--wy'); }
  function parts() {
    const out = [...BT.slice(1).map(n => [n, 0]), [obs, 0], [ovl, 0]];
    for (const s of $$('main > :not(.trip), .foot')) { const t = s.getBoundingClientRect().top + scrollY, h = s.offsetHeight; for (let q = 0; q < h; q += H * .92) out.push([s, scrollY - t - q]); }
    return out;
  }
  async function warm(list, until) { let i = 0; const n = list.length; while (i < n) { if (until && performance.now() > until) break; await show_(...list[i++]); if (until) bar_.style.setProperty('--n', Math.ceil(i / n * 5)); } return list.slice(i); }
  const KEEP = 'ready-4', known = (() => { try { return localStorage.getItem(KEEP) === '1'; } catch { return false; } })();
  (async () => {
    let left = G && fine && !G.slow && ql < 2 && !document.hidden ? parts() : [];
    // The first visit waits for it, at most two seconds, while the letters arrive. The next ones do it later, at the title
    const first_ = left.length && !known && scrollY < H && !location.hash ? warm(left, performance.now() + 2000).then(l => { left = l; }) : null;
    await fonts; letters(); lay(); await first_; try { localStorage.setItem(KEEP, '1'); } catch { /* private window */ }
    gaps = []; skip = 90; root.classList.add('ready'); document.dispatchEvent(new Event('ready')); boot.classList.add('off'); setTimeout(() => boot.remove(), 700); if (location.hash) byName(location.hash);
    // What did not fit goes on while the visitor looks at the title; and then the skins, which come from further away
    const calmly = async () => { while (left.length && scrollY < H * .3 && !document.hidden) { await show_(...left.shift()); await new Promise(r => setTimeout(r, 120)); } if (scrollY < H * .3 && fine && ql < 2) document.dispatchEvent(new Event('spare')); };
    setTimeout(calmly, 700);
  })();
  window.DAN.warm = el_ => { const t = el_.getBoundingClientRect().top; return show_(el_, -t + H * .1); };
  // The pictures of the reading are opened while nobody is waiting for them
  addEventListener('load', () => { letters(); resized(); (window.requestIdleCallback || setTimeout)(() => $$('.bt-dan img').forEach(i => i.decode?.().catch(() => { }))); });
})();
