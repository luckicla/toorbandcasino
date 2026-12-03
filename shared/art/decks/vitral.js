// Vitral Gótico — cristales de colores entre plomos negros, rosetón en el dorso.
import { W, H, path, circ, rect, line, grp, at, polyg, text, shapeOf, SHAPE, SUIT_KEY, RED, ring, ringSeg, leafD, starD, fx, FONT_SERIF, f1, rad } from './kit.js';

const GLASS = {
  n: { ruby: '#a3202d', amber: '#dc9a26', cobalt: '#27409a', emerald: '#1e7d4c', violet: '#6a2f86', cream: '#efe2c2', skin: '#f2d4b0' },
  x: { ruby: '#ff3a52', amber: '#ffc531', cobalt: '#3d74ff', emerald: '#25f09a', violet: '#b04dff', cream: '#fff6d8', skin: '#ffe4c4' },
};
const glass = (c) => (c.x ? GLASS.x : GLASS.n);
const SUIT_GLASS = { S: 'cobalt', H: 'ruby', D: 'amber', C: 'emerald' };
const CUTS = { // plomos interiores por palo
  heart: ['M0,-21L0,40', 'M-44,-14Q-20,-8 0,8', 'M44,-14Q20,-8 0,8'],
  diamond: ['M0,-50L0,50', 'M-36,0L36,0'],
  spade: ['M0,-46L0,30', 'M-44,16L-6,12', 'M44,16L6,12'],
  club: ['M0,-46L0,30', 'M-30,17L0,10', 'M30,17L0,10'],
};
// pieza de cristal con plomo
const pane = (c, d, fill, sw = 3) => path(d, fill, c.pal.lead, sw);

export default {
  id: 'vitral',
  pal: (x) => ({ red: x ? '#c4152e' : '#9a1a26', blk: x ? '#1c3aa8' : '#1c2a66', lead: x ? '#0d0814' : '#17111c', panel: '#17111c', line: '#17111c', ink: '#17111c' }),

  face(c) {
    const G = glass(c), L = c.pal.lead;
    let g = rect(0, 0, W, H, L);
    // marco de cristales alternos
    const cols = [G.ruby, G.cobalt, G.amber, G.emerald, G.violet];
    let i = 0;
    for (let x = 6; x < 244; x += 14.4) { g += rect(x, 5, 13, 11, cols[i % 5], L, 1.6) + rect(x, 334, 13, 11, cols[(i + 2) % 5], L, 1.6); i++; }
    for (let y = 17; y < 334; y += 13.8) { g += rect(5, y, 11, 12.4, cols[i % 5], L, 1.6) + rect(234, y, 11, 12.4, cols[(i + 3) % 5], L, 1.6); i++; }
    // cristal claro central con retícula de rombos
    const fill = c.x ? c.rg([[0, '#fffbe6'], [0.7, G.cream], [1, '#ffdc8a']], 0.5, 0.45, 0.75) : c.rg([[0, '#f7ecd0'], [0.8, G.cream], [1, '#d6c498']], 0.5, 0.45, 0.75);
    g += rect(17, 18, 216, 314, fill, L, 2.4);
    const lat = c.pat(27, 27, `<path d="M13.5,0L27,13.5L13.5,27L0,13.5Z" fill="none" stroke="${L}" stroke-width=".8" opacity=".35"/>`);
    g += rect(17, 18, 216, 314, lat);
    g += rect(20, 21, 210, 308, 'none', L, 0.8);
    return g;
  },

  suit(c, s, o = {}) {
    const G = glass(c), d = shapeOf(s), key = SUIT_KEY[s], col = G[SUIT_GLASS[s]], L = c.pal.lead;
    const lite = c.x ? '#ffffff' : '#fff2c8';
    let g = path(d, c.x ? c.rg([[0, lite], [0.45, col], [1, col]], 0.4, 0.35, 0.8) : col);
    if (!o.small) {
      const cid = c.clipPath(d);
      g += `<g clip-path="url(#${cid})">` + path('M-60,-60H0V60H-60Z', lite, 'none', 0, 'opacity=".28"') + path('M-60,0L60,-30V-60H-60Z', '#000', 'none', 0, 'opacity=".12"');
      for (const k of CUTS[key]) g += path(k, 'none', L, 3.4);
      g += `</g>`;
      g += path('M-26,-20Q-20,-30 -10,-32', 'none', lite, 3.4, 'opacity=".85"');
    }
    return g + path(d, 'none', L, o.small ? 6 : 5);
  },

  index(c, rank, s) {
    const L = c.pal.lead, G = glass(c);
    const col = RED(s) ? c.pal.red : c.pal.blk;
    let g = rect(6, 20, 36, 72, 'none');
    g += text(24, 51, rank, rank === '10' ? 28 : 34, col, { font: FONT_SERIF, w: 700, ls: rank === '10' ? -2 : 0, halo: '#fff6dc', haloW: 3.5 });
    g += grp(this.suit(c, s, { small: true }), 'translate(24 76) scale(.26)');
    return g;
  },

  panel(c, s, P) {
    const G = glass(c), L = c.pal.lead, f = RED(s) ? G.ruby : G.cobalt;
    // ventana ojival
    const arch = `M${P.x},${P.y + P.h}V${P.y + 60}Q${P.x},${P.y + 6} ${P.x + P.w / 2},${P.y}Q${P.x + P.w},${P.y + 6} ${P.x + P.w},${P.y + 60}V${P.y + P.h}Z`;
    let g = path(arch, f, L, 3);
    const cid = c.clipPath(arch);
    g += `<g clip-path="url(#${cid})">`;
    for (let i = -6; i < 8; i++) g += line(P.x + i * 22, P.y, P.x + i * 22 + 70, P.y + P.h, L, 1.4, 'opacity=".55"') + line(P.x + i * 22 + 70, P.y, P.x + i * 22, P.y + P.h, L, 1.4, 'opacity=".55"');
    if (c.x) g += `<rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" fill="${c.rg([[0, '#fff3b0', 0.8], [1, '#fff3b0', 0]], 0.5, 0.35, 0.6)}"/>`;
    g += '</g>' + path(arch, 'none', G.amber, 1.4, 'transform="translate(0 0)" opacity=".0"');
    return g;
  },

  court(c, rank, s) {
    const G = glass(c), L = c.pal.lead, rob = RED(s) ? G.cobalt : G.ruby, rob2 = RED(s) ? G.emerald : G.violet;
    let g = '';
    // halo con rayos
    g += circ(73, 54, 33, G.amber, L, 3) + circ(73, 54, 25, G.cream, L, 2);
    for (let i = 0; i < 12; i++) { const a = i * 30; g += line(73 + Math.cos(rad(a)) * 25, 54 + Math.sin(rad(a)) * 25, 73 + Math.cos(rad(a)) * 33, 54 + Math.sin(rad(a)) * 33, L, 2); }
    // túnica
    const body = 'M14,119L20,94Q38,80 60,78L86,78Q108,80 126,94L132,119Z';
    g += pane(c, body, rob) + path('M60,78L73,100L86,78', G.cream, L, 2.4);
    g += path('M73,100V119M40,86L46,119M106,86L100,119', 'none', L, 2.4) + path('M20,94L30,119M126,94L116,119', 'none', L, 2) + pane(c, 'M46,119L50,100L60,104L56,119Z', rob2, 2.4) + pane(c, 'M100,119L96,100L86,104L90,119Z', rob2, 2.4);
    g += pane(c, 'M62,76L73,84L84,76L84,70L62,70Z', G.cream, 2.4);
    // cabeza
    const head = 'M60,46C60,34 66,30 73,30C80,30 86,34 86,46C86,58 80,68 73,68C66,68 60,58 60,46Z';
    g += pane(c, head, G.skin, 2.8) + circ(67.5, 48, 1.8, L) + circ(78.5, 48, 1.8, L) + path('M70,59Q73,61 76,59M73,50V55', 'none', L, 1.4);
    if (rank === 'K') {
      g += pane(c, 'M58,38L56,18L65,27L73,14L81,27L90,18L88,38Z', G.amber, 2.8) + circ(65, 31, 2.4, G.ruby, L, 1) + circ(81, 31, 2.4, G.ruby, L, 1) + circ(73, 28, 2.6, G.emerald, L, 1);
      g += pane(c, 'M62,58C62,72 68,82 73,84C78,82 84,72 84,58C80,66 77,68 73,68C69,68 66,66 62,58Z', '#6b4a2a', 2.4);
      g += line(124, 30, 124, 119, L, 5) + line(124, 30, 124, 119, G.amber, 2.2) + pane(c, 'M124,18L131,28L124,38L117,28Z', G.ruby, 2.4);
    } else if (rank === 'Q') {
      g += pane(c, 'M56,52C52,30 62,22 73,22C84,22 94,30 90,52C92,68 98,80 104,92L84,76L62,76L42,92C48,80 54,68 56,52Z', G.cream, 2.8) + pane(c, head, G.skin, 2.8);
      g += circ(67.5, 48, 1.8, L) + circ(78.5, 48, 1.8, L) + path('M70,59Q73,61 76,59M73,50V55', 'none', L, 1.4);
      g += pane(c, 'M60,30L62,18L68,24L73,14L78,24L84,18L86,30Z', G.amber, 2.6);
      g += line(124, 70, 124, 119, G.emerald, 3) + ring(124, 62, 5, 8, (x, y, a) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${a})">${path(leafD(10, 4), G.cream, L, 2)}</g>`) + circ(124, 62, 3.4, G.amber, L, 1.6);
    } else {
      g += pane(c, 'M58,44C56,26 66,20 76,22C90,22 96,34 88,44Z', G.emerald, 2.8) + pane(c, 'M82,26C100,6 122,6 128,18C118,14 108,20 94,34Z', G.amber, 2.4) + path('M60,64C56,78 50,86 46,94M86,64C90,78 96,86 100,94', 'none', '#6b4a2a', 5) + path('M60,64C56,78 50,86 46,94M86,64C90,78 96,86 100,94', 'none', L, 1.2, 'opacity=".5"');
      g += line(22, 119, 30, 36, L, 5) + line(22, 119, 30, 36, '#b0b0c0', 2.2) + pane(c, 'M30,24L24,40H36Z', G.cream, 2.4);
    }
    return g;
  },

  divider(c, s, P) {
    const L = c.pal.lead, G = glass(c);
    return line(P.x + 3, 175, P.x + P.w - 3, 175, L, 3.2) + circ(125, 175, 15, G.cream, L, 3) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
  },

  ace(c, s) {
    const G = glass(c), L = c.pal.lead;
    let g = '';
    const cols = [G.ruby, G.amber, G.cobalt, G.emerald];
    for (let i = 0; i < 16; i++) g += path(ringSeg(125, 175, 66, 90, i * 22.5, (i + 1) * 22.5), cols[i % 4], L, 2.4);
    for (let i = 0; i < 8; i++) g += path(ringSeg(125, 175, 56, 66, i * 45, (i + 1) * 45), i % 2 ? G.violet : G.cream, L, 2.4);
    g += circ(125, 175, 56, G.cream, L, 3);
    g += grp(this.suit(c, s, { big: true }), 'translate(125 175) scale(1.02)');
    return g;
  },

  back(c) {
    const G = glass(c), L = c.pal.lead;
    let g = rect(0, 0, W, H, L);
    const cols = [G.cobalt, G.ruby, G.emerald, G.amber, G.violet];
    // fondo de cristales azules en arco
    g += rect(10, 10, 230, 330, G.cobalt, L, 3);
    const lat = c.pat(22, 22, `<path d="M11,0L22,11L11,22L0,11Z" fill="none" stroke="${L}" stroke-width="2.2"/>`);
    g += rect(10, 10, 230, 330, lat);
    if (c.x) g += rect(10, 10, 230, 330, c.rg([[0, '#9fd0ff', 0.7], [1, '#9fd0ff', 0]], 0.5, 0.5, 0.55));
    // rosetón (la rueda exterior gira en la exótica)
    let outer = '';
    for (let i = 0; i < 24; i++) outer += path(ringSeg(0, 0, 70, 98, i * 15, (i + 1) * 15), cols[i % 5], L, 2.4);
    for (let i = 0; i < 12; i++) outer += path(ringSeg(0, 0, 46, 70, i * 30, (i + 1) * 30), cols[(i * 2 + 1) % 5], L, 2.4);
    g += `<g transform="translate(125 175)">${c.x ? fx.spin(c, outer, { dur: 70 }) : outer}</g>`;
    let inner = '';
    for (let i = 0; i < 8; i++) inner += `<g transform="rotate(${i * 45})">${path(leafD(36, 11), i % 2 ? G.cream : G.amber, L, 2.4)}</g>`;
    g += at(125, 175, circ(0, 0, 46, G.violet, L, 3) + inner + circ(0, 0, 12, G.ruby, L, 3) + circ(0, 0, 5, G.cream, L, 2));
    for (const [x, y] of [[40, 40], [210, 40], [40, 310], [210, 310]]) {
      let q = ''; for (let i = 0; i < 4; i++) q += `<g transform="rotate(${i * 90})">${path('M0,0C-9,-4 -9,-16 0,-18C9,-16 9,-4 0,0Z', cols[(i + 1) % 5], L, 2)}</g>`;
      g += at(x, y, circ(0, 0, 20, G.cream, L, 3) + q + circ(0, 0, 3, G.amber, L, 1.6));
    }
    g += rect(10, 10, 230, 330, 'none', L, 4);
    return g;
  },

  fx(c, kind) {
    const gold = '#fff0a8';
    if (kind === 'back') return fx.sheen(c, { color: gold, op: 0.55, w: 70, blend: 'screen' }) + fx.sparkles(c, { n: 14, color: '#fff', size: 5, area: [20, 20, 230, 330] }) + fx.aura(c, { color: '#ffd45a' });
    return fx.sheen(c, { color: gold, op: 0.5, w: 80, blend: 'screen' }) + fx.holo(c, { op: 0.22, blend: 'soft-light', hues: ['#ff4a5e', '#ffc531', '#3d74ff', '#25f09a', '#ff4a5e'] }) + fx.drift(c, { n: 10, color: '#fff2b0', r: 1.6, dy: -50, dur: 4.5 }) + fx.aura(c, { color: '#ffd45a', w: 4 });
  },
};
