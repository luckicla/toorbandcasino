// Retratos (3/3): El Barquero, Ciervo Astado, Medusa de Mármol, Autómata, Espectro, El Ojo.
import { P, polar, flamePath, goldGrad, brassGrad, rng, f1, rad, uid } from './common.js';
import { kit } from './portraits.js';
const { SKIN, SKIN_LO, at, hatch, ovalD, almond, stage, sparks } = kit;

// ───────────────────────── El Barquero
function barquero(c) {
  const { k, A } = c, R = rng(101);
  let s = stage(c, { c0: '#1c4a40', c1: '#030a08', ray: '#9fffd0', rayOp: 0.06, seed: 33, stars: 18, cy: 90 });
  s += k.c(116, 92, 72, '#dff2e4', P.ink, 2) + hatch(k, 'M116,20A72,72 0 0 1 116,164A54,72 0 0 0 116,20Z', '#6a8a7a', 0.5);
  for (const [x, y, r] of [[96, 70, 10], [136, 112, 13], [88, 120, 6]]) s += k.c(x, y, r, 'none', '#8aa89a', 1.2);
  // agua
  s += k.p('M0,190H256V256H0Z', '#06120f', 'none') + k.water(0, 192, 256, 64, { n: 12, c: '#6fbfa0', seed: 3 });
  for (let i = 0; i < 6; i++) s += k.l(116 - 24 + i * 8, 172 + i * 3, 116 + 24 - i * 8, 172 + i * 3, 2.2 - i * 0.25, '#dff2e4', 'opacity=".5"');
  // barca
  const hull = 'M4,206Q128,232 252,206L238,238Q128,266 18,238Z';
  s += k.p('M4,206Q-2,190 14,178Q10,196 26,206Z', '#2a1a10', P.ink, 2) + k.p(hull, k.lg([[0, '#4a2c18'], [1, '#150a06']]), P.ink, 2.6) + hatch(k, hull, '#000', 0.5, 'h3');
  for (let i = 0; i < 3; i++) s += k.p(`M${14 + i * 4},${214 + i * 9}Q128,${236 + i * 9} ${242 - i * 4},${214 + i * 9}`, 'none', '#8a5a30', 1, 'opacity=".5"');
  // figura
  const cloak = 'M72,222C76,164 86,106 106,70C112,44 144,44 150,70C170,106 180,164 184,222Q128,236 72,222Z';
  s += k.p(cloak, k.lg([[0, '#2a3a36'], [1, '#050908']]), P.ink, 2.6) + hatch(k, cloak, '#000', 0.55);
  for (let i = 0; i < 9; i++) s += k.p(`M${100 + i * 7},${100 + i * 3}Q${96 + i * 8},170 ${90 + i * 10},216`, 'none', '#5a7a70', 0.8, 'opacity=".5"');
  const hood = 'M92,100C84,60 100,28 128,26C156,28 172,60 164,100C156,86 144,80 128,80C112,80 100,86 92,100Z';
  s += k.p(hood, k.lg([[0, '#34463f'], [1, '#080e0c']], 0, 0, 1, 1), P.ink, 2.6) + hatch(k, hood, '#000', 0.45);
  s += k.e(128, 64, 24, 30, '#020504', P.ink, 1.4);
  s += k.p('M110,76Q128,96 146,76', 'none', '#8aa89a', 1, 'opacity=".5"') + k.p('M122,78L128,70L134,78Z', '#1a2a24', 'none') + k.l(118, 86, 138, 86, 0.8, '#8aa89a', 'opacity=".45"');
  // brazos y pértiga con linterna
  s += k.p('M186,26L196,240', 'none', P.ink, 6.5) + k.p('M186,26L196,240', 'none', '#6a4a2a', 4) + k.p('M186,28Q172,16 158,24', 'none', P.ink, 4.4) + k.p('M186,28Q172,16 158,24', 'none', '#6a4a2a', 2.4);
  s += k.p('M168,150L190,138', 'none', P.ink, 9) + k.p('M168,150L190,138', 'none', '#1d2a26', 6.4);
  s += k.c(191, 137, 5.6, '#e9ecd2', P.ink, 1.2) + k.p('M187,133l-3,-4M191,131l0,-5M195,133l3,-4', 'none', P.ink, 1.6);
  // linterna
  s += k.p('M150,34V44', 'none', P.ink, 1.4) + k.r(142, 44, 16, 26, '#1a1208', P.ink, 1.8) + k.p('M140,44L150,36L160,44Z', P.goldLo, P.ink, 1.4) + k.r(140, 70, 20, 4, P.goldLo, P.ink, 1.2);
  s += k.p('M146,48V68M150,48V68M154,48V68', 'none', P.goldLo, 0.8);
  // moneda
  s += k.c(86, 176, 9, P.goldHi, P.ink, 1.4) + k.c(86, 176, 6, 'none', P.goldLo, 0.7) + k.l(86, 172, 86, 180, 1, P.goldLo);
  const live = `<g ${A('tcPulse', 2.4)}><circle cx="150" cy="58" r="40" fill="${k.rg('#c8ff9a', 0.7)}"/></g>`
    + `<g ${A('tcFlick', 1.2, { origin: '50% 100%' })}><g transform="translate(150 66)">${k.p(flamePath(8, 16), '#d8ff8a', P.ink, 0.8)}${k.p(flamePath(4, 9), '#fff', 'none', 0)}</g></g>`
    + `<g ${A('tcPulse', 3.2)}>${k.c(118, 62, 3.2, '#c8ff9a', 'none')}${k.c(138, 62, 3.2, '#c8ff9a', 'none')}${k.c(118, 62, 9, k.rg('#c8ff9a', 0.7), 'none')}${k.c(138, 62, 9, k.rg('#c8ff9a', 0.7), 'none')}</g>`
    + `<g ${A('tcDrift', 14)}>${k.e(60, 186, 56, 7, '#cfe8da', 'none', 0, 0, 'opacity=".16"')}</g><g ${A('tcDrift', 18, { delay: 6 })}>${k.e(196, 198, 62, 8, '#cfe8da', 'none', 0, 0, 'opacity=".14"')}</g>`;
  return [s, live + sparks(c, 5, 12, 20, 120, '#d8ffe8')];
}

// ───────────────────────── Ciervo Astado
function ciervo(c) {
  const { k, A } = c, R = rng(111);
  let s = stage(c, { c0: '#16382a', c1: '#030a06', ray: '#e8ffd0', rayOp: 0.07, seed: 35, stars: 24, cy: 80 });
  s += k.c(128, 76, 88, k.rg('#e8ffd0', 0.5), 'none') + k.c(128, 76, 66, 'none', P.goldHi, 2.4) + k.rl(128, 76, 66, 74, 3, { a: 1.2, b: 0.4, c: '#e8ffd0', op: 0.6 });
  // árboles
  for (const [x, h] of [[8, 190], [34, 220], [222, 200], [248, 224]]) { s += k.p(`M${x - 6},256L${x - 2},${256 - h}L${x + 2},${256 - h}L${x + 6},256Z`, '#050a07', 'none') ; for (let i = 0; i < 5; i++) s += k.p(`M${x},${256 - h + i * 24}l${-14 - i * 3},${20}H${x}l${14 + i * 3},${-20}Z`, '#060d09', 'none', 0, 'opacity=".95"'); }
  // cuello y pecho
  const neck = 'M66,256C72,224 94,196 112,176L144,176C162,196 184,224 190,256Z';
  s += k.p(neck, k.lg([[0, '#7a5a30'], [1, '#2a1a0c']]), P.ink, 2.4) + hatch(k, neck, '#000', 0.4);
  for (let i = 0; i < 40; i++) { const x = 84 + R() * 90, y = 196 + R() * 60; s += k.p(`M${f1(x)},${f1(y)}l${f1((x - 128) * 0.06)},${f1(6)}`, 'none', '#d9b078', 0.9, 'opacity=".5"'); }
  s += k.p('M96,236Q128,248 160,236L156,256H100Z', '#f1e7cd', P.ink, 1.4) + hatch(k, 'M96,236Q128,248 160,236L156,256H100Z', '#9a8a68', 0.4);
  // astas
  const beams = [[[116, 104], [98, 86], [84, 62], [80, 38], [88, 12]], [[98, 88], [74, 84], [58, 68]], [[84, 62], [62, 54], [46, 34]], [[81, 38], [66, 28], [60, 10]], [[112, 98], [100, 90], [98, 72]]];
  const tips = [[88, 12], [58, 68], [46, 34], [60, 10], [98, 72]];
  for (const sx of [-1, 1]) for (const pts of beams) {
    const q = pts.map(([x, y]) => [128 + sx * (128 - x), y]);
    s += k.sm(q, 8.2, P.ink) + k.sm(q, 5.4, '#e9dcb8') + k.sm(q, 1.4, '#fff8e4', 'opacity=".8" transform="translate(-1 -1)"') + k.sm(q, 5.4, k.pat('v3', '#7a6a4a'), 'opacity=".5"');
  }
  // orejas
  for (const sx of [-1, 1]) s += at(128 + sx * 40, 120, sx * 52, k.e(0, 0, 12, 26, '#6a4a28', P.ink, 2) + k.e(0, 2, 6.4, 18, '#c98a8a', 'none') + hatch(k, 'M-12,0A12,26 0 0 0 12,0Z', '#000', 0.4));
  // cabeza
  const head = 'M92,122C94,100 106,92 128,92C150,92 162,100 164,122C166,160 152,196 128,226C104,196 90,160 92,122Z';
  s += k.p(head, k.lg([[0, '#9a7040'], [0.6, '#6a4626'], [1, '#2a180a']], 0, 0, 1, 1), P.ink, 2.6) + hatch(k, head, '#000', 0.4);
  s += k.p('M128,96C114,130 112,170 128,226C144,170 142,130 128,96Z', '#c9a070', 'none', 0, 'opacity=".4"');
  for (let i = 0; i < 40; i++) { const t = R(), y = 100 + t * 120, hw = 34 - t * 22, x = 128 + (R() - 0.5) * 2 * hw; s += k.p(`M${f1(x)},${f1(y)}l${f1((128 - x) * 0.1)},${f1(5)}`, 'none', '#e8c898', 0.8, 'opacity=".5"'); }
  for (const sx of [-1, 1]) { const x = 128 + sx * 22; s += k.e(x, 138, 11, 6.4, '#080604', P.ink, 1.6, sx * -12) + k.c(x - sx * 2, 138, 3, '#e8a83a', 'none') + k.c(x - sx * 3.6, 135.6, 1.4, '#fff', 'none') + k.p(`M${x - 13},132Q${x},126 ${x + 13},132`, 'none', P.ink, 1.6); }
  s += k.e(128, 216, 14, 9, '#0c0806', P.ink, 1.6) + k.e(122, 216, 2.6, 3.4, '#4a3a2a', 'none') + k.e(134, 216, 2.6, 3.4, '#4a3a2a', 'none') + k.p('M128,224Q128,232 118,232M128,224Q128,232 138,232', 'none', P.ink, 1.4);
  let live = '';
  tips.forEach(([x, y], i) => { for (const sx of [-1, 1]) { const px = 128 + sx * (128 - x); live += `<g ${A('tcTwinkle', 2.4 + i * 0.3, { delay: i * 0.5 + (sx > 0 ? 0.9 : 0), origin: 'c' })}><circle cx="${px}" cy="${y}" r="12" fill="${k.rg(P.goldHi, 0.9)}"/>${k.star4(px, y, 5.4, { fill: '#fff8d0', stroke: 'none', fat: 0.16 })}</g>`; } });
  return [s, live + sparks(c, 6, 7, 20, 200, '#e8ffd0')];
}

// ───────────────────────── Medusa de Mármol
function medusa(c) {
  const { k, A } = c, R = rng(121);
  let s = stage(c, { c0: '#124a50', c1: '#030c0e', ray: '#a8fff0', rayOp: 0.08, seed: 37, stars: 0, cy: 110 });
  const marble = k.lg([[0, '#fbf8f0'], [0.5, '#d4d6d0'], [1, '#8a9290']], 0, 0, 1, 1);
  // serpientes de piedra
  const N = 7;
  for (const sx of [-1, 1]) for (let i = 0; i < N; i++) {
    const a = -178 + i * (150 / (N - 1)) + 14, R0 = 40, [x0, y0] = polar(0, 0, R0, a), len = 42 + (i % 3) * 9, pts = [];
    for (let j = 0; j <= 9; j++) { const t = j / 9, rr = R0 + t * len, aa = a + Math.sin(t * 5 + i) * 14 * t; const [x, y] = polar(0, 0, rr, aa); pts.push([128 + sx * -x, 106 + y * 1.0]); }
    const w = 11 - (i % 2) * 2;
    s += k.sm(pts, w + 3, P.ink) + k.sm(pts, w, marble) + k.sm(pts, w * 0.6, k.pat('d3', '#5a6a68'), 'opacity=".5"') + k.sm(pts, 1.1, '#fff', 'opacity=".7"');
    const [hx, hy] = pts[pts.length - 1], [px, py] = pts[pts.length - 2], ang = (Math.atan2(hy - py, hx - px) * 180) / Math.PI;
    s += at(hx, hy, ang, k.p('M-2,-6C6,-8 14,-4 16,0C14,4 6,8 -2,6Z', marble, P.ink, 1.8) + k.c(7, -2.6, 1.7, '#7cffdc', P.ink, 0.5) + k.p('M16,0L22,-3M16,0L22,3', 'none', P.ink, 1));
  }
  // busto
  const bust = 'M18,256C26,222 64,204 100,196L156,196C192,204 230,222 238,256Z';
  s += k.p(bust, marble, P.ink, 2.4) + hatch(k, bust, '#5a6a68', 0.5);
  for (let i = 0; i < 5; i++) s += k.p(`M${70 + i * 28},210Q${76 + i * 28},232 ${64 + i * 30},256`, 'none', '#8a9290', 1.2, 'opacity=".8"');
  s += k.p('M96,198Q128,230 160,198', 'none', P.goldHi, 3) + k.p('M96,198Q128,230 160,198', 'none', P.ink, 0.8);
  s += k.p('M110,168L110,198Q128,208 146,198L146,168Z', marble, P.ink, 1.6) + hatch(k, 'M110,168L110,198Q128,208 146,198L146,168Z', '#5a6a68', 0.4);
  // rostro
  const face = ovalD(128, 114, 38, 50);
  s += k.p(face, marble, P.ink, 2.4) + hatch(k, 'M128,66C166,70 166,150 128,166C148,146 152,98 128,66Z', '#5a6a68', 0.55);
  s += k.p('M92,92Q106,76 128,80Q150,76 164,92C150,84 106,84 92,92Z', '#d9d9d2', P.ink, 1.4);
  for (const sx of [-1, 1]) { const x = 128 + sx * 17; s += k.p(`M${x - 11},112Q${x},102 ${x + 11},112Q${x},120 ${x - 11},112Z`, '#0c1a1a', P.ink, 1.6) + k.p(`M${x - 13},101Q${x},93 ${x + 13},101`, 'none', P.ink, 2.2); }
  s += k.p('M128,112L122,136Q128,141 134,136', 'none', P.ink, 1.3) + k.p('M114,150Q128,156 142,150Q128,160 114,150Z', '#c9c6bc', P.ink, 1.4);
  // kintsugi
  const crack = 'M148,66L142,86L152,102L140,124L150,142L144,160';
  s += k.p(crack, 'none', '#6a4a10', 3.6) + k.p(crack, 'none', P.goldHi, 2) + k.p('M142,86L128,92L130,104', 'none', P.goldHi, 1.4) + k.p('M100,100L108,116L98,130', 'none', P.goldHi, 1.4) + k.p('M78,206L96,222L88,240', 'none', P.goldHi, 1.8);
  const live = `<g ${A('tcPulse', 3.4)}>${k.c(111, 112, 12, k.rg('#7cffdc', 0.85), 'none')}${k.c(145, 112, 12, k.rg('#7cffdc', 0.85), 'none')}${k.c(111, 112, 2.6, '#c8fff2', 'none')}${k.c(145, 112, 2.6, '#c8fff2', 'none')}</g>`
    + `<g ${A('tcSweep', 6, { ease: 'ease-in-out' })}><path d="M-70,20L-46,20L40,250L16,250Z" fill="#fff" opacity=".16"/></g>`;
  return [s, live + sparks(c, 5, 3, 20, 100, '#c8fff2')];
}

// ───────────────────────── Autómata
function automata(c) {
  const { k, A } = c, R = rng(131);
  let s = stage(c, { c0: '#5a3a1c', c1: '#0e0804', ray: '#ffd890', rayOp: 0.06, seed: 41, stars: 0, cy: 120 });
  const br = brassGrad(k), brDark = k.lg([[0, '#b87c3a'], [1, '#4a2a10']], 0, 0, 1, 1);
  // engranajes de fondo
  const gear = (cx, cy, r, n, col, op) => { const pts = []; for (let i = 0; i < n; i++) { const a = (i * 360) / n; pts.push(polar(cx, cy, r, a - 4), polar(cx, cy, r + 8, a - 2.2), polar(cx, cy, r + 8, a + 2.2), polar(cx, cy, r, a + 4)); } return k.p('M' + pts.map((p) => `${f1(p[0])},${f1(p[1])}`).join('L') + 'Z', col, P.ink, 1.2, `opacity="${op}"`) + k.c(cx, cy, r * 0.5, '#0e0804', P.ink, 1.2, `opacity="${op}"`); };
  s += gear(36, 40, 34, 14, '#6a4220', 0.8) + gear(222, 52, 40, 16, '#5a3818', 0.8) + gear(214, 214, 36, 14, '#6a4220', 0.8) + gear(30, 220, 28, 12, '#5a3818', 0.8);
  // hombros y cuello
  const sh = 'M10,256C16,222 56,208 98,204L158,204C200,208 240,222 246,256Z';
  s += k.p(sh, brDark, P.ink, 2.6) + hatch(k, sh, '#000', 0.45);
  for (let i = 0; i < 7; i++) s += k.c(34 + i * 31, 238 + (i % 2) * 6, 3.2, '#3a2410', P.ink, 1) + k.c(33, 237, 0.01, 'none');
  s += k.p('M108,176H148V206H108Z', '#2a1808', P.ink, 2);
  for (let i = 0; i < 5; i++) s += k.p(`M106,${180 + i * 6}Q128,${186 + i * 6} 150,${180 + i * 6}`, 'none', br, 3.6) + k.p(`M106,${180 + i * 6}Q128,${186 + i * 6} 150,${180 + i * 6}`, 'none', P.ink, 0.8);
  // cabeza
  const head = 'M70,92C70,48 100,34 128,34C156,34 186,48 186,92V150C186,168 170,180 152,180H104C86,180 70,168 70,150Z';
  s += k.p(head, br, P.ink, 3) + hatch(k, head, '#3a2208', 0.4);
  s += k.p('M82,100C82,64 104,50 128,50C152,50 174,64 174,100V150C174,160 164,168 150,168H106C92,168 82,160 82,150Z', '#3a2410', P.ink, 2) + hatch(k, 'M82,100C82,64 104,50 128,50C152,50 174,64 174,100V150C174,160 164,168 150,168H106C92,168 82,160 82,150Z', '#000', 0.5);
  s += k.p('M84,70Q128,40 172,70', 'none', '#ffe3a1', 1.6, 'opacity=".8"') + k.l(128, 34, 128, 50, 2, P.ink);
  for (const [x, y] of [[80, 56], [176, 56], [80, 164], [176, 164], [128, 40]]) s += k.c(x, y, 3.6, '#ffe3a1', P.ink, 1) + k.l(x - 2, y - 2, x + 2, y + 2, 0.7, P.ink);
  // ojos
  for (const sx of [-1, 1]) { const x = 128 + sx * 28; s += k.c(x, 108, 23, brDark, P.ink, 2.4) + k.c(x, 108, 19, '#1a0e04', P.ink, 1.6) + k.c(x, 108, 15, k.lg([[0, '#fff0b0'], [0.5, '#f2a82b'], [1, '#8a3a08']], 0.3, 0.2, 0.8, 1), P.ink, 1.2) + k.c(x, 108, 6, P.ink, 'none') + k.c(x - 5, 102, 3, '#fff', 'none'); for (let i = 0; i < 12; i++) { const [rx, ry] = polar(x, 108, 21, i * 30); s += k.c(rx, ry, 1.1, '#ffe3a1', P.ink, 0.3); } }
  // rejilla de la boca
  s += k.r(98, 142, 60, 20, '#0e0804', P.ink, 2);
  for (let i = 0; i < 9; i++) s += k.l(104 + i * 6.2, 144, 104 + i * 6.2, 160, 2, br);
  // orejas-engranaje (animadas) y llave
  const earGear = (x, dir) => { const pts = []; for (let i = 0; i < 10; i++) { const a = i * 36; pts.push(polar(0, 0, 15, a - 8), polar(0, 0, 21, a - 5), polar(0, 0, 21, a + 5), polar(0, 0, 15, a + 8)); } return `<g transform="translate(${x} 112)"><g ${A(dir > 0 ? 'tcSpin' : 'tcSpinR', 9, { origin: '0 0' })}>${k.p('M' + pts.map((p) => `${f1(p[0])},${f1(p[1])}`).join('L') + 'Z', br, P.ink, 1.8)}${k.c(0, 0, 8, '#2a1808', P.ink, 1.4)}${[0, 90, 180, 270].map((a) => k.l(0, 0, polar(0, 0, 8, a)[0], polar(0, 0, 8, a)[1], 1.4, P.ink)).join('')}</g></g>`; };
  let live = earGear(62, 1) + earGear(194, -1);
  live += `<g transform="translate(128 28)"><g ${A('tcSpin', 8, { origin: '0 0' })}>${k.p('M-1.6,0V-16', 'none', P.ink, 6) + k.p('M-1.6,0V-16', 'none', br, 3.4) + k.p('M0,-16C-18,-30 -30,-10 -14,-8C-8,-8 -4,-12 0,-16C4,-12 8,-8 14,-8C30,-10 18,-30 0,-16Z', br, P.ink, 2)}</g></g>`;
  live += `<g ${A('tcPulse', 2.2)}>${k.c(100, 108, 27, k.rg('#ffc860', 0.6), 'none')}${k.c(156, 108, 27, k.rg('#ffc860', 0.6), 'none')}</g>`;
  for (let i = 0; i < 4; i++) live += `<g ${A('tcRise', 4, { delay: i * 1 })}>${k.c(174 + (i % 2) * 6, 40 - (i % 3) * 3, 5 + i, '#e8e0d0', 'none', 0, 'opacity=".5"')}</g>`;
  s += k.p('M168,52V30H182V52Z', brDark, P.ink, 1.6);
  return [s, live];
}

// ───────────────────────── Espectro
function espectro(c) {
  const { k, A } = c, R = rng(141);
  let s = stage(c, { c0: '#12404a', c1: '#02080a', ray: '#b8f0ff', rayOp: 0.06, seed: 43, stars: 20, cy: 100 });
  s += k.c(128, 100, 90, k.rg('#7fd8ff', 0.4), 'none');
  for (let i = 0; i < 5; i++) s += k.e(128, 226 + i * 6, 110 - i * 14, 8, '#cfeaf0', 'none', 0, 0, `opacity="${0.12 - i * 0.015}"`);
  const body = 'M128,22C82,22 66,74 70,122C72,162 58,198 36,240C58,232 72,244 90,230C104,246 118,238 128,252C138,238 152,246 166,230C184,244 198,232 220,240C198,198 184,162 186,122C190,74 174,22 128,22Z';
  const g = k.lg([[0, '#f4fdff', 0.95], [0.6, '#a8d8e4', 0.82], [1, '#4a8aa0', 0.35]], 0, 0, 0, 1);
  const art = k.p(body, g, '#d8f6ff', 2.6) + hatch(k, body, '#2a5a6a', 0.35, 'v2');
  let s2 = art;
  for (let i = 0; i < 7; i++) s2 += k.p(`M${88 + i * 13},${130 + i * 2}Q${84 + i * 14},190 ${74 + i * 18},238`, 'none', '#2a5a6a', 0.9, 'opacity=".4"');
  // brazos tendidos
  for (const sx of [-1, 1]) { const pts = [[128 + sx * 52, 150], [128 + sx * 84, 156], [128 + sx * 110, 140], [128 + sx * 118, 118]]; s2 += k.sm(pts, 13, '#d8f6ff', 'opacity=".25"') + k.sm(pts, 8, '#e6fbff', 'opacity=".9"') + k.sm(pts, 8, P.ink, 'opacity=".0"'); for (let i = 0; i < 4; i++) s2 += k.p(`M${128 + sx * 118},118l${sx * (i - 1.5) * 4},${-14 - (i % 2) * 3}`, 'none', '#e6fbff', 2.6); }
  // capucha / cara hueca
  s2 += k.e(128, 86, 34, 40, '#020a0e', '#d8f6ff', 2) + k.p('M104,66Q128,50 152,66', 'none', '#d8f6ff', 1.6, 'opacity=".7"');
  s2 += k.e(114, 82, 8.5, 12, '#000', 'none') + k.e(142, 82, 8.5, 12, '#000', 'none') + k.e(128, 118, 8, 14, '#000', '#d8f6ff', 1.4);
  // corona rota
  s2 += k.p('M92,40L100,22L112,34L128,16L144,34L156,22L164,40', 'none', P.ink, 6) + k.p('M92,40L100,22L112,34L128,16L144,34L156,22L164,40', 'none', P.goldHi, 3.4) + k.c(128, 16, 3.4, P.crimsonHi, P.ink, 0.8) + k.p('M138,30L142,36', 'none', P.ink, 2.4);
  // cadena rota
  s2 += k.chain(64, 168, 40, 206, { n: 4, w: 7, c: P.goldHi }) + k.chain(192, 168, 216, 206, { n: 4, w: 7, c: P.goldHi });
  const live = `<g ${A('tcPulse', 2.8)}>${k.e(114, 84, 14, 18, k.rg('#7fd8ff', 0.9), 'none')}${k.e(142, 84, 14, 18, k.rg('#7fd8ff', 0.9), 'none')}${k.c(114, 86, 3, '#fff', 'none')}${k.c(142, 86, 3, '#fff', 'none')}</g>`;
  let wisps = '';
  for (let i = 0; i < 6; i++) wisps += `<g ${A('tcRise', 5 + i * 0.7, { delay: i * 1.2 })}>${k.e(70 + i * 24, 230 - (i % 2) * 10, 3, 6, '#cfeaf0', 'none', 0, 0, 'opacity=".7"')}</g>`;
  return [`<g>${s}</g>`, `<g ${A('tcBob', 5, { ease: 'ease-in-out' })}>${s2}${live}</g>` + wisps + sparks(c, 6, 4, 20, 90, '#e6fbff')];
}

// ───────────────────────── El Ojo
function ojo(c) {
  const { k, A } = c, R = rng(151);
  let s = stage(c, { c0: '#3a0a10', c1: '#030102', ray: '#ffd070', rayOp: 0.0, seed: 47, stars: 0, cy: 120 });
  s += k.c(128, 120, 118, k.rg('#ffb040', 0.55), 'none');
  s += k.rays(128, 120, 84, 124, 40, { c: P.gold, w: 1.1, rot: -90 });
  s += k.rays(128, 120, 84, 104, 40, { c: P.goldHi, w: 0.8, rot: -80, wavy: false });
  s += k.rl(128, 120, 78, 88, 4, { a: 2, b: 0.6, c: P.goldHi });
  // luna y estrellas en esquinas
  for (const [x, y, r] of [[34, 32, 14], [222, 32, 14]]) s += k.crescent(x, y, r, { rot: x < 100 ? 30 : -30, dir: x < 100 ? 1 : -1, fill: P.goldHi, stroke: P.ink, w: 1.2, tone: 'd3' });
  // párpados
  const lid = 'M24,120C62,48 194,48 232,120C194,192 62,192 24,120Z';
  s += k.p('M16,120C58,36 198,36 240,120C198,204 58,204 16,120Z', '#14040a', P.ink, 2.6);
  s += k.p(lid, '#fff4dc', P.ink, 3);
  const cid = uid('oc');
  k.defs.push(`<clipPath id="${cid}"><path d="${lid}"/></clipPath>`);
  let inner = `<rect x="16" y="40" width="224" height="160" fill="${k.lg([[0, '#f6e6c0'], [0.5, '#fffaf0'], [1, '#d8c498']], 0, 0, 0, 1)}"/>`;
  for (let i = 0; i < 14; i++) { const a = rad(i * 25.7 + 8), x0 = 128 + Math.cos(a) * 110, y0 = 120 + Math.sin(a) * 60; inner += k.p(`M${f1(x0)},${f1(y0)}Q${f1((x0 + 128) / 2 + 6)},${f1((y0 + 120) / 2 - 4)} ${f1(128 + Math.cos(a) * 50)},${f1(120 + Math.sin(a) * 32)}`, 'none', P.crimson, 0.8, 'opacity=".5"'); }
  inner += hatch(k, 'M16,40H240V80H16Z', '#6a3a1a', 0.4, 'h3');
  const iris = `<circle cx="128" cy="120" r="56" fill="${k.lg([[0, '#ffe9a0'], [0.4, '#d9902a'], [0.8, '#8a1a1a'], [1, '#3a0408']], 0.3, 0.2, 0.8, 1)}" stroke="${P.ink}" stroke-width="2.4"/>` + Array.from({ length: 36 }, (_, i) => { const [ax, ay] = polar(128, 120, 22, i * 10), [bx, by] = polar(128, 120, 54, i * 10); return k.l(ax, ay, bx, by, 0.7, '#3a0a04', 'opacity=".55"'); }).join('') + k.rl(128, 120, 38, 54, 3, { a: 1, b: 0.4, c: '#3a0a04', op: 0.6 })
    + k.c(128, 120, 22, P.ink, 'none') + k.e(128, 120, 5, 22, '#000', 'none') + k.c(112, 102, 7, '#fff', 'none') + k.c(144, 138, 3, '#fff', 'none', 0, 'opacity=".7"');
  inner += `<g ${A('tcGaze', 10, { ease: 'ease-in-out' })}>${iris}</g>`;
  inner += `<rect x="16" y="40" width="224" height="160" fill="${k.lg([[0, '#000', 0.5], [0.3, '#000', 0], [0.7, '#000', 0], [1, '#000', 0.45]], 0, 0, 0, 1)}"/>`;
  let eyeG = `<g ${A('tcBlink', 6.4, { origin: '128 120' })}><g clip-path="url(#${cid})">${inner}</g>${k.p(lid, 'none', P.ink, 3.4)}${k.p('M24,120C62,48 194,48 232,120', 'none', P.goldHi, 1.6, 'opacity=".9"')}`;
  for (let i = 1; i < 17; i++) { const t = i / 17, x = 24 + t * 208, y = 120 - 70 * Math.sin(t * Math.PI) * 0.98 + 6 * Math.sin(t * Math.PI * 2) * 0, a = (t - 0.5) * 70; eyeG += `<path d="M${f1(x)},${f1(y)}l${f1(Math.sin(rad(a)) * 14)},${f1(-Math.cos(rad(a)) * 14)}" stroke="${P.ink}" stroke-width="2" fill="none" stroke-linecap="round"/>`; }
  eyeG += `</g>`;
  s += k.p('M128,196Q122,214 128,226Q134,214 128,196Z', P.crimsonHi, P.ink, 1.4);
  const live = `<g ${A('tcPulse', 3)}>${k.c(128, 120, 70, k.rg('#ffcf6a', 0.35), 'none')}</g>` + `<g ${A('tcSpin', 120, { origin: '128 120' })}>${k.rays(128, 120, 112, 124, 20, { c: P.goldPale, w: 0.7, wavy: false })}</g>` + sparks(c, 10, 8, 20, 230, P.goldPale);
  return [s, eyeG + live];
}

export const PORTRAITS = { portrait_barquero: barquero, portrait_ciervo: ciervo, portrait_medusa: medusa, portrait_automata: automata, portrait_espectro: espectro, portrait_ojo: ojo };
