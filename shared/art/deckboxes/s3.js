// Cajas 3/3: cartografia, hielo, egipcia, carmesi, synthwave, cosmica, deco.
import { f1, rng, hash, path, circ, ell, rect, line, grp, star4, starD, ring, leafD, polar, poly, grain, flower, crack, spinG, pulseGlow, flicker, FONT_SANS, FONT_MONO, FONT_SERIF, T } from './base.js';

const hatch = (c, col, op = 0.2, gap = 4, ang = 45, sw = 0.7) => c.pat(gap, gap, `<path d="M0,${gap}L${gap},0" stroke="${col}" stroke-width="${sw}" opacity="${op}"/>`, `rotate(${ang - 45})`);
const panel = (fill, stroke, sw = 2, w = 150, h = 172, r = 6) => rect(-w / 2, -h / 2, w, h, fill, stroke, sw, `rx="${r}"`);
const blob = (R, cx, cy, r, n = 9, jit = 0.35) => { const pts = []; for (let i = 0; i < n; i++) pts.push(polar(r * (1 + (R() - 0.5) * 2 * jit), (i * 360) / n, cx, cy)); return poly(pts); };

// ───────────── cartografia ─────────────
const cartografia = {
  pal: (x) => (x
    ? { base: '#2a1a0e', paper: '#2a1a0e', ink: '#ffcf6a', sea: '#3a7a9a', land: '#ffd98a', navy: '#ffe08a', red: '#ff7a4a', plate: '#150c06', plateOp: 0.88, titleHalo: '#0a0603', sub: '#ffd98a', fxA: '#ffcf6a', fxB: '#ff7a3a', foilHi: '#fffbd0', foil: '#ffd266', foil2: '#e89a2a', foilLo: '#7a4a10' }
    : { base: '#e9d6a8', paper: '#ecdcb0', ink: '#3a2a1a', sea: '#6f9fb0', land: '#dcbc7c', navy: '#24384e', red: '#b8432f', plate: '#24384e', plateOp: 0.94, titleHalo: '#101a26', sub: '#e8d8a8', foilHi: '#f6e2a0', foil: '#cfa84a', foil2: '#9a7a24', foilLo: '#5a420e' }),
  fxk: 'ember', relief: false,
  bg(c, P, w, h, x) {
    const R = rng(14);
    let g = rect(0, 0, w, h, c.lg(x ? [[0, '#3a2412'], [1, '#150a04']] : [[0, '#f0e0b4'], [1, '#d6bc84']], 0, 0, 1, 1));
    for (let i = 0; i < 9; i++) g += path(blob(R, R() * w, R() * h, 22 + R() * 30, 10, 0.4), x ? '#4a2e16' : P.land, x ? '#ffcf6a' : P.ink, 0.6, `opacity="${x ? 0.55 : 0.55}"`) + path(blob(R, R() * w, R() * h, 22 + R() * 30, 10, 0.4), 'none', x ? '#ffcf6a' : P.ink, 0.4, 'opacity=".25"');
    for (let i = 0; i < Math.round(h / 14); i++) g += path(`M-4,${i * 14 + 6}C${w * 0.25},${i * 14 + 14 * R()} ${w * 0.6},${i * 14 - 4 + 10 * R()} ${w + 4},${i * 14 + 6}`, 'none', x ? '#3a7a9a' : P.sea, 0.6, 'opacity=".4"');
    g += path(`M-4,${h * 0.18}C${w * 0.3},${h * 0.1} ${w * 0.5},${h * 0.3} ${w * 0.8},${h * 0.22}S${w + 10},${h * 0.5} ${w * 0.9},${h * 0.7}`, 'none', x ? '#ffcf6a' : P.red, 1.5, 'stroke-dasharray="5 4" opacity=".75"');
    g += rect(0, 0, w, h, c.rg([[0.45, '#000', 0], [1, x ? '#000' : '#4a2a0c', x ? 0.6 : 0.55]], 0.5, 0.5, 0.78)) + grain(c, w, h, 0.28, 0.75, '0.3 0.2 0.1');
    return g;
  },
  frame(c, P, w, h, x) {
    const k = x ? P.ink : P.navy, fg = c.lgu([[0, P.foilHi], [0.5, P.foil], [1, P.foilLo]], 0, 0, w, h);
    let g = rect(8, 8, w - 16, h - 16, 'none', k, 3.4) + rect(14, 14, w - 28, h - 28, 'none', fg, 1.2);
    const tick = (n, fn) => { let s = ''; for (let i = 0; i <= n; i++) s += fn(i); return s; };
    g += tick(Math.round((w - 36) / 9), (i) => (i % 2 ? '' : rect(18 + i * 9, 10.5, 9, 3, k, 'none', 0))) + tick(Math.round((w - 36) / 9), (i) => (i % 2 ? '' : rect(18 + i * 9, h - 13.5, 9, 3, k, 'none', 0)));
    if (h > 100) g += tick(Math.round((h - 36) / 9), (i) => (i % 2 ? '' : rect(10.5, 18 + i * 9, 3, 9, k, 'none', 0) + rect(w - 13.5, 18 + i * 9, 3, 9, k, 'none', 0)));
    return g;
  },
  emblem(c, P, x) {
    const k = P.ink, nav = x ? '#ffe08a' : P.navy, red = P.red;
    let g = circ(0, 0, 76, x ? '#1a0e06' : '#f1e4bc', k, 2.2) + circ(0, 0, 70, 'none', k, 0.8) + circ(0, 0, 62, 'none', k, 1.6);
    g += ring(0, 0, 72, 66, (px, py, a, i) => `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${a})">${line(0, -2, 0, i % 6 === 0 ? 4 : 2, k, i % 6 === 0 ? 1.2 : 0.6)}</g>`);
    const rose = c.lg([[0, x ? '#fff3b0' : '#fff'], [1, nav]], 0, 0, 1, 1);
    for (let i = 0; i < 16; i++) { const a = i * 22.5, L = i % 4 === 0 ? 58 : i % 2 === 0 ? 46 : 30, wd = i % 4 === 0 ? 9 : 6; g += `<g transform="rotate(${a})">${path(`M0,0L${wd},${-L * 0.28}L0,${-L}Z`, i % 4 === 0 ? (i === 0 ? red : nav) : x ? '#d8a040' : '#b6a070', k, 0.8)}${path(`M0,0L${-wd},${-L * 0.28}L0,${-L}Z`, '#fff', k, 0.8, 'opacity=".55"')}</g>`; }
    g += circ(0, 0, 11, x ? '#2a1a0e' : '#f1e4bc', k, 1.6) + circ(0, 0, 6, red, k, 1) + circ(0, 0, 2, '#fff');
    g += path('M0,-58L-5,-66L0,-72L5,-66Z', red, k, 1) + T(0, -76, 'N', 9, k, { w: 700 }) + T(0, 86, '', 1, k) + circ(0, 0, 38, 'none', k, 0.5, 'opacity=".5" stroke-dasharray="2 3"');
    g += ring(0, 0, 4, 78, (px, py, a, i) => ['', '', '', ''].map(() => '').join(''));
    return g;
  },
  seal: { type: 'wax', col: '#a8321f', hi: '#e06a4a', dk: '#4a0e06', band: '#24384e', band2: '#14202e', bandTrim: '#cfa84a',
    glyph: () => path(starD(8, 0, 0, 14, 4.2), '#f1e4bc', '#4a0e06', 1) + circ(0, 0, 3, '#4a0e06') },
};

// ───────────── hielo ─────────────
const flake = (k, sw, arms = 6) => {
  let g = '';
  for (let i = 0; i < arms; i++) {
    g += `<g transform="rotate(${(i * 360) / arms})">${path('M0,0V-62', 'none', k, sw)}`;
    for (const [y, L] of [[-20, 15], [-34, 12], [-48, 8]]) g += path(`M0,${y}L${f1(L * 0.7)},${f1(y - L * 0.7)}M0,${y}L${f1(-L * 0.7)},${f1(y - L * 0.7)}`, 'none', k, sw * 0.8);
    g += path('M0,-62L-5,-70M0,-62L5,-70M0,-62V-72', 'none', k, sw * 0.7) + '</g>';
  }
  return g;
};
const hielo = {
  pal: (x) => (x
    ? { base: '#a8e8ff', deep: '#0a2a6a', ink: '#0a2a6a', plate: '#0a2a6a', plateOp: 0.9, titleHalo: '#031030', sub: '#e8fbff', fxA: '#9ae8ff', fxB: '#ffffff', foilHi: '#ffffff', foil: '#d8f6ff', foil2: '#7ad0f0', foilLo: '#2a78b8' }
    : { base: '#e2f2fb', deep: '#17376e', ink: '#17376e', plate: '#17376e', plateOp: 0.93, titleHalo: '#0a1c40', sub: '#e8f6ff', foilHi: '#ffffff', foil: '#e0f2ff', foil2: '#9acbe8', foilLo: '#4a82b0' }),
  fxk: 'frost', relief: true,
  bg(c, P, w, h, x) {
    const R = rng(17), cols = x ? [['#bff4ff', '#6ad0f4'], ['#fff', '#9ae8ff'], ['#7ae0ff', '#2a98d8'], ['#e8fcff', '#b8f0ff']] : [['#f4fbff', '#d6ecf8'], ['#e2f2fb', '#bcdcf0'], ['#cfe6f4', '#9ac6e0'], ['#fff', '#e8f6ff']];
    const nx = Math.ceil(w / 36), ny = Math.ceil(h / 36), pts = [];
    for (let j = 0; j <= ny; j++) { pts.push([]); for (let i = 0; i <= nx; i++) pts[j].push([i * 36 + (i > 0 && i < nx ? (R() - 0.5) * 22 : 0), j * 36 + (j > 0 && j < ny ? (R() - 0.5) * 22 : 0)]); }
    let g = rect(0, 0, w, h, cols[0][0]);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = pts[j][i], b = pts[j][i + 1], d = pts[j + 1][i], e = pts[j + 1][i + 1];
      for (const tri of [[a, b, d], [b, e, d]]) { const [c0, c1] = cols[Math.floor(R() * 4)]; g += path(poly(tri), c.lg([[0, c0], [1, c1]], 0, 0, 1, 1), x ? '#fff' : '#a8d0e8', 0.5, 'stroke-opacity=".7"'); }
    }
    return g + rect(0, 0, w, h, c.lg([[0, '#fff', 0.35], [0.5, '#fff', 0], [1, '#2a6aa8', 0.25]], 0, 0, 1, 1)) + grain(c, w, h, 0.12, 0.9, '0.5 0.6 0.7');
  },
  emblem(c, P, x) {
    const k = P.deep, hexD = (r, rot = 0) => poly(Array.from({ length: 6 }, (_, i) => polar(r, i * 60 + rot)));
    let g = path(hexD(78, 30), c.lg(x ? [[0, '#e8fcff'], [1, '#6ad0f4']] : [[0, '#f4fbff'], [1, '#b8d8ee']], 0, 0, 1, 1), k, 3) + path(hexD(70, 30), 'none', k, 1);
    for (let i = 0; i < 6; i++) { const a = polar(78, i * 60 + 30), b = polar(78, i * 60 + 90); g += path(poly([[0, 0], a, b]), i % 2 ? '#fff' : '#7ab8dc', 'none', 0, 'opacity=".4"') + line(0, 0, a[0], a[1], k, 0.7, 'opacity=".5"'); }
    g += `<g stroke-linecap="round">${flake('#fff', 7)}${flake(k, 3.2)}</g>` + path(hexD(10, 0), '#fff', k, 1.6) + circ(0, 0, 4, k);
    return g;
  },
  seal: { type: 'jewel', hex: true, col: '#8ad8f8', hi: '#ffffff', dk: '#1a4a8a', r: 20, metal: '#cfe8f6', metalHi: '#fff', metalLo: '#6a9ac0', band: '#cfe8f6', band2: '#9ac6e0', bandTrim: '#17376e', gs: 1,
    glyph: () => `<g transform="scale(.2)" stroke-linecap="round">${flake('#fff', 7)}</g>` },
};

// ───────────── egipcia ─────────────
const feather = (L, w, f, k) => path(`M0,0C${w},${-L * 0.25} ${w * 0.9},${-L * 0.8} 0,${-L}C${-w * 0.9},${-L * 0.8} ${-w},${-L * 0.25} 0,0Z`, f, k, 1);
const egipcia = {
  pal: (x) => (x
    ? { base: '#ffe9a0', lapis: '#2a5aff', turq: '#18f0d8', gold: '#ffd24a', carn: '#ff4a2a', plate: '#0a2a8a', plateOp: 0.9, titleHalo: '#040f40', sub: '#fff0b0', fxA: '#18f0d8', fxB: '#fff2a0', foilHi: '#fffbe0', foil: '#ffe27a', foil2: '#f0b420', foilLo: '#8a5a06' }
    : { base: '#1b3d8f', lapis: '#1b3d8f', turq: '#2aa6a0', gold: '#d9a521', carn: '#b3261e', plate: '#0d2a66', plateOp: 0.92, titleHalo: '#040f30', sub: '#f0d78a', foilHi: '#fff0a8', foil: '#e0b030', foil2: '#b4801a', foilLo: '#6a4608' }),
  fxk: 'gold', relief: true,
  bg(c, P, w, h, x) {
    const glyphs = `<g fill="none" stroke="${x ? '#8a5a06' : P.gold}" stroke-width="1.2" opacity="${x ? 0.9 : 0.55}"><circle cx="9" cy="6" r="3"/><path d="M9,9V20M4,13H14"/><ellipse cx="9" cy="32" rx="6" ry="3.4"/><circle cx="9" cy="32" r="1.4" fill="${x ? '#8a5a06' : P.gold}"/><path d="M3,40Q6,37 9,40T15,40M3,44Q6,41 9,44T15,44"/><path d="M9,50V58M6,50Q9,46 12,50"/></g>`;
    let g = rect(0, 0, w, h, c.lg(x ? [[0, '#ffe9a0'], [0.5, '#f0b838'], [1, '#c98a14']] : [[0, '#2450b4'], [1, '#12306e']], 0, 0, 1, 1));
    g += rect(0, 0, w, h, c.pat(18, 62, glyphs));
    g += rect(0, 0, w, h, c.rg([[0, '#fff', 0.14], [1, '#000', 0.3]], 0.4, 0.3, 0.9)) + grain(c, w, h, 0.22, 0.8, '0.3 0.25 0.1');
    return g;
  },
  emblem(c, P, x) {
    const k = x ? '#3a2406' : '#0a1a44', gold = c.lg(x ? [[0, '#fffbe0'], [0.5, '#ffd24a'], [1, '#c98a14']] : [[0, '#fff0a8'], [0.5, '#e0b030'], [1, '#8a5a10']], 0, 0, 1, 1);
    let g = path('M0,-84C52,-84 74,-40 74,0C74,44 48,84 0,84C-48,84 -74,44 -74,0C-74,-40 -52,-84 0,-84Z', x ? '#f4d676' : '#0f2a70', gold, 4) + path('M0,-76C46,-76 66,-38 66,0C66,40 44,76 0,76C-44,76 -66,40 -66,0C-66,-38 -46,-76 0,-76Z', 'none', gold, 1.2);
    // alas
    for (const s of [-1, 1]) {
      g += `<g transform="scale(${s} 1) translate(8 -46)">`;
      for (let i = 0; i < 7; i++) g += `<g transform="rotate(${62 + i * 6.5})">${feather(54 - i * 3, 8.5, i % 2 ? P.turq : x ? '#ff8a4a' : P.lapis, k)}</g>`;
      for (let i = 0; i < 6; i++) g += `<g transform="translate(0 6) rotate(${72 + i * 7})">${feather(44 - i * 4, 7, i % 2 ? gold : P.carn, k)}</g>`;
      g += '</g>';
    }
    g += circ(0, -46, 13, gold, k, 1.8) + circ(0, -46, 7, P.carn, k, 1.2) + path('M-14,-46Q-20,-36 -12,-30M14,-46Q20,-36 12,-30', 'none', k, 1.6);
    // ojo de Horus
    g += `<g transform="translate(0 20) scale(1.2)">${path('M-36,-16Q-8,-38 34,-18', 'none', k, 5)}${path('M-36,-16Q-8,-38 34,-18', 'none', P.turq, 2.2)}${path('M-34,0Q-16,-22 10,-17Q26,-12 34,0Q20,13 0,13Q-20,13 -34,0Z', '#fff', k, 2.4)}${circ(6, -2, 10, P.turq, k, 2)}${circ(6, -2, 4.6, k)}${path('M-8,13Q-12,28 -26,32Q-36,34 -34,24', 'none', k, 3.4)}${path('M12,13L15,36Q30,42 38,28', 'none', k, 3.4)}${circ(38, 28, 2.4, k)}</g>`;
    return g;
  },
  seal: { type: 'medal', col: '#d9a521', hi: '#fff0a8', dk: '#5a3a06', face: '#b4801a', r: 25, band: '#1b3d8f', band2: '#0d2a66', bandTrim: '#e0b030',
    glyph: () => ell(0, 2, 8.5, 11, '#2aa6a0', '#3a2406', 1.4) + circ(0, -10, 4.6, '#2aa6a0', '#3a2406', 1.2) + path('M-8,-2L-17,-8M8,-2L17,-8M-8,4L-18,4M8,4L18,4M-7,10L-16,16M7,10L16,16', 'none', '#3a2406', 1.4) + path('M0,-8V12', 'none', '#3a2406', 1) },
};

// ───────────── carmesi ─────────────
const thornVine = (d, k, sw, nThorn, R, L = 7) => path(d, 'none', k, sw);
const carmesi = {
  pal: (x) => (x
    ? { base: '#060507', blood: '#ff5a1a', hot: '#ff8a2a', bone: '#ffe6cc', plate: '#050304', plateOp: 0.9, titleHalo: '#0a0202', sub: '#ffb070', fxA: '#ff8a2a', fxB: '#ffd27a', foilHi: '#fff0c8', foil: '#ffa040', foil2: '#e05a14', foilLo: '#6a1c04' }
    : { base: '#0a0608', blood: '#d01a2c', hot: '#ff2a3c', bone: '#efe4dc', plate: '#0a0406', plateOp: 0.9, titleHalo: '#1a0206', sub: '#e8b0b0', foilHi: '#ffb0a8', foil: '#e02030', foil2: '#a00f1c', foilLo: '#4a0408' }),
  fxk: 'ember', relief: false,
  bg(c, P, w, h, x) {
    const R = rng(23);
    let g = rect(0, 0, w, h, c.lg(x ? [[0, '#14100f'], [0.5, '#060507'], [1, '#020202']] : [[0, '#1c0a10'], [1, '#050203']], 0, 0, 1, 1));
    g += rect(0, 0, w, h, hatch(c, x ? '#ff6a1a' : '#a0121f', x ? 0.08 : 0.16, 5, 60));
    // enredaderas de espinas
    for (let i = 0; i < 5; i++) { const y0 = R() * h; g += path(`M-4,${f1(y0)}C${w * 0.3},${f1(y0 - 30 + R() * 60)} ${w * 0.6},${f1(y0 + 30 - R() * 60)} ${w + 4},${f1(y0 + R() * 40 - 20)}`, 'none', x ? '#2a2024' : '#2a0c12', 2.4, 'opacity=".9"'); }
    for (let i = 0; i < 40; i++) { const px = R() * w, py = R() * h, a = R() * 360; g += `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${f1(a)})">${path('M0,0L2.4,-1L7,0L2.4,1Z', x ? '#4a3a3a' : '#5a1a22', 'none', 0, 'opacity=".8"')}</g>`; }
    return g + rect(0, 0, w, h, c.rg([[0.4, '#000', 0], [1, '#000', 0.6]], 0.5, 0.5, 0.75)) + grain(c, w, h, 0.22, 0.9, '0.3 0.1 0.1');
  },
  emblem(c, P, x) {
    const k = '#050203', R = rng(7);
    let g = circ(0, 0, 76, '#000', P.blood, 2.4, 'opacity=".78"') + circ(0, 0, 70, 'none', P.blood, 0.8, 'opacity=".7"');
    // tallos con espinas
    g += path('M-62,66C-40,40 -10,36 6,50S44,72 66,40', 'none', '#1c2a1c', 5) + path('M-62,66C-40,40 -10,36 6,50', 'none', '#3a5a3a', 1.2, 'opacity=".5"');
    for (const [px, py, a] of [[-44, 48, -50], [-22, 38, 40], [-2, 40, -30], [16, 56, 60], [36, 68, -40], [56, 56, 50]]) g += `<g transform="translate(${px} ${py}) rotate(${a})">${path('M-3,0L0,-11L3,0Z', P.bone, k, 0.8)}</g>`;
    g += path('M-14,42C-40,30 -50,18 -50,6C-30,10 -16,24 -14,42Z', '#1f3a22', k, 1.4) + path('M22,60C46,58 60,46 64,30C42,32 26,44 22,60Z', '#1f3a22', k, 1.4);
    // rosa
    const petal = (r, rot, fill, sw = 1.4) => `<g transform="rotate(${rot})">${path(`M0,0C${r * 0.8},${-r * 0.2} ${r},${-r * 0.9} 0,${-r}C${-r},${-r * 0.9} ${-r * 0.8},${-r * 0.2} 0,0Z`, fill, k, sw)}</g>`;
    const rc = (a, b) => c.rg([[0, a], [0.55, a], [1, b]], 0.5, 0.75, 0.7);
    g += `<g transform="translate(0 -10)">`;
    for (let i = 0; i < 5; i++) g += petal(54, i * 72, rc(P.blood, '#3a0610'));
    for (let i = 0; i < 5; i++) g += petal(42, i * 72 + 36, rc(P.hot, '#8a0c1c'));
    for (let i = 0; i < 4; i++) g += petal(30, i * 90 + 10, rc(P.blood, '#7a0a14'));
    g += path('M0,-18C14,-20 18,-2 4,4C-10,8 -18,-6 -6,-12C2,-16 10,-10 4,-4', 'none', k, 2) + path('M0,-8C6,-10 8,-2 2,0', 'none', k, 1.6);
    g += `</g>`;
    g += path('M0,-70C-3,-62 3,-60 0,-54', 'none', 'none', 0) + path('M8,36C8,44 14,48 8,54C2,48 8,44 8,36Z', P.blood, k, 1, `opacity=".95" transform="translate(30 6) scale(.9)"`);
    return g;
  },
  xfx(c, w, h, P) { // venas de brasa que laten en la obsidiana
    const R = rng(77), f = c.blur(2.2);
    let s = '';
    for (let i = 0; i < 7; i++) { const a = path(crack(R() * w, R() * h, R() * w, R() * h, 7, 26, i * 17 + 3), 'none', P.hot, 1.8, `filter="url(#${f})"`); s += `<g class="${c.anim('from{opacity:.15}to{opacity:.95}', { dur: 1.8 + R() * 2, box: false })}">${a}${a.replace(/stroke-width="1.8"/, 'stroke-width=".7"').replace(/stroke="[^"]+"/, 'stroke="#ffe6a0"').replace(/filter="[^"]+"/, '')}</g>`; }
    return s;
  },
  seal: { type: 'wax', col: '#1a0a0e', hi: '#5a2a32', dk: '#000', band: '#b0121f', band2: '#6a0a12', bandTrim: '#ff6a6a',
    glyph: () => flower(5, 12, 7, '#d01a2c', '#000', 0.8, '#7a0a14') },
};

// ───────────── synthwave ─────────────
const synthwave = {
  pal: (x) => (x
    ? { base: '#0a0220', pink: '#ff2ab8', cyan: '#2af0ff', sun1: '#ffe03a', sun2: '#ff2a8a', violet: '#8a3aff', plate: '#0c0326', plateOp: 0.88, titleHalo: '#1a0440', sub: '#6af8ff', fxA: '#ff2ab8', fxB: '#2af0ff', foilHi: '#ffffff', foil: '#ff7ad8', foil2: '#9a6aff', foilLo: '#2af0ff' }
    : { base: '#14042c', pink: '#ff3fc0', cyan: '#35f2ff', sun1: '#ffd23a', sun2: '#ff3a8a', violet: '#7a3aff', plate: '#150532', plateOp: 0.85, titleHalo: '#2a0850', sub: '#7af4ff', foilHi: '#ffffff', foil: '#ff6ad0', foil2: '#8a5aff', foilLo: '#35f2ff' }),
  fxk: 'neon', relief: false, font: FONT_SANS, fw: 800, titleLs: 3,
  bg(c, P, w, h, x) {
    const R = rng(3);
    let g = rect(0, 0, w, h, c.lg([[0, '#0a0220'], [0.55, P.base], [1, x ? '#3a0a5a' : '#2a0a4a']], 0, 0, 0, 1));
    for (let i = 0; i < Math.round((w * h) / 700); i++) g += circ(R() * w, R() * h * 0.7, 0.5 + R() * 0.9, '#fff', 'none', 0, `opacity="${0.3 + R() * 0.6}"`);
    // rejilla en perspectiva abajo
    const y0 = h * 0.62;
    if (h > 120) {
      for (let i = -8; i <= 8; i++) g += line(w / 2 + i * 12, y0, w / 2 + i * 56, h, P.pink, 0.8, 'opacity=".38"');
      for (let j = 0; j < 8; j++) { const y = y0 + (h - y0) * (j / 8) ** 1.8; g += line(0, y, w, y, P.cyan, 0.7, 'opacity=".3"'); }
    } else for (let i = 0; i < 10; i++) g += line(i * 28, 0, i * 28 - 20, h, P.pink, 0.6, 'opacity=".25"');
    return g + rect(0, 0, w, h, c.rg([[0.5, '#000', 0], [1, '#000', 0.5]], 0.5, 0.5, 0.8)) + grain(c, w, h, 0.1, 0.9, '0.6 0.3 0.8');
  },
  frame(c, P, w, h, x) {
    const neon = (d, col, sw) => `<g><path d="${d}" fill="none" stroke="${col}" stroke-width="${sw * 2}" filter="url(#${c.blur(2.6)})" opacity=".85"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="${f1(sw * 0.3)}" opacity=".85"/></g>`;
    return neon(`M12,12H${w - 12}V${h - 12}H12Z`, P.pink, 2.4) + neon(`M18,18H${w - 18}V${h - 18}H18Z`, P.cyan, 1.2);
  },
  emblem(c, P, x) {
    const clip = c.clipRect(-70, -80, 140, 160), sun = c.lg([[0, P.sun1], [1, P.sun2]], 0, 0, 0, 1);
    let g = rect(-70, -80, 140, 160, c.lg([[0, '#1a0640'], [1, '#05010f']], 0, 0, 0, 1), P.pink, 2.4);
    g += `<g clip-path="url(#${clip})">`;
    g += circ(0, -8, 46, sun);
    for (let i = 0; i < 7; i++) g += rect(-50, 2 + i * 6.4, 100, 1.2 + i * 0.6, '#14042c', 'none', 0);
    g += path('M-70,36L-44,2L-26,22L-8,-4L14,26L34,6L70,40V50H-70Z', '#14042c', P.cyan, 1.8);
    g += rect(-70, 36, 140, 60, c.lg([[0, '#14042c'], [1, '#2a0a4a']], 0, 0, 0, 1));
    for (let i = -8; i <= 8; i++) g += line(i * 5, 40, i * 22, 80, P.pink, 1.2, 'opacity=".9"');
    for (let j = 0; j < 6; j++) g += line(-70, 40 + (j ** 1.6) * 3.6 + 3, 70, 40 + (j ** 1.6) * 3.6 + 3, P.cyan, 1, 'opacity=".9"');
    g += line(-70, 40, 70, 40, '#fff', 1.4, 'opacity=".85"');
    g += `</g>`;
    g += x ? flicker(c, rect(-70, -80, 140, 160, 'none', P.cyan, 1.4)) : rect(-70, -80, 140, 160, 'none', P.cyan, 1.2);
    return g;
  },
  seal: { type: 'holo', r: 26, base: '#14042c', band: '#14042c', band2: '#14042c', bandTrim: '#ff3fc0', gs: 1,
    glyph: (c) => circ(0, -2, 13, c.lg([[0, '#ffd23a'], [1, '#ff3a8a']], 0, 0, 0, 1)) + [4, 8, 12].map((y, i) => rect(-13, y - 2, 26, 1.4 + i * 0.4, '#14042c')).join('') },
};

// ───────────── cosmica ─────────────
const cosmica = {
  pal: (x) => (x
    ? { base: '#070a22', gold: '#ffd98a', violet: '#a05aff', blue: '#4a8aff', plate: '#050818', plateOp: 0.82, titleHalo: '#02040f', sub: '#cfe4ff', fxA: '#d8b8ff', fxB: '#7ad8ff', foilHi: '#ffffff', foil: '#dcecff', foil2: '#9ab8f0', foilLo: '#5a6ab8' }
    : { base: '#070a22', gold: '#ffd98a', violet: '#6a4ad8', blue: '#3a6ad8', plate: '#050818', plateOp: 0.82, titleHalo: '#02040f', sub: '#bcd9ff', foilHi: '#ffffff', foil: '#cfe0ff', foil2: '#8aa4e0', foilLo: '#4a5a98' }),
  fxk: 'stars', relief: false,
  bg(c, P, w, h, x) {
    const R = rng(29);
    let g = rect(0, 0, w, h, c.lg([[0, '#10163e'], [1, '#04061a']], 0, 0, 1, 1));
    for (let i = 0; i < 6; i++) g += ell(R() * w, R() * h, 40 + R() * 50, 24 + R() * 30, [P.violet, P.blue, '#e060b0'][i % 3], 'none', 0, `opacity="${x ? 0.38 : 0.26}" filter="url(#${c.blur(14)})" transform="rotate(${f1(R() * 90)} ${f1(w / 2)} ${f1(h / 2)})"`);
    for (let i = 0; i < Math.round((w * h) / 380); i++) g += circ(R() * w, R() * h, 0.4 + R() * (i % 11 === 0 ? 1.6 : 0.8), '#fff', 'none', 0, `opacity="${0.3 + R() * 0.7}"`);
    return g + grain(c, w, h, 0.1, 0.9, '0.6 0.6 0.9');
  },
  emblem(c, P, x) {
    const k = '#bcd9ff', gold = P.gold, R = rng(31);
    let g = circ(0, 0, 76, '#04061a', k, 1.6, 'opacity=".85"') + circ(0, 0, 72, 'none', P.violet, 0.8) + ring(0, 0, 60, 74, (px, py, a, i) => `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${a})">${line(0, 0, 0, i % 5 ? 2 : 4, k, 0.6)}</g>`);
    const orbit = (rx, ry, rot, col) => `<ellipse rx="${rx}" ry="${ry}" fill="none" stroke="${col}" stroke-width="1" transform="rotate(${rot})" opacity=".85"/>`;
    const orbits = orbit(62, 22, 20, '#7f93d6') + orbit(62, 22, -40, '#7f93d6') + orbit(62, 22, 80, '#7f93d6');
    g += x ? spinG(c, orbits, { dur: 40 }) : orbits;
    // corona de constelación
    const pts = [[-48, 18], [-38, -20], [-20, 0], [0, -34], [20, 0], [38, -20], [48, 18]];
    g += path(poly(pts, false), 'none', k, 1.2, 'opacity=".9" stroke-dasharray="3 2"');
    pts.forEach(([px, py], i) => { g += `<g>${circ(px, py, 5.4, 'none', gold, 0.6, 'opacity=".6"')}${path(star4(px, py, i === 3 ? 8 : 5.5, 0.22), '#fff')}</g>`; });
    g += path('M-48,30H48', 'none', k, 0.8, 'opacity=".6"');
    for (let i = 0; i < 6; i++) { const px = -40 + i * 16, py = 40 + (i % 2) * 8; g += path(star4(px, py, 3.2, 0.25), gold); }
    for (let i = 0; i < 5; i++) g += circ(-60 + i * 30, -52 + (i % 2) * 8, 1.2, '#fff');
    g += circ(0, -6, 17, '#0a0e2e', gold, 1.4) + path('M6,-20A15,15 0 1 0 6,8A11,11 0 1 1 6,-20Z', gold) + path(star4(0, 56, 7, 0.25), '#fff') + (x ? pulseGlow(c, 0, -6, 34, '#d8b8ff', { dur: 3 }) : '');
    return g;
  },
  seal: { type: 'holo', r: 26, base: '#0a0e2e', band: '#0a0e2e', band2: '#1a1e4a', bandTrim: '#bcd9ff', gs: 1,
    glyph: () => path(star4(0, 0, 18, 0.2), '#fff', '#3a3a8a', 0.8) + circ(0, 0, 3, '#3a3a8a') },
};

// ───────────── deco ─────────────
const deco = {
  pal: (x) => (x
    ? { base: '#ffd24a', dark: '#0a0a10', ruby: '#d9304a', ivory: '#fff6dc', plate: '#0a0a10', plateOp: 0.94, titleHalo: '#000', sub: '#ffe9a0', fxA: '#fff2a8', fxB: '#ffb02a', foilHi: '#fffbe0', foil: '#ffd24a', foil2: '#e09a14', foilLo: '#8a5a06', ink: '#0a0a10' }
    : { base: '#0b0b10', dark: '#0b0b10', ruby: '#d1304a', ivory: '#f3ead2', plate: '#0b0b10', plateOp: 0.94, titleHalo: '#000', sub: '#e8d08a', foilHi: '#fff0a8', foil: '#e0b030', foil2: '#b4801a', foilLo: '#6a4608', ink: '#d2a43a' }),
  fxk: 'gold', relief: true, titleLs: 3.4,
  bg(c, P, w, h, x) {
    const gold = x ? '#0a0a10' : '#d2a43a';
    let g = rect(0, 0, w, h, x ? c.lg([[0, '#ffe680'], [0.5, '#ffd24a'], [1, '#e0a020']], 0, 0, 1, 1) : c.lg([[0, '#15151e'], [1, '#050508']], 0, 0, 1, 1));
    g += rect(0, 0, w, h, c.pat(24, 12, `<g fill="none" stroke="${gold}" stroke-width=".9" opacity="${x ? 0.55 : 0.5}"><path d="M0,12A12,12 0 0 1 24,12"/><path d="M4,12A8,8 0 0 1 20,12"/><path d="M8,12A4,4 0 0 1 16,12"/><path d="M-12,0A12,12 0 0 1 12,0"/><path d="M12,0A12,12 0 0 1 36,0"/></g>`));
    return g + rect(0, 0, w, h, c.lg([[0, '#fff', 0.14], [1, '#000', 0.32]], 0, 0, 0, 1)) + grain(c, w, h, 0.14, 0.9, '0.4 0.3 0.1');
  },
  frame(c, P, w, h, x) {
    const fg = c.lgu([[0, P.foilHi], [0.5, P.foil], [1, P.foilLo]], 0, 0, w, h), s = 9;
    const step = (sx, sy) => `<g transform="translate(${sx > 0 ? 0 : w} ${sy > 0 ? 0 : h}) scale(${sx} ${sy})">${path('M10,44V22H18V14H26V10H48', 'none', fg, 2.4)}${path('M17,44V28H25V20H33V17H48', 'none', fg, 1)}</g>`;
    return rect(8, 8, w - 16, h - 16, 'none', fg, 2.6) + (h > 100 ? step(1, 1) + step(-1, 1) + step(1, -1) + step(-1, -1) : '');
  },
  emblem(c, P, x) {
    const gold = c.lg(x ? [[0, '#fffbe0'], [0.5, '#ffd24a'], [1, '#b4780c']] : [[0, '#fff0a8'], [0.5, '#e0b030'], [1, '#8a5a10']], 0, 0, 1, 1), k = x ? '#0a0a10' : '#d2a43a', dk = P.dark;
    let g = path('M-76,70A76,76 0 0 1 76,70Z', dk, gold, 3.4);
    g += `<g>${Array.from({ length: 13 }, (_, i) => { const a = -90 + i * 15, [x1, y1] = polar(30, a + 90, 0, 70), [x2, y2] = polar(70, a + 90, 0, 70); return line(x1, y1, x2, y2, gold, i % 2 ? 1 : 2.4); }).join('')}</g>`;
    for (const r of [64, 52, 40, 28]) g += path(`M${-r},70A${r},${r} 0 0 1 ${r},70`, 'none', gold, r % 24 === 4 ? 1.2 : 2);
    g += path('M-30,70A30,30 0 0 1 30,70Z', P.ruby, gold, 2.4) + path('M-20,70A20,20 0 0 1 20,70', 'none', '#fff', 1, 'opacity=".5"');
    g += path('M0,38L9,52L0,66L-9,52Z', P.ivory, gold, 1.6) + circ(0, 52, 3, P.ruby);
    // rascacielos escalonados
    const tower = (cx, wd, ht, step) => path(`M${cx - wd},78V${78 - ht}H${cx - wd + step}V${78 - ht - 10}H${cx - wd + step * 2}V${78 - ht - 18}H${cx + wd - step * 2}V${78 - ht - 10}H${cx + wd - step}V${78 - ht}H${cx + wd}V78Z`, dk, gold, 1.6);
    g += tower(-44, 14, 6, 4) + tower(44, 14, 6, 4) + tower(0, 12, 16, 3);
    g += path('M-76,78H76', 'none', gold, 3) + path('M-70,84H70', 'none', gold, 1);
    for (const sx of [-1, 1]) g += path(star4(sx * 62, -62, 7, 0.3), gold) + path(star4(sx * 40, -76, 5, 0.3), gold);
    return g;
  },
  seal: { type: 'medal', col: '#e0b030', hi: '#fff0a8', dk: '#5a3a06', face: '#0b0b10', r: 25, band: '#0b0b10', band2: '#1c1c26', bandTrim: '#e0b030',
    glyph: () => Array.from({ length: 7 }, (_, i) => { const a = i * 25 + 25, [x2, y2] = polar(15, a - 90 + 90, 0, 8); return line(0, 8, x2, y2 - 0, '#e0b030', i % 2 ? 1 : 2); }).join('') + path('M-13,8A13,13 0 0 1 13,8', 'none', '#e0b030', 1.4) + circ(0, 8, 3.6, '#d1304a', '#e0b030', 1) },
};

export default { cartografia, hielo, egipcia, carmesi, synthwave, cosmica, deco };
