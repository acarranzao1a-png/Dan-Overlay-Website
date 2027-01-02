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
  const slow = /swiftshader|llvmpipe|basic render|software/i.test(name), pixels = slow ? 4e5 : /intel|uhd|iris|vega|radeon\(tm\) graphics|mali|adreno|powervr|apple gpu/i.test(name) || !name ? 1.46e6 : 2.6e6;

  const HEAD = `#version 300 es
    precision highp float; precision highp int;
    uniform vec2 R, O;          // the canvas in its own px, and the same in px of the page
    uniform vec4 P;             // where the road meets the line: x, y, width of a lane, px per unit of depth
    uniform vec4 Q;             // perspective, sway of the vanishing point, bend sideways, bend upwards
    uniform float Z, T;         // distance travelled, time
    uniform vec3 A, B, N, WN, CY; // accent, blue, night, the wine between the first two, and cyan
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
      c = mix(c, deep, blue * G.z); // dusk: over the sun the night goes through wine before it is blue again; and at our feet, a little of it too
      float dusk = exp(-(d.x * d.x * .62 + up * up * 13.5 + dn * dn * 300.)), feet = smoothstep(.5, 1., p.y / R.y);
      float far_ = d.x * R.y / R.x * 2., turn = smoothstep(-.62, .5, far_); vec3 cold = CY * vec3(.1, .5, .66) + B * .1, wine = WN * vec3(.66, .7, .9) + N * .2;
      c = mix(c, mix(cold, wine, turn), dusk * min(.8, G.w * .78)); c = mix(c, mix(N * .7 + CY * vec3(.0, .10, .17), N * .7 + WN * vec3(.15, .1, .42), smoothstep(-.7, .7, far_)), feet * .75);
      // and two wide lights high up, one of each side, so the night is never one colour
      float hl = exp(-(pow((far_ + .92) * 1.5, 2.) + pow((up - .34) * 2.6, 2.))), hr = exp(-(pow((far_ - .95) * 1.5, 2.) + pow((up - .30) * 2.6, 2.))); c += (CY * vec3(.01, .20, .30) * hl + WN * vec3(.23, .2, .5) * hr) * min(1., G.z) * step(0., -d.y + .02);
      float heart = exp(-(d.x * d.x * 13. + up * 88. + dn * dn * 7000.));
      c = mix(c, mix(A, WN, .7) * .86, min(.86, far * G.w * .62)); c = mix(c, A * vec3(1.06, 1., .92), min(1., warm * G.w * 1.15)); v = c + vec3(1., .74, .42) * heart * G.w * .62;
      gl_Position = vec4(2. * p.x / R.x - 1., 1. - 2. * p.y / R.y, 0, 1);
    }`,
    `${HEAD} in vec3 v; out vec4 o; void main() { o = vec4(v + (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5) * .0039, 1.); }`];
  // The land itself, for whoever needs to know where it is: hills that come towards us as we go
  const HILLS = `
    uniform vec4 L;             // height of the hills, where the valley ends, where the hills are whole, how much light
    uniform vec3 E[32];         // the music: bass, beat and middle, now and every 50 ms before
    uniform vec2 F;             // how long ago the second one was, in those steps; how much music there is
    uniform ivec2 Y;            // steps of a ray, and to its crest: said from outside, or the card writes every loop out in full before it starts
    uniform sampler2D SP;       // the song in twelve bands, a row for each twentieth of a second
    // Sound runs along the valley: what is far away hears it later
    vec3 heard(float d) { if (F.y < .01) return vec3(0); float u = max(0., d) * .8; u = min(u < F.x ? u / F.x : 1. + u - F.x, 30.9); int i = int(u); return mix(E[i], E[i + 1], u - float(i)); }
    float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float n2(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
    float land(vec2 p) {
      float side = smoothstep(L.y, L.z, abs(p.x)); if (side <= 0.) return 0.;
      vec2 q = vec2(p.x, p.y + Z);
      float a = n2(q * vec2(.21, .17) + vec2(3., T * .05)), b = n2(q * .52 + 11.); if (F.y < .01) return side * L.x * (a * a * 1.7 + b * .42);
      // each hill grows with the part of the song that is its own, deep by the road and bright at the sides; and each beat goes through all of them as a wave
      float dd = max(0., p.y), at = clamp((abs(p.x) / (1. + Q.x * dd) - 2.) / max(1., R.x * .5 / P.z - 2.), 0., 1.), s = textureLod(SP, vec2((at * 11. + .5) / 12., (min(dd * .55, 30.) + .5) / 32.), 0.).r; vec3 m = heard(dd);
      return side * L.x * (a * a * 1.7 * mix(1., .55 + .85 * s, F.y) + b * .42 * (1. - .2 * F.y + .5 * m.z) + m.y * (.12 + .36 * a));
    }
    // A ray through a point of the screen, in lanes: how high it is over the land at depth d
    float across(float sx, float d) { return ((sx - P.x - Q.y) * (1. + Q.x * d) + Q.y) / P.z - Q.z * d * d * .01; }
    float over(float sx, float e, float fall, float d) { return (e - fall * d) / P.z - Q.w * d * d * .01 - land(vec2(across(sx, d), d)); }
    // where it starts and where it ends
    vec2 reach(float e, float fall) { float top = L.x * (2.2 + .5 * F.y), a = Q.x > .01 ? -.72 / Q.x * (1. - clamp(e / (R.y * .3), 0., 1.)) : -9., z = 34.; if (fall > .01) { a = max(a, (e - top * P.z) / fall); z = min(z, e / fall); } else if (e > top * .74 * P.z) z = a; return vec2(a, z); }`;
  // The stars, hung from the end of the road so they turn with the view. Dust, thicker along a band that crosses the sky; small ones that breathe;
  // and a few that open slowly, stay and close, each time somewhere else. Now and then one falls
  const FALL = 72;
  const STARS = [`${HEAD} ${HILLS}
    uniform vec4 V;             // the window it is drawn in: x, y, width, height in px
    uniform vec4 U;             // the music now: bass, beat, middle, sparkle
    uniform float J;            // how many sparkles so far: each one is for other stars
    uniform vec4 G;             // the end of the road, in px; px of the canvas in each px of the page; how much they are dimmed
    uniform int X;              // how many stars. The points after them are the one that falls
    flat out vec3 c; flat out vec4 g; // colour; size in px, kind, how open it is upwards and sideways
    uvec3 mixed(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
    vec3 rnd(uint a, uint b) { return vec3(mixed(uvec3(a, b, 3u))) / 4294967295.; }
    void main() {
      float px = G.z; gl_Position = vec4(9, 9, 9, 1); gl_PointSize = 0.; c = vec3(0); g = vec4(0); vec2 s; float up = 1., size, light; vec3 tone;
      if (gl_VertexID >= X) {
        float turn = T / 9. + .4, n = floor(turn), k = float(gl_VertexID - X) / ${FALL}.; vec3 r = rnd(uint(n), 77u);
        float f = (fract(turn) * 9. - r.x * 5.) / 2.3; if (n < 1. || f < 0. || f > 1.25 || V.z < R.x * .9) return;
        float way = r.y < .5 ? 1. : -1., go = 1. - pow(1. - min(1., f), 2.2), along = go - k * .34 * sin(min(1., f) * 2.6); if (along < 0.) return;
        s = vec2(V.x + V.z * (.5 + way * mix(.1, .3, r.z)), V.y + (.03 + .1 * r.x) * V.w) + vec2(way, .34 + .18 * fract(r.z * 9.)) * along * R.y * .62;
        light = pow(1. - k, 2.2) * smoothstep(0., .12, f) * smoothstep(1.25, .7, f) * 1.5; size = mix(4.4, 1.4, sqrt(k)) * px; tone = mix(vec3(1.), CY + .25, min(1., k * 1.8));
        if (k == 0.) { size = 34. * px; g.yzw = vec3(1., .8, .8); }
      } else {
        uint i = uint(gl_VertexID); vec3 r = rnd(i, 7u), k = rnd(i, 91u);
        bool tall = V.z < V.w; int q = gl_VertexID % 44, kind = q == 0 ? 2 : q < 6 ? 1 : 0; float open = 0., wide_ = 0.;
        if (kind == 2) { // one life after another
          float life = T / mix(9., 15., k.x) + k.y * 7., n = floor(life), f = life - n; r = rnd(i, 101u + uint(n)); k.z = r.z;
          open = smoothstep(0., .3, f) * smoothstep(.96, .56, f); wide_ = smoothstep(.1, .42, f) * smoothstep(.88, .5, f);
        } else if (kind == 0 && k.x < .62) r.y = clamp(.16 + .62 * r.x + (r.y + r.z + fract(r.z * 57.) - 1.5) * .2, 0., 1.);
        float near = kind == 2 ? .5 : kind == 1 ? .75 : .45, wide = V.z + 120. * px; up = kind == 2 ? .12 + .88 * r.y : r.y;
        s = vec2(V.x - 60. * px + mod(r.x * wide + (G.x - V.x) * near + T * .7 * near * px, wide), G.y - up * V.w * 1.02);
        if (s.y < V.y - 40. * px || s.y > V.y + V.w) return;
        // the big ones, at the sides. And nothing bright behind small words: the menu, and the lines in the middle
        if (kind == 2) { float x = fract(r.x * 2.), room = tall ? .13 : .27; s.x = V.x + (G.x - V.x - V.z * .5) * .5 + V.z * (r.x < .5 ? .02 + x * room : .98 - x * room); }
        float mid = abs(s.x - V.x - V.z * .5) / V.z, low = s.y - V.y, small = min(1., V.w / R.y * 1.2);
        if (kind == 2 && low < 80. * px) return;
        bool words = tall ? low < V.w * .46 : mid < .17 && low > V.w * .3 || mid < .34 && low < 74. * px; if (kind == 1 && words) kind = 0;
        float w = .5 + .5 * sin(T * (.35 + .7 * k.x) + k.y * 6.283), song = fract(k.z * 7. + J * .618) < .2 ? U.w : 0.;
        if (kind == 2) { size = mix(66., 132., k.x * k.x); light = .3 + .95 * open + .5 * song; g.zw = vec2(.1 + .9 * open, .08 + .92 * wide_) * (1. + .12 * song); }
        else if (kind == 1) { size = mix(16., 30., k.x); light = .28 + .8 * w * w + .8 * song; g.zw = vec2(.34 + .56 * w + .2 * song); g.w *= .82; }
        else { size = mix(2.3, 4.8, k.x * k.x); light = mix(.34, .95, k.z * k.z) * (.4 + .6 * w) * (1. + .7 * (k.x < .62 ? U.y : U.z * .6)); }
        tone = k.y < .5 ? vec3(.9, .95, 1.) : k.y < .76 ? mix(vec3(.75, .92, 1.), CY, .45) : k.y < .9 ? mix(vec3(1., .9, .97), WN, .4) : mix(vec3(1., .93, .82), A, .4);
        g.y = float(kind); size *= px * small * (kind == 2 && tall ? .7 : 1.); light *= smoothstep(.0, .16, up) * (tall && words ? .6 : 1.);
      }
      // out of sight behind the hills, and going out softly just before
      float e = P.y - s.y, fall = P.w - Q.x * e, free = 1e5; vec2 az = reach(e, fall);
      if (az.y > az.x) for (int i = 1; i <= Y.x; i++) { float n = float(i) / float(Y.x), d = az.x + (az.y - az.x) * n * (.45 + .55 * n); free = min(free, over(s.x, e, fall, d) * P.z / (1. + Q.x * d)); if (free <= 0.) return; }
      light *= smoothstep(0., 16., free / px) * G.w; if (light < .01) return;
      c = tone * light; gl_PointSize = g.x = max(2., size);
      gl_Position = vec4(2. * s.x / R.x - 1., 1. - 2. * s.y / R.y, 0, 1);
    }`,
    `${HEAD} flat in vec3 c; flat in vec4 g; out vec4 o;
    // four points with their sides drawn in: the diamond of this site, opened
    float spark(vec2 p, vec2 l) { vec2 q = sqrt(abs(p) / l); return max(0., 1. - q.x - q.y); }
    void main() {
      vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p);
      if (g.y < .5) { float a = max(0., 1. - r); o = vec4(c * a * a * 1.25, 0.); return; }
      bool big = g.y > 1.5; vec2 l = g.zw, q = abs(p), t = q * g.x * .5; // t: the same, in px
      // a small heart with its sides drawn in, four rays as thin as a hair that fade along the way, and coloured air around
      float body = min(1., spark(p, l * (big ? .5 : .92)) * (big ? 3. : 3.6)), air = exp(-r * (big ? 13. : 9.)) * max(0., 1. - r);
      vec2 hair = max(vec2(0), 1. - q / l.yx); hair *= hair; float rays = big ? hair.y * exp(-t.x * t.x * .9) + hair.x * exp(-t.y * t.y * .9) : 0.;
      if (big) body = max(body, .55 * min(1., spark(vec2(p.x + p.y, p.x - p.y) * .707, vec2(.26 * l.y)) * 3.));
      float white = clamp(body * 1.1 + rays * .3, 0., 1.);
      vec3 k = mix(c * 1.15, vec3(dot(c, vec3(.36))), white) * (body + rays * .85) + c * c * air * (big ? .62 : .3) * l.x;
      o = vec4(k, 0.); // light added to the night, never paint over it
    }`];
  // The land. Every vertex is a cell: it walks along its ray until it finds the ground, and fills whole, so the hills end flat and in step with the grid
  const LAND = [`${HEAD} ${HILLS}
    uniform vec4 V;             // the window it is drawn in: x, y, width, height in px
    uniform vec3 M;             // the pointer on the ground: x, depth, strength
    uniform vec4 W[4];          // waves from each blow: x, depth, radius, strength
    uniform vec3 D;             // cell size, how much the land is dimmed, how much body it has
    uniform int X;              // columns
    flat out vec4 c, b; flat out vec3 g; flat out vec2 u; // its diamond: colour; size, radius, filled. The light in the whole cell: its colour and how much above; how much below, and its flat edge if it is the last one
    float ring(vec2 p) { float s = 0.; for (int i = 0; i < 4; i++) if (W[i].w > .01) { float r = length((p - vec2(W[i].x, W[i].y)) * vec2(1., .8)) - W[i].z; s += W[i].w * exp(-r * r * 1.3); } return s; }
    void main() {
      vec2 id = vec2(gl_VertexID % X, gl_VertexID / X), s = V.xy + (id + .5) * D.x; float C = D.x, l = s.x / R.x;
      gl_Position = vec4(2. * s.x / R.x - 1., 1. - 2. * s.y / R.y, 0, 1);
      float e = P.y - s.y, K = Q.x, fall = P.w - K * e; vec2 az = reach(e, fall); float a = az.x, z = az.y, d = a, was = a, y = 1., ly = 1., hit = 0.;
      if (z > a) for (int i = 1; i <= Y.x; i++) {
        float n = float(i) / float(Y.x); d = a + (z - a) * n * (.45 + .55 * n); y = over(s.x, e, fall, d);
        if (y <= 0.) { d = was + (d - was) * ly / max(1e-4, ly - y); hit = 1.; break; }
        was = d; ly = y;
      }
      vec2 p = vec2(across(s.x, d), d);
      float v = 0., o = 0., light = 0.; b = vec4(0); u = vec2(0); vec3 k = B;
      if (hit > .5 || (z < 34. && z > a)) {
        float hh = land(p), dx = land(p + vec2(.3, 0)) - hh, dz = (land(p + vec2(0, .3)) - hh) / .3, tall = clamp(hh / max(.4, L.x * 1.2), 0., 1.);
        // lit from the end of the road: how far below its own crest each cell is, in px, says how much light is left
        float under = 0.; if (hit > .5) for (int i = 1; i <= Y.y; i++) { float q = d + float(i * i) * .12; under = max(under, -over(s.x, e, fall, q) * P.z / (1. + K * q)); } else under = C * 40.;
        vec3 m = heard(d);
        float rim = exp(-under / (C * 2.9)) * smoothstep(.04, .3, tall), side = clamp(.46 - sign(p.x) * dx * 2.4 + dz * .22, 0., 1.);
        float fog = exp(-max(0., d) * .05), r = ring(p), dd = M.z * exp(-dot((p - M.xy) * vec2(1., .7), (p - M.xy) * vec2(1., .7)) * .5);
        float road = smoothstep(1.9, 2.5, abs(p.x)), ray = .55 + .9 * n2(vec2((s.x - P.x) / (C * 2.6) + T * .12, T * .1)), slope = exp(-under / (C * 7. * ray)) * smoothstep(.04, .4, tall);
        v = (.05 + .46 * side * (.16 + .84 * tall) + .84 * rim * rim * (1. + .45 * m.y) + .4 * slope * ray * (.5 + .5 * side) + m.y * (.17 + .3 * tall * side)) * fog * road + (r * .8 + dd * .55) * (.35 + .65 * road) * fog;
        // from left to right: cyan, night, wine, coral. And down each slope, from the bright one to the deep one
        float ll = l + (n2(vec2(p.x * .1, (p.y + Z) * .07) + 31.) - .5) * .26, crest = clamp(smoothstep(.16, .8, rim) + r * .8 + dd * .8, 0., 1.);
        vec3 ruby = WN * vec3(1.12, 1.5, 1.35), high = ll < .5 ? mix(CY * vec3(1.05, 1.08, 1.06), ruby, smoothstep(.24, .5, ll)) : mix(ruby, A * 1.06, smoothstep(.5, .72, ll)), deep = mix(B * vec3(.62, .84, 1.), WN * vec3(.55, .8, 1.5), smoothstep(.26, .74, ll));
        k = mix(deep, high, clamp(slope * .55 + crest, 0., 1.)); k = mix(k, vec3(1.), .2 * smoothstep(.72, 1., rim));
        float glass = D.z * D.y * fog * road * smoothstep(.03, .26, tall) * (.40 + .16 * side + .25 * m.y) * ray, fallen = C * 9. * ray;
        b = vec4(mix(deep, high, .1 + .9 * exp(-under / fallen)), glass * (.08 + .62 * exp(-max(0., under - C * .5) / fallen))); u.x = glass * (.08 + .62 * exp(-(under + C * .5) / fallen));
        o = smoothstep(.34, .62, v);
      }
      v *= L.w * D.y;
      if (v < .03 && b.a < .012) { gl_Position = vec4(9, 9, 9, 1); gl_PointSize = 0.; return; }
      float rad = max(.85, clamp(sqrt(max(0., v)) * .74, 0., .62) * C * .72);
      gl_PointSize = b.a < .012 ? ceil(rad * 2. + 2.) : C; if (b.a < .012) b.a = u.x = 0.;
      g = vec3(gl_PointSize, v < .03 ? 0. : rad, o);
      c = vec4(k, v < .03 ? 0. : clamp(.2 + v * .72, 0., .92));
    }`,
    `${HEAD} flat in vec4 c, b; flat in vec3 g; flat in vec2 u; out vec4 o;
    void main() {
      float f = mix(b.a, u.x, gl_PointCoord.y); o = vec4(b.rgb * f, f * .85);
      if (c.a <= 0.) return;
      vec2 l = abs(gl_PointCoord - .5) * g.x; float d = l.x + l.y;
      float full = clamp(g.y - d + .5, 0., 1.), line = clamp(1.15 - abs(d - g.y + 1.), 0., 1.);
      float a = c.a * mix(max(line, full * .2), full, max(g.z, step(g.y, 2.2)));
      o = vec4(c.rgb * a, a) + o * (1. - a);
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
    gl.linkProgram(p); return p;
  };
  const done = p => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p) + [...gl.getAttachedShaders(p)].map(s => gl.getShaderInfoLog(s)).join('\n')); return null; }
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  // all sent to be prepared at once, and only then asked for: the card does them side by side
  const [sky, stars, ground, flat] = [SKY, STARS, LAND, FLAT].map(make).map(done);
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

  // The song, for the hills to read. One byte a band
  const song = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, song); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 12, 32, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(384));
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.activeTexture(gl.TEXTURE0);

  /* ---------- Drawing ---------- */
  let W = 1, H = 1, S = 1;
  const api = {
    gl, pixels, slow, lie, stand, plate, as, ink, words, write, steps: [19, 6], crowd: 1,
    size(w, h, s) { W = w; H = h; S = s; const cw = Math.round(w * s), ch = Math.round(h * s); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; } },
    /* The plates of one view are added between begin and paint */
    begin() { n = at = 0; tag = 0; },
    hear(d) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, song); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 12, 32, gl.RED, gl.UNSIGNED_BYTE, d); gl.activeTexture(gl.TEXTURE0); },
    // e: everything about this view. x y w h in px of the page; the camera in the same px
    paint(e, first) {
      const k = S, { p, q } = e, set = (g) => { gl.useProgram(g.p); gl.uniform2f(g.u.R, cv.width, cv.height); g.u.O && gl.uniform2f(g.u.O, W, H); g.u.P && gl.uniform4f(g.u.P, p[0] * k, p[1] * k, p[2] * k, p[3] * k); g.u.Q && gl.uniform4f(g.u.Q, q[0], q[1] * k, q[2], q[3]); g.u.Z && gl.uniform1f(g.u.Z, e.z); g.u.T && gl.uniform1f(g.u.T, e.t); g.u.A && gl.uniform3fv(g.u.A, e.a); g.u.B && gl.uniform3fv(g.u.B, e.b); g.u.N && gl.uniform3fv(g.u.N, e.n); g.u.WN && gl.uniform3fv(g.u.WN, e.w3); g.u.CY && gl.uniform3fv(g.u.CY, e.c3); g.u.SP && gl.uniform1i(g.u.SP, 1); g.u.Y && gl.uniform2i(g.u.Y, api.steps[0], api.steps[1]); if (g.u.E) { gl.uniform3fv(g.u.E, e.ear.echo); gl.uniform2f(g.u.F, e.ear.since, e.ear.much); } g.u.U && gl.uniform4fv(g.u.U, e.ear.now); g.u.J && gl.uniform1f(g.u.J, e.ear.count % 1000); };
      const x = Math.round(e.x * k), y = Math.round(e.y * k), w = Math.round((e.x + e.w) * k) - x, h = Math.round((e.y + e.h) * k) - y;
      gl.viewport(0, 0, cv.width, cv.height);
      if (first && !w) return;
      const part = w < cv.width || h < cv.height; if (part) { gl.enable(gl.SCISSOR_TEST); gl.scissor(x, cv.height - y - h, w, h); } else gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND); gl.bindVertexArray(empty);
      set(sky); gl.uniform4f(sky.u.G, e.glow[0] * k, e.glow[1] * k, e.glow[2], e.glow[3]); gl.drawArrays(gl.TRIANGLES, 0, SX * SY * 6);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (e.stars > .01) {
        set(stars); gl.uniform4f(stars.u.V, x, y, w, h); gl.uniform4fv(stars.u.L, e.land); gl.uniform4f(stars.u.G, e.glow[0] * k, e.glow[1] * k, k, e.stars);
        const many = Math.round(Math.min(960, e.w * e.h / 1800) * api.crowd); gl.uniform1i(stars.u.X, many); gl.drawArrays(gl.POINTS, 0, many + FALL);
      }
      if (e.land[3] > .01) {
        const C = Math.max(4, Math.round(e.cell * k)), cols = Math.ceil(w / C), rows = Math.ceil(h / C); set(ground);
        gl.uniform4f(ground.u.V, x, y, w, h); gl.uniform4fv(ground.u.L, e.land); gl.uniform3fv(ground.u.M, e.mouse); gl.uniform4fv(ground.u.W, e.waves); gl.uniform3f(ground.u.D, C, e.dim, e.body); gl.uniform1i(ground.u.X, cols);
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
