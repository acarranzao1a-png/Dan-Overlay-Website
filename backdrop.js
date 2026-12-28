/* The living background of both pages.
   A difficulty terrain printed in ASCII: each cell of the grid shows the glyph of its height (nothing, a dot, a diamond, a
   lattice). It flows, lights up under the pointer, swells with the scroll and carries a wave from every click and every
   change of dan. One fragment shader, at 30 fps, asleep when something covers it. */
window.DAN.backdrop = (first, covers) => {
  'use strict';
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), fine = matchMedia('(hover: hover) and (pointer: fine)');
  const cv = document.getElementById('bg'), gl = cv.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  const none = { pulse() { } };
  if (!gl) return none;
  const FS = `precision highp float;
    uniform vec2 R; uniform float T, S, V, C; uniform vec3 M, A, B, N; uniform vec3 W[4];
    vec2 h(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453) * 2. - 1.; }
    float n(vec2 p) { vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.);
      return mix(mix(dot(h(i), f), dot(h(i + vec2(1, 0)), f - vec2(1, 0)), u.x), mix(dot(h(i + vec2(0, 1)), f - vec2(0, 1)), dot(h(i + vec2(1, 1)), f - vec2(1, 1)), u.x), u.y); }
    void main() {
      vec2 o = vec2(gl_FragCoord.x, R.y - gl_FragCoord.y), id = floor(o / C), l = o - (id + .5) * C;
      vec2 ce = (id + .5) * C, uv = vec2(ce.x, R.y - ce.y) / R.y, p = uv * 1.15; p.y -= S;
      vec2 q = vec2(n(p + vec2(0, T * .11)), n(p + vec2(5.2, 1.3 - T * .09)));
      float e = n(p * .9 + q * 1.5 + vec2(T * .05, 0)) * (1. + V);
      vec2 d = uv - M.xy; e += M.z * .42 * exp(-dot(d, d) * 11.);
      float wave = 0.;
      for (int i = 0; i < 4; i++) { float r = length(uv - W[i].xy) - W[i].z * .75; wave += exp(-r * r * 160.) * exp(-W[i].z * 1.9) * step(.001, W[i].z); }
      float s = .36 + e * .85 + wave * .6, lv = floor(clamp(s, 0., .99) * 6.);
      float D = abs(l.x) + abs(l.y), px = C / 24.;
      float z = lv < 3. ? .3 : lv < 4. ? .31 : lv < 5. ? .4 : .5;
      float th = (lv < 3. ? .75 : lv < 4. ? 1.05 : 1.1) * max(px, .8);
      float g = lv < 1. ? 0. : lv < 2. ? 1. - smoothstep(.8, 1.7, length(l) / max(px, .8)) : 1. - smoothstep(th, th + 1.1, abs(D - z * C) * .7071);
      if (lv > 4.5) { vec2 q = abs(l); g = max(g, 1. - smoothstep(th, th + 1.1, abs(q.x + q.y - C * .5) * .7071)); }
      float hot = clamp(M.z * exp(-dot(d, d) * 16.) + wave, 0., 1.);
      float al = g * ((lv < 2. ? .3 : lv < 3. ? .1 : lv < 4. ? .2 : lv < 5. ? .23 : .25) + .2 * hot) * .76 * (1.02 - .55 * dot(A * A, vec3(.21, .72, .07)));
      float gl = .05 * smoothstep(1.1, 0., length(uv - vec2(0., .9)));
      // blue below, wine half way up, the accent on the heights; and a glow of the first two in opposite corners
      float up = clamp(lv / 5. + hot, 0., 1.); vec3 c = mix(mix(B, N, smoothstep(.1, .55, up)), A, smoothstep(.5, .95, up));
      float wn = .13 * smoothstep(1.25, 0., length((uv - vec2(R.x / R.y, .62)) * vec2(1., .8)));
      gl_FragColor = vec4(c * al * 1.12 + B * gl * 1.5 + N * wn, al + gl + wn);
    }`;
  const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return none;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.bindAttribLocation(pr, 0, 'a'); const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['R', 'T', 'S', 'V', 'C', 'M', 'A', 'B', 'N', 'W'].map(k => [k, gl.getUniformLocation(pr, k)]));
  const rgb = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16) / 255);

  let scale = 1, time = 20, last = 0, raf = 0, rest = false, still = calm.matches, ys = scrollY, vel = 0, slow = 0, seen = 0, wi = 0, dead = false;
  let c = [rgb(first.a), rgb(first.b), rgb(first.w)], goal = c;
  const m = [.5, .5, 0], to = [.5, .5, 0], W = new Float32Array(12);
  function size() { cv.width = Math.max(1, Math.round(innerWidth * scale)); cv.height = Math.max(1, Math.round(innerHeight * scale)); gl.viewport(0, 0, cv.width, cv.height); if (still) draw(); }
  function draw() {
    gl.uniform2f(u.R, cv.width, cv.height); gl.uniform1f(u.T, time); gl.uniform1f(u.S, ys / innerHeight * .3); gl.uniform1f(u.V, vel); gl.uniform1f(u.C, Math.round((innerWidth > 860 ? 24 : 20) * scale));
    gl.uniform3fv(u.M, m); gl.uniform3fv(u.A, c[0]); gl.uniform3fv(u.B, c[1]); gl.uniform3fv(u.N, c[2]); gl.uniform3fv(u.W, W);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function step(now) {
    raf = 0;
    if (rest || still || dead || document.hidden) return;
    raf = requestAnimationFrame(step);
    if (now - last < 30) return;
    const gap = now - last, dt = Math.min(.08, gap / 1000); last = now;
    const k = 1 - Math.exp(-dt * 5);
    time += dt;
    const y0 = ys; ys += (scrollY - ys) * (1 - Math.exp(-dt * 9));
    vel += (Math.min(.45, Math.abs(ys - y0) / innerHeight * 4) - vel) * k;
    for (let i = 0; i < 3; i++) m[i] += (to[i] - m[i]) * k;
    c = c.map((v, i) => v.map((x, j) => x + (goal[i][j] - x) * k));
    for (let i = 2; i < 12; i += 3) if (W[i]) W[i] = W[i] > 3 ? 0 : W[i] + dt;
    draw();
    // A device that cannot keep up gets fewer pixels first, and then a still picture
    if (gap < 300 && ++seen) { if (gap > 48) slow++; if (seen === 60) { if (slow > 24) { if (scale > .5) { scale = scale > .8 ? .75 : .5; size(); } else still = true; } seen = slow = 0; } }
  }
  const wake = () => { if (!raf && !dead && !still) { last = performance.now(); seen = slow = 0; raf = requestAnimationFrame(step); } };
  const wave = (x, y) => { W.set([x / innerHeight, 1 - y / innerHeight, .02], wi); wi = (wi + 3) % 12; };
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', wake);
  document.addEventListener('tint', e => { goal = [rgb(e.detail.a), rgb(e.detail.b), rgb(e.detail.w)]; if (still || calm.matches) { c = goal; draw(); } else wave(innerWidth / 2, innerHeight * .5); });
  if (fine.matches) {
    addEventListener('pointermove', e => { to[0] = e.clientX / innerHeight; to[1] = 1 - e.clientY / innerHeight; to[2] = 1; }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { to[2] = 0; });
  }
  addEventListener('pointerdown', e => wave(e.clientX, e.clientY), { passive: true });
  cv.addEventListener('webglcontextlost', () => { dead = true; cv.style.display = 'none'; });
  const over = new Map();
  const io = new IntersectionObserver(es => {
    es.forEach(e => over.set(e.target, e.intersectionRect.height / innerHeight));
    rest = [...over.values()].some(v => v > .9);
    cv.dataset.rest = rest; if (!rest) wake();
  }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
  covers.forEach(n => io.observe(n));
  size(); if (still) draw(); else wake();
  // The terrain swells a little with each chord of the map being played
  return { pulse: k => { vel = Math.min(.5, vel + k); } };
};
