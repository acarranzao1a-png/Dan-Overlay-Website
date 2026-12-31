/* The preview: the map's own notes over its own music. The music is the clock; the notes follow it. */
window.DAN.player = (cv, on) => {
  'use strict';
  const c = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const snd = new Audio(); snd.preload = 'auto'; snd.preservesPitch = true;
  const QUANT = ['#ff5347', '#3f8dff', '#b06bff', '#ffd23a', '#ff7ad0', '#ff9a3d', '#39d6e0', '#4fd06a', '#9aa3ad'];
  let notes = [], keys = 4, kind = 'osu', rate = 1, scroll = 1, W = 0, H = 0, D = 1, colour = { a: '#ff6a3d', b: '#1f8fe6' }, dir = null;
  let t = 0, start = 0, end = 0, playing = false, music = false, raf = 0, last = 0, next = 0, token = 0, url = '', seeking = 0, lag = 0, shown = true, art = {};
  let hit = [], held = [], pop = -1e9, long = 0;

  /* ---------- Sound ---------- */
  // Built on the first press of play: music, then pitch, then the analysers the visualizer reads, then the volume.
  // Hitsounds go out beside it, so the music's own volume does not touch them.
  let ctx = null, out = null, hsOut = null, shift = null, ears = null, vol = .25, semis = 0, lock = false, fac = 1;
  // Changing the pitch and not the speed: two reading heads slide through the last 70 ms of sound, each faded in and out
  const SHIFTER = `registerProcessor('pitch', class extends AudioWorkletProcessor {
    constructor() { super(); this.n = 1 << 15; this.b = [new Float32Array(this.n), new Float32Array(this.n)]; this.w = 0; this.p = 0; this.k = 1; this.s = Math.round(sampleRate * .07); this.port.onmessage = e => { this.k = e.data; }; }
    process(i, o) {
      const x = i[0], y = o[0]; if (!y || !y.length) return true;
      const k = this.k, M = this.n - 1, S = this.s, len = y[0].length, b = this.b;
      for (let j = 0; j < len; j++) {
        const w = this.w;
        for (let ch = 0; ch < 2; ch++) b[ch][w] = x && x.length ? x[Math.min(ch, x.length - 1)][j] : 0;
        if (k === 1) { for (let ch = 0; ch < y.length; ch++) y[ch][j] = b[Math.min(ch, 1)][w]; this.w = w + 1 & M; continue; }
        let p = this.p - (k - 1) / S; p -= Math.floor(p); this.p = p;
        const q = (p + .5) % 1, g1 = Math.sin(Math.PI * p) ** 2, g2 = 1 - g1, d1 = 2 + p * S, d2 = 2 + q * S;
        const r1 = w - d1 + this.n, r2 = w - d2 + this.n, i1 = Math.floor(r1), i2 = Math.floor(r2), f1 = r1 - i1, f2 = r2 - i2;
        for (let ch = 0; ch < y.length; ch++) {
          const z = b[Math.min(ch, 1)];
          y[ch][j] = (z[i1 & M] * (1 - f1) + z[i1 + 1 & M] * f1) * g1 + (z[i2 & M] * (1 - f2) + z[i2 + 1 & M] * f2) * g2;
        }
        this.w = w + 1 & M;
      }
      return true;
    }
  });`;
  function graph() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => { }); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
      const src = ctx.createMediaElementSource(snd), a = ctx.createAnalyser(), b = ctx.createAnalyser();
      a.fftSize = 4096; b.fftSize = 2048; a.smoothingTimeConstant = b.smoothingTimeConstant = 0;
      out = ctx.createGain(); hsOut = ctx.createGain();
      src.connect(a); a.connect(b); b.connect(out); out.connect(ctx.destination); hsOut.connect(ctx.destination);
      snd.volume = 1; out.gain.value = vol; hsOut.gain.value = hsVol; ears = { long: a, short: b };
      ctx.audioWorklet?.addModule(URL.createObjectURL(new Blob([SHIFTER], { type: 'text/javascript' }))).then(() => {
        shift = new AudioWorkletNode(ctx, 'pitch', { outputChannelCount: [2] });
        src.disconnect(); src.connect(shift); shift.connect(a); tune(); on.pitch?.();
      }).catch(() => { });
      if (ctx.state === 'suspended') ctx.resume().catch(() => { });
    } catch { ctx = null; }
    return ctx;
  }
  // What is heard comes out of the speakers a little after the media clock says: the browser's own buffers, and the pitch heads
  const late = () => ctx ? ((ctx.baseLatency || 0) + (ctx.outputLatency || 0) + (shift && fac !== 1 ? (2 + ctx.sampleRate * .035) / ctx.sampleRate : 0)) * 1000 : 0;
  function tune() {
    fac = lock ? 1 : 2 ** (semis / 12);
    // Tied to the rate, the pitch rides it the way a record does; apart, the speed keeps the pitch and the heads move it
    snd.preservesPitch = !lock; snd.mozPreservesPitch = !lock;
    shift?.port.postMessage(fac);
  }

  /* ---------- Hitsounds ---------- */
  let hsOn = false, hsKind = 'click', hsVol = .3, hsAt = 0, hsTimer = 0, voices = [], own = null;
  const made = {};
  function tone(g, d, type, f0, f1, amp, len, at = 0) {
    const o = g.createOscillator(), v = g.createGain(); o.type = type; o.frequency.setValueAtTime(f0, at); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + len * .6);
    v.gain.setValueAtTime(amp, at); v.gain.exponentialRampToValueAtTime(1e-4, at + len); o.connect(v); v.connect(d); o.start(at); o.stop(at + len + .01);
  }
  function hiss(g, d, type, f, amp, len, at = 0, q = .8) {
    const b = g.createBuffer(1, Math.ceil(g.sampleRate * (len + .01)), g.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
    const s = g.createBufferSource(), fl = g.createBiquadFilter(), v = g.createGain(); s.buffer = b; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    v.gain.setValueAtTime(amp, at); v.gain.exponentialRampToValueAtTime(1e-4, at + len); s.connect(fl); fl.connect(v); v.connect(d); s.start(at);
  }
  const SOUNDS = {
    click: [.08, (g, d) => { tone(g, d, 'triangle', 2600, 1500, .55, .05); hiss(g, d, 'highpass', 3500, .4, .018); }],
    soft: [.16, (g, d) => { tone(g, d, 'sine', 1180, 900, .7, .12); tone(g, d, 'sine', 2360, 1800, .14, .05); hiss(g, d, 'bandpass', 2500, .12, .02); }],
    clap: [.24, (g, d) => { for (const o of [0, .009, .019]) hiss(g, d, 'bandpass', 1300, .8, .02, o, 1.4); hiss(g, d, 'bandpass', 1100, .5, .17, .028, 1.1); }],
    drum: [.32, (g, d) => { tone(g, d, 'sine', 180, 46, 1, .28); hiss(g, d, 'lowpass', 2600, .3, .012); }],
    tick: [.05, (g, d) => { tone(g, d, 'square', 1900, 1900, .16, .02); tone(g, d, 'sine', 3900, 3900, .22, .014); }],
    hat: [.08, (g, d) => { hiss(g, d, 'highpass', 7200, .7, .045, 0, .6); hiss(g, d, 'bandpass', 10000, .3, .02, 0, 2); }]
  };
  async function sample(k) {
    if (k === 'map') return own;
    if (made[k]) return made[k];
    const [len, f] = SOUNDS[k] || SOUNDS.click, g = new OfflineAudioContext(1, Math.ceil(44100 * len), 44100), d = g.createGain(); d.connect(g.destination); f(g, d);
    const b = await g.startRendering(), x = b.getChannelData(0); let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); if (top) for (let i = 0; i < x.length; i++) x[i] *= .8 / top;
    return made[k] = b;
  }
  let hsBuf = null;
  const pick = async () => { const k = hsKind === 'map' && !own ? 'click' : hsKind; hsBuf = await sample(k).catch(() => null); };
  function hush() { for (const s of voices) try { s.stop(); } catch { /* already done */ } voices = []; hsAt = at(t); }
  function schedule() {
    if (!playing || !hsOn || !hsBuf || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime, lat = (ctx.baseLatency || 0) + (ctx.outputLatency || 0), tn = t + (performance.now() - last) * rate;
    while (hsAt < notes.length) {
      const n = notes[hsAt], x = now + (n.t - tn) / rate / 1000 - lat;
      if (x > now + .12) break;
      let k = 1; while (hsAt + k < notes.length && notes[hsAt + k].t === n.t) k++;
      hsAt += k;
      if (x < now - .03) continue;
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = hsBuf; g.gain.value = Math.min(1.5, 1 + .18 * (k - 1));
      s.connect(g); g.connect(hsOut); s.start(Math.max(now, x)); voices.push(s); s.onended = () => { const i = voices.indexOf(s); if (i >= 0) voices.splice(i, 1); };
    }
  }

  /* ---------- Clock ---------- */
  // Compressed audio cannot be sought exactly in a browser: an MP3 with no index is placed by its bitrate, and on a long map the
  // guess lands seconds away. Decoded once, it is sample exact, and the rate still keeps the pitch.
  // Where the music sits under the notes is not the same here and in the games. StepMania plays the padding an MP3 encoder adds
  // and the frame that announces it; a browser skips both. osu! maps are usually placed some 20 ms before the sound.
  async function prior(blob, kind) {
    let at = 0, id3 = false;
    for (let k = 0; k < 4; k++) { const h = new Uint8Array(await blob.slice(at, at + 10).arrayBuffer()); if (h[0] !== 73 || h[1] !== 68 || h[2] !== 51) break; id3 = true; at += 10 + (h[6] << 21 | h[7] << 14 | h[8] << 7 | h[9]); }
    const d = new Uint8Array(await blob.slice(at, at + 4096).arrayBuffer());
    let i = 0; while (i < d.length - 4 && !(d[i] === 255 && (d[i + 1] & 0xe6) === 0xe2)) i++;
    if (!id3 && i > 4 || i >= d.length - 4) return 0;
    if (kind !== 'sm') return 22;
    const s = String.fromCharCode(...d.subarray(i, i + 260)), x = s.search(/Xing|Info/); if (x < 0) return 0;
    const k = s.slice(x).search(/LAME|Lav[cf]/), hz = [44100, 48000, 32000][d[i + 2] >> 2 & 3] || 44100;
    return -1000 * (1152 + (k < 0 ? 0 : 529 + (d[i + x + k + 21] << 4 | d[i + x + k + 22] >> 4))) / hz;
  }
  // Then each map says where its own music is: the shift at which the notes best meet the attacks of the sound
  async function align(x, hz, list, p) {
    const hop = Math.round(hz / 1000), n = Math.floor(x.length / hop), e = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop || 1; j < i * hop + hop; j++) { const d = x[j] - x[j - 1]; s += d * d; } e[i] = Math.log(1e-5 + s); if (!(i & 32767)) await new Promise(r => setTimeout(r)); }
    const on = new Float32Array(n); for (let i = 6; i < n - 6; i++) { let a = 0, q = 0; for (let j = 0; j < 6; j++) { a += e[i + j]; q += e[i - 1 - j]; } on[i] = Math.max(0, a - q); }
    const T = [...new Set(list.map(v => v.t))]; let best = p, top = -1, far = p, peak = -1, sum = 0, m = 0;
    for (let d = -90; d <= 90; d++) { let s = 0; for (const v of T) { const i = Math.round((v + d) * hz / 1000 / hop); if (i > 0 && i < n) s += on[i]; } sum += s; m++; if (s > peak) { peak = s; far = d; } if (Math.abs(d - p) <= 32 && s > top) { top = s; best = d; } }
    // A map that clearly disagrees with the rule is right; one that says nothing clear follows it
    if (peak > 1.3 * top && peak > 2.5 * sum / m) return far;
    return top > 1.8 * sum / m ? best : p;
  }
  async function exact(blob, me) {
    // Only a file too big to hold decoded (some 40 minutes of MP3) is played as it is
    if (blob.size > 60e6) return blob;
    const buf = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await blob.arrayBuffer());
    if (me !== token) return blob;
    const k = await align(buf.getChannelData(0), 44100, notes, lag); if (me === token) lag = k;
    on.song?.(buf, lag);
    const n = buf.length, L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L, parts = [], head = new DataView(new ArrayBuffer(44));
    const s = (o, x) => [...x].forEach((ch, i) => head.setUint8(o + i, ch.charCodeAt(0)));
    s(0, 'RIFF'); head.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 2, true); head.setUint32(24, 44100, true); head.setUint32(28, 176400, true); head.setUint16(32, 4, true); head.setUint16(34, 16, true); s(36, 'data'); head.setUint32(40, n * 4, true);
    parts.push(head.buffer);
    for (let i = 0; i < n; i += 1 << 20) {
      if (me !== token) return blob;
      const m = Math.min(n, i + (1 << 20)), o = new Int16Array((m - i) * 2);
      for (let k = i, j = 0; k < m; k++) { const l = L[k], r = R[k]; o[j++] = l < -1 ? -32768 : l > 1 ? 32767 : l * 32767; o[j++] = r < -1 ? -32768 : r > 1 ? 32767 : r * 32767; }
      parts.push(o.buffer);
      await new Promise(r => setTimeout(r));
    }
    return new Blob(parts, { type: 'audio/wav' });
  }
  async function load(list, o, blob, go, hs) {
    const me = ++token;
    pause(); music = false; lag = 0; snd.onerror = snd.onloadedmetadata = null; snd.removeAttribute('src'); snd.load(); if (url) { URL.revokeObjectURL(url); url = ''; }
    notes = list; keys = o.keys; kind = o.kind; hit = Array(keys).fill(-1e9); held = Array(keys).fill(0); art = {};
    long = notes.reduce((m, n) => Math.max(m, n.e ? n.e - n.t : 0), 0);
    start = notes[0]?.t || 0; end = Math.max(0, ...notes.slice(-40).map(n => Math.max(n.t, n.e)), notes.length ? notes.at(-1).t : 0) + 900;
    seek(o.preview || Math.max(0, start + (end - start) * .4 - 1000)); pop = -1e9;
    on.state('load');
    own = null; on.own?.();
    if (hs) new OfflineAudioContext(1, 1, 44100).decodeAudioData(await hs.arrayBuffer()).then(b => { if (me === token) { own = b; pick(); on.own?.(); } }, () => { });
    pick();
    if (!blob) { on.state('mute'); if (go) play(); return; }
    let src = blob;
    try { const l = await prior(blob, kind); if (me !== token) return; lag = l; src = await exact(blob, me); } catch { /* the browser may still play it as it is */ }
    if (me !== token) return;
    const ok = await new Promise(r => { snd.onloadedmetadata = () => r(true); snd.onerror = () => r(false); snd.src = url = URL.createObjectURL(src); });
    if (me !== token) return;
    music = ok;
    if (!ok) { on.state('bad'); if (go) play(); return; }
    // The preview ends when the music does, not at the last note
    if (snd.duration > 0 && isFinite(snd.duration)) { end = Math.max(end, snd.duration * 1000 - lag); on.span?.(end); on.time(t, end); }
    snd.playbackRate = rate; put(); on.state('ready');
    if (go) play();
  }
  const put = () => { if (music) { seeking = performance.now(); snd.currentTime = clamp((t + lag + late() * rate) / 1000, 0, Math.max(0, snd.duration - .05) || 0); } };
  function seek(ms) { t = clamp(ms, 0, end); next = at(t); held.fill(0); hit.fill(-1e9); put(); hush(); if (!raf) draw(performance.now()); on.time(t, end); }
  async function play() {
    if (playing || !notes.length) return;
    if (t >= end - 50) seek(0);
    playing = true; graph(); on.state('play');
    if (music && (t + lag) / 1000 < snd.duration - .05) { put(); try { await snd.play(); } catch { pause(); return; } }
    if (!playing) return;
    hush(); clearInterval(hsTimer); hsTimer = setInterval(schedule, 25);
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
  }
  function pause() { if (!playing) return; playing = false; snd.pause(); on.clock?.(t, rate, false); clearInterval(hsTimer); hush(); on.state('pause'); if (!raf) draw(performance.now()); }
  function step(now) {
    raf = 0;
    if (!playing) { if (shown) draw(now); return; }
    raf = requestAnimationFrame(step);
    const dt = Math.min(100, now - last); last = now;
    if (music && !snd.paused && !snd.ended) {
      const real = snd.currentTime * 1000 - lag - late() * rate, guess = t + dt * rate, off = real - guess;
      // The audio clock ticks in steps: follow it without copying its jitter
      if (now - seeking < 160 && Math.abs(off) > 60) t = real; else t = Math.abs(off) > 80 ? real : guess + off * .08;
    } else t += dt * rate;
    let chord = 0;
    while (next < notes.length && notes[next].t <= t) { const n = notes[next++]; hit[n.l] = now; if (n.e) held[n.l] = n.e; pop = now; chord++; }
    if (chord) on.hit(chord);
    schedule();
    if (t >= end) { pause(); t = end; }
    on.clock?.(t, rate, playing);
    on.time(t, end);
    if (shown) draw(now);
  }
  const at = ms => { let a = 0, b = notes.length; while (a < b) { const m = a + b >> 1; if (notes[m].t < ms) a = m + 1; else b = m; } return a; };

  /* ---------- Playfield ---------- */
  function size() {
    const r = cv.getBoundingClientRect(); D = Math.min(2, devicePixelRatio || 1);
    if (!r.width || (W === r.width && H === r.height && cv.width === Math.round(W * D))) return;
    W = r.width; H = r.height; cv.width = Math.round(W * D); cv.height = Math.round(H * D); art = {}; draw(performance.now());
  }
  // osu! plays downwards and StepMania upwards, unless you say otherwise
  const lane = () => Math.min(kind === 'sm' ? 84 : 78, (W - 24) / keys), up = () => dir ? dir === 'up' : kind === 'sm';
  const paintOf = n => kind === 'sm' ? QUANT[n.q] : colOf(n.l);
  const colOf = l => keys === 4 ? (l === 0 || l === 3 ? '#f6efe8' : colour.a) : l * 2 + 1 === keys ? colour.b : (Math.min(l, keys - 1 - l) % 2 ? colour.a : '#f6efe8');
  const ANG = [Math.PI / 2, 0, Math.PI, -Math.PI / 2];
  function sprite(key, w, h, f) {
    if (art[key]) return art[key];
    const s = document.createElement('canvas'); s.width = Math.ceil(w * D); s.height = Math.ceil(h * D);
    const g = s.getContext('2d'); g.scale(D, D); f(g); return art[key] = s;
  }
  function arrow(g, w, l) {
    const s = w / 100; g.translate(w / 2, w / 2); g.rotate(ANG[l]); g.scale(s, s);
    g.beginPath(); g.moveTo(0, 40); g.lineTo(40, 0); g.lineTo(26, -14); g.lineTo(11, 1); g.lineTo(11, -40); g.lineTo(-11, -40); g.lineTo(-11, 1); g.lineTo(-26, -14); g.lineTo(-40, 0); g.closePath(); g.lineJoin = 'round';
  }
  const note = (n, w) => kind === 'sm'
    ? sprite('n' + n.l + n.q, w, w, g => { arrow(g, w, n.l); const k = QUANT[n.q], f = g.createLinearGradient(0, -40, 0, 40); f.addColorStop(0, '#fff'); f.addColorStop(.42, k); f.addColorStop(1, k); g.fillStyle = f; g.fill(); g.lineWidth = 5; g.strokeStyle = '#000a'; g.stroke(); })
    : sprite('b' + n.l, w, 26, g => { g.fillStyle = colOf(n.l); g.beginPath(); g.roundRect(3, 2, w - 6, 22, 4); g.fill(); g.fillStyle = '#ffffff55'; g.fillRect(8, 4, w - 16, 3); g.fillStyle = '#0003'; g.fillRect(8, 19, w - 16, 3); });

  function draw(now) {
    if (!W) return;
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H);
    const w = lane(), x0 = (W - w * keys) / 2, flip = up(), rec = flip ? 62 : H - 64, v = scroll * .82, dir = flip ? 1 : -1;
    c.fillStyle = '#05070ccc'; c.fillRect(x0, 0, w * keys, H);
    c.fillStyle = '#ffffff12'; for (let l = 0; l <= keys; l++) c.fillRect(x0 + l * w - .5, 0, 1, H);
    for (let l = 0; l < keys; l++) {
      const k = held[l] > t ? 1 : clamp(1 - (now - hit[l]) / 190, 0, 1);
      if (k > 0) { const y1 = flip ? Math.min(H, rec + H * .62) : Math.max(0, rec - H * .62), g = c.createLinearGradient(0, rec, 0, y1); g.addColorStop(0, tint(kind === 'sm' ? colour.a : colOf(l), .34 * k)); g.addColorStop(1, tint(colour.a, 0)); c.fillStyle = g; c.fillRect(x0 + l * w + 1, Math.min(rec, y1), w - 2, Math.abs(y1 - rec)); }
    }
    if (!notes.length) return;
    const span = (flip ? H - rec : rec) / v + 120, y = ms => rec + dir * (ms - t) / rate * v, from = at(t - long - 10), to = at(t + span * rate);
    // Receptors below the notes
    for (let l = 0; l < keys; l++) {
      const k = held[l] > t ? 1 : clamp(1 - (now - hit[l]) / 150, 0, 1), x = x0 + l * w;
      if (kind === 'sm') { const s = calm.matches ? 1 : 1 - .1 * k, r = sprite('r' + l, w, w, g => { arrow(g, w, l); g.fillStyle = '#ffffff1f'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#ffffffa6'; g.stroke(); }); c.drawImage(r, x + w * (1 - s) / 2, rec - w * s / 2, w * s, w * s); }
      else { c.fillStyle = '#ffffff30'; c.fillRect(x + 3, rec - 2, w - 6, 4); c.fillStyle = k > 0 ? tint(colOf(l), .25 + .7 * k) : '#ffffff1c'; c.beginPath(); c.roundRect(x + 5, flip ? rec - 49 : rec + 15, w - 10, 34, 6); c.fill(); }
    }
    for (let i = to - 1; i >= from; i--) {
      const n = notes[i];
      if (!n.e) continue;
      if (n.e < t) continue;
      const a = n.t < t ? rec : y(n.t), b = clamp(y(n.e), -200, H + 200), k = paintOf(n), m = kind === 'sm' ? .3 : .16;
      const g = c.createLinearGradient(0, a, 0, b); g.addColorStop(0, tint(k, n.t < t ? .95 : .72)); g.addColorStop(1, tint(k, .34)); c.fillStyle = g;
      c.beginPath(); c.roundRect(x0 + n.l * w + w * m, Math.min(a, b), w * (1 - 2 * m), Math.max(2, Math.abs(b - a)), kind === 'sm' ? w * (.5 - m) : 4); c.fill();
    }
    for (let i = to - 1; i >= from; i--) {
      const n = notes[i];
      if (n.t < t && !(n.e > t)) continue;
      const s = note(n, w), p = n.t < t ? rec : y(n.t), h = s.height / D;
      c.drawImage(s, x0 + n.l * w, p - h / 2, w, h);
    }
    if (!calm.matches) for (let l = 0; l < keys; l++) {
      const q = (now - hit[l]) / 240; if (q < 0 || q >= 1) continue;
      const x = x0 + (l + .5) * w, r = w * (.26 + .28 * (1 - (1 - q) ** 3));
      c.strokeStyle = tint(kind === 'sm' ? '#ffffff' : colOf(l), .85 * (1 - q)); c.lineWidth = 3 * (1 - q) + .5;
      c.beginPath(); c.moveTo(x, rec - r); c.lineTo(x + r, rec); c.lineTo(x, rec + r); c.lineTo(x - r, rec); c.closePath(); c.stroke();
    }
    // How many notes have gone by, where the combo would be
    const g = flip ? c.createLinearGradient(0, H, 0, H - 90) : c.createLinearGradient(0, 0, 0, 90); g.addColorStop(0, '#05070c'); g.addColorStop(1, '#05070c00'); c.fillStyle = g; c.fillRect(x0, flip ? H - 90 : 0, w * keys, 90);
    if (playing && next && t > start) { const k = calm.matches ? 0 : clamp(1 - (now - pop) / 120, 0, 1); c.save(); c.translate(W / 2, H * (flip ? .58 : .42)); c.scale(1 + .07 * k, 1 + .07 * k); c.font = `900 ${Math.min(58, w * .72)}px Archivo, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 6; c.lineJoin = 'round'; c.strokeStyle = '#000b'; c.strokeText(next, 0, 0); c.fillStyle = '#ffffffe6'; c.fillText(next, 0, 0); c.restore(); }
  }
  function tint(hex, k) { const n = parseInt(hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1, 7), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${k})`; }

  new ResizeObserver(size).observe(cv);
  new IntersectionObserver(es => { shown = es.at(-1).isIntersecting; if (shown && !playing) draw(performance.now()); }).observe(cv);
  const kick = () => { if (playing && !raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
  // A tab in the background stops drawing but not playing: the clock catches up from the music
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
  const redraw = () => { if (!playing) draw(performance.now()); };
  return {
    load, play, pause, seek, size, clear() { ++token; pause(); snd.onerror = snd.onloadedmetadata = null; snd.removeAttribute('src'); snd.load(); if (url) URL.revokeObjectURL(url); url = ''; notes = []; music = false; own = null; draw(0); },
    toggle: () => playing ? pause() : play(),
    set rate(v) { rate = v; snd.playbackRate = v; if (playing) hush(); redraw(); },
    set volume(v) { vol = v; if (out) out.gain.setTargetAtTime(v, ctx.currentTime, .015); else snd.volume = v; },
    set scroll(v) { scroll = v; redraw(); }, set colour(p) { colour = p; art = {}; redraw(); },
    set dir(v) { dir = v; redraw(); }, get up() { return up(); },
    set pitch(p) { lock = !!p.lock; semis = +p.semis || 0; tune(); if (playing) hush(); },
    get canShift() { return !!shift || !ctx; },
    set hitsounds(h) {
      if ('on' in h) { hsOn = !!h.on; if (hsOn && ctx) graph(); hush(); }
      if ('kind' in h) { hsKind = h.kind; pick(); }
      if ('volume' in h) { hsVol = h.volume; if (hsOut) hsOut.gain.setTargetAtTime(hsVol, ctx.currentTime, .015); }
    },
    preview(k) { if (!graph()) return; sample(k === 'map' && !own ? 'click' : k).then(b => { if (!b || !ctx) return; const s = ctx.createBufferSource(); s.buffer = b; s.connect(hsOut); s.start(); }, () => { }); },
    get ears() { return music && playing ? ears : null; }, get own() { return !!own; },
    get time() { return t; }, get playing() { return playing; }, get notes() { return notes; }, get end() { return end; }, get music() { return music; }, get lag() { return lag; }, get rate() { return rate; }, audio: snd
  };
};
