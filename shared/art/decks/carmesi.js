// Espinas Carmesí — rosas con espinas, sangre sobre negro y reyes que nunca duermen.
// Exótica: obsidiana con brasas (grietas de lava que laten).
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, SUIT_KEY, FLAT, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SERIF } from './kit.js';

// espinas en los vértices de un polígono (apuntan hacia fuera)
const spikes = (pts, col, len = 9, base = 3.4) => pts.map(([x, y]) => { const d = Math.hypot(x, y) || 1, nx = x / d, ny = y / d; return polyg([[x + ny * base, y - nx * base], [x + nx * len, y + ny * len], [x - ny * base, y + nx * base]], col, 'none', 0); }).join('');
const drip = (x, y, len, w, col) => path(`M${x - w},${y}C${x - w},${y + len * 0.6} ${x - w * 1.5},${y + len * 0.8} ${x},${y + len}C${x + w * 1.5},${y + len * 0.8} ${x + w},${y + len * 0.6} ${x + w},${y}Z`, col);
const roseD = (r, c1, c2, edge) => { let g = ''; for (let l = 0; l < 5; l++) for (let i = 0; i < 5 - (l > 2 ? 1 : 0); i++) { const a = i * (360 / (5 - (l > 2 ? 1 : 0))) + l * 36, rr = r * (1 - l * 0.18); g += `<g transform="rotate(${a})">${path(`M0,0C${f1(-rr * 0.7)},${f1(-rr * 0.3)} ${f1(-rr * 0.8)},${f1(-rr * 0.95)} 0,${f1(-rr)}C${f1(rr * 0.8)},${f1(-rr * 0.95)} ${f1(rr * 0.7)},${f1(-rr * 0.3)} 0,0Z`, l % 2 ? c1 : c2, edge, 0.8)}</g>`; } return g + path(`M-${r * 0.1},0A${r * 0.1},${r * 0.1} 0 1 1 ${r * 0.1},0`, 'none', edge, 1); };

export default {
  id: 'carmesi',
  pal: (x) => x
    ? { bg: '#060507', red: '#ff7a2a', blk: '#ffe6cc', blood: '#ff5a1a', deep: '#5a1a08', hot: '#ff8a2a', bone: '#ffe6cc', panel: '#0a0709', line: '#ff6a1a', pale: '#e8d4c4', thorn: '#2a2024' }
    : { bg: '#0a0608', red: '#ff2a40', blk: '#efe4dc', blood: '#d01a2c', deep: '#6a0a14', hot: '#ff2a3c', bone: '#efe4dc', panel: '#0c0507', line: '#a0121f', pale: '#f0e0dc', thorn: '#1a1a14' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.x ? c.lg([[0, '#15121a'], [0.5, '#07060a'], [1, '#120a0c']], 0, 0, 0.5, 1) : c.lg([[0, '#150609'], [0.5, '#0a0608'], [1, '#2a060c']], 0, 0, 0, 1));
    if (c.x) g += this.cracks(c) + rect(0, 0, W, H, c.lg([[0, '#fff', 0.1], [0.35, '#fff', 0], [0.6, '#fff', 0.05], [1, '#fff', 0]], 0, 0, 1, 1));
    else g += c.glow(125, 330, 120, '#a0121f', 0.35);
    // enredadera espinosa a ambos lados
    const vine = (x, f) => { let d = `M${x},12`; for (let y = 12; y < 340; y += 24) d += `Q${x + f * 8},${y + 12} ${x},${y + 24}`; return path(d, 'none', c.x ? '#3a2a2a' : '#3a0a10', 2.4) + Array.from({ length: 13 }, (_, i) => polyg([[x, 30 + i * 24], [x + f * 7, 26 + i * 24], [x + f * 2, 33 + i * 24]], c.x ? '#8a6a5a' : P.line, 'none', 0)).join(''); };
    g += vine(13, 1) + vine(237, -1);
    g += rect(7, 7, 236, 336, 'none', P.line, 1.4) + rect(10, 10, 230, 330, 'none', P.line, 0.5, 'opacity=".6"');
    // gotas
    for (const [x, l] of [[70, 12], [110, 18], [150, 9], [190, 14], [214, 20]]) g += drip(x, 8, l, 2.2, c.x ? '#4a2a1a' : P.blood);
    for (const [x, l] of [[60, 10], [100, 14], [170, 20], [200, 11]]) g += `<g transform="translate(0 350) scale(1 -1)">${drip(x, 8, l, 2.2, c.x ? '#4a2a1a' : P.blood)}</g>`;
    return g;
  },
  // grietas de lava de la obsidiana
  cracks(c) {
    const R = rng(44), f = c.blur(2.2);
    let d = ''; for (let i = 0; i < 9; i++) { let x = R() * W, y = R() * H; d += `M${f1(x)},${f1(y)}`; for (let j = 0; j < 5; j++) { x += (R() - 0.5) * 60; y += (R() - 0.2) * 50; d += `L${f1(x)},${f1(y)}`; } }
    const cls = c.anim('from{opacity:.45}to{opacity:1}', { dur: 2.2, box: false });
    return `<g class="${cls}"><path d="${d}" fill="none" stroke="#ff4a0a" stroke-width="3" filter="url(#${f})" opacity=".8"/><path d="${d}" fill="none" stroke="#ffb040" stroke-width="1.1" stroke-linecap="round"/></g>`;
  },

  suit(c, s, o = {}) {
    const P = c.pal, key = SUIT_KEY[s], d = shapeOf(s), rd = RED(s), pts = FLAT[key];
    const base = rd ? c.lg(c.x ? [[0, '#ff9a4a'], [0.5, '#e0420a'], [1, '#6a1604']] : [[0, '#ff4a50'], [0.5, '#c0101e'], [1, '#5a0610']], 0, 0, 1, 1) : c.lg(c.x ? [[0, '#4a4452'], [0.5, '#1a161c'], [1, '#08060a']] : [[0, '#4a3a40'], [0.5, '#1e1618'], [1, '#080506']], 0, 0, 1, 1);
    let g = '';
    if (!o.small) g += spikes(pts, rd ? (c.x ? '#7a2a0a' : '#7a0c18') : (c.x ? '#6a5a60' : P.bone), 8, 3);
    g += path(d, base, rd ? (c.x ? '#2a0a02' : '#2a0308') : P.bone, o.small ? 5 : 2.4);
    if (!o.small) {
      g += path('M-26,-14Q-20,-28 -8,-32', 'none', '#fff', 2.6, 'opacity=".55"') + path(d, 'none', rd ? '#ff9a9a' : P.line, 0.9, 'transform="scale(.78)" opacity=".6"');
      if (rd) g += drip(8, 30, 14, 2.4, c.x ? '#ff5a1a' : P.blood);
    }
    return g;
  },
  index(c, rank, s) {
    const P = c.pal;
    return text(24, 51, rank, rank === '10' ? 28 : 34, RED(s) ? P.red : P.blk, { font: FONT_SERIF, w: 800, ls: rank === '10' ? -2 : 0, halo: '#000', haloW: 3 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    let g = rect(Q.x, Q.y, Q.w, Q.h, P.panel, P.line, 1.6) + rect(Q.x + 3, Q.y + 3, Q.w - 6, Q.h - 6, 'none', P.blood, 0.6);
    g += c.glow(125, 116, 60, c.x ? '#ff5a1a' : '#c0101e', 0.45) + c.glow(125, 234, 60, c.x ? '#ff5a1a' : '#c0101e', 0.45);
    for (let i = 0; i < 7; i++) g += polyg([[Q.x + 4 + i * 20, Q.y + 4], [Q.x + 10 + i * 20, Q.y + 12], [Q.x + 16 + i * 20, Q.y + 4]], P.line, 'none', 0) + polyg([[Q.x + 4 + i * 20, Q.y + Q.h - 4], [Q.x + 10 + i * 20, Q.y + Q.h - 12], [Q.x + 16 + i * 20, Q.y + Q.h - 4]], P.line, 'none', 0);
    return g;
  },
  court(c, rank, s) {
    const P = c.pal, k = '#000', skin = P.pale, hot = P.hot, red = c.x ? '#c8400a' : '#a0101e';
    let g = '';
    // capa negra con forro carmesí y cuello alto
    g += path('M8,119L12,86Q36,76 56,80L90,80Q110,76 134,86L138,119Z', '#0e0a0c', P.line, 1.4) + path('M52,80L73,112L94,80L108,74L86,74L73,92L60,74L38,74Z', red, k, 1) + polyg([[40, 80], [34, 52], [56, 78]], '#0e0a0c', P.line, 1) + polyg([[106, 80], [112, 52], [90, 78]], '#0e0a0c', P.line, 1);
    g += `<g transform="translate(73 108)">${roseD(9, red, hot, k)}</g>`;
    g += path('M66,66L66,80L80,80L80,66Z', skin, k, 1);
    const head = 'M60,46C60,34 66,29 73,29C80,29 86,34 86,46C86,58 80,68 73,68C66,68 60,58 60,46Z';
    g += path(head, skin, k, 1.4);
    const eyes = (col) => `<path d="M64,47L70,49L64,51Z" fill="${col}"/><path d="M82,47L76,49L82,51Z" fill="${col}"/>`;
    if (rank === 'K') {
      g += path('M58,44C58,28 66,24 73,24C80,24 88,28 88,44C84,36 80,32 73,38C66,32 62,36 58,44Z', '#0a0608', k, 1) + eyes(hot) + path('M68,60Q73,62 78,60', 'none', red, 2) + polyg([[69, 60], [70.5, 66], [72, 60]], '#fff', 'none', 0) + polyg([[74, 60], [75.5, 66], [77, 60]], '#fff', 'none', 0);
      g += polyg([[54, 36], [62, 22], [73, 28], [84, 22], [92, 36], [88, 32], [73, 34], [58, 32]], '#0a0608', 'none', 0) + path('M50,40H96', 'none', P.line, 0);
      g += line(124, 119, 124, 50, '#8a8a8a', 3) + path('M124,50L118,36L130,36Z', hot, k, 1);
    } else if (rank === 'Q') {
      g += eyes(hot) + path('M68,60Q73,63 78,60', 'none', red, 2.6) + path('M58,44C54,60 52,80 50,100M88,44C92,60 94,80 96,100', 'none', '#0a0608', 7);
      g += path('M44,38C48,20 98,20 102,38L96,34L90,40L84,30L73,40L62,30L56,40L50,34Z', '#0a0608', P.line, 1);
      g += polyg([[52, 34], [56, 14], [62, 28], [68, 10], [73, 26], [78, 10], [84, 28], [90, 14], [94, 34]], '#1a1214', P.bone, 1.2) + circ(73, 20, 2, hot, 'none', 0) + drip(62, 30, 8, 1.4, red) + drip(84, 30, 6, 1.4, red);
      g += `<g transform="translate(116 92)">${roseD(10, red, hot, k)}</g>` + path('M116,102V119', 'none', '#2a3a2a', 2.4);
    } else {
      g += path('M56,44C54,28 62,20 76,22C90,22 92,36 88,46C86,38 80,32 70,36C64,38 62,42 60,50Z', '#0a0608', k, 1) + path('M64,50L70,50', 'none', hot, 2) + circ(79, 49, 1.8, hot) + path('M70,60Q73,61 76,60', 'none', k, 1.2);
      g += path('M52,50C44,46 40,34 46,24C56,10 90,10 100,24C106,34 102,46 94,50C98,34 90,22 73,22C56,22 48,34 52,50Z', '#14101a', k, 1.2) + path('M80,22L84,10', 'none', k, 0);
      g += line(26, 119, 38, 60, '#9a9aa4', 3) + polyg([[38, 60], [34, 46], [42, 46]], '#c8c8d2', k, 1) + line(30, 100, 44, 98, red, 2.4) + drip(36, 66, 10, 1.4, red);
    }
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + 46, 175, P.line, 1.4) + line(Q.x + Q.w - 46, 175, Q.x + Q.w - 3, 175, P.line, 1.4) + polyg([[125, 158], [140, 167], [140, 183], [125, 192], [110, 183], [110, 167]], P.panel, P.line, 1.6) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.17)');
  },
  ace(c, s) {
    const P = c.pal;
    let g = '';
    for (let i = 0; i < 12; i++) g += `<g transform="translate(125 175) rotate(${i * 30})">${polyg([[-5, -84], [0, -106], [5, -84]], c.x ? '#6a4a3a' : P.line, 'none', 0)}</g>`;
    g += circ(125, 175, 84, 'none', P.line, 1.4) + circ(125, 175, 78, 'none', P.deep, 5, 'opacity=".5"');
    g += grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(1.0)');
    return g;
  },
  back(c) {
    const P = c.pal;
    let g = this.face(c);
    const cx = 125, cy = 175;
    // tallos espinosos en aspa
    for (const rot of [45, -45]) g += `<g transform="translate(${cx} ${cy}) rotate(${rot})">${path('M0,-170Q18,-120 0,-80T0,0T0,80T0,170', 'none', c.x ? '#3a2a2a' : '#2a3a1c', 4)}${Array.from({ length: 14 }, (_, i) => polyg([[0, -150 + i * 22], [(i % 2 ? 1 : -1) * 12, -156 + i * 22], [0, -143 + i * 22]], c.x ? '#9a6a4a' : '#6a0a14', 'none', 0)).join('')}</g>`;
    g += circ(cx, cy, 66, '#0a0608', P.line, 2) + circ(cx, cy, 70, 'none', P.blood, 0.8);
    const bloom = roseD(62, c.x ? '#e0420a' : '#c0101e', c.x ? '#ff8a2a' : '#8a0a16', '#000');
    g += `<g transform="translate(${cx} ${cy})">${c.x ? fx.spin(c, bloom, { dur: 120 }) : bloom}</g>`;
    g += circ(cx, cy, 8, '#2a0408', '#000', 1) + path('M117,170A8,8 0 0 1 133,170', 'none', P.blood, 1);
    for (const [x, y] of [[44, 44], [206, 44], [44, 306], [206, 306]]) g += `<g transform="translate(${x} ${y})">${roseD(14, c.x ? '#e0420a' : '#a0101e', c.x ? '#ff8a2a' : '#6a0a14', '#000')}</g>`;
    return g;
  },
  fx(c, kind) {
    const ember = c.x ? '#ff9a3a' : '#ff5a5a';
    return fx.aura(c, { color: c.x ? '#ff5a1a' : '#d01a2c', w: 6 }) + fx.drift(c, { n: 18, color: ember, r: 1.8, dy: -100, dx: 12, dur: 3.8, op: 1 }) + fx.sheen(c, { color: '#ffe0c0', op: 0.35, w: 40, dur: 4.4, blend: 'overlay' });
  },
};
