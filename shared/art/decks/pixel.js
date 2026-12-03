// Bit de Medianoche — píxeles gordos, paleta de 8 bits y héroes de cartucho.
// Los sprites se rasterizan por código (formas implícitas -> celdas) con contorno automático.
import { W, H, path, circ, rect, line, grp, at, text, RED, fx, f1, rad, rng, FONT_MONO } from './kit.js';

const PX = 5;
const DIGITS = {
  '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'], '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'], '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'], A: ['010', '101', '111', '101', '101'], J: ['001', '001', '001', '101', '111'],
  Q: ['010', '101', '101', '111', '011'], K: ['101', '101', '110', '101', '101'],
};
// formas en coordenadas de celda
const E = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const R = (x0, y0, x1, y1) => (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
const T = (pts) => (x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };

function raster(cols, rows, layers, outline) {
  const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (const [test, color] of layers) for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (test(x + 0.5, y + 0.5)) grid[y][x] = color;
  if (outline) {
    const o = grid.map((r) => r.slice());
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (!grid[y][x]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (grid[y + dy]?.[x + dx] && grid[y + dy][x + dx] !== outline) { o[y][x] = outline; break; }
    return o;
  }
  return grid;
}
function gridSVG(grid, cell, ox = 0, oy = 0) {
  const by = {};
  grid.forEach((row, y) => { let x = 0; while (x < row.length) { const col = row[x]; if (!col) { x++; continue; } let e = x; while (e < row.length && row[e] === col) e++; (by[col] ||= []).push(`M${f1(ox + x * cell)},${f1(oy + y * cell)}h${f1((e - x) * cell)}v${cell}h${f1(-(e - x) * cell)}z`); x = e; } });
  return Object.entries(by).map(([col, ds]) => `<path d="${ds.join('')}" fill="${col}" shape-rendering="crispEdges"/>`).join('');
}
// palos por función implícita sobre (u,v) ∈ [-1,1]
const heartF = (u, v) => { const x = u * 1.15, y = -v * 1.15 + 0.12; return (x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0; };
const SPADE = ['......#......', '.....###.....', '....#####....', '...#######...', '..#########..', '.###########.', '#############', '#############', '#############', '.####.#.####.', '..##..#..##..', '.....###.....', '....#####....'].map((r) => r.padEnd(13, '.'));
const SUITF = {
  H: heartF,
  D: (u, v) => Math.abs(u) / 0.8 + Math.abs(v) / 1.0 <= 1,
  S: (u, v) => SPADE[Math.min(12, Math.floor((v + 1) * 6.5))]?.[Math.min(12, Math.floor((u + 1) * 6.5))] === '#',
  C: (u, v) => [[0, -0.42], [-0.46, 0.12], [0.46, 0.12]].some(([a, b]) => (u - a) ** 2 + (v - b) ** 2 <= 0.2) || (Math.abs(u) <= 0.1 + (v - 0.1) * 0.5 && v > 0.1 && v <= 0.95),
};
function suitGrid(s, n, fill, hi, edge) {
  const g = Array.from({ length: n }, () => Array(n).fill(null));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (SUITF[s](((x + 0.5) / n) * 2 - 1, ((y + 0.5) / n) * 2 - 1)) g[y][x] = fill;
  // brillo superior-izquierdo y contorno
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (g[y][x] && !g[y - 1]?.[x] && x < n * 0.6 && x > 1) g[y][x] = hi;
  const o = g.map((r) => r.slice());
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (g[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !g[y + dy]?.[x + dx])) o[y][x] = g[y][x] === hi ? hi : fill;
  return o;
}

export default {
  id: 'pixel',
  pal: (x) => x
    ? { bg: '#05060f', ink: '#e8ffe8', red: '#ff3a8a', blk: '#3aff9a', panel: '#0a1030', line: '#3aff9a', navy: '#05060f', hi: '#ffffff', c1: '#ff3a8a', c2: '#3aff9a', c3: '#3a8aff', c4: '#ffe83a' }
    : { bg: '#f2ead6', ink: '#1a1c2c', red: '#b13e53', blk: '#1a1c2c', panel: '#e0d6b8', line: '#1a1c2c', navy: '#1a1c2c', hi: '#ffffff', c1: '#b13e53', c2: '#38b764', c3: '#3b5dc9', c4: '#ffcd75' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, P.navy);
    g += rect(10, 10, 230, 330, P.bg);
    if (c.x) { const dots = c.pat(10, 10, `<rect width="5" height="5" fill="#0c1438"/><rect x="5" y="5" width="5" height="5" fill="#0c1438"/>`); g += rect(10, 10, 230, 330, dots); }
    // bisel pixel
    g += rect(10, 10, 230, 5, P.c3, 'none', 0, 'opacity=".9"') + rect(10, 335, 230, 5, P.c3, 'none', 0, 'opacity=".9"') + rect(10, 10, 5, 330, P.c3, 'none', 0, 'opacity=".9"') + rect(235, 10, 5, 330, P.c3, 'none', 0, 'opacity=".9"');
    for (const [x, y] of [[10, 10], [235, 10], [10, 335], [235, 335]]) g += rect(x, y, 5, 5, P.c4);
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, n = o.small ? 9 : 13, cell = 100 / n;
    const [fill, hi] = RED(s) ? [P.red, c.x ? '#ff9ac0' : '#ef7d57'] : [c.x ? P.blk : '#38487a', c.x ? '#c8ffe0' : '#6a82c8'];
    const grid = suitGrid(s, n, fill, hi);
    let inner = gridSVG(grid, cell, -50, -50);
    // contorno oscuro desplazado (sombra de 1 celda)
    const shadow = gridSVG(grid.map((r) => r.map((v) => (v ? P.navy : null))), cell, -50 + cell * 0.6, -50 + cell * 0.6);
    inner = shadow + inner;
    return c.x ? `<g class="${c._hue || (c._hue = c.anim('from{filter:hue-rotate(0deg)}to{filter:hue-rotate(360deg)}', { dur: 8, ease: 'linear', dir: 'normal', box: false }))}">${inner}</g>` : inner;
  },
  index(c, rank, s) {
    const P = c.pal, col = RED(s) ? P.red : P.blk;
    const glyph = (ch, x0, y0, color) => { let d = ''; DIGITS[ch].forEach((r, y) => [...r].forEach((v, x) => { if (v === '1') d += `M${x0 + x * PX},${y0 + y * PX}h${PX}v${PX}h${-PX}z`; })); return path(d, color, 'none', 0, 'shape-rendering="crispEdges"'); };
    const chars = rank === '10' ? ['1', '0'] : [rank];
    const w = chars.length * 4 * PX - PX, x0 = Math.round(24 - w / 2);
    let g = '';
    chars.forEach((ch, i) => { g += glyph(ch, x0 + i * 4 * PX, 33, col); });
    return g + grp(this.suit(c, s, { small: true }), 'translate(24 78) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    let g = rect(Q.x, Q.y, Q.w, Q.h, P.navy) + rect(Q.x + 5, Q.y + 5, Q.w - 10, Q.h - 10, c.x ? '#0a1030' : '#9cc0e8');
    // cielo en degradado por bandas + suelo
    const bands = RED(s) ? ['#ffa8a8', '#ff8a8a', '#ff7a7a'] : ['#a8d0ff', '#8ab8f0', '#7aa8e0'];
    if (!c.x) for (let i = 0; i < 3; i++) g += rect(Q.x + 5, Q.y + 5 + i * 40, Q.w - 10, 40, bands[i]);
    return g;
  },
  court(c, rank, s) {
    const P = c.pal, k = P.navy, R_ = RED(s);
    const cols = 29, rows = 23, skin = '#f4b886', robe = R_ ? '#b13e53' : '#3b5dc9', robe2 = R_ ? '#ffcd75' : '#73eff7', Y = '#ffcd75', WH = '#f4f4f4', BR = '#8a4a2a', G = '#38b764';
    let L;
    if (rank === 'K') L = [[T([[3, 23], [5, 17], [10, 15], [18, 15], [23, 17], [25, 23]]), robe], [T([[11, 15], [14, 20], [17, 15]]), WH], [R(5, 20, 24, 22), Y], [R(13, 13, 15, 15), skin], [E(14, 9, 4.4, 5.4), skin], [T([[9, 10], [11, 15], [14, 18], [17, 15], [19, 10], [17, 12], [11, 12]]), '#e8e8e8'], [R(12, 8, 13, 10), k], [R(15, 8, 16, 10), k], [R(13, 13, 15, 14), '#b13e53'], [T([[9, 5], [9, 0], [11.5, 2.5], [14, -1], [16.5, 2.5], [19, 0], [19, 5]]), Y], [R(13, 2, 15, 4), '#b13e53'], [R(24, 4, 26, 22), Y], [E(25, 4, 2, 2), '#b13e53']];
    else if (rank === 'Q') L = [[E(14, 10, 7, 9), BR], [T([[3, 23], [5, 17], [10, 15], [18, 15], [23, 17], [25, 23]]), robe], [T([[11, 15], [14, 19], [17, 15]]), robe2], [R(5, 21, 24, 23), robe2], [R(13, 13, 15, 15), skin], [E(14, 9, 4, 5.2), skin], [T([[9, 6], [9, 2], [11, 4], [14, 1], [17, 4], [19, 2], [19, 6]]), Y], [R(12, 8, 13, 10), k], [R(15, 8, 16, 10), k], [R(13, 12, 15, 13), '#ff5a7a'], [R(8, 11, 9, 13), Y], [R(19, 11, 20, 13), Y], [E(23, 8, 2, 2), '#ff7ab8'], [R(22.5, 8, 23.5, 9), Y], [R(23, 12, 24, 22), G]];
    else L = [[T([[3, 23], [5, 17], [10, 15], [18, 15], [23, 17], [25, 23]]), robe], [R(5, 20, 24, 22), BR], [R(13, 13, 15, 15), skin], [E(14, 9, 4.4, 5.2), skin], [T([[8, 8], [9, 3], [14, 1], [19, 3], [20, 8], [18, 6], [10, 6]]), G], [T([[15, 2], [20, 0], [24, 1], [22, 3], [19, 4]]), '#b13e53'], [R(12, 9, 13, 11), k], [R(15, 9, 16, 11), k], [R(13, 13, 15, 14), '#b13e53'], [T([[4, 23], [6, 10], [8, 10], [7, 23]]), '#c0c0d0'], [R(3, 16, 9, 18), Y]];
    const grid = raster(cols, rows, L, k);
    const spr = gridSVG(grid, PX, 0.5, 0);
    return c.x ? `<g class="${c._hue || (c._hue = c.anim('from{filter:hue-rotate(0deg)}to{filter:hue-rotate(360deg)}', { dur: 8, ease: 'linear', dir: 'normal', box: false }))}">${spr}</g>` : spr;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return rect(Q.x + 5, 172, Q.w - 10, 6, P.navy) + rect(115, 160, 20, 30, P.navy) + rect(120, 165, 10, 20, P.bg) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.15)');
  },
  ace(c, s) {
    const P = c.pal;
    let g = rect(35, 85, 180, 180, 'none');
    g += rect(40, 90, 170, 170, P.panel, P.navy, 5);
    for (let i = 0; i < 4; i++) g += rect(44 + i * 40, 94, 15, 5, P.c4) + rect(44 + i * 40, 251, 15, 5, P.c4);
    g += grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(1.3)');
    return g;
  },

  back(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, P.navy);
    const chk = c.pat(20, 20, `<rect width="10" height="10" fill="${c.x ? '#0a1030' : '#3b5dc9'}"/><rect x="10" y="10" width="10" height="10" fill="${c.x ? '#0a1030' : '#3b5dc9'}"/><rect x="10" width="10" height="10" fill="${c.x ? '#15204a' : '#29366f'}"/><rect y="10" width="10" height="10" fill="${c.x ? '#15204a' : '#29366f'}"/>`);
    g += rect(10, 10, 230, 330, chk);
    g += rect(10, 10, 230, 330, 'none', P.navy, 5) + rect(25, 25, 200, 300, 'none', P.c4, 5) + rect(30, 30, 190, 290, 'none', P.navy, 5);
    // calavera pixelada
    const skull = raster(15, 16, [[E(7.5, 6, 6.5, 6), '#f4f4f4'], [R(4, 10, 11, 15), '#f4f4f4'], [E(4.5, 6.5, 1.8, 2.2), k0()], [E(10.5, 6.5, 1.8, 2.2), k0()], [T([[7.5, 8], [6.4, 10], [8.6, 10]]), k0()], [R(5, 12, 6, 15), k0()], [R(7, 12, 8, 15), k0()], [R(9, 12, 10, 15), k0()]], P.navy);
    g += rect(52, 100, 146, 150, P.c1, 'none', 0, 'opacity=".0"');
    g += gridSVG(skull, 8, 65, 108);
    const eye = c.x ? `<g class="${c.anim('from{opacity:.2}to{opacity:1}', { dur: 1, box: false })}">${rect(65 + 3 * 8 + 4, 108 + 5 * 8 + 4, 12, 12, '#ff2a2a')}${rect(65 + 9 * 8 + 4, 108 + 5 * 8 + 4, 12, 12, '#ff2a2a')}</g>` : rect(65 + 3 * 8 + 4, 108 + 5 * 8 + 4, 12, 12, P.c1) + rect(65 + 9 * 8 + 4, 108 + 5 * 8 + 4, 12, 12, P.c1);
    g += eye;
    // sprites de los cuatro palos en las esquinas internas y bajo la calavera
    ['S', 'H', 'D', 'C'].forEach((s, i) => { g += grp(this.suit(c, s, {}), `translate(${70 + i * 37} 288) scale(.3)`); });
    g += rect(40, 60, 15, 5, P.c2) + rect(195, 60, 15, 5, P.c2) + rect(40, 330 - 70, 15, 5, P.c2) + rect(195, 330 - 70, 15, 5, P.c2);
    return g;
  },

  fx(c, kind) {
    // líneas de escaneo CRT + barra que rueda + parpadeo
    const scan = c.pat(4, 4, `<rect width="4" height="2" fill="#000" opacity=".32"/>`);
    const bar = c.anim('from{opacity:1;transform:translateY(-70px)}to{opacity:1;transform:translateY(380px)}', { dur: 3.4, dir: 'normal', ease: 'linear', box: false });
    const fl = c.anim('0%,92%,100%{opacity:0}95%{opacity:.22}', { dur: 4.2, dir: 'normal', box: false });
    return `<g clip-path="url(#${c.cardClip})" style="pointer-events:none"><rect width="${W}" height="${H}" fill="${scan}"/><rect class="${bar}" opacity="0" x="0" y="0" width="${W}" height="46" fill="${c.lg([[0, '#8affc8', 0], [0.5, '#8affc8', 0.28], [1, '#8affc8', 0]])}"/><rect class="${fl}" opacity="0" width="${W}" height="${H}" fill="#fff"/></g>` + fx.drift(c, { n: 10, color: '#ffe83a', r: 2.2, dy: 40, dx: 0, dur: 3, shape: 'dot', op: 1, area: [14, 14, 236, 100] }) + fx.aura(c, { color: '#3aff9a', w: 4 });
  },
};
function k0() { return '#1a1c2c'; }
