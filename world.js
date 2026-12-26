/* The living background: a road of notes through a night landscape.
   The land is printed the way the site has always printed it, in diamonds: each cell of a grid looks out, finds the hill
   behind it and draws a diamond of that light. The work is done once per cell and not once per pixel, so it costs a
   fraction of what the old terrain did. Over it, the road, its notes and everything that hits it, in one more draw. */
window.DAN.world = cv => {
  'use strict';
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  // How many pixels it can afford. On integrated graphics the road is drawn a bit smaller and enlarged: nobody can tell, and it is a third less work
  const info = gl.getExtension('WEBGL_debug_renderer_info'), name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
  const pixels = /swiftshader|llvmpipe|basic render|software/i.test(name) ? 4e5 : /intel|uhd|iris|vega|radeon\(tm\) graphics|mali|adreno|powervr|apple gpu/i.test(name) || !name ? 1.46e6 : 2.6e6;

  const HEAD = `#version 300 es
    precision highp float; precision highp int;
    uniform vec2 R, O;          // the canvas in its own px, and the same in px of the page
    uniform vec4 P;             // where the road meets the line: x, y, width of a lane, px per unit of depth
    uniform vec4 Q;             // perspective, sway of the vanishing point, bend sideways, bend upwards
    uniform float Z, T;         // distance travelled, time
    uniform vec3 A, B, N;       // accent, second colour, night
  `;
  // The sky: night above, light at the end of the road. Worked out on a loose mesh, tighter by the horizon, and only
  // filled in between: a gradient this soft does not need to be solved for every pixel
  const SX = 26, SY = 44;
  const SKY = [`${HEAD} uniform vec4 G; out vec3 v; // glow: x, y of the horizon in px, how much blue, how much warm
    void main() {
      int q = gl_VertexID / 6, m = gl_VertexID % 6; vec2 g = vec2(q % ${SX}, q / ${SX}) + vec2(m == 1 || m == 2 || m == 4 ? 1 : 0, m == 2 || m == 4 || m == 5 ? 1 : 0);
      float r = g.y / ${SY}., hy = clamp(G.y / R.y, .02, .98), u = r < .7 ? 1. - r / .7 : (r - .7) / .3; u = u * u * (1.4 - .4 * u);
      vec2 p = vec2(g.x / ${SX}., r < .7 ? hy * (1. - u) : hy + (1. - hy) * u) * R;
      if (r == 0.) p.y = 0.; if (r == 1.) p.y = R.y;
      vec2 d = (p - G.xy) / R.y; float up = max(0., -d.y), dn = max(0., d.y);
      float blue = exp(-(d.x * d.x * .9 + up * up * 4.6 + dn * dn * 16.)), warm = exp(-(d.x * d.x * 7. + up * 34. + dn * dn * 2600.)), far = exp(-(d.x * d.x * 2.6 + up * up * 44. + dn * dn * 400.));
      vec3 c = N * (.5 + .5 * exp(-up * 1.9)), deep = mix(N, B, .42) * vec3(.62, .86, .92);
      c = mix(c, deep, blue * G.z); float heart = exp(-(d.x * d.x * 13. + up * 88. + dn * dn * 7000.));
      c = mix(c, mix(A, vec3(.9, .12, .22), .5) * .72, min(.8, far * G.w * .5)); c = mix(c, A * vec3(1.06, 1., .92), min(1., warm * G.w * 1.15)); v = c + vec3(1., .74, .42) * heart * G.w * .62;
      gl_Position = vec4(2. * p.x / R.x - 1., 1. - 2. * p.y / R.y, 0, 1);
    }`,
    `${HEAD} in vec3 v; out vec4 o; void main() { o = vec4(v + (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5) * .0039, 1.); }`];
  // The hills themselves, for whoever needs to know where they are
  const HILLS = `
    uniform vec4 L;             // height of the hills, where the valley ends, where the hills are whole, how much light
    uniform vec3 E[32];         // the music: bass, beat and middle, now and every 50 ms before
    uniform vec2 F;             // how long ago the second one was, in those steps; how much music there is
    // Sound runs along the valley: what is far away hears it later
    vec3 heard(float d) { if (F.y < .01) return vec3(0); float u = max(0., d) * .8; u = min(u < F.x ? u / F.x : 1. + u - F.x, 30.9); int i = int(u); return mix(E[i], E[i + 1], u - float(i)); }
    float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float n2(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
    float land(vec2 p) {
      float side = smoothstep(L.y, L.z, abs(p.x));
      vec2 q = vec2(p.x, p.y + Z);
      float a = n2(q * vec2(.21, .17) + vec2(3., T * .05)), b = n2(q * .52 + 11.);
      if (side <= 0.) return 0.;
      vec3 m = heard(p.y); // the bass lifts them, the middle roughens them, each beat goes through as a wave
      return side * L.x * (a * a * 1.7 * (1. - .14 * F.y + .24 * m.x) + b * .42 * (1. - .24 * F.y + .55 * m.z) + m.y * (.12 + .36 * a));
    }`;
  // The stars. One point each, hung from the end of the road so they turn with the view, and out of sight behind the hills.
  // Most are dust that breathes; a few are bright, and every some seconds one of those catches the light
  const STARS = [`${HEAD} ${HILLS}
    uniform vec4 V;             // the window it is drawn in: x, y, width, height in px
    uniform vec4 U;             // the music now: bass, beat, middle, sparkle
    uniform float J;            // how many sparkles so far: each one is for other stars
    uniform vec4 G;             // the end of the road, in px; px of the canvas in each px of the page; how much they are dimmed
    flat out vec3 c; flat out vec4 g; // colour; size in px, length of the rays, turn
    uvec3 mixed(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
    void main() {
      uint i = uint(gl_VertexID); vec3 r = vec3(mixed(uvec3(i, 7u, 3u))) / 4294967295., k = vec3(mixed(uvec3(i, 91u, 17u))) / 4294967295.;
      gl_Position = vec4(9, 9, 9, 1); gl_PointSize = 0.; c = vec3(0); g = vec4(0);
      int q = gl_VertexID % 24, kind = q == 0 ? 2 : q < 5 ? 1 : 0; // one in 24 is a jewel, four more are bright
      float px = G.z, wide = V.z + 120. * px, up = kind == 2 ? .1 + .9 * r.y : r.y, own = k.x < .34 ? U.y : k.x < .6 ? U.z * .6 : U.w, small = min(1., V.w / R.y * 1.2);
      vec2 s = vec2(V.x - 60. * px + mod(r.x * wide + (G.x - V.x) + T * .55 * px, wide), G.y - up * V.w * 1.02);
      if (s.y < V.y - 40. * px || s.y > V.y + V.w) return;
      // nothing bright behind small words: the menu, and the lines in the middle
      float mid = abs(s.x - V.x - V.z * .5) / V.z, low = s.y - V.y;
      if (kind == 2 && (mid < .27 || low < 74. * px)) kind = 1;
      if (kind == 1 && (mid < .17 && low > V.w * .3 || mid < .34 && low < 74. * px)) kind = 0;
      float e = P.y - s.y, K = Q.x, fall = P.w - K * e, top = L.x * (2.2 + .5 * F.y), a = K > .01 ? -.72 / K * (1. - clamp(e / (R.y * .3), 0., 1.)) : -9., z = 34.;
      if (fall > .01) { a = max(a, (e - top * P.z) / fall); z = min(z, e / fall); } else if (e > top * .74 * P.z) z = a;
      if (z > a) for (int i = 1; i <= 19; i++) {
        float u = float(i) / 19., d = a + (z - a) * u * (.45 + .55 * u), x = ((s.x - P.x - Q.y) * (1. + K * d) + Q.y) / P.z - Q.z * d * d * .01;
        if ((e - fall * d) / P.z - Q.w * d * d * .01 - land(vec2(x, d)) <= 0.) return;
      }
      float w = .5 + .5 * sin(T * (.7 + 1.5 * k.x) + k.y * 6.283), glint = pow(.5 + .5 * sin(T * (.42 + .5 * k.z) + r.z * 6.283), 14.);
      if (fract(k.z * 7. + J * .618) < .2) glint = max(glint, U.w * .9);
      float size = kind == 2 ? mix(52., 92., k.x) * (.62 + .62 * glint) : kind == 1 ? mix(13., 24., k.x) * (.7 + .5 * glint) : mix(2.6, 5.2, k.x * k.x);
      float light = kind == 2 ? .84 + .1 * w + 1.1 * glint : kind == 1 ? .52 + .24 * w + .9 * glint : mix(.3, .85, k.z * k.z) * (.42 + .58 * w);
      vec3 tone = k.y < .56 ? vec3(.93, .96, 1.) : k.y < .84 ? vec3(.6, .83, 1.) : mix(vec3(1., .95, .86), A, .38);
      light *= 1. + own * (kind == 0 ? .9 : .5); size *= 1. + own * .28;
      c = tone * light * smoothstep(.0, .14, up) * G.w;
      size *= px * small; gl_PointSize = max(2., size);
      g = vec4(gl_PointSize, float(kind), (k.z - .5) * .5 + (.5 - glint) * .22, glint);
      gl_Position = vec4(2. * s.x / R.x - 1., 1. - 2. * s.y / R.y, 0, 1);
    }`,
    `${HEAD} flat in vec3 c; flat in vec4 g; out vec4 o;
    void main() {
      vec2 p = gl_PointCoord * 2. - 1.; float a;
      if (g.y < .5) { float r = max(0., 1. - dot(p, p)); a = r * r * 1.25; }
      else {
        float s = sin(g.z), k = cos(g.z); p = mat2(k, -s, s, k) * p;
        float r = length(p), wide = g.y > 1.5 ? 1. : 1.9; vec2 l = max(vec2(0), 1. - abs(p)), t = p * g.x / wide;
        // four rays as thin as a hair, a heart and the air around it
        a = l.x * l.x * l.x / (1. + t.y * t.y * 1.1) + l.y * l.y * l.y / (1. + t.x * t.x * 1.1);
        a = a * (.6 + .6 * g.w) + 1.5 * exp(-r * r * (g.y > 1.5 ? 190. : 42.)) + (g.y > 1.5 ? .2 : .12) * exp(-r * r * 11.);
        a *= smoothstep(1., .75, r);
      }
      o = vec4(c * a, 0.); // light added to the night, never paint over it
    }`];
  // The land. Every vertex is a cell: it walks along its ray until it finds the ground
  const LAND = [`${HEAD} ${HILLS}
    uniform vec4 V;             // the window it is drawn in: x, y, width, height in px
    uniform vec3 M;             // the pointer on the ground: x, depth, strength
    uniform vec4 W[4];          // waves from each blow: x, depth, radius, strength
    uniform vec2 D;             // cell size, how much the land is dimmed
    uniform int X;              // columns
    flat out vec4 c; flat out vec3 g; // colour; size, radius, filled
    float ring(vec2 p) { float s = 0.; for (int i = 0; i < 4; i++) if (W[i].w > .01) { float r = length((p - vec2(W[i].x, W[i].y)) * vec2(1., .8)) - W[i].z; s += W[i].w * exp(-r * r * 1.3); } return s; }
    void main() {
      vec2 id = vec2(gl_VertexID % X, gl_VertexID / X), s = V.xy + (id + .5) * D.x;
      gl_Position = vec4(2. * s.x / R.x - 1., 1. - 2. * s.y / R.y, 0, 1);
      float e = P.y - s.y, K = Q.x, fall = P.w - K * e, top = L.x * (2.2 + .5 * F.y);
      // the ray, in lanes: how high it is and how far to the side at each depth
      float near = K > .01 ? -.72 / K : -9., far = 34.;
      float a = near * (1. - clamp(e / (R.y * .3), 0., 1.)), z = far;
      if (fall > .01) { a = max(a, (e - top * P.z) / fall); z = min(far, e / fall); }
      else if (e > top * .74 * P.z) z = a;
      float d = a, was = a, y = 1., ly = 1., hit = 0.;
      if (z > a) for (int i = 1; i <= 19; i++) {
        float u = float(i) / 19.; d = a + (z - a) * u * (.45 + .55 * u);
        float x = ((s.x - P.x - Q.y) * (1. + K * d) + Q.y) / P.z - Q.z * d * d * .01;
        y = (e - fall * d) / P.z - Q.w * d * d * .01 - land(vec2(x, d));
        if (y <= .0) { d = was + (d - was) * ly / max(1e-4, ly - y); hit = 1.; break; }
        was = d; ly = y;
      }
      float w = 1. + K * d, x = ((s.x - P.x - Q.y) * w + Q.y) / P.z - Q.z * d * d * .01;
      vec2 p = vec2(x, d);
      float v = 0., o = 0., sz = 0.;
      vec3 k = B;
      if (hit > .5 || (z < far && z > a)) {
        float hh = land(p), dx = land(p + vec2(.3, 0)) - hh, dz = (land(p + vec2(0, .3)) - hh) / .3, tall = clamp(hh / max(.4, L.x * 1.2), 0., 1.);
        // lit from the end of the road: how far below its own crest each cell is, in px, says how much light is left
        float under = 0.;
        if (hit > .5) for (int i = 1; i <= 5; i++) { float q = d + float(i * i) * .2, x = ((s.x - P.x - Q.y) * (1. + K * q) + Q.y) / P.z - Q.z * q * q * .01; under = max(under, (land(vec2(x, q)) - (e - fall * q) / P.z + Q.w * q * q * .01) * P.z / (1. + K * q)); }
        vec3 m = heard(d);
        float rim = exp(-under / (D.x * 2.9)) * smoothstep(.04, .3, tall), side = clamp(.46 - sign(p.x) * dx * 2.4 + dz * .22, 0., 1.);
        float fog = exp(-max(0., d) * .05), r = ring(p), dd = M.z * exp(-dot((p - M.xy) * vec2(1., .7), (p - M.xy) * vec2(1., .7)) * .5);
        float road = smoothstep(1.9, 2.5, abs(p.x));
        v = (.05 + .46 * side * (.16 + .84 * tall) + .84 * rim * rim * (1. + .45 * m.y) + m.y * (.17 + .3 * tall * side)) * fog * road + (r * .8 + dd * .55) * (.35 + .65 * road) * fog;
        k = mix(B * vec3(.6, .82, 1.), A, clamp(smoothstep(.16, .7, rim) + r * .9 + dd * .8 + m.y * tall * .5, 0., 1.));
        o = smoothstep(.34, .62, v);
      }
      v *= L.w * D.y;
      sz = clamp(sqrt(max(0., v)) * .74, 0., .62);
      if (v < .03) { gl_Position = vec4(9, 9, 9, 1); gl_PointSize = 0.; return; }
      float rad = max(.85, sz * D.x * .72);
      gl_PointSize = ceil(rad * 2. + 2.);
      g = vec3(gl_PointSize, rad, o);
      c = vec4(k, clamp(.2 + v * .72, 0., .92));
    }`,
    `${HEAD} flat in vec4 c; flat in vec3 g; out vec4 o;
    void main() {
      vec2 l = abs(gl_PointCoord - .5) * g.x; float d = l.x + l.y;
      float full = clamp(g.y - d + .5, 0., 1.), line = clamp(1.15 - abs(d - g.y + 1.), 0., 1.);
      float a = c.a * mix(max(line, full * .2), full, max(g.z, step(g.y, 2.2)));
      o = vec4(c.rgb * a, a);
    }`];
  // Everything with an edge: the road, notes, words, sparks. Four corners each, all in one draw
  const FLAT = [`${HEAD}
    layout(location = 0) in vec3 p; layout(location = 1) in vec2 u; layout(location = 2) in vec4 c; layout(location = 3) in vec2 k;
    out vec2 q; out vec4 v; flat out float kind;
    void main() {
      q = u; v = c; kind = k.x;
      if (k.y > .5) { gl_Position = vec4(2. * p.x / O.x - 1., 1. - 2. * p.y / O.y, 0, 1); return; } // in px of the page
      float w = 1. + Q.x * p.z, dd = p.z * p.z * .01 * step(0., p.z);
      float x = P.x * w + Q.y * (w - 1.) + (p.x + Q.z * dd) * P.z, y = P.y * w - P.w * p.z - (p.y + Q.w * dd) * P.z;
      gl_Position = vec4(2. * x / R.x - w, w - 2. * y / R.y, 0, w);
    }`,
    `${HEAD} in vec2 q; in vec4 v; flat in float kind; out vec4 o; uniform sampler2D S;
    void main() {
      float a;
      if (kind > 2.5) { float r = max(0., 1. - q.y * q.y); a = r * r * min(1., (1. - abs(q.x)) * 6.); } // a band of light
      else if (kind > 1.5) a = texture(S, q).a;                                         // letters
      else if (kind > .5) { float r = max(0., 1. - dot(q, q)); a = r * r; }              // a soft light
      else { vec2 w = fwidth(q); vec2 e = clamp((1. - abs(q)) / max(w, 1e-5) + .02, 0., 1.); a = e.x * e.y; } // an edge
      a *= v.a; o = vec4(v.rgb * a, kind == 1. || kind == 3. ? a * .25 : a);
    }`];

  const make = ([vs, fs]) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p) + [...gl.getAttachedShaders(p)].map(s => gl.getShaderInfoLog(s)).join('\n')); return null; }
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const sky = make(SKY), stars = make(STARS), ground = make(LAND), flat = make(FLAT);
  if (!sky || !stars || !ground || !flat) return null;

  /* ---------- One buffer of plates, filled again every frame ---------- */
  const MAX = 3400, STRIDE = 28, raw = new ArrayBuffer(MAX * 4 * STRIDE), F = new Float32Array(raw), U = new Uint32Array(raw);
  const vao = gl.createVertexArray(), empty = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); let n = 0;
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, raw.byteLength, gl.DYNAMIC_DRAW);
  { const ix = new Uint16Array(MAX * 6); for (let i = 0; i < MAX; i++) ix.set([0, 1, 2, 2, 1, 3].map(v => v + i * 4), i * 6); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); }
  // x y z | u v | rgba | kind and space packed as two halves
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, STRIDE, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, STRIDE, 20);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.UNSIGNED_SHORT, false, STRIDE, 24);
  gl.bindVertexArray(null);
  const ink = (c, a) => (Math.max(0, Math.min(255, a * 255)) << 24 | c[2] * 255 << 16 | c[1] * 255 << 8 | c[0] * 255) >>> 0;
  let at = 0;
  const vert = (x, y, z, u, v, c) => { const o = at * 7; F[o] = x; F[o + 1] = y; F[o + 2] = z; F[o + 3] = u; F[o + 4] = v; U[o + 5] = c; U[o + 6] = tag; at++; };
  let tag = 0; const as = (kind, screen) => { tag = kind | screen << 16; };
  // A plate given by its corners: near left, near right, far left, far right
  const plate = (a, b, c, d, k0, k1, u0 = -1, v0 = -1, u1 = 1, v1 = 1) => { if (n >= MAX) return; n++; vert(a[0], a[1], a[2], u0, v0, k0); vert(b[0], b[1], b[2], u1, v0, k0); vert(c[0], c[1], c[2], u0, v1, k1); vert(d[0], d[1], d[2], u1, v1, k1); };
  // Lying on the road; standing on it; and flat on the screen
  const lie = (x0, x1, d0, d1, y, k0, k1 = k0) => { if (n >= MAX) return; n++; vert(x0, y, d0, -1, -1, k0); vert(x1, y, d0, 1, -1, k0); vert(x0, y, d1, -1, 1, k1); vert(x1, y, d1, 1, 1, k1); };
  const stand = (x0, x1, y0, y1, d, k0, k1 = k0, u0 = -1, v0 = -1, u1 = 1, v1 = 1) => { if (n >= MAX) return; n++; vert(x0, y0, d, u0, v0, k0); vert(x1, y0, d, u1, v0, k0); vert(x0, y1, d, u0, v1, k1); vert(x1, y1, d, u1, v1, k1); };

  /* ---------- Letters: drawn once, used as a texture ---------- */
  const tex = gl.createTexture(), words = {}; let ready = false;
  function write(list, font) {
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: false }), S = 104, PAD = 14; c.width = 2048; c.height = 1024;
    x.font = font(S); x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; let px = PAD, py = 0; const H = S * 1.1;
    for (const w of list) { const l = Math.ceil(x.measureText(w).width); if (px + l + PAD > c.width) { px = PAD; py += H + PAD; } x.fillText(w, px, py + S * .84); words[w] = [px / c.width, (py + S * .02) / c.height, (px + l) / c.width, (py + S * 1.08) / c.height, l / (S * 1.06)]; px += l + PAD * 2; }
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const x4 = gl.getExtension('EXT_texture_filter_anisotropic'); if (x4) gl.texParameterf(gl.TEXTURE_2D, x4.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    ready = true;
  }

  /* ---------- Drawing ---------- */
  let W = 1, H = 1, S = 1;
  const api = {
    gl, pixels, lie, stand, plate, as, ink, words, write,
    size(w, h, s) { W = w; H = h; S = s; const cw = Math.round(w * s), ch = Math.round(h * s); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; } },
    /* The plates of one view are added between begin and paint */
    begin() { n = at = 0; tag = 0; },
    // e: everything about this view. x y w h in px of the page; the camera in the same px
    paint(e, first) {
      const k = S, { p, q } = e, set = (g) => { gl.useProgram(g.p); gl.uniform2f(g.u.R, cv.width, cv.height); g.u.O && gl.uniform2f(g.u.O, W, H); g.u.P && gl.uniform4f(g.u.P, p[0] * k, p[1] * k, p[2] * k, p[3] * k); g.u.Q && gl.uniform4f(g.u.Q, q[0], q[1] * k, q[2], q[3]); g.u.Z && gl.uniform1f(g.u.Z, e.z); g.u.T && gl.uniform1f(g.u.T, e.t); g.u.A && gl.uniform3fv(g.u.A, e.a); g.u.B && gl.uniform3fv(g.u.B, e.b); g.u.N && gl.uniform3fv(g.u.N, e.n); if (g.u.E) { gl.uniform3fv(g.u.E, e.ear.echo); gl.uniform2f(g.u.F, e.ear.since, e.ear.much); } g.u.U && gl.uniform4fv(g.u.U, e.ear.now); g.u.J && gl.uniform1f(g.u.J, e.ear.count % 1000); };
      const x = Math.round(e.x * k), y = Math.round(e.y * k), w = Math.round((e.x + e.w) * k) - x, h = Math.round((e.y + e.h) * k) - y;
      gl.viewport(0, 0, cv.width, cv.height);
      if (first && !w) return;
      const part = w < cv.width || h < cv.height; if (part) { gl.enable(gl.SCISSOR_TEST); gl.scissor(x, cv.height - y - h, w, h); } else gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND); gl.bindVertexArray(empty);
      set(sky); gl.uniform4f(sky.u.G, e.glow[0] * k, e.glow[1] * k, e.glow[2], e.glow[3]); gl.drawArrays(gl.TRIANGLES, 0, SX * SY * 6);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (e.stars > .01) {
        set(stars); gl.uniform4f(stars.u.V, x, y, w, h); gl.uniform4fv(stars.u.L, e.land); gl.uniform4f(stars.u.G, e.glow[0] * k, e.glow[1] * k, k, e.stars);
        gl.drawArrays(gl.POINTS, 0, Math.min(640, Math.round(e.w * e.h / 2900)));
      }
      if (e.land[3] > .01) {
        const C = Math.max(4, Math.round(e.cell * k)), cols = Math.ceil(w / C), rows = Math.ceil(h / C); set(ground);
        gl.uniform4f(ground.u.V, x, y, w, h); gl.uniform4fv(ground.u.L, e.land); gl.uniform3fv(ground.u.M, e.mouse); gl.uniform4fv(ground.u.W, e.waves); gl.uniform2f(ground.u.D, C, e.dim); gl.uniform1i(ground.u.X, cols);
        gl.drawArrays(gl.POINTS, 0, cols * rows);
      }
      if (n) {
        set(flat); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(raw, 0, at * STRIDE));
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(flat.u.S, 0); gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, 0); gl.bindVertexArray(null);
      }
    },
    get ready() { return ready; }, get plates() { return n; },
  };
  return api;
};
