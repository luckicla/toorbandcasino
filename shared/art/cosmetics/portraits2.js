// Retratos (2/3): El Alquimista, Gato de Medianoche, Búho Lunar, La Dama Velada, El Bufón Encadenado, Serpiente Áurea.
import { P, polar, flamePath, goldGrad, brassGrad, rng, f1, rad } from './common.js';
import { kit } from './portraits.js';
const { SKIN, SKIN_LO, at, hatch, ovalD, almond, stage, sparks } = kit;

// ───────────────────────── El Alquimista
function alquimista(c) {
  const { k, A } = c, R = rng(41);
  let s = stage(c, { c0: '#5a3a10', c1: '#0c0703', ray: '#f2cf74', rayOp: 0.1, seed: 22, stars: 0, cy: 100 });
  // sello alquímico tras la cabeza
  s += k.c(128, 100, 92, 'none', P.goldHi, 2) + k.c(128, 100, 84, 'none', P.gold, 0.8) + k.p(`M128,18L${f1(128 + 71)},141L${f1(128 - 71)},141Z`, 'none', P.gold, 1.4) + k.p(`M128,182L${f1(128 + 71)},59L${f1(128 - 71)},59Z`, 'none', P.gold, 1.4);
  for (let i = 0; i < 12; i++) { const [x, y] = polar(128, 100, 88, i * 30); s += k.c(x, y, 2.4, P.goldHi, P.ink, 0.5); }
  // capucha / túnica
  const robe = 'M4,256C10,206 50,186 92,170L164,170C206,186 246,206 252,256Z';
  s += k.p(robe, k.lg([[0, '#1d3a3a'], [1, '#07100f']]), P.ink, 2.4) + hatch(k, robe, '#000', 0.5);
  s += k.p('M92,172Q128,214 164,172', 'none', P.goldHi, 2.4) + k.p('M60,200Q128,246 196,200', 'none', P.gold, 1);
  const hood = 'M62,170C52,96 76,30 128,26C180,30 204,96 194,170C182,150 168,98 128,98C88,98 74,150 62,170Z';
  // cara
  const faceD = ovalD(128, 112, 32, 42);
  s += k.p(faceD, SKIN, P.ink, 2) + hatch(k, 'M128,72C160,76 158,140 128,152C146,140 150,104 128,72Z', SKIN_LO, 0.5);
  s += k.p(hood, k.lg([[0, '#2a5252'], [1, '#0a1a1a']], 0, 0, 1, 1), P.ink, 2.4) + hatch(k, hood, '#000', 0.45);
  s += k.p('M62,170C74,150 88,98 128,98', 'none', P.goldHi, 1.4, 'opacity=".8"') + k.p('M194,170C182,150 168,98 128,98', 'none', P.goldHi, 1.4, 'opacity=".8"');
  // barba y bigote
  const beard = 'M98,122C92,150 100,196 128,214C156,196 164,150 158,122C150,138 140,134 128,134C116,134 106,138 98,122Z';
  s += k.p(beard, '#efe8d8', P.ink, 2) + hatch(k, beard, '#6a6a6a', 0.5, 'v3');
  for (let i = 0; i < 12; i++) s += k.p(`M${104 + i * 4.6},${140 + (i % 3) * 3}Q${104 + i * 4.6 + (i - 6) * 0.7},${170 + R() * 10} ${112 + i * 3.4},${196 - Math.abs(i - 6) * 4}`, 'none', '#8a8878', 0.7, 'opacity=".7"');
  s += k.p('M106,128Q128,138 150,128Q140,142 128,138Q116,142 106,128Z', '#f6f0e0', P.ink, 1.2);
  s += k.p('M128,108L123,126Q128,130 134,126', 'none', P.ink, 1.1);
  // gafas de latón
  for (const sx of [-1, 1]) {
    const x = 128 + sx * 16;
    s += k.c(x, 108, 14, '#2a1a08', P.ink, 1.6) + k.c(x, 108, 11.2, k.lg([[0, '#fff0b0'], [0.45, '#d6902a'], [1, '#5a2e0a']], 0.2, 0.1, 0.8, 1), P.ink, 1.2) + k.c(x, 108, 5.4, P.ink, 'none') + k.c(x - 3, 105, 2, '#fff', 'none');
    s += k.c(x, 108, 14.8, 'none', brassGrad(k), 3.2);
    for (let i = 0; i < 8; i++) { const [rx, ry] = polar(x, 108, 14.8, i * 45); s += k.c(rx, ry, 0.9, '#ffe3a1', P.ink, 0.3); }
  }
  s += k.p('M130,106Q128,102 126,106', 'none', P.ink, 2.4) + k.p('M114,108L88,104M142,108L168,104', 'none', P.ink, 2.4);
  s += k.p('M96,92Q108,84 120,92M136,92Q148,84 160,92', 'none', '#efe8d8', 2.6);
  // matraz
  const flaskD = 'M198,178L198,194C176,206 172,238 186,248C196,254 216,254 226,246C240,236 232,206 212,194L212,178Z';
  s += k.p(flaskD, '#0c2a1a', P.ink, 2);
  s += k.clip(flaskD, `<rect x="170" y="212" width="80" height="50" fill="${k.lg([[0, '#8dff9a'], [1, '#0b8a3a']])}"/>` + [0, 1, 2, 3, 4].map((i) => k.c(186 + i * 8, 222 + (i % 2) * 8, 2 + (i % 3), '#dfffe0', 'none', 0, 'opacity=".8"')).join(''));
  s += k.p('M200,184Q205,180 210,184', 'none', P.ink, 1) + k.r(195, 170, 20, 9, '#8a5222', P.ink, 1.4) + k.p('M184,208Q178,224 186,238', 'none', '#fff', 2, 'opacity=".5"');
  s += k.p(flaskD, 'none', P.goldHi, 1.2, 'opacity=".5"');
  // mano
  s += k.c(205, 188, 9, SKIN, P.ink, 1.4) + k.p('M196,184l-4,-6M200,180l-2,-8M206,179l1,-8M211,183l4,-6', 'none', P.ink, 1.6);
  let live = `<g ${A('tcPulse', 2.2)}><circle cx="206" cy="232" r="34" fill="${k.rg('#8dff9a', 0.55)}"/></g>`;
  for (let i = 0; i < 5; i++) live += `<g ${A('tcRise', 3 + i * 0.5, { delay: i * 0.9 })}>${k.c(190 + i * 8, 214 - (i % 2) * 2, 2 + (i % 3) * 0.6, '#dfffe0', 'none', 0, 'opacity=".85"')}</g>`;
  live += `<g ${A('tcRise', 5, { delay: 1 })}>${k.c(205, 170, 3, '#b6ffc0', 'none', 0, 'opacity=".6"')}</g>` + sparks(c, 8, 3, 20, 130, P.goldPale);
  return [s, live];
}

// ───────────────────────── Gato de Medianoche
function gato(c) {
  const { k, A } = c, R = rng(51);
  let s = stage(c, { c0: '#14204a', c1: '#04060f', ray: '#bcd0ff', rayOp: 0.08, seed: 17, stars: 40, cy: 110 });
  s += k.c(128, 112, 98, '#e8ecff', 'none', 0, 'opacity=".95"') + k.c(128, 112, 98, k.pat('d3', '#7a86b8'), 'none', 0, 'opacity=".45"') + k.c(128, 112, 98, 'none', '#aab6e8', 3);
  for (const [x, y, r] of [[70, 72, 10], [180, 60, 7], [196, 146, 12], [60, 150, 6]]) s += k.c(x, y, r, 'none', '#8894c8', 1.2);
  // cuerpo y cabeza
  const body = 'M30,256C34,214 70,196 100,192L156,192C186,196 222,214 226,256Z';
  s += k.p(body, '#06070c', P.ink, 2.4);
  const head = 'M56,150C46,112 52,70 64,34L98,70C112,64 144,64 158,70L192,34C204,70 210,112 200,150C194,196 162,214 128,214C94,214 62,196 56,150Z';
  s += k.p(head, k.lg([[0, '#262a3c'], [0.6, '#0a0c14'], [1, '#04050a']], 0, 0, 1, 1), P.ink, 2.6);
  for (const sx of [-1, 1]) s += k.p(sx < 0 ? 'M72,56L88,74L78,86Z' : 'M184,56L168,74L178,86Z', '#8a2a3a', P.ink, 1.2);
  for (let i = 0; i < 90; i++) { const a = R() * 360, rr = 8 + R() * 66, [x, y] = polar(128, 140, rr * 1.1, a); if (y < 62) continue; const dx = (x - 128) * 0.12, dy = (y - 140) * 0.12; s += k.p(`M${f1(x)},${f1(y)}l${f1(dx)},${f1(dy)}`, 'none', '#7b86b0', 0.9, 'opacity=".55"'); }
  // luna de la frente
  s += k.crescent(128, 88, 11, { rot: -90, fill: P.goldHi, stroke: P.ink, w: 1.2 });
  // ojos
  for (const sx of [-1, 1]) {
    const x = 128 + sx * 36, d = `M${x - 24},${112}Q${x},${88} ${x + 24},${112}Q${x},${136} ${x - 24},${112}Z`;
    s += k.p(d, '#d6e84a', P.ink, 2) + k.clip(d, `<rect x="${x - 26}" y="86" width="52" height="52" fill="${k.lg([[0, '#fff9a0'], [0.5, '#c7e03a'], [1, '#4a7a10']], 0, 0, 0, 1)}"/>` + k.e(x, 112, 5.6, 20, P.ink, 'none') + k.c(x - 5, 104, 2.4, '#fff', 'none')) + k.p(d, 'none', P.ink, 2.4);
    s += k.p(`M${x - 26},${112}L${x - 31},${109}`, 'none', P.ink, 1.6);
  }
  // nariz, boca, bigotes
  s += k.p('M118,140L138,140L128,152Z', '#d27a88', P.ink, 1.4) + k.p('M128,152Q128,164 116,166M128,152Q128,164 140,166', 'none', P.ink, 1.6);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) s += k.p(`M${128 + sx * 24},${150 + i * 5}Q${128 + sx * 70},${140 + i * 10} ${128 + sx * 112},${146 + i * 14}`, 'none', '#e8ecff', 1.2, 'opacity=".85"');
  // collar
  s += k.p('M72,196Q128,226 184,196L186,208Q128,240 70,208Z', k.lg([[0, '#b3202e'], [1, '#5a0a14']]), P.ink, 1.8);
  s += k.star4(128, 226, 11, { fill: P.goldHi, stroke: P.ink, w: 1.2, fat: 0.22 }) + k.c(128, 226, 2.4, P.crimsonHi, P.ink, 0.6);
  return [s, `<g ${A('tcPulse', 3.4)}>${k.e(92, 112, 28, 22, k.rg('#d6e84a', 0.5), 'none')}${k.e(164, 112, 28, 22, k.rg('#d6e84a', 0.5), 'none')}</g>` + sparks(c, 7, 11, 16, 60, '#fff')];
}

// ───────────────────────── Búho Lunar
function buho(c) {
  const { k, A } = c, R = rng(61);
  let s = stage(c, { c0: '#1c2a60', c1: '#050818', ray: '#cfe0ff', rayOp: 0.07, seed: 19, stars: 36, cy: 100 });
  s += k.c(172, 74, 70, k.rg('#cfe0ff', 0.5), 'none') + k.crescent(172, 74, 56, { rot: 20, thick: 0.55, fill: '#f4f0da', stroke: P.ink, w: 1.6, tone: 'd3' });
  // rama
  s += k.p('M0,218Q90,204 150,214Q210,222 256,206L256,256H0Z', '#1a120c', P.ink, 2) + hatch(k, 'M0,218Q90,204 150,214Q210,222 256,206L256,256H0Z', '#000', 0.5, 'h3');
  // cuerpo
  const body = 'M62,206C48,150 64,104 100,86L156,86C192,104 208,150 194,206C170,224 86,224 62,206Z';
  s += k.p(body, k.lg([[0, '#8a7a5a'], [0.5, '#4a3e2a'], [1, '#1e160c']], 0, 0, 1, 1), P.ink, 2.6) + hatch(k, body, '#000', 0.5);
  for (let r = 0; r < 5; r++) for (let i = 0; i < 6; i++) { const x = 84 + i * 18 + (r % 2) * 9, y = 150 + r * 13; s += k.p(`M${x - 9},${y}Q${x},${y + 13} ${x + 9},${y}`, 'none', '#d9c9a0', 1.2, 'opacity=".75"'); }
  // cabeza + penachos
  const head = 'M58,92C54,64 70,40 96,36L108,16L120,38L136,38L148,16L160,36C186,40 202,64 198,92C194,126 166,140 128,140C90,140 62,126 58,92Z';
  s += k.p(head, k.lg([[0, '#9a8a68'], [1, '#2a2014']], 0, 0, 1, 1), P.ink, 2.6) + hatch(k, head, '#000', 0.4);
  // discos faciales
  for (const sx of [-1, 1]) {
    const x = 128 + sx * 36;
    s += k.c(x, 90, 33, '#e8dcb8', P.ink, 2.2) + k.rl(x, 90, 33, 26, 4, { a: 1.2, b: 0.4, c: '#6a5a3a' }) + hatch(k, `M${x - 33},90A33,33 0 0 ${sx < 0 ? 0 : 1} ${x + 33},90Z`, '#6a5a3a', 0.35);
    s += k.c(x, 90, 21, P.ink, 'none') + k.c(x, 90, 18, k.lg([[0, '#fff0a0'], [0.5, '#f2b83e'], [1, '#a35a0a']], 0.2, 0.1, 0.8, 1), P.ink, 1.4) + k.c(x, 90, 8.6, P.ink, 'none') + k.c(x - 5, 84, 3.4, '#fff', 'none') + k.c(x + 4, 96, 1.4, '#fff', 'none', 0, 'opacity=".7"');
    s += k.p(`M${x - 22},72Q${x},${60 - 2} ${x + 22},72`, 'none', P.ink, 2.6);
  }
  s += k.p('M128,92L118,112Q128,134 138,112Z', '#e8a83a', P.ink, 1.8) + k.p('M128,92L128,122', 'none', P.ink, 0.9);
  // garras
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) s += k.p(`M${128 + sx * (30 + i * 9)},212l${sx * 2},12`, 'none', P.ink, 4.4) + k.p(`M${128 + sx * (30 + i * 9)},212l${sx * 2},12`, 'none', '#d9c9a0', 2.4);
  return [s, `<g ${A('tcBlink', 6.5, { origin: '92 90' })}>${k.c(92, 90, 22, 'none', 'none')}</g>` + sparks(c, 8, 13, 16, 130, '#fff')];
}

// ───────────────────────── La Dama Velada
function dama(c) {
  const { k, A } = c, R = rng(71);
  let s = stage(c, { c0: '#4a0c18', c1: '#0a0206', ray: '#e0434c', rayOp: 0.09, seed: 23, stars: 0, cy: 104 });
  // vidriera de fondo
  s += k.p('M54,256V90Q54,26 128,18Q202,26 202,90V256Z', 'none', '#7a1a28', 2);
  for (let i = 1; i < 5; i++) s += k.p(`M128,18V256M${54 + i * 30},${56 + Math.abs(2 - i) * 20}V256`, 'none', '#5a1220', 1, 'opacity=".7"');
  // vestido
  const dress = 'M6,256C14,208 54,188 98,176L158,176C202,188 242,208 250,256Z';
  s += k.p(dress, k.lg([[0, '#1a0c14'], [1, '#050205']]), P.ink, 2.4) + hatch(k, dress, '#7a1a28', 0.4, 'd3');
  s += k.p('M98,178Q128,226 158,178', k.pat('x2', '#c9a0a8'), '#d9b8c0', 1.2, 'opacity=".9"');
  s += k.c(128, 200, 11, '#14080c', P.goldHi, 2.4) + k.e(128, 200, 6, 8, '#f1e7cd', P.ink, 1) + k.p('M123,203Q128,194 133,203', '#c9b6a0', 'none', 0);
  // cuello y cara
  s += k.p('M114,158L114,182Q128,190 142,182L142,158Z', '#ecd9d0', P.ink, 1.4);
  const faceD = ovalD(128, 118, 33, 44);
  s += k.p(faceD, '#f1e0d6', P.ink, 2) + hatch(k, 'M128,76C158,80 158,142 128,160C144,140 148,106 128,76Z', '#a07a70', 0.5);
  for (const sx of [-1, 1]) { const x = 128 + sx * 15; s += almond(k, x, 118, 18, 4.6, { iris: '#3a2a4a', closed: false, bone: '#fff' }) + k.p(`M${x - 10},108Q${x},103 ${x + 10},108`, 'none', P.ink, 1.6); }
  s += k.p('M128,120L124,136Q128,139 132,136', 'none', '#7a5a50', 1) + k.p('M117,148Q128,155 139,148Q128,151 117,148Z', '#8a1a28', P.ink, 1) + k.p('M141,126Q143,138 141,146', 'none', '#7ab0ff', 1.2, 'opacity=".8"');
  // velo de encaje
  const veil = 'M70,62C62,120 76,170 128,188C180,170 194,120 186,62C170,40 86,40 70,62Z';
  s += k.p(veil, '#14060a', 'none', 0, 'opacity=".45"') + k.p(veil, k.pat('x2', '#e8c0c8'), 'none', 0, 'opacity=".55"') + k.p(veil, 'none', '#e8c0c8', 1.4);
  for (let i = 0; i < 17; i++) { const t = i / 16, x = 76 + t * 104, y = 66 + Math.sin(t * Math.PI) * 120 - 14; s += k.c(x, y + 8, 2.2, '#e8c0c8', P.ink, 0.5); }
  // sombrero
  s += k.e(128, 62, 100, 17, '#0a0408', P.ink, 2.4) + hatch(k, 'M28,62Q128,86 228,62A100,17 0 0 1 28,62Z', '#7a1a28', 0.5, 'd3');
  const crown = 'M78,60C76,26 100,14 128,14C156,14 180,26 178,60Q128,76 78,60Z';
  s += k.p(crown, '#14080c', P.ink, 2.4) + k.p('M80,52Q128,68 176,52', 'none', '#7a1a28', 7) + k.p('M80,52Q128,68 176,52', 'none', P.ink, 0.8);
  // rosa negra
  s += at(176, 40, 20, k.rose(0, 0, 17, { c: '#14060a', hi: '#3a1a24' }) + k.c(0, 0, 6, '#7a1a28', P.ink, 1)) + k.leaf(160, 40, 18, 200, { fill: '#2a3a20', tone: 'd3' }) + k.leaf(190, 52, 16, 40, { fill: '#2a3a20', tone: 'd3' });
  s += k.p('M168,36Q146,8 116,10', 'none', '#e8c0c8', 1.4, 'opacity=".8"');
  return [s, `<g ${A('tcFall', 6, { delay: 0 })}>${k.e(78, 100, 4, 2.4, '#3a0a14', 'none', 0)}</g><g ${A('tcFall', 7.5, { delay: 3 })}>${k.e(190, 90, 4, 2.4, '#3a0a14', 'none', 0)}</g><g ${A('tcFall', 8.5, { delay: 5 })}>${k.e(116, 60, 3.4, 2, '#3a0a14', 'none', 0)}</g>` + sparks(c, 5, 5, 130, 240, '#e8c0c8')];
}

// ───────────────────────── El Bufón Encadenado
function bufon(c) {
  const { k, A } = c, R = rng(81);
  let s = stage(c, { c0: '#3a0a12', c1: '#0c0306', ray: '#f2cf74', rayOp: 0.0, seed: 27, stars: 0, cy: 110 });
  // arlequín
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const cx = x * 40, cy = y * 40; if ((x + y) % 2 === 0) s += k.p(`M${cx},${cy - 20}L${cx + 20},${cy}L${cx},${cy + 20}L${cx - 20},${cy}Z`, '#7a1020', 'none', 0, 'opacity=".55"'); else s += k.p(`M${cx},${cy - 20}L${cx + 20},${cy}L${cx},${cy + 20}L${cx - 20},${cy}Z`, '#0a0204', 'none', 0, 'opacity=".5"'); }
  // gorguera
  let ruff = '';
  for (let i = 0; i < 15; i++) { const a = 190 + i * 11.4, [x, y] = polar(128, 222, 56, a); ruff += k.e(x, y, 12, 9, i % 2 ? '#f1e7cd' : '#d8cfae', P.ink, 1.4, a + 90); }
  s += `<g>${ruff}</g>`;
  s += k.p('M44,256C52,220 84,206 128,206C172,206 204,220 212,256Z', k.lg([[0, '#b3202e'], [1, '#4a0a14']]), P.ink, 2.2) + k.p('M128,206V256', 'none', P.ink, 1.2);
  for (let i = 0; i < 4; i++) s += k.c(128, 220 + i * 10, 3.4, P.goldHi, P.ink, 0.8);
  // cadenas rotas colgando
  s += k.chain(60, 196, 104, 238, { n: 5, w: 8, c: P.goldHi }) + k.chain(196, 196, 152, 238, { n: 5, w: 8, c: P.goldHi });
  s += k.p('M104,238l8,-4l4,8l-8,4Z', P.goldHi, P.ink, 1.2) + k.p('M152,238l-8,-4l-4,8l8,4Z', P.goldHi, P.ink, 1.2);
  // cara
  const faceD = ovalD(128, 116, 36, 46);
  s += k.p(faceD, '#f1e7cd', P.ink, 2.2);
  s += k.clip(faceD, k.p('M128,50H180V170H128Z', '#14080c', 'none', 0) + hatch(k, 'M128,50H180V170H128Z', '#7a1020', 0.35));
  s += k.p('M128,72V160', 'none', P.ink, 1);
  s += almond(k, 112, 112, 22, 7, { iris: '#2a6a8a' }) + k.p('M102,100Q114,92 124,100', 'none', P.ink, 2) + k.p('M100,124Q112,134 122,124', 'none', '#2a6a8a', 1.4, 'opacity=".7"');
  s += k.p('M133,112Q144,104 156,112Q144,122 133,112Z', '#f1e7cd', P.ink, 1.2) + k.c(145, 112, 5, P.crimsonHi, '#f1e7cd', 1.4) + k.p('M132,98Q146,90 158,98', 'none', '#f1e7cd', 2);
  s += k.p('M128,118L122,138Q128,141 134,138', 'none', P.ink, 1.1);
  s += k.p('M110,152Q128,144 146,152Q128,166 110,152Z', '#8a1a28', P.ink, 1.6) + k.l(110, 152, 146, 152, 1, P.ink);
  s += k.p('M116,126l-1,16', 'none', '#7ab0ff', 1.4, 'opacity=".8"') + k.c(115.4, 144, 1.8, '#9ad0ff', 'none');
  s += k.c(112, 128, 3, 'none', P.crimsonHi, 0.01);
  // gorro de bufón
  const cap = 'M82,86C80,56 98,42 128,44C158,42 176,56 174,86Q128,70 82,86Z';
  s += k.p(cap, '#14080c', P.ink, 2.2) + k.p('M128,44C160,40 178,56 174,86Q150,76 128,74Z', '#b3202e', 'none') + hatch(k, cap, '#000', 0.4);
  const horn = (sx, ang, col, h) => `<g transform="translate(${128 + sx * 40} 56)">${k.p(`M0,0C${sx * 30},-8 ${sx * 62},12 ${sx * 70},${h}C${sx * 56},${h - 18} ${sx * 34},${h - 34} ${sx * -6},${h - 52}Z`, 'none', 'none')}</g>`;
  for (const sx of [-1, 1]) {
    const col = sx < 0 ? '#14080c' : '#b3202e', d = `M${128 + sx * 40},62C${128 + sx * 84},34 ${128 + sx * 112},72 ${128 + sx * 104},118C${128 + sx * 96},84 ${128 + sx * 80},70 ${128 + sx * 36},76Z`;
    s += k.p(d, col, P.ink, 2.2) + hatch(k, d, sx < 0 ? '#7a1020' : '#000', 0.4);
    s += `<g ${A('tcSway', 3 + (sx > 0 ? 0.4 : 0), { origin: `${128 + sx * 104} 118`, ease: 'ease-in-out', delay: sx > 0 ? 1 : 0 })}>${k.c(128 + sx * 104, 126, 9, P.goldHi, P.ink, 1.6) + k.p(`M${128 + sx * 104 - 6},128H${128 + sx * 104 + 6}`, 'none', P.ink, 1) + k.c(128 + sx * 104, 130, 1.8, P.ink, 'none') + k.c(128 + sx * 101, 123, 2.2, '#fff6c0', 'none')}</g>`;
  }
  s += k.c(128, 44, 8, P.goldHi, P.ink, 1.6) + k.star4(128, 62, 5, { fill: P.goldHi, stroke: P.ink, w: 0.8 });
  // grilletes en el cuello
  s += k.p('M92,176Q128,198 164,176', 'none', P.ink, 9) + k.p('M92,176Q128,198 164,176', 'none', '#cfcfc8', 6) + k.p('M92,174Q128,194 164,174', 'none', '#fff', 1.4, 'opacity=".6"') + k.c(128, 195, 6, '#c0b090', P.ink, 1.6);
  return [s, sparks(c, 6, 2, 150, 250, P.goldPale)];
}

// ───────────────────────── Serpiente Áurea
function serpiente(c) {
  const { k, A } = c, R = rng(91);
  let s = stage(c, { c0: '#8a3a10', c1: '#1a0804', ray: '#ffe9a0', rayOp: 0.13, seed: 29, stars: 0, cy: 96, nr: 24 });
  s += k.c(128, 96, 66, '#ffdf8a', 'none', 0, 'opacity=".9"') + k.c(128, 96, 66, 'none', P.goldHi, 2) + k.rl(128, 96, 66, 78, 3, { a: 1.4, b: 0.5, c: '#ffe9a0', op: 0.7 });
  const gold = k.lg([[0, '#fff3bd'], [0.35, '#e6b94f'], [0.7, '#8a6420'], [1, '#5a3c0c']], 0, 0, 1, 1);
  // arena
  s += k.p('M0,226Q60,208 128,222Q200,236 256,214V256H0Z', '#4a2a10', P.ink, 2) + hatch(k, 'M0,226Q60,208 128,222Q200,236 256,214V256H0Z', '#000', 0.5, 'h3');
  // espirales del cuerpo
  for (const [cy, rx, o] of [[232, 92, 0], [218, 74, 1], [204, 56, 0]]) {
    s += k.e(128, cy, rx, 18, gold, P.ink, 2.2) + hatch(k, `M${128 - rx},${cy}A${rx},18 0 0 0 ${128 + rx},${cy}Z`, '#3a2208', 0.55);
    for (let i = 0; i < 13; i++) { const a = Math.PI + (i / 12) * Math.PI, x = 128 + Math.cos(a) * rx * 0.96, y = cy + Math.sin(a) * -18 * 0.96; s += k.p(`M${f1(x)},${f1(cy + 16)}L${f1(x + 6)},${f1(cy - 2)}`, 'none', P.ink, 0.8, 'opacity=".5"'); }
  }
  // cuello
  const neck = 'M96,210C98,170 108,150 112,130L144,130C148,150 158,170 160,210Q128,222 96,210Z';
  s += k.p(neck, gold, P.ink, 2.4) + hatch(k, neck, '#3a2208', 0.5);
  for (let i = 0; i < 7; i++) { const y = 150 + i * 9; s += k.p(`M${112 - i * 2},${y}Q128,${y + 8} ${144 + i * 2},${y}`, 'none', P.ink, 0.9, 'opacity=".7"'); }
  // capuchón de cobra
  const hood = 'M128,134C84,130 46,104 50,64C54,40 84,30 128,30C172,30 202,40 206,64C210,104 172,130 128,134Z';
  s += k.p(hood, k.lg([[0, '#ffe9a0'], [0.45, '#d9a032'], [1, '#6a420c']], 0, 0, 1, 1), P.ink, 2.8) + hatch(k, hood, '#3a2208', 0.45);
  for (let i = 0; i < 5; i++) s += k.p(`M128,${48 + i * 14}Q${128 - 60 + i * 6},${58 + i * 12} ${128 - 74 + i * 9},${60 + i * 8}M128,${48 + i * 14}Q${128 + 60 - i * 6},${58 + i * 12} ${128 + 74 - i * 9},${60 + i * 8}`, 'none', P.ink, 0.8, 'opacity=".55"');
  // antiparras del capuchón
  for (const sx of [-1, 1]) { const x = 128 + sx * 36; s += k.c(x, 96, 17, '#f1e7cd', P.ink, 2) + k.c(x, 96, 11, P.crimson, P.ink, 1.4) + k.c(x, 96, 5, P.ink, 'none'); }
  s += k.p('M128,60L112,96Q128,118 144,96Z', 'none', P.ink, 0.01);
  // cabeza
  const head = 'M104,74C104,44 116,32 128,32C140,32 152,44 152,74C152,92 142,100 128,100C114,100 104,92 104,74Z';
  s += k.p(head, gold, P.ink, 2.4) + hatch(k, 'M128,32C140,32 152,44 152,74C152,92 142,100 128,100C138,86 140,52 128,32Z', '#3a2208', 0.5);
  for (const sx of [-1, 1]) { const x = 128 + sx * 14; s += k.p(`M${x - 8},62Q${x},54 ${x + 8},62Q${x},70 ${x - 8},62Z`, '#fff2b0', P.ink, 1.4) + k.e(x, 62, 2, 6, P.ink, 'none') + k.p(`M${x - 9},54L${x + 9},56`, 'none', P.ink, 1.6); }
  s += k.c(122, 84, 1.4, P.ink, 'none') + k.c(134, 84, 1.4, P.ink, 'none') + k.p('M128,36L128,52', 'none', P.ink, 1) + k.star4(128, 44, 4, { fill: P.crimsonHi, stroke: P.ink, w: 0.6 });
  // lengua bífida
  const tongue = `<g ${A('tcFlick', 1.6, { origin: '128 100' })}>${k.p('M128,100Q128,114 126,122L120,132M126,122L134,132', 'none', P.ink, 3.4)}${k.p('M128,100Q128,114 126,122L120,132M126,122L134,132', 'none', P.crimsonHi, 1.6)}</g>`;
  s += k.p('M118,96Q128,104 138,96', 'none', P.ink, 1.6);
  return [s, tongue + `<g ${A('tcSweep', 5.5, { ease: 'ease-in-out' })}><path d="M-60,30L-30,30L50,250L20,250Z" fill="#fff" opacity=".18"/></g>` + sparks(c, 10, 31, 20, 200, '#fff6c8')];
}

export const PORTRAITS = { portrait_alquimista: alquimista, portrait_gato: gato, portrait_buho: buho, portrait_dama: dama, portrait_bufon: bufon, portrait_serpiente: serpiente };
