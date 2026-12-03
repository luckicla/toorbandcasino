// Arcanos 11–21.
import { f1, rng, rad, smooth, poly } from './core.js';
import { limb, hand, shoe, gown, dog } from './scenes1.js';

const BLACK = '#0e0b09';

// ---------- 11 La Justicia ----------
export function justice(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 34, a: 1.1, b: 0.5, wob: 0.8 });
  // cortina
  const cur = 'M44,30L196,30L196,318L44,318Z';
  s += k.obj(cur, 'd3', { fill: T.crimson, col: 'bl', w: 1.4 });
  for (let i = 0; i < 9; i++) s += k.p(`M${52 + i * 17},32Q${56 + i * 17},170 ${50 + i * 17},316`, 'none', T.fg, 0.6, 'opacity=".7"');
  s += k.p('M44,30Q70,52 92,30T140,30T188,30', T.fg, T.fg, 1) + k.p('M44,30h152', 'none', T.goldHi, 2);
  s += k.pillar(14, 62, 34, 252, { tone: 'v3', fill: T.fill2 }) + k.pillar(192, 62, 34, 252, { tone: 'v3', fill: T.fill2 });
  // suelo ajedrezado en perspectiva
  for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) { const y0 = 318 + j * 12, y1 = y0 + 12, w0 = 40 + j * 12; const x0 = 120 - (6 - i) * (w0 / 6 * 1), x1 = 120 - (6 - i - 1) * (w0 / 6); const xa = 120 + (i - 6) * (20 + j * 6), xb = 120 + (i - 5) * (20 + j * 6), xc = 120 + (i - 6) * (20 + (j + 1) * 6), xd = 120 + (i - 5) * (20 + (j + 1) * 6); s += k.p(poly([[xa, y0], [xb, y0], [xd, y1], [xc, y1]]), (i + j) % 2 ? k.pat('d3') : T.fill, T.fg, 0.5); }
  s += k.p('M-4,316H244', 'none', T.fg, 1.4);
  // trono
  s += k.obj('M76,316L76,96Q120,70 164,96L164,316Z', 'd2', { fill: T.fill2, w: 1.5 });
  // túnica y manto
  s += gown(k, [92, 148, 142], [60, 180, 316], { fill: T.fill, tone: 'v2', folds: 8 });
  s += k.obj('M92,142C76,180 70,250 66,316L92,316L100,180ZM148,142C164,180 170,250 174,316L148,316L140,180Z', 'd3', { fill: T.crimson, col: 'bl' });
  s += k.p('M96,142L120,160L144,142', 'none', T.fg, 1.3) + k.r(113, 148, 14, 14, T.goldHi, T.fg, 1.2) + k.c(120, 155, 3, T.crimsonHi, T.fg, 0.6);
  // espada (mano derecha del personaje = izquierda del espectador)
  s += limb(k, [[96, 150], [76, 176], [66, 210]], 9, T.fill, 'd3') + k.sword(66, 228, 186, { rot: 0 }) + hand(k, 66, 218, 3.6);
  // balanza
  const bx = 190, by = 164;
  s += limb(k, [[144, 150], [166, 166], [176, 184]], 9, T.fill, 'd3') + hand(k, 177, 186, 3.4);
  s += k.l(177, 186, 190, 150, 1.4) + k.c(190, 148, 3.4, T.goldHi, T.fg, 1) + k.l(158, 154, 222, 154, 2.2, T.fg) + k.l(158, 154, 222, 154, 1, T.goldHi);
  for (const [px, py] of [[158, 212], [222, 204]]) { s += k.l(px, 154, px - 12, py, 0.7) + k.l(px, 154, px + 12, py, 0.7) + k.l(px, 154, px, py, 0.5) + k.p(`M${px - 16},${py}Q${px},${py + 14} ${px + 16},${py}Z`, T.goldHi, T.fg, 1.1); }
  s += k.c(158, 208, 3.2, T.fg, 'none') + k.c(222, 200, 2.4, T.bone, T.fg, 0.8);
  // cabeza
  s += k.face(120, 112, 12, { hair: 'long2', closed: false });
  s += k.p('M107,108Q120,114 133,108L133,114Q120,120 107,114Z', T.fg, T.fg, 0.8);
  s += k.crown(120, 100, 28, { n: 3, h: 16 }) + k.r(115, 74, 10, 10, T.goldHi, T.fg, 1) + k.c(120, 79, 2.2, T.crimsonHi, 'none');
  s += k.sparkle(30, 50, 3) + k.sparkle(212, 40, 3);
  return s;
}

// ---------- 12 El Colgado ----------
export function hanged_man(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 40, a: 1.3, b: 0.3, wob: 0.8 });
  s += k.glow(120, 250, 100, 'goldHi', 0.5);
  s += k.rays(120, 250, 30, 210, 28, { c: T.gold, w: 0.8, fillS: false });
  // árbol en T
  const trunkL = 'M10,364C16,300 12,200 20,120C22,80 24,60 20,40L50,40C48,70 50,100 48,130C50,200 44,300 54,364Z';
  const trunkR = 'M190,364C196,300 190,200 192,130C190,100 192,70 190,40L220,40C216,60 218,80 220,120C228,200 224,300 230,364Z';
  s += k.obj(trunkL, 'v3', { fill: T.fill2, w: 1.5 }) + k.obj(trunkR, 'v3', { fill: T.fill2, w: 1.5 });
  s += k.obj('M4,40C40,30 80,50 120,44C160,50 200,30 236,40L236,62C200,54 160,70 120,64C80,70 40,54 4,62Z', 'd3', { fill: T.fill2, w: 1.6 });
  s += k.p('M20,48l20,0M200,48l20,0M60,46q20,6 40,0M140,46q20,6 40,0', 'none', T.fg, 0.7);
  for (let i = 0; i < 12; i++) { const x = 16 + i * 19, y = i % 2 ? 62 : 36; s += k.leaf(x, y, 12, i % 2 ? 100 : -100, { fill: T.fill }); }
  s += k.leaf(22, 90, 14, 30) + k.leaf(46, 130, 14, 150) + k.leaf(200, 100, 14, 150) + k.leaf(222, 150, 14, 30) + k.leaf(24, 200, 12, 20) + k.leaf(214, 230, 12, 160);
  // cuerda
  s += k.l(120, 62, 120, 140, 2.4, T.fg) + k.l(120, 62, 120, 140, 1.2, T.bone) + k.p('M114,138l12,0l-2,10l-8,0Z', T.fill2, T.fg, 1);
  // pierna recta
  s += limb(k, [[120, 146], [120, 172], [120, 198]], 11, T.goldHi, 'v3', 'goldLo');
  s += k.p('M110,140l20,0l1,10l-22,0Z', T.fg, T.fg, 1);
  // pierna doblada (cuatro)
  s += limb(k, [[124, 198], [150, 172], [146, 150]], 11, T.goldHi, 'd3', 'goldLo');
  s += k.p('M138,152q8,-6 14,-2l-2,8l-12,0Z', T.fg, T.fg, 1);
  // torso (cabeza abajo)
  const tor = 'M100,196C106,190 134,190 140,196L146,240C130,246 110,246 94,240Z';
  s += k.obj(tor, null, { fill: T.crimson, w: 1.4 });
  s += k.clip(tor, Array.from({ length: 9 }, (_, i) => k.l(90 + i * 7, 190, 90 + i * 7 + 8, 250, 0.7, T.fg, 'opacity=".5"')).join('')) + k.p('M94,240Q120,248 146,240', 'none', T.fg, 1.2);
  // brazos a la espalda formando triángulo
  s += limb(k, [[98, 238], [88, 214], [112, 202]], 8, T.fill, 'd3') + limb(k, [[142, 238], [152, 214], [128, 202]], 8, T.fill, 'd3');
  // cabeza, halo
  s += k.glow(120, 262, 40, 'goldHi', 0.9) + k.c(120, 262, 24, 'none', T.gold, 3) + k.c(120, 262, 24, 'none', T.fg, 0.6) + k.rays(120, 262, 28, 48, 18, { c: T.goldHi, w: 0.9 });
  s += `<g transform="rotate(180 120 262)">${k.face(120, 262, 13, { hair: 'long', closed: true })}</g>`;
  s += k.p('M108,244l24,0', 'none', T.fg, 3);
  // suelo
  s += k.p('M-4,328Q60,316 120,326T244,322L244,364L-4,364Z', k.pat('d3'), T.fg, 1) + k.grass(40, 200, 326, 3, { h: 8 });
  s += k.skull(70, 340, 24, { rot: -10 }) + k.sparkle(70, 120, 3) + k.sparkle(170, 130, 3);
  return s;
}

// ---------- 13 La Muerte ----------
export function death(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 270, { n: 34, a: 1.6, b: 0.2, wob: 0.8 });
  // amanecer entre torres
  const hx = 204, hy = 262;
  s += k.glow(hx, hy, 70, 'goldHi', 0.8) + k.rays(hx, hy, 18, 76, 20, { c: T.gold, w: 0.9, a0: 180, a1: 360, rot: 0 }) + k.p(`M${hx - 18},${hy}A18 18 0 0 1 ${hx + 18},${hy}Z`, T.goldHi, T.fg, 1.2);
  s += k.obj('M178,262L178,216L184,216L184,222L190,222L190,216L196,216L196,262Z', 'v3', { fill: T.fill2 }) + k.obj('M214,262L214,222L220,222L220,228L226,228L226,222L232,222L232,262Z', 'v3', { fill: T.fill2 });
  s += k.p('M-4,262H244', 'none', T.fg, 1.4) + k.water(150, 262, 90, 14, { n: 4 });
  s += k.p('M-4,274Q60,266 120,276T244,274L244,364L-4,364Z', k.pat('d3'), T.fg, 1) + k.gl(-4, 276, 250, 88, { n: 16, a: 0.2, b: 1.2, op: 0.7 });
  // rey caído
  s += k.obj('M10,338C14,318 60,316 80,328C84,336 70,344 40,346C26,348 12,346 10,338Z', 'd3', { fill: T.crimson, col: 'bl' }) + k.c(14, 332, 8, T.fill, T.fg, 1) + k.crown(14, 320, 14, { n: 3, h: 8 }) + k.p('M10,334q4,3 8,0', 'none', T.fg, 0.7);
  // bandera
  s += k.l(176, 340, 176, 84, 2.6, T.fg) + k.l(176, 340, 176, 84, 1.2, T.fill2);
  const flag = 'M178,88C196,80 206,98 226,90L226,146C208,154 196,136 178,144Z';
  s += k.p(flag, BLACK, T.fg, 1.3) + k.p('M184,96C196,92 206,104 220,98', 'none', T.bone, 0.6, 'opacity=".5"') + k.rose(202, 118, 9, { c: T.bone, hi: T.bone }) + k.p('M202,118m-4,0a4,4 0 1,1 8,0a2.5,2.5 0 1,1 -5,0', 'none', BLACK, 0.7);
  s += k.c(202, 118, 9.5, 'none', BLACK, 0.8);
  // capa
  s += k.obj('M104,170C80,180 60,214 44,262C70,254 90,246 110,236Z', 'd3', { fill: BLACK, col: 'bone', w: 1.2 });
  // caballo esquelético
  s += k.horse(122, 318, 1.04, { fill: T.bone, tone: 'd2', col: 'bl', skel: true, step: 1 });
  // jinete
  const J = { neck: [112, 178], pelvis: [112, 244], lsh: [96, 182], rsh: [128, 182], lel: [84, 204], lha: [96, 226], rel: [144, 200], rha: [164, 186], lhip: [104, 246], rhip: [120, 246], lkn: [96, 276], rkn: [130, 268], lft: [100, 300], rft: [136, 296], dir: 1 };
  s += k.skeleton(J, { ribW: 34, w: 3.4 });
  s += k.c(164, 186, 3.4, T.bone, T.boneLine, 1);
  s += k.skull(112, 156, 44, { rot: 8 });
  // yelmo
  s += k.p('M92,148C92,124 132,124 132,148L132,152L92,152Z', T.fill2, T.fg, 1.6) + k.p('M92,148H132', 'none', T.fg, 1) + k.l(112, 124, 112, 134, 1) + k.p('M112,124C100,100 120,90 138,106C130,100 124,108 122,126', BLACK, T.fg, 1);
  s += k.p('M92,150L92,166M132,150L132,166', 'none', T.fg, 1.4);
  s += k.sparkle(30, 80, 3) + k.sparkle(150, 40, 3) + k.sparkle(70, 40, 2.4);
  return s;
}

// ---------- 14 La Templanza ----------
export function temperance(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 280, { n: 28, a: 0.9, b: 0.1, wob: 0.8 });
  s += k.glow(120, 120, 120, 'goldHi', 0.5) + k.rays(120, 130, 36, 240, 30, { c: T.gold, w: 0.8, fillS: false });
  // montañas con corona
  s += k.mountains(268, -10, 250, 4, 77, { hgt: 60, base: 320 });
  s += k.p('M176,268Q196,244 196,224', 'none', T.fg, 3) + k.p('M176,268Q196,244 196,224', 'none', T.fill, 1.4);
  s += k.glow(196, 214, 26, 'goldHi', 0.9) + k.crown(196, 220, 16, { n: 3, h: 9 }) + k.rays(196, 212, 10, 26, 14, { c: T.goldHi, w: 0.6 });
  s += k.cloudBand(40, -10, 250, 4, 2, { h: 22 });
  // alas
  s += k.at(120, 156, 1, 0, k.mirror(0, k.wing(6, -4, 96, { rows: 3, rot: -20 })));
  // vestido
  s += gown(k, [104, 136, 150], [78, 162, 322], { fill: T.fill, tone: 'v2', folds: 8, curve: 0.3 });
  s += k.p('M104,150C96,174 90,240 78,322M136,150C144,174 150,240 162,322', 'none', T.fg, 0.9);
  s += k.r(110, 170, 20, 20, T.fill, T.fg, 1.2) + k.p('M112,188L120,174L128,188Z', 'none', T.fg, 1.1);
  s += k.p('M104,150Q120,162 136,150', 'none', T.fg, 1.4);
  // pies
  s += k.p('M92,322q4,-8 12,0l-1,6h-12Z', T.fill, T.fg, 1) + k.p('M138,318q6,-8 14,0l-1,6h-14Z', T.fill, T.fg, 1);
  // copa superior (derecha del espectador) y arroyo
  s += limb(k, [[134, 158], [152, 172], [158, 186]], 8, T.fill, 'd3') + hand(k, 160, 192, 3);
  s += k.cup(166, 194, 1.2, { fill: T.goldHi }).replace('<g transform="translate(166 194) scale(1.2)">', '<g transform="translate(166 194) rotate(-35) scale(1.2)">');
  s += limb(k, [[106, 158], [90, 176], [88, 206]], 8, T.fill, 'd3') + hand(k, 88, 216, 3);
  s += k.cup(88, 232, 1.2, { fill: T.goldHi });
  s += k.sm([[150, 190], [136, 200], [118, 214], [100, 222], [92, 220]], 3.4, T.fg) + k.sm([[150, 190], [136, 200], [118, 214], [100, 222], [92, 220]], 2, T.bone);
  for (let i = 0; i < 6; i++) s += k.c(142 - i * 9, 196 + i * 4.4, 1, T.bone, T.fg, 0.4);
  // cabeza y halo
  s += k.glow(120, 128, 36, 'goldHi', 0.9) + k.c(120, 128, 22, 'none', T.gold, 2.6) + k.c(120, 128, 22, 'none', T.fg, 0.6);
  s += k.face(120, 130, 12, { hair: 'long' });
  s += k.c(120, 112, 3, T.goldHi, T.fg, 0.8) + k.c(120, 112, 1, T.fg, 'none');
  // estanque y suelo
  s += k.e(60, 330, 56, 18, T.fill2, T.fg, 1.2) + k.water(10, 322, 100, 16, { n: 4, seed: 6 });
  s += k.p('M128,324Q170,310 244,318L244,364L128,364Z', k.pat('d3'), T.fg, 1) + k.grass(130, 240, 326, 4, { h: 8 });
  for (let i = 0; i < 4; i++) { const x = 176 + i * 15; s += k.l(x, 328, x + 1, 304 - (i % 2) * 6, 0.9) + k.leaf(x, 326, 14, -80, { fill: T.fill }) + k.p(`M${x - 6},${300 - (i % 2) * 6}q6,-12 12,0q-6,4 -12,0Z`, T.crimson, T.fg, 0.8); }
  s += k.sparkle(36, 120, 3) + k.sparkle(206, 104, 3);
  return s;
}

// ---------- 15 El Diablo ----------
export function devil(k) {
  const T = k.T; let s = '';
  s += k.r(0, 0, 240, 360, T.night, 'none');
  s += k.glow(120, 130, 130, 'crimsonHi', 0.75);
  s += k.rays(120, 100, 30, 250, 30, { c: T.crimson, w: 0.9, fillS: false });
  for (let i = 0; i < 20; i++) { const R = rng(i + 4); s += k.p(`M${R() * 240},${R() * 300}l2,-2l2,2l-2,2Z`, T.goldHi, 'none'); }
  // alas de murciélago
  const wing = (sx) => { const x = (v) => 120 + sx * v; return k.obj(`M${x(30)},120C${x(70)},70 ${x(110)},60 ${x(128)},80C${x(124)},100 ${x(120)},124 ${x(110)},150C${x(104)},166 ${x(96)},172 ${x(90)},180C${x(86)},196 ${x(74)},196 ${x(66)},190C${x(62)},202 ${x(50)},204 ${x(44)},196C${x(40)},180 ${x(34)},150 ${x(30)},140Z`, 'd3', { fill: T.fill2, w: 1.4 }) + k.p(`M${x(30)},124L${x(128)},80M${x(32)},132L${x(110)},150M${x(32)},138L${x(90)},180M${x(32)},140L${x(66)},190`, 'none', T.fg, 1.1); };
  s += wing(-1) + wing(1);
  // pedestal
  s += k.obj('M56,300L56,236L184,236L184,300Z', 'd3', { fill: T.fill2, w: 1.6 }) + k.p('M56,236L72,222L168,222L184,236Z', T.fill, T.fg, 1.4) + k.l(120, 236, 120, 300, 0.5) + k.p('M56,300H184', 'none', T.fg, 2);
  s += k.c(96, 266, 5, 'none', T.fg, 2) + k.c(144, 266, 5, 'none', T.fg, 2);
  // piernas peludas
  for (const x of [100, 140]) s += k.p(`M${x - 8},186C${x - 12},206 ${x - 4},212 ${x - 6},222L${x + 6},222C${x + 4},212 ${x + 12},206 ${x + 8},186Z`, k.pat('d3'), T.fg, 1.2) + k.p(`M${x - 8},186C${x - 12},206 ${x - 4},212 ${x - 6},222L${x + 6},222C${x + 4},212 ${x + 12},206 ${x + 8},186Z`, 'none', T.fg, 1) + k.p(`M${x - 7},222l-2,6l5,-2l5,2l-2,-6Z`, T.fg, T.fg, 1);
  // torso
  const tor = 'M86,134C92,120 148,120 154,134C156,160 148,176 144,190L96,190C92,176 84,160 86,134Z';
  s += k.obj(tor, 'd3', { fill: T.fill2, w: 1.6 });
  s += k.clip(tor, k.p('M120,130V190', 'none', T.fg, 0.9) + k.p('M100,148Q110,160 120,152Q130,160 140,148M102,166Q112,176 120,170Q128,176 138,166', 'none', T.fg, 0.9) + k.gl(86, 150, 70, 40, { n: 8, a: 0.2, b: 1.0, op: 0.6 }));
  s += k.p('M96,190L144,190L140,200L100,200Z', k.pat('d2'), T.fg, 1);
  // brazos
  s += limb(k, [[90, 138], [64, 150], [58, 124]], 11, T.fill2, 'd2') + hand(k, 57, 116, 5) + k.p('M54,112l-2,-10M57,110l0,-11M60,111l3,-10M63,114l6,-8', 'none', T.fg, 1.8);
  s += limb(k, [[150, 138], [176, 160], [182, 186]], 11, T.fill2, 'd2') + hand(k, 182, 190, 5);
  // antorcha
  s += k.l(182, 190, 190, 236, 3.2, T.fg) + k.l(182, 190, 190, 236, 1.6, T.fill) + k.glow(190, 250, 22, 'goldHi', 0.9) + k.p('M190,236C178,244 180,264 190,270C200,264 202,244 190,236Z', T.goldHi, T.fg, 1) + k.p('M190,246C185,254 187,262 190,264C194,262 195,254 190,246Z', T.crimsonHi, 'none');
  // cabeza de macho cabrío
  s += k.p('M96,92C80,84 66,60 76,40C80,60 92,70 104,78Z', T.fill, T.fg, 1.4) + k.p('M144,92C160,84 174,60 164,40C160,60 148,70 136,78Z', T.fill, T.fg, 1.4);
  s += k.obj('M96,106C90,92 100,78 120,78C140,78 150,92 144,106C142,120 130,132 120,138C110,132 98,120 96,106Z', 'd3', { fill: T.fill, w: 1.6 });
  s += k.p('M94,86C84,84 76,90 74,100C84,98 92,96 98,96Z', T.fill2, T.fg, 1.2) + k.p('M146,86C156,84 164,90 166,100C156,98 148,96 142,96Z', T.fill2, T.fg, 1.2);
  s += k.p('M102,98L114,102L112,106L100,104Z', T.fg, T.fg, 0.8) + k.p('M138,98L126,102L128,106L140,104Z', T.fg, T.fg, 0.8) + k.c(108, 103, 1.8, T.goldHi, 'none') + k.c(132, 103, 1.8, T.goldHi, 'none');
  s += k.p('M120,98L120,116M114,118q6,4 12,0', 'none', T.fg, 1.2) + k.p('M112,124Q120,142 128,124Q120,132 112,124Z', T.fill2, T.fg, 1) + k.p('M108,126l4,10l4,-6l4,6l4,-10', k.pat('d3'), T.fg, 0.8);
  // pentagrama invertido
  s += k.glow(120, 56, 22, 'crimsonHi', 0.9) + k.starN(120, 56, 15, 6, 5, 90, { fill: 'none', stroke: T.goldHi, w: 1.6 }) + k.c(120, 56, 16, 'none', T.goldHi, 0.7);
  s += k.p('M120,70L112,100L128,100Z', 'none', 'none');
  // cadenas y figuras
  s += k.chain(96, 266, 56, 316, { n: 6, w: 5 }) + k.chain(144, 266, 184, 316, { n: 6, w: 5 });
  const mini = (x, y, fem) => k.c(x, y - 20, 6, T.fill, T.fg, 1) + k.p(`M${x - 5},${y - 24}l-3,-8l6,4M${x + 5},${y - 24}l3,-8l-6,4`, T.fg, T.fg, 0.8) + k.obj(`M${x - 8},${y - 12}C${x - 8},${y - 14} ${x + 8},${y - 14} ${x + 8},${y - 12}L${x + 6},${y + 18}L${x - 6},${y + 18}Z`, 'd3', { fill: fem ? T.fill2 : T.fill }) + k.p(`M${x - 5},${y + 18}L${x - 6},${y + 34}M${x + 5},${y + 18}L${x + 6},${y + 34}`, 'none', T.fg, 3) + k.p(`M${x - 5},${y + 18}L${x - 6},${y + 34}M${x + 5},${y + 18}L${x + 6},${y + 34}`, 'none', T.fill, 1.6) + k.p(`M${x + 6},${y + 14}q10,4 12,14`, 'none', T.fg, 1.2) + (fem ? '' : k.p(`M${x + 16},${y + 26}q3,-6 6,0q-2,3 -6,0Z`, T.goldHi, T.fg, 0.5)) + k.c(x, y - 8, 2.4, 'none', T.fg, 1.4);
  s += mini(52, 320, false) + mini(188, 320, true);
  s += k.p('M-4,358H244', 'none', T.fg, 1);
  return s;
}

// ---------- 16 La Torre ----------
export function tower(k) {
  const T = k.T; let s = '';
  s += k.r(0, 0, 240, 360, T.night, 'none');
  s += k.glow(150, 120, 120, 'crimsonHi', 0.7) + k.glow(120, 160, 110, 'goldHi', 0.35);
  s += k.cloudBand(30, -10, 250, 4, 3, { h: 30, fill: T.fill2 }) + k.cloudBand(80, -10, 250, 3, 5, { h: 26, fill: T.fill2 });
  // rayo
  s += k.p('M214,0L170,70L190,76L132,130L148,134L110,160', T.goldHi, T.fg, 1.6) + k.p('M214,0L170,70L190,76L132,130L148,134L110,160L128,126L112,122L162,64L148,62Z', T.goldHi, T.fg, 1.2);
  s += k.rays(124, 140, 4, 40, 14, { c: T.goldHi, w: 0.8, wavy: false });
  // peña
  const rock = 'M-4,364L-4,300L40,278L74,284L100,264L140,266L168,284L204,280L244,300L244,364Z';
  s += k.obj(rock, 'd2', { fill: T.fill2, w: 1.6 }) + k.clip(rock, k.p('M60,290l10,30l-4,34M140,276l-6,40l8,30M190,290l4,30M20,300l12,30', 'none', T.fg, 0.8));
  // torre
  const tw = 'M86,284L94,128L148,128L156,284Z';
  s += k.obj(tw, null, { fill: T.fill2, w: 1.7 });
  let bricks = ''; for (let j = 0; j < 14; j++) { bricks += k.l(90 + j * 0.4, 138 + j * 10.4, 152 - j * 0.4, 138 + j * 10.4, 0.5); for (let i = 0; i < 4; i++) bricks += k.l(100 + i * 12 + (j % 2) * 6 - j * 0.1, 138 + j * 10.4, 100 + i * 12 + (j % 2) * 6, 148 + j * 10.4, 0.5); }
  s += k.clip(tw, bricks + k.gl(86, 128, 70, 160, { n: 12, a: 0.2, b: 1.0, dir: 'v', op: 0.9 }));
  // ventanas con fuego
  for (const [x, y] of [[112, 170], [136, 200], [116, 236]]) { s += k.glow(x + 2, y + 8, 22, 'goldHi', 0.9) + k.p(`M${x - 6},${y + 18}L${x - 6},${y + 4}Q${x + 2},${y - 6} ${x + 10},${y + 4}L${x + 10},${y + 18}Z`, T.fg, T.fg, 1) + k.p(`M${x - 2},${y + 18}C${x - 8},${y + 4} ${x + 2},${y + 2} ${x + 2},${y - 10}C${x + 8},${y + 2} ${x + 14},${y + 6} ${x + 8},${y + 18}Z`, T.goldHi, T.fg, 0.8) + k.p(`M${x + 1},${y + 18}C${x - 2},${y + 10} ${x + 3},${y + 6} ${x + 4},${y + 2}C${x + 6},${y + 8} ${x + 8},${y + 12} ${x + 6},${y + 18}Z`, T.crimsonHi, 'none'); }
  // corona volada
  s += `<g transform="rotate(-28 160 90) translate(36 -36)">${k.obj('M94,128L96,100L148,100L150,128Z', 'x2', { fill: T.fill2, w: 1.7 })}${k.p('M92,100L96,84L106,92L114,80L122,92L130,80L138,92L148,84L152,100Z', T.fill2, T.fg, 1.4)}${k.crown(122, 76, 40, { n: 3, h: 18 })}</g>`;
  s += k.p('M86,284L94,128L148,128L156,284', 'none', T.fg, 1.6);
  s += k.p('M94,128L104,138L114,126L124,140L134,128L148,128', T.fill2, T.fg, 1.2);
  // yods / llamas que caen
  for (let i = 0; i < 12; i++) { const R = rng(i * 7 + 2), x = 40 + R() * 160, y = 110 + R() * 150; s += k.p(`M${f1(x)},${f1(y)}c3,-6 5,-6 4,-12c4,3 7,8 4,14c-2,4 -8,5 -8,-2Z`, i % 2 ? T.goldHi : T.crimsonHi, T.fg, 0.5); }
  // figuras cayendo
  const falling = (x, y, rot, fem) => `<g transform="translate(${x} ${y}) rotate(${rot})">${k.c(0, -16, 6, T.fill, T.fg, 1)}${k.p('M-6,-26Q0,-34 6,-26', 'none', fem ? T.fg : 'none', 3)}${k.obj('M-6,-9L6,-9L7,12L-7,12Z', 'd3', { fill: fem ? T.crimson : T.fill, col: fem ? 'bl' : 'fg' })}${k.p('M-6,-6L-18,-18M6,-6L16,-22', 'none', T.fg, 3.4)}${k.p('M-6,-6L-18,-18M6,-6L16,-22', 'none', T.fill, 1.8)}${k.p('M-3,12L-8,28M3,12L9,26', 'none', T.fg, 3.4)}${k.p('M-3,12L-8,28M3,12L9,26', 'none', T.fill, 1.8)}</g>`;
  s += falling(44, 190, 160, false) + falling(198, 160, -150, true);
  s += k.stars(0, 0, 240, 40, 10, 8);
  return s;
}

// ---------- 17 La Estrella ----------
export function star(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 40, a: 1.5, b: 0.3, wob: 0.8 });
  s += k.glow(120, 74, 120, 'goldHi', 0.7);
  s += k.rays(120, 74, 38, 200, 32, { c: T.gold, w: 0.8, fillS: false });
  // estrella grande de 8 puntas
  const big = (cx, cy, R) => { let p = []; for (let i = 0; i < 16; i++) { const a = rad(-90 + i * 22.5), r = i % 2 ? R * 0.34 : (i % 4 === 0 ? R : R * 0.74); p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return k.obj(poly(p), 'd3', { fill: T.goldHi, col: 'goldLo', w: 1.5 }); };
  s += big(120, 74, 44) + k.c(120, 74, 8, T.bone, T.fg, 1);
  // siete estrellas
  [[40, 52, 9], [200, 56, 9], [60, 112, 7], [182, 110, 7], [28, 156, 6], [208, 150, 6], [90, 28, 6]].forEach(([x, y, r]) => { s += k.glow(x, y, r * 2.4, 'goldHi', 0.5) + k.starN(x, y, r, r * 0.42, 8, -90, { fill: T.goldHi, w: 0.8 }); });
  s += k.stars(0, 0, 240, 200, 22, 31);
  // colinas, árbol e ibis
  s += k.p('M-4,230Q50,196 100,222T200,216T244,224L244,364L-4,364Z', k.pat('d2'), T.fg, 1.2);
  s += k.tree(204, 232, 74, { seed: 11 }) + k.at(198, 180, 1, 0, k.p('M0,0C6,-6 14,-4 14,2C14,8 6,8 4,6L-2,12L-4,6Z', T.bone, T.fg, 1) + k.p('M13,0l8,3l-6,1', T.fill, T.fg, 0.8) + k.c(10, -1, 0.9, T.fg, 'none'));
  // estanque
  s += k.e(100, 326, 108, 28, T.fill2, T.fg, 1.4) + k.water(0, 304, 200, 44, { n: 9, seed: 5 }) + k.sparkle(70, 322, 2) + k.sparkle(140, 332, 2);
  s += k.p('M-4,306Q50,292 100,298T244,298', 'none', T.fg, 1.2) + k.grass(0, 70, 302, 6, { h: 6 }) + k.grass(176, 240, 304, 7, { h: 6 });
  // mujer arrodillada
  s += limb(k, [[102, 274], [80, 294], [64, 312]], 12, T.fill, 'd3') + limb(k, [[110, 274], [138, 296], [116, 312]], 12, T.fill, 'd3');
  s += k.p('M60,312l-8,6l16,0Z', T.fill, T.fg, 1) + k.p('M112,274C100,252 90,228 94,206L128,206C128,232 126,256 124,274Z', null, 'none');
  const tor = 'M92,202C98,196 120,196 126,202C128,226 124,256 126,276L96,278C92,256 90,226 92,202Z';
  s += k.obj(tor, 'd3', { fill: T.fill, w: 1.4 });
  s += k.p('M92,206Q80,230 76,266M126,206Q132,240 132,270', 'none', T.fg, 0.8);
  s += limb(k, [[98, 210], [112, 232], [74, 252]], 8, T.fill, 'd3') + limb(k, [[122, 210], [136, 232], [150, 248]], 8, T.fill, 'd3');
  s += k.face(110, 182, 11, { hair: 'long' });
  // jarras
  const jar = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})">${k.obj('M-9,-6C-12,4 -10,14 -4,16L4,16C10,14 12,4 9,-6C6,-8 -6,-8 -9,-6Z', 'd3', { fill: T.goldHi, col: 'goldLo' })}${k.p('M-5,-7L-4,-12L4,-12L5,-7', T.goldHi, T.fg, 1.2)}${k.p('M-8,2h16', 'none', T.fg, 0.6)}</g>`;
  s += jar(70, 254, 95) + jar(154, 250, -110);
  // agua cayendo
  s += k.sm([[60, 256], [48, 268], [36, 290], [30, 304]], 2.4, T.fg) + k.sm([[60, 256], [48, 268], [36, 290], [30, 304]], 1.4, T.bone) + k.sm([[162, 254], [176, 270], [186, 292], [196, 304]], 2, T.fg) + k.sm([[162, 254], [176, 270], [186, 292], [196, 304]], 1.2, T.bone);
  for (const [x, y] of [[70, 292], [58, 298], [82, 296], [180, 298], [170, 296], [190, 292]]) s += k.p(`M${x},${y}q3,-8 6,0`, 'none', T.fg, 0.8);
  s += k.sparkle(30, 230, 3) + k.sparkle(214, 200, 3);
  return s;
}

// ---------- 18 La Luna ----------
export function moon(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 40, a: 1.5, b: 0.3, wob: 0.8 });
  s += k.glow(120, 90, 130, 'goldHi', 0.7);
  s += k.rays(120, 100, 52, 220, 34, { c: T.gold, w: 0.8, fillS: false });
  // luna llena con perfil creciente
  s += k.c(120, 100, 52, T.fill, T.fg, 2) + k.rl(120, 100, 48, 56, 4, { a: 1, b: 0.3, c: T.gold, op: 0.9 });
  s += k.crescent(120, 100, 38, { rot: 90, thick: 0.56, fill: T.bone, tone: 'd3', w: 1.4 }).replace('rotate(90)', 'rotate(-12)');
  s += k.c(112, 96, 1.6, T.fg, 'none') + k.p('M124,100q4,4 6,0', 'none', T.fg, 0.7);
  s += k.c(120, 100, 52, k.pat('d3'), 'none', 0, 'opacity=".25"');
  // yods
  for (let i = 0; i < 16; i++) { const R = rng(i + 1), x = 28 + (i * 13.5) % 190, y = 168 + R() * 70; s += k.p(`M${f1(x)},${f1(y)}c2,-5 4,-5 3,-10c3,3 6,7 3,11c-2,3 -6,3 -6,-1Z`, T.goldHi, T.fg, 0.4); }
  // torres
  const tw = (x, h) => k.obj(`M${x - 14},262L${x - 14},${262 - h}L${x - 9},${262 - h}L${x - 9},${262 - h + 6}L${x - 3},${262 - h + 6}L${x - 3},${262 - h}L${x + 3},${262 - h}L${x + 3},${262 - h + 6}L${x + 9},${262 - h + 6}L${x + 9},${262 - h}L${x + 14},${262 - h}L${x + 14},262Z`, 'v3', { fill: T.fill2, w: 1.5 }) + k.p(`M${x - 3},${262 - h + 24}h6v10h-6Z`, T.fg, T.fg, 1);
  s += tw(34, 80) + tw(206, 80);
  s += k.mountains(262, -10, 250, 4, 91, { hgt: 30, base: 270 });
  // suelo y sendero
  s += k.p('M-4,262H244L244,364L-4,364Z', k.pat('d3'), 'none') + k.p('M-4,262H244', 'none', T.fg, 1.4);
  s += k.p('M112,262C100,282 140,296 120,314C108,326 90,336 80,364L174,364C164,336 150,326 142,314C130,296 154,282 132,262Z', T.fill, T.fg, 1.4) + k.p('M120,270C116,284 140,300 124,316M130,270c4,16 20,24 -2,46', 'none', T.fg, 0.5);
  // perro y lobo aullando
  const howl = (x, y, flip, wolf) => {
    const pts = [[-26, 0], [-24, -16], [-16, -32], [-4, -42], [4, -48], [8, -62], [14, -74], [26, -84], [38, -92], [42, -88], [36, -82], [30, -74], [26, -64], [26, -50], [22, -38], [18, -22], [18, 0]];
    const f = wolf ? T.fill2 : T.fill, tn = wolf ? 'd4' : 'd3';
    return `<g transform="translate(${x} ${y}) scale(${flip ? -1 : 1} 1)">${k.sm([[-26, -4], [-38, -8], [-42, -22], [-38, -30]], 4, T.fg)}${k.sm([[-26, -4], [-38, -8], [-42, -22], [-38, -30]], 2.4, f)}${k.obj(smooth(pts, true), tn, { fill: f, w: 1.5 })}${k.p('M18,-40L18,0M8,-30L10,0', 'none', T.fg, 1)}${k.p('M20,-86l-4,-12l10,8Z', T.fg, T.fg, 0.8)}${k.p('M36,-88l6,2', 'none', T.fg, 1.2)}${k.p('M-14,-18C-8,-24 0,-22 2,-14', 'none', T.fg, 0.7)}</g>`;
  };
  s += howl(66, 280, false, false) + howl(176, 280, true, true);
  // cangrejo / langosta saliendo del agua
  s += k.e(120, 350, 34, 10, T.fill2, T.fg, 1) + k.water(88, 344, 64, 14, { n: 3, seed: 2 });
  s += k.at(120, 342, 1, 0, k.e(0, 0, 9, 6, T.crimson, T.fg, 1) + k.p('M-8,-2l-10,-6M-8,2l-10,2M8,-2l10,-6M8,2l10,2', 'none', T.fg, 1.4) + k.p('M-4,-5l-3,-8l5,0M4,-5l3,-8l-5,0', T.crimson, T.fg, 1) + k.c(-2, -3, 0.9, T.fg, 'none') + k.c(2, -3, 0.9, T.fg, 'none') + k.p('M0,6l-2,6M-4,5l-5,5M4,5l5,5M0,6l2,6', 'none', T.fg, 1));
  s += k.sparkle(40, 40, 3) + k.sparkle(200, 30, 3);
  return s;
}

// ---------- 19 El Sol ----------
export function sun(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 30, a: 0.7, b: 0.1, wob: 0.8 });
  s += k.sun(120, 84, 38, { face: true, rayLen: 2.2, n: 32 });
  s += k.cloud(30, 42, 56, 18, { seed: 5 }) + k.cloud(210, 150, 56, 18, { seed: 15 });
  // muro de girasoles
  s += k.r(-4, 210, 248, 120, T.fill2, T.fg, 1.4) + k.gl(-4, 210, 248, 120, { n: 22, a: 0.2, b: 1.2 });
  for (let j = 0; j < 5; j++) s += k.l(-4, 214 + j * 22, 244, 214 + j * 22, 0.5) + Array.from({ length: 12 }, (_, i) => k.l(8 + i * 22 + (j % 2) * 11, 214 + j * 22, 8 + i * 22 + (j % 2) * 11, 236 + j * 22, 0.4)).join('');
  const sunflower = (x, y, r) => { let g = ''; for (let i = 0; i < 14; i++) { const a = i * (360 / 14); g += k.leaf(x, y, r * 1.5, a, { fill: T.goldHi, tone: 'd3', w: r * 0.36 }); } return g + k.c(x, y, r * 0.72, T.fg, T.fg, 1) + k.c(x, y, r * 0.5, k.pat('x3', 'bone'), 'none', 0, 'opacity=".5"'); };
  [[16, 230, 8], [62, 214, 9], [108, 224, 8], [168, 214, 9], [218, 232, 8], [40, 258, 8], [90, 262, 9], [150, 256, 8], [196, 262, 9]].forEach(([x, y, r]) => { s += k.l(x, y, x, 330, 1.2) + sunflower(x, y, r); });
  s += k.p('M-4,328H244L244,364L-4,364Z', k.pat('d3'), T.fg, 1.4) + k.grass(0, 240, 330, 2, { h: 8 });
  // niño sobre caballo blanco
  s += k.horse(112, 324, 1.0, { fill: T.bone, tone: 'd3', col: 'fg', step: 1 });
  // niño
  s += limb(k, [[116, 244], [138, 262], [136, 284]], 7, T.fill, 'd3') + shoe(k, 138, 288, 1, T.fg);
  s += k.obj('M102,214C104,204 124,204 126,214L128,252L100,252Z', null, { fill: T.fill, w: 1.3 }) + k.p('M100,252L128,252', 'none', T.fg, 1.4);
  s += limb(k, [[104, 214], [86, 206], [72, 184]], 6.5, T.fill, 'd3') + limb(k, [[124, 214], [146, 204], [160, 178]], 6.5, T.fill, 'd3') + hand(k, 70, 180, 3) + hand(k, 162, 174, 3);
  s += k.face(115, 192, 10, { hair: 'short' }) + k.p('M104,186Q116,172 128,186', k.pat('d3', 'goldLo'), T.fg, 0.9);
  s += k.p('M102,190Q110,174 118,178M118,172l4,-6l4,6', T.goldHi, T.fg, 0.8);
  // estandarte carmesí
  s += k.l(162, 176, 164, 96, 2.2, T.fg) + k.l(162, 176, 164, 96, 1.1, T.fill2);
  s += k.obj('M164,98C186,88 198,110 222,100L218,128C196,138 186,118 164,126Z', 'd3', { fill: T.crimson, col: 'bl', w: 1.2 });
  s += k.sparkle(26, 120, 3) + k.sparkle(206, 200, 2.6);
  return s;
}

// ---------- 20 El Juicio ----------
export function judgement(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 36, a: 1.2, b: 0.1, wob: 0.8 });
  s += k.glow(120, 70, 120, 'goldHi', 0.8);
  s += k.rays(120, 90, 30, 360, 22, { c: T.gold, w: 0.9, fillS: false, a0: 50, a1: 130, rot: 0 });
  s += k.mountains(244, -10, 250, 5, 55, { hgt: 60, base: 320, snow: true });
  s += k.cloud(34, 130, 70, 24, { seed: 3 }) + k.cloud(206, 120, 70, 24, { seed: 23 }) + k.cloud(120, 130, 150, 40, { seed: 7 });
  // ángel
  s += `<g transform="translate(120 104) scale(1.2) translate(-120 -104)">`;
  s += k.at(120, 96, 1, 0, k.mirror(0, k.wing(8, 0, 80, { rows: 3, rot: 0 })));
  s += gown(k, [106, 134, 96], [90, 150, 160], { fill: T.fill, tone: 'v2', folds: 6 });
  s += limb(k, [[110, 104], [94, 126], [88, 150]], 8, T.fill, 'd3') + limb(k, [[132, 104], [150, 112], [146, 82]], 8, T.fill, 'd3') + hand(k, 146, 78, 3);
  // trompeta
  s += k.p('M142,76L96,48L86,56L136,86Z', 'none', 'none') + k.p('M148,80L108,64L84,38L66,36L74,52L100,72L142,90Z', T.goldHi, T.fg, 1.4) + k.p('M66,36C58,30 48,40 56,48L74,52Z', T.goldHi, T.fg, 1.4);
  s += k.p('M64,34L74,52', 'none', T.fg, 1) + k.c(144, 86, 3.4, T.goldHi, T.fg, 1) + k.l(84, 38, 100, 72, 0.5);
  // pendón con cruz
  s += k.p('M72,50L72,90L102,90L102,50Z', T.bone, T.fg, 1.2) + k.p('M87,56v28M78,66h18', 'none', T.crimson, 3) + k.p('M72,90l5,-5l5,5l5,-5l5,5l5,-5l5,5', T.bone, T.fg, 0.8);
  s += k.face(120, 78, 10.5, { hair: 'long', closed: false });
  s += k.halo(120, 74, 16, { n: 16, len: 1.4 });
  s += `</g>`;
  // mar y ataúdes con muertos
  s += k.p('M-4,300H244L244,364L-4,364Z', k.pat('h3'), T.fg, 1.2) + k.water(-4, 296, 250, 70, { n: 12, seed: 8 });
  const coffin = (x, y, fill, fem, child, arms) => {
    let g = k.obj(`M${x - (child ? 14 : 22)},${y + 8}L${x - (child ? 12 : 20)},${y + 22}L${x + (child ? 12 : 20)},${y + 22}L${x + (child ? 14 : 22)},${y + 8}Z`, 'd3', { fill: T.fill2, w: 1.5 }) + k.p(`M${x - 26},${y + 8}L${x + 26},${y + 8}`, 'none', T.fg, 1.4);
    const h = child ? 0.7 : 1, hy = y - 14 * h - 6;
    g += k.obj(`M${x - 10 * h},${y + 8}L${x - 9 * h},${y - 12 * h}C${x - 8 * h},${y - 18 * h} ${x + 8 * h},${y - 18 * h} ${x + 9 * h},${y - 12 * h}L${x + 10 * h},${y + 8}Z`, 'd3', { fill: T.bone, w: 1.2 });
    g += limb(k, [[x - 8 * h, y - 12 * h], [x - 16 * h, y - 26 * h], [x - 14 * h, y - 40 * h]], 5 * h, T.bone, 'd3') + limb(k, [[x + 8 * h, y - 12 * h], [x + 16 * h, y - 26 * h], [x + 14 * h, y - 40 * h]], 5 * h, T.bone, 'd3') + hand(k, x - 14 * h, y - 42 * h, 2.4 * h) + hand(k, x + 14 * h, y - 42 * h, 2.4 * h);
    g += k.face(x, y - 24 * h, 8.5 * h, { hair: fem ? 'long' : 'short', fill: T.bone });
    return g;
  };
  s += coffin(62, 292, T.bone, false, false) + coffin(178, 292, T.bone, true, false) + coffin(120, 312, T.bone, false, true);
  s += k.sparkle(30, 70, 3) + k.sparkle(208, 60, 3);
  return s;
}

// ---------- 21 El Mundo ----------
export function world(k) {
  const T = k.T; let s = '';
  s += k.sky(0, 0, 240, 360, { n: 38, a: 1.2, b: 0.4, wob: 0.8 });
  s += k.glow(120, 180, 130, 'goldHi', 0.8) + k.rays(120, 180, 70, 260, 36, { c: T.gold, w: 0.8, fillS: false });
  s += k.stars(0, 0, 240, 360, 24, 9);
  // corona de laurel
  const rx = 66, ry = 108, cx = 120, cy = 182;
  s += k.e(cx, cy, rx, ry, T.fill2, T.gold, 2.6) + k.e(cx, cy, rx - 12, ry - 14, T.fill, T.fg, 1.2) + k.e(cx, cy, rx - 12, ry - 14, k.pat('d3', 'goldLo'), 'none', 0, 0, 'opacity=".4"');
  for (let i = 0; i < 26; i++) {
    const t = (i / 26) * Math.PI * 2, x = cx + Math.cos(t) * (rx - 4), y = cy + Math.sin(t) * (ry - 4), tx = -Math.sin(t) * rx, ty = Math.cos(t) * ry, ang = (Math.atan2(ty, tx) * 180) / Math.PI;
    s += k.leaf(x, y, 17, ang - 28, { fill: T.goldHi, tone: 'd3', w: 5 }) + k.leaf(x, y, 17, ang + 28, { fill: T.fill, tone: 'd3', w: 5 });
  }
  for (let i = 0; i < 10; i++) { const t = (i / 10) * Math.PI * 2 + 0.3; s += k.c(cx + Math.cos(t) * (rx + 6), cy + Math.sin(t) * (ry + 6), 2.6, T.crimsonHi, T.fg, 0.6); }
  // cintas rojas en 8
  s += k.p(`M${cx - 30},${cy - ry - 4}C${cx + 10},${cy - ry - 22} ${cx + 40},${cy - ry + 6} ${cx + 18},${cy - ry + 14}C${cx - 4},${cy - ry + 18} ${cx - 20},${cy - ry - 2} ${cx + 16},${cy - ry - 4}`, 'none', T.fg, 7) + k.p(`M${cx - 30},${cy - ry - 4}C${cx + 10},${cy - ry - 22} ${cx + 40},${cy - ry + 6} ${cx + 18},${cy - ry + 14}`, 'none', T.crimsonHi, 4.6);
  s += k.p(`M${cx - 30},${cy + ry + 4}C${cx + 10},${cy + ry + 22} ${cx + 40},${cy + ry - 6} ${cx + 18},${cy + ry - 14}`, 'none', T.fg, 7) + k.p(`M${cx - 30},${cy + ry + 4}C${cx + 10},${cy + ry + 22} ${cx + 40},${cy + ry - 6} ${cx + 18},${cy + ry - 14}`, 'none', T.crimsonHi, 4.6);
  s += k.p(`M${cx + 30},${cy - ry - 4}C${cx - 10},${cy - ry - 22} ${cx - 40},${cy - ry + 6} ${cx - 18},${cy - ry + 14}`, 'none', T.fg, 7) + k.p(`M${cx + 30},${cy - ry - 4}C${cx - 10},${cy - ry - 22} ${cx - 40},${cy - ry + 6} ${cx - 18},${cy - ry + 14}`, 'none', T.crimsonHi, 4.6);
  s += k.p(`M${cx + 30},${cy + ry + 4}C${cx - 10},${cy + ry + 22} ${cx - 40},${cy + ry - 6} ${cx - 18},${cy + ry - 14}`, 'none', T.fg, 7) + k.p(`M${cx + 30},${cy + ry + 4}C${cx - 10},${cy + ry + 22} ${cx - 40},${cy + ry - 6} ${cx - 18},${cy + ry - 14}`, 'none', T.crimsonHi, 4.6);
  // bailarina
  s += k.glow(cx, cy, 70, 'goldHi', 0.6);
  s += k.sm([[78, 108], [100, 96], [124, 112], [146, 100], [166, 88]], 8, T.fg) + k.sm([[78, 108], [100, 96], [124, 112], [146, 100], [166, 88]], 5.4, T.crimson);
  s += limb(k, [[116, 220], [108, 248], [100, 268]], 10, T.fill, 'd3') + limb(k, [[122, 216], [140, 240], [126, 262]], 10, T.fill, 'd3');
  s += k.p('M96,274q4,-6 10,-2l-2,8Z', T.fill, T.fg, 1) + k.p('M122,268q6,-4 10,2l-4,6Z', T.fill, T.fg, 1);
  const tor = 'M104,142C108,134 132,134 136,142C138,170 132,190 130,214L110,214C108,190 102,170 104,142Z';
  s += k.obj(tor, 'd3', { fill: T.fill, w: 1.3 }) + k.p('M110,214Q120,226 130,214', T.crimson, T.fg, 1.2);
  s += k.sm([[84, 168], [102, 190], [126, 192], [150, 176], [160, 150]], 8, T.fg) + k.sm([[84, 168], [102, 190], [126, 192], [150, 176], [160, 150]], 5.4, T.crimson) + k.sm([[84, 168], [102, 190], [126, 192], [150, 176], [160, 150]], 5.4, k.pat('d3', 'bl'), 'opacity=".6"');
  s += limb(k, [[106, 146], [90, 138], [80, 120]], 7, T.fill, 'd3') + limb(k, [[134, 146], [152, 134], [160, 118]], 7, T.fill, 'd3') + hand(k, 78, 116, 2.8) + hand(k, 162, 114, 2.8);
  s += k.wand(70, 140, 88, 100).replace('', '') + k.wand(172, 134, 154, 94);
  s += k.face(120, 120, 11, { hair: 'long', closed: false });
  s += k.p('M108,112Q120,104 132,112', 'none', T.fg, 1);
  // cuatro vivientes en las esquinas
  const orb = (x, y, kind) => {
    let g = k.glow(x, y, 32, 'goldHi', 0.7) + k.at(x, y, 1, 0, k.mirror(0, k.wing(10, 0, 26, { rows: 2, sc: 0.9 }))) + k.cloud(x, y + 14, 44, 14, { seed: kind + 4 }) + k.c(x, y, 13, T.fill, T.fg, 1.6) + k.c(x, y, 10, 'none', T.gold, 0.8);
    if (kind === 0) g += k.face(x, y - 1, 6, { hair: 'long' }) + k.p(`M${x - 10},${y - 14}q10,-4 20,0`, 'none', T.gold, 1.4);
    else if (kind === 1) g += k.p(`M${x - 8},${y + 4}Q${x - 2},${y - 10} ${x + 8},${y - 3}L${x + 10},${y - 6}L${x + 9},${y + 1}Q${x},${y + 10} ${x - 8},${y + 4}Z`, T.fg, T.fg, 0.5) + k.l(x - 8, y + 4, x - 12, y + 9, 1);
    else if (kind === 2) g += k.p(`M${x - 7},${y + 5}L${x - 7},${y - 3}Q${x},${y - 9} ${x + 7},${y - 3}L${x + 7},${y + 5}Q${x},${y + 8} ${x - 7},${y + 5}Z`, T.fg, T.fg, 0.5) + k.p(`M${x - 7},${y - 3}l-4,-5M${x + 7},${y - 3}l4,-5`, 'none', T.fg, 1.4) + k.c(x - 3, y, 1, T.bone, 'none') + k.c(x + 3, y, 1, T.bone, 'none');
    else g += k.p(`M${x - 8},${y + 5}Q${x - 8},${y - 6} ${x},${y - 6}Q${x + 8},${y - 6} ${x + 8},${y + 5}Z`, T.fg, T.fg, 0.5) + k.p(`M${x - 8},${y - 4}l-4,-3M${x + 8},${y - 4}l4,-3`, 'none', T.fg, 1.4) + k.c(x, y, 2.2, T.bone, 'none');
    return g;
  };
  s += orb(26, 46, 0) + orb(214, 46, 1) + orb(26, 318, 2) + orb(214, 318, 3);
  s += k.sparkle(120, 12, 3.5);
  return s;
}
