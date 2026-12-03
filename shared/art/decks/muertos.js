// Catrina de Cempasúchil — calaveras floridas, papel picado y la fiesta de los que ya se fueron.
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, SUIT_KEY, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SERIF } from './kit.js';

const FLAG = ['#ff9a1a', '#ff3d8b', '#22d3c5', '#ffd93a', '#a05aff'];
// flor de cempasúchil: tres anillos de pétalos
const marigold = (r, c1 = '#ff9a1a', c2 = '#ffc13a', edge = '#7a2a00') => {
  let g = '';
  ring(0, 0, 14, 0, () => '');
  for (let i = 0; i < 14; i++) g += `<g transform="rotate(${i * 25.7})">${path(`M0,0C${f1(-r * 0.3)},${f1(-r * 0.5)} ${f1(-r * 0.3)},${f1(-r * 0.95)} 0,${f1(-r)}C${f1(r * 0.3)},${f1(-r * 0.95)} ${f1(r * 0.3)},${f1(-r * 0.5)} 0,0Z`, c1, edge, 0.5)}</g>`;
  for (let i = 0; i < 10; i++) g += `<g transform="rotate(${i * 36 + 10}) scale(.66)">${path(`M0,0C${f1(-r * 0.3)},${f1(-r * 0.5)} ${f1(-r * 0.3)},${f1(-r * 0.95)} 0,${f1(-r)}C${f1(r * 0.3)},${f1(-r * 0.95)} ${f1(r * 0.3)},${f1(-r * 0.5)} 0,0Z`, c2, edge, 0.4)}</g>`;
  return g + circ(0, 0, r * 0.2, '#b84a00', 'none', 0);
};
const flame = (c, x, y, s, dur) => { const cls = c.anim('0%{transform:scale(1,1) skewX(-3deg)}50%{transform:scale(.88,1.18) skewX(4deg)}100%{transform:scale(1.05,.94) skewX(-2deg)}', { dur, dir: 'alternate' }); return `<g transform="translate(${x} ${y}) scale(${s})"><g class="${cls}" style="transform-origin:0 10px">${c.glow(0, -4, 22, '#ffb02a', 0.7)}${path('M0,10C-8,6 -8,-6 0,-18C8,-6 8,6 0,10Z', '#ff8a1a')}${path('M0,10C-4,6 -4,-2 0,-9C4,-2 4,6 0,10Z', '#ffe27a')}</g></g>`; };
// calavera frontal centrada en (0,0), alto ≈ 44
const skull = (c, o = {}) => {
  const { eye1 = '#ff3d8b', eye2 = '#ffd93a', col = '#f8f2e4' } = o;
  let g = path('M-17,-4C-17,-26 -9,-34 0,-34C9,-34 17,-26 17,-4C17,6 12,10 10,14L10,24H-10L-10,14C-12,10 -17,6 -17,-4Z', col, '#2a1030', 1.4);
  for (const x of [-8, 8]) g += circ(x, -4, 6.2, '#1a0a24', '#2a1030', 1) + circ(x, -4, 3.6, eye1, 'none', 0, 'opacity=".95"') + circ(x, -4, 1.6, eye2);
  g += path('M0,5L-3.4,11H3.4Z', '#1a0a24') + path('M-10,19H10', 'none', '#2a1030', 1.2) + path('M-6,16V24M-2,16V24M2,16V24M6,16V24', 'none', '#2a1030', 0.9);
  g += circ(0, -22, 2.6, eye2, '#2a1030', 0.6) + path('M-4,-24L0,-30L4,-24', 'none', eye1, 1.2) + circ(-12, 6, 2, eye1, 'none', 0, 'opacity=".7"') + circ(12, 6, 2, eye1, 'none', 0, 'opacity=".7"');
  return g;
};

export default {
  id: 'muertos',
  pal: (x) => x
    ? { bg: '#0a0414', red: '#ff5a9a', blk: '#4af5e4', pink: '#ff2a8a', turq: '#10f5e0', mari: '#ffb02a', yel: '#fff03a', panel: '#12061f', line: '#ffb02a', purple: '#b06aff' }
    : { bg: '#190b28', red: '#ff5a8a', blk: '#3be0d0', pink: '#ff3d8b', turq: '#22d3c5', mari: '#ff9a1a', yel: '#ffd93a', panel: '#1f0f33', line: '#ff9a1a', purple: '#a05aff' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.lg(c.x ? [[0, '#14062a'], [1, '#04010a']] : [[0, '#2a1240'], [1, '#14081e']], 0, 0, 0, 1));
    // pétalos esparcidos
    const R = rng(13);
    for (let i = 0; i < 30; i++) g += path(`M0,0C3,-4 3,-9 0,-11C-3,-9 -3,-4 0,0Z`, FLAT_C[i % 3], 'none', 0, `transform="translate(${f1(R() * W)} ${f1(30 + R() * 290)}) rotate(${f1(R() * 360)}) scale(${f1(0.7 + R() * 0.7)})" opacity="${c.x ? 0.3 : 0.2}"`);
    // papel picado arriba y abajo
    const flags = (y, dir) => { let s = ''; for (let i = 0; i < 11; i++) { const x = 7 + i * 21.4, col = FLAG[i % 5]; s += `<g transform="translate(${f1(x)} ${y}) scale(1 ${dir})">${path('M0,0H20V14L10,22L0,14Z', col, 'none', 0, 'opacity=".95"')}${circ(10, 6, 2.6, P.bg)}${path('M4,12L10,17L16,12', 'none', P.bg, 1.4)}${circ(4.5, 10, 1.3, P.bg)}${circ(15.5, 10, 1.3, P.bg)}</g>`; } return s; };
    g += line(5, 6, 245, 6, '#e8d8b0', 1) + flags(6, 1) + line(5, 344, 245, 344, '#e8d8b0', 1) + flags(344, -1);
    g += rect(5, 5, 240, 340, 'none', P.line, 1.2, 'opacity=".7"');
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, d = shapeOf(s), rd = RED(s), col = rd ? P.pink : P.turq, alt = rd ? P.yel : P.mari;
    let g = path(d, col, '#2a1030', o.small ? 5 : 3);
    if (!o.small) {
      g += path(d, 'none', '#fff', 1.6, 'transform="scale(.76)" stroke-dasharray="1 3.6" opacity=".95"') + path(d, 'none', alt, 1.2, 'transform="scale(.56)" opacity=".9"');
      g += `<g transform="translate(0 -2)">${marigold(9, alt, '#fff', '#2a1030')}</g>` + path('M-28,-12Q-22,-26 -8,-30', 'none', '#fff', 2.6, 'opacity=".5"');
    }
    return g;
  },
  index(c, rank, s) {
    const P = c.pal;
    return text(24, 51, rank, rank === '10' ? 28 : 34, RED(s) ? P.red : P.blk, { font: FONT_SERIF, w: 800, ls: rank === '10' ? -2 : 0, halo: '#10061c', haloW: 4 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    return rect(Q.x, Q.y, Q.w, Q.h, P.panel, P.mari, 1.6) + rect(Q.x + 4, Q.y + 4, Q.w - 8, Q.h - 8, 'none', RED(s) ? P.pink : P.turq, 0.9, 'stroke-dasharray="2 2.6"') + c.glow(125, 120, 54, RED(s) ? P.pink : P.turq, 0.35) + c.glow(125, 230, 54, RED(s) ? P.pink : P.turq, 0.35);
  },
  court(c, rank, s) {
    const P = c.pal, rd = RED(s), main = rd ? P.pink : P.turq, alt = rd ? P.yel : P.mari, k = '#2a1030';
    let g = '';
    // traje con costillas
    const body = 'M12,119L20,94Q40,82 60,80L86,80Q106,82 126,94L134,119Z';
    g += path(body, '#1c0c2c', k, 1.6) + path('M60,80L73,104L86,80L96,82L73,116L50,82Z', '#f8f2e4', k, 1) + path('M68,94H78M66,100H80M65,106H81', 'none', '#1c0c2c', 1.8);
    g += path('M20,94C34,100 46,104 56,102M126,94C112,100 100,104 90,102', 'none', main, 3) + circ(73, 110, 4, alt, k, 1);
    for (const [x, y] of [[34, 108], [112, 108], [24, 96], [122, 96]]) g += `<g transform="translate(${x} ${y})">${marigold(6, alt, '#fff', k)}</g>`;
    g += `<g transform="translate(73 52) scale(1.02)">${skull(c, { eye1: main, eye2: alt })}</g>`;
    if (rank === 'K') {
      g += path('M52,26L50,6L61,16L73,0L85,16L96,6L94,26Z', alt, k, 1.4) + ring(73, 18, 5, 0, () => '') + circ(73, 14, 2.6, main, k, 0.8) + circ(61, 20, 2, main, k, 0.8) + circ(85, 20, 2, main, k, 0.8);
      g += path('M54,56C46,52 38,56 34,64C42,62 48,62 56,64M92,56C100,52 108,56 112,64C104,62 98,62 90,64', 'none', k, 3.4) + path('M54,56C46,52 38,56 34,64C42,62 48,62 56,64M92,56C100,52 108,56 112,64C104,62 98,62 90,64', 'none', '#d8c8a8', 1.6);
    } else if (rank === 'Q') {
      g += path('M26,30C36,20 56,16 73,16C90,16 110,20 120,30C100,34 46,34 26,30Z', '#1c0c2c', k, 1.6) + path('M52,16C52,4 62,-2 73,-2C84,-2 94,4 94,16Z', '#1c0c2c', k, 1.6) + path('M52,16H94', 'none', main, 2.4);
      g += `<g transform="translate(38 26)">${marigold(9, alt, '#fff', k)}</g><g transform="translate(108 26)">${marigold(9, main, '#fff', k)}</g><g transform="translate(73 6)">${marigold(7, alt, '#fff', k)}</g>`;
      g += path('M98,8C112,-6 132,-2 134,10C124,6 112,10 104,18', P.mari, k, 1) + path('M104,6C116,0 126,2 130,8', 'none', k, 0.8);
    } else {
      g += path('M50,26C50,12 60,6 73,6C86,6 96,12 96,26Z', main, k, 1.4) + path('M46,28H100', 'none', k, 3) + path('M44,30H102', 'none', alt, 1.6) + circ(73, 14, 4, alt, k, 0.8);
      g += path('M96,18C110,2 126,6 130,16C120,12 110,16 100,26Z', alt, k, 1) + path('M24,119L34,50', 'none', '#8a5a2a', 4) + path('M34,50L26,40L42,40Z', alt, k, 1);
    }
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + 44, 175, P.mari, 1.4) + line(Q.x + Q.w - 44, 175, Q.x + Q.w - 3, 175, P.mari, 1.4) + circ(125, 175, 16, P.panel, P.mari, 1.6) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
  },
  ace(c, s) {
    const P = c.pal;
    let g = '';
    for (let i = 0; i < 12; i++) g += `<g transform="translate(125 175) rotate(${i * 30}) translate(0 -80)">${marigold(14, i % 2 ? P.mari : '#ffc13a', '#fff3a0', '#7a2a00')}</g>`;
    g += circ(125, 175, 62, P.panel, P.mari, 2) + grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(.9)');
    return g;
  },
  back(c) {
    const P = c.pal;
    let g = this.face(c);
    const cx = 125, cy = 175;
    // anillo de flores + encaje radial
    for (let i = 0; i < 16; i++) { const a = i * 22.5; g += `<g transform="translate(${cx} ${cy}) rotate(${a})">${path('M-5,-70L0,-100L5,-70Z', FLAG[i % 5], 'none', 0)}${circ(0, -76, 1.8, P.bg)}</g>`; }
    const ringF = ring(0, 0, 10, 62, (x, y, a, i) => `<g transform="translate(${f1(x)} ${f1(y)})">${marigold(15, i % 2 ? P.mari : '#ffc13a', '#fff3a0', '#7a2a00')}</g>`);
    g += `<g transform="translate(${cx} ${cy})">${c.x ? fx.spin(c, ringF, { dur: 80 }) : ringF}</g>`;
    g += circ(cx, cy, 44, P.panel, P.mari, 2.4) + circ(cx, cy, 40, 'none', P.turq, 1, 'stroke-dasharray="2 3"');
    g += `<g transform="translate(${cx} ${cy + 4}) scale(1.3)">${skull(c, { eye1: P.pink, eye2: P.yel })}</g>`;
    return g;
  },
  fx(c, kind) {
    return flame(c, 22, 316, 0.8, 0.9) + flame(c, 228, 316, 0.8, 1.1) + (kind === 'back' ? flame(c, 22, 60, 0.7, 1) + flame(c, 228, 60, 0.7, 0.8) : '')
      + fx.drift(c, { n: 14, color: '#ffb02a', r: 2.6, dy: -90, dx: 16, dur: 5, shape: 'petal', op: 0.95 }) + fx.aura(c, { color: '#ff3d8b', w: 5 }) + fx.sparkles(c, { n: 8, color: '#fff3a0', size: 4, dur: 2.2, area: [12, 24, 238, 326] });
  },
};
const FLAT_C = ['#ff9a1a', '#ffc13a', '#ff6a1a'];
