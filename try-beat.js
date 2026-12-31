/* The beat of the song, with the same code as skins 13 to 16 of the overlay (app/beat/): the pulses fall on the beats of the
   map's own timing, on the clock of the music, and each one is as strong as the drums hit there. The whole song is listened to
   beforehand, in a worker, so calm parts pulse less often and a build-up at half time. A map without timing pulses on the kicks
   that try-vis.js hears. */
window.DAN.beat = o => {
  'use strict';
  const STEP = 100, WIN = 1000, POWER = .75;
  const grid = window.BeatGrid, swell = grid.swell();
  const beat = grid.create({ offsetMs: () => 0, onPulse: p => hit(p.s, p.gap, p.at, p.ring) });
  let turn = 0, rate = 1, worker = null;

  /* ---------- The map, as the app's timeline has it ---------- */
  function chart(notes) {
    const first = notes[0].t, last = notes.slice(-40).reduce((m, n) => Math.max(m, n.t, n.e), notes.at(-1).t), count = Math.floor(last / STEP) + 12, raw = new Float32Array(Math.max(12, count));
    for (let k = 0, a = 0, b = 0; k < raw.length; k++) {
      const t = k * STEP;
      while (b < notes.length && notes[b].t < t + WIN / 2) b++;
      while (a < b && notes[a].t < t - WIN / 2) a++;
      raw[k] = b - a;
    }
    // Softened, as the app does (sigma 1.5)
    const G = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(i => Math.exp(-i * i / 4.5)), all = G.reduce((a, b) => a + b), soft = raw.map((_, k) => G.reduce((p, g, i) => p + g * (raw[k + i - 4] || 0), 0) / all);
    return { available: true, step_ms: STEP, first_ms: first, last_ms: last, nps: Array.from(soft, v => v * 10000 / WIN), timing: notes.grid || [], kiai: notes.kiai || [], drops: [] };
  }

  /* ---------- The song: its low end, its energy and how hard the drums hit (audio_visualizer.py, song_envelope) ---------- */
  function listen() {
    const HZ = 22050;
    // Real FFT of n samples, by way of a complex one
    function fft(n) {
      const re = new Float32Array(n), im = new Float32Array(n), mag = new Float32Array(n / 2), cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint16Array(n), bits = Math.log2(n);
      for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
      for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= (i >> b & 1) << bits - 1 - b; rev[i] = r; }
      return (x, at, w, top) => {
        for (let i = 0; i < n; i++) { re[rev[i]] = (x[at + i] || 0) * w[i]; im[i] = 0; }
        for (let s = 2; s <= n; s *= 2) for (let h = s / 2, q = n / s, i = 0; i < n; i += s) for (let j = 0; j < h; j++) {
          const c = cos[j * q], d = sin[j * q], a = i + j, b = a + h, r = re[b] * c - im[b] * d, m = re[b] * d + im[b] * c;
          re[b] = re[a] - r; im[b] = im[a] - m; re[a] += r; im[a] += m;
        }
        for (let i = 0; i < top; i++) mag[i] = Math.hypot(re[i], im[i]);
        return mag;
      };
    }
    function envelope(x) {
      const n = 2048, hop = 2205, bw = HZ / n, a = Math.ceil(30 / bw), z = Math.floor(160 / bw) + 1, h0 = Math.floor(2500 / bw), h1 = Math.floor(5500 / bw);
      const w = Float32Array.from({ length: n }, (_, i) => .42 - .5 * Math.cos(2 * Math.PI * i / n) + .08 * Math.cos(4 * Math.PI * i / n)), f = fft(n), rows = [[], [], []];
      for (let at = 0; at + n <= x.length; at += hop) {
        const m = f(x, at, w, h1); let lo = 0, all = 0, hi = 0;
        for (let i = 0; i < h1; i++) { all += m[i] * m[i]; if (i >= a && i < z) lo += m[i]; if (i >= h0) hi += m[i]; }
        rows[0].push(lo); rows[1].push(Math.sqrt(all)); rows[2].push(hi);
      }
      const len = rows[0].length, top = rows[0].reduce((p, v) => Math.max(p, v), 0) || 1, energy = new Float32Array(len);
      rows.forEach((r, k) => {
        const p95 = [...r].sort((p, q) => p - q)[Math.floor((len - 1) * .95)], v = r.map(y => Math.log1p(y / (p95 + 1e-9) * 20)), mean = v.reduce((p, q) => p + q, 0) / len, dev = Math.sqrt(v.reduce((p, q) => p + (q - mean) ** 2, 0) / len) + 1e-6;
        v.forEach((y, i) => { energy[i] += [.4, .4, .2][k] * (y - mean) / dev; });
      });
      return { low: rows[0].map(v => v / top * 1000), energy: Array.from(energy, v => v * 100) };
    }
    function hits(x) {
      const n = 512, half = 10, bw = HZ / n, count = Math.floor((x.length - n) / HZ * 1000 / half); if (count < 200) return [];
      const w = Float32Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (n - 1))), f = fft(n), s0 = Math.floor(1500 / bw), s1 = Math.floor(7000 / bw), loud = [new Float32Array(count), new Float32Array(count)], total = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const m = f(x, Math.floor(i * half * HZ / 1000), w, s1); let a = 0, b = 0;
        for (let k = 1; k < 4; k++) a += m[k] * m[k]; for (let k = s0; k < s1; k++) b += m[k] * m[k];
        loud[0][i] = Math.sqrt(a); loud[1][i] = Math.sqrt(b);
      }
      loud.forEach((r, k) => {
        const rise = new Float32Array(count), block = 100, top = []; for (let i = 2; i < count - 2; i++) rise[i] = Math.max(0, r[i + 2] - r[i - 2]);
        for (let i = 0; i < count; i += block) { let m = 0; for (let j = i; j < Math.min(count, i + block); j++) m = Math.max(m, rise[j]); top.push(m); }
        const near = top.map((_, i) => Math.max(...top.slice(Math.max(0, i - 3), i + 4))), floor = top.reduce((p, v) => Math.max(p, v), 0) * .12 + 1e-9;
        for (let i = 0; i < count; i++) total[i] += [1, .6][k] * rise[i] / Math.max(near[Math.floor(i / block)], floor);
      });
      const at = i => total[i - 1] || 0, out = []; // centred windows: half of one is about 10 ms
      for (let i = 0; i + 1 < count + 1; i += 2) out.push(Math.min(1, Math.max(at(i), at(i + 1))));
      return out;
    }
    onmessage = ({ data: { id, x } }) => { const e = envelope(x); postMessage({ id, ...e, hits: hits(x) }); };
  }
  function mono(buf) {
    const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L, k = buf.sampleRate / 22050, x = new Float32Array(Math.floor(buf.length / k));
    if (k === 2) for (let i = 0, j = 0; i < x.length; i++, j += 2) x[i] = (L[j] + L[j + 1] + R[j] + R[j + 1]) / 4;
    else for (let i = 0; i < x.length; i++) { const j = Math.floor(i * k); x[i] = (L[j] + R[j]) / 2; }
    return x;
  }

  /* ---------- What a pulse does: the emblem swells, the picture behind it swells and shows through, the borders light up ---------- */
  const { art, scrim, light, emblem, word } = o, img = emblem.querySelector('img'), [glow, ring] = emblem.querySelectorAll('i');
  const paint = grid.background({ art, scrim, light }); let was = -1;
  function look(k) {
    if (k === was) return; was = k;
    paint(k, POWER, 1);
    const own = !img.hidden, s = v => k ? `scale(${(1 + v * k).toFixed(4)})` : '';
    img.style.transform = own ? s(.17) : ''; glow.style.opacity = own && k ? (.7 * k).toFixed(3) : ''; glow.style.transform = own ? s(.28) : '';
    word.style.transform = own ? '' : s(.06);
  }
  function hit(s, gap, at = performance.now(), down = false) {
    swell.hit(at, s, gap); o.onHit?.(s);
    // The first beat of a loud bar throws a ring
    if (down && !img.hidden) ring.animate([{ opacity: .8 * s, transform: 'scale(.85)' }, { opacity: 0, transform: `scale(${(1.7 + .4 * s).toFixed(2)})` }], { duration: 620, easing: 'cubic-bezier(.16,1,.3,1)' });
  }

  return {
    /* Another map: its notes at once, its song when it has been heard */
    open(notes) { ++turn; beat.reset(); swell.stop(); look(0); if (notes.length > 1 && notes.grid?.length) beat.setChart(chart(notes)); },
    /* The song, decoded; lag: how far its file is from the map */
    async song(from, lag) {
      const me = turn;
      try {
        const buf = from instanceof AudioBuffer ? from : from.size > 60e6 ? null : await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await from.arrayBuffer());
        if (!buf || me !== turn) return;
        const x = mono(buf);
        worker ||= new Worker(URL.createObjectURL(new Blob([`(${listen})()`], { type: 'text/javascript' })));
        const e = await new Promise((ok, no) => { worker.addEventListener('message', function f({ data }) { if (data.id === me) { worker.removeEventListener('message', f); ok(data); } }); worker.onerror = no; worker.postMessage({ id: me, x }, [x.buffer]); });
        if (me !== turn) return;
        // On the map's clock: value k is what sounds at k steps
        const move = (v, step) => { const d = Math.round(lag / step); return d > 0 ? v.slice(d) : d < 0 ? [...Array(-d).fill(v[0] || 0), ...v] : v; };
        beat.setEnvelope({ step_ms: STEP, low: move(e.low, STEP), energy: move(e.energy, STEP), hits: move(e.hits, 20).map(v => Math.floor(v * 35).toString(36)).join(''), hits_ms: 20 });
      } catch { /* the map's timing is enough */ }
    },
    /* Every frame of the player: it knows the song's time exactly, so the clock has nothing to guess */
    clock(t, r, playing) {
      const c = beat.clock, now = performance.now();
      if (r !== rate) { rate = r; beat.report({ ms: t, speed: r, paused: !playing }); beat.forget(); }
      if (Math.abs(beat.songNow() - t) > 150) beat.forget();
      c.ms = t; c.wall = now; c.speed = r; c.playing = playing;
    },
    /* One frame. Answers how strong the pulse is now, 0 to 1 */
    step(now) { beat.step(now); const k = swell.at(now); look(k); return k; },
    heard(s) { beat.heard(performance.now()); if (!beat.planned()) hit(s); },
    stop() { swell.stop(); beat.forget(); look(0); },
    get planned() { return beat.planned(); }
  };
};
