// Arcanos 0–10. Cada escena dibuja en un lienzo de 240×360 con un «kit» (ver core.js).
import { f1, rng, rad, smooth, poly } from './core.js';

// ---- ayudantes de figuras ----
export const limb = (k, pts, w, fill, tone = 'd2', col = 'fg') =>
  k.sm(pts, w + 1.8, k.T.fg) + k.sm(pts, w, fill ?? k.T.fill) + (tone ? k.sm(pts, w * 0.9, k.pat(tone, col), 'opacity=".7"') : '');
export const hand = (k, x, y, r = 2.4) => k.c(x, y, r, k.T.fill, k.T.fg, 0.9);
export const shoe = (k, x, y, dir = 1, fill) => k.p(`M${f1(x - 5 * dir)},${f1(y - 4)}L${f1(x + 3 * dir)},${f1(y - 4)}Q${f1(x + 9 * dir)},${f1(y - 3)} ${f1(x + 13 * dir)},${f1(y - 6)}Q${f1(x + 13 * dir)},${f1(y + 2)} ${f1(x + 4 * dir)},${f1(y + 2)}L${f1(x - 5 * dir)},${f1(y + 2)}Z`, fill ?? k.T.fg, k.T.fg, 1);
// vestido/bata acampanada. top: [xl,xr,y], bottom: [xl,xr,y]
export const gown = (k, top, bot, o = {}) => {
  const { fill = k.T.fill, tone = 'v2', folds = 6, curve = 0.15, col = 'fg', w = 1.2 } = o;
  const [tl, tr, ty] = top, [bl, br, by] = bot, h = by - ty;
  const d = `M${f1(tl)},${f1(ty)}C${f1(tl - (bl - tl) * -0.1)},${f1(ty + h * 0.4)} ${f1(bl + (tl - bl) * 0.5)},${f1(ty + h * 0.7)} ${f1(bl)},${f1(by)}Q${f1((bl + br) / 2)},${f1(by + h * curve * 0.25)} ${f1(br)},${f1(by)}C${f1(br + (tr - br) * 0.5)},${f1(ty + h * 0.7)} ${f1(tr + (br - tr) * 0.1)},${f1(ty + h * 0.4)} ${f1(tr)},${f1(ty)}Z`;
  let s = k.obj(d, tone, { fill, col, w });
  const folds_ = [];
  for (let i = 1; i < folds; i++) {
    const t = i / folds, x0 = tl + (tr - tl) * t, x1 = bl + (br - bl) * t;
    folds_.push(k.p(`M${f1(x0)},${f1(ty + 4)}Q${f1((x0 + x1) / 2 + (t - 0.5) * 6)},${f1(ty + h * 0.55)} ${f1(x1)},${f1(by - 1)}`, 'none', k.T.fg, 0.55));
  }
  return s + k.clip(d, folds_.join('')) + k.p(`M${f1(bl)},${f1(by)}Q${f1((bl + br) / 2)},${f1(by + h * curve * 0.25)} ${f1(br)},${f1(by)}`, 'none', k.T.fg, 1.4);
};
export const dog = (k, x, y, s = 1, o = {}) => {
  const { flip = false } = o;
  const g = k.obj('M-16,-14C-8,-22 12,-22 18,-14C22,-8 20,-2 14,-2L-12,-2C-18,-4 -20,-10 -16,-14Z', 'd3', { fill: k.T.fill })
    + k.obj('M-14,-14C-24,-20 -30,-30 -26,-34C-22,-34 -18,-26 -12,-18Z', 'd3', { fill: k.T.fill })
    + k.obj('M14,-14L20,-26C22,-32 28,-32 30,-28L38,-24C40,-20 36,-17 32,-18L26,-14Z', 'd3', { fill: k.T.fill })
    + k.p('M20,-28L16,-36L24,-31Z', k.T.fg, k.T.fg, 0.8) + k.c(28, -25, 1.1, k.T.fg, 'none') + k.c(38.5, -22.5, 1.6, k.T.fg, 'none')
    + k.p('M10,-4L8,0L14,0L15,-4M-10,-4L-12,0L-6,0L-6,-4', k.T.fill, k.T.fg, 1)
    + k.p('M-22,-8Q-30,-12 -29,-20', 'none', k.T.fg, 1.2) + k.l(16, -2, 24, -9, 3, k.T.fg) + k.l(16, -2, 24, -9, 1.6, k.T.fill);
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${flip ? -s : s} ${s})">${g}</g>`;
};
const book = (k, x, y, w, h) => k.r(x, y, w, h, k.T.crimson, k.T.fg, 1);

// ---------- 0 El Loco ----------
export function fool(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 210, { n: 28, a: 1.1, b: 0.1, wob: 0.8 });
  s += k.cloud(46, 62, 72, 26, { seed: 3 }) + k.cloud(206, 150, 52, 20, { seed: 8 });
  s += k.sun(168, 80, 20, { face: true });
  s += k.mountains(212, -10, 250, 5, 4, { hgt: 62, base: 270, snow: true });
  s += k.p('M-4,214Q60,200 120,216T250,212L250,260L-4,260Z', k.pat('h2'), T.fg, 0.8);
  // acantilado
  const cliff = 'M-4,364L-4,254C30,250 80,252 150,256L158,266L150,288L162,312L150,334L168,364Z';
  s += k.obj(cliff, 'v2', { fill: T.fill2, w: 1.5 });
  s += k.clip(cliff, [[20, 280, 60, 330], [90, 270, 100, 330], [130, 290, 120, 340], [50, 300, 40, 350]].map(([x, y, a, b]) => k.pl([[x, y], [x + 8, y + 24], [x - 4, b - 20]], 0.8)).join('') + k.gl(0, 256, 170, 108, { n: 14, a: 0.2, b: 1.2, c: T.fg, op: 0.7 }));
  s += k.grass(0, 150, 256, 5, { h: 8 });
  s += k.sky(156, 262, 90, 100, { n: 14, a: 0.6, b: 0.1, wob: 1.5 }) + k.cloud(204, 296, 70, 24, { seed: 22 }) + k.cloud(192, 336, 90, 28, { seed: 31 }) + k.sparkle(222, 270, 2.4);
  // perro
  s += dog(k, 52, 254, 1.05);
  // pierna trasera / delantera
  s += limb(k, [[106, 204], [100, 228], [94, 246]], 8.5, T.fill, 'b3') + shoe(k, 96, 254, 1, T.crimson);
  s += limb(k, [[122, 204], [138, 222], [148, 238]], 8.5, T.fill, 'v1') + shoe(k, 150, 244, 1, T.crimson);
  // túnica arlequín
  const tun = 'M96,160C100,156 124,156 128,160L132,208C124,214 100,214 92,208Z';
  s += k.obj(tun, null, { fill: T.fill, w: 1.4 });
  let dia = '';
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const cx = 90 + i * 9 + (j % 2) * 4.5, cy = 156 + j * 9; if ((i + j) % 2) dia += k.p(`M${cx},${cy - 5}L${cx + 5},${cy}L${cx},${cy + 5}L${cx - 5},${cy}Z`, (i + j) % 4 === 1 ? T.crimson : k.pat('d3'), T.fg, 0.4); }
  s += k.clip(tun, dia) + k.p('M92,208C100,214 124,214 132,208', 'none', T.fg, 1.4);
  // gorguera
  s += k.p('M94,158l4,6l4,-5l4,6l4,-6l4,6l4,-5l4,6l4,-5l-2,-5Z', T.bone, T.fg, 0.9);
  // brazos
  s += limb(k, [[98, 168], [88, 186], [97, 178]], 7, T.fill, 'd3') + hand(k, 98, 175);
  s += limb(k, [[126, 168], [146, 158], [152, 140]], 7, T.fill, 'd3') + hand(k, 153, 136);
  // bastón con hatillo
  s += k.l(46, 100, 100, 182, 2.4, T.fg) + k.l(46, 100, 100, 182, 1.2, T.fill2);
  s += k.obj('M34,92C26,102 30,118 42,118C54,118 58,104 52,94C46,88 38,88 34,92Z', 'd3', { fill: T.fill }) + k.p('M36,92Q43,98 52,94', 'none', T.fg, 0.8) + k.skull(43, 106, 14, { jaw: false, shade: false });
  s += k.l(41, 90, 47, 98, 1.5, T.fg);
  // rosa blanca
  s += k.l(153, 134, 150, 144, 1, T.fg) + k.leaf(151, 142, 8, 30, { fill: T.fill }) + k.rose(155, 126, 6.2, { c: T.bone, hi: T.fill });
  // cabeza con gorro
  s += k.face(112, 138, 11, { hair: null, old: false });
  s += k.obj('M100,134C96,122 104,116 112,116C120,116 128,122 124,134C118,130 106,130 100,134Z', 'd3', { fill: T.crimson, col: 'bl' });
  s += k.p('M101,126C90,122 84,116 78,104C76,100 82,100 86,104C92,110 96,114 104,120', T.fill, T.fg, 1.2) + k.p('M123,124C134,118 142,118 150,106C152,102 146,100 142,104C138,112 130,114 120,118', k.pat('d3'), T.fg, 1.2);
  s += k.p('M110,117C108,106 112,98 120,92C124,90 126,94 124,98C120,104 118,110 116,117Z', T.fill, T.fg, 1.2);
  s += k.c(79, 102, 3, T.goldHi, T.fg, 0.8) + k.c(149, 104, 3, T.goldHi, T.fg, 0.8) + k.c(122, 91, 3, T.goldHi, T.fg, 0.8);
  s += k.sparkle(30, 140, 3) + k.sparkle(206, 108, 2.6);
  return s;
}

// ---------- 1 El Mago ----------
export function magician(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 300, { n: 30, a: 1.2, b: 0.15, wob: 0.8 });
  s += k.rays(120, 120, 40, 240, 28, { c: T.gold, w: 0.8, fillS: false });
  s += k.glow(120, 120, 120, 'goldHi', 0.4);
  // jardín
  s += k.p('M-4,300L-4,282Q60,270 120,280T244,276L244,364L-4,364Z', k.pat('d2'), T.fg, 1);
  for (let i = 0; i < 9; i++) { const x = 10 + i * 27, y = 284 + (i % 3) * 5; s += k.leaf(x, y + 8, 14, -75 - (i % 2) * 30, { fill: T.fill }) + k.rose(x, y - 2, 5.5) + k.l(x, y + 3, x, y + 14, 0.8); }
  // mesa
  s += k.obj('M52,230L188,230L196,340L44,340Z', 'v2', { fill: T.fill2, w: 1.4 });
  s += k.p('M44,340Q70,332 120,340T196,340', 'none', T.fg, 1.2);
  for (let i = 0; i < 6; i++) s += k.p(`M${60 + i * 24},232Q${64 + i * 24},${290} ${58 + i * 24},${338}`, 'none', T.fg, 0.5);
  s += k.p('M44,230L196,230L190,222L50,222Z', T.fill, T.fg, 1.4) + k.l(52, 236, 188, 236, 0.5);
  s += k.skull(120, 292, 36, { jaw: true }) + k.p('M84,268l12,0M144,268l12,0', 'none', T.gold, 1.2);
  // artículos en la mesa
  s += k.cup(76, 222, 1.1) + k.sword(104, 224, 22, { rot: 0 }) + k.wand(128, 206, 134, 222) + k.coin(160, 212, 9);
  // figura
  s += gown(k, [92, 148, 138], [74, 166, 232], { fill: T.fill, tone: 'd2', folds: 7 });
  // manto carmesí
  const cloak = 'M92,140C74,170 70,206 76,232L92,232C90,200 98,170 106,146ZM148,140C166,170 170,206 164,232L148,232C150,200 142,170 134,146Z';
  s += k.obj(cloak, 'd3', { fill: T.crimson, col: 'bl', w: 1.2 });
  s += k.c(120, 146, 4, T.goldHi, T.fg, 0.8);
  // cinturón serpiente
  s += k.c(120, 182, 14, 'none', T.fg, 2.4) + k.c(120, 182, 14, 'none', T.fill2, 1.2) + k.c(120, 182, 14, 'none', T.fg, 1.8, 'stroke-dasharray="0.7 2.6"') + k.p('M132,176l5,-3l-1,6Z', T.fill, T.fg, 0.8);
  // brazos
  s += limb(k, [[134, 146], [152, 126], [160, 102]], 8, T.fill, 'd3') + hand(k, 160, 98, 3);
  s += limb(k, [[106, 146], [90, 168], [86, 198]], 8, T.fill, 'd3') + hand(k, 86, 202, 3) + k.l(86, 205, 85, 212, 1.4, T.fg);
  s += k.wand(158, 102, 176, 60) + k.star4(177, 56, 7, { fill: T.goldHi });
  // cabeza
  s += k.face(120, 118, 12, { hair: 'short' });
  s += k.p('M104,110C106,100 134,100 136,110', T.fill, T.fg, 1.2);
  s += k.p('M98,110Q120,104 142,110Q120,114 98,110Z', T.fill2, T.fg, 1.2);
  s += k.lemniscate(120, 86, 40, T.fg, 2.4) + k.lemniscate(120, 86, 40, T.goldHi, 1);
  s += k.sparkle(52, 120, 3) + k.sparkle(196, 150, 3);
  return s;
}

// ---------- 2 La Sacerdotisa ----------
export function high_priestess(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 36, a: 1.5, b: 0.9, wob: 0.6 });
  // velo con granadas
  s += k.r(52, 52, 136, 250, T.fill2, T.fg, 1.2) + k.p('M52,52H188V302H52Z', k.pat('y2', 'mid'), 'none', 0, 'opacity=".7"');
  for (let j = 0; j < 7; j++) for (let i = 0; i < 4; i++) { const x = 70 + i * 34 + (j % 2) * 17, y = 76 + j * 34; if (x < 182) s += k.c(x, y, 7.5, T.crimson, T.fg, 0.8) + k.p(`M${x - 3},${y - 7}l1.5,-3l1.5,2l1.5,-2l1.5,3`, T.goldHi, T.fg, 0.5) + k.p(`M${x - 4},${y - 1}q4,5 8,0`, 'none', T.fg, 0.4); }
  s += k.p('M52,52Q70,66 88,52T124,52T160,52T188,52', T.fg, T.fg, 1);
  // pilares
  s += k.pillar(18, 70, 32, 236, { tone: 'v4', fill: T.fill2, col: 'fg' }) + k.pillar(190, 70, 32, 236, { tone: null, fill: T.bone });
  s += k.text(34, 100, 'B', 15, { c: T.bone, w: 700 }) + k.text(206, 100, 'J', 15, { c: T.fg, w: 700 });
  // ojo en triángulo
  s += k.glow(120, 40, 34, 'goldHi', 0.6) + k.p('M120,16L142,52L98,52Z', T.fill, T.fg, 1.4) + k.eye(120, 40, 20, { lashes: false, lid: false }) + k.rays(120, 38, 20, 34, 16, { c: T.gold, w: 0.7 });
  // figura sentada
  s += gown(k, [92, 148, 150], [46, 194, 304], { fill: T.fill, tone: 'v3', folds: 9 });
  s += k.p('M92,150C84,190 72,260 56,300M148,150C156,190 168,260 184,300', 'none', T.fg, 1);
  // agua en el borde
  s += k.water(30, 292, 180, 18, { n: 3, seed: 2 });
  // cruz del pecho + toca
  s += k.p('M114,178h12M120,166v26', 'none', T.fg, 3) + k.p('M114,178h12M120,166v26', 'none', T.goldHi, 1.6);
  s += k.p('M96,140Q120,158 144,140L148,152Q120,172 92,152Z', k.pat('d3'), T.fg, 1);
  // pergamino
  s += k.p('M108,212L152,206L154,236L110,242Z', T.bone, T.fg, 1.2) + k.l(114, 218, 146, 214, 0.5) + k.l(114, 226, 148, 222, 0.5) + k.l(114, 234, 144, 230, 0.5) + k.c(108, 227, 4.5, T.fill, T.fg, 1) + k.c(154, 221, 4.5, T.fill, T.fg, 1);
  // cabeza + tocado lunar
  s += k.face(120, 120, 11.5, { hair: 'long2', closed: true });
  s += k.p('M96,118Q120,92 144,118Q120,104 96,118Z', T.fill, T.fg, 1.2);
  s += k.crescent(98, 92, 17, { rot: 14, dir: 1, thick: 0.55, fill: T.bone, tone: null }) + k.crescent(142, 92, 17, { rot: -14, dir: -1, thick: 0.55, fill: T.bone, tone: null });
  s += k.c(120, 90, 11, T.goldHi, T.fg, 1.2) + k.c(120, 90, 7, 'none', T.fg, 0.5) + k.c(120, 90, 11, k.pat('d3', 'goldLo'), 'none', 0, 'opacity=".5"');
  s += k.crescent(120, 300, 18, { rot: 90, thick: 0.6, fill: T.bone, tone: null }) + k.sparkle(70, 20, 3) + k.sparkle(180, 24, 2.6);
  return s;
}

// ---------- 3 La Emperatriz ----------
export function empress(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 260, { n: 24, a: 0.9, b: 0.1, wob: 0.8 });
  s += k.glow(120, 110, 120, 'goldHi', 0.45) + k.rays(120, 110, 50, 200, 24, { c: T.gold, w: 0.8, fillS: false });
  s += k.mountains(230, -10, 250, 4, 21, { hgt: 40, base: 280 });
  s += k.tree(26, 270, 110, { seed: 3, fruit: T.crimson }) + k.tree(214, 270, 120, { seed: 7, fruit: T.crimson }) + k.tree(54, 258, 70, { seed: 9 });
  // cascada
  s += k.p('M190,260L196,230L204,230L204,264Z', T.fill, T.fg, 0.8) + k.gl(190, 232, 14, 34, { n: 6, a: 0.3, b: 0.9, dir: 'v' });
  // suelo/trigo
  s += k.p('M-4,300Q60,282 120,292T244,288L244,364L-4,364Z', k.pat('d3'), T.fg, 1);
  for (let i = 0; i < 16; i++) { const x = 6 + i * 15.5, y = 304 + (i % 3) * 8; s += k.l(x, y + 26, x + (i % 2 ? 2 : -2), y - 18, 0.8) + Array.from({ length: 5 }, (_, j) => k.p(`M${x + (i % 2 ? 2 : -2)},${y - 18 + j * 4}l-3,-3M${x + (i % 2 ? 2 : -2)},${y - 18 + j * 4}l3,-3`, 'none', T.gold, 1.1)).join('') + k.c(x + (i % 2 ? 2 : -2), y - 21, 1.6, T.gold, 'none'); }
  // trono con cojín
  s += k.obj('M70,300C60,230 66,140 100,112C120,104 120,104 140,112C174,140 180,230 170,300Z', 'd2', { fill: T.fill2, w: 1.6 });
  s += k.obj('M82,290C78,226 84,160 108,128L132,128C156,160 162,226 158,290Z', 'x2', { fill: T.crimson, col: 'bl', w: 1.2 });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) s += k.c(98 + i * 15, 140 + j * 24 + (i % 2) * 8, 1.4, T.goldHi, 'none');
  // vestido
  s += gown(k, [96, 144, 150], [60, 180, 304], { fill: T.fill, tone: 'v2', folds: 8 });
  for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) s += k.c(80 + i * 26 + (j % 2) * 12, 200 + j * 18, 4.4, T.crimson, T.fg, 0.6) + k.p(`M${78 + i * 26 + (j % 2) * 12},${196 + j * 18}l1.5,-2l1,1.5l1,-1.5l1.5,2`, 'none', T.fg, 0.4);
  s += k.p('M96,150Q120,174 144,150L146,162Q120,186 94,162Z', T.fill, T.fg, 1.1) + k.rose(120, 178, 5);
  // brazos y cetro
  s += limb(k, [[100, 156], [88, 180], [86, 202]], 8, T.fill, 'd3') + hand(k, 86, 205, 3);
  s += limb(k, [[140, 156], [152, 180], [160, 200]], 8, T.fill, 'd3') + hand(k, 160, 203, 3);
  s += k.l(86, 330, 86, 170, 3.4, T.fg) + k.l(86, 330, 86, 170, 1.8, T.goldHi) + k.c(86, 160, 8, T.goldHi, T.fg, 1.2) + k.c(86, 160, 4.5, 'none', T.fg, 0.7) + k.l(86, 152, 86, 146, 1.5);
  s += k.sparkle(86, 140, 2.5);
  // escudo con corazón
  s += k.obj('M156,300L196,300L196,326C196,342 176,348 176,348C176,348 156,342 156,326Z', 'd3', { fill: T.fill, w: 1.4 }) + k.p('M176,334C168,327 164,320 168,315C171,312 175,314 176,318C177,314 181,312 184,315C188,320 184,327 176,334Z', T.crimson, T.fg, 0.8);
  // cabeza, corona de estrellas
  s += k.face(120, 128, 12, { hair: 'long', closed: false });
  s += k.p('M104,122Q120,108 136,122', T.goldHi, T.fg, 1.2);
  for (let i = 0; i < 7; i++) { const a = rad(-170 + i * 26.6), x = 120 + Math.cos(a) * 20, y = 118 + Math.sin(a) * 14; s += k.starN(x, y, 4.2, 1.8, 5, -90, { fill: T.goldHi, w: 0.5 }); }
  s += k.glow(120, 108, 28, 'goldHi', 0.5);
  s += k.sparkle(30, 40, 3);
  return s;
}

// ---------- 4 El Emperador ----------
export function emperor(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 36, a: 1.3, b: 0.2, wob: 0.8 });
  s += k.glow(120, 120, 130, 'crimsonHi', 0.4);
  s += k.rays(120, 140, 60, 250, 30, { c: T.gold, w: 0.8, fillS: false });
  s += k.mountains(210, -10, 250, 5, 31, { hgt: 78, base: 330 });
  s += k.p('M-4,306L244,306L244,364L-4,364Z', k.pat('d3'), T.fg, 1);
  // trono
  s += k.obj('M62,306L62,90L84,70L156,70L178,90L178,306Z', 'x2', { fill: T.fill2, w: 1.8, col: 'mid' });
  s += k.obj('M50,306L50,196L72,196L72,306Z M168,306L168,196L190,196L190,306Z', 'v3', { fill: T.fill2 });
  for (const x of [61, 179]) { // cabezas de carnero en los reposabrazos
    const sx = x < 120 ? 1 : -1;
    s += k.p(`M${x},192C${x - 12 * sx},196 ${x - 14 * sx},178 ${x - 4 * sx},176C${x + 4 * sx},176 ${x + 4 * sx},186 ${x - 2 * sx},188`, 'none', T.fg, 3.4) + k.p(`M${x},192C${x - 12 * sx},196 ${x - 14 * sx},178 ${x - 4 * sx},176C${x + 4 * sx},176 ${x + 4 * sx},186 ${x - 2 * sx},188`, 'none', T.goldHi, 1.6) + k.e(x, 196, 8, 6, T.fill, T.fg, 1) + k.c(x - 2 * sx, 195, 1, T.fg, 'none');
  }
  // piernas / manto
  s += k.obj('M82,226L72,306L168,306L158,226Z', 'd3', { fill: T.crimson, col: 'bl', w: 1.3 });
  s += k.l(120, 232, 120, 306, 0.6, T.fg) + k.l(100, 232, 94, 306, 0.5) + k.l(140, 232, 146, 306, 0.5);
  s += limb(k, [[100, 226], [96, 270], [98, 300]], 12, T.fill2, 'd2') + limb(k, [[140, 226], [144, 270], [142, 300]], 12, T.fill2, 'd2') + shoe(k, 98, 306, -1, T.fg) + shoe(k, 142, 306, 1, T.fg);
  // torso armadura
  const tor = 'M82,150C86,140 154,140 158,150L152,232L88,232Z';
  s += k.obj(tor, null, { fill: T.fill2, w: 1.5 });
  let scales = ''; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) scales += k.p(`M${86 + i * 9 + (j % 2) * 4.5},${156 + j * 10}q4.5,9 9,0`, 'none', T.fg, 0.55);
  s += k.clip(tor, scales) + k.l(120, 150, 120, 232, 0.8) + k.p('M88,228Q120,236 152,228', 'none', T.fg, 1.4);
  s += k.p('M82,150Q120,136 158,150L158,166Q120,156 82,166Z', T.fill, T.fg, 1.3) + k.c(120, 164, 5, T.crimsonHi, T.fg, 1);
  // capa/manto sobre hombros
  s += k.obj('M82,150C70,166 66,196 70,232L82,232L88,160Z M158,150C170,166 174,196 170,232L158,232L152,160Z', 'd3', { fill: T.crimson, col: 'bl' });
  // brazos
  s += limb(k, [[88, 154], [68, 176], [60, 156]], 11, T.fill2, 'd2') + hand(k, 59, 150, 4);
  s += limb(k, [[152, 154], [172, 180], [178, 204]], 11, T.fill2, 'd2') + hand(k, 179, 207, 4);
  // ankh/cetro
  s += k.l(56, 238, 58, 134, 3, T.fg) + k.l(56, 238, 58, 134, 1.4, T.goldHi) + k.p('M58,134C48,128 50,114 58,112C66,114 68,128 58,134Z', 'none', T.fg, 3.4) + k.p('M58,134C48,128 50,114 58,112C66,114 68,128 58,134Z', 'none', T.goldHi, 1.6) + k.l(50, 140, 66, 140, 3, T.fg) + k.l(50, 140, 66, 140, 1.4, T.goldHi);
  // orbe
  s += k.c(180, 190, 9.5, T.goldHi, T.fg, 1.3) + k.c(180, 190, 9.5, k.pat('d3', 'goldLo'), 'none', 0, 'opacity=".6"') + k.l(172, 190, 188, 190, 0.6) + k.p('M180,180l0,-8M176,176l8,0', 'none', T.fg, 2);
  // cabeza con barba y corona
  s += k.face(120, 122, 13, { beard: true, old: true, hair: 'short' });
  s += k.crown(120, 108, 30, { n: 5, h: 22 });
  s += k.sparkle(30, 60, 3) + k.sparkle(210, 70, 3);
  return s;
}

// ---------- 5 El Hierofante ----------
export function hierophant(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 36, a: 1.2, b: 0.4, wob: 0.8 });
  s += k.pillar(18, 70, 34, 240, { tone: 'v3', fill: T.fill2 }) + k.pillar(188, 70, 34, 240, { tone: 'v3', fill: T.fill2 });
  s += k.p('M52,70Q120,30 188,70', 'none', T.fg, 1.4) + k.glow(120, 80, 70, 'goldHi', 0.5);
  s += k.p('M-4,306L244,306L244,364L-4,364Z', k.pat('h3'), T.fg, 1);
  // silla
  s += k.obj('M76,306L76,100Q120,60 164,100L164,306Z', 'd2', { fill: T.fill2, w: 1.6 });
  // túnica
  s += gown(k, [90, 150, 148], [60, 180, 304], { fill: T.fill, tone: 'v2', folds: 8 });
  s += k.p('M110,148L108,306M130,148L132,306', 'none', T.crimson, 6) + k.p('M110,148L108,306M130,148L132,306', 'none', T.goldHi, 1);
  for (let j = 0; j < 7; j++) s += k.p(`M${109 - j * 0.3},${166 + j * 20}h-4M${131 + j * 0.3},${166 + j * 20}h4`, 'none', T.fg, 0.8) + k.c(120, 170 + j * 20, 3.4, 'none', T.fg, 0.7);
  s += k.obj('M86,150C90,140 150,140 154,150L152,204C130,196 110,196 88,204Z', 'd3', { fill: T.crimson, col: 'bl', w: 1.3 });
  s += k.p('M120,150L120,200M110,168H130', 'none', T.goldHi, 2.4);
  // brazos
  s += limb(k, [[150, 156], [172, 166], [176, 134]], 11, T.fill, 'd3') + hand(k, 177, 128, 4);
  s += k.l(177, 126, 177, 114, 1.4) + k.l(180, 126, 181, 116, 1.4);
  s += limb(k, [[90, 156], [72, 180], [66, 212]], 11, T.fill, 'd3') + hand(k, 66, 216, 4);
  // báculo triple cruz
  s += k.l(66, 322, 66, 62, 3.2, T.fg) + k.l(66, 322, 66, 62, 1.6, T.goldHi);
  for (const [y, w] of [[70, 12], [82, 17], [96, 22]]) s += k.l(66 - w / 2, y, 66 + w / 2, y, 3, T.fg) + k.l(66 - w / 2, y, 66 + w / 2, y, 1.4, T.goldHi);
  // cabeza y tiara
  s += k.face(120, 122, 12.5, { beard: true, old: true, hair: 'short' });
  s += k.obj('M100,112L106,70L134,70L140,112Z', 'd3', { fill: T.goldHi, col: 'goldLo' }) + k.p('M102,100H138M104,88H136M106,76H134', 'none', T.fg, 1.4) + k.p('M120,50L112,70L128,70Z', T.goldHi, T.fg, 1.2) + k.c(120, 48, 3, T.goldHi, T.fg, 1) + k.l(120, 38, 120, 46, 1.4) + k.l(116, 41, 124, 41, 1.4);
  s += k.c(120, 90, 3.6, T.crimsonHi, T.fg, 0.7);
  // acólitos
  for (const sx of [-1, 1]) { const x = 120 + sx * 56; s += k.obj(`M${x - 20},334C${x - 22},300 ${x - 8},286 ${x},286C${x + 8},286 ${x + 22},300 ${x + 20},334Z`, 'd3', { fill: sx < 0 ? T.crimson : T.fill2, col: sx < 0 ? 'bl' : 'fg' }) + k.c(x, 292, 8, T.fill, T.fg, 1) + k.p(`M${x - 5},288Q${x},284 ${x + 5},288`, 'none', T.fg, 0.8) + k.p(`M${x - 8},292A8 8 0 0 0 ${x + 8},292`, k.pat('d3'), 'none', 0, 'opacity=".5"') + k.p(`M${x - 6},300Q${x},308 ${x + 6},300`, 'none', T.fg, 0.8); }
  // llaves cruzadas
  const key = (rot) => `<g transform="translate(120 322) rotate(${rot})">${k.l(0, -26, 0, 26, 3, T.fg)}${k.l(0, -26, 0, 26, 1.6, T.goldHi)}${k.c(0, -30, 7, 'none', T.fg, 3.2)}${k.c(0, -30, 7, 'none', T.goldHi, 1.5)}${k.p('M0,16h8M0,22h6', 'none', T.fg, 3.4)}${k.p('M0,16h8M0,22h6', 'none', T.goldHi, 1.6)}</g>`;
  s += key(-36) + key(36);
  s += k.sparkle(36, 40, 3) + k.sparkle(206, 40, 3);
  return s;
}

// ---------- 6 Los Enamorados ----------
export function lovers(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 36, a: 1, b: 0.2, wob: 0.8 });
  s += k.sun(120, 54, 22, { face: false, rayLen: 2.1, n: 28 }) + k.eye(120, 54, 30, { lashes: false, lid: false });
  s += k.rays(120, 80, 30, 330, 22, { c: T.gold, w: 0.8, fillS: false, a0: 30, a1: 150, rot: 0 });
  s += k.mountains(230, -10, 250, 4, 5, { hgt: 60, base: 330 });
  s += k.p('M110,230L120,196L130,230Z', T.fill, T.fg, 1) + k.p('M120,196Q118,186 122,178', 'none', T.crimson, 1.4);
  s += k.p('M-4,310Q50,296 120,306T244,304L244,364L-4,364Z', k.pat('d3'), T.fg, 1);
  // ángel
  s += k.cloud(120, 104, 140, 38, { seed: 12 });
  s += k.at(120, 96, 1, 0, k.mirror(0, k.wing(6, 0, 78, { rows: 3, rot: 0 })));
  s += gown(k, [104, 136, 100], [92, 148, 150], { fill: T.fill, tone: 'v2', folds: 6 });
  s += limb(k, [[106, 106], [84, 112], [66, 100]], 8, T.fill, 'd3') + limb(k, [[134, 106], [156, 112], [174, 100]], 8, T.fill, 'd3') + hand(k, 64, 98) + hand(k, 176, 98);
  s += k.face(120, 82, 10.5, { hair: 'long', closed: false });
  s += k.halo(120, 78, 17, { n: 16, len: 1.4 });
  // árboles
  s += k.tree(30, 310, 130, { seed: 4 }) + k.p('M30,196q8,-14 0,-26q10,4 8,-14', 'none', T.crimson, 1.6);
  s += k.tree(210, 310, 130, { seed: 6, fruit: T.crimson }) + k.snake([[210, 300], [200, 276], [220, 258], [200, 238], [214, 220], [208, 204]], { w: 4.5 });
  // hombre
  s += limb(k, [[78, 214], [76, 262], [74, 306]], 9, T.fill, 'b3') + limb(k, [[92, 214], [94, 262], [96, 306]], 9, T.fill, 'b3');
  s += k.obj('M70,164C72,156 100,156 102,164L100,216L72,216Z', 'd2', { fill: T.fill, w: 1.3 }) + k.p('M70,216Q86,230 102,216L100,204L72,204Z', T.crimson, T.fg, 1.1);
  s += limb(k, [[72, 168], [62, 192], [66, 214]], 7.5, T.fill, 'd3') + limb(k, [[100, 168], [118, 182], [138, 176]], 7.5, T.fill, 'd3') + hand(k, 140, 175);
  s += k.face(86, 144, 10.5, { hair: 'short', side: 1 });
  // mujer
  s += limb(k, [[154, 214], [152, 262], [150, 306]], 9, T.fill, 'b3') + limb(k, [[168, 214], [170, 262], [172, 306]], 9, T.fill, 'b3');
  s += k.obj('M148,166C150,158 176,158 178,166C176,184 170,196 172,216L152,216C154,196 148,184 148,166Z', 'd2', { fill: T.fill, w: 1.3 }) + k.p('M150,216Q162,232 174,216L172,204L152,204Z', T.fill2, T.fg, 1.1) + k.p('M150,212Q162,222 174,212', 'none', T.fg, 0.6);
  s += limb(k, [[150, 170], [138, 188], [136, 178]], 7.5, T.fill, 'd3') + limb(k, [[176, 170], [186, 190], [180, 212]], 7.5, T.fill, 'd3');
  s += k.face(162, 146, 10.5, { hair: 'long', closed: false });
  s += k.sparkle(46, 130, 3) + k.sparkle(196, 140, 3);
  return s;
}

// ---------- 7 El Carro ----------
export function chariot(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 36, a: 1.5, b: 0.3, wob: 0.8 });
  s += k.stars(0, 0, 240, 180, 22, 5);
  // muralla
  const wall = 'M-4,260L-4,170L16,170L16,160L28,160L28,170L40,170L40,160L52,160L52,170L64,170L64,236L176,236L176,170L188,170L188,160L200,160L200,170L212,170L212,160L224,160L224,170L244,170L244,260Z';
  s += k.obj(wall, null, { fill: T.fill2, w: 1.4 });
  s += k.clip(wall, k.gl(-4, 160, 250, 110, { n: 22, a: 0.2, b: 1.0, op: 0.8 }) + Array.from({ length: 5 }, (_, j) => Array.from({ length: 9 }, (_, i) => k.l(-4 + i * 28 + (j % 2) * 14, 172 + j * 14, -4 + i * 28 + (j % 2) * 14, 186 + j * 14, 0.5)).join('')).join(''));
  for (const x of [16, 204]) s += k.p(`M${x - 8},214a8,8 0 0 1 16,0v20h-16Z`, T.fg, T.fg, 1);
  s += k.p('M-4,258L244,258L244,364L-4,364Z', k.pat('d3'), T.fg, 1);
  // río
  s += k.water(60, 300, 120, 36, { n: 5, seed: 4 });
  // carro: dosel
  s += k.p('M62,86L178,86L172,100L68,100Z', T.fill, T.fg, 1.6) + k.p('M62,86Q120,70 178,86', T.night, T.fg, 1.4);
  s += k.clip('M62,86Q120,70 178,86L178,98L62,98Z', k.stars(62, 72, 116, 26, 9, 2, { big: 2.6 })) + k.l(70, 100, 70, 196, 2.4, T.fg) + k.l(170, 100, 170, 196, 2.4, T.fg);
  s += k.p('M62,100Q70,112 78,100Q86,112 94,100Q102,112 110,100Q118,112 126,100Q134,112 142,100Q150,112 158,100Q166,112 174,100', T.fill, T.fg, 0.9);
  // auriga
  s += k.obj('M92,150C96,138 144,138 148,150L146,208L94,208Z', null, { fill: T.fill2, w: 1.4 });
  let sc = ''; for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) sc += k.p(`M${94 + i * 9 + (j % 2) * 4.5},${152 + j * 10}q4.5,8 9,0`, 'none', T.fg, 0.5);
  s += k.clip('M92,150C96,138 144,138 148,150L146,208L94,208Z', sc);
  s += k.crescent(88, 148, 10, { rot: 0, dir: -1, fill: T.bone, tone: null }) + k.crescent(152, 148, 10, { rot: 0, dir: 1, fill: T.bone, tone: null });
  s += limb(k, [[96, 152], [82, 170], [86, 188]], 9, T.fill2, 'd2') + limb(k, [[144, 152], [160, 168], [156, 148]], 9, T.fill2, 'd2');
  s += k.wand(154, 150, 160, 100) + k.star4(160, 92, 7);
  s += k.face(120, 128, 11.5, { hair: 'short' });
  s += k.p('M106,122Q120,106 134,122', T.fill2, T.fg, 1.2) + k.starN(120, 108, 7, 3, 4, -90, { fill: T.goldHi }) + k.p('M104,118Q96,108 100,100M136,118Q144,108 140,100', 'none', T.goldHi, 2);
  // caja del carro
  s += k.obj('M70,196L170,196L176,262L64,262Z', 'v2', { fill: T.fill2, w: 1.6 });
  s += k.p('M64,262L176,262L170,274L70,274Z', T.fill, T.fg, 1.3);
  s += k.glow(120, 228, 24, 'goldHi', 0.5) + k.c(120, 228, 14, T.fill, T.fg, 1.2) + k.eye(120, 228, 22, { lashes: false, lid: false }) + k.at(120, 228, 1, 0, k.mirror(0, k.wing(14, 0, 40, { rows: 2, sc: 0.8 })));
  // ruedas
  for (const x of [60, 180]) { s += k.e(x, 266, 17, 26, T.fill, T.fg, 2) + k.e(x, 266, 6, 9, T.fg, T.fg, 1); for (let i = 0; i < 8; i++) { const a = rad(i * 45); s += k.l(x + Math.cos(a) * 6, 266 + Math.sin(a) * 9, x + Math.cos(a) * 16, 266 + Math.sin(a) * 25, 1.1); } s += k.e(x, 266, 12, 18, 'none', T.fg, 0.8); }
  // esfinges
  const sphinx = (x, dark) => {
    let g = k.obj('M-34,0C-36,-14 -26,-24 -10,-26L14,-26C26,-26 34,-16 34,0Z', dark ? 'd4' : null, { fill: dark ? T.fill2 : T.bone, w: 1.4 })
      + k.p('M-34,0Q-44,-8 -40,-22Q-38,-30 -32,-26', 'none', T.fg, 1.6) + k.c(-36, -28, 2.4, T.fg, 'none')
      + k.obj('M14,-24C16,-36 20,-42 26,-46L34,-46L36,-26Z', dark ? 'd4' : null, { fill: dark ? T.fill2 : T.bone }) + k.p('M-26,-4L-26,6M-8,-2L-8,6M12,-2L12,6', 'none', T.fg, 0.8)
      + k.face(30, -52, 8, { hair: 'short', fill: dark ? T.fill2 : T.bone }) + k.p('M20,-56L18,-40L24,-42L26,-50M40,-56L44,-40L38,-42L36,-50', dark ? T.fg : T.fill2, T.fg, 1) + k.p('M22,-60Q30,-68 38,-60', T.goldHi, T.fg, 1);
    return g;
  };
  s += k.at(44, 350, 1.3, 0, sphinx(0, true)) + `<g transform="translate(196 350) scale(-1.3 1.3)">${sphinx(0, false)}</g>`;
  s += k.l(64, 296, 176, 296, 0.8) + k.sparkle(210, 40, 3) + k.sparkle(26, 60, 3);
  return s;
}

// ---------- 8 La Fuerza ----------
export function strength(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 260, { n: 26, a: 1.0, b: 0.1, wob: 0.8 });
  s += k.glow(120, 90, 110, 'goldHi', 0.45) + k.rays(120, 100, 40, 220, 26, { c: T.gold, w: 0.8, fillS: false });
  s += k.mountains(220, -10, 250, 4, 14, { hgt: 62, base: 300, snow: true });
  s += k.p('M-4,296Q60,282 120,292T244,288L244,364L-4,364Z', k.pat('d3'), T.fg, 1) + k.grass(0, 240, 296, 8, { h: 9 });
  // León
  const mane = [];
  for (let i = 0; i < 26; i++) { const a = rad(i * (360 / 26)), r1 = 30, r2 = 42 + (i % 2) * 8; mane.push([158 + Math.cos(a) * r2, 262 + Math.sin(a) * r2 * 0.95]); mane.push([158 + Math.cos(a + 0.12) * r1, 262 + Math.sin(a + 0.12) * r1]); }
  s += k.obj('M150,268C158,238 196,226 220,238C238,250 240,282 230,304L234,332L216,334L206,306C196,312 180,312 170,306L166,332L146,334L150,300Z', 'd3', { fill: T.fill2, w: 1.6 });
  s += k.p('M200,258C214,252 228,262 228,282C228,298 218,306 206,304', 'none', T.fg, 0.9) + k.p('M166,308L168,330M150,304L148,330', 'none', T.fg, 0.7);
  s += k.p('M232,282C242,276 240,256 232,246', 'none', T.fg, 2.4) + k.p('M232,246l-6,-10l10,2l4,10Z', T.fg, T.fg, 1);
  s += k.obj(poly(mane), 'd3', { fill: T.fill, w: 1.2 });
  for (let i = 0; i < 24; i++) { const a = rad(i * 15), r = 34 + (i % 3) * 5; s += k.p(`M${f1(158 + Math.cos(a) * 20)},${f1(262 + Math.sin(a) * 20)}Q${f1(158 + Math.cos(a + 0.2) * 30)},${f1(262 + Math.sin(a + 0.2) * 30)} ${f1(158 + Math.cos(a + 0.1) * r)},${f1(262 + Math.sin(a + 0.1) * r)}`, 'none', T.fg, 0.6); }
  s += k.e(156, 264, 24, 25, T.fill2, T.fg, 1.4) + k.clip('M132,240h50v50h-50Z', k.e(156, 264, 24, 25, k.pat('d3'), 'none', 0, 0, 'opacity=".6"'));
  s += k.p('M136,262C140,258 146,258 150,262M164,262C168,258 174,258 178,262', 'none', T.fg, 1.3) + k.c(143, 262.5, 1.5, T.fg, 'none') + k.c(171, 262.5, 1.5, T.fg, 'none');
  s += k.p('M150,268L156,278L162,268Z', T.fg, T.fg, 1) + k.p('M136,278Q156,296 178,278', T.crimson, T.fg, 1.2) + k.p('M142,282l2,5l3,-4M168,282l-2,5l-3,-4', T.bone, T.fg, 0.6);
  s += k.p('M134,246L128,232L142,240M180,246L186,232L170,240', T.fill2, T.fg, 1.1);
  // Mujer
  s += gown(k, [78, 112, 126], [46, 128, 316], { fill: T.fill, tone: 'v2', folds: 8, curve: 0.3 });
  s += k.p('M78,126C70,150 70,180 80,210M112,126C118,160 118,180 112,210', 'none', T.fg, 0.8);
  s += k.obj('M76,128C82,120 108,120 114,128L112,148L78,148Z', 'd3', { fill: T.fill });
  s += k.p('M76,164Q94,176 114,164', 'none', T.fg, 1.4) + k.p('M82,164l12,10M104,164l-12,10', 'none', T.crimson, 0.8);
  // guirnalda de flores
  s += k.sm([[74, 180], [90, 188], [110, 182], [118, 196]], 1.6, T.fg);
  for (const [x, y] of [[74, 180], [84, 187], [97, 188], [110, 182], [117, 194]]) s += k.rose(x, y, 4.2);
  // brazos hacia el león
  s += limb(k, [[110, 134], [128, 154], [142, 214]], 8, T.fill, 'd3') + limb(k, [[102, 134], [120, 172], [146, 232]], 8, T.fill, 'd3');
  s += hand(k, 144, 222, 3) + hand(k, 148, 240, 3);
  s += k.face(92, 104, 11.5, { hair: 'long', closed: false });
  s += k.p('M80,96Q92,86 106,96', 'none', T.fg, 1);
  for (let i = 0; i < 6; i++) s += k.rose(76 + i * 7.5, 92 + (i === 0 || i === 5 ? 6 : 0) - (i % 2) * 3 - (i === 2 || i === 3 ? 2 : 0), 3.2);
  s += k.lemniscate(92, 66, 38, T.fg, 2.4) + k.lemniscate(92, 66, 38, T.goldHi, 1);
  s += k.sparkle(200, 60, 3) + k.sparkle(30, 100, 3);
  return s;
}

// ---------- 9 El Ermitaño ----------
export function hermit(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 40, a: 1.7, b: 0.5, wob: 0.8 });
  s += k.stars(0, 0, 240, 200, 36, 17, { big: 3.4 });
  s += k.crescent(40, 52, 20, { rot: -20, fill: T.bone, tone: null });
  // pico
  const peak = 'M-4,364L-4,300L40,250L60,266L96,196L120,214L150,172L172,200L196,176L244,260L244,364Z';
  s += k.obj(peak, 'v2', { fill: T.fill2, w: 1.6 });
  s += k.clip(peak, k.gl(-4, 170, 250, 200, { n: 40, a: 0.2, b: 1.3, dir: 'v', c: T.fg, op: 0.8 })) + k.p('M96,196l-8,22l12,-4l6,16M150,172l-10,24l10,-6l6,14M196,176l-8,22l10,-4l4,12', T.bone, T.fg, 0.8);
  s += k.p('M84,300Q120,282 156,300L170,364L70,364Z', T.bone, T.fg, 1) + k.gl(70, 296, 100, 68, { n: 9, a: 0.2, b: 0.9, op: 0.5 });
  // capa y figura
  const cloak = 'M104,102C92,112 86,150 82,208L74,300Q120,314 166,300L158,208C154,150 148,112 136,102Z';
  s += k.obj(cloak, 'v3', { fill: T.fill2, w: 1.6 });
  s += k.clip(cloak, k.p('M120,116L120,308', 'none', T.fg, 0.8) + k.p('M100,130Q98,210 92,300M140,130Q142,210 148,300', 'none', T.fg, 0.6));
  s += k.p('M104,102C106,86 134,86 136,102C130,98 110,98 104,102Z', T.fill2, T.fg, 1.4);
  // capucha y rostro
  s += k.obj('M100,108C96,84 110,70 120,70C132,70 144,84 140,108C134,100 106,100 100,108Z', 'd3', { fill: T.fill2, w: 1.5 });
  s += k.obj('M108,98C108,84 132,84 132,98L132,106C132,112 108,112 108,106Z', null, { fill: T.fill });
  s += k.p('M110,98C112,92 128,92 130,98', 'none', T.fg, 0.8) + k.p('M112,96h5M123,96h5', 'none', T.fg, 1) + k.p('M120,98l-1,6l3,0', 'none', T.fg, 0.7);
  s += k.obj('M106,106C104,140 112,170 120,176C128,170 136,140 134,106C130,114 110,114 106,106Z', 'v3', { fill: T.bone, w: 1.2 });
  // báculo
  s += k.l(78, 324, 90, 88, 3.2, T.fg) + k.l(78, 324, 90, 88, 1.6, T.fill2) + k.p('M90,88Q94,76 104,80', 'none', T.fg, 3) + k.p('M90,88Q94,76 104,80', 'none', T.fill2, 1.4);
  s += limb(k, [[110, 128], [98, 156], [90, 168]], 9, T.fill2, 'd2') + hand(k, 90, 168, 3.4);
  // linterna
  s += limb(k, [[134, 128], [152, 146], [160, 152]], 9, T.fill2, 'd2') + hand(k, 160, 154, 3.4);
  s += k.glow(164, 180, 62, 'goldHi', 0.9) + k.rays(164, 182, 16, 54, 18, { c: T.goldHi, w: 0.8, fillS: false });
  s += k.l(164, 154, 164, 162, 1.2) + k.p('M154,166h20L178,206L150,206Z', T.fill, T.fg, 1.4) + k.p('M150,206h28v5h-28Z', T.fg, T.fg, 1) + k.p('M154,166L160,206M174,166L168,206', 'none', T.fg, 0.8);
  s += k.starN(164, 186, 11, 5.6, 6, -90, { fill: T.goldHi, w: 0.7 }) + k.starN(164, 186, 11, 5.6, 6, -60, { fill: T.goldHi, w: 0.7 }) + k.c(164, 186, 2.5, T.fill, 'none');
  s += k.sparkle(30, 150, 3) + k.sparkle(206, 100, 3);
  return s;
}

// ---------- 10 La Rueda de la Fortuna ----------
export function wheel(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 40, a: 1.4, b: 0.4, wob: 0.8 });
  s += k.glow(120, 190, 120, 'goldHi', 0.5) + k.rays(120, 190, 70, 240, 32, { c: T.gold, w: 0.8, fillS: false });
  s += k.cloudBand(40, -10, 250, 4, 4, { h: 22 }) + k.cloudBand(336, -10, 250, 4, 9, { h: 24 });
  const cx = 120, cy = 188, R = 70;
  // ruedas y aros
  s += k.c(cx, cy, R + 8, T.fill, T.fg, 2) + k.c(cx, cy, R + 8, k.pat('d3', 'goldLo'), 'none', 0, 'opacity=".5"') + k.c(cx, cy, R - 12, T.fill2, T.fg, 1.6) + k.c(cx, cy, R - 12, k.pat('x2'), 'none', 0, 'opacity=".5"');
  s += k.c(cx, cy, R + 2, 'none', T.gold, 1.2) + k.c(cx, cy, R - 6, 'none', T.fg, 0.7);
  // radios
  for (let i = 0; i < 8; i++) { const a = rad(i * 45 + 22.5); s += k.l(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24, cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12), 4.2, T.fg) + k.l(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24, cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12), 2.2, T.goldHi); s += k.c(cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12), 2.6, T.crimson, T.fg, 0.7); }
  // glifos en el aro
  for (let i = 0; i < 8; i++) {
    const a = rad(i * 45), x = cx + Math.cos(a) * (R - 1), y = cy + Math.sin(a) * (R - 1);
    s += k.c(x, y, 5.4, T.fill, T.fg, 0.8);
    if (i % 4 === 0) s += k.star4(x, y, 4, { fill: T.fg, stroke: 'none' }); else if (i % 4 === 1) s += k.crescent(x, y, 3.6, { rot: 20, fill: T.fg, tone: null, stroke: 'none' }); else if (i % 4 === 2) s += k.c(x, y, 2.2, T.fg, 'none') + k.rays(x, y, 3.2, 4.6, 8, { c: T.fg, w: 0.5, wavy: false }); else s += k.eye(x, y, 7.4, { lashes: false, lid: false, h: 1.8 });
  }
  // centro ojo
  s += k.c(cx, cy, 24, T.fill, T.fg, 2) + k.c(cx, cy, 20, 'none', T.gold, 1) + k.eye(cx, cy, 36, { rays: 0, lashes: true });
  // esfinge arriba
  s += k.at(cx, cy - R - 8, 1, 0, k.obj('M-24,0C-26,-10 -16,-18 -4,-18L10,-18C18,-18 24,-10 24,0Z', 'd3', { fill: T.fill2 }) + k.p('M10,-16C12,-26 14,-32 18,-36L24,-36L26,-18Z', T.fill2, T.fg, 1.1) + k.face(21, -42, 6.5, { hair: 'short' }) + k.p('M13,-46L11,-34L16,-36M29,-46L32,-34L27,-36', T.fg, T.fg, 0.8) + k.p('M-24,0Q-32,-6 -28,-14', 'none', T.fg, 1.5) + k.sword(-6, -18, 22, { rot: 0 }).replace('scale', 'scale') );
  // serpiente (izquierda) y chacal (derecha)
  s += k.snake([[cx - R - 14, cy - 30], [cx - R - 6, cy - 10], [cx - R - 18, cy + 10], [cx - R - 8, cy + 34], [cx - R - 18, cy + 58], [cx - R - 10, cy + 84]], { w: 6, head: false });
  s += k.at(cx - R - 14, cy - 36, 1, 0, k.p('M0,10C-6,6 -8,-6 0,-12C8,-18 14,-10 10,-2L14,0L8,4C6,8 4,10 0,10Z', T.fill2, T.fg, 1.2) + k.c(3, -6, 1.2, T.fg, 'none') + k.p('M12,-1l6,-1', 'none', T.crimson, 1.2));
  s += k.at(cx + R + 10, cy + 60, 1, 0, k.obj('M-10,28C-14,6 -10,-14 2,-24L2,-34L8,-44L14,-36L24,-36C24,-30 18,-24 14,-20C16,-8 16,12 10,28Z', 'd3', { fill: T.fill2, w: 1.4 }) + k.p('M8,-44L6,-56L14,-46M16,-40L22,-54L20,-40', T.fg, T.fg, 1) + k.c(14, -34, 1, T.bone, 'none') + k.p('M-10,28h24', 'none', T.fg, 1.4));
  // medallones de las cuatro esquinas
  const orb = (x, y, kind) => {
    let g = k.glow(x, y, 26, 'goldHi', 0.6) + k.at(x, y, 1, 0, k.mirror(0, k.wing(9, 0, 22, { rows: 2, sc: 0.8 }))) + k.c(x, y, 11, T.fill, T.fg, 1.4) + k.c(x, y, 8.4, 'none', T.gold, 0.6);
    if (kind === 0) g += k.face(x, y - 1, 5, { hair: 'long' }); else if (kind === 1) g += k.p(`M${x - 6},${y + 2}Q${x - 2},${y - 8} ${x + 6},${y - 3}L${x + 8},${y - 5}L${x + 7},${y + 1}Q${x},${y + 8} ${x - 6},${y + 2}Z`, T.fg, T.fg, 0.5); else if (kind === 2) g += k.p(`M${x - 6},${y + 4}L${x - 6},${y - 3}Q${x},${y - 8} ${x + 6},${y - 3}L${x + 6},${y + 4}Q${x},${y + 6} ${x - 6},${y + 4}Z`, T.fg, T.fg, 0.5) + k.p(`M${x - 6},${y - 3}l-3,-4M${x + 6},${y - 3}l3,-4`, 'none', T.fg, 1.2); else g += k.c(x, y, 5.4, T.fg, 'none') + k.rays(x, y, 5.6, 8, 12, { c: T.fg, w: 0.5, wavy: false });
    return g;
  };
  s += orb(30, 100, 0) + orb(210, 100, 1) + orb(30, 292, 2) + orb(210, 292, 3);
  s += k.sparkle(120, 20, 3.5);
  return s;
}
