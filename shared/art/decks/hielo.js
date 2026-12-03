// Cristal de Escarcha — facetas de hielo, copos fractales y reyes de nieve eterna.
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, SUIT_KEY, FLAT, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SERIF } from './kit.js';

// copo de nieve de 6 brazos con ramas, radio r, centrado
const flake = (r, col, w = 1.6, depth = 2) => {
  const arm = (L, d) => { let s = line(0, 0, 0, -L, col, w * (d === 2 ? 1 : 0.7)); if (d > 0) for (const t of [0.4, 0.68]) for (const sd of [-1, 1]) s += `<g transform="translate(0 ${-L * t}) rotate(${sd * 55}) scale(${0.45})">${arm(L * 0.9, d - 1)}</g>`; return s; };
  let g = ''; for (let i = 0; i < 6; i++) g += `<g transform="rotate(${i * 60})">${arm(r, depth)}</g>`;
  return g;
};
const SHADES_B = ['#d2e8fa', '#8ec0ec', '#eaf5ff', '#5a9ad8', '#aed2f4', '#78b0e4'];
const SHADES_R = ['#ffd6e4', '#f09ab8', '#ffeef4', '#d85a8a', '#fabcd2', '#e880a8'];

export default {
  id: 'hielo',
  pal: (x) => x
    ? { bg: '#dff4ff', ink: '#0a2a6a', red: '#c01a5a', blk: '#0a3a9a', line: '#0a3a9a', panel: '#eaf8ff', deep: '#0a2a6a', hi: '#ffffff' }
    : { bg: '#e2f2fb', ink: '#17376e', red: '#b02a58', blk: '#17408a', line: '#4a7ab8', panel: '#eaf6fc', deep: '#17376e', hi: '#ffffff' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.lg(c.x ? [[0, '#f4fcff'], [0.5, '#cdeaff'], [1, '#e8f4ff']] : [[0, '#f2fafe'], [0.55, '#cfe6f6'], [1, '#aacbe6']], 0, 0, 1, 1));
    // facetas grandes
    const R = rng(31), cols = ['#fff', '#8ab8e0', '#fff', '#bcdcf4'];
    for (let i = 0; i < 16; i++) { const x = R() * W, y = R() * H, s = 50 + R() * 90; g += polyg([[x, y], [x + s * (0.4 + R()), y + s * (R() - 0.2)], [x + s * (R() - 0.3), y + s * (0.6 + R() * 0.6)]], cols[i % 4], 'none', 0, `opacity="${f1(0.1 + R() * 0.18)}"`); }
    g += c.grain(W, H, 0.12, 0.9, '0.6 0.8 1');
    g += rect(7, 7, 236, 336, 'none', '#fff', 3.4, 'opacity=".95"') + rect(7, 7, 236, 336, 'none', P.line, 1) + rect(12, 12, 226, 326, 'none', P.line, 0.5, 'opacity=".6"');
    for (const [x, y] of [[20, 336], [230, 336], [230, 14]]) g += `<g transform="translate(${x} ${y})" opacity=".55">${flake(8, P.line, 1, 1)}</g>`;
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, key = SUIT_KEY[s], d = shapeOf(s), sh = RED(s) ? SHADES_R : SHADES_B, edge = RED(s) ? '#8a1a48' : '#17408a';
    let g = path(d, sh[1], 'none', 0);
    if (!o.small) {
      const pts = FLAT[key], cid = c.clipPath(d);
      let f = '';
      pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; f += polyg([[0, 2], [p[0] * 1.5, p[1] * 1.5], [q[0] * 1.5, q[1] * 1.5]], sh[i % sh.length], 'none', 0, `opacity="${f1(0.55 + (i % 3) * 0.15)}"`); });
      g += `<g clip-path="url(#${cid})">${f}${path('M-60,-60H-4L-18,60H-60Z', '#fff', 'none', 0, 'opacity=".28"')}</g>`;
      g += pts.map((p) => line(0, 2, p[0] * 0.96, p[1] * 0.96, '#fff', 0.8, 'opacity=".7"')).join('');
    }
    g += path(d, 'none', edge, o.small ? 5.5 : 2.6);
    if (!o.small) g += path('M-26,-16Q-20,-28 -8,-32', 'none', '#fff', 2.8, 'opacity=".9"') + path(d, 'none', '#fff', 1, 'transform="scale(.86)" opacity=".6"');
    return g;
  },
  index(c, rank, s) {
    const P = c.pal;
    return text(24, 51, rank, rank === '10' ? 28 : 34, RED(s) ? P.red : P.blk, { font: FONT_SERIF, w: 800, ls: rank === '10' ? -2 : 0, halo: '#fff', haloW: 3.4 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    let g = rect(Q.x, Q.y, Q.w, Q.h, c.lg([[0, '#f6fcff'], [1, '#bcdcf2']], 0, 0, 1, 1), P.deep, 1.6) + rect(Q.x + 3, Q.y + 3, Q.w - 6, Q.h - 6, 'none', '#fff', 1.6) + rect(Q.x + 6, Q.y + 6, Q.w - 12, Q.h - 12, 'none', P.line, 0.5);
    g += `<g transform="translate(125 116)" opacity=".25">${flake(52, P.line, 1.2, 2)}</g><g transform="translate(125 234)" opacity=".25">${flake(52, P.line, 1.2, 2)}</g>`;
    return g;
  },
  court(c, rank, s) {
    const P = c.pal, k = P.deep, rd = RED(s), sh = rd ? SHADES_R : SHADES_B, skin = '#f6e4e4';
    let g = '';
    const body = 'M12,119L20,94Q40,82 60,80L86,80Q106,82 126,94L134,119Z';
    g += path(body, sh[3], k, 1.6);
    [[[12, 119], [20, 94], [46, 119]], [[20, 94], [60, 80], [46, 119]], [[60, 80], [73, 119], [46, 119]], [[60, 80], [86, 80], [73, 119]], [[86, 80], [100, 119], [73, 119]], [[86, 80], [126, 94], [100, 119]], [[126, 94], [134, 119], [100, 119]]].forEach((t, i) => { g += polyg(t, sh[i % 6], k, 0.6, `opacity=".9"`); });
    // cuello de piel (arcos)
    g += path('M46,86Q54,76 62,84Q70,74 78,84Q86,76 94,86L92,96Q73,106 54,96Z', '#fff', k, 1.2) + path('M54,90Q73,100 92,90', 'none', P.line, 0.8, 'opacity=".6"');
    const head = 'M60,46C60,34 66,29 73,29C80,29 86,34 86,46C86,58 80,68 73,68C66,68 60,58 60,46Z';
    g += path(head, skin, k, 1.6) + polyg([[60, 46], [73, 29], [66, 56]], '#fff', 'none', 0, 'opacity=".4"') + circ(67, 49, 1.8, '#2a6ac8') + circ(79, 49, 1.8, '#2a6ac8') + path('M70,58Q73,60 76,58', 'none', '#b04a6a', 1.4);
    if (rank === 'K') {
      g += polyg([[56, 38], [54, 10], [62, 26], [68, 0], [73, 22], [78, 0], [84, 26], [92, 10], [90, 38]], '#d8f0ff', k, 1.4) + polyg([[68, 0], [73, 22], [64, 24]], '#fff', 'none', 0, 'opacity=".7"') + circ(73, 30, 2.4, '#e07aa6', k, 0.8);
      g += polyg([[62, 58], [66, 64], [68, 56], [73, 82], [78, 56], [80, 64], [84, 58], [82, 70], [73, 90], [64, 70]], '#f4fbff', k, 1.2);
      g += line(122, 119, 122, 44, '#a8d4f0', 4) + line(122, 119, 122, 44, k, 0.8) + polyg([[122, 26], [130, 38], [122, 50], [114, 38]], '#e6f6ff', k, 1.4);
    } else if (rank === 'Q') {
      g += polyg([[54, 40], [58, 20], [66, 30], [73, 10], [80, 30], [88, 20], [92, 40]], '#f4fbff', k, 1.4) + `<g transform="translate(73 24) scale(.5)">${flake(10, '#4a8ad0', 2, 0)}</g>`;
      g += polyg([[58, 44], [50, 66], [44, 96], [40, 112], [54, 100], [56, 78], [62, 54]], '#c8b4f0', k, 1.2) + polyg([[88, 44], [96, 66], [102, 96], [106, 112], [92, 100], [90, 78], [84, 54]], '#c8b4f0', k, 1.2);
      g += polyg([[104, 100], [112, 84], [120, 100], [112, 112]], '#e6f6ff', k, 1.2) + `<g transform="translate(112 98) scale(.4)">${flake(10, '#4a8ad0', 2.6, 0)}</g>`;
    } else {
      g += polyg([[52, 42], [58, 20], [66, 8], [76, 0], [90, 42], [80, 34], [66, 32]], sh[3], k, 1.4) + polyg([[76, 0], [84, 14], [90, 42], [80, 34]], sh[1], 'none', 0, 'opacity=".6"') + circ(77, 0, 5, '#fff', k, 1.2);
      g += polyg([[48, 42], [98, 42], [96, 48], [50, 48]], '#fff', k, 1.2) + polyg([[40, 100], [50, 86], [56, 104]], '#fff', k, 1) + line(24, 119, 32, 54, '#a8d4f0', 4) + line(24, 119, 32, 54, k, 0.8) + `<g transform="translate(32 46)">${flake(9, '#2a6ac8', 1.6, 0)}</g>`;
    }
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + Q.w - 3, 175, P.deep, 1.2) + `<g transform="translate(125 175)">${polyg([[0, -17], [15, -8], [15, 8], [0, 17], [-15, 8], [-15, -8]], '#f4fbff', P.deep, 1.4)}</g>` + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.19)');
  },
  ace(c, s) {
    const P = c.pal;
    const fl = flake(88, P.line, 1.4, 2);
    let g = `<g transform="translate(125 175)" opacity=".55">${c.x ? fx.spin(c, fl, { dur: 90 }) : fl}</g>` + circ(125, 175, 58, '#f4fbff', P.deep, 2, 'opacity=".75"');
    g += grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(.82)');
    return g;
  },
  back(c) {
    const P = c.pal;
    let g = this.face(c);
    const cx = 125, cy = 175;
    for (const [r, op] of [[100, 0.5], [76, 0.7], [52, 0.9]]) g += polyg(Array.from({ length: 6 }, (_, i) => [cx + Math.cos(rad(i * 60 - 90)) * r, cy + Math.sin(rad(i * 60 - 90)) * r]), 'none', P.line, 1.4, `opacity="${op}"`);
    for (let i = 0; i < 6; i++) { const a = rad(i * 60 - 90), b = rad(i * 60 - 30); g += polyg([[cx, cy], [cx + Math.cos(a) * 100, cy + Math.sin(a) * 100], [cx + Math.cos(b) * 100, cy + Math.sin(b) * 100]], SHADES_B[i], 'none', 0, 'opacity=".45"'); }
    const big = flake(94, P.deep, 2.6, 2);
    g += `<g transform="translate(${cx} ${cy})">${c.x ? fx.spin(c, big, { dur: 70 }) : big}</g><g transform="translate(${cx} ${cy})">${flake(94, '#fff', 0.9, 2)}</g>`;
    g += polyg(Array.from({ length: 6 }, (_, i) => [cx + Math.cos(rad(i * 60)) * 16, cy + Math.sin(rad(i * 60)) * 16]), '#fff', P.deep, 2) + circ(cx, cy, 5, '#7ab8f0', P.deep, 1);
    return g;
  },
  fx(c, kind) {
    return fx.holo(c, { op: 0.38, dur: 5, blend: 'color', hues: ['#ff6ad8', '#6affff', '#fff06a', '#6aff8a', '#6a8aff', '#ff6ad8'] }) + fx.sheen(c, { color: '#fff', op: 0.9, w: 50, dur: 3, blend: 'overlay' }) + fx.drift(c, { n: 14, color: '#fff', r: 2.4, dy: 120, dx: -14, dur: 5, shape: 'star', op: 1, area: [10, 10, 240, 120] }) + fx.sparkles(c, { n: 14, color: '#fff', size: 6, dur: 1.8, area: [10, 10, 240, 340] }) + fx.aura(c, { color: '#7ad8ff', w: 5 });
  },
};
