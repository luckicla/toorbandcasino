// «El Oráculo» · símbolos de la tragaperras, grabado místico sobre baldosa oscura. SVG generado por código, sin <text>
// (así puede pintarse como <img>/sprite sin perder fuentes). 160×160. Arte 100 % original.
//   slotSymbolSVG(id, {bare}) -> string   id ∈ shared/slots.js SYMBOLS (shared/slots.js) ; bare = sin baldosa (para iconos pequeños)
import { makeKit, uid, f1, rad, poly, smooth } from '../core.js';
import { memoArt } from '../cache.js';

const W = 160;
const TAU = Math.PI * 2;

/** Degradado radial con paradas propias. */
function rgrad(k, stops, cx = 0.5, cy = 0.5, r = 0.5) {
  const id = uid('q');
  k.defs.push(`<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`);
  return `url(#${id})`;
}
const lgrad = (k, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => k.lg(stops, x1, y1, x2, y2);

const GOLD = (k, v = 'v') => lgrad(k, [[0, '#fff0b8'], [0.28, '#f1c964'], [0.55, '#b98524'], [0.8, '#e2b04a'], [1, '#7a5214']], v === 'v' ? 0 : 0, 0, v === 'v' ? 0 : 1, v === 'v' ? 1 : 1);
const STEEL = (k) => lgrad(k, [[0, '#f4f8ff'], [0.35, '#b6c4d6'], [0.6, '#7d8ea6'], [1, '#3f4d63']], 0, 0, 1, 0);

/** Baldosa: fondo con viñeta de color, trama de buril, marco dorado biselado y brillo. */
function tile(k, { c0, c1, c2 = '#050307', edge = '#d9aa45', rays = null, special = null }) {
  const id = k.clipId('M23,5H137Q155,5 155,23V137Q155,155 137,155H23Q5,155 5,137V23Q5,5 23,5Z');
  let s = `<g clip-path="url(#${id})">`;
  s += `<rect width="${W}" height="${W}" fill="${rgrad(k, [[0, c0], [0.55, c1], [1, c2]], 0.5, 0.46, 0.78)}"/>`;
  if (rays) s += k.rays(80, 80, 14, 150, 16, { c: rays, w: 0.5, wavy: false, fillS: true }).replace(/fill="[^"]*"/g, `fill="${rays}" fill-opacity=".07"`);
  s += k.p('M5,5H155V155H5Z', k.pat('d1', 'goldLo'), 'none', 0, 'opacity=".16"');
  s += '</g>';
  return { open: s, id, edge, special };
}
function frame(k, t, { glow = null } = {}) {
  const edge = t.edge;
  const rim = lgrad(k, [[0, '#fff0b8'], [0.3, edge], [0.6, '#6d4a12'], [1, edge]], 0, 0, 1, 1);
  let s = '';
  if (glow) s += k.p('M23,5H137Q155,5 155,23V137Q155,155 137,155H23Q5,155 5,137V23Q5,5 23,5Z', 'none', glow, 6, 'opacity=".35"');
  s += k.p('M23,5H137Q155,5 155,23V137Q155,155 137,155H23Q5,155 5,137V23Q5,5 23,5Z', 'none', rim, 3.4);
  s += k.p('M24,10H136Q150,10 150,24V136Q150,150 136,150H24Q10,150 10,136V24Q10,10 24,10Z', 'none', '#000', 1.6, 'opacity=".55"');
  s += k.p('M24,12H136Q148,12 148,24V136Q148,148 136,148H24Q12,148 12,136V24Q12,12 24,12Z', 'none', edge, 0.7, 'opacity=".7"');
  for (const [x, y] of [[18, 18], [142, 18], [18, 142], [142, 142]]) s += k.star4(x, y, 5.6, { fill: '#f6dc8c', stroke: '#2a1a05', w: 0.5, fat: 0.2 });
  // brillo superior
  s += `<path d="M14,22Q14,14 24,14H136Q146,14 146,22Q80,50 14,22Z" fill="#fff" opacity=".07"/>`;
  return s;
}
const wrap = (k, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" role="img" aria-hidden="true">${k.defsString()}${body}</svg>`;

/* ───────── emblemas ───────── */
const EMBLEM = {
  coins(k) {
    let s = k.glow(80, 82, 70, 'goldHi', 0.32);
    // dos monedas atrás
    for (const [x, y, r] of [[42, 112, 17], [118, 110, 18]]) {
      s += k.c(x, y + 2.5, r, '#5a3c0e', 'none') + k.c(x, y, r, GOLD(k), '#2a1a05', 1.2) + k.c(x, y, r * 0.7, 'none', '#6d4a12', 0.9) + k.starN(x, y, r * 0.5, r * 0.2, 5, -90, { fill: '#7a5214', stroke: 'none' });
    }
    // moneda grande: pentáculo
    s += k.c(80, 84, 47, '#4a300a', 'none') + k.c(80, 80, 47, GOLD(k, 'd'), '#2a1a05', 1.8);
    s += k.c(80, 80, 41, 'none', '#6d4a12', 1.2) + k.c(80, 80, 36, rgrad(k, [[0, '#ffe9a0'], [0.7, '#d9a43a'], [1, '#a8741a']]), '#2a1a05', 0.9);
    s += Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * TAU; return k.c(80 + Math.cos(a) * 38.6, 80 + Math.sin(a) * 38.6, 1.1, '#2a1a05', 'none', 0, 'opacity=".5"'); }).join('');
    // pentagrama inscrito
    const pts = Array.from({ length: 5 }, (_, i) => { const a = rad(-90 + i * 144); return [80 + Math.cos(a) * 30, 80 + Math.sin(a) * 30]; });
    s += k.c(80, 80, 30, 'none', '#3a2506', 1.3);
    s += k.p(poly([pts[0], pts[1], pts[2], pts[3], pts[4]]), 'none', '#3a2506', 2.2);
    s += k.starN(80, 80, 12, 5, 5, -90, { fill: '#7a1118', stroke: '#2a1a05', w: 0.8 });
    s += k.crescent(80, 80, 6, { thick: 0.5, fill: '#fff0b8', stroke: 'none', tone: null });
    s += k.p('M52,58Q80,38 108,58', 'none', '#fff6cf', 3, 'opacity=".4"');
    s += k.sparkle(122, 44, 4.5, '#fff0b8') + k.sparkle(36, 68, 3, '#fff0b8');
    return s;
  },
  swords(k) {
    let s = k.glow(80, 78, 66, 'goldHi', 0.18);
    const blade = (rot) => {
      const g = STEEL(k);
      return `<g transform="translate(80 102) rotate(${rot}) scale(.74)">`
        + k.p('M-8,0L-8,-86L0,-112L8,-86L8,0Z', g, '#1a2230', 1.6)
        + k.p('M0,-108L0,-4', 'none', '#2b3748', 1.4) + k.p('M-4,-4V-84M4,-4V-84', 'none', '#fff', 0.6, 'opacity=".55"')
        + k.p('M-30,2Q0,-12 30,2L26,10Q0,-2 -26,10Z', GOLD(k, 'd'), '#2a1a05', 1.5)
        + k.c(-30, 5, 4.2, '#c42b38', '#2a1a05', 0.9) + k.c(30, 5, 4.2, '#c42b38', '#2a1a05', 0.9)
        + k.p('M-4.4,10V34Q0,38 4.4,34V10Z', '#2a1a12', '#0c0805', 1.1) + k.p('M-4,16H4M-4,22H4M-4,28H4', 'none', '#b98524', 0.9)
        + k.c(0, 40, 6.2, GOLD(k, 'd'), '#2a1a05', 1.3) + k.c(0, 40, 2.2, '#c42b38', 'none') + `</g>`;
    };
    s += blade(-34) + blade(34);
    // corona en el cruce
    s += k.glow(80, 40, 24, 'goldHi', 0.6);
    s += k.crown(80, 50, 36, { fill: GOLD(k), n: 5, h: 20, jewel: '#e24a55' });
    s += k.sparkle(26, 30, 3.4, '#fff') + k.sparkle(134, 32, 4, '#fff') + k.sparkle(80, 142, 3, '#cfe0f4');
    return s;
  },
  cups(k) {
    let s = k.glow(80, 76, 64, 'crimsonHi', 0.4);
    s += k.rays(80, 74, 38, 70, 14, { c: '#d9aa45', w: 0.8, wavy: false }).replace(/fill="#d9aa45"/g, 'fill="#d9aa45" fill-opacity=".25"');
    const gold = GOLD(k);
    // pie, nudo y copa
    s += k.p('M56,138Q80,126 104,138L108,146H52Z', gold, '#2a1a05', 1.5);
    s += k.p('M72,138L74,102H86L88,138Z', gold, '#2a1a05', 1.4);
    s += k.c(80, 108, 9, gold, '#2a1a05', 1.4) + k.c(80, 108, 3.6, '#e24a55', '#2a1a05', 0.8);
    s += k.p('M44,34H116Q118,64 100,82Q90,92 82,96H78Q70,92 60,82Q42,64 44,34Z', gold, '#2a1a05', 1.8);
    // vino
    s += k.p('M47,44H113Q113,64 98,78Q90,86 82,89H78Q70,86 62,78Q47,64 47,44Z', rgrad(k, [[0, '#e24a55'], [0.6, '#8a1020'], [1, '#3d0610']], 0.4, 0.3, 0.8), 'none', 0);
    s += k.p('M47,44Q80,52 113,44', 'none', '#ffb0b6', 1.4, 'opacity=".7"');
    s += k.p('M52,40Q60,38 66,36', 'none', '#fff', 2, 'opacity=".5"');
    s += k.p('M46,30H114', 'none', '#fff0b8', 2.2);
    // adornos grabados
    s += k.p('M52,60Q80,72 108,60', 'none', '#7a5214', 0.9, 'opacity=".8"');
    s += k.starN(80, 60, 6, 2.6, 4, -90, { fill: '#fff0b8', stroke: '#2a1a05', w: 0.6 });
    s += k.p('M44,34Q30,40 36,56Q40,66 52,68M116,34Q130,40 124,56Q120,66 108,68', 'none', '#e2b04a', 4) + k.p('M44,34Q30,40 36,56Q40,66 52,68M116,34Q130,40 124,56Q120,66 108,68', 'none', '#2a1a05', 1.1);
    s += k.sparkle(124, 28, 4.4, '#fff') + k.sparkle(36, 24, 3, '#ffd9dc') + k.sparkle(122, 100, 3, '#fff0b8');
    return s;
  },
  candle(k) {
    let s = k.glow(80, 56, 82, 'goldHi', 0.5) + k.glow(80, 54, 42, '#fff6cf', 0.85);
    // plato
    s += k.e(80, 140, 46, 9, '#3a2308', '#0c0805', 1) + k.p('M36,136Q80,152 124,136Q124,142 80,148Q36,142 36,136Z', GOLD(k), '#2a1a05', 1.4);
    s += k.e(80, 134, 46, 8.5, GOLD(k, 'd'), '#2a1a05', 1.4);
    // cuerpo de cera
    const body = 'M62,134L62,66Q62,62 66,62H94Q98,62 98,66L98,134Q80,142 62,134Z';
    s += k.p(body, lgrad(k, [[0, '#d8c9a0'], [0.25, '#fbf3d8'], [0.6, '#ecdfb4'], [1, '#a8966a']], 0, 0, 1, 0), '#2a1a05', 1.6);
    s += k.p('M64,66H96Q98,72 94,78Q92,92 88,84Q86,76 80,80Q76,90 72,76Q68,74 64,80Z', '#fffbe8', '#2a1a05', 1);
    s += k.p('M70,80Q70,98 72,104M90,84Q90,110 88,118', 'none', '#fff', 1.6, 'opacity=".6"');
    s += k.p('M66,96H74M66,110H72M88,100H94M86,122H94', 'none', '#7a6a42', 0.9, 'opacity=".5"');
    s += k.e(80, 62, 18, 3.4, '#f8eecb', '#2a1a05', 1);
    // pabilo y llama
    s += k.p('M80,62V54', 'none', '#1a1208', 1.8);
    s += k.p('M80,10C98,30 100,44 94,52C90,58 84,60 80,60C76,60 70,58 66,52C60,44 64,32 80,10Z', rgrad(k, [[0, '#fff'], [0.35, '#ffe08a'], [0.75, '#f08a1c'], [1, '#c4301a']], 0.5, 0.75, 0.6), '#7a2a08', 1.2);
    s += k.p('M80,30C88,40 88,50 84,55C82,58 78,58 76,55C72,50 74,40 80,30Z', rgrad(k, [[0, '#fff'], [1, '#ffe9a8']]), 'none', 0);
    s += k.p('M80,40C83,46 83,52 80,54C77,52 77,46 80,40Z', '#6aa8ff', 'none', 0, 'opacity=".55"');
    // chispas
    for (const [x, y, r] of [[52, 36, 3], [110, 26, 3.6], [100, 56, 2.4], [58, 18, 2.4]]) s += k.sparkle(x, y, r, '#ffe9a8');
    return s;
  },
  skull(k) {
    let s = k.glow(80, 70, 62, 'crimsonHi', 0.32);
    // tibias cruzadas
    // tibias cruzadas en X, simétricas, detrás de la mandíbula (los cuatro extremos asoman)
    for (const rot of [-56, 56]) s += `<g transform="translate(80 104) rotate(${rot})">${k.p('M0,-66V66', 'none', '#0a0708', 12) + k.p('M0,-66V66', 'none', '#ece0c0', 8.6) + k.p('M-2.4,-58V58', 'none', '#fff', 1.4, 'opacity=".5"')
      + [[0, -70], [0, 70]].map(([x, y]) => k.c(x - 5.4, y, 6.2, '#ece0c0', '#0a0708', 1.5) + k.c(x + 5.4, y, 6.2, '#ece0c0', '#0a0708', 1.5)).join('')}</g>`;
    // cráneo (algo más pequeño y más abajo para que no lo corte el marco)
    s += '<g transform="translate(80 70) scale(.88) translate(-80 -62)">';
    s += k.skull(80, 62, 96, { jaw: true, shade: true });
    // ojos encendidos
    s += k.c(66.5, 54, 6.5, rgrad(k, [[0, '#ffe08a'], [0.5, '#e8362d'], [1, '#5a0a10']]), 'none') + k.c(93.5, 54, 6.5, rgrad(k, [[0, '#ffe08a'], [0.5, '#e8362d'], [1, '#5a0a10']]), 'none');
    s += k.glow(66.5, 54, 16, 'crimsonHi', 0.5) + k.glow(93.5, 54, 16, 'crimsonHi', 0.5);
    s += k.p('M62,20Q80,10 98,20', 'none', '#fff', 2, 'opacity=".45"');
    s += '</g>';
    s += k.sparkle(126, 36, 3.2, '#ffd9dc') + k.sparkle(30, 100, 2.6, '#ffd9dc');
    return s;
  },
  moon(k) {
    let s = k.glow(72, 80, 70, '#8a9cff', 0.35);
    s += k.stars(14, 14, 132, 132, 22, 7, { c: '#fff0b8', big: 4, small: 1.1 });
    // halo y luna creciente con perfil
    s += k.c(78, 80, 52, 'none', '#d9aa45', 0.9, 'stroke-dasharray="1.4 5" opacity=".7"');
    const mid = uid('mk');
    k.defs.push(`<mask id="${mid}" maskUnits="userSpaceOnUse" x="0" y="0" width="160" height="160"><rect width="160" height="160" fill="#000"/><circle cx="72" cy="82" r="55" fill="#fff"/><circle cx="104" cy="70" r="46" fill="#000"/></mask>`);
    const moonFill = rgrad(k, [[0, '#fffbe8'], [0.55, '#e9dcab'], [1, '#a8966a']], 0.3, 0.45, 0.8);
    s += `<g mask="url(#${mid})">${k.c(72, 82, 55, moonFill, 'none') + k.c(72, 82, 55, k.pat('d3', 'goldLo'), 'none', 0, 'opacity=".32"')
      + k.c(40, 70, 7, '#cdbd88', 'none', 0, 'opacity=".5"') + k.c(48, 112, 9, '#cdbd88', 'none', 0, 'opacity=".45"') + k.c(34, 92, 4, '#cdbd88', 'none', 0, 'opacity=".5"') + k.c(72, 82, 55, 'none', '#2a1a05', 2.6) + k.c(104, 70, 46, 'none', '#2a1a05', 4.4)}</g>`;
    // rostro de perfil sobre el filo interior
    s += k.p('M53,52Q58,48 62,52', 'none', '#2a1a05', 1.5);
    s += k.p('M50,72Q54,75 58,72', 'none', '#2a1a05', 1.7) + k.l(50, 71, 47, 68, 0.8, '#2a1a05');
    s += k.p('M58,80L67,91L59,93', 'none', '#2a1a05', 1.6);
    s += k.p('M62,103Q68,108 63,113', 'none', '#2a1a05', 1.5);
    s += k.sparkle(120, 52, 6, '#fff') + k.sparkle(112, 112, 4, '#cfd8ff');
    return s;
  },
  star(k) {
    let s = k.glow(80, 80, 72, '#6fd0ff', 0.35);
    s += k.stars(12, 12, 136, 136, 26, 11, { c: '#bfe8ff', big: 3.4, small: 1 });
    // rayos largos
    s += k.rays(80, 80, 28, 74, 16, { c: '#cfeeff', w: 0.9, wavy: false }).replace(/fill="#cfeeff"/g, 'fill="#cfeeff" fill-opacity=".35"');
    // estrella de 8 puntas facetada
    const R = 58, r = 22;
    const pts = Array.from({ length: 16 }, (_, i) => { const a = rad(-90 + i * 22.5), rr = i % 2 ? r : (i % 4 === 0 ? R : R * 0.74); return [80 + Math.cos(a) * rr, 80 + Math.sin(a) * rr]; });
    s += k.p(poly(pts), 'none', '#6fd0ff', 5, 'opacity=".4"');
    for (let i = 0; i < 16; i += 2) {
      const a = pts[i], b = pts[(i + 1) % 16], c = pts[(i + 15) % 16];
      s += k.p(poly([[80, 80], a, b]), i % 4 === 0 ? '#f6dc8c' : '#d9a43a', '#2a1a05', 0.8) + k.p(poly([[80, 80], a, c]), i % 4 === 0 ? '#b98524' : '#8a5f16', '#2a1a05', 0.8);
    }
    s += k.p(poly(pts), 'none', '#2a1a05', 1.8);
    s += k.c(80, 80, 13, rgrad(k, [[0, '#fff'], [0.5, '#bfe8ff'], [1, '#3a7ab8']]), '#2a1a05', 1.4);
    s += k.starN(80, 80, 8, 3.4, 5, -90, { fill: '#fff', stroke: 'none' });
    s += k.sparkle(124, 30, 5, '#fff') + k.sparkle(30, 124, 4, '#fff') + k.sparkle(132, 118, 3, '#bfe8ff');
    return s;
  },
  sun(k) {
    let s = k.glow(80, 80, 80, '#ffd25a', 0.6);
    s += k.rays(80, 80, 40, 80, 24, { c: '#ffd25a', w: 1.2, wavy: true, amp: 3 });
    s += k.rays(80, 80, 40, 66, 24, { c: '#fff0b8', w: 0.6, wavy: false, rot: -82 });
    s += k.c(80, 80, 40, '#4a2a05', 'none') + k.c(80, 80, 38, rgrad(k, [[0, '#fff6cf'], [0.5, '#ffd25a'], [1, '#d9902a']], 0.42, 0.38, 0.75), '#2a1a05', 2);
    s += k.c(80, 80, 38, k.pat('d3', 'goldLo'), 'none', 0, 'opacity=".4"') + k.c(80, 80, 33, 'none', '#7a4a10', 0.9);
    s += k.faceBits(80, 80, 34, { closed: false, c: '#3a2005' });
    s += k.p('M52,62Q80,44 108,62', 'none', '#fff', 3, 'opacity=".45"');
    s += k.sparkle(26, 30, 4, '#fff') + k.sparkle(134, 130, 4.6, '#fff') + k.sparkle(136, 28, 3, '#fff0b8');
    return s;
  },
  fool(k) {
    let s = k.glow(80, 80, 74, '#d58cff', 0.4);
    s += k.rays(80, 84, 20, 76, 18, { c: '#f6dc8c', w: 0.7, wavy: false }).replace(/fill="#f6dc8c"/g, 'fill="#f6dc8c" fill-opacity=".18"');
    // gorro de bufón: tres puntas con cascabeles
    const cap = (d, c1, c2) => k.p(d, c1, '#2a1a05', 1.8) + k.clip(d, k.p('M0,0L160,160M-40,0L120,160M40,0L200,160M80,0L240,160M0,40L120,160', 'none', c2, 7, 'opacity=".5"'));
    s += cap('M80,62C54,56 30,50 16,26C14,22 20,20 24,24C40,38 60,38 80,46Z', '#c42b38', '#7a0a14');
    s += cap('M80,62C106,56 130,50 144,26C146,22 140,20 136,24C120,38 100,38 80,46Z', '#4a2a9a', '#2a1470');
    s += cap('M52,56C56,36 70,20 80,14C90,20 104,36 108,56Z', '#e0a528', '#8a5f16');
    s += k.p('M44,60Q80,40 116,60L112,72Q80,56 48,72Z', '#f6dc8c', '#2a1a05', 1.6);
    for (const [x, y, r] of [[22, 22, 7], [138, 22, 7], [80, 14, 7.6]]) { s += k.c(x, y, r, GOLD(k, 'd'), '#2a1a05', 1.3) + k.c(x - 2, y - 2.4, r * 0.28, '#fff', 'none', 0, 'opacity=".8"') + k.p(`M${x - r * 0.55},${y + 1}H${x + r * 0.55}`, 'none', '#2a1a05', 0.9); }
    // máscara sonriente
    s += k.p('M36,76Q80,64 124,76Q130,102 112,124Q96,142 80,142Q64,142 48,124Q30,102 36,76Z', rgrad(k, [[0, '#fffbe8'], [0.7, '#eadfb4'], [1, '#b8a46a']], 0.5, 0.4, 0.7), '#2a1a05', 1.8);
    s += k.p('M44,92Q58,82 70,92Q58,100 44,92Z', '#1a1208', '#2a1a05', 1) + k.p('M90,92Q102,82 116,92Q102,100 90,92Z', '#1a1208', '#2a1a05', 1);
    s += k.c(58, 91, 2.4, '#f6dc8c', 'none') + k.c(102, 91, 2.4, '#f6dc8c', 'none');
    s += k.p('M42,82Q56,70 72,80M88,80Q104,70 118,82', 'none', '#2a1a05', 2.2);
    s += k.p('M76,98L72,110Q80,114 88,110L84,98', 'none', '#2a1a05', 1.1);
    s += k.p('M52,114Q80,138 108,114Q80,124 52,114Z', '#7a0a14', '#2a1a05', 1.6) + k.p('M60,118H100', 'none', '#fff', 1.6, 'opacity=".8"');
    s += k.p('M46,108Q48,114 54,116M114,108Q112,114 106,116', 'none', '#2a1a05', 1.1);
    s += k.c(52, 104, 5, '#e24a55', 'none', 0, 'opacity=".5"') + k.c(108, 104, 5, '#e24a55', 'none', 0, 'opacity=".5"');
    s += k.p('M54,76Q80,70 106,76', 'none', '#fff', 2, 'opacity=".45"');
    s += k.sparkle(26, 114, 4, '#f6dc8c') + k.sparkle(136, 112, 4, '#f6dc8c');
    return s;
  },
  wheel(k) {
    let s = k.glow(80, 80, 78, '#5fe0d0', 0.38);
    s += k.rays(80, 80, 56, 80, 24, { c: '#5fe0d0', w: 0.8, wavy: true, amp: 2 }).replace(/fill="#5fe0d0"/g, 'fill="#5fe0d0" fill-opacity=".4"');
    const gold = GOLD(k, 'd');
    // pomos de los radios
    for (let i = 0; i < 8; i++) { const a = rad(i * 45 - 90); s += k.l(80 + Math.cos(a) * 50, 80 + Math.sin(a) * 50, 80 + Math.cos(a) * 66, 80 + Math.sin(a) * 66, 5.4, '#2a1a05') + k.l(80 + Math.cos(a) * 50, 80 + Math.sin(a) * 50, 80 + Math.cos(a) * 66, 80 + Math.sin(a) * 66, 3.4, '#d9aa45'); s += k.c(80 + Math.cos(a) * 68, 80 + Math.sin(a) * 68, 4.4, gold, '#2a1a05', 1); }
    // aro
    s += k.c(80, 80, 54, '#2a1a05', 'none') + k.c(80, 80, 52, gold, '#2a1a05', 1.6);
    // cuñas
    for (let i = 0; i < 8; i++) {
      const a0 = rad(i * 45 - 90 - 22.5), a1 = rad(i * 45 - 90 + 22.5);
      const d = `M80,80L${f1(80 + Math.cos(a0) * 44)},${f1(80 + Math.sin(a0) * 44)}A44,44 0 0 1 ${f1(80 + Math.cos(a1) * 44)},${f1(80 + Math.sin(a1) * 44)}Z`;
      s += k.p(d, i % 2 ? '#5a1230' : '#12306a', '#2a1a05', 1);
      const am = (a0 + a1) / 2;
      s += k.c(80 + Math.cos(am) * 31, 80 + Math.sin(am) * 31, 3.4, i % 2 ? '#f6dc8c' : '#bfe8ff', 'none');
    }
    s += k.c(80, 80, 44, 'none', '#f6dc8c', 0.9, 'opacity=".7"');
    // buje con ojo
    s += k.c(80, 80, 17, gold, '#2a1a05', 1.6) + k.c(80, 80, 13, '#0a0708', '#d9aa45', 1);
    s += k.eye(80, 80, 21, { iris: '#5fe0d0', lashes: false, lid: false, c: '#f6dc8c', pupil: '#05070a' });
    s += k.p('M44,50Q80,24 116,50', 'none', '#fff', 3, 'opacity=".35"');
    s += k.sparkle(130, 30, 4.4, '#fff') + k.sparkle(28, 132, 4, '#bff8ef');
    return s;
  },
  // El Mundo: corona de laurel, esfera celeste con meridianos y las cuatro estrellas (símbolo del bote)
  world(k) {
    let s = k.glow(80, 80, 78, '#ffd36a', 0.45);
    s += k.rays(80, 80, 40, 80, 28, { c: '#ffe08a', w: 0.8, wavy: true, amp: 2 }).replace(/fill="#ffe08a"/g, 'fill="#ffe08a" fill-opacity=".34"');
    const gold = GOLD(k, 'd');
    // corona de laurel (hojas a lo largo de una elipse)
    for (let i = 0; i < 26; i++) {
      const a = rad(-90 + (i / 26) * 360), cx = 80 + Math.cos(a) * 52, cy = 82 + Math.sin(a) * 58, rot = (a * 180) / Math.PI + 90 + (i % 2 ? 24 : -24);
      s += `<g transform="translate(${f1(cx)} ${f1(cy)}) rotate(${f1(rot)})">` + k.p('M0,-7Q4.4,-1 0,7Q-4.4,-1 0,-7Z', i % 2 ? '#3c9a4a' : '#59b85a', '#12361a', 0.7) + k.p('M0,-6V6', 'none', '#bff0b0', 0.5, 'opacity=".6"') + '</g>';
    }
    for (const [x, y] of [[80, 24], [80, 140]]) s += k.c(x, y, 5, '#c0182c', '#2a1a05', 1) + k.c(x - 1.4, y - 1.6, 1.4, '#fff', 'none', 0, 'opacity=".7"');
    // esfera
    s += k.c(80, 82, 33, '#2a1a05', 'none') + k.c(80, 82, 31, rgrad(k, [[0, '#9fd8ff'], [0.55, '#2f6fc2'], [1, '#0f2858']], 0.38, 0.34, 0.8), '#2a1a05', 1.6);
    s += k.p('M49,82H111M80,51V113', 'none', '#cfe8ff', 0.8, 'opacity=".55"');
    s += `<ellipse cx="80" cy="82" rx="14" ry="31" fill="none" stroke="#cfe8ff" stroke-width=".8" opacity=".55"/><ellipse cx="80" cy="82" rx="31" ry="13" fill="none" stroke="#cfe8ff" stroke-width=".8" opacity=".5"/>`;
    s += k.p('M58,70Q66,62 76,66Q72,76 62,76ZM88,92Q98,86 104,94Q98,104 90,100Z', '#e2c25a', '#2a1a05', 0.8, 'opacity=".9"');
    s += k.p('M62,66Q80,54 98,66', 'none', '#fff', 2.4, 'opacity=".4"');
    // cuatro vivientes (estrellas en las esquinas de la corona)
    for (const [x, y] of [[30, 30], [130, 30], [30, 134], [130, 134]]) s += k.star4(x, y, 7.4, { fill: '#fff0b8', stroke: '#2a1a05', w: 0.6, fat: 0.22 });
    // cinta
    s += k.p('M44,108Q80,126 116,108Q122,116 116,122Q80,140 44,122Q38,116 44,108Z', '#b0102a', '#2a1a05', 1.4);
    s += k.p('M52,114Q80,128 108,114', 'none', '#ff8a96', 1, 'opacity=".7"');
    s += k.sparkle(132, 48, 4.4, '#fff') + k.sparkle(26, 110, 4, '#fff0b8');
    return s;
  },
};

const BASES = {
  coins: { c0: '#6a4a10', c1: '#2a1c06', edge: '#d9aa45' },
  swords: { c0: '#34506e', c1: '#0f1824', edge: '#c9d6e6' },
  cups: { c0: '#6a1a3a', c1: '#240814', edge: '#e2b04a' },
  candle: { c0: '#6a3a0a', c1: '#241005', edge: '#f1c964' },
  skull: { c0: '#5a1018', c1: '#1a0508', edge: '#d9aa45' },
  moon: { c0: '#3a3c9a', c1: '#0e0f34', edge: '#cfd8ff' },
  star: { c0: '#1a5a86', c1: '#071a2c', edge: '#9ee0ff' },
  sun: { c0: '#a45a0a', c1: '#3a1a05', edge: '#ffe08a' },
  fool: { c0: '#6a2a9a', c1: '#1c0a34', edge: '#f6dc8c', glow: '#e58cff' },
  wheel: { c0: '#0e5a66', c1: '#061a24', edge: '#9ef0e2', glow: '#5fe0d0' },
  world: { c0: '#8a6a10', c1: '#2a1a05', edge: '#ffe08a', glow: '#ffd36a' },
};

export const slotSymbolSVG = memoArt(function slotSymbolSVG(id, { bare = false } = {}) {
  const em = EMBLEM[id];
  if (!em) throw new Error('Símbolo desconocido: ' + id);
  const k = makeKit('noir');
  if (bare) return wrap(k, em(k));
  const b = BASES[id];
  const t = tile(k, { c0: b.c0, c1: b.c1, edge: b.edge });
  const body = t.open + `<g clip-path="url(#${t.id})">${em(k)}</g>` + frame(k, t, { glow: b.glow });
  return wrap(k, body);
}, { key: (id, o = {}) => id + (o.bare ? ':b' : '') });

export const SLOT_SYMBOL_SIZE = W;
