// Autómata de Latón — engranajes, remaches y aviadores con gafas de cobre.
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, SUIT_KEY, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SERIF } from './kit.js';

// engranaje centrado: n dientes, radio exterior r, radio de raíz ri, agujero rh
const gearD = (n, r, ri, rh = 0) => {
  const pts = [], st = 360 / n;
  for (let i = 0; i < n; i++) { const a = i * st; for (const [da, rr] of [[-0.28, ri], [-0.17, r], [0.17, r], [0.28, ri]]) pts.push([Math.cos(rad(a + da * st - 90)) * rr, Math.sin(rad(a + da * st - 90)) * rr]); }
  return 'M' + pts.map((p) => `${f1(p[0])},${f1(p[1])}`).join('L') + 'Z' + (rh ? `M${rh},0A${rh},${rh} 0 1 0 ${-rh},0A${rh},${rh} 0 1 0 ${rh},0Z` : '');
};
const rivet = (x, y, r = 2.2, col = '#d8b060') => circ(x, y, r, col, '#2a1c12', 0.7) + circ(x - r * 0.3, y - r * 0.3, r * 0.35, '#fff', 'none', 0, 'opacity=".7"');

export default {
  id: 'steampunk',
  pal: (x) => x
    ? { bg: '#14110f', brass: '#ffd070', brass2: '#ffb030', copper: '#ff8a4a', iron: '#9ab8c8', leather: '#1a1210', paper: '#1c1814', ink: '#ffe0a0', red: '#ff9a5a', blk: '#8af0ff', aether: '#4af0ff', panel: '#1a1410', line: '#ffcf6a', dark: '#0a0806' }
    : { bg: '#b08a3a', brass: '#c9a24a', brass2: '#8a6420', copper: '#b4602e', iron: '#5a5a64', leather: '#2a1c12', paper: '#ecddb4', ink: '#2a1c12', red: '#9a3a1a', blk: '#2a1c12', aether: '#5ac8c0', panel: '#eadcb2', line: '#2a1c12', dark: '#2a1c12' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.x ? c.lg([[0, '#2a2018'], [1, '#0e0a08']], 0, 0, 1, 1) : c.lg([[0, '#e4c46a'], [0.5, '#b08a3a'], [1, '#7a5a1c']], 0, 0, 1, 1));
    g += c.grain(W, H, 0.3, 0.5, '0.2 0.12 0.05');
    // campo de pergamino con engranajes tenues
    g += rect(16, 16, 218, 318, P.paper, P.dark, 2.4);
    for (const [x, y, r, rot] of [[40, 300, 40, 0], [216, 40, 34, 10], [210, 306, 24, 5], [60, 52, 20, 0]]) g += `<g transform="translate(${x} ${y}) rotate(${rot})" opacity=".12">${path(gearD(Math.round(r / 3.2), r, r * 0.82, r * 0.3), P.dark)}</g>`;
    g += rect(19, 19, 212, 312, 'none', c.x ? P.brass : P.dark, 0.7);
    // marco latón + remaches
    g += rect(8, 8, 234, 334, 'none', c.x ? P.brass : '#e9d08a', 1.4) + rect(5, 5, 240, 340, 'none', P.dark, 2.4);
    for (let i = 0; i < 12; i++) { const x = 20 + i * 19; g += rivet(x, 11.5, 2) + rivet(x, 338.5, 2); }
    for (let i = 0; i < 16; i++) { const y = 28 + i * 19; g += rivet(11.5, y, 2) + rivet(238.5, y, 2); }
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, d = shapeOf(s), rd = RED(s);
    const base = rd ? c.lg([[0, c.x ? '#ffc08a' : '#d8844e'], [0.5, P.copper], [1, c.x ? '#c8501a' : '#6a2c10']], 0, 0, 1, 1) : c.lg(c.x ? [[0, '#e0f8ff'], [0.5, '#9ab8c8'], [1, '#4a6a7a']] : [[0, '#8a8a96'], [0.5, '#5a5a64'], [1, '#2a2a32']], 0, 0, 1, 1);
    let g = path(d, base, P.dark, o.small ? 5 : 3);
    if (!o.small) {
      g += path(d, 'none', '#fff', 1, 'transform="scale(.8)" opacity=".4"') + path('M-28,-12Q-22,-26 -8,-30', 'none', '#fff', 2.6, 'opacity=".5"');
      g += path(gearD(10, 11, 8.6, 3), c.x ? P.brass : '#c9a24a', P.dark, 1.2) + (c.x ? circ(0, 0, 2.4, P.aether) : '');
      for (const [x, y] of { heart: [[-28, -18], [28, -18], [0, 30]], spade: [[0, -34], [-30, 12], [30, 12]], diamond: [[0, -38], [-24, 0], [24, 0], [0, 38]], club: [[0, -34], [-22, 8], [22, 8], [0, 36]] }[SUIT_KEY[s]]) g += rivet(x, y, 2.2);
    }
    return g;
  },
  index(c, rank, s) {
    const P = c.pal;
    return text(24, 51, rank, rank === '10' ? 28 : 34, RED(s) ? P.red : P.blk, { font: FONT_SERIF, w: 800, ls: rank === '10' ? -2 : 0, halo: c.x ? '#14110f' : '#ecddb4', haloW: 3 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    let g = rect(Q.x, Q.y, Q.w, Q.h, P.leather, P.dark, 2.4) + rect(Q.x + 3, Q.y + 3, Q.w - 6, Q.h - 6, 'none', P.brass, 1.4);
    const gear = (x, y, r, rot, op) => `<g transform="translate(${x} ${y}) rotate(${rot})" opacity="${op}">${path(gearD(Math.round(r / 3.6), r, r * 0.84, r * 0.36), c.x ? P.brass2 : '#6a4a22', P.dark, 1)}</g>`;
    g += gear(58, 124, 44, 0, 0.55) + gear(190, 232, 44, 8, 0.55) + gear(206, 98, 26, 0, 0.5) + gear(40, 250, 26, 4, 0.5);
    for (const [x, y] of [[Q.x + 7, Q.y + 7], [Q.x + Q.w - 7, Q.y + 7], [Q.x + 7, Q.y + Q.h - 7], [Q.x + Q.w - 7, Q.y + Q.h - 7]]) g += rivet(x, y, 2.4);
    return g;
  },
  court(c, rank, s) {
    const P = c.pal, k = P.dark, coat = RED(s) ? '#8a3a22' : '#3a4a5a', br = P.brass, skin = '#e8c49a';
    let g = '';
    const body = 'M12,119L20,94Q40,82 60,80L86,80Q106,82 126,94L134,119Z';
    g += path(body, coat, k, 1.8) + path('M60,80L73,104L86,80L98,84L73,118L48,84Z', '#d8c8a0', k, 1.2);
    for (const y of [96, 104, 112]) g += rivet(66, y, 1.8) + rivet(80, y, 1.8);
    g += path('M20,94L34,119M126,94L112,119', 'none', br, 2.4) + `<g transform="translate(40 108)">${path(gearD(9, 9, 7, 2.6), br, k, 1)}</g>` + path('M66,66L66,80L80,80L80,66Z', skin, k, 1);
    const head = 'M60,46C60,34 66,29 73,29C80,29 86,34 86,46C86,58 80,68 73,68C66,68 60,58 60,46Z';
    g += path(head, skin, k, 1.6) + path('M70,58Q73,60 76,58', 'none', k, 1.4);
    const goggle = (x, y, r) => circ(x, y, r + 1.8, br, k, 1.4) + circ(x, y, r, c.x ? '#2affd8' : '#9ad8d8', k, 1) + circ(x - r * 0.3, y - r * 0.3, r * 0.3, '#fff', 'none', 0, 'opacity=".8"');
    if (rank === 'K') {
      g += path('M56,40C54,24 62,16 73,16C84,16 92,24 90,40Z', '#4a3a2a', k, 1.6) + path('M54,40H92', 'none', br, 3) + goggle(65, 33, 5) + goggle(81, 33, 5) + line(70, 33, 76, 33, k, 1.6);
      g += path('M62,56C60,68 66,74 73,74C80,74 86,68 84,56C80,62 77,62 73,62C69,62 66,62 62,56Z', '#5a3a1a', k, 1.2) + path('M62,58C54,56 50,62 52,68M84,58C92,56 96,62 94,68', 'none', '#5a3a1a', 3) + circ(79, 49, 6, 'none', br, 1.8) + path('M85,52L92,66', 'none', br, 1);
      g += `<g transform="translate(112 104)">${path(gearD(10, 12, 9.4, 3.4), br, k, 1.2)}</g>`;
    } else if (rank === 'Q') {
      g += path('M44,32C44,30 56,28 73,28C90,28 102,30 102,32L98,36H48Z', '#2a1c12', k, 1.4) + path('M58,30C58,10 64,4 73,4C82,4 88,10 88,30Z', '#2a1c12', k, 1.6) + path('M58,26H88', 'none', br, 3) + `<g transform="translate(73 16)">${path(gearD(8, 6, 4.6, 1.6), br, k, 0.8)}</g>`;
      g += path('M60,42C50,56 48,76 52,96M86,42C96,56 98,76 94,96', 'none', '#7a3a1a', 5) + goggle(54, 30, 4.4) + goggle(92, 30, 4.4) + circ(67, 49, 1.6, k) + circ(79, 49, 1.6, k);
      g += path('M52,84Q60,92 66,84Q73,94 80,84Q86,92 94,84', '#f4ecd2', k, 1);
    } else {
      g += path('M56,44C54,26 62,18 73,18C84,18 92,26 90,44C84,34 62,34 56,44Z', '#6a3a1a', k, 1.4) + path('M58,32L88,32', 'none', k, 3) + goggle(65, 32, 5.6) + goggle(81, 32, 5.6) + line(70.5, 32, 75.5, 32, k, 1.6);
      g += circ(67, 50, 1.6, k) + circ(79, 50, 1.6, k) + line(26, 119, 38, 52, '#7a7a86', 5) + line(26, 119, 38, 52, k, 1) + path('M30,52C28,42 38,38 44,44L38,52Z', '#9a9aa6', k, 1.2) + circ(36, 46, 2.4, k);
    }
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return rect(Q.x + 3, 171, Q.w - 6, 8, c.x ? P.brass2 : '#8a6a2a', P.dark, 1) + rivet(Q.x + 10, 175, 1.8) + rivet(Q.x + Q.w - 10, 175, 1.8) + `<g transform="translate(125 175)">${path(gearD(14, 19, 15.6, 8), P.brass, P.dark, 1.4)}</g>` + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.15)');
  },
  ace(c, s) {
    const P = c.pal;
    let g = `<g transform="translate(125 175)">${path(gearD(24, 98, 88, 70), c.x ? P.brass2 : '#9a7a34', P.dark, 2)}</g>`;
    g += `<g transform="translate(125 175)">${c.x ? fx.spin(c, path(gearD(24, 98, 88, 70), 'none', P.brass, 1.2), { dur: 50 }) : ''}</g>`;
    g += circ(125, 175, 70, P.paper, P.dark, 2.4) + circ(125, 175, 64, 'none', P.brass, 1.2);
    for (let i = 0; i < 12; i++) g += rivet(125 + Math.cos(rad(i * 30)) * 79, 175 + Math.sin(rad(i * 30)) * 79, 2.4);
    g += grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(.76)');
    return g;
  },
  back(c) {
    const P = c.pal;
    let g = this.face(c);
    const G = (x, y, n, r, ri, rh, dir, dur, col) => { const body = path(gearD(n, r, ri, rh), col, P.dark, 2) + circ(0, 0, rh + 6, 'none', P.dark, 1) + ring(0, 0, 6, (r + rh) / 2 - 2, (px, py) => rivet(px, py, 2.4)) + circ(0, 0, 4, P.dark); return `<g transform="translate(${x} ${y})">${c.x ? fx.spin(c, body, { dur, dir }) : body}</g>`; };
    g += G(78, 98, 18, 60, 52, 24, 1, 24, c.x ? '#c89a3a' : '#c9a24a') + G(172, 82, 12, 40, 34, 16, -1, 16, c.x ? '#e0a86a' : '#b4602e');
    g += G(176, 210, 22, 70, 62, 30, -1, 28, c.x ? '#9ab8c8' : '#7a7a86') + G(70, 250, 14, 44, 38, 18, 1, 18, c.x ? '#e0a86a' : '#b4602e');
    // esfera de reloj central
    g += circ(125, 175, 30, P.paper, P.dark, 2.4) + circ(125, 175, 26, 'none', P.brass2, 1);
    for (let i = 0; i < 12; i++) g += line(125 + Math.cos(rad(i * 30)) * 21, 175 + Math.sin(rad(i * 30)) * 21, 125 + Math.cos(rad(i * 30)) * 25, 175 + Math.sin(rad(i * 30)) * 25, P.dark, i % 3 ? 1 : 2);
    const hands = (dur, len, w) => `<g transform="translate(125 175)">${c.x ? fx.spin(c, line(0, 0, 0, -len, P.dark, w), { dur }) : line(0, 0, Math.sin(rad(50)) * len, -Math.cos(rad(50)) * len, P.dark, w)}</g>`;
    g += hands(60, 17, 2.4) + hands(8, 22, 1.4) + circ(125, 175, 3, P.copper, P.dark, 1);
    return g;
  },
  fx(c, kind) {
    const steam = fx.drift(c, { n: 8, color: '#e8f4f6', r: 5, dy: -70, dx: 10, dur: 4.5, op: 0.35, area: [20, 250, 230, 340] });
    const glow = fx.pulse(c, c.glow(125, 175, 70, '#4af0ff', 0.45), { dur: 2.4, from: 0.3 });
    return glow + steam + fx.aura(c, { color: '#4af0ff', w: 4 }) + fx.sheen(c, { color: '#fff0c0', op: 0.5, w: 56, dur: 3.8, blend: 'overlay' }) + fx.sparkles(c, { n: 6, color: '#ffe9a0', size: 4, area: [14, 14, 236, 336] });
  },
};
