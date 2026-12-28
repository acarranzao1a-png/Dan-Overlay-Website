/* What the music is doing, read from the sound itself while it plays: bars for its spectrum, and a pulse on its kicks that is as
   strong as the song is loud at that moment. Nothing here comes from the chart, so a quiet section is quiet on screen too. */
window.DAN.vis = (cv, o) => {
  'use strict';
  const c = cv.getContext('2d'), N = 128, F0 = 30, F1 = 16000, SPLIT = 400, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // 128 bands spaced like hearing, from 30 Hz to 16 kHz; the low ones from the long window, which tells low notes apart
  const B = Array.from({ length: N }, (_, i) => { const lo = F0 * (F1 / F0) ** (i / N), hi = F0 * (F1 / F0) ** ((i + 1) / N), mid = Math.sqrt(lo * hi); return { lo, hi, mid, tilt: 3 * Math.log2(mid / 1000), long: hi < SPLIT }; });
  const KICK = B.map((b, i) => b.mid > 40 && b.mid < 140 ? i : -1).filter(i => i >= 0), BASS = B.map((b, i) => b.mid < 160 ? i : -1).filter(i => i >= 0);
  const db = new Float32Array(N), avg = new Float32Array(N).fill(-200), shown = new Float32Array(N);
  let fl = null, fs = null, ceil = -60, eP = 0, fm = 0, fv = 0, top = 1e-4, last = -1e9, kick = 0, bars = false, beat = false, raf = 0, prev = 0, W = 0, H = 0, D = 1, col = [255, 106, 61], low = [31, 143, 230], mid = [211, 22, 79];

  function read({ long, short }) {
    const hz = long.context.sampleRate;
    if (!fl || fl.length !== long.frequencyBinCount) fl = new Float32Array(long.frequencyBinCount);
    if (!fs || fs.length !== short.frequencyBinCount) fs = new Float32Array(short.frequencyBinCount);
    long.getFloatFrequencyData(fl); short.getFloatFrequencyData(fs);
    for (let i = 0; i < N; i++) {
      const b = B[i], x = b.long ? fl : fs, bw = hz / (b.long ? long.fftSize : short.fftSize), a = b.lo / bw, z = b.hi / bw, g = k => { const v = x[k]; return v > -160 ? v : -160; };
      let v = -160;
      // A band narrower than a bin is read between two bins; a wider one by its loudest bin
      if (z - a < 1.2) { const p = Math.min(x.length - 2, b.mid / bw), k = Math.floor(p), f = p - k; v = g(k) * (1 - f) + g(k + 1) * f; }
      else for (let k = Math.ceil(a); k <= Math.floor(z) && k < x.length; k++) v = Math.max(v, g(k));
      db[i] = v;
    }
  }
  function levels(dt) {
    let peak = -200; for (let i = 0; i < N; i++) peak = Math.max(peak, db[i] + B[i].tilt);
    // The loudest band sets the scale; it falls slowly, so a calm part after a loud one stays calm for a while
    ceil = peak > ceil ? ceil + (peak - ceil) * Math.min(1, dt * 25) : Math.max(-75, ceil - 2.5 * dt);
    const range = 38, jump = 11, k = 1 - Math.exp(-dt / .8), up = 1 - Math.exp(-dt / .03), down = 1 - Math.exp(-dt / .22);
    for (let i = 0; i < N; i++) {
      const d = db[i] + B[i].tilt, v = clamp((d - (ceil - range)) / range, 0, 1);
      if (avg[i] < -110) avg[i] = d; else avg[i] += (d - avg[i]) * k;
      const rise = Math.max(0, d - avg[i]) / jump, aim = Math.min(1, .5 * v ** 1.6 + .75 * rise * (.4 + .6 * v));
      shown[i] += (aim - shown[i]) * (aim > shown[i] ? up : down);
    }
  }
  // A kick is a jump in low-end energy well above what the last half second has been jumping
  function onset(now, dt) {
    let e = 0; for (const i of KICK) e += 10 ** (db[i] / 20);
    const flux = Math.max(0, e - eP), a = 1 - Math.exp(-dt / .45), hit = flux > fm + 1.6 * Math.sqrt(fv) && flux > 1e-4 && now - last > 140;
    eP = e; fm += (flux - fm) * a; fv += ((flux - fm) ** 2 - fv) * a;
    top = Math.max(e, top * Math.exp(-dt / 7000));
    if (hit) {
      last = now;
      let b = 0; for (const i of BASS) b += shown[i]; b /= BASS.length;
      // As strong as the low end is loud next to the last few seconds of the song
      const s = clamp((e / top) ** .8 * (.55 + .6 * b), 0, 1);
      if (s > .12) { kick = Math.max(kick, s); if (beat) o.kick?.(s); }
    }
  }

  function size() {
    const r = cv.getBoundingClientRect(); D = Math.min(2, devicePixelRatio || 1);
    if (!r.width || (W === r.width && H === r.height)) return;
    W = r.width; H = r.height; cv.width = Math.round(W * D); cv.height = Math.round(H * D);
  }
  function draw() {
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H);
    const [r, g, b] = col, rgba = a => `rgba(${r},${g},${b},${a})`;
    if (beat && kick > .01) {
      const k = kick, f = c.createRadialGradient(W / 2, H, 0, W / 2, H, Math.max(W, H) * .8);
      f.addColorStop(0, rgba(.34 * k)); f.addColorStop(.55, rgba(.1 * k)); f.addColorStop(1, rgba(0));
      c.fillStyle = f; c.fillRect(0, 0, W, H); c.fillStyle = `rgba(255,255,255,${.05 * k})`; c.fillRect(0, 0, W, H);
    }
    if (bars) {
      const n = clamp(Math.floor(W / 9), 24, 220), w = W / n, gap = Math.max(1, w * .34), tall = H * .36, f = c.createLinearGradient(0, H, 0, H - tall);
      f.addColorStop(0, `rgba(${low},.62)`); f.addColorStop(.42, `rgba(${mid},.42)`); f.addColorStop(1, rgba(.12)); c.fillStyle = f;
      c.beginPath();
      for (let j = 0; j < n; j++) {
        const a = j * N / n, z = (j + 1) * N / n; let v = 0;
        if (z - a >= 1) for (let i = Math.floor(a); i < Math.ceil(z) && i < N; i++) v = Math.max(v, shown[i]);
        else { const p = Math.min(N - 1.001, a), i = Math.floor(p), q = p - i; v = shown[i] * (1 - q) + shown[i + 1] * q; }
        const h = Math.max(2, v * tall); c.rect(j * w + gap / 2, H - h, w - gap, h);
      }
      c.fill();
    }
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(.1, (now - prev) / 1000) || .016; prev = now;
    const e = o.ears();
    if (e) { read(e); levels(dt); onset(now, dt); }
    else { const k = Math.exp(-dt / .25); for (let i = 0; i < N; i++) shown[i] *= k; }
    kick *= Math.exp(-dt / .13);
    if (o.bg) o.bg.style.transform = beat && kick > .002 ? `scale(${1 + .035 * kick})` : '';
    draw();
    let any = kick > .002; if (!any) for (let i = 0; i < N; i++) if (shown[i] > .002) { any = true; break; }
    if ((bars || beat) && (e || any)) raf = requestAnimationFrame(frame); else { c.clearRect(0, 0, cv.width, cv.height); if (o.bg) o.bg.style.transform = ''; }
  }
  const wake = () => { if (!raf && (bars || beat)) { prev = performance.now(); raf = requestAnimationFrame(frame); } };
  new ResizeObserver(() => { size(); if (!raf) draw(); }).observe(cv);
  return {
    wake,
    set bars(v) { bars = v; if (!v && !raf) c.clearRect(0, 0, cv.width, cv.height); wake(); },
    set beat(v) { beat = v; if (!v) { kick = 0; if (o.bg) o.bg.style.transform = ''; } wake(); },
    set colour(p) { const v = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); col = v(p.a); low = v(p.b); mid = v(p.w); },
    get kick() { return kick; }
  };
};
