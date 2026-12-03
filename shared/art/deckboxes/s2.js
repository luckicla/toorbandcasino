// Cajas 2/3: ouija, alquimia, sakura, vitral, muertos, nouveau, steampunk.
import { f1, rng, hash, path, circ, ell, rect, line, grp, star4, starD, ring, leafD, polar, poly, grain, flower, crack, gearD, spinG, pulseGlow, FONT_SANS, FONT_MONO, FONT_SERIF, T } from './base.js';

const hatch = (c, col, op = 0.2, gap = 4, ang = 45, sw = 0.7) => c.pat(gap, gap, `<path d="M0,${gap}L${gap},0" stroke="${col}" stroke-width="${sw}" opacity="${op}"/>`, `rotate(${ang - 45})`);
const panel = (fill, stroke, sw = 2, w = 150, h = 172, r = 6) => rect(-w / 2, -h / 2, w, h, fill, stroke, sw, `rx="${r}"`);
const wobble = (R, x0, y0, len, n, amp) => { let d = `M${f1(x0)},${f1(y0)}`; for (let i = 1; i <= n; i++) d += `L${f1(x0 + (len * i) / n)},${f1(y0 + (R() - 0.5) * amp)}`; return d; };

// ───────────── ouija ─────────────
const arcLetters = (str, r, a0, a1, cy, col, size, w = 700) => [...str].map((ch, i) => { const a = a0 + ((a1 - a0) * i) / (str.length - 1), [px, py] = polar(r, a, 0, cy); return T(px, py + size * 0.34, ch, size, col, { rot: a, w, font: FONT_SERIF }); }).join('');
const ouija = {
  pal: (x) => (x
    ? { base: '#0b1511', wood: '#101d17', paint: '#a8ffd2', ink: '#a8ffd2', plate: '#050d09', plateOp: 0.88, titleHalo: '#04100b', sub: '#a8ffd2', fxA: '#7dffc4', fxB: '#e6fff2', foilHi: '#f2fff8', foil: '#baffd8', foil2: '#4ad8a0', foilLo: '#0e6a4a' }
    : { base: '#b9894e', wood: '#a67a40', paint: '#2a1709', ink: '#2a1709', plate: '#1c0f06', plateOp: 0.88, titleHalo: '#100802', sub: '#e6c88a', foilHi: '#fff0b0', foil: '#e0b24a', foil2: '#b88420', foilLo: '#6a4408' }),
  fxk: 'mist', relief: false,
  bg(c, P, w, h, x) {
    const R = rng(4);
    let g = rect(0, 0, w, h, c.lg(x ? [[0, '#14261e'], [1, '#050c09']] : [[0, '#c99a5a'], [1, '#9a6c36']], 0, 0, 1, 1));
    for (let i = 0; i < Math.round(h / 5); i++) g += path(wobble(R, -4, i * 5 + R() * 4, w + 8, 10, 3), 'none', x ? '#2a5a46' : '#5a3a18', 0.5 + R() * 0.9, `opacity="${x ? 0.45 : 0.45}"`);
    for (let i = 0; i < 4; i++) { const cx = R() * w, cy = R() * h; g += ell(cx, cy, 10 + R() * 8, 5 + R() * 4, 'none', x ? '#3a8a6a' : '#6a4420', 0.8, `opacity=".4"`) + ell(cx, cy, 4, 2, x ? '#1a3a2c' : '#7a5028', 'none', 0, 'opacity=".5"'); }
    g += rect(0, 0, w, h, c.rg([[0.5, '#000', 0], [1, '#1c0c02', x ? 0.6 : 0.62]], 0.5, 0.5, 0.78)) + grain(c, w, h, 0.22, 0.8, '0.2 0.12 0.05');
    return g;
  },
  emblem(c, P, x) {
    const k = P.paint, glow = x ? `filter="url(#${c.blur(1.2)})"` : '';
    let g = panel(x ? '#08130e' : '#c89a58', k, 2.6) + rect(-70, -80, 140, 160, 'none', k, 1, 'rx="4"');
    g += `<g opacity=".95">${arcLetters('ABCDEFGHIJKLM', 64, -50, 50, 12, k, 9.5)}${arcLetters('NOPQRSTUVWXYZ', 64, -50, 50, 42, k, 9.5)}</g>`;
    g += T(-52, -64, 'SÍ', 10, k, { w: 700 }) + T(52, -64, 'NO', 10, k, { w: 700 });
    g += `<g>${circ(0, -68, 6, 'none', k, 1.6)}${ring(0, -68, 12, 9.5, (px, py, a) => `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${a})">${line(0, -1, 0, -3.6, k, 1.4)}</g>`)}</g>`;
    g += T(0, 48, '0 1 2 3 4 5 6 7 8 9', 7.5, k, { ls: 3, w: 600, tl: 108 });
    g += path('M-62,52H62', 'none', k, 0.8, 'opacity=".7"');
    g += `<g transform="translate(0 70) rotate(-8) scale(.6)">${path('M0,-20C18,-20 30,-6 25,10C22,20 8,22 0,30C-8,22 -22,20 -25,10C-30,-6 -18,-20 0,-20Z', x ? '#10281e' : '#6a4420', k, 2.2)}${circ(0, -2, 8, x ? '#a8ffd2' : '#e8c88a', k, 1.6)}${circ(0, -2, 3, k)}${x ? pulseGlow(c, 0, -2, 22, '#7dffc4', { dur: 2.2 }) : ''}</g>`;
    g += path(star4(-58, 70, 5, 0.3), k) + path(star4(58, 70, 5, 0.3), k);
    return g;
  },
  seal: { type: 'medal', col: '#7a5230', hi: '#e0b070', dk: '#2a1608', face: '#9a6c3a', r: 24, band: '#1c0f06', band2: '#38200e', bandTrim: '#b88420',
    glyph: () => path('M0,-14C10,-14 16,-4 13,5C11,11 4,12 0,16C-4,12 -11,11 -13,5C-16,-4 -10,-14 0,-14Z', '#3a2410', '#1c0c02', 1.4) + circ(0, -1, 5, '#e8c88a', '#1c0c02', 1.2) + circ(0, -1, 1.8, '#1c0c02') },
};

// ───────────── alquimia ─────────────
const sym = {
  fire: (k) => path('M0,-8L7,5H-7Z', 'none', k, 1.8),
  water: (k) => path('M0,8L7,-5H-7Z', 'none', k, 1.8),
  air: (k) => path('M0,-8L7,5H-7Z', 'none', k, 1.8) + line(-5, 0, 5, 0, k, 1.6),
  earth: (k) => path('M0,8L7,-5H-7Z', 'none', k, 1.8) + line(-5, 0, 5, 0, k, 1.6),
  sun: (k) => circ(0, 0, 7, 'none', k, 1.8) + circ(0, 0, 1.8, k),
  moon: (k) => path('M3,-8A8,8 0 1 0 3,8A6,6 0 1 1 3,-8Z', k),
};
const alquimia = {
  pal: (x) => (x
    ? { base: '#1b0d0a', ink: '#f5c65a', ink2: '#ffdf8a', red: '#ff6a3d', plate: '#140805', plateOp: 0.88, titleHalo: '#0a0402', sub: '#ffd98a', fxA: '#ffb02a', fxB: '#ff5a2a', foilHi: '#fffbd0', foil: '#ffd24a', foil2: '#ff9a22', foilLo: '#9a3a08' }
    : { base: '#e6d2a0', ink: '#3a2312', ink2: '#5a3a1e', red: '#8a2a1a', plate: '#2a170c', plateOp: 0.92, titleHalo: '#150a04', sub: '#e8cf94', foilHi: '#f4d890', foil: '#c9953a', foil2: '#9a6a22', foilLo: '#5a3a10' }),
  fxk: 'ember', relief: false,
  bg(c, P, w, h, x) {
    const R = rng(12);
    let g = rect(0, 0, w, h, x ? c.lg([[0, '#2a130d'], [1, '#0e0504']], 0, 0, 1, 1) : c.lg([[0, '#efdcae'], [1, '#d3b97e']], 0, 0, 1, 1));
    for (let i = 0; i < 9; i++) g += circ(R() * w, R() * h, 14 + R() * 26, x ? '#ff6a3d' : '#8a5a22', 'none', 0, `opacity="${x ? 0.07 : 0.1}" filter="url(#${c.blur(7)})"`);
    g += rect(0, 0, w, h, hatch(c, P.ink, x ? 0.1 : 0.07, 6, 30)) + rect(0, 0, w, h, c.rg([[0.5, '#000', 0], [1, x ? '#000' : '#4a2a0c', x ? 0.5 : 0.55]], 0.5, 0.5, 0.75)) + grain(c, w, h, 0.25, 0.8, '0.3 0.2 0.1');
    return g;
  },
  emblem(c, P, x) {
    const k = P.ink, red = P.red;
    let g = '';
    const spin = x ? (s) => spinG(c, s, { dur: 60 }) : (s) => s;
    g += circ(0, 0, 72, x ? '#1a0a07' : '#ecdba8', k, 2.6) + circ(0, 0, 66, 'none', k, 1) + circ(0, 0, 46, 'none', k, 1.4);
    g += spin(ring(0, 0, 18, 56, (px, py, a) => `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${a})">${line(0, -3, 0, 3, k, 1.2)}</g>`));
    // uróboros
    g += path('M-4,-66A66,66 0 1 1 -22,62', 'none', k, 4.4) + path('M-22,62L-14,70L-26,66Z', k);
    g += path('M-8,-70L2,-64L-4,-58Z', x ? red : red, k, 1.2) + circ(-4, -66, 1, k);
    // cuadrado + triángulo + círculo
    g += rect(-33, -33, 66, 66, 'none', k, 2) + path('M0,-46L40,23H-40Z', 'none', k, 2) + circ(0, 0, 22, 'none', k, 1.6);
    g += `<g transform="rotate(45)">${rect(-18, -18, 36, 36, 'none', k, 1)}</g>`;
    g += circ(0, 0, 9, x ? red : red, k, 1.4) + circ(0, 0, 3, x ? '#ffe9a8' : '#ecdba8');
    const syms = [['fire', 0], ['sun', 60], ['air', 120], ['water', 180], ['moon', 240], ['earth', 300]];
    for (const [s, a] of syms) { const [px, py] = polar(56, a); g += `<g transform="translate(${f1(px)} ${f1(py)})">${circ(0, 0, 10, x ? '#1a0a07' : '#ecdba8', 'none', 0)}${sym[s](k)}</g>`; }
    g += T(0, 90, 'VITRIOL', 7, k, { ls: 4, w: 600, op: 0.0 });
    return g;
  },
  seal: { type: 'wax', col: '#8a1c14', hi: '#d04a30', dk: '#3a0806', band: '#15100c', band2: '#2c231b', bandTrim: '#c9953a',
    glyph: () => circ(0, 0, 11, 'none', '#3a0806', 1.6) + path('M0,-13L11,7H-11Z', 'none', '#3a0806', 1.6) + rect(-8, -8, 16, 16, 'none', '#3a0806', 1) },
};

// ───────────── sakura ─────────────
const blossom = (R, cx, cy, s, pink, ink, x) => `<g transform="translate(${f1(cx)} ${f1(cy)}) rotate(${f1(R() * 72)}) scale(${s})">${flower(5, 13, 8.4, pink, ink, 0.7)}${circ(0, 0, 2, x ? '#ffe9a8' : '#e8b020', 'none', 0)}${ring(0, 0, 5, 6, (px, py) => line(0, 0, px, py, '#d0302a', 0.5))}</g>`;
const sakura = {
  pal: (x) => (x
    ? { base: '#0f1030', ink: '#f6ecff', pink: '#ffb4cf', pink2: '#ff7aa8', moon: '#ffe9a8', plate: '#0a0b28', plateOp: 0.82, title: '#ffe9d0', titleHalo: '#0a0b28', sub: '#ffd9e8', fxA: '#ffb4cf', fxB: '#ffe9a8', foilHi: '#fffbe8', foil: '#ffe0a0', foil2: '#e8a8c0', foilLo: '#7a4a7a' }
    : { base: '#f4efe4', ink: '#17130f', pink: '#f6c4d0', pink2: '#e58aa4', moon: '#cf3a24', plate: '#f4efe4', plateOp: 0.93, title: '#17130f', sub: '#f4efe4', foilHi: '#fff3bd', foil: '#cf3a24', foil2: '#a8281a', foilLo: '#6a1408' }),
  fxk: 'petals', relief: false, font: FONT_SERIF, titleLs: 3,
  bg(c, P, w, h, x) {
    const R = rng(9);
    let g = rect(0, 0, w, h, c.lg(x ? [[0, '#1c1a50'], [1, '#080a24']] : [[0, '#f8f4ea'], [1, '#ebe3d2']], 0, 0, 0, 1));
    for (let i = 0; i < 90; i++) { const px = R() * w, py = R() * h; g += path(`M${f1(px)},${f1(py)}q${f1((R() - 0.5) * 14)},${f1((R() - 0.5) * 14)} ${f1((R() - 0.5) * 18)},${f1((R() - 0.5) * 10)}`, 'none', x ? '#7a78c0' : '#b8a888', 0.5, 'opacity=".28"'); }
    for (let i = 0; i < 6; i++) g += circ(R() * w, R() * h, 18 + R() * 28, x ? '#5a3a8a' : P.pink, 'none', 0, `opacity="${x ? 0.25 : 0.4}" filter="url(#${c.blur(9)})"`);
    if (x) for (let i = 0; i < 40; i++) g += circ(R() * w, R() * h, 0.4 + R() * 1.1, '#fff', 'none', 0, 'opacity=".7"');
    g += grain(c, w, h, x ? 0.1 : 0.2, 0.9, x ? '0.5 0.5 0.7' : '0.4 0.35 0.25');
    return g;
  },
  frame(c, P, w, h, x) {
    const col = x ? '#ffe0a0' : '#17130f';
    return rect(10, 10, w - 20, h - 20, 'none', col, 1.6, 'rx="2"') + rect(15, 15, w - 30, h - 30, 'none', x ? P.pink : P.moon, 0.9, 'rx="1"');
  },
  emblem(c, P, x) {
    const R = rng(33), ink = P.ink, br = x ? '#d0b0e8' : '#2c2018';
    let g = circ(0, -10, 56, x ? c.rg([[0, '#fffbe8'], [0.7, '#ffe9a8'], [1, '#f0c870']], 0.4, 0.4, 0.8) : P.moon, 'none', 0) + (x ? circ(0, -10, 62, 'none', '#ffe9a8', 1, 'opacity=".4"') : '');
    if (x) g += circ(-14, -22, 7, '#f0d890', 'none', 0, 'opacity=".5"') + circ(12, 2, 10, '#f0d890', 'none', 0, 'opacity=".4"');
    g += `<g stroke-linecap="round">${path('M-76,70C-54,52 -34,40 -14,22C6,4 30,-4 54,-30C62,-40 70,-46 78,-60', 'none', br, 8)}${path('M-76,70C-54,52 -34,40 -14,22', 'none', '#000', 2, 'opacity=".25"')}${path('M-14,22C-8,40 -2,52 -8,70', 'none', br, 4.6)}${path('M30,-6C44,6 56,14 74,14', 'none', br, 3.6)}${path('M-30,40C-44,36 -58,34 -70,40', 'none', br, 3)}</g>`;
    for (const [px, py, s] of [[-52, 56, 1.1], [-26, 36, 0.9], [-12, 66, 0.8], [8, 8, 1.2], [34, -16, 1.15], [56, -40, 0.95], [58, 14, 1], [74, 14, 0.7], [-66, 40, 0.8], [70, -58, 0.8]]) g += blossom(R, px, py, s, x ? P.pink : P.pink, ink, x);
    for (const [px, py] of [[-6, 14], [44, -2], [64, -22]]) g += circ(px, py, 3, P.pink2, ink, 0.6);
    for (const [px, py, r] of [[-70, -40, 20], [-40, 6, 160], [66, 50, 80], [30, 62, 200]]) g += `<g transform="translate(${px} ${py}) rotate(${r})">${path('M0,-4C3,-3 3,3 0,4C-3,3 -3,-3 0,-4Z', P.pink, 'none', 0)}</g>`;
    g += rect(40, 58, 22, 22, '#cf3a24', '#7a1008', 1.2, 'rx="2" transform="rotate(-4 51 69)"') + path('M46,64H58M46,69H58M46,74H58M52,62V76', 'none', '#fbe9dc', 1.6, 'transform="rotate(-4 51 69)"');
    return g;
  },
  seal: { type: 'hanko', col: '#cf3a24', dk: '#7a1008', ink: '#fbe9dc', band: '#f4efe4', band2: '#e0d6c0', bandTrim: '#cf3a24',
    glyph: () => path('M-9,-8H9M-9,0H9M-9,8H9M0,-11V11', 'none', '#fbe9dc', 2) },
};

// ───────────── vitral ─────────────
const GLASS = ['#9a1a26', '#1c2a66', '#d49a1c', '#1a5a4a', '#4a2a6a'];
const GLASSX = ['#ff3a4a', '#2a56ff', '#ffc02a', '#1ad89a', '#a05aff'];
const vitral = {
  pal: (x) => (x
    ? { base: '#0d0814', lead: '#0a0610', plate: '#080510', plateOp: 0.9, titleHalo: '#050308', sub: '#ffe6a0', fxA: '#ffe27a', fxB: '#ff9a3a', foilHi: '#fffbd0', foil: '#ffd766', foil2: '#e0962a', foilLo: '#7a4a10' }
    : { base: '#17111c', lead: '#0d0814', plate: '#0d0814', plateOp: 0.92, titleHalo: '#05030a', sub: '#d8c08a', foilHi: '#f4e2a8', foil: '#c9a24a', foil2: '#8a6a24', foilLo: '#4a3410' }),
  fxk: 'gold', relief: false,
  bg(c, P, w, h, x) {
    let g = rect(0, 0, w, h, c.lg([[0, '#241a30'], [1, P.base]], 0, 0, 1, 1));
    g += rect(0, 0, w, h, c.pat(28, 40, `<path d="M0,40V14Q14,-4 28,14V40" fill="none" stroke="#000" stroke-width="1.4" opacity=".5"/><path d="M0,40V14Q14,-4 28,14V40" fill="none" stroke="#8a7aa8" stroke-width=".5" opacity=".25" transform="translate(1 1)"/>`));
    return g + grain(c, w, h, 0.34, 0.6, '0.3 0.25 0.4');
  },
  emblem(c, P, x) {
    const cols = x ? GLASSX : GLASS, L = P.lead;
    const arch = 'M-66,86V-12C-66,-56 -32,-76 0,-88C32,-76 66,-56 66,-12V86Z';
    const clip = c.clipPath(arch);
    let g = path(arch, '#000', 'none', 0, 'transform="translate(2 3)" opacity=".45"');
    let inner = rect(-70, -92, 140, 184, c.rg([[0, x ? '#fff3b0' : '#ffe9b0'], [1, cols[0]]], 0.5, 0.4, 0.9));
    if (x) inner += `<g opacity=".7">${ring(0, -34, 20, 1, () => '')}${Array.from({ length: 18 }, (_, i) => `<path d="M0,-34L${f1(Math.cos(((i * 20) * Math.PI) / 180) * 140)},${f1(-34 + Math.sin(((i * 20) * Math.PI) / 180) * 140)}L${f1(Math.cos(((i * 20 + 10) * Math.PI) / 180) * 140)},${f1(-34 + Math.sin(((i * 20 + 10) * Math.PI) / 180) * 140)}Z" fill="#fff6c0" opacity=".28"/>`).join('')}</g>`;
    // rosetón
    for (let i = 0; i < 12; i++) {
      const a0 = i * 30, [x1, y1] = polar(38, a0, 0, -34), [x2, y2] = polar(38, a0 + 30, 0, -34);
      inner += path(`M0,-34L${f1(x1)},${f1(y1)}A38,38 0 0 1 ${f1(x2)},${f1(y2)}Z`, cols[i % 5], 'none', 0);
      const [m1x, m1y] = polar(24, a0 + 15, 0, -34);
      inner += circ(m1x, m1y, 7, cols[(i + 2) % 5], L, 1.6) + circ(m1x, m1y, 2.4, x ? '#fff6c0' : '#ffe9b0');
    }
    // lancetas con rombos
    for (let r = 0; r < 6; r++) for (let q = -4; q < 5; q++) {
      const px = q * 17 + (r % 2 ? 8.5 : 0), py = 24 + r * 15;
      inner += path(`M${px},${py - 8}L${px + 8.5},${py}L${px},${py + 8}L${px - 8.5},${py}Z`, cols[(hash(r + ':' + q) % 5)], L, 1.4);
    }
    g += `<g clip-path="url(#${clip})">${inner}`;
    for (let i = 0; i < 12; i++) { const [x1, y1] = polar(38, i * 30, 0, -34); g += line(0, -34, x1, y1, L, 2.6); }
    g += circ(0, -34, 38, 'none', L, 3.4) + circ(0, -34, 14, 'none', L, 2.6) + path('M-3,-52H3V-30H11V-24H3V-8H-3V-24H-11V-30H-3Z', P.foil, L, 1.6);
    g += `${line(-70, 14, 70, 14, L, 3)}${line(0, 14, 0, 92, L, 2.4)}</g>`;
    g += path(arch, 'none', L, 6) + path(arch, 'none', P.foil, 1.6, 'transform="scale(.97)"');
    if (x) g += `<g clip-path="url(#${clip})" style="mix-blend-mode:screen">${pulseGlow(c, 0, -34, 70, '#fff3a0', { dur: 3, op: 0.7 })}</g>`;
    return g;
  },
  seal: { type: 'jewel', col: '#c4152e', hi: '#ff9aa8', dk: '#4a0610', r: 21, band: '#3a3544', band2: '#1c1822', bandTrim: '#c9a24a', gs: 1,
    glyph: () => path('M-2,-11H2V-3H9V1H2V11H-2V1H-9V-3H-2Z', '#ffe6a0', '#5a0a14', 0.8) },
};

// ───────────── muertos ─────────────
const muertos = {
  pal: (x) => (x
    ? { base: '#0a0414', pink: '#ff2a8a', turq: '#10f5e0', mari: '#ffb02a', yel: '#fff03a', purple: '#b06aff', plate: '#12061f', plateOp: 0.9, titleHalo: '#08020f', sub: '#ffd23a', fxA: '#ffb02a', fxB: '#ff3a9a', foilHi: '#fffbb0', foil: '#ffd23a', foil2: '#ff8a1a', foilLo: '#8a3a08' }
    : { base: '#190b28', pink: '#ff3d8b', turq: '#22d3c5', mari: '#ff9a1a', yel: '#ffd93a', purple: '#a05aff', plate: '#1a0a2a', plateOp: 0.9, titleHalo: '#0a0414', sub: '#ffd93a', foilHi: '#fff3a0', foil: '#ffc42a', foil2: '#ff8a1a', foilLo: '#8a3a08' }),
  fxk: 'ember', relief: false,
  bg(c, P, w, h, x) {
    let g = rect(0, 0, w, h, c.lg([[0, x ? '#1c0a30' : '#2a1240'], [1, P.base]], 0, 0, 1, 1));
    g += rect(0, 0, w, h, c.pat(30, 30, `<g opacity="${x ? 0.55 : 0.4}"><circle cx="8" cy="8" r="4.4" fill="${P.mari}"/><circle cx="8" cy="8" r="1.8" fill="${P.yel}"/><circle cx="23" cy="23" r="3.6" fill="${P.pink}"/><circle cx="23" cy="23" r="1.4" fill="${P.yel}"/><path d="M23,6L25,10L21,10Z" fill="${P.turq}"/></g>`));
    // papel picado: flecos arriba y abajo
    const cols = [P.pink, P.turq, P.mari, P.purple];
    if (h > 100) {
      for (let k = 0; k < Math.ceil(w / 25); k++) {
        const px = k * 25 + 1; g += path(`M${px},${h}V${h - 20}H${px + 23}V${h}L${px + 17},${h - 5}L${px + 11.5},${h}L${px + 6},${h - 5}Z`, cols[k % 4], 'none', 0, 'opacity=".9"') + circ(px + 11.5, h - 14, 2.6, '#12061f') + circ(px + 5, h - 12, 1.2, '#12061f') + circ(px + 18, h - 12, 1.2, '#12061f');
      }
    }
    return g + grain(c, w, h, 0.18, 0.8, '0.3 0.15 0.4');
  },
  emblem(c, P, x) {
    const R = rng(21), ink = '#1a0a2a';
    const cemp = (cx, cy, s, col = P.mari) => `<g transform="translate(${cx} ${cy}) scale(${s})">${ring(0, 0, 12, 11, (px, py, a) => `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${a})">${path(leafD(10, 5), col, '#7a3a00', 0.6)}</g>`)}${circ(0, 0, 6, P.yel, '#7a3a00', 0.6)}</g>`;
    let g = circ(0, 4, 74, x ? '#1a0630' : '#2a1048', P.mari, 2.4) + circ(0, 4, 68, 'none', P.pink, 1, 'opacity=".8"');
    // cráneo de azúcar
    const skull = 'M-40,-10C-44,-52 -20,-70 0,-70C20,-70 44,-52 40,-10C40,6 34,14 28,22L24,48H-24L-28,22C-34,14 -40,6 -40,-10Z';
    g += path(skull, '#f8f2e6', ink, 2.6) + path(skull, c.rg([[0.6, '#fff', 0], [1, '#c8b8a0', 0.45]], 0.5, 0.4, 0.7), 'none', 0);
    for (const sx of [-1, 1]) {
      const ex = sx * 20;
      g += circ(ex, -14, 15, ink) + circ(ex, -14, 12, sx < 0 ? P.pink : P.turq, ink, 1.4);
      g += `<g transform="translate(${ex} -14)">${ring(0, 0, 8, 9, (px, py, a) => `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${a})">${path(leafD(6, 2.6), sx < 0 ? '#ffd0e4' : '#c8fff8', 'none', 0)}</g>`)}${circ(0, 0, 3.4, ink)}</g>`;
      g += circ(sx * 31, 14, 6.4, P.pink, 'none', 0, 'opacity=".55"') + circ(sx * 31, 14, 2, P.yel);
    }
    g += path('M0,4L-5,16Q0,19 5,16Z', ink) + path('M-26,30H26', 'none', ink, 1.8) + path('M-26,30Q0,38 26,30', 'none', ink, 1.4);
    for (let i = -4; i <= 4; i++) g += path(`M${i * 5.6},${30 + 3 - Math.abs(i) * 0.5}V${44 - Math.abs(i) * 0.3}`, 'none', ink, 1.3);
    g += path('M-24,44Q0,52 24,44', 'none', ink, 1.4) + circ(0, -46, 5, P.pink, ink, 1.2) + path('M-4,-52L0,-60L4,-52', 'none', ink, 1.2) + ring(0, -30, 5, 1, () => '');
    for (let i = 0; i < 7; i++) { const a = -50 + i * 16.6, [px, py] = polar(33, a, 0, -34); g += circ(px, py, 2.2, i % 2 ? P.turq : P.mari, ink, 0.6); }
    // corona de cempasúchil
    for (const [px, py, s] of [[-40, -56, 1.15], [0, -74, 1.2], [40, -56, 1.15], [-62, -22, 0.9], [62, -22, 0.9], [-64, 36, 1], [64, 36, 1], [-34, 62, 0.8], [34, 62, 0.8]]) g += cemp(px, py, s, R() > 0.5 ? P.mari : '#ff7a1a');
    return g;
  },
  seal: { type: 'tape', h: 30, col: '#ff3d8b', col2: '#d02a70', trim: '#ffd93a', edge: '#7a1040',
    pat: (c, P) => c.pat(18, 30, `<rect width="18" height="30" fill="${P.pink}"/><circle cx="9" cy="6" r="2.2" fill="#190b28"/><circle cx="9" cy="24" r="2.2" fill="#190b28"/><path d="M1,15L5,13L9,15L13,13L17,15" fill="none" stroke="#190b28" stroke-width="1.4"/>`),
    glyph: (c, P) => `<g>${circ(0, 0, 19, '#190b28', '#ffd93a', 1.6)}${ring(0, 0, 10, 10, (px, py, a) => `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${a})">${path(leafD(9, 4.4), '#ff9a1a', '#7a3a00', 0.5)}</g>`)}${circ(0, 0, 5, '#ffd93a', '#7a3a00', 0.6)}</g>` },
};

// ───────────── nouveau ─────────────
const nouveau = {
  pal: (x) => (x
    ? { base: '#0e2a30', teal: '#1ae0c8', rose: '#ff5fb0', gold: '#ffd24a', violet: '#7a4aff', cream: '#e8fff2', plate: '#f2fff4', plateOp: 0.92, title: '#0a3a3a', sub: '#bfffee', fxA: '#4af0d8', fxB: '#ff6ab8', foilHi: '#fffbd0', foil: '#ffd24a', foil2: '#e09a1a', foilLo: '#7a4a08' }
    : { base: '#2a5a4a', teal: '#2f7a73', rose: '#c0577a', gold: '#c79a3a', violet: '#6a4a7a', cream: '#f4ecd0', plate: '#f4ecd0', plateOp: 0.95, title: '#2a4a38', sub: '#e8ddb0', foilHi: '#fff0b0', foil: '#d8b04a', foil2: '#a67c24', foilLo: '#5a3e0e' }),
  fxk: 'prism', relief: false, titleLs: 1.8,
  bg(c, P, w, h, x) {
    let g = rect(0, 0, w, h, c.lg(x ? [[0, '#14424a'], [1, '#07181e']] : [[0, '#3a7a68'], [1, '#1e4638']], 0, 0, 1, 1));
    if (x) { // ojos de pavo real
      const eye = c.pat(46, 60, `<g opacity=".85"><path d="M23,0C33,18 33,42 23,60C13,42 13,18 23,0Z" fill="#0a5a5a" stroke="#ffd24a" stroke-width=".8"/><ellipse cx="23" cy="26" rx="9" ry="12" fill="#1ae0c8"/><ellipse cx="23" cy="26" rx="6" ry="8.5" fill="#2a56d8"/><ellipse cx="23" cy="26" rx="3.2" ry="4.6" fill="#0a1a5a"/></g>`);
      g += rect(0, 0, w, h, eye);
    } else g += rect(0, 0, w, h, c.pat(40, 30, `<path d="M0,15C10,0 20,30 30,15S40,0 40,15" fill="none" stroke="${P.gold}" stroke-width="1" opacity=".45"/><circle cx="20" cy="22" r="1.4" fill="${P.gold}" opacity=".5"/>`));
    return g + rect(0, 0, w, h, c.rg([[0, '#fff', 0.12], [1, '#000', 0.28]], 0.4, 0.3, 0.9)) + grain(c, w, h, 0.16, 0.8, '0.2 0.3 0.2');
  },
  frame(c, P, w, h, x) {
    const fg = c.lgu([[0, P.foilHi], [0.5, P.foil], [1, P.foilLo]], 0, 0, w, h);
    const e = (sx, sy) => `<g transform="translate(${sx > 0 ? 0 : w} ${sy > 0 ? 0 : h}) scale(${sx} ${sy})">${path('M12,60C12,30 14,14 30,12C46,10 60,12 70,12', 'none', fg, 2.4)}${path('M20,48C20,34 22,22 34,20', 'none', fg, 1)}${circ(30, 12, 3, fg)}${circ(12, 60, 3, fg)}</g>`;
    return rect(9, 9, w - 18, h - 18, 'none', fg, 1.8, 'rx="14"') + e(1, 1) + e(-1, 1) + e(1, -1) + e(-1, -1);
  },
  emblem(c, P, x) {
    const gold = P.gold, ink = x ? '#0a2a2a' : '#1e3a2e', arch = 'M-64,88V-10C-64,-54 -30,-82 0,-92C30,-82 64,-54 64,-10V88Z';
    const clip = c.clipPath(arch);
    let g = path(arch, x ? '#0a2a30' : P.cream, gold, 3.2);
    g += `<g clip-path="url(#${clip})">${rect(-70, -96, 140, 190, c.rg([[0, x ? '#2affd8' : '#fff7d0'], [1, x ? '#0a3a4a' : '#e8d9a0']], 0.5, 0.35, 0.8))}`;
    g += circ(0, -26, 40, x ? '#1a8a9a' : '#f0c468', gold, 2) + circ(0, -26, 34, 'none', gold, 0.8);
    for (let i = 0; i < 20; i++) { const [x1, y1] = polar(44, i * 18, 0, -26), [x2, y2] = polar(i % 2 ? 66 : 80, i * 18, 0, -26); g += line(x1, y1, x2, y2, gold, 0.8, 'opacity=".5"'); }
    // tallo con látigo + hojas
    g += path('M0,92C-6,60 12,40 4,12C0,0 -2,-8 0,-18', 'none', P.teal, 4.6) + path('M0,92C-6,60 12,40 4,12', 'none', '#fff', 1, 'opacity=".25"');
    g += path('M-4,70C-34,66 -50,46 -54,22C-30,24 -10,40 -4,70Z', P.teal, ink, 1.4) + path('M6,56C34,54 52,36 56,12C32,16 12,32 6,56Z', x ? '#0ab8a8' : '#4a8a58', ink, 1.4);
    // lirio: 3 pétalos + estambres
    const pet = (rot, w, L, f) => `<g transform="translate(0 -14) rotate(${rot})">${path(`M0,0C${w},${-L * 0.3} ${w * 1.1},${-L * 0.8} 0,${-L}C${-w * 1.1},${-L * 0.8} ${-w},${-L * 0.3} 0,0Z`, f, ink, 1.4)}${path(`M0,-4L0,${-L + 6}`, 'none', '#fff', 0.8, 'opacity=".6"')}</g>`;
    g += pet(-48, 17, 58, P.rose) + pet(48, 17, 58, P.rose) + pet(0, 21, 70, x ? '#ff8ad0' : '#d86a90');
    g += path('M-8,-14C-14,-30 -12,-44 -8,-52M8,-14C14,-30 12,-44 8,-52M0,-14C0,-30 0,-44 0,-56', 'none', gold, 1.4);
    for (const px of [-8, 0, 8]) g += circ(px, px === 0 ? -57 : -53, 2.6, '#7a3a0a', gold, 0.8);
    g += `</g>` + path(arch, 'none', gold, 3) + path(arch, 'none', ink, 0.8, 'transform="scale(.94)" opacity=".6"');
    return g;
  },
  seal: { type: 'jewel', col: '#1a8a8a', hi: '#8af0e0', dk: '#06302e', r: 20, metal: '#c79a3a', band: '#c79a3a', band2: '#8a6a22', bandTrim: '#fff0b0', gs: 1,
    glyph: () => ell(0, 0, 11, 15, '#0a5a5a', '#ffe9a0', 1.2) + ell(0, 0, 7, 10, '#2a56d8', 'none', 0) + ell(0, 0, 3.4, 5, '#0a1a5a', 'none', 0) },
};

// ───────────── steampunk ─────────────
const steampunk = {
  pal: (x) => (x
    ? { base: '#14110f', brass: '#ffd070', brass2: '#ffb030', copper: '#ff8a4a', aether: '#4af0ff', leather: '#1a1210', plate: '#0c0806', plateOp: 0.9, titleHalo: '#050302', sub: '#ffe0a0', fxA: '#4af0ff', fxB: '#ffd070', foilHi: '#fff2c0', foil: '#ffd070', foil2: '#d89020', foilLo: '#6a4408' }
    : { base: '#b08a3a', brass: '#c9a24a', brass2: '#8a6420', copper: '#b4602e', aether: '#5ac8c0', leather: '#2a1c12', plate: '#2a1c12', plateOp: 0.94, titleHalo: '#150d06', sub: '#e8d49a', foilHi: '#fff0b8', foil: '#e0b856', foil2: '#a67a24', foilLo: '#5a3c0c' }),
  fxk: 'aether', relief: true,
  bg(c, P, w, h, x) {
    let g = rect(0, 0, w, h, c.lg(x ? [[0, '#2a2018'], [0.5, '#14110f'], [1, '#0a0806']] : [[0, '#d2ae5c'], [0.5, '#a88334'], [1, '#7a5a1c']], 0, 0, 1, 1));
    const R = rng(6);
    for (let i = 0; i < Math.round(h / 3); i++) g += line(0, i * 3 + R() * 2, w, i * 3 + R() * 2, x ? '#fff' : '#fff2c0', 0.4, `opacity="${0.04 + R() * 0.1}"`) + line(0, i * 3 + 1.5, w, i * 3 + 1.5, '#000', 0.4, `opacity="${0.05 + R() * 0.1}"`);
    g += rect(0, 0, w, h, c.pat(40, 40, `<circle cx="20" cy="20" r="1.8" fill="#000" opacity=".3"/><circle cx="20" cy="20" r="1.8" fill="#fff" opacity=".35" transform="translate(-.6 -.6)"/>`));
    return g + grain(c, w, h, 0.3, 0.7, '0.3 0.2 0.1');
  },
  frame(c, P, w, h, x) {
    const fg = c.lgu([[0, P.foilHi], [0.5, P.foil], [1, P.foilLo]], 0, 0, w, h);
    let g = rect(9, 9, w - 18, h - 18, 'none', fg, 3, 'rx="3"') + rect(16, 16, w - 32, h - 32, 'none', '#000', 1, 'rx="1" opacity=".5"');
    const rv = (px, py) => circ(px, py, 3.2, fg, '#000', 0.6) + circ(px - 0.8, py - 0.8, 1, '#fff', 'none', 0, 'opacity=".7"');
    const nx = Math.max(2, Math.round((w - 40) / 40)), ny = Math.max(2, Math.round((h - 40) / 40));
    for (let i = 0; i <= nx; i++) g += rv(20 + ((w - 40) * i) / nx, 12.5) + rv(20 + ((w - 40) * i) / nx, h - 12.5);
    if (h > 100) for (let i = 1; i < ny; i++) g += rv(12.5, 20 + ((h - 40) * i) / ny) + rv(w - 12.5, 20 + ((h - 40) * i) / ny);
    return g;
  },
  emblem(c, P, x) {
    const br = c.lg(x ? [[0, '#ffe9a0'], [0.5, '#ffb030'], [1, '#6a4408']] : [[0, '#f4d98a'], [0.5, '#c9a24a'], [1, '#6a4a14']], 0, 0, 1, 1), k = x ? '#2a1a08' : '#2a1c12';
    const gear = (n, ro, ri, hole, fill, cx, cy, dur, dir = 1, rot = 0) => {
      const body = `<path d="${gearD(n, ro, ri, 0)}" fill="${fill}" stroke="${k}" stroke-width="1.6"/>${circ(0, 0, ri * 0.72, 'none', k, 1.2, 'opacity=".6"')}${ring(0, 0, 6, ri * 0.42, (px, py, a) => `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${a})">${ell(0, 0, ri * 0.14, ri * 0.22, x ? '#14110f' : P.leather, k, 1)}</g>`)}${circ(0, 0, hole, x ? P.aether : '#3a2a14', k, 1.4)}${x ? circ(0, 0, hole * 0.5, '#fff', 'none', 0, 'opacity=".9"') : circ(0, 0, hole * 0.4, '#e0c070', 'none', 0)}`;
      return `<g transform="translate(${cx} ${cy}) rotate(${rot})">${x ? spinG(c, body, { dur, dir }) : body}</g>`;
    };
    let g = circ(0, 2, 76, x ? '#0e0b09' : '#5a3e14', k, 3) + circ(0, 2, 70, 'none', br, 2) + circ(0, 2, 64, 'none', k, 0.8, 'opacity=".6"');
    g += gear(14, 44, 36, 9, br, -8, 4, 26, 1, 0) + gear(9, 25, 20, 6, c.lg([[0, '#f0a060'], [1, '#6a2a0c']], 0, 0, 1, 1), 40, -30, 17, -1, 14) + gear(8, 19, 15, 5, br, 40, 38, 15, -1, 8);
    // manómetro
    g += `<g transform="translate(-40 -38)">${circ(0, 0, 21, br, k, 2)}${circ(0, 0, 16, x ? '#06222a' : '#f2e6c0', k, 1.4)}${ring(0, 0, 9, 13, (px, py, a) => `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${a})">${line(0, -1.6, 0, 1.6, x ? P.aether : k, 1)}</g>`)}<g transform="rotate(${x ? 40 : 55})">${line(0, 0, 0, -12, x ? '#ff5a3a' : P.copper, 1.8)}</g>${circ(0, 0, 2.4, k)}</g>`;
    g += rect(-6, 56, 12, 14, br, k, 1.2) + path('M-60,-70L-50,-60M60,-70L50,-60', 'none', k, 2);
    return g;
  },
  seal: { type: 'medal', col: '#c9a24a', hi: '#fff0b8', dk: '#4a3008', face: '#a67a24', r: 25, band: '#2a1c12', band2: '#4a3220', bandTrim: '#c9a24a',
    glyph: () => path(gearD(8, 15, 11, 0), '#e8c870', '#3a2408', 1.2) + circ(0, 0, 4.6, '#3a2408', '#fff0b8', 0.8) },
};

export default { ouija, alquimia, sakura, vitral, muertos, nouveau, steampunk };
