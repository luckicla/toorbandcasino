// Oro Déco — abanicos dorados, simetría y lujo de salón de los años veinte.
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, SUIT_KEY, FLAT, RED, fx, leafD, starD, ring, ringSeg, f1, rad, rng, FONT_SERIF } from './kit.js';

const gold = (c, o = 1) => c.lg(c.x ? [[0, '#fff2a8'], [0.35, '#ffd24a'], [0.65, '#e8a21a'], [1, '#fff2a8']] : [[0, '#f6e08a'], [0.5, '#c8921e'], [1, '#8a5e12']], 0, 0, 1, 1);
// abanico: n radios desde (0,0) hacia arriba
const fan = (c, n, r, col, w = 1) => { let g = ''; for (let i = 0; i <= n; i++) { const a = rad(-90 - 80 + (160 * i) / n); g += line(0, 0, Math.cos(a) * r, Math.sin(a) * r, col, w); } return g; };

export default {
  id: 'deco',
  pal: (x) => x
    ? { bg: '#ffd24a', red: '#b0102c', blk: '#0a0a10', ruby: '#d9304a', ivory: '#fff6dc', gold: '#0a0a10', panel: '#f6c640', line: '#0a0a10', dark: '#0a0a10', hi: '#fff2a8' }
    : { bg: '#0b0b10', red: '#ff5470', blk: '#f2cf72', ruby: '#d1304a', ivory: '#f3ead2', gold: '#d2a43a', panel: '#10101a', line: '#d2a43a', dark: '#0b0b10', hi: '#f6e08a' },

  face(c) {
    const P = c.pal;
    let g;
    if (c.x) {
      // oro líquido: bandas fluidas que se desplazan
      g = rect(0, 0, W, H, c.lg([[0, '#fff2a8'], [0.3, '#f2b92a'], [0.55, '#ffe27a'], [0.8, '#d08a14'], [1, '#fff2a8']], 0, 0, 1, 1));
      const cls = c.anim('from{transform:translate(-40px,-30px)}to{transform:translate(40px,30px)}', { dur: 7 });
      g += `<g filter="url(#${c.blur(14)})" opacity=".8"><ellipse class="${cls}" cx="60" cy="90" rx="90" ry="40" fill="#fff8d0"/><ellipse class="${cls}" cx="190" cy="270" rx="90" ry="46" fill="#fff0a0" style="animation-direction:alternate-reverse"/><ellipse cx="170" cy="150" rx="40" ry="90" fill="#b87812" opacity=".6"/></g>`;
    } else g = rect(0, 0, W, H, P.bg) + rect(0, 0, W, H, c.lg([[0, '#1a1a26'], [1, '#07070b']], 0, 0, 0, 1));
    // abanicos de esquinas
    for (const [x, y, rot] of [[6, 6, 135], [244, 6, 225], [6, 344, 45], [244, 344, 315]]) g += `<g transform="translate(${x} ${y}) rotate(${rot - 90})" opacity="${c.x ? 0.9 : 1}">${fan(c, 8, 48, P.gold, 1)}${circ(0, 0, 14, 'none', P.gold, 1.2)}${circ(0, 0, 26, 'none', P.gold, 0.8)}${circ(0, 0, 38, 'none', P.gold, 0.8)}</g>`;
    g += rect(8, 8, 234, 334, 'none', gold(c), 2.2) + rect(13, 13, 224, 324, 'none', P.gold, 0.8);
    // cenefa escalonada
    for (let i = 0; i < 9; i++) { g += rect(68 + i * 12.6, 14, 6, 4, P.gold) + rect(68 + i * 12.6, 332, 6, 4, P.gold); }
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, key = SUIT_KEY[s], pts = FLAT[key], rd = RED(s);
    const base = rd ? (c.x ? '#c01430' : P.ruby) : (c.x ? '#0a0a10' : gold(c));
    const lite = rd ? (c.x ? '#ff5a74' : '#f0607a') : (c.x ? '#4a4a5a' : '#fff0b0');
    const edge = c.x ? P.dark : (rd ? P.hi : '#7a5410');
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join('') + 'Z';
    let g = path(d, base, edge, o.small ? 6 : 3);
    if (!o.small) {
      // facetas: mitad izquierda clara + línea central
      const cid = c.clipPath(d);
      g += `<g clip-path="url(#${cid})">` + path('M-60,-60H0L-8,0L0,60H-60Z', lite, 'none', 0, 'opacity=".55"') + path('M60,-60V60H20L28,0L20,-60Z', '#000', 'none', 0, 'opacity=".18"') + '</g>';
      g += path('M0,-40V40', 'none', edge, 1.2, 'opacity=".7"') + path(d, 'none', edge, 1, 'transform="scale(.78)" opacity=".7"');
    }
    return g;
  },
  index(c, rank, s) {
    const P = c.pal, col = RED(s) ? P.red : P.blk;
    return text(24, 51, rank, rank === '10' ? 28 : 34, col, { font: FONT_SERIF, w: 800, ls: rank === '10' ? -2 : 0 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal, x0 = Q.x, y0 = Q.y, x1 = Q.x + Q.w, y1 = Q.y + Q.h, k = 14;
    const oct = `M${x0 + k},${y0}H${x1 - k}L${x1},${y0 + k}V${y1 - k}L${x1 - k},${y1}H${x0 + k}L${x0},${y1 - k}V${y0 + k}Z`;
    return path(oct, c.x ? '#10101a' : '#15151f', gold(c), 2.2) + path(oct, 'none', P.gold, 0.8, 'transform="translate(73 119) scale(.94) translate(-73 -119) translate(' + (x0 - 0) + ' ' + (y0 - 0) + ')" opacity="0"') + rect(x0 + 5, y0 + 5, Q.w - 10, Q.h - 10, 'none', c.x ? '#ffd24a' : P.gold, 0.7);
  },
  court(c, rank, s) {
    const P = c.pal, G = gold(c), ivory = '#f6ecd2', col = RED(s) ? '#d1304a' : '#2a3a6a', dk = '#0a0a10';
    let g = '';
    // sol abanicado detrás
    g += `<g transform="translate(73 100)">${fan(c, 14, 70, c.x ? '#ffd24a' : '#9a7218', 1.2)}</g>` + path('M3,100A70,70 0 0 1 143,100', 'none', P.gold, 1.4);
    g += circ(73, 100, 54, 'none', P.gold, 0.8);
    // torso geométrico
    g += polyg([[18, 119], [28, 92], [58, 80], [88, 80], [118, 92], [128, 119]], col, G, 2) + path('M58,80L73,112L88,80', ivory, G, 1.4) + polyg([[34, 119], [40, 98], [50, 94], [46, 119]], '#000', 'none', 0, 'opacity=".25"') + path('M73,112V119M44,100L50,119M102,100L96,119', 'none', G, 1.2);
    g += ring(73, 96, 7, 14, () => '') + path('M60,84Q73,100 86,84', 'none', G, 1.6);
    // cabeza
    g += path('M62,46C62,34 66,30 73,30C80,30 84,34 84,46C84,58 79,68 73,68C67,68 62,58 62,46Z', ivory, G, 1.6) + path('M66,47H71M75,47H80', 'none', dk, 1.6) + path('M70,59H76', 'none', '#b0102c', 2);
    if (rank === 'K') {
      g += polyg([[58, 36], [58, 24], [64, 24], [64, 14], [70, 14], [70, 6], [76, 6], [76, 14], [82, 14], [82, 24], [88, 24], [88, 36]], G, dk, 1.4) + circ(73, 20, 2.6, '#b0102c', dk, 0.8);
      g += path('M64,60L73,76L82,60', dk, 'none', 0) + line(122, 119, 122, 52, G, 3) + polyg([[122, 40], [128, 52], [116, 52]], G, dk, 1);
    } else if (rank === 'Q') {
      g += `<g transform="translate(73 38)">${fan(c, 6, 30, dk, 0)}${path('M-30,-2A30,30 0 0 1 30,-2L24,6L-24,6Z', G, dk, 1.4)}${path('M-20,0L0,-26L20,0', 'none', dk, 1.2)}${circ(0, -10, 3, '#b0102c', dk, 0.8)}</g>`;
      g += ring(73, 96, 1, 1, () => '') + path('M60,84C60,100 70,112 73,119C76,112 86,100 86,84', 'none', ivory, 2.4) + ring(73, 100, 5, 0, () => '');
      for (let i = 0; i < 5; i++) g += circ(62 + i * 5.5, 88 + Math.sin(i * 0.9) * 6 + 6, 2, ivory, dk, 0.5);
    } else {
      g += polyg([[56, 36], [60, 22], [86, 22], [90, 36]], dk, G, 1.4) + path('M52,38H94', 'none', G, 3) + path('M60,30H86', 'none', '#b0102c', 2.4);
      g += path('M64,76L73,84L82,76L82,86L73,92L64,86Z', '#b0102c', dk, 1) + line(26, 119, 26, 40, G, 3) + circ(26, 36, 5, 'none', G, 2.2);
    }
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal, G = gold(c);
    return line(Q.x + 3, 175, Q.x + 52, 175, G, 1.6) + line(Q.x + Q.w - 52, 175, Q.x + Q.w - 3, 175, G, 1.6) + polyg([[125, 158], [142, 175], [125, 192], [108, 175]], c.x ? '#10101a' : '#15151f', G, 2) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.19)');
  },

  ace(c, s) {
    const P = c.pal, G = gold(c);
    let g = `<g transform="translate(125 175)">${fan(c, 36, 96, P.gold, 0.8)}${path('M-96,0A96,96 0 0 1 96,0', 'none', G, 0)}</g><g transform="translate(125 175) rotate(180)">${fan(c, 36, 96, P.gold, 0.8)}</g>`;
    g += circ(125, 175, 98, 'none', G, 2) + circ(125, 175, 66, c.x ? '#fff6dc' : '#12121c', G, 2.4) + circ(125, 175, 60, 'none', P.gold, 0.8);
    g += grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(.74)');
    return g;
  },

  back(c) {
    const P = c.pal, G = gold(c);
    let g = this.face(c, 'S', 'A');
    g += rect(24, 24, 202, 302, 'none', G, 1.2);
    // escamas de abanico (Déco) en toda la carta
    const sc = c.pat(30, 30, `<path d="M0,30A15,15 0 0 1 30,30M-15,15A15,15 0 0 1 15,15M15,15A15,15 0 0 1 45,15M0,30A15,15 0 0 0 30,30" fill="none" stroke="${P.gold}" stroke-width=".9"/><path d="M5,30A10,10 0 0 1 25,30" fill="none" stroke="${P.gold}" stroke-width=".6"/>`);
    g += rect(24, 24, 202, 302, sc, 'none', 0, 'opacity=".9"');
    g += circ(125, 175, 70, c.x ? '#10101a' : '#0b0b10', G, 2.6);
    let sun = ''; for (let i = 0; i < 24; i++) sun += `<g transform="rotate(${i * 15})">${polyg([[-3, -34], [0, -64], [3, -34]], i % 2 ? G : P.gold, 'none', 0)}</g>`;
    g += `<g transform="translate(125 175)">${c.x ? fx.spin(c, sun, { dur: 50 }) : sun}</g>`;
    g += circ(125, 175, 32, 'none', G, 2) + polyg([[125, 150], [150, 175], [125, 200], [100, 175]], G, c.x ? '#0a0a10' : '#0b0b10', 1.4) + polyg([[125, 160], [140, 175], [125, 190], [110, 175]], c.x ? '#0a0a10' : '#0b0b10', 'none', 0) + circ(125, 175, 5, G);
    for (const y of [48, 302]) g += polyg([[125, y - 14], [140, y], [125, y + 14], [110, y]], 'none', G, 1.6) + circ(125, y, 3, G);
    return g;
  },

  fx(c, kind) {
    return fx.sheen(c, { color: '#ffffff', op: 0.75, w: 50, dur: 3.2, blend: 'overlay' }) + fx.sparkles(c, { n: 14, color: '#fff', size: 6, dur: 1.8, area: [10, 10, 240, 340] }) + fx.aura(c, { color: '#fff2a8', w: 5 });
  },
};
