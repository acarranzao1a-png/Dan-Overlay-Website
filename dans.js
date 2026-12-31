/* Names, sublevels and colours of the dans. Shared by the landing page and the ISOR test page. */
window.DAN = (() => {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // Colours sampled from the Reform letters and the overlay's own skins
  const T = {
    0: { a: '#c9d0da', b: '#5f6b7d', base: '#101217', g: '#f4f6f9, #8f9bab' },
    11: { l: 'α', n: 'Alpha', a: '#ff8560', b: '#5f50dc', base: '#130f1e', g: '#7d54d6, #e5484d 42%, #ff9a4d 72%, #ffd84d' },
    12: { l: 'β', n: 'Beta', a: '#ffd84f', b: '#f07f2e', base: '#17120a', g: '#ff9247, #ffe851' },
    13: { l: 'γ', n: 'Gamma', a: '#57e6b7', b: '#4a63ff', base: '#0a1416', g: '#ff2d55, #8a2be2 26%, #2b6bff 48%, #57e6b7 76%, #58c04f' },
    14: { l: 'δ', n: 'Delta', a: '#fea54b', b: '#9a63b4', base: '#160f17', g: '#fea54b, #c77b5e 45%, #8a5aa6' },
    15: { l: 'ε', n: 'Epsilon', a: '#ff7aa5', b: '#6fa3d8', base: '#190c16', g: '#fdf0d8, #e8346c 34%, #a33a94 58%, #8fc0e6 82%, #fdf5e4' },
    16: { l: 'ζ', n: 'Zeta', a: '#79dbf6', b: '#fc937c', base: '#0b131b', g: '#fc937c, #c9a6cf 48%, #79dbf6' },
    17: { l: 'η', n: 'Eta', a: '#ff5a4c', b: '#a3160f', base: '#190a0a', g: '#ff7a64, #c01c14' },
    18: { l: 'θ', n: 'Theta', a: '#f8434b', b: '#7c0508', base: '#140506', g: '#ff5a4f, #a00a0d' },
    19: { l: 'ι', n: 'Iota', a: '#ff3d3d', b: '#4d0606', base: '#0e0405', g: '#ff3a30, #8a0a0a' },
    20: { l: 'κ', n: 'Kappa', a: '#eef6f6', b: '#8d9aa0', base: '#0d0e10', g: '#ffffff, #b9fbfd 40%, #9aa0a6 70%, #fcfdd7' },
  };
  // 7K has its own scale, from 0th to Stellium, and the colours of its medals
  const T7 = [['#c3c8d1', '#8e939c'], ['#b4cbe4', '#7f9ab8'], ['#9dd2f2', '#5f9fca'], ['#8fe0ea', '#48a9b8'], ['#94e6c4', '#4fb08a'], ['#a5e89d', '#5fb25a'], ['#d3ee85', '#94b83f'], ['#ffe588', '#d3b23a'], ['#ffc687', '#dd8f35'], ['#ffab8f', '#dc6440'], ['#ff96a0', '#cf3f4c'], ['#b8b0ff', '#6f63dc'], ['#dba9ff', '#9a4fd0'], ['#ff9fe4', '#c546a8'], ['#e58bff', '#7fb2ff', '#ff8d7a']]
    .map(([a, b, c]) => ({ a, b, base: '#0c0f18', g: c ? `${b}, ${a} 52%, ${c}` : `${a}, ${b}` }));
  const SUB = ['Low', 'Mid-Low', 'Mid', 'Mid-High', 'High'];
  // Two palettes: the site's own (the one on the share image) and one per dan
  // a: coral. b: blue. w: the wine between them. c: the cyan at the cold end. The order of the reeded glass on the share image
  const MAIN = { a: '#ff6a3d', b: '#1f8fe6', w: '#d3164f', c: '#12acd8', base: '#050a18', g: '#19bdf0, #1f6fd0 20%, #7a1466 42%, #d3164f 62%, #ff6a3d 82%, #ffb58a' };
  // Each dan's own middle colour, from its gradient; with only two, half way between them
  for (const p of [...Object.values(T), ...T7]) {
    p.c = p.b;
    const g = p.g.match(/#[0-9a-f]{6}/gi), n = g.length, v = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    p.w = n > 2 ? g[n >> 1] : '#' + v(g[0]).map((x, i) => Math.round((x + v(g[1])[i]) / 2).toString(16).padStart(2, '0')).join('');
  }
  const root = document.documentElement, byDan = () => root.classList.contains('by-dan');
  const danPal = t => T[t] || T[0], pal = t => byDan() ? danPal(t) : MAIN;
  const seven = dp => clamp(Math.floor(dp + 1e-9), 0, 14), danPal7 = dp => T7[seven(dp)], pal7 = dp => byDan() ? danPal7(dp) : MAIN;
  function setPalette(dan) {
    root.classList.toggle('by-dan', dan);
    try { localStorage.setItem('palette', dan ? 'dan' : 'main'); } catch { /* private window */ }
    document.dispatchEvent(new CustomEvent('palette'));
  }
  document.querySelectorAll('.pal button').forEach((b, i, all) => {
    const mark = () => b.setAttribute('aria-pressed', byDan() === !!i);
    mark(); document.addEventListener('palette', mark);
    b.addEventListener('click', () => setPalette(!!i));
  });
  // Below 1 the app still says 1st dan, Low
  const tierOf = dp => Math.max(1, Math.floor(dp + 1e-9));
  const subOf = dp => clamp(Math.ceil(Math.round((dp - tierOf(dp)) * 100) / 20 - 1e-9) - 1, 0, 4);
  const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n % 10 < 4 && (n < 11 || n > 13) ? n % 10 : 0] || 'th');
  const nameOf = t => (T[t] && t ? T[t].n : ordinal(t) + ' dan');
  return { T, SUB, pal, danPal, seven, danPal7, pal7, tierOf, subOf, ordinal, nameOf };
})();
