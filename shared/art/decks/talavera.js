// Azulejo de Talavera — cerámica esmaltada: azul cobalto, ocre y cenefas de azulejo.
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SERIF } from './kit.js';

// estrella de 8 puntas + pétalos (azulejo), centrada
const tileStar = (c, r, a, b, edge) => path(starD(8, 0, 0, r, r * 0.55, -90), a, edge, 1.2) + ring(0, 0, 8, r * 0.62, (x, y, an) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${an})">${path(leafD(r * 0.4, r * 0.14), b, edge, 0.7)}</g>`) + circ(0, 0, r * 0.2, '#fff', edge, 0.8);

export default {
  id: 'talavera',
  pal: (x) => x
    ? { bg: '#fbf6e4', cobalt: '#0c2a96', cobalt2: '#2a56d8', ochre: '#f2b418', terra: '#c4281c', red: '#c4281c', blk: '#0c2a96', gold: '#d9a41e', glaze: '#fffaf0', panel: '#fffaf0', line: '#0c2a96' }
    : { bg: '#f6f2e6', cobalt: '#1b43a6', cobalt2: '#4a78d4', ochre: '#e0a31e', terra: '#c9501f', red: '#b83a1c', blk: '#1b3d9a', gold: '#c9a24a', glaze: '#faf7ec', panel: '#faf7ec', line: '#1b43a6' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, P.glaze);
    // craquelado del esmalte
    const R = rng(21);
    for (let i = 0; i < 26; i++) { const x = R() * W, y = R() * H; g += path(`M${f1(x)},${f1(y)}l${f1((R() - 0.5) * 24)},${f1((R() - 0.5) * 24)}l${f1((R() - 0.5) * 18)},${f1((R() - 0.5) * 18)}`, 'none', '#9a8f78', 0.4, 'opacity=".35"'); }
    g += c.grain(W, H, 0.12, 0.9, '0.5 0.45 0.3');
    // cenefa
    const band = 'M6,6H244V344H6ZM20,20V330H230V20Z';
    const pat = c.pat(16, 14, `<rect width="16" height="14" fill="${P.glaze}"/><path d="M8,2L14,7L8,12L2,7Z" fill="${P.cobalt}"/><circle cx="8" cy="7" r="1.6" fill="${P.ochre}"/>`);
    g += path(band, pat, 'none', 0, 'fill-rule="evenodd"');
    g += path('M6,6H244V344H6Z', 'none', P.cobalt, 3) + path('M20,20H230V330H20Z', 'none', P.cobalt, 1.6) + path('M23,23H227V327H23Z', 'none', P.ochre, 0.8);
    for (const [x, y] of [[13, 13], [237, 13], [13, 337], [237, 337]]) g += at(x, y, tileStar(c, 8, P.ochre, P.cobalt2, P.cobalt), 1);
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, d = shapeOf(s), col = RED(s) ? P.terra : P.cobalt, dk = RED(s) ? '#7a2208' : '#0c2060';
    let g = path(d, c.x ? c.lg([[0, RED(s) ? '#ff7a3a' : '#3a6aff'], [1, col]], 0, 0, 1, 1) : col, dk, o.small ? 5 : 3);
    if (!o.small) {
      g += path(d, 'none', '#fff', 1.6, 'transform="scale(.74)" stroke-dasharray="1 3.4" opacity=".95"');
      g += path(d, 'none', P.ochre, 1, 'transform="scale(.56)" opacity=".9"') + circ(0, -4, 3, P.ochre, dk, 0.8);
      g += path('M-28,-12C-24,-26 -14,-32 -6,-30', 'none', '#fff', 3, 'opacity=".5"');
    }
    return g;
  },

  panel(c, s, Q) {
    const P = c.pal;
    let g = rect(Q.x, Q.y, Q.w, Q.h, P.glaze, P.cobalt, 2.4) + rect(Q.x + 4, Q.y + 4, Q.w - 8, Q.h - 8, 'none', P.ochre, 1);
    for (const y of [120, 230]) g += `<g transform="translate(125 ${y})" opacity=".85">${tileStar(c, 46, '#dfe8fa', '#bcd0f2', P.cobalt2)}</g>`;
    g += rect(Q.x, Q.y, Q.w, Q.h, 'none', P.cobalt, 0);
    return g;
  },
  court(c, rank, s) {
    const P = c.pal, k = '#0f2f86', B = P.cobalt, Y = P.ochre, W0 = '#fbf7ea';
    const dots = c.pat(6, 6, `<circle cx="3" cy="3" r="1.1" fill="#fff"/>`);
    let g = '';
    const body = 'M14,119L22,95Q40,82 60,80L86,80Q106,82 124,95L132,119Z';
    g += path(body, B, k, 2) + path(body, dots, 'none', 0, 'opacity=".8"') + path('M60,80L73,104L86,80', W0, k, 1.6) + path('M20,100C50,112 96,112 126,100', 'none', Y, 3) + path('M73,104V119', 'none', Y, 2);
    const head = 'M60,46C60,34 66,29 73,29C80,29 86,34 86,46C86,58 80,68 73,68C66,68 60,58 60,46Z';
    g += path('M66,66L66,80L80,80L80,66Z', W0, k, 1.4) + path(head, W0, k, 2) + path('M65,47Q68,44.6 71,47M75,47Q78,44.6 81,47', 'none', k, 1.4) + circ(68, 49, 1.3, k) + circ(78, 49, 1.3, k) + path('M70,59Q73,61 76,59', 'none', P.terra, 1.8) + circ(64, 54, 2.4, '#e9a08a', 'none', 0, 'opacity=".5"') + circ(82, 54, 2.4, '#e9a08a', 'none', 0, 'opacity=".5"');
    if (rank === 'K') {
      g += path('M58,36L54,12L65,24L73,6L81,24L92,12L88,36Z', Y, k, 2) + circ(73, 22, 2.6, P.terra, k, 1) + path('M58,36H88', 'none', k, 1.2);
      g += path('M60,56C58,76 66,88 73,90C80,88 88,76 86,56C82,66 78,70 73,70C68,70 64,66 60,56Z', B, k, 1.6) + path('M64,66L68,80M73,70V84M82,66L78,80', 'none', '#fff', 0.8);
      g += line(124, 119, 124, 44, k, 4) + line(124, 119, 124, 44, Y, 2) + circ(124, 38, 6, Y, k, 1.6);
    } else if (rank === 'Q') {
      g += path('M52,60C44,30 56,14 73,14C90,14 102,30 94,60C98,76 106,96 114,112L84,86L62,86L32,112C40,96 48,76 52,60Z', B, k, 1.8) + path('M52,60C44,30 56,14 73,14C90,14 102,30 94,60', 'none', Y, 1, 'opacity="0"') + path('M32,112Q44,104 52,112Q60,102 66,112M114,112Q102,104 94,112Q86,102 80,112', 'none', Y, 1.4);
      g += path(head, W0, k, 2) + path('M65,47Q68,44.6 71,47M75,47Q78,44.6 81,47', 'none', k, 1.4) + circ(68, 49, 1.3, k) + circ(78, 49, 1.3, k) + path('M70,59Q73,61 76,59', 'none', P.terra, 1.8);
      g += `<g transform="translate(56 24)">${tileStar(c, 8, Y, '#fff', k)}</g>` + path('M96,104L118,72A30,30 0 0 1 136,100Z', W0, k, 1.4) + path('M104,100L120,78M112,102L128,84', 'none', B, 1.2);
    } else {
      g += path('M50,40C50,36 56,34 73,34C90,34 96,36 96,40L112,46L34,46Z', B, k, 1.8) + path('M56,36C56,22 62,16 73,16C84,16 90,22 90,36Z', B, k, 1.8) + path('M56,34H90', 'none', Y, 3.4);
      g += circ(66, 108, 2, Y, k, 0.8) + circ(80, 108, 2, Y, k, 0.8) + circ(73, 98, 2, Y, k, 0.8) + line(24, 119, 34, 56, k, 3) + path('M34,56L28,44L40,44Z', Y, k, 1.2);
    }
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + Q.w - 3, 175, P.cobalt, 1.6) + `<g transform="translate(125 175)">${circ(0, 0, 16, P.glaze, P.cobalt, 1.8)}${tileStar(c, 15, P.ochre, '#fff', P.cobalt)}</g>` + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.15)');
  },

  ace(c, s) {
    const P = c.pal;
    let g = `<g transform="translate(125 175)">${tileStar(c, 96, '#e3ecfb', '#c6d8f4', P.cobalt2)}</g>`;
    g += `<g transform="translate(125 175)">${ring(0, 0, 8, 60, (x, y, a) => `<g transform="translate(${f1(x)} ${f1(y)})">${tileStar(c, 8, P.ochre, '#fff', P.cobalt)}</g>`)}</g>`;
    g += circ(125, 175, 44, P.glaze, P.cobalt, 2.4) + grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(.62)');
    return g;
  },

  back(c) {
    const P = c.pal;
    let g = this.face(c);
    // mosaico de azulejos
    const cell = c.pat(46, 46, `<rect width="46" height="46" fill="${P.glaze}"/><g transform="translate(23 23)">${tileStar(c, 19, P.cobalt, P.ochre, '#0c2060')}</g><path d="M0,0H46V46H0Z" fill="none" stroke="${P.cobalt2}" stroke-width=".8" opacity=".5"/><g transform="translate(0 0)">${circ(0, 0, 5, P.ochre, P.cobalt, 0.8)}${circ(46, 0, 5, P.ochre, P.cobalt, 0.8)}${circ(0, 46, 5, P.ochre, P.cobalt, 0.8)}${circ(46, 46, 5, P.ochre, P.cobalt, 0.8)}</g>`, 'translate(2 -2)');
    g += rect(24, 24, 202, 302, cell);
    g += rect(24, 24, 202, 302, 'none', P.cobalt, 1.4);
    g += `<g transform="translate(125 175)">${circ(0, 0, 54, P.glaze, P.cobalt, 3)}${circ(0, 0, 48, 'none', P.ochre, 1.2)}${c.x ? fx.spin(c, tileStar(c, 46, P.cobalt, P.ochre, '#0c2060'), { dur: 60 }) : tileStar(c, 46, P.cobalt, P.ochre, '#0c2060')}${circ(0, 0, 10, P.glaze, P.cobalt, 1.6)}${circ(0, 0, 4, P.terra)}</g>`;
    return g;
  },

  fx(c, kind) {
    return fx.holo(c, { op: 0.28, blend: 'soft-light', hues: ['#ffd25a', '#fff6b0', '#ffb040', '#ffe27a', '#ffd25a'] }) + fx.sheen(c, { color: '#ffe9a0', op: 0.85, w: 54, dur: 3.2, blend: 'overlay' }) + fx.sparkles(c, { n: 12, color: '#ffd25a', size: 6, area: [10, 10, 240, 340] }) + fx.aura(c, { color: '#ffd25a', w: 4 });
  },
};
