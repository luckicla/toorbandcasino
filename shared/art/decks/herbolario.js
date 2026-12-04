// Herbario del Alba — hojas prensadas, flores y notas de herbolario sobre papel de algodón.
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, SUIT_KEY, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SERIF } from './kit.js';

const VEINS = {
  heart: 'M0,-21L0,40M0,32L-22,14M0,32L22,14M0,18L-34,-4M0,18L34,-4M0,4L-38,-24M0,4L38,-24',
  spade: 'M0,-46L0,47M0,26L-30,10M0,26L30,10M0,8L-38,-4M0,8L38,-4M0,-12L-24,-16M0,-12L24,-16',
  diamond: 'M0,-50L0,50M0,32L-24,12M0,32L24,12M0,10L-32,-6M0,10L32,-6M0,-14L-22,-20M0,-14L22,-20',
  club: 'M0,-46L0,47M0,12L-30,17M0,12L30,17M0,-10L-12,-30M0,-10L12,-30M-8,16L-24,2M8,16L24,2',
};
const flower = (x, y, r, col, mid, rot = 0, n = 5) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot})">${ring(0, 0, n, 0, (a, b, ang) => `<g transform="rotate(${ang})">${path(`M0,0C${f1(-r * 0.7)},${f1(-r * 0.6)} ${f1(-r * 0.5)},${f1(-r * 1.2)} 0,${f1(-r * 1.1)}C${f1(r * 0.5)},${f1(-r * 1.2)} ${f1(r * 0.7)},${f1(-r * 0.6)} 0,0Z`, col, '#3a3a22', 0.7)}</g>`)}${circ(0, 0, r * 0.28, mid, '#3a3a22', 0.6)}</g>`;

export default {
  id: 'herbolario',
  pal: (x) => x
    ? { bg: '#071a1c', ink: '#c8ffe8', red: '#ff7ad0', blk: '#7affb8', leaf: '#2affb0', leaf2: '#9aff5a', rose: '#ff5ac8', panel: '#0a2326', line: '#5affc8', k: '#02100f', paper: '#071a1c' }
    : { bg: '#f1ead8', ink: '#2e3a22', red: '#9a2f3a', blk: '#2b5a34', leaf: '#4c8a4a', leaf2: '#8aa84a', rose: '#c0505a', panel: '#f6f0e0', line: '#6b7a4a', k: '#2e3a22', paper: '#f1ead8' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.x ? c.lg([[0, '#06191c'], [1, '#0a1230']], 0, 0, 0, 1) : c.lg([[0, '#f6f0e0'], [1, '#e8dfc6']], 0, 0, 0, 1));
    g += c.grain(W, H, c.x ? 0.12 : 0.3, 0.6, c.x ? '0.2 0.5 0.4' : '0.4 0.35 0.2');
    g += rect(9, 9, 232, 332, 'none', P.line, 1.2) + rect(13, 13, 224, 324, 'none', P.line, 0.5);
    // cinta washi y etiqueta
    g += `<g opacity=".8" transform="translate(16 12) rotate(-18)">${rect(-4, -2, 30, 10, c.x ? '#2affb0' : '#d9c27a', 'none', 0, 'opacity=".6"')}</g><g opacity=".8" transform="translate(234 12) rotate(18)">${rect(-26, -2, 30, 10, c.x ? '#ff7ad0' : '#c98a8a', 'none', 0, 'opacity=".6"')}</g>`;
    g += text(125, 330, 'HERBARIVM · N.º ' + (c.nid && 7), 6.5, P.ink, { ls: 1.5, w: 600, maxW: 130, ex: 'opacity=".6"' });
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, key = SUIT_KEY[s], d = shapeOf(s), rd = RED(s);
    const base = rd ? c.lg([[0, c.x ? '#ff8ad8' : '#d46a6a'], [1, P.red]], 0, 0, 1, 1) : c.lg([[0, P.leaf2], [1, P.blk]], 0, 0, 1, 1);
    let g = path(d, base, P.k, o.small ? 5 : 2.6);
    if (!o.small) {
      const cid = c.clipPath(d);
      g += `<g clip-path="url(#${cid})">${path(VEINS[key], 'none', c.x ? '#fff' : '#f2ecd2', 1.5, 'opacity=".7"')}${path('M-60,-60H-10L-26,60H-60Z', '#fff', 'none', 0, `opacity="${c.x ? 0.2 : 0.14}"`)}</g>` + path(d, 'none', P.k, 2.6);
      if (c.x) g += path(d, 'none', P.leaf, 3, 'opacity=".5"');
    }
    return g;
  },
  index(c, rank, s) {
    const P = c.pal;
    return text(24, 51, rank, rank === '10' ? 28 : 34, RED(s) ? P.red : P.blk, { font: FONT_SERIF, w: 800, ls: rank === '10' ? -2 : 0, halo: P.paper, haloW: 3 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    let g = rect(Q.x, Q.y, Q.w, Q.h, P.panel, P.k, 1.4) + rect(Q.x + 3, Q.y + 3, Q.w - 6, Q.h - 6, 'none', P.line, 0.6);
    for (const y of [Q.y + 56, Q.y + Q.h - 56]) g += path(`M${Q.x + 6},${y}C${Q.x + 30},${y - 20} ${Q.x + 50},${y + 16} ${Q.x + 70},${y}`, 'none', P.leaf, 0);
    return g;
  },
  court(c, rank, s) {
    const P = c.pal, k = P.k, rd = RED(s);
    const skin = '#f0d2ae', G1 = P.leaf, G2 = P.leaf2, robe = rd ? '#a8404a' : '#2f6a40';
    let g = '';
    // helechos laterales
    for (const f of [1, -1]) g += `<g transform="translate(${f > 0 ? 8 : 138} 119) scale(${f} 1)">${path('M0,0C4,-40 8,-70 16,-110', 'none', k, 1.2)}${Array.from({ length: 9 }, (_, i) => `<g transform="translate(${f1(i * 1.8)} ${-i * 12 - 6}) rotate(${-50 + i * 2})">${path(leafD(14 - i * 0.9, 3.4), G1, k, 0.6)}</g><g transform="translate(${f1(i * 1.8 + 1)} ${-i * 12 - 6}) rotate(${20})">${path(leafD(14 - i * 0.9, 3.4), G2, k, 0.6)}</g>`).join('')}</g>`;
    const body = 'M18,119L24,94Q42,82 60,80L86,80Q104,82 122,94L128,119Z';
    g += path(body, robe, k, 1.8);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) g += `<g transform="translate(${30 + i * 17 + (j % 2) * 8} ${92 + j * 9})">${path(leafD(9, 3.6), j % 2 ? G1 : G2, k, 0.5, 'opacity=".75"')}</g>`;
    g += path('M60,80L73,102L86,80', '#f2ecd2', k, 1.2) + path('M66,66L66,80L80,80L80,66Z', skin, k, 1);
    const head = 'M60,46C60,34 66,29 73,29C80,29 86,34 86,46C86,58 80,68 73,68C66,68 60,58 60,46Z';
    if (rank === 'K') {
      g += path(head, '#a9c27a', k, 1.6);
      // barba y corona de hojas de roble + cornamenta
      for (let i = 0; i < 11; i++) { const a = rad(30 + i * 12); g += `<g transform="translate(${f1(73 + Math.cos(a) * 12)} ${f1(52 + Math.sin(a) * 14)}) rotate(${f1((a * 180) / Math.PI - 90)})">${path(leafD(16, 5.4), i % 2 ? G1 : G2, k, 0.7)}</g>`; }
      g += path('M62,34C54,22 50,14 42,10M58,26C52,22 52,16 56,12M84,34C92,22 96,14 104,10M88,26C94,22 94,16 90,12', 'none', '#6a4a2a', 3);
      g += ring(73, 30, 7, 14, (x, y, a) => `<g transform="translate(${f1(x)} ${f1(y - 6)}) rotate(${a - 10})">${path(leafD(11, 4), i2(a) ? G1 : G2, k, 0.6)}</g>`);
      g += circ(67, 47, 2, '#fff', k, 0.8) + circ(79, 47, 2, '#fff', k, 0.8) + circ(67, 47, 0.9, k) + circ(79, 47, 0.9, k) + path('M70,58Q73,61 76,58', 'none', k, 1.2);
    } else if (rank === 'Q') {
      g += path('M58,44C48,60 46,86 40,112L56,100C52,84 54,66 62,50Z', '#8a5a2a', k, 1.2) + path('M88,44C98,60 100,86 106,112L90,100C94,84 92,66 84,50Z', '#8a5a2a', k, 1.2);
      g += path(head, skin, k, 1.6) + path('M60,44C62,32 84,30 86,44C80,38 66,38 60,44Z', '#8a5a2a', k, 1);
      g += ring(73, 40, 9, 16, (x, y, a, i) => flower(x, y, 6, i % 2 ? '#f6d0d8' : '#fff2b0', i % 2 ? '#d08a9a' : '#e0a23a', a));
      g += circ(67, 49, 1.6, k) + circ(79, 49, 1.6, k) + path('M70,58Q73,60.5 76,58', 'none', P.red, 1.6) + flower(46, 104, 8, '#f6d0d8', '#e0a23a', 20) + flower(108, 100, 7, '#fff2b0', '#d08a9a', 40);
    } else {
      g += path(head, skin, k, 1.6) + path('M60,48C58,36 66,30 73,30C80,30 88,36 86,48C84,38 62,38 60,48Z', '#7a4a2a', k, 1);
      g += path('M40,40C40,18 56,6 73,6C90,6 106,18 106,40Z', '#c8302a', k, 1.8) + path('M36,40H110', 'none', k, 3) + path('M42,44H104', 'none', '#f2ecd2', 2.4);
      for (const [x, y, r] of [[58, 24, 5], [78, 16, 6], [92, 30, 4.5], [68, 32, 3], [50, 34, 3]]) g += circ(x, y, r, '#f6f0e0', k, 0.8);
      g += circ(67, 52, 1.6, k) + circ(79, 52, 1.6, k) + path('M70,60Q73,62.5 76,60', 'none', k, 1.4) + path('M104,100C106,86 116,82 122,86C118,96 112,104 104,100Z', G2, k, 1);
    }
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return path(`M${Q.x + 6},175C${Q.x + 30},168 ${Q.x + 40},182 ${Q.x + 60},175M${Q.x + Q.w - 6},175C${Q.x + Q.w - 30},168 ${Q.x + Q.w - 40},182 ${Q.x + Q.w - 60},175`, 'none', P.k, 1.2) + circ(125, 175, 15, P.panel, P.k, 1.4) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
  },
  ace(c, s) {
    const P = c.pal;
    let g = '';
    // corona botánica
    for (let i = 0; i < 18; i++) { const a = i * 20; g += `<g transform="translate(125 175) rotate(${a}) translate(0 -80)">${path(leafD(24, 7), i % 2 ? P.leaf : P.leaf2, P.k, 0.9)}${path('M0,-2V-22', 'none', P.k, 0.5)}</g>`; }
    g += ring(125, 175, 6, 94, (x, y, a, i) => flower(x, y, 8, i % 2 ? '#f6d0d8' : '#fff2b0', '#e0a23a', a));
    g += grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(.85)');
    return g;
  },
  back(c) {
    const P = c.pal;
    let g = this.face(c, 'S', 'A').replace(/<text[^>]*>[^<]*<\/text>/g, '');
    const cx = 125, cy = 175;
    // helechos cruzados
    for (const rot of [-30, 30]) g += `<g transform="translate(${cx} ${cy}) rotate(${rot})">${path('M0,128L0,-128', 'none', P.k, 1.4)}${Array.from({ length: 16 }, (_, i) => `<g transform="translate(0 ${-120 + i * 15})">${path(leafD(24 - Math.abs(i - 8) * 1.3, 6), i % 2 ? P.leaf : P.leaf2, P.k, 0.7)}</g>`).join('')}</g>`;
    for (const rot of [-30, 30]) g += `<g transform="translate(${cx} ${cy}) rotate(${rot})">${Array.from({ length: 16 }, (_, i) => `<g transform="translate(0 ${-120 + i * 15}) scale(-1 1)">${path(leafD(24 - Math.abs(i - 8) * 1.3, 6), i % 2 ? P.leaf2 : P.leaf, P.k, 0.7)}</g>`).join('')}</g>`;
    g += circ(cx, cy, 52, P.panel, P.k, 2) + circ(cx, cy, 46, 'none', P.line, 0.8);
    const bloom = ring(0, 0, 8, 0, (x, y, a) => `<g transform="rotate(${a})">${path('M0,0C-14,-10 -12,-30 0,-34C12,-30 14,-10 0,0Z', '#f6d0d8', P.k, 1)}</g>`) + ring(0, 0, 8, 0, (x, y, a) => `<g transform="rotate(${a + 22.5}) scale(.6)">${path('M0,0C-14,-10 -12,-30 0,-34C12,-30 14,-10 0,0Z', '#fff2b0', P.k, 1.4)}</g>`);
    g += `<g transform="translate(${cx} ${cy})">${c.x ? fx.spin(c, bloom, { dur: 40 }) : bloom}${circ(0, 0, 8, '#e0a23a', P.k, 1.2)}</g>`;
    g += text(cx, 56, 'HERBARIVM', 11, P.ink, { ls: 5, w: 700, maxW: 130 }) + text(cx, 304, 'FLORA · MEDICINALIS', 8, P.ink, { ls: 3, w: 700, maxW: 150 });
    return g;
  },
  fx(c, kind) {
    const lamp = fx.drift(c, { n: 14, color: '#d8ff6a', r: 2.2, dy: -50, dx: 14, dur: 3.6, shape: 'dot', op: 1 });
    return lamp + fx.aura(c, { color: '#2affb0', w: 5 }) + fx.sparkles(c, { n: 8, color: '#baffee', size: 4, dur: 3, area: [12, 12, 238, 338] }) + fx.sheen(c, { color: '#9affd8', op: 0.25, w: 60, dur: 5, blend: 'screen' });
  },
};
function i2(a) { return Math.round(a / 20) % 2 === 0; }
