// Runas del Norte — piedra tallada, nudos nórdicos y runas que susurran destino.
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, SUIT_KEY, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SERIF } from './kit.js';

const RUNES = ['M-3,-10V10M-3,-4L5,-10M-3,2L5,-4', 'M-5,10V-10L5,-4V10', 'M-4,-10V10M-4,-5L5,0L-4,5', 'M-4,-10V10M-4,-10L5,-4M-4,-3L5,3', 'M-4,-10V10M-4,-10L4,-5L-4,0L5,10', 'M5,-7L-3,0L5,7', 'M-5,-8L5,8M5,-8L-5,8', 'M-4,-10V10M-4,-10L4,-5L-4,0', 'M-4,-10V10M4,-10V10M-4,-3L4,3', 'M0,-10V10M-5,-3L5,3', 'M0,-10V10', 'M4,-10L-4,-2L4,2L-4,10', 'M0,10V-10M-5,-4L0,-10L5,-4', 'M-4,-10V10M-4,-10L4,-5L-4,0L4,5L-4,10', 'M-5,-10V10M5,-10V10M-5,-10L0,-3L5,-10', 'M-5,-10V10M5,-10V10M-5,-10L5,0M5,-10L-5,0', 'M-2,-10V10M-2,-10L5,-4', 'M0,-8L6,0L0,8L-6,0Z', 'M-6,-8L6,8V-8L-6,8Z', 'M0,-10L6,-3L0,4L-6,-3ZM-6,10L0,4L6,10'];
const SUIT_RUNE = { S: 12, H: 16, D: 0, C: 3 };
const rune = (i, col, w = 2, sc = 1) => `<g transform="scale(${sc})">${path(RUNES[i % RUNES.length], 'none', col, w)}</g>`;
// banda de nudo: dos ondas entrelazadas
const knotPat = (c, col, bg) => c.pat(24, 12, `<path d="M0,6C6,-3 12,-3 12,6S18,15 24,6" fill="none" stroke="${bg}" stroke-width="5.2"/><path d="M0,6C6,15 12,15 12,6S18,-3 24,6" fill="none" stroke="${bg}" stroke-width="5.2"/><path d="M0,6C6,-3 12,-3 12,6S18,15 24,6" fill="none" stroke="${col}" stroke-width="2.6"/><path d="M0,6C6,15 12,15 12,6S18,-3 24,6" fill="none" stroke="${col}" stroke-width="2.6" stroke-dasharray="9 9" stroke-dashoffset="-4.5"/>`);

export default {
  id: 'nordica',
  pal: (x) => x
    ? { bg: '#07101e', stone: '#0c1a2e', bone: '#d8fbff', rust: '#ff7a5a', red: '#ff8a6a', blk: '#8af4ff', glow: '#5af0ff', line: '#5af0ff', panel: '#0a1626', ice: '#9ae8ff', bronze: '#7ad0ff' }
    : { bg: '#2a2f38', stone: '#363c46', bone: '#e6dfca', rust: '#c8503a', red: '#e86a4e', blk: '#e6dfca', glow: '#9ac8e0', line: '#b0a68a', panel: '#252a32', ice: '#9ac8e0', bronze: '#b0894a' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.lg(c.x ? [[0, '#0a1a32'], [1, '#05080f']] : [[0, '#3a414c'], [1, '#22262e']], 0, 0, 0.4, 1));
    g += c.grain(W, H, c.x ? 0.2 : 0.55, 0.35, '0 0 0');
    g += c.grain(W, H, c.x ? 0.1 : 0.2, 1.1, c.x ? '0.4 0.8 1' : '1 1 1');
    // aurora (exótica)
    if (c.x) g += this.aurora(c);
    // banda de nudo
    const band = 'M5,5H245V345H5ZM19,19V331H231V19Z';
    g += path(band, knotPat(c, P.bone, c.x ? '#07101e' : '#22262e'), 'none', 0, 'fill-rule="evenodd" opacity=".9"');
    g += rect(5, 5, 240, 340, 'none', P.bone, 2) + rect(19, 19, 212, 312, 'none', P.bone, 1.4) + rect(22, 22, 206, 306, 'none', P.line, 0.5);
    return g;
  },
  aurora(c) {
    const f = c.blur(12), a = c.anim('from{transform:translate(-20px,-6px) scaleY(1)}to{transform:translate(20px,8px) scaleY(1.25)}', { dur: 7 }), b = c.anim('from{transform:translate(18px,4px)}to{transform:translate(-18px,-8px) scaleY(.8)}', { dur: 9 });
    return `<g filter="url(#${f})" opacity=".75"><path class="${a}" d="M-20,90C60,40 120,140 270,60V120C160,190 90,90 -20,150Z" fill="#2affb0"/><path class="${b}" d="M-20,200C70,150 140,250 270,170V220C150,290 80,200 -20,260Z" fill="#9a4aff"/><path class="${a}" d="M-20,280C60,250 140,320 270,270V320C150,350 80,300 -20,340Z" fill="#2a8aff"/></g>`;
  },

  suit(c, s, o = {}) {
    const P = c.pal, d = shapeOf(s), rd = RED(s);
    const base = rd ? c.lg([[0, P.red], [1, c.x ? '#c8402a' : '#8a3022']], 0, 0, 1, 1) : c.lg(c.x ? [[0, '#d8fbff'], [1, '#6ad0e8']] : [[0, '#f0e9d4'], [1, '#bdb49a']], 0, 0, 1, 1);
    let g = path(d, base, '#10141a', o.small ? 5 : 3);
    if (!o.small) {
      g += path(d, 'none', '#10141a', 1.4, 'transform="scale(.8)" opacity=".7"') + path('M-28,-14Q-22,-26 -10,-30', 'none', '#fff', 2.8, 'opacity=".5"');
      g += `<g transform="translate(0 -2)">${rune(SUIT_RUNE[s], '#10141a', 3.2, 1.7)}</g>`;
    }
    return g;
  },
  index(c, rank, s) {
    const P = c.pal;
    return text(24, 51, rank, rank === '10' ? 28 : 34, RED(s) ? P.red : P.blk, { font: FONT_SERIF, w: 800, ls: rank === '10' ? -2 : 0, halo: '#10141a', haloW: 4 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    return rect(Q.x, Q.y, Q.w, Q.h, P.panel, P.bone, 1.6) + rect(Q.x + 3, Q.y + 3, Q.w - 6, Q.h - 6, 'none', P.line, 0.6)
      + ring(125, 116, 1, 0, () => '') + `<g opacity=".28">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<g transform="translate(${Q.x + 14 + i * 19} ${Q.y + 12})">${rune(i * 3 + (RED(s) ? 1 : 0), P.bone, 1.2, 0.7)}</g><g transform="translate(${Q.x + 14 + i * 19} ${Q.y + Q.h - 12})">${rune(i * 3 + 5, P.bone, 1.2, 0.7)}</g>`).join('')}</g>`;
  },
  court(c, rank, s) {
    const P = c.pal, k = '#10141a', B = P.bone, rd = RED(s), acc = rd ? P.rust : P.ice;
    const mail = c.pat(6, 6, `<path d="M0,3Q1.5,0 3,3Q4.5,6 6,3" fill="none" stroke="${k}" stroke-width=".8"/>`);
    let g = '';
    const body = 'M12,119L20,94Q40,82 60,80L86,80Q106,82 126,94L134,119Z';
    g += path(body, '#8a8470', k, 1.6) + path(body, mail, 'none', 0, 'opacity=".9"') + path('M60,80L73,102L86,80L96,82L73,112L50,82Z', '#6a4a2a', k, 1.4) + circ(73, 110, 7, B, k, 1.4) + circ(73, 110, 2.6, acc, k, 1);
    g += path('M20,100L30,119M126,100L116,119', 'none', k, 1.4) + path('M22,92C34,100 44,104 52,104M124,92C112,100 102,104 94,104', 'none', acc, 2.4);
    g += path('M66,66L66,80L80,80L80,66Z', '#e0c8a8', k, 1);
    const head = 'M60,46C60,34 66,29 73,29C80,29 86,34 86,46C86,58 80,68 73,68C66,68 60,58 60,46Z';
    g += path(head, '#e8cfae', k, 1.6);
    if (rank === 'K') {
      // Odín: sombrero ancho, parche, barba, cuervos
      g += path('M30,44C44,40 56,38 73,38C90,38 102,40 116,44C100,50 46,50 30,44Z', '#2a3a5a', k, 1.6) + path('M54,40C54,22 62,10 73,8C84,10 92,22 92,40Z', '#2a3a5a', k, 1.6) + path('M54,36H92', 'none', acc, 2.4);
      g += path('M60,56C58,76 66,92 73,96C80,92 88,76 86,56C82,66 78,70 73,70C68,70 64,66 60,56Z', '#c8c8c0', k, 1.4) + path('M66,70L68,86M73,72V92M80,70L78,86', 'none', k, 0.7);
      g += circ(67, 49, 1.8, k) + path('M74,48H85M79.5,45L81,52', 'none', k, 1.4) + circ(79, 49, 4.2, '#2a2a2a', k, 1, 'opacity="0"');
      g += path('M110,70C102,62 104,54 112,52L122,58L118,66Z', '#14181e', k, 1) + path('M122,58L130,56', 'none', k, 1.4) + path('M18,84C24,76 32,78 34,86L24,92Z', '#14181e', k, 1) + path('M18,84L10,82', 'none', k, 1.4);
    } else if (rank === 'Q') {
      // valkiria: yelmo alado y trenzas
      g += path('M56,42C54,28 62,20 73,20C84,20 92,28 90,42Z', '#9aa0a8', k, 1.6) + path('M56,36H90', 'none', P.bronze, 2.6) + path('M58,40C44,38 30,28 22,10C34,14 46,22 58,32Z', B, k, 1.4) + path('M88,40C102,38 116,28 124,10C112,14 100,22 88,32Z', B, k, 1.4);
      g += path('M40,24C42,20 50,22 52,26M106,24C104,20 96,22 94,26', 'none', k, 0.8);
      g += path('M60,46C54,64 48,86 46,112M86,46C92,64 98,86 100,112', 'none', '#c8923a', 6) + path('M60,46C54,64 48,86 46,112M86,46C92,64 98,86 100,112', 'none', k, 0.8) + circ(46, 112, 3, acc, k, 1) + circ(100, 112, 3, acc, k, 1);
      g += circ(67, 49, 1.8, k) + circ(79, 49, 1.8, k) + path('M70,58Q73,60.5 76,58', 'none', P.rust, 1.6);
    } else {
      // guerrero: yelmo con nasal y hacha
      g += path('M56,44C54,24 62,16 73,16C84,16 92,24 90,44L86,44C86,34 82,28 73,28C64,28 60,34 60,44Z', '#9aa0a8', k, 1.6) + path('M73,28V54', 'none', '#9aa0a8', 4) + path('M73,28V54', 'none', k, 0.8) + path('M56,36H90', 'none', P.bronze, 2.6);
      g += path('M60,50C56,60 60,70 66,72M86,50C90,60 86,70 80,72', 'none', '#8a5a2a', 3.4) + circ(67, 49, 1.8, k) + circ(79, 49, 1.8, k) + path('M69,60H77', 'none', k, 1.4);
      g += line(124, 119, 120, 36, '#6a4a2a', 4) + path('M120,36C108,30 104,46 112,54C118,50 122,46 120,36Z', '#bfc4cc', k, 1.4) + circ(34, 106, 12, '#6a4a2a', k, 1.4) + circ(34, 106, 4, B, k, 1) + path('M24,106H44M34,96V116', 'none', k, 0.8);
    }
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + Q.w - 3, 175, P.bone, 1.2) + `<g opacity=".7">${[0, 1, 2, 3, 4].map((i) => `<g transform="translate(${Q.x + 14 + i * 16} 175)">${rune(i * 2 + 1, P.bone, 1.3, 0.6)}</g><g transform="translate(${Q.x + Q.w - 14 - i * 16} 175)">${rune(i * 2 + 2, P.bone, 1.3, 0.6)}</g>`).join('')}</g>` + circ(125, 175, 15, P.panel, P.bone, 1.6) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.2)');
  },
  ace(c, s) {
    const P = c.pal;
    let g = circ(125, 175, 92, 'none', P.bone, 2) + circ(125, 175, 70, 'none', P.line, 0.8);
    g += ring(125, 175, 20, 81, (x, y, a, i) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${a})">${rune(i, P.bone, 1.8, 0.9)}</g>`);
    g += grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(1)');
    return g;
  },
  back(c) {
    const P = c.pal;
    let g = this.face(c);
    const cx = 125, cy = 175;
    const tri = (rot) => `<g transform="rotate(${rot})">${path('M0,-44L38,22L-38,22Z', 'none', P.bone, 7)}${path('M0,-44L38,22L-38,22Z', 'none', P.stone, 2.6)}</g>`;
    g += circ(cx, cy, 98, P.panel, P.bone, 2.4) + circ(cx, cy, 90, 'none', P.line, 0.8);
    const runeRing = ring(0, 0, 24, 78, (x, y, a, i) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${a})">${rune(i, P.glow === '#5af0ff' ? '#5af0ff' : P.bone, 2, 0.9)}</g>`);
    g += `<g transform="translate(${cx} ${cy})">${c.x ? fx.pulse(c, runeRing, { dur: 2.6, from: 0.5 }) : runeRing}</g>`;
    g += circ(cx, cy, 62, 'none', P.line, 0.8);
    g += `<g transform="translate(${cx} ${cy + 4})">${tri(0)}${tri(120)}${tri(240)}</g>`;
    for (const [x, y] of [[42, 42], [208, 42], [42, 308], [208, 308]]) g += circ(x, y, 12, P.panel, P.bone, 2) + circ(x, y, 5, 'none', P.rust, 2);
    return g;
  },
  fx(c, kind) {
    return fx.aura(c, { color: '#5af0ff', w: 5 }) + fx.sparkles(c, { n: 12, color: '#d8fbff', size: 5, dur: 2, area: [12, 12, 238, 338] }) + fx.drift(c, { n: 10, color: '#e8fcff', r: 1.6, dy: 60, dx: -8, dur: 5, area: [10, 10, 240, 120] });
  },
};
