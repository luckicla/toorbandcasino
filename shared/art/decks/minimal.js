// Monolito — blanco, negro y geometría pura.
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, SUIT_KEY, FLAT, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SANS } from './kit.js';

const fl = (key) => FLAT[key].map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join('') + 'Z';

export default {
  id: 'minimal',
  pal: (x) => x
    ? { bg: '#07070a', ink: '#f4f4f0', red: '#ff9ac0', blk: '#f4f4f0', panel: '#07070a', line: '#f4f4f0', mute: '#3a3a44' }
    : { bg: '#f6f6f2', ink: '#101012', red: '#101012', blk: '#101012', panel: '#f6f6f2', line: '#101012', mute: '#c8c8c4' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, P.bg);
    g += rect(9, 9, 232, 332, 'none', P.ink, 1);
    return g;
  },

  // palos sólidos (picas/tréboles) y huecos (corazones/diamantes)
  suit(c, s, o = {}) {
    const P = c.pal, key = SUIT_KEY[s], d = fl(key);
    if (RED(s)) return path(d, 'none', P.ink, o.small ? 9 : 5.5) + (o.small ? '' : path(d, P.ink, 'none', 0, 'transform="scale(.3)"'));
    return path(d, P.ink, 'none', 0);
  },
  index(c, rank, s) {
    const P = c.pal;
    return text(24, 52, rank, rank === '10' ? 30 : 36, P.ink, { font: FONT_SANS, w: 800, ls: rank === '10' ? -3 : -1 }) + grp(this.suit(c, s, { small: true }), 'translate(24 78) scale(.24)');
  },

  panel(c, s, Q) { const P = c.pal; return rect(Q.x, Q.y, Q.w, Q.h, 'none', P.ink, 1.6); },
  court(c, rank, s) {
    const P = c.pal, k = P.ink, fillS = RED(s) ? 'none' : k;
    const solid = (d) => path(d, fillS, k, RED(s) ? 3 : 0);
    let g = '';
    // fondo: arco/bloque
    g += rect(20, 10, 106, 105, P.mute, 'none', 0, 'opacity=".35"');
    g += circ(73, 52, 22, P.bg, k, 3);                         // cabeza
    g += path('M18,119L36,86H110L128,119Z', fillS, k, RED(s) ? 3 : 0); // torso
    g += circ(66, 50, 2.6, k) + circ(80, 50, 2.6, k) + line(66, 62, 80, 62, k, 3);
    if (rank === 'K') {
      g += path('M50,34V10H62V22H68V10H78V22H84V10H96V34Z', k) + path('M73,72L73,110', 'none', P.bg, 3) + circ(73, 98, 6, P.bg, 'none', 0);
      g += line(124, 119, 124, 30, k, 4) + circ(124, 24, 7, k);
    } else if (rank === 'Q') {
      g += path('M48,38A25,25 0 0 1 98,38Z', k) + path('M73,76L73,112', 'none', P.bg, 3) + circ(73, 20, 4, k) + path('M114,30A12,12 0 1 0 114,54A9,9 0 1 1 114,30Z', k);
      g += path('M30,119C36,100 46,92 73,92C100,92 110,100 116,119', 'none', P.bg, 3);
    } else {
      g += path('M46,38L73,6L100,38Z', k) + path('M73,76L73,112', 'none', P.bg, 3) + path('M22,119L34,40', 'none', k, 4) + path('M34,40L26,50H42Z', k);
      g += rect(60, 94, 26, 6, P.bg);
    }
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x, 175, Q.x + Q.w, 175, P.ink, 1.6) + circ(125, 175, 15, P.bg, P.ink, 2) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
  },
  ace(c, s) {
    const P = c.pal;
    return circ(125, 175, 80, 'none', P.ink, 1) + grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(1.05)');
  },

  back(c) {
    const P = c.pal;
    const DK = '#0c0c0f', LT = '#f6f6f2';
    let g = rect(0, 0, W, H, DK);
    const dots = c.pat(14, 14, `<circle cx="7" cy="7" r="1.1" fill="${LT}" opacity=".7"/>`);
    g += rect(14, 14, 222, 322, dots);
    g += rect(9, 9, 232, 332, 'none', LT, 1.2);
    // eclipse
    g += circ(125, 175, 64, LT) + circ(143, 169, 58, DK) + circ(125, 175, 64, 'none', LT, 1.6);
    g += rect(60, 24, 130, 3, LT) + rect(60, 323, 130, 3, LT);
    if (c.x) g += polyg([[40, 175], [80, 150], [80, 200]], 'none', LT, 1.5);
    return g;
  },

  fx(c, kind) {
    const hues = ['#ff3a5a', '#ffb02a', '#fff23a', '#2affa0', '#2ab4ff', '#9a4aff'];
    const cls = c.anim('from{opacity:.35}to{opacity:1}', { dur: 2.4 });
    let beams = '';
    hues.forEach((h, i) => { beams += line(80, 175, 250, 120 + i * 22, h, 4, 'opacity=".85"'); });
    const edge = c.lgu(hues.map((h, i) => [i / 5, h]), 0, 0, 250, 350);
    return `<g clip-path="url(#${c.cardClip})" style="pointer-events:none"><rect class="${cls}" x="4" y="4" width="242" height="342" rx="10" fill="none" stroke="${edge}" stroke-width="5"/>${kind === 'back' ? `<g class="${cls}">${line(0, 175, 80, 175, '#fff', 4)}${beams}</g>` : ''}</g>` + fx.holo(c, { op: 0.2, blend: 'screen', dur: 4, hues: [...hues, hues[0]] }) + fx.sheen(c, { color: '#fff', op: 0.55, w: 40, dur: 3.4, blend: 'overlay' });
  },
};
