// Cajas 1/3: grabado, talavera, marselles, minimal, pixel, herbolario, nordica.
// Cada spec: pal(exotic), bg(c,P,w,h,x), emblem(c,P,x) centrado en 0,0 (≈ ±75), seal, fxk (tipo de efecto exótico).
import { f1, rng, path, circ, ell, rect, line, grp, star4, starD, ring, leafD, polar, poly, grain, flower, pixels, crack, gearD, FONT_SANS, FONT_MONO, FONT_SERIF, T } from './base.js';

const hatch = (c, col, op = 0.2, gap = 4, ang = 45, sw = 0.7) => c.pat(gap, gap, `<path d="M0,${gap}L${gap},0" stroke="${col}" stroke-width="${sw}" opacity="${op}"/>`, `rotate(${ang - 45})`);
const label = (c, P, fill, stroke, sw = 2, w = 150, h = 172, r = 6) => rect(-w / 2, -h / 2, w, h, fill, stroke, sw, `rx="${r}"`);

// ───────────── grabado ─────────────
const grabado = {
  pal: (x) => (x
    ? { base: '#0b0806', ink: '#ffe9a8', paper: '#2a1a0a', red: '#ff5a2a', plate: '#0a0705', foilHi: '#fffbd0', foil: '#ffd766', foil2: '#e39a22', foilLo: '#8a4a08', fxA: '#ffd766', fxB: '#ff7a3c' }
    : { base: '#17110c', ink: '#17110a', paper: '#e4d2a6', red: '#8a1c20' }),
  fxk: 'ember', relief: false,
  bg(c, P, w, h, x) {
    return rect(0, 0, w, h, P.base) + rect(0, 0, w, h, hatch(c, x ? '#ffd766' : '#d9c291', x ? 0.12 : 0.1, 5, 45)) + rect(0, 0, w, h, hatch(c, '#000', 0.35, 5, 135)) + grain(c, w, h, 0.25, 0.9, '0.4 0.3 0.2');
  },
  emblem(c, P, x) {
    const ink = P.ink, rays = [];
    let g = label(c, P, x ? c.lg([[0, '#2a1608'], [1, '#120a04']], 0, 0, 0, 1) : c.lg([[0, '#efdfb4'], [1, '#d3bd8a']], 0, 0, 0, 1), x ? '#ffd766' : '#17110a', 2.4);
    g += rect(-70, -80, 140, 160, 'none', ink, 0.8, 'rx="4" opacity=".7"');
    const clip = c.clipRect(-70, -80, 140, 160);
    for (let i = 0; i < 36; i++) { const [x1, y1] = polar(38, i * 10, 0, -4), [x2, y2] = polar(i % 2 ? 100 : 78, i * 10, 0, -4); rays.push(line(x1, y1, x2, y2, ink, i % 2 ? 0.7 : 1.3)); }
    g += `<g clip-path="url(#${clip})">${rays.join('')}</g>`;
    g += path('M0,-52L47,30H-47Z', x ? '#1a0e05' : '#e8d6a6', ink, 3) + path('M0,-44L40,25H-40Z', 'none', ink, 0.8);
    g += path('M-24,-6Q0,-24 24,-6Q0,12 -24,-6Z', x ? '#fff6d0' : '#fdf3d4', ink, 2) + circ(0, -6, 8, x ? '#ffd766' : P.red, ink, 1.6) + circ(0, -6, 3.2, ink) + circ(-2, -8, 1.2, '#fff');
    for (let i = -1; i <= 1; i++) g += line(i * 9, -30, i * 12, -22, ink, 0.9);
    g += path('M-52,52Q-40,38 -26,46Q-36,54 -52,52Z', ink) + path('M52,52Q40,38 26,46Q36,54 52,52Z', ink);
    g += path('M-8,48Q0,40 8,48Q4,60 0,60Q-4,60 -8,48Z', ink) + path(star4(-54, -56, 7, 0.3), ink) + path(star4(54, -56, 7, 0.3), ink) + path('M-60,-30A14,14 0 1 0 -46,-44A10,10 0 1 1 -60,-30Z', ink);
    return g;
  },
  seal: {
    type: 'wax', col: '#9c1d22', hi: '#d9474a', dk: '#4a0a0e', band: '#17110c', band2: '#2d241b', bandTrim: '#b88f3a',
    glyph: () => path('M0,-12L11,8H-11Z', 'none', '#4a0a0e', 2) + path('M-6,-1Q0,-6 6,-1Q0,4 -6,-1Z', 'none', '#4a0a0e', 1.4) + circ(0, -1, 1.8, '#4a0a0e'),
  },
};

// ───────────── talavera ─────────────
const tileStar = (c, r, a, b, edge) => path(starD(8, 0, 0, r, r * 0.56, -90), a, edge, 1.1) + ring(0, 0, 8, r * 0.62, (x, y, an) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${an})">${path(leafD(r * 0.4, r * 0.14), b, edge, 0.6)}</g>`) + circ(0, 0, r * 0.2, '#fff', edge, 0.7);
const talavera = {
  pal: (x) => (x
    ? { base: '#f7e7b0', cobalt: '#0a2290', cobalt2: '#2a56d8', ochre: '#f2b418', terra: '#c4281c', glaze: '#fff6d8', plate: '#08186a', plateOp: 0.92, fxA: '#ffe27a', fxB: '#ff9a4a', foilHi: '#fffbd0', foil: '#ffd24a', foil2: '#e09a12', foilLo: '#8a5a06' }
    : { base: '#f6f2e6', cobalt: '#1b43a6', cobalt2: '#4a78d4', ochre: '#e0a31e', terra: '#c9501f', glaze: '#faf7ec', plate: '#102a78', plateOp: 0.92 }),
  fxk: 'gold', relief: false,
  bg(c, P, w, h, x) {
    const tile = c.pat(44, 44, `<rect width="44" height="44" fill="${P.glaze}"/><rect x=".6" y=".6" width="42.8" height="42.8" fill="none" stroke="${P.cobalt}" stroke-width="1"/>`
      + `<g transform="translate(22 22)">${tileStar(c, 13, P.cobalt, P.cobalt2, P.cobalt)}<circle r="2.6" fill="${P.ochre}"/></g>`
      + [[0, 0], [44, 0], [0, 44], [44, 44]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="7" fill="${P.terra}" opacity=".9"/><circle cx="${a}" cy="${b}" r="3.4" fill="${P.ochre}"/>`).join(''));
    let g = rect(0, 0, w, h, P.glaze) + rect(0, 0, w, h, tile);
    g += rect(0, 0, w, h, c.rg([[0, '#fff', 0.35], [1, '#000', 0.18]], 0.35, 0.3, 0.9)) + grain(c, w, h, 0.1, 0.9, '0.5 0.45 0.3');
    return g;
  },
  emblem(c, P, x) {
    let g = circ(0, 0, 76, P.glaze, P.cobalt, 4) + circ(0, 0, 70, 'none', P.ochre, 2) + circ(0, 0, 66, 'none', P.cobalt, 1);
    g += ring(0, 0, 24, 73, (px, py) => circ(px, py, 1.7, P.terra));
    g += `<g>${tileStar(c, 62, '#dfe8fa', '#bcd0f2', P.cobalt2)}</g>`;
    g += ring(0, 0, 8, 44, (px, py, an) => `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${an})">${path(leafD(20, 7), P.ochre, P.cobalt, 1)}</g>`);
    g += ring(0, 0, 8, 28, (px, py, an) => `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${an + 22.5})">${path(leafD(13, 5), P.cobalt, P.cobalt, 0.6)}</g>`);
    g += circ(0, 0, 14, P.terra, P.cobalt, 2) + circ(0, 0, 8, P.ochre, P.cobalt, 1.4) + circ(0, 0, 3, '#fff', P.cobalt, 1);
    return g;
  },
  seal: {
    type: 'tape', h: 26, col: '#1b43a6', col2: '#102a78', trim: '#e0a31e',
    pat: (c, P) => c.pat(14, 26, `<rect width="14" height="26" fill="${P.cobalt}"/><path d="M7,5L12,13L7,21L2,13Z" fill="${P.glaze}"/><circle cx="7" cy="13" r="1.6" fill="${P.ochre}"/>`),
    edge: '#0a1c5a',
    glyph: (c, P) => `<g transform="rotate(45)">${rect(-17, -17, 34, 34, P.glaze, P.cobalt, 2.4, 'rx="2"')}${rect(-13, -13, 26, 26, 'none', P.ochre, 1)}</g><g transform="rotate(-45) scale(.5)">${tileStar(c, 14, P.cobalt, P.cobalt2, P.cobalt)}<circle r="3" fill="${P.ochre}"/></g>`,
  },
};

// ───────────── marselles ─────────────
const marselles = {
  pal: (x) => (x
    ? { base: '#c9871a', cream: '#fbe9a8', red: '#b01c1c', blue: '#14306a', yel: '#ffe27a', k: '#1a0e08', plate: '#fbe9a8', plateOp: 0.97, title: '#1a0e08', plateInk: '#1a0e08', sub: '#fbe9a8', fxA: '#fff2a0', fxB: '#ff9a3a', foilHi: '#fffbd0', foil: '#ffe27a', foil2: '#f0b020', foilLo: '#9a6008' }
    : { base: '#1d3468', cream: '#efe2bc', red: '#c8312b', blue: '#2a5a9a', yel: '#e8bb38', k: '#1a120c', plate: '#efe2bc', plateOp: 0.97, title: '#1a120c', sub: '#efe2bc', foilHi: '#fff3b8', foil: '#e8bb38', foil2: '#c99a22', foilLo: '#7a5a10' }),
  fxk: 'gold', relief: false, font: FONT_SERIF, titleLs: 1.6,
  bg(c, P, w, h, x) {
    let g = rect(0, 0, w, h, P.base);
    if (x) { // pan de oro batido: cuarteado de láminas
      const R = rng(11);
      for (let i = 0; i < 46; i++) { const px = R() * w, py = R() * h, s = 14 + R() * 26; g += `<path d="M${f1(px)},${f1(py)}l${f1(s)},${f1((R() - 0.4) * 10)}l${f1((R() - 0.5) * 8)},${f1(s * 0.7)}l${f1(-s)},${f1((R() - 0.5) * 8)}Z" fill="${['#ffe9a0', '#e8a830', '#f6c850', '#c98a1a'][i % 4]}" opacity=".5" stroke="#8a5a08" stroke-width=".4"/>`; }
    } else g += rect(0, 0, w, h, c.pat(18, 18, `<path d="M9,2L16,9L9,16L2,9Z" fill="${P.yel}" opacity=".85"/><circle cx="9" cy="9" r="1.6" fill="${P.red}"/>`));
    g += rect(0, 0, w, h, hatch(c, '#000', 0.25, 4, 135)) + grain(c, w, h, 0.18, 0.9, '0.2 0.15 0.1');
    return g;
  },
  emblem(c, P, x) {
    const k = P.k;
    let g = label(c, P, P.cream, k, 3.2) + rect(-70, -80, 140, 160, 'none', k, 1.2, 'rx="3"');
    for (let i = 0; i < 16; i++) {
      const a = i * 22.5, [x1, y1] = polar(32, a, 0, -6), [x2, y2] = polar(i % 2 ? 56 : 66, a, 0, -6);
      g += i % 2 ? path(`M${f1(x1)},${f1(y1)}L${f1(x2)},${f1(y2)}`, 'none', P.red, 3) : `<g transform="translate(0 -6) rotate(${a})">${path('M-7,-30L0,-68L7,-30Z', P.yel, k, 2)}</g>`;
    }
    g += circ(0, -6, 33, P.yel, k, 3.4) + circ(0, -6, 25, 'none', k, 1.2) + path('M-16,-8Q-10,-14 -4,-8M4,-8Q10,-14 16,-8', 'none', k, 2.4) + path('M0,-8L-3,4L3,4', 'none', k, 2) + path('M-8,10Q0,16 8,10', 'none', P.red, 3);
    g += circ(-14, 0, 4, P.red, 'none', 0, 'opacity=".55"') + circ(14, 0, 4, P.red, 'none', 0, 'opacity=".55"');
    g += path('M-48,60Q0,40 48,60L48,72H-48Z', P.blue, k, 2.4) + ring(0, 0, 6, 30, () => '') + [-30, -10, 10, 30].map((px) => path(`M${px},62V70`, 'none', P.cream, 2)).join('');
    return g;
  },
  seal: {
    type: 'wax', col: '#e8bb38', hi: '#fff0a0', dk: '#8a6008', band: '#c8312b', band2: '#8a1e1a', bandTrim: '#efe2bc',
    glyph: () => path('M-14,6L-12,-8L-6,0L0,-12L6,0L12,-8L14,6Z', '#fff0a0', '#6a4806', 1.6) + rect(-14, 7, 28, 4, '#fff0a0', '#6a4806', 1.2),
  },
};

// ───────────── minimal ─────────────
const minimal = {
  pal: (x) => (x
    ? { base: '#07070a', ink: '#f4f4f0', plate: '#07070a', plateOp: 0.0, title: '#f4f4f0', sub: '#d8d8e0', fxA: '#9ad0ff', fxB: '#ff9ac0', fxOp: 0.18, foilHi: '#ffffff', foil: '#e8e8f4', foil2: '#a8a8c0', foilLo: '#5a5a70' }
    : { base: '#ecece7', ink: '#101012', plate: '#ecece7', plateOp: 0.0, title: '#101012', sub: '#303034', foilHi: '#6a6a70', foil: '#26262a', foil2: '#15151a', foilLo: '#0a0a0c' }),
  fxk: 'prism', relief: false, font: FONT_SANS, fw: 600, titleLs: 6, plate: false, lineMax: 12,
  bg(c, P, w, h, x) {
    let g = rect(0, 0, w, h, x ? c.lg([[0, '#15151c'], [1, '#050508']], 0, 0, 1, 1) : c.lg([[0, '#f4f4f0'], [1, '#dcdcd6']], 0, 0, 1, 1));
    g += grain(c, w, h, x ? 0.12 : 0.16, 1.2, x ? '1 1 1' : '0.3 0.3 0.3');
    return g;
  },
  frame(c, P, w, h, x) {
    const k = P.ink;
    let g = rect(14, 14, w - 28, h - 28, 'none', k, 0.9);
    for (const [px, py, sx, sy] of [[14, 14, 1, 1], [w - 14, 14, -1, 1], [14, h - 14, 1, -1], [w - 14, h - 14, -1, -1]]) g += path(`M${px},${py + sy * 14}V${py}H${px + sx * 14}`, 'none', k, 2.4);
    return g;
  },
  emblem(c, P, x) {
    const k = P.ink, g0 = x ? c.lg([[0, '#2a2a3a'], [0.5, '#6a6a8a'], [1, '#14141c']], 0, 0, 1, 0) : '#101012';
    let g = rect(-1, -86, 2, 172, k, 'none', 0, 'opacity=".25"') + rect(-86, 0, 172, 1, k, 'none', 0, 'opacity=".25"');
    g += circ(0, -58, 16, 'none', k, 1.6) + circ(0, -58, 4, k);
    g += rect(-24, -30, 48, 112, g0, k, 1.4) + rect(-24, -30, 48, 112, c.lg([[0, '#fff', 0.14], [0.5, '#fff', 0], [1, '#000', 0.3]], 0, 0, 1, 0)) + line(-24, 14, 24, 14, x ? '#9ad0ff' : '#fff', 0.8, 'opacity=".8"');
    g += rect(-70, 82, 140, 1.5, k) + line(40, -40, 40, 82, k, 0.8, 'opacity=".5"') + line(-60, 62, -30, 62, k, 0.8, 'opacity=".5"');
    return g;
  },
  seal: { type: 'medal', flat: true, r: 21, col: '#101012', hi: '#4a4a52', dk: '#000', face: '#101012', gs: 1, band: '#101012', band2: '#101012',
    glyph: () => circ(0, 0, 14, 'none', '#f4f4f0', 1.2) + circ(0, 0, 3, '#f4f4f0') },
};

// ───────────── pixel ─────────────
const HEART = ['..####..####..', '.##..####..##.', '##.....####.##', '##..#.......##', '##............', '##............', '.##..........#', '..##........##', '...##......##.', '....##....##..', '.....##..##...', '......####....'];
const HEART2 = ['..####...####..', '.######.######.', '###..#########', '###..#########', '##############', '##############', '.############.', '..##########..', '...########...', '....######....', '.....####.....', '......##......'];
const pixel = {
  pal: (x) => (x
    ? { base: '#05060f', navy: '#05060f', c1: '#ff3a8a', c2: '#3aff9a', c3: '#3a8aff', c4: '#ffe83a', plate: '#05060f', plateOp: 0.9, title: '#3aff9a', titleHalo: '#05060f', sub: '#3aff9a', fxA: '#3aff9a', fxB: '#ff3a8a', foilHi: '#d8ffe8', foil: '#3aff9a', foil2: '#1ad07a', foilLo: '#0a7a46' }
    : { base: '#1a1c2c', navy: '#1a1c2c', c1: '#b13e53', c2: '#38b764', c3: '#3b5dc9', c4: '#ffcd75', plate: '#1a1c2c', plateOp: 0.92, title: '#ffcd75', titleHalo: '#0a0b16', sub: '#f4f4f4', foilHi: '#fff0b8', foil: '#ffcd75', foil2: '#ef7d57', foilLo: '#a8481e' }),
  fxk: 'neon', relief: false, font: FONT_MONO, fw: 700, titleLs: 3, titleSize: 24,
  bg(c, P, w, h, x) {
    let g = rect(0, 0, w, h, P.base);
    const R = rng(5);
    g += rect(0, 0, w, h, c.pat(10, 10, `<rect width="10" height="10" fill="none"/><rect x="0" y="0" width="1" height="10" fill="#fff" opacity=".05"/><rect x="0" y="0" width="10" height="1" fill="#fff" opacity=".05"/>`));
    for (let i = 0; i < Math.round((w * h) / 900); i++) { const px = Math.floor(R() * w / 4) * 4, py = Math.floor(R() * h / 4) * 4; g += rect(px, py, 4, 4, [P.c4, P.c1, P.c2, P.c3, '#fff'][i % 5], 'none', 0, `opacity="${0.25 + R() * 0.5}"`); }
    // franja de colores de la solapa
    g += [P.c1, P.c4, P.c2, P.c3].map((col, i) => (h > 100 ? rect(0, 3 + i * 3, w, 3, col) : '')).join('');
    return g;
  },
  frame(c, P, w, h) {
    const k = P.foil;
    const stair = (x0, y0, x1, y1) => `<path d="M${x0 + 4},${y0}H${x1 - 4}V${y0 + 4}H${x1}V${y1 - 4}H${x1 - 4}V${y1}H${x0 + 4}V${y1 - 4}H${x0}V${y0 + 4}H${x0 + 4}Z" fill="none" stroke="${k}" stroke-width="3"/>`;
    return stair(10, 10, w - 10, h - 10) + stair(18, 18, w - 18, h - 18).replace('stroke-width="3"', 'stroke-width="1" opacity=".6"');
  },
  emblem(c, P, x) {
    const cols = { '#': P.c1, o: P.c4 };
    let g = rect(-72, -72, 144, 148, P.navy, P.c4, 3) + rect(-66, -66, 132, 136, 'none', P.c3, 2);
    const rows = (x ? HEART2 : HEART);
    g += pixels(rows, 8, { '#': x ? P.c1 : P.c1 }, -56, -52);
    g += rect(-40, -44, 8, 8, '#fff', 'none', 0, 'opacity=".85"') + rect(-32, -44, 8, 8, '#fff', 'none', 0, 'opacity=".5"') + rect(-40, -36, 8, 8, '#fff', 'none', 0, 'opacity=".5"');
    for (const [px, py, col] of [[-60, -60, P.c4], [56, -60, P.c2], [-62, 58, P.c3], [58, 56, P.c4]]) g += rect(px - 2, py - 2, 4, 4, col) + rect(px - 6, py - 2, 4, 4, col) + rect(px + 2, py - 2, 4, 4, col) + rect(px - 2, py - 6, 4, 4, col) + rect(px - 2, py + 2, 4, 4, col);
    g += T(0, 72, x ? 'INSERT COIN' : 'PRESS START', 10, P.c4, { font: FONT_MONO, w: 700, ls: 2 });
    return g;
  },
  seal: { type: 'tape', w: 76, h: 28, col: '#ffcd75', edge: '#1a1c2c', band: '#b13e53', band2: '#6a2030',
    glyph: (c, P) => pixels(['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'], 3.4, { '#': P.c1 }, -12, -9) },
};

// ───────────── herbolario ─────────────
const herbolario = {
  pal: (x) => (x
    ? { base: '#071a1c', leaf: '#2affb0', leaf2: '#9aff5a', rose: '#ff5ac8', ink: '#c8ffe8', plate: '#04100f', plateOp: 0.88, title: '#bfffe6', titleHalo: '#02100f', sub: '#9affd8', fxA: '#7affd0', fxB: '#ff7ad0', foilHi: '#e8fff6', foil: '#9affd8', foil2: '#3ad8a8', foilLo: '#0a6a52' }
    : { base: '#f1ead8', leaf: '#4c8a4a', leaf2: '#8aa84a', rose: '#c0505a', ink: '#2e3a22', plate: '#f6f0e0', plateOp: 0.94, title: '#2b5a34', sub: '#e8efd0', foilHi: '#fff3bd', foil: '#d8b85a', foil2: '#a88a30', foilLo: '#6a5416' }),
  fxk: 'mist', relief: false, titleLs: 2,
  bg(c, P, w, h, x) {
    let g = rect(0, 0, w, h, P.base);
    const lf = c.pat(34, 34, `<g opacity="${x ? 0.28 : 0.22}"><path d="${leafD(14, 4.6)}" transform="translate(9 27) rotate(25)" fill="${P.leaf}"/><path d="${leafD(11, 3.6)}" transform="translate(26 14) rotate(-35)" fill="${P.leaf2}"/><circle cx="25" cy="29" r="1.6" fill="${P.rose}"/></g>`);
    g += rect(0, 0, w, h, lf);
    g += rect(0, 0, w, h, c.rg([[0, x ? '#0e3a36' : '#fff', x ? 0.7 : 0.35], [1, x ? '#000' : '#9ab07a', x ? 0.3 : 0.25]], 0.4, 0.35, 0.9)) + grain(c, w, h, x ? 0.14 : 0.2, 0.7, x ? '0.2 0.5 0.4' : '0.4 0.35 0.2');
    return g;
  },
  frame(c, P, w, h, x) {
    const col = x ? P.foil : P.leaf;
    let g = rect(9, 9, w - 18, h - 18, 'none', col, 2.4, 'rx="4"') + rect(15, 15, w - 30, h - 30, 'none', col, 0.8, 'rx="2"');
    for (const [px, py, r] of [[15, 15, 45], [w - 15, 15, 135], [w - 15, h - 15, 225], [15, h - 15, 315]]) g += `<g transform="translate(${px} ${py}) rotate(${r})">${path(leafD(18, 6), P.leaf, P.ink, 0.6)}${path(leafD(13, 4), P.leaf2, P.ink, 0.6, 'transform="rotate(35)"')}</g>`;
    return g;
  },
  emblem(c, P, x) {
    const ink = P.ink;
    let g = circ(0, 0, 72, x ? '#0a2a2a' : '#f8f2e0', P.leaf, 2.4) + circ(0, 0, 66, 'none', P.leaf2, 0.9);
    for (const side of [-1, 1]) {
      g += `<g transform="scale(${side} 1)">`;
      g += path('M0,64C-44,58 -68,18 -62,-24C-58,-44 -44,-58 -26,-62', 'none', P.leaf, 2.6);
      for (let i = 0; i < 7; i++) { const t = i / 6, [px, py] = polar(56, 200 + t * 130, 0, 0); g += `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${f1(200 + t * 130 + 90 + (i % 2 ? 35 : -35))})">${path(leafD(15, 5.5), i % 2 ? P.leaf : P.leaf2, ink, 0.7)}</g>`; }
      g += '</g>';
    }
    // rosa central y flores
    g += `<g transform="translate(0 -4)">${flower(8, 24, 8, P.rose, ink, 0.8)}${flower(8, 15, 5.4, x ? '#ff9ae0' : '#e08a92', ink, 0.7, '#f2d27a')}</g>`;
    for (const [px, py, s] of [[-34, -34, 0.6], [36, -30, 0.55], [-38, 30, 0.5], [40, 34, 0.6]]) g += `<g transform="translate(${px} ${py}) scale(${s})">${flower(5, 22, 9, x ? '#c8ffe8' : '#f7e6a8', ink, 1, P.rose)}</g>`;
    g += path('M-26,66H26', 'none', ink, 0.8) + T(0, 78, 'HERBARIUM', 7, ink, { ls: 3, w: 600 });
    return g;
  },
  seal: { type: 'twine', col: '#b9985a', col2: '#9a7a40', gs: 1,
    glyph: (c, P) => `<g>${flower(6, 20, 8.5, P.rose, '#5a1a24', 0.8)}${flower(6, 11, 5, '#f2a8b0', '#5a1a24', 0.6, '#f2d27a')}</g>${path(leafD(16, 5), P.leaf, '#1a3a1a', 0.7, 'transform="translate(10 12) rotate(130)"')}${path(leafD(16, 5), P.leaf2, '#1a3a1a', 0.7, 'transform="translate(-10 12) rotate(-130)"')}` },
};

// ───────────── nordica ─────────────
const RUNES = ['M0,0V16M0,4L7,0M0,9L7,5', 'M0,0V16M0,0L7,7', 'M0,0V16M0,3L7,8L0,13', 'M0,0V16M0,0L7,5L0,10', 'M0,0V16M0,0L7,4L0,8M0,8L7,16', 'M7,0L0,8L7,16', 'M0,0L7,16M7,0L0,16', 'M0,0V16M0,0L7,4L0,8', 'M0,8L7,0M0,8L7,16M0,0V16', 'M0,0V16M0,2L7,8L0,14', 'M0,16L7,0M0,0L7,16', 'M7,0V16M7,0L0,6M7,8L0,14'];
const nordica = {
  pal: (x) => (x
    ? { base: '#07101e', stone: '#0c1a2e', bone: '#d8fbff', glow: '#5af0ff', plate: '#050c18', plateOp: 0.85, titleHalo: '#04101c', sub: '#9ae8ff', fxA: '#5af0ff', fxB: '#7aff9a', fxOp: 0.2, foilHi: '#ffffff', foil: '#bff6ff', foil2: '#5ac8e8', foilLo: '#1a5a7a' }
    : { base: '#2a2f38', stone: '#363c46', bone: '#e6dfca', glow: '#9ac8e0', plate: '#1a1e25', plateOp: 0.9, titleHalo: '#14171c', sub: '#cfc7ae', foilHi: '#fffaf0', foil: '#e6dfca', foil2: '#b0a68a', foilLo: '#6a6350' }),
  fxk: 'aurora', relief: true, titleLs: 3,
  bg(c, P, w, h, x) {
    let g = rect(0, 0, w, h, c.lg([[0, P.stone], [1, P.base]], 0, 0, 1, 1));
    const R = rng(8);
    for (let i = 0; i < 16; i++) g += path(crack(R() * w, R() * h, R() * w, R() * h, 6, 22, i * 13 + 5), 'none', '#000', 0.8, 'opacity=".4"') + path(crack(R() * w, R() * h, R() * w, R() * h, 5, 18, i * 7 + 2), 'none', P.bone, 0.4, 'opacity=".1"');
    g += grain(c, w, h, 0.4, 0.55, '0.5 0.55 0.6');
    if (x) g += rect(0, 0, w, h, c.lg([[0, P.glow, 0.0], [0.6, P.glow, 0], [1, P.glow, 0.28]], 0, 0, 0, 1));
    return g;
  },
  emblem(c, P, x) {
    const b = P.bone, glow = P.glow;
    let g = '';
    g += circ(0, 0, 76, '#000', 'none', 0, 'opacity=".28"') + circ(0, 0, 72, 'none', b, 3) + circ(0, 0, 53, 'none', b, 1.4) + circ(0, 0, 76, 'none', b, 0.8);
    for (let i = 0; i < 16; i++) { const [px, py] = polar(62.5, i * 22.5); g += `<g transform="translate(${f1(px)} ${f1(py)}) rotate(${i * 22.5}) translate(-3.5 -8)">${path(RUNES[i % RUNES.length], 'none', b, 2.2)}</g>`; }
    const tri = (cx, cy, s, rot) => `<g transform="translate(${cx} ${cy}) rotate(${rot})">${path(`M0,${-s}L${f1(s * 0.866)},${f1(s * 0.5)}H${f1(-s * 0.866)}Z`, 'none', '#000', 8, 'opacity=".55"')}${path(`M0,${-s}L${f1(s * 0.866)},${f1(s * 0.5)}H${f1(-s * 0.866)}Z`, 'none', b, 4.2)}</g>`;
    g += tri(0, -16, 25, 0) + tri(-23, 21, 25, 0) + tri(23, 21, 25, 0);
    g += x ? circ(0, 0, 4, glow) : circ(0, 0, 3.2, b);
    if (x) g += `<g opacity=".8">${path('M-22,-4A26,26 0 0 1 22,-4', 'none', glow, 1.6)}</g>`;
    return g;
  },
  seal: { type: 'medal', col: '#b0894a', hi: '#f0d28a', dk: '#4a3412', r: 24, band: '#4a3626', band2: '#2e2218', bandTrim: '#b0894a',
    glyph: () => path(RUNES[2], 'none', '#2e2008', 3, 'transform="translate(-3.5 -8)"') },
};

export default { grabado, talavera, marselles, minimal, pixel, herbolario, nordica };
