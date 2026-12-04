// Toorband Casino — retratos exclusivos 256×256 (pensados para recorte circular; el sujeto cabe en r≈118).
// Cada retrato es (ctx) -> string  |  [arte, vivo]. El arte pasa por el filtro de «grabado» (estático);
// lo animado va en `vivo`, fuera del filtro, para que animar no obligue a recalcularlo.
import { P, CX, CY, polar, annulus, makeCtx, svgWrap, flamePath, glint, goldGrad, boneGrad, brassGrad, rng, f1, poly, smooth, uid, rad } from './common.js';

const SKIN = '#e9d6a8', SKIN_LO = '#b99660';
const at = (x, y, rot, inner, sc = 1) => `<g transform="translate(${f1(x)} ${f1(y)})${rot ? ` rotate(${f1(rot)})` : ''}${sc !== 1 ? ` scale(${sc})` : ''}">${inner}</g>`;
const hatch = (k, d, col = '#000', op = 0.4, kind = 'd3') => k.p(d, k.pat(kind, col), 'none', 0, `opacity="${op}"`);
const ovalD = (cx, cy, rx, ry) => `M${f1(cx - rx)},${f1(cy - ry * 0.1)}C${f1(cx - rx)},${f1(cy - ry * 1.15)} ${f1(cx + rx)},${f1(cy - ry * 1.15)} ${f1(cx + rx)},${f1(cy - ry * 0.1)}C${f1(cx + rx)},${f1(cy + ry * 0.55)} ${f1(cx + rx * 0.5)},${f1(cy + ry)} ${f1(cx)},${f1(cy + ry)}C${f1(cx - rx * 0.5)},${f1(cy + ry)} ${f1(cx - rx)},${f1(cy + ry * 0.55)} ${f1(cx - rx)},${f1(cy - ry * 0.1)}Z`;
const almond = (k, x, y, w, h, o = {}) => {
  const { iris = P.gold, ink = P.ink, lid = true, closed = false, bone = '#fff8e8', pupil = ink, sw = 1.3, shine = true } = o;
  const d = closed ? `M${f1(x - w / 2)},${f1(y)}Q${f1(x)},${f1(y + h)} ${f1(x + w / 2)},${f1(y)}` : `M${f1(x - w / 2)},${f1(y)}Q${f1(x)},${f1(y - h * 1.7)} ${f1(x + w / 2)},${f1(y)}Q${f1(x)},${f1(y + h * 1.5)} ${f1(x - w / 2)},${f1(y)}Z`;
  if (closed) return k.p(d, 'none', ink, sw * 1.4) + k.l(x - w / 2, y, x - w / 2 - 2, y - 2, 1, ink) + k.l(x + w / 2, y, x + w / 2 + 2, y - 2, 1, ink);
  let s = k.p(d, bone, 'none');
  s += k.clip(d, k.c(x, y, h * 1.05, iris, ink, 0.8) + k.c(x, y, h * 0.55, pupil, 'none') + (shine ? k.c(x - h * 0.3, y - h * 0.35, h * 0.22, '#fff', 'none') : ''));
  s += k.p(d, 'none', ink, sw * 1.3);
  if (lid) s += k.p(`M${f1(x - w / 2 - 1)},${f1(y - 0.5)}Q${f1(x)},${f1(y - h * 2.3)} ${f1(x + w / 2 + 1)},${f1(y - 0.5)}`, 'none', ink, sw);
  return s;
};

/** Escenario: degradado, rayos, estrellas. Devuelve el SVG del fondo; `finish` pone viñeta y filete. */
function stage(c, o = {}) {
  const { k } = c, { c0 = '#2a1a40', c1 = '#0d0818', ray = P.goldHi, rayOp = 0.1, stars = 30, seed = 1, cy = 110, nr = 30 } = o;
  const gid = uid('pb');
  k.defs.push(`<radialGradient id="${gid}" cx=".5" cy="${f1(cy / 256)}" r=".78"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></radialGradient>`);
  let s = `<rect width="256" height="256" fill="url(#${gid})"/>`;
  if (rayOp) for (let i = 0; i < nr; i++) { const a = (i * 360) / nr, [x0, y0] = polar(128, cy, 0, a), [x1, y1] = polar(128, cy, 260, a - 3.4), [x2, y2] = polar(128, cy, 260, a + 3.4); s += `<path d="M${x0},${y0}L${f1(x1)},${f1(y1)}L${f1(x2)},${f1(y2)}Z" fill="${ray}" opacity="${rayOp}"/>`; }
  if (stars) s += k.stars(6, 6, 244, 244, stars, seed, { c: P.goldPale, big: 3.4, small: 0.9 });
  return s;
}
function finish(c, o = {}) {
  const { k } = c, vg = uid('vv');
  k.defs.push(`<radialGradient id="${vg}" cx=".5" cy=".5" r=".72"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${o.v ?? 0.62}"/></radialGradient>`);
  return `<rect width="256" height="256" fill="url(#${vg})"/><rect x="5" y="5" width="246" height="246" fill="none" stroke="${P.gold}" stroke-width="2.4"/><rect x="10" y="10" width="236" height="236" fill="none" stroke="${P.goldLo}" stroke-width="0.9" opacity=".9"/>`;
}
const sparks = (c, n, seed, y0 = 40, y1 = 220, col = P.goldPale) => { const R = rng(seed); let g = ''; for (let i = 0; i < n; i++) g += `<g ${c.A('tcTwinkle', 2.5 + R() * 2.5, { delay: R() * 4, origin: 'c' })}>${c.k.star4(20 + R() * 216, y0 + R() * (y1 - y0), 2.2 + R() * 2.4, { fill: col, stroke: 'none', fat: 0.14 })}</g>`; return g; };

// ───────────────────────── La Vidente
function vidente(c) {
  const { k, A } = c;
  let s = stage(c, { c0: '#3d1f66', c1: '#0a0618', ray: '#c9a6ff', rayOp: 0.13, seed: 4, stars: 26 });
  s += k.c(128, 104, 96, k.rg('#b58cff', 0.5), 'none');
  const cloak = 'M6,256C12,206 50,186 100,176L156,176C206,186 244,206 250,256Z';
  s += k.p(cloak, k.lg([[0, '#2a1a4a'], [1, '#0c0618']]), P.ink, 2.2) + hatch(k, cloak, '#000', 0.5, 'd3');
  s += k.p('M96,178Q128,200 160,178', 'none', P.goldHi, 2.2) + k.p('M60,196Q128,230 196,196', 'none', P.gold, 1.2, 'opacity=".8"');
  for (let i = 0; i < 9; i++) s += k.star4(40 + i * 22, 224 + (i % 2) * 14, 3.2, { fill: P.goldHi, stroke: 'none' });
  s += k.p('M112,166L112,190Q128,200 144,190L144,166Z', SKIN, P.ink, 1.4);
  const face = ovalD(128, 116, 36, 46);
  s += k.p(face, SKIN, P.ink, 2) + hatch(k, 'M128,70C170,70 168,150 128,162C150,150 158,100 128,70Z', SKIN_LO, 0.55);
  // pañuelo con monedas
  const scarf = 'M70,120C60,58 96,28 128,28C160,28 196,58 186,120L172,98C152,82 104,82 84,98Z';
  s += k.p(scarf, k.lg([[0, '#b3202e'], [1, '#4a0a14']], 0, 0, 1, 1), P.ink, 2.2) + hatch(k, scarf, '#000', 0.4);
  s += k.p('M84,52Q128,26 172,52M78,72Q128,40 178,72', 'none', P.ink, 0.8, 'opacity=".6"') + k.p('M80,100Q128,76 176,100', 'none', P.goldHi, 3.4) + k.p('M80,100Q128,76 176,100', 'none', P.ink, 0.8);
  for (let i = 0; i < 11; i++) { const t = i / 10, x = 80 + t * 96, y = 100 - Math.sin(t * Math.PI) * 24; s += k.c(x, y + 5, 2.7, P.goldHi, P.ink, 0.6); }
  // ojos con kohl
  for (const sx of [-1, 1]) {
    const x = 128 + sx * 16;
    s += almond(k, x, 114, 20, 5.4, { iris: '#c98a1c' }) + k.p(`M${x - 11 * sx},116L${x + 14 * sx},111`, 'none', P.ink, 1.6) + k.p(`M${x - 11},104Q${x},97 ${x + 11},104`, 'none', P.ink, 1.4);
  }
  s += k.p('M128,116L124,134Q128,137 133,134', 'none', P.ink, 1.1);
  // velo
  const veil = 'M90,126C108,132 148,132 166,126L174,152C166,188 90,188 82,152Z';
  s += k.p(veil, '#d8c6ff', '#e8d9ff', 1.4, 'opacity=".58"') + k.p(veil, k.pat('x2', '#5a3a9a'), 'none', 0, 'opacity=".5"');
  for (let i = 0; i < 12; i++) { const t = i / 11, x = 86 + t * 84, y = 126 + Math.sin(t * Math.PI) * 52 - 6 + (i % 2) * 3; s += k.c(x, y + 8, 2.1, P.goldHi, P.ink, 0.5) + k.l(x, y + 2, x, y + 6, 0.5, P.goldHi); }
  s += k.p('M118,150Q128,155 138,150', 'none', '#7a1520', 1.2, 'opacity=".6"');
  for (const sx of [-1, 1]) s += k.c(128 + sx * 38, 138, 6, 'none', P.goldHi, 2) + k.c(128 + sx * 38, 146, 2.6, P.crimsonHi, P.ink, 0.6);
  // bola de cristal
  s += k.p('M92,256Q100,236 128,236Q156,236 164,256Z', goldGrad(k), P.ink, 1.8);
  s += k.c(128, 214, 34, k.lg([[0, '#9a7aff'], [0.5, '#3a2478'], [1, '#0c0620']], 0.3, 0, 0.7, 1), P.ink, 2.4) + k.p('M106,198Q112,188 126,186', 'none', '#fff', 3, 'opacity=".55"');
  s += k.starN(128, 214, 13, 4, 8, -90, { fill: P.goldHi, stroke: P.ink, w: 0.8 });
  return [s, `<g ${A('tcBreath', 3.6, { origin: '128 214' })}><circle cx="128" cy="214" r="46" fill="${k.rg('#b58cff', 0.55)}"/></g>`
    + `<g ${A('tcPulse', 2.6)}><circle cx="128" cy="66" r="14" fill="${k.rg(P.goldHi, 0.95)}"/>${k.p('M117,66Q128,57 139,66Q128,75 117,66Z', '#fff8e0', P.ink, 1)}${k.c(128, 66, 3.6, P.crimsonHi, P.ink, 0.6)}</g>` + sparks(c, 8, 7, 24, 150, '#e6d6ff')];
}

// ───────────────────────── El Cuervo Coronado
function cuervo(c) {
  const { k, A } = c;
  let s = stage(c, { c0: '#6a1420', c1: '#14040a', ray: '#ff9a5a', rayOp: 0.1, seed: 12, stars: 14, cy: 100 });
  s += k.c(92, 96, 78, k.lg([[0, '#fff4d8'], [1, '#d8b878']]), P.ink, 2) + hatch(k, 'M92,18A78,78 0 0 1 92,174A60,78 0 0 0 92,18Z', '#7a4a1a', 0.5);
  for (const [x, y, r] of [[62, 70, 9], [108, 120, 12], [80, 134, 6], [118, 66, 5]]) s += k.c(x, y, r, 'none', '#a78850', 1) + hatch(k, `M${x - r},${y}A${r},${r} 0 0 0 ${x + r},${y}Z`, '#7a4a1a', 0.5);
  // pecho plumas
  const chest = 'M18,256C24,214 60,176 106,164L168,168C214,178 242,214 244,256Z';
  s += k.p(chest, k.lg([[0, '#262a3a'], [1, '#07080d']]), P.ink, 2.4);
  for (let r = 0; r < 6; r++) for (let i = 0; i < 9 - (r % 2); i++) { const x = 40 + i * 24 + (r % 2) * 12, y = 186 + r * 13; s += k.p(`M${x - 11},${y}Q${x},${y + 14} ${x + 11},${y}`, 'none', '#7b86b0', 1.1, 'opacity=".7"'); }
  // cuello y cabeza
  const head = 'M96,128C92,80 124,56 158,64C176,68 182,92 176,110C172,128 168,150 170,168L98,170C100,156 98,142 96,128Z';
  s += k.p(head, k.lg([[0, '#2a3042'], [0.55, '#0c0e16'], [1, '#05060a']], 0, 0, 1, 1), P.ink, 2.4);
  for (let i = 0; i < 26; i++) { const t = i / 25, x = 104 + t * 70, y = 80 + Math.sin(t * 6) * 6 + t * 50; s += k.p(`M${f1(x)},${f1(y)}l${f1(-6 - t * 3)},${f1(8)}`, 'none', '#8b97c4', 0.9, 'opacity=".55"'); }
  for (let i = 0; i < 9; i++) { const x = 98 + i * 9; s += k.p(`M${x},170l${f1(-5)},${f1(-16)}l${f1(8)},${f1(8)}Z`, '#0b0d14', P.ink, 0.8); }
  // pico
  s += k.p('M168,92C196,92 226,112 236,134C216,132 190,130 170,124Z', k.lg([[0, '#3a3d4e'], [1, '#07080c']], 0, 0, 0, 1), P.ink, 2.2) + k.p('M172,108C196,108 218,120 232,132', 'none', '#8b97c4', 1.2, 'opacity=".7"') + k.p('M170,124C192,124 214,128 236,134', 'none', P.ink, 2) + k.c(190, 104, 1.6, '#000', 'none');
  // ojo
  s += k.c(150, 90, 12, '#1a0408', P.ink, 1.6) + k.c(150, 90, 8.5, P.crimsonHi, P.ink, 1) + k.c(150, 90, 4.2, P.ink, 'none') + k.c(147, 87, 1.8, '#fff', 'none') + k.p('M136,80Q150,70 164,80', 'none', P.ink, 2);
  // corona
  s += at(126, 70, -9, k.crown(0, 0, 66, { n: 5, h: 36 }) + k.c(0, -30, 3.6, P.crimsonHi, P.ink, 0.8));
  s += k.p('M92,76L168,70', 'none', P.ink, 0.01);
  return [s, `<g ${A('tcPulse', 2.8)}><circle cx="150" cy="90" r="15" fill="${k.rg(P.crimsonHi, 0.8)}"/></g>` + sparks(c, 6, 5, 20, 120, '#ffd0a0')];
}

// ───────────────────────── Polilla Esfinge
function polilla(c) {
  const { k, A } = c, R = rng(31);
  let s = stage(c, { c0: '#2f1a10', c1: '#070403', ray: '#f2cf74', rayOp: 0.09, seed: 8, stars: 22, cy: 120 });
  s += k.c(128, 120, 100, k.rg('#f2cf74', 0.35), 'none');
  const eye = (x, y, r) => k.c(x, y, r, '#f5e6b8', P.ink, 1.4) + k.c(x, y, r * 0.78, '#17120d', 'none') + k.c(x, y, r * 0.56, P.crimsonHi, 'none') + k.c(x, y, r * 0.3, '#17120d', 'none') + k.c(x - r * 0.15, y - r * 0.15, r * 0.14, '#fff3d0', 'none');
  const fw = k.lg([[0, '#f6d896'], [0.5, '#b87430'], [1, '#3a1c0c']], 1, 0.4, 0, 0.8), hw = k.lg([[0, '#f0b04a'], [0.5, '#a3201f'], [1, '#240810']], 1, 0.3, 0, 0.8);
  const wing = () => {
    const fd = 'M118,126C92,112 40,92 10,30Q30,34 42,22Q62,40 80,26Q100,42 120,34C122,64 122,100 118,126Z';
    const hd = 'M118,136C96,138 54,158 30,214Q50,208 62,222Q80,206 96,214Q112,200 124,198C124,170 122,150 118,136Z';
    let g = k.p(hd, hw, P.ink, 2.4) + hatch(k, hd, '#000', 0.4) + k.p(fd, fw, P.ink, 2.4) + hatch(k, fd, '#2a1408', 0.4);
    for (const [x, y] of [[14, 32], [40, 26], [70, 30], [100, 38]]) g += k.p(`M116,124Q${(x + 116) / 2},${(y + 124) / 2 + 6} ${x},${y}`, 'none', P.ink, 0.8, 'opacity=".6"');
    g += k.p('M14,32Q50,86 112,122', 'none', P.goldPale, 1.4, 'opacity=".7"') + eye(70, 72, 15) + eye(86, 186, 11);
    for (let i = 0; i < 40; i++) g += k.c(14 + R() * 100, 28 + R() * 180, 0.7 + R(), '#fff3d0', 'none', 0, `opacity="${f1(0.15 + R() * 0.3)}"`);
    return g;
  };
  const w = (mirror) => `<g${mirror ? ' transform="translate(256 0) scale(-1 1)"' : ''}>${wing()}</g>`;
  s += w(false) + w(true);
  // cuerpo peludo
  const body = 'M128,92C100,92 92,128 98,160C102,196 116,232 128,246C140,232 154,196 158,160C164,128 156,92 128,92Z';
  s += k.p(body, k.lg([[0, '#d9b980'], [0.5, '#8a6030'], [1, '#3a2410']], 0, 0, 1, 1), P.ink, 2.4) + hatch(k, body, '#1a0c04', 0.5);
  for (let i = 0; i < 70; i++) { const y = 96 + R() * 140, hw2 = 26 * Math.sin(Math.PI * ((y - 92) / 160)) ** 0.6 * 0.95, x = 128 + (R() - 0.5) * 2 * hw2; s += k.p(`M${f1(x)},${f1(y)}l${f1((x - 128) * 0.08)},${f1(5)}`, 'none', '#f2e0b0', 0.9, 'opacity=".5"'); }
  // calavera en el tórax
  s += k.skull(128, 152, 30, { jaw: true, crown: false });
  for (let i = 0; i < 4; i++) s += k.p(`M${112 + i * 2},${196 + i * 9}Q128,${200 + i * 9} ${144 - i * 2},${196 + i * 9}`, 'none', '#2a1408', 1.2, 'opacity=".7"');
  // cabeza
  s += k.c(128, 86, 20, '#bf9a5c', P.ink, 2) + hatch(k, 'M108,86A20,20 0 0 0 148,86Z', '#2a1408', 0.5) + eye(116, 84, 8) + eye(140, 84, 8);
  s += k.p('M128,92L124,108L132,108Z', '#3a2410', P.ink, 1);
  // antenas plumosas
  let ant = '';
  for (const sx of [-1, 1]) {
    const sp = `M${128 + sx * 8},70C${128 + sx * 12},46 ${128 + sx * 36},28 ${128 + sx * 62},20`;
    ant += k.p(sp, 'none', P.ink, 3) + k.p(sp, 'none', '#d9b980', 1.2);
    for (let i = 1; i < 16; i++) { const t = i / 16, x = 128 + sx * (8 + 54 * t), y = 70 - 50 * Math.sin(t * 1.7) * (0.7 + t * 0.3); ant += k.l(x, y, x + sx * 3, y - 10 * (1 - t * 0.5), 1, P.ink) + k.l(x, y, x - sx * 2, y + 8 * (1 - t * 0.5), 0.9, P.ink); }
  }
  s += ant;
  return [s, `<g ${A('tcPulse', 3)}>${k.c(70, 72, 20, k.rg('#ff7a5a', 0.4), 'none')}${k.c(186, 72, 20, k.rg('#ff7a5a', 0.4), 'none')}</g>` + sparks(c, 10, 9, 20, 230, '#fff3d0')];
}

// ───────────────────────── Calavera de Azúcar
function azucar(c) {
  const { k, A } = c;
  let s = stage(c, { c0: '#124a52', c1: '#06141a', ray: '#ffd070', rayOp: 0.1, seed: 15, stars: 0, cy: 118 });
  // papel picado
  const cols = ['#e0434c', '#f2a82b', '#3ac0b0', '#c85cf0', '#8fd25a'];
  for (let i = 0; i < 8; i++) { const x = 6 + i * 31.5; s += k.p(`M${x},6H${x + 31.5}V30L${x + 15.75},40L${x},30Z`, cols[i % 5], P.ink, 1) + k.c(x + 15.75, 18, 4, 'none', P.ink, 0.8) + k.p(`M${x + 6},12l4,4l-4,4M${x + 25},12l-4,4l4,4`, 'none', P.ink, 0.7); }
  s += k.p('M0,8Q128,24 256,8', 'none', P.ink, 1.4);
  const flower = (x, y, r, col, col2) => { let g = ''; for (let i = 0; i < 8; i++) { const a = i * 45; g += at(x, y, a, k.e(0, -r * 0.7, r * 0.3, r * 0.52, col, P.ink, 0.9)); } return g + k.c(x, y, r * 0.36, col2, P.ink, 1) + k.c(x, y, r * 0.14, P.ink, 'none'); };
  // cráneo grande
  s += k.skull(128, 140, 150, { jaw: true });
  s += k.c(128, 100, 66, 'none', 'none');
  // decoración: ojos con flores, frente con sol, nariz corazón
  s += flower(94, 128, 24, '#e0434c', '#f2cf74') + flower(162, 128, 24, '#3ac0b0', '#f2cf74');
  s += k.c(94, 128, 8, P.ink, 'none') + k.c(162, 128, 8, P.ink, 'none');
  s += k.sun(128, 74, 10, { face: false, n: 12, c: P.gold });
  for (const sx of [-1, 1]) {
    s += k.p(`M${128 + sx * 20},60Q${128 + sx * 50},56 ${128 + sx * 52},84`, 'none', '#c85cf0', 2.4) + k.c(128 + sx * 52, 90, 3.6, '#f2a82b', P.ink, 0.8);
    s += flower(128 + sx * 58, 168, 11, '#f2a82b', '#e0434c');
    for (let i = 0; i < 3; i++) s += k.c(128 + sx * (46 + i * 7), 150 + i * 5, 1.9, '#8fd25a', P.ink, 0.5);
  }
  s += k.p('M128,150L117,162Q115,170 128,175Q141,170 139,162Z', P.ink, 'none') + k.p('M128,153C124,150 119,153 122,157C124,160 128,162 128,162C128,162 132,160 134,157C137,153 132,150 128,153Z', '#e0434c', 'none');
  // boca cosida
  s += k.p('M92,194Q128,208 164,194', 'none', P.ink, 2.4);
  for (let i = 0; i < 9; i++) { const x = 98 + i * 7.6; s += k.l(x, 192 + Math.sin(i / 8 * Math.PI) * 5, x + 1.6, 207 - Math.abs(4 - i) * 0.8, 1.4, P.ink); }
  for (let i = 0; i < 7; i++) s += k.c(98 + i * 10, 224, 2.2, ['#e0434c', '#f2a82b', '#3ac0b0'][i % 3], P.ink, 0.5);
  // corona de caléndulas
  for (let i = 0; i < 9; i++) { const a = -160 + i * 18.5, [x, y] = polar(128, 128, 76, a); s += k.c(x, y, 9, '#f6a21c', P.ink, 1.3) + k.c(x, y, 5.5, '#ffd24a', P.ink, 0.7) + k.c(x, y, 2, '#c45a0e', 'none'); }
  s += k.p('M54,236Q128,262 202,236L216,256H40Z', '#14303a', P.ink, 1.6);
  return [s, `<g ${A('tcTwinkle', 3, { origin: 'c' })}>${k.star4(128, 74, 7, { fill: '#fff', stroke: 'none' })}</g>` + sparks(c, 6, 3, 60, 210, '#ffe9a0')];
}

export const PORTRAITS = { portrait_vidente: vidente, portrait_cuervo: cuervo, portrait_polilla: polilla, portrait_azucar: azucar };

/** Dibuja un retrato (función de ctx) como SVG cuadrado 256×256. */
export function renderPortrait(fn, { size, animate = true, label = 'Retrato' } = {}) {
  const c = makeCtx({ animate });
  const out = fn(c);
  const [art, live = ''] = Array.isArray(out) ? out : [out, ''];
  const rid = c.k.rough(1.3, 0.05, 7);
  const body = `<g filter="url(#${rid})">${art}</g>${live}${finish(c)}`;
  return svgWrap(c, { vb: '0 0 256 256', w: size, h: size, label, body });
}
export const kit = { SKIN, SKIN_LO, at, hatch, ovalD, almond, stage, finish, sparks };
