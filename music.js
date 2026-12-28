/* Music for the page: three songs, one fading into the next, round and round. The button (or M) turns it off, and that is remembered.
   Browsers only let a page sound after a click, a tap or a key, so it waits for the first one. Nothing is downloaded before that.
   launch.js asks here what the song is doing right now, to move the hills and the stars with it. */
(() => {
  'use strict';
  const btn = document.getElementById('snd'); if (!btn || !window.Audio) return;
  const say = document.getElementById('snd-n'), bars = [...btn.querySelectorAll('i')], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // out: when the next one starts to come in. end: when this one is gone
  const SONGS = [
    { f: 'space-walk', name: 'Space Walk', by: 'StudioKolomna', out: 58, end: 64 },
    { f: 'window-to-space', name: 'Window to Space', by: 'Rockot', out: 138, end: 145 },
    { f: 'dawn', name: 'Dawn', by: 'Chill_Background', out: 163, end: 170 },
  ];
  const LOUD = .8, HZ = 25, HUSH = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
  const store = { get() { try { return localStorage.getItem('music'); } catch { return null; } }, set(v) { try { localStorage.setItem('music', v); } catch { /* private window */ } } };
  let want = store.get() !== 'off' && !navigator.connection?.saveData, el = null, k = 0, i = 0, ready = -1, x = 0, master = 0, live = false, fades = true, timer = 0, then = 0, hiding = 0, told = false;
  const bad = new Set();

  /* ---------- What it says about itself ---------- */
  const node = (t, s) => { const n = document.createElement(t); n.textContent = s; return n; };
  function show(ms, ...lines) { say.replaceChildren(...lines); say.classList.add('on'); clearTimeout(hiding); hiding = setTimeout(() => say.classList.remove('on'), ms); }
  const title = () => [node('b', SONGS[i].name), node('span', SONGS[i].by)];
  const label = document.getElementById('snd-t');
  function dress() {
    btn.setAttribute('aria-pressed', want); btn.classList.toggle('live', live && want); btn.classList.toggle('wait', want && !live);
    label.textContent = !want ? 'Music off' : live ? 'Music on' : 'Play music'; btn.setAttribute('aria-label', !want ? 'Music is off. Turn it on' : live ? 'Music is on. Turn it off' : 'Play music');
    btn.title = want ? live ? 'Turn the music off (M)' : 'Music: it starts with your first click' : 'Turn the music on (M)';
    if (!live) bars.forEach(b => { b.style.transform = ''; });
  }
  function announce() {
    show(told ? 4200 : 6500, ...title(), ...(told ? [] : [node('small', matchMedia('(hover: hover)').matches ? 'Press M or this button to turn it off' : 'Tap this button to turn it off')])); told = true;
    if (navigator.mediaSession && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: SONGS[i].name, artist: SONGS[i].by, album: 'DanOverlay' });
  }

  /* ---------- Playing ---------- */
  const url = n => `music/${SONGS[n].f}.mp3?v=1`;
  const after = n => { for (let q = 1; q < SONGS.length; q++) if (!bad.has((n + q) % SONGS.length)) return (n + q) % SONGS.length; return n; };
  function start() {
    if (!want || live || document.hidden) return;
    if (!el) {
      el = [new Audio(), new Audio()]; el[0].volume = .5; fades = el[0].volume === .5; // an iPhone keeps the volume for itself: there, one after the other
      el.forEach((a, q) => { a.preload = 'none'; a.addEventListener('error', () => { if (a.src.startsWith('data:')) return; const n = q === k ? i : ready; if (n >= 0) bad.add(n); if (q !== k) ready = -1; else if (bad.size < SONGS.length) { i = after(i); a.src = url(i); live = false; start(); } }); });
      el[k].src = url(i);
      // The second one has to be touched by the same click, or a phone will not let it sound later
      el[1 - k].src = HUSH; el[1 - k].play().then(() => el[1 - k].src.startsWith('data:') && el[1 - k].pause()).catch(() => { });
      const s = document.createElement('script'); s.src = 'music/pulse.js?v=3'; document.head.append(s);
    }
    const a = el[k]; a.volume = 0; live = true;
    a.play().then(() => { clocks[k].src = ''; clocks[k].from = 0; then = performance.now(); clearInterval(timer); timer = setInterval(tick, 50); dress(); announce(); }).catch(() => { live = false; dress(); });
  }
  function halt() { clearInterval(timer); timer = 0; live = false; master = 0; el.forEach(a => a.pause()); dress(); }
  function tick() {
    const t = performance.now(), dt = Math.min(.3, (t - then) / 1000); then = t;
    master = want ? Math.min(1, master + dt / 2.4) : Math.max(0, master - dt / .55); if (!want && (!master || !fades)) return halt();
    const a = el[k], b = el[1 - k], S = SONGS[i], n = after(i);
    if (n !== i && ready !== n && a.currentTime > S.out - 20) { ready = n; b.preload = 'auto'; b.src = url(n); b.load(); }
    if (ready === n && n !== i && (a.ended || fades && a.currentTime >= S.out)) {
      if (b.paused) b.play().catch(() => { });
      x = a.ended ? 1 : Math.min(1, b.currentTime / (S.end - S.out));
      if (x >= 1 && b.currentTime > 0) { a.pause(); k = 1 - k; i = n; ready = -1; x = 0; announce(); }
    } else if (a.ended) { a.currentTime = 0; a.play().catch(() => { }); }
    const v = LOUD * master * master; el[k].volume = v * Math.cos(x * Math.PI / 2); el[1 - k].volume = v * Math.sin(x * Math.PI / 2);
  }
  function flip() { if (live && want) { want = false; store.set('off'); show(1600, node('b', 'Music off')); } else { want = true; store.set('on'); if (live) announce(); else start(); } dress(); }

  /* ---------- What the song is doing now ----------
     Everything that moves with it reads the same chart (music/pulse.js) with the same clock. A player tells the time in small jumps, so the clock runs
     on its own and is only nudged towards it; and what is drawn now is seen a little later, so it looks that much ahead */
  const AHEAD = .018, clocks = [{}, {}], levels = {}, now_ = [0, 0, 0, 0], echo = new Float32Array(96), wide = new Uint8Array(12 * 32), sum = new Float32Array(12 * 32);
  function clock(q) {
    const a = el[q], c = clocks[q], t = performance.now() / 1000, real = a.currentTime; let v = c.v + t - c.t;
    if (c.src !== a.src || a.paused || !(Math.abs(real - v) < .07)) { if (c.src !== a.src) c.run = (c.run || 0) + 1; c.src = a.src; v = real; } else v += (real - v) * .05;
    c.v = v; c.t = t; return v;
  }
  // One voice for each song that sounds or is about to: which chart, what time it is in it, how loud, and between which moments its notes are the ones to play
  function voices() {
    const D = window.DAN_PULSE; if (!D) return []; const S = SONGS[i], n = after(i), half = (S.end - S.out) / 2, t = clock(k), out = [{ ...D[S.f], run: clocks[k].run, q: k, t: t + AHEAD, w: master * Math.cos(x * Math.PI / 2), from: clocks[k].from || 0, to: n === i ? 1e9 : S.out + half }];
    if (n !== i && t > S.out - 14) { const on = ready === n && !el[1 - k].paused; const at = on ? clock(1 - k) : Math.min(-.01, t - S.out); out.push({ ...D[SONGS[n].f], run: (on ? clocks[1 - k].run : (clocks[1 - k].run || 0) + 1), q: 1 - k, t: at + AHEAD, w: on ? master * Math.sin(x * Math.PI / 2) : 0, from: half, to: 1e9 }); clocks[1 - k].from = half; }
    return out;
  }
  // The bands as a slow tide: each moment is the mean of what is around it, before and after, so it rises on time and without a jump
  function tide(P) {
    const M = P.length / 12, R = 4; let a = Float32Array.from(P), b = new Float32Array(P.length);
    for (let pass = 3; pass--; [a, b] = [b, a]) for (let c = 0; c < 12; c++) { let s = 0, n = 0; for (let q = 0; q < Math.min(R, M); q++) { s += a[q * 12 + c]; n++; } for (let q = 0; q < M; q++) { if (q + R < M) { s += a[(q + R) * 12 + c]; n++; } if (q - R > 0) { s -= a[(q - R - 1) * 12 + c]; n--; } b[q * 12 + c] = s / n; } }
    return a;
  }
  const soft = d => d < -.09 ? 0 : d < 0 ? .5 + .5 * Math.cos(Math.PI * d / .09) : Math.exp(-d / .24);
  const swell = d => d < -.035 ? 0 : d < 0 ? 1 + d / .035 : Math.exp(-d / .19); // up just before the beat, whole on it, then gone
  function hear() {
    if (!live) return null; now_.fill(0); echo.fill(0); sum.fill(0); const vs = voices();
    for (const v of vs) {
      if (v.w < .004) continue; const L = levels[v.lv] ||= Uint8Array.from(atob(v.lv), c => c.charCodeAt(0)), N = L.length / 2 - 2;
      for (let s = 0; s < 32; s++) { const at = v.t * 10 - s * .5; if (at < 0 || at > N) continue; const q = Math.floor(at), r = at - q; echo[s * 3] += v.w * (L[q * 2] * (1 - r) + L[q * 2 + 2] * r) / 255; echo[s * 3 + 2] += v.w * (L[q * 2 + 1] * (1 - r) + L[q * 2 + 3] * r) / 255; }
      // its twelve bands, now and in each twentieth of a second before
      if (v.sp) { const P = levels[v.sp] ||= tide(Uint8Array.from(atob(v.sp), c => c.charCodeAt(0))), M = P.length / 12 - 2, at = v.t * 20, f = Math.floor(at), r = at - f; for (let s = 0; s < 32; s++) { const q = f - s; if (q < 0 || q > M) continue; for (let c = 0; c < 12; c++) sum[s * 12 + c] += v.w * (P[q * 12 + c] * (1 - r) + P[q * 12 + 12 + c] * r); } }
      let lo = 0, hi = v.ev.length; while (lo < hi) { const c = lo + hi >> 1; if (v.ev[c][0] / 1000 < v.t - 2.3) lo = c + 1; else hi = c; }
      for (; lo < v.ev.length; lo++) {
        const [ms, bass, high] = v.ev[lo], d = v.t - ms / 1000; if (d < -.17) break;
        if (bass > 1) for (let s = 0; s < 32; s++) { const e = soft(d - s * .05) * v.w * (bass / 9) ** 1.3; if (e > echo[s * 3 + 1]) echo[s * 3 + 1] = e; }
        if (bass > 1) now_[1] = Math.max(now_[1], swell(d) * v.w * (bass / 9) ** 1.3);
        if (d >= 0) now_[3] = Math.max(now_[3], v.w * high / 9 * Math.exp(-d / .12));
      }
    }
    for (let q = 0; q < 384; q++) wide[q] = Math.min(255, sum[q]);
    now_[0] = echo[0]; now_[2] = echo[2];
    if (!calm && want) [now_[0] * .8, now_[1], now_[2] * .9, now_[3]].forEach((v, q) => { bars[q].style.transform = `scaleY(${(.22 + .78 * Math.min(1, v)).toFixed(2)})`; });
    return { now: now_, echo, wide, voices: vs };
  }

  btn.hidden = false; dress();
  btn.addEventListener('click', flip);
  addEventListener('keydown', e => { if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !e.target.closest?.('input:not([type=range]), textarea, dialog')) flip(); });
  // The first click, tap or key anywhere, unless it leads out of here
  for (const type of ['click', 'touchend', 'keydown']) addEventListener(type, e => { if (live || !want || e.target.closest?.('#snd, a[target="_blank"], [data-dl]') || type === 'keydown' && /^(m|tab|shift|control|alt|meta|escape|f\d+)$/i.test(e.key)) return; start(); }, { passive: true });
  // Another tab, another window minimised: it stops, and goes on from there when you are back
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (live) halt(); } else if (el && want) start(); });
  addEventListener('pagehide', () => { if (live) halt(); });
  try { for (const [n, f] of [['play', () => !live && flip()], ['pause', () => live && want && flip()]]) navigator.mediaSession?.setActionHandler(n, f); } catch { /* old browser */ }

  window.DAN.music = { hear, state: () => ({ want, live, song: SONGS[i].f, at: el ? el[k].currentTime : 0, x, ready, vol: el ? el.map(a => +a.volume.toFixed(3)) : [], going: el ? el.map(a => !a.paused) : [] }), jump(s) { el[k].currentTime = s; } };
})();
