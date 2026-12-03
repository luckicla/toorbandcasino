// Lirio Nouveau — art nouveau: líneas de látigo, halos florales y damas de cabello infinito.
import { W, H, path, circ, ell, rect, line, grp, at, text, shapeOf, SUIT_KEY, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SERIF } from './kit.js';

const lily = (c, x, y, sc, rot, col, edge) => {
  let p = '';
  for (const a of [-50, 0, 50]) p += `<g transform="rotate(${a})">${path('M0,0C8,-8 8,-22 0,-34C-8,-22 -8,-8 0,0Z', col, edge, 1)}</g>`;
  p += path('M0,0V6', 'none', edge, 1.4);
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot}) scale(${sc})">${p}</g>`;
};
// zarcillo de látigo
const whip = (x, y, flip = 1, col, w = 1.6) => path(`M${x},${y}C${x + 18 * flip},${y - 6} ${x + 26 * flip},${y + 14} ${x + 12 * flip},${y + 18}C${x + 4 * flip},${y + 20} ${x + 2 * flip},${y + 10} ${x + 9 * flip},${y + 9}`, 'none', col, w);

export default {
  id: 'nouveau',
  pal: (x) => x
    ? { bg: '#0e2a30', ink: '#0a1c20', red: '#ff6ab8', blk: '#4af0d8', rose: '#ff5fb0', teal: '#1ae0c8', gold: '#ffd24a', olive: '#7ad86a', cream: '#e8fff2', violet: '#7a4aff', panel: '#102f35', line: '#ffd24a' }
    : { bg: '#ece3c4', ink: '#34401f', red: '#a8335a', blk: '#2a5a4a', rose: '#c0577a', teal: '#2f7a73', gold: '#c79a3a', olive: '#6f7f3a', cream: '#f4ecd0', violet: '#6a4a7a', panel: '#f3ebcf', line: '#34401f' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.x ? c.lg([[0, '#0b2b2a'], [0.5, '#12384a'], [1, '#26124a']], 0, 0, 1, 1) : c.lg([[0, '#f3ecd0'], [1, '#e2d6a8']], 0, 0, 0, 1));
    g += c.grain(W, H, 0.25, 0.7, c.x ? '0.1 0.3 0.3' : '0.3 0.28 0.12');
    // arco ojival decorativo con látigos
    const arch = 'M24,330V110C24,50 70,20 125,16C180,20 226,50 226,110V330Z';
    g += path(arch, c.x ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.35)', P.ink, 2) + path('M30,326V112C30,58 74,28 125,24C176,28 220,58 220,112V326Z', 'none', P.gold, 1);
    g += rect(5, 5, 240, 340, 'none', P.ink, 3) + rect(9, 9, 232, 332, 'none', P.gold, 0.9);
    for (const [x, y, f, ry] of [[12, 12, 1, 1], [238, 12, -1, 1], [12, 338, 1, -1], [238, 338, -1, -1]]) g += `<g transform="translate(${x} ${y}) scale(${f} ${ry})">${whip(2, 2, 1, P.olive, 2) + lily(c, 14, 20, 0.4, 135, P.rose, P.ink)}</g>`;
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, d = shapeOf(s), key = SUIT_KEY[s];
    const grad = RED(s) ? c.lg([[0, P.rose], [0.6, P.red], [1, P.gold]], 0, 0, 1, 1) : c.lg([[0, P.teal], [0.6, P.blk], [1, P.olive]], 0, 0, 1, 1);
    let g = path(d, grad, P.ink, o.small ? 5 : 3);
    if (!o.small) {
      g += path(d, 'none', P.cream, 1.2, 'transform="scale(.8)" opacity=".7"');
      g += path('M-26,-14C-24,-26 -14,-32 -6,-30', 'none', '#fff', 3, 'opacity=".6"') + path('M0,-18C6,-4 8,14 0,32', 'none', P.ink, 1.2, 'opacity=".5"');
      g += whip(-4, 36, 1, P.ink, 2.2) + path('M20,-30C30,-36 36,-30 34,-22', 'none', P.ink, 0);
    }
    return g;
  },
  index(c, rank, s) {
    const P = c.pal;
    return text(24, 51, rank, rank === '10' ? 28 : 34, RED(s) ? P.red : P.blk, { font: FONT_SERIF, w: 800, ls: rank === '10' ? -2 : 0, halo: c.x ? '#0e2a30' : '#f3ecd0', haloW: 3 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    const arch = `M${Q.x},${Q.y + Q.h}V${Q.y + 50}C${Q.x},${Q.y + 14} ${Q.x + 36},${Q.y} ${Q.x + Q.w / 2},${Q.y}C${Q.x + Q.w - 36},${Q.y} ${Q.x + Q.w},${Q.y + 14} ${Q.x + Q.w},${Q.y + 50}V${Q.y + Q.h}Z`;
    return path(arch, RED(s) ? (c.x ? '#3a1038' : '#e9c7bf') : (c.x ? '#0d3a3a' : '#cfdcc0'), P.ink, 2.2) + path(arch, 'none', P.gold, 1, 'transform="translate(0 0)" opacity="0"') + rect(Q.x + 4, Q.y + 20, Q.w - 8, Q.h - 24, 'none', P.gold, 0.7, 'opacity=".7"');
  },
  court(c, rank, s) {
    const P = c.pal, k = P.ink, hair = rank === 'K' ? '#6a4a2a' : rank === 'Q' ? '#b9792a' : '#3a2a30';
    const robeA = RED(s) ? P.teal : P.red, robeB = RED(s) ? P.olive : P.violet;
    let g = '';
    // halo-mosaico
    g += circ(73, 48, 36, P.cream, P.ink, 1.6) + ring(73, 48, 24, 31, (x, y, a) => circ(x, y, 3, a % 48 ? P.rose : P.gold, k, 0.6)) + circ(73, 48, 26, 'none', P.gold, 1);
    // cabello largo en látigo
    g += path('M58,40C40,50 36,80 28,100C24,110 30,119 36,119C38,100 46,84 56,70Z', hair, k, 1.4) + path('M88,40C106,50 110,80 118,100C122,110 116,119 110,119C108,100 100,84 90,70Z', hair, k, 1.4);
    g += path('M44,86C34,90 30,104 40,108M102,86C112,90 116,104 106,108', 'none', hair, 3);
    // túnica con curvas
    const body = 'M30,119C34,100 46,86 62,80L84,80C100,86 112,100 116,119Z';
    g += path(body, robeA, k, 1.8) + path('M62,80L73,102L84,80', P.cream, k, 1.4) + path('M73,102C66,108 60,112 54,119M73,102C80,108 86,112 92,119M46,96C58,102 66,112 66,119M100,96C88,102 80,112 80,119', 'none', robeB, 1.8) + path('M40,108C56,100 90,100 106,108', 'none', P.gold, 1.6);
    // rostro
    const head = 'M61,46C61,34 66,29 73,29C80,29 85,34 85,46C85,58 80,67 73,67C66,67 61,58 61,46Z';
    g += path('M67,64L67,80L79,80L79,64Z', '#f1d6b8', k, 1) + path(head, '#f4dcc0', k, 1.4) + path('M66,47Q68.5,45 71,47M75,47Q77.5,45 80,47', 'none', k, 1.2) + path('M71,58Q73,60 75,58', 'none', P.red, 1.6);
    g += path('M61,42C64,32 80,30 85,42C82,36 76,34 73,34C68,34 64,36 61,42Z', hair, 'none', 0);
    if (rank === 'K') {
      g += path('M58,34L56,14L65,24L73,8L81,24L90,14L88,34Z', P.gold, k, 1.4) + lily(c, 73, 40, 0.0001, 0, 'none', 'none');
      g += path('M63,60C64,72 70,78 73,78C76,78 82,72 83,60C80,66 77,68 73,68C69,68 66,66 63,60Z', hair, k, 1.2);
      g += lily(c, 124, 84, 0.9, 8, P.cream, k) + line(124, 90, 124, 119, P.olive, 2.4);
    } else if (rank === 'Q') {
      g += path('M60,32C64,24 82,24 86,32', 'none', P.gold, 3) + circ(73, 24, 3.4, P.rose, k, 1) + lily(c, 50, 30, 0.45, -40, P.rose, k) + lily(c, 96, 30, 0.45, 40, P.rose, k);
      g += path('M104,100C120,92 128,76 120,62C112,70 110,86 104,100Z', P.olive, k, 1.2) + lily(c, 118, 60, 0.8, 0, P.cream, k);
    } else {
      g += path('M58,36C56,22 66,16 76,18C90,18 94,28 90,38C84,28 70,26 58,36Z', P.olive, k, 1.4) + path('M90,28C104,14 118,20 120,32C112,26 100,30 94,38Z', P.rose, k, 1.2) + path('M104,26C106,18 114,18 116,24', 'none', k, 0.8);
      g += path('M26,66C30,56 40,54 44,62C40,70 30,72 26,66Z', P.gold, k, 1.2) + path('M44,62C52,58 56,66 50,72M26,66C20,60 16,66 22,72', P.violet, k, 1);
    }
    g += whip(14, 112, 1, P.olive, 2) + `<g transform="translate(146 0) scale(-1 1)">${whip(14, 112, 1, P.olive, 2)}</g>`;
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return path('M55,175C90,168 100,182 125,175C150,168 160,182 195,175', 'none', P.ink, 1.6) + circ(125, 175, 15, P.panel, P.ink, 1.8) + circ(125, 175, 12, 'none', P.gold, 0.8) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
  },

  ace(c, s) {
    const P = c.pal;
    let g = circ(125, 175, 90, P.cream, P.ink, 2, `opacity="${c.x ? 0.12 : 0.7}"`) + circ(125, 175, 90, 'none', P.ink, 2) + circ(125, 175, 84, 'none', P.gold, 1);
    g += ring(125, 175, 16, 74, (x, y, a, i) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${a + 180})">${path(leafD(14, 4.6), i % 2 ? P.olive : P.teal, P.ink, 1)}</g>`);
    g += ring(125, 175, 8, 96, (x, y, a, i) => lily(c, x, y, 0.5, a, P.rose, P.ink));
    g += grp(this.suit(c, s, { big: true }), 'translate(125 175) scale(.86)');
    return g;
  },

  back(c) {
    const P = c.pal;
    let g = this.face(c, 'S', 'A');
    g += rect(30, 30, 190, 290, 'none');
    // composición simétrica: lirio central + látigos
    const cx = 125, cy = 175;
    g += circ(cx, cy, 70, c.x ? 'rgba(255,255,255,.08)' : P.cream, P.ink, 2.2) + circ(cx, cy, 62, 'none', P.gold, 1.2);
    const petals = (n, L, w, cols) => { let p = ''; for (let i = 0; i < n; i++) p += `<g transform="rotate(${(i * 360) / n})">${path(leafD(L, w), cols[i % cols.length], P.ink, 1.4)}</g>`; return p; };
    const bloom = petals(12, 58, 11, [P.rose, P.red]) + petals(8, 40, 9, [P.cream, P.gold]) + petals(6, 22, 6, [P.teal, P.olive]) + circ(0, 0, 6, P.gold, P.ink, 1.4);
    g += `<g transform="translate(${cx} ${cy})">${c.x ? fx.spin(c, bloom, { dur: 80 }) : bloom}</g>`;
    for (const [fx0, fy0, f, ry] of [[1, 1, 1, 1], [-1, 1, -1, 1], [1, -1, 1, -1], [-1, -1, -1, -1]]) {
      const x = cx + fx0 * 80, y = cy + fy0 * 124;
      g += `<g transform="translate(${x} ${y}) scale(${f} ${ry})">${whip(0, 0, -1, P.olive, 2.2)}${path('M0,0C-14,10 -30,6 -40,-6C-48,-16 -60,-14 -62,-6', 'none', P.olive, 2.2)}${lily(c, -10, -4, 0.55, -20, P.rose, P.ink)}</g>`;
    }
    g += lily(c, cx, 62, 0.7, 0, P.cream, P.ink) + lily(c, cx, 288, 0.7, 180, P.cream, P.ink);
    return g;
  },

  fx(c, kind) {
    return fx.holo(c, { op: 0.5, dur: 5, blend: 'soft-light', hues: ['#00ffd0', '#2a6aff', '#b04aff', '#ffd24a', '#00ffd0'] }) + fx.sheen(c, { color: '#baffee', op: 0.45, w: 70, blend: 'screen', dur: 4.2 }) + fx.aura(c, { color: '#3affd8', w: 5 }) + fx.sparkles(c, { n: 8, color: '#fff7c0', size: 4, area: [12, 12, 238, 338] });
  },
};
