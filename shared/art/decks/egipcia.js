// Sarcófago de Lapislázuli — oro, turquesa y jeroglíficos del reino de las dos tierras.
import { W, H, path, circ, ell, rect, line, grp, at, polyg, text, shapeOf, SUIT_KEY, RED, fx, leafD, starD, ring, f1, rad, rng, FONT_SERIF } from './kit.js';

// jeroglíficos simples, centrados, caja ±8
const GLYPH = [
  (k, w) => path('M-8,0Q0,-7 8,0Q0,7 -8,0Z', 'none', k, w) + circ(0, 0, 2.2, k) + path('M-2,7Q-2,11 -7,11M4,6L8,10', 'none', k, w),     // ojo
  (k, w) => path('M0,-3A4,5 0 1 1 0.01,-3Z', 'none', k, w) + path('M0,2V10M-5,5H5', 'none', k, w),                                      // anj
  (k, w) => path('M-7,-3Q0,-8 7,-3M-7,1Q0,-4 7,1M-7,5Q0,0 7,5', 'none', k, w),                                                         // agua
  (k, w) => path('M0,-9C6,-4 6,4 0,9C-6,4 -6,-4 0,-9ZM0,-9V9', 'none', k, w),                                                          // pluma
  (k, w) => path('M-6,9V-3M-6,-3Q-2,-9 4,-5L0,-1M0,9L6,0', 'none', k, w),                                                              // djed/ave
  (k, w) => path('M-7,4A7,7 0 0 1 7,4Z', 'none', k, w) + circ(0, -3, 2, k) + path('M-7,8H7', 'none', k, w),                              // sol naciente
];

export default {
  id: 'egipcia',
  pal: (x) => x
    ? { bg: '#ffe9a0', lapis: '#2a5aff', turq: '#18f0d8', gold: '#ffd24a', carn: '#ff4a2a', red: '#e02a18', blk: '#1a3acc', black: '#120c08', panel: '#fff4cc', line: '#b8860a', sand: '#ffe9a0' }
    : { bg: '#e8d4a0', lapis: '#1b3d8f', turq: '#2aa6a0', gold: '#d9a521', carn: '#b3261e', red: '#a8241a', blk: '#173a86', black: '#14100c', panel: '#f0e2b8', line: '#14100c', sand: '#e8d4a0' },

  face(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, c.x ? c.lg([[0, '#fff2c0'], [0.5, '#ffd870'], [1, '#e8a830']], 0, 0, 1, 1) : c.lg([[0, '#f0e0b4'], [1, '#d6bd88']], 0, 0, 0, 1));
    for (let y = 8; y < H; y += 5.5) g += line(0, y, W, y + ((y * 7) % 3), '#8a6a2a', 0.5, 'opacity=".18"');
    g += c.grain(W, H, 0.3, 0.9, '0.4 0.3 0.1');
    // banda lapislázuli con triángulos dorados
    const band = 'M5,5H245V345H5ZM19,19V331H231V19Z';
    g += path(band, P.lapis, 'none', 0, 'fill-rule="evenodd"');
    g += path(band, c.pat(14, 14, `<path d="M0,0L7,13L14,0Z" fill="${P.gold}" opacity=".9"/><path d="M0,14L7,1L14,14Z" fill="${P.turq}" opacity=".5"/>`), 'none', 0, 'fill-rule="evenodd" opacity=".75"');
    g += rect(5, 5, 240, 340, 'none', P.black, 2) + rect(19, 19, 212, 312, 'none', P.black, 1.4) + rect(22, 22, 206, 306, 'none', P.gold, 0.8);
    // columna de jeroglíficos arriba/abajo
    for (let i = 0; i < 5; i++) g += `<g transform="translate(${88 + i * 18} 31)">${GLYPH[i % 6](P.black, 1.1)}</g><g transform="translate(${88 + i * 18} 319)">${GLYPH[(i + 2) % 6](P.black, 1.1)}</g>`;
    return g;
  },

  suit(c, s, o = {}) {
    const P = c.pal, d = shapeOf(s), rd = RED(s);
    const base = rd ? c.lg(c.x ? [[0, '#ff9a6a'], [1, '#c8300a']] : [[0, '#d8503a'], [1, '#7a1410']], 0, 0, 1, 1) : c.lg(c.x ? [[0, '#6a9aff'], [1, '#1a3acc']] : [[0, '#3a62b8'], [1, '#12306e']], 0, 0, 1, 1);
    const gold = c.lg(c.x ? [[0, '#fff8c0'], [0.5, '#ffd24a'], [1, '#c8920a']] : [[0, '#f4d870'], [0.5, '#d9a521'], [1, '#8a6410']], 0, 0, 1, 1);
    let g = path(d, base, gold, o.small ? 6 : 4.4) + path(d, 'none', P.black, o.small ? 1.2 : 1.2);
    if (!o.small) {
      g += path(d, 'none', P.turq, 1.2, 'transform="scale(.74)" stroke-dasharray="3 2.4"') + path('M-26,-14Q-20,-28 -8,-32', 'none', '#fff', 2.6, 'opacity=".45"');
      g += `<g transform="translate(0 -2) scale(1.1)">${path('M-7,0Q0,-6 7,0Q0,6 -7,0Z', gold, P.black, 0.8)}${circ(0, 0, 2.2, P.black)}</g>`;
    }
    return g;
  },
  index(c, rank, s) {
    const P = c.pal;
    return text(24, 51, rank, rank === '10' ? 28 : 34, RED(s) ? P.red : P.blk, { font: FONT_SERIF, w: 800, ls: rank === '10' ? -2 : 0, halo: c.x ? '#fff2c0' : '#f0e0b4', haloW: 3 }) + grp(this.suit(c, s, { small: true }), 'translate(24 77) scale(.26)');
  },

  panel(c, s, Q) {
    const P = c.pal;
    let g = rect(Q.x, Q.y, Q.w, Q.h, c.x ? '#fff4cc' : P.panel, P.black, 2) + rect(Q.x + 3, Q.y + 3, Q.w - 6, Q.h - 6, 'none', P.gold, 1.2);
    // columnas laterales de loto
    for (const x of [Q.x + 9, Q.x + Q.w - 9]) { g += rect(x - 4, Q.y + 6, 8, Q.h - 12, P.lapis, P.black, 0.8); for (let y = Q.y + 12; y < Q.y + Q.h - 8; y += 14) g += rect(x - 4, y, 8, 3, P.gold); }
    return g;
  },
  court(c, rank, s) {
    const P = c.pal, k = P.black, skin = '#c98a58', gold = P.gold, lap = P.lapis, turq = P.turq;
    const stripes = c.pat(7, 7, `<rect width="7" height="3.5" fill="${lap}"/><rect y="3.5" width="7" height="3.5" fill="${gold}"/>`);
    let g = '';
    // collar usekh y torso frontal
    g += path('M40,119L44,92Q60,82 73,82Q86,82 102,92L106,119Z', skin, k, 1.4);
    g += path('M36,96Q73,76 110,96L106,108Q73,90 40,108Z', gold, k, 1.2) + path('M40,104Q73,86 106,104L103,114Q73,98 43,114Z', lap, k, 1) + path('M44,112Q73,96 102,112L100,119H46Z', turq, k, 1);
    for (let i = 0; i < 9; i++) g += circ(46 + i * 6.8, 100 + Math.abs(i - 4) * -0.8 + 2, 1.3, i % 2 ? P.carn : '#fff', k, 0.4);
    // cabeza de perfil (mirando a la derecha)
    const prof = 'M64,30C64,22 70,18 78,18C86,18 90,24 90,32L92,40L96,44L92,47L94,50L92,54L88,56L88,62L78,66L68,62L66,52Z';
    if (rank === 'J') {
      // Anubis: hocico largo y orejas altas
      g += path('M64,34C64,24 72,20 80,22L112,40L112,46L96,50L90,56L88,66L76,70L66,62Z', '#1a1612', k, 1.4) + path('M70,24L66,2L82,20Z', '#1a1612', k, 1.2) + path('M68,20L68,8L76,20Z', P.carn, 'none', 0) + circ(80, 36, 2.2, '#f0d890', k, 0.6) + path('M96,42L112,42', 'none', gold, 1.2);
      g += path('M62,58C60,72 62,84 66,84L84,84C88,82 88,70 86,62Z', '#1a1612', k, 1.2);
      g += path('M62,24C58,36 58,60 64,72L66,62Z', '#1a1612', k, 1) + path('M64,26L90,26', 'none', gold, 2);
    } else {
      g += path('M66,62L68,84L86,84L88,66Z', skin, k, 1) + path(prof, skin, k, 1.5);
      g += path('M73,36Q80,32 88,35Q81,40 73,36Z', '#fff', k, 0.8) + circ(81, 36, 1.8, k) + path('M70,36L58,40M88,35L96,34', 'none', k, 1.6) + path('M92,50Q95,52 91,53', 'none', P.carn, 1.2);
      if (rank === 'K') {
        // nemes + uraeus + barba postiza + cayado y mayal
        g += path('M60,40C58,16 70,8 82,8C94,8 100,20 98,40L94,26L88,24L88,42L76,42L68,76L58,84L52,60Z', stripes, k, 1.4) + path('M66,24H96', 'none', gold, 3) + path('M90,18C94,10 100,12 98,18C100,20 96,24 92,22Z', gold, k, 1) + circ(96, 15, 1.2, P.carn);
        g += rect(88, 56, 5, 22, '#2a5aa0', k, 1) + path('M88,60H93M88,66H93M88,72H93', 'none', gold, 1);
        g += line(24, 119, 28, 56, gold, 3.4) + path('M28,56C20,46 30,40 36,46', 'none', gold, 3.2) + line(118, 119, 116, 54, lap, 3.4) + path('M116,54L106,40M116,54L120,38M116,54L126,42', 'none', gold, 2);
      } else {
        // reina: corona azul con buitre y uraeus
        g += path('M62,38C60,14 68,6 80,6C92,6 98,16 96,34L90,26L82,28L70,30Z', lap, k, 1.4) + path('M64,32C60,46 62,60 66,74L72,48Z', lap, k, 1) + path('M62,30H96', 'none', gold, 3) + path('M70,8L76,-6L82,8Z', gold, k, 1) + path('M92,26C100,24 102,32 96,34Z', gold, k, 0.8) + circ(94, 29, 1, P.carn);
        g += path('M40,60C44,70 50,80 56,88', 'none', gold, 2) + `<g transform="translate(116 94)">${GLYPH[1](gold, 2.6)}${GLYPH[1](k, 0.8)}</g>`;
      }
    }
    if (rank === 'J') g += line(22, 119, 30, 52, gold, 3.4) + path('M30,52L22,46L38,46Z', P.carn, k, 1) + path('M112,100C118,92 126,94 126,102C122,108 114,108 112,100Z', gold, k, 1);
    return g;
  },
  divider(c, s, Q) {
    const P = c.pal;
    return line(Q.x + 3, 175, Q.x + Q.w - 3, 175, P.black, 1.2) + line(Q.x + 3, 178, Q.x + Q.w - 3, 178, P.gold, 1) + polyg([[125, 158], [142, 175], [125, 192], [108, 175]], P.lapis, P.gold, 2.2) + grp(this.suit(c, s, { small: true }), 'translate(125 175) scale(.15)');
  },
  ace(c, s) {
    const P = c.pal;
    let g = circ(125, 175, 90, c.x ? '#fff4cc' : '#f4e8c4', P.black, 1.6) + circ(125, 175, 84, 'none', P.gold, 3) + circ(125, 175, 78, 'none', P.black, 0.8);
    g += ring(125, 175, 12, 70, (x, y, a, i) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${a})">${GLYPH[i % 6](P.black, 1.1)}</g>`);
    g += circ(125, 175, 52, c.x ? '#ffe27a' : '#e8d4a0', P.gold, 2.4) + grp(this.suit(c, s, { big: true }), 'translate(125 177) scale(.64)');
    return g;
  },
  back(c) {
    const P = c.pal;
    let g = rect(0, 0, W, H, P.lapis);
    const lat = c.pat(20, 20, `<path d="M10,0L20,10L10,20L0,10Z" fill="none" stroke="${P.gold}" stroke-width="1" opacity=".7"/><circle cx="10" cy="10" r="1.6" fill="${P.turq}"/>`);
    g += rect(0, 0, W, H, lat) + rect(0, 0, W, H, c.x ? c.rg([[0, '#7ab0ff', 0.5], [1, '#000', 0.2]], 0.5, 0.5, 0.7) : 'none');
    g += rect(5, 5, 240, 340, 'none', P.gold, 4) + rect(11, 11, 228, 328, 'none', P.black, 1.4) + rect(14, 14, 222, 322, 'none', P.gold, 0.8);
    const cx = 125, cy = 175;
    // disco solar alado
    const wing = (f) => { let w = ''; for (let i = 0; i < 4; i++) { const cols = [P.lapis, P.turq, P.gold, '#fff'], y = i * 7; w += path(`M${f * 14},${-6 + y}C${f * 50},${-26 + y} ${f * 80},${-18 + y} ${f * 100},${-2 + y * 0.6 + i * 2}L${f * 90},${10 + y}C${f * 70},${4 + y} ${f * 40},${6 + y} ${f * 14},${8 + y}Z`, cols[i], P.black, 1.2); } return w; };
    g += `<g transform="translate(${cx} ${cy})">${wing(1)}${wing(-1)}${c.x ? c.glow(0, 0, 40, '#fff2a0', 0.9) : ''}${circ(0, 0, 24, P.gold, P.black, 2)}${circ(0, 0, 17, P.carn, P.black, 1.4)}${circ(0, 0, 9, '#ffe27a', 'none', 0)}</g>`;
    g += `<g transform="translate(${cx} ${cy})">${path('M-28,6C-40,18 -36,34 -28,38C-22,34 -22,24 -26,16Z', P.gold, P.black, 1.2)}${path('M28,6C40,18 36,34 28,38C22,34 22,24 26,16Z', P.gold, P.black, 1.2)}</g>`;
    // ojo de Horus abajo y arriba
    const eye = `<g transform="scale(1.6)">${GLYPH[0](P.gold, 1.4)}</g>`;
    g += `<g transform="translate(${cx} 100)">${c.x ? fx.pulse(c, eye, { dur: 2, from: 0.5 }) : eye}</g><g transform="translate(${cx} 250) scale(1 -1)">${eye}</g>`;
    for (let i = 0; i < 7; i++) g += `<g transform="translate(${50 + i * 25} 36)">${GLYPH[i % 6](P.gold, 1.3)}</g><g transform="translate(${50 + i * 25} 314)">${GLYPH[(i + 3) % 6](P.gold, 1.3)}</g>`;
    return g;
  },
  fx(c, kind) {
    return fx.aura(c, { color: '#ffe27a', w: 6 }) + fx.sheen(c, { color: '#fff6c0', op: 0.8, w: 50, dur: 3.2, blend: 'overlay' }) + fx.drift(c, { n: 16, color: '#ffe27a', r: 1.8, dy: -70, dx: 6, dur: 4.2, op: 1 }) + fx.sparkles(c, { n: 10, color: '#18f0d8', size: 5, dur: 2.2, area: [14, 14, 236, 336] });
  },
};
