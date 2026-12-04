// Toorband Casino — marcos de avatar (overlay 256×256, hueco central circular transparente de radio 88).
// Cada marco es una función (ctx) -> string SVG. Animaciones: ver common.js (solo transform/opacity).
import { P, CX, CY, polar, annulus, sector, makeCtx, svgWrap, holeClip, goldGrad, darkGoldGrad, boneGrad, brassGrad, flamePath, glint, rng, f1, poly, smooth, uid, rad } from './common.js';

/** Radio del hueco para el avatar, en unidades del viewBox (256). Avatar = size · (2·HOLE_R/256). */
export const HOLE_R = 88;
const ring = (k, r, w, c, ex = '') => k.c(CX, CY, r, 'none', c, w, ex);
const dot = (k, x, y, r, fill, stroke = P.ink, w = 0.6) => k.c(x, y, r, fill, stroke, w);
const at = (x, y, rot, inner) => `<g transform="translate(${f1(x)} ${f1(y)})${rot ? ` rotate(${f1(rot)})` : ''}">${inner}</g>`;

// ───────────────────────── 1. Filo de oro viejo (común, estático)
function filo(c) {
  const { k } = c, g = goldGrad(k);
  let s = `<path d="${annulus(88.5, 101)}" fill="${g}" fill-rule="evenodd"/>`;
  s += `<path d="${annulus(88.5, 101)}" fill="${k.pat('d3', P.goldLo)}" fill-rule="evenodd" opacity=".4"/>`;
  s += ring(k, 88.9, 2.4, P.ink) + ring(k, 101, 2.4, P.ink) + ring(k, 95, 0.8, P.ink, 'opacity=".75"') + ring(k, 92.2, 0.5, P.goldPale, 'opacity=".8"');
  for (let i = 0; i < 36; i++) { const [x, y] = polar(CX, CY, 95, i * 10 + 5); s += dot(k, x, y, 1.7, P.bone, P.ink, 0.5); }
  s += '';
  for (let i = 0; i < 32; i++) { // festón exterior
    const a0 = i * 11.25 - 5.2, a1 = a0 + 10.4, [x0, y0] = polar(CX, CY, 102.5, a0), [x1, y1] = polar(CX, CY, 102.5, a1), [m, n] = polar(CX, CY, 119, a0 + 5.2);
    s += k.p(`M${f1(x0)},${f1(y0)}Q${f1(m)},${f1(n)} ${f1(x1)},${f1(y1)}`, i % 2 ? 'none' : P.crimsonLo, P.gold, 1.6) + k.p(`M${f1(x0)},${f1(y0)}Q${f1(m)},${f1(n)} ${f1(x1)},${f1(y1)}`, 'none', P.ink, 0.6, 'opacity=".8"');
  }
  for (let i = 0; i < 4; i++) {
    const [x, y] = polar(CX, CY, 108, i * 90);
    s += at(x, y, i * 90 + 90, k.p('M0,-17C3,-6 6,-3 17,0C6,3 3,6 0,17C-3,6 -6,3 -17,0C-6,-3 -3,-6 0,-17Z', g, P.ink, 1.4) + k.c(0, 0, 3.4, P.crimsonHi, P.ink, 0.8));
  }
  for (let i = 0; i < 4; i++) { const [x, y] = polar(CX, CY, 109, i * 90 + 45); s += at(x, y, i * 90 + 45, k.p('M0,-7L5,0L0,7L-5,0Z', P.goldHi, P.ink, 1)); }
  return s;
}

// ───────────────────────── 2. Cadenas de oro (común, estático)
function chainRing(c, r, n, len, wd, phase) {
  const { k } = c;
  let bars = '', links = '';
  for (let i = 0; i < n; i++) {
    const a = phase + (i * 360) / n, [x, y] = polar(CX, CY, r, a), rot = a + 90;
    if (i % 2) bars += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)})">${k.e(0, 0, len * 0.52, wd * 0.2, '#b98a2e', P.ink, 0.9)}${k.l(-len * 0.4, -wd * 0.05, len * 0.4, -wd * 0.05, 0.5, P.goldPale)}</g>`;
    else links += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)})">${k.e(0, 0, len * 0.5, wd * 0.5, 'none', P.ink, wd * 0.46)}${k.e(0, 0, len * 0.5, wd * 0.5, 'none', '#d9aa45', wd * 0.28)}${k.e(0, 0, len * 0.5, wd * 0.5, 'none', P.goldPale, 0.6, 0, 'stroke-dasharray="6 40" opacity=".9"')}</g>`;
  }
  return bars + links;
}
function cadenas(c) {
  const { k } = c, g = goldGrad(k);
  let s = `<path d="${annulus(88.5, 92)}" fill="${P.ink2}" fill-rule="evenodd"/>`;
  s += chainRing(c, 114, 54, 15, 8.5, 2) + chainRing(c, 99, 36, 22, 14, 0);
  s += ring(k, 88.9, 1.6, P.gold);
  // candado
  s += at(128, 228, 0.0,
    k.p('M-9,-9V-17Q-9,-30 0,-30Q9,-30 9,-17V-9', 'none', P.ink, 7.2) + k.p('M-9,-9V-17Q-9,-30 0,-30Q9,-30 9,-17V-9', 'none', '#d4d4c8', 4.2) + k.p('M-6,-14Q-4,-27 0,-27', 'none', '#fff', 1, 'opacity=".7"')
    + k.p('M-15,-11H15Q17,-11 17,-9V13Q17,16 14,16H-14Q-17,16 -17,13V-9Q-17,-11 -15,-11Z', g, P.ink, 1.8)
    + k.p('M-12,-7H12V12H-12Z', 'none', P.goldLo, 0.7) + k.p('M0,-3a3.4,3.4 0 1,1 .01,0ZM0,0L-2.2,8H2.2Z', P.ink, 'none', 0)
    + k.c(-12, -7, 1, P.bone, P.ink, 0.4) + k.c(12, -7, 1, P.bone, P.ink, 0.4) + k.c(-12, 12, 1, P.bone, P.ink, 0.4) + k.c(12, 12, 1, P.bone, P.ink, 0.4));
  return s;
}

// ───────────────────────── 3. Corona de espinas y rosas (común, estático)
function espinas(c) {
  const { k } = c, R = rng(11);
  let s = `<path d="${annulus(88.5, 94)}" fill="${P.ink2}" fill-rule="evenodd"/>`;
  const vine = (ph, r0, amp, col, w) => {
    const pts = []; for (let i = 0; i <= 72; i++) { const a = (i * 360) / 72; pts.push(polar(CX, CY, r0 + amp * Math.sin(rad(a * 9 + ph)), a)); }
    return pts;
  };
  const v1 = vine(0, 101, 5), v2 = vine(180, 101, 5);
  for (const [pts, col] of [[v2, '#2f3a1c'], [v1, '#3d4a22']]) {
    const d = smooth(pts, true);
    s += k.p(d, 'none', P.ink, 6.2) + k.p(d, 'none', col, 3.8) + k.p(d, 'none', '#7d8c46', 0.8, 'opacity=".55" stroke-dasharray="7 9"');
  }
  // espinas hacia fuera
  for (const pts of [v1, v2]) for (let i = 0; i < pts.length - 1; i += 2) {
    const [x, y] = pts[i], a = (Math.atan2(y - CY, x - CX) * 180) / Math.PI, len = 5 + R() * 5, off = (R() - 0.5) * 40;
    s += at(x, y, a + 90 + off, k.p(`M-2,0L0,${-len}L2,0Z`, '#cdbb92', P.ink, 0.8));
  }
  // hojas
  for (let i = 0; i < 18; i++) { const a = R() * 360, [x, y] = polar(CX, CY, 99 + (R() - 0.5) * 8, a); s += k.leaf(x, y, 13 + R() * 5, a + (R() < 0.5 ? 40 : -40) + 90 * 0, { fill: '#3d4f22', tone: 'd3', w: 4 }); }
  // rosas
  const roses = [[-90, 15], [-35, 11], [20, 13], [70, 10], [115, 14], [160, 11], [205, 13], [250, 10]];
  for (const [a, r] of roses) {
    const [x, y] = polar(CX, CY, 104 + (r > 12 ? 4 : 0), a);
    s += k.rose(x, y, r * 1.05, { c: '#7d1520', hi: '#c42f3a' });
  }
  // capullos
  for (const a of [-62, -12, 45, 92, 138, 182, 228, 275]) { const [x, y] = polar(CX, CY, 117, a); s += k.c(x, y, 4, P.crimsonHi, P.ink, 0.8) + k.c(x - 0.7, y - 0.8, 0.9, '#ffb0a8', 'none'); }
  return s;
}

// ───────────────────────── 4. Anillo de velas (raro, animado)
function velas(c) {
  const { k, A } = c, R = rng(5);
  const wax = k.lg([[0, '#fffaf0'], [0.5, '#e8dcc0'], [1, '#b9a982']], 0, 0, 1, 1);
  let s = `<path d="${annulus(88.5, 98)}" fill="${wax}" fill-rule="evenodd"/>` + ring(k, 88.9, 2.2, P.ink) + ring(k, 98, 2.2, P.ink);
  for (let i = 0; i < 26; i++) { // goteos
    const a = 20 + i * (320 / 26) + R() * 6, [x0, y0] = polar(CX, CY, 96.5, a), [x1, y1] = polar(CX, CY, 96.5 + 4 + R() * 9, a);
    s += k.l(x0, y0, x1, y1, 5.2, P.ink) + k.l(x0, y0, x1, y1, 3.2, '#efe3c6') + k.c(x1, y1, 2.2, '#efe3c6', P.ink, 0.7);
  }
  // calavera al pie
  s += k.l(100, 226, 156, 246, 6, P.ink) + k.l(100, 226, 156, 246, 3.6, P.bone) + k.l(100, 246, 156, 226, 6, P.ink) + k.l(100, 246, 156, 226, 3.6, P.bone) + k.skull(128, 232, 36, { jaw: true });
  const angs = [-90, -64, -116, -40, -140, -16, -164, 8, -188];
  angs.forEach((a, i) => {
    const h = 15 + (i % 3) * 3.5 + R() * 2, w = 10.4, [bx, by] = polar(CX, CY, 94, a), [tx, ty] = polar(CX, CY, 94 + h, a);
    s += at(bx, by, a + 90, k.p(`M${-w / 2},0V${-h}Q0,${-h - 2.5} ${w / 2},${-h}V0Z`, '#f6eddb', P.ink, 1.3) + k.p(`M${-w / 2},${-h}q1.6,5 3,2.4q1.6,-3 3,3q1.4,-1.5 2.4,-5.4`, '#f6eddb', P.ink, 0.8) + k.l(-w * 0.18, -2, -w * 0.18, -h + 4, 0.6, P.boneLo));
    // llama (siempre apunta arriba)
    const gl = `<circle r="15" fill="${k.rg(P.goldHi, 0.9)}"/>`;
    s += `<g transform="translate(${f1(tx)} ${f1(ty - 1)})"><g ${A('tcPulse', 2.2 + (i % 4) * 0.4, { delay: i * 0.37 })}>${gl.replace('r="15"', 'cy="-9" r="19"')}</g>`
      + `<g ${A('tcFlick', 1.1 + (i % 5) * 0.17, { origin: '50% 100%', delay: i * 0.29 })}>${k.p(flamePath(11, 19), '#f5a82b', P.ink, 1)}${k.p(flamePath(5.6, 11), '#fff3b0', 'none', 0)}</g></g>`;
  });
  return s;
}

// ───────────────────────── 5. Llamas fatuas (raro, animado)
function fatuas(c) {
  const { k, A } = c, R = rng(9);
  const fl = k.lg([[0, '#1c3bd6'], [0.45, '#2fa4ff'], [1, '#c9f7ff']], 0, 1, 0, 0), fl2 = k.lg([[0, '#2fa4ff'], [1, '#ffffff']], 0, 1, 0, 0);
  let s = `<path d="${annulus(88.5, 95)}" fill="#0a1226" fill-rule="evenodd"/>` + ring(k, 88.9, 1.8, P.blue) + ring(k, 95, 1.2, '#1b3a86');
  // humo azul
  for (let i = 0; i < 7; i++) { const a = i * 51 + 10; const pts = []; for (let j = 0; j < 6; j++) pts.push(polar(CX, CY, 96 + j * 4.5, a + Math.sin(j * 1.3 + i) * 7)); s += k.sm(pts, 1, '#7fd6ff', 'opacity=".4"'); }
  const N = 18;
  for (let i = 0; i < N; i++) {
    const a = (i * 360) / N + 3, big = i % 2 === 0, h = big ? 36 : 24 + R() * 4, w = big ? 16 : 11, [x, y] = polar(CX, CY, 93, a);
    s += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a + 90)})"><g ${A('tcFlick', 1.2 + R() * 0.9, { origin: '50% 100%', delay: R() * 3 })}>`
      + k.p(flamePath(w * 1.3, h * 1.06), '#2fa4ff', 'none', 0, 'opacity=".28"') + k.p(flamePath(w, h), fl, '#0a1a5a', 0.9) + k.p(flamePath(w * 0.5, h * 0.62), fl2, 'none', 0) + `</g></g>`;
  }
  // luces orbitando
  let orbs = '';
  for (let i = 0; i < 6; i++) { const [x, y] = polar(CX, CY, 106 + (i % 2) * 6, i * 60 + 20); orbs += `<g ${A('tcTwinkle', 2.6, { delay: i * 0.6, origin: 'c' })}><circle cx="${f1(x)}" cy="${f1(y)}" r="7" fill="${k.rg('#8fe3ff', 0.7)}"/><circle cx="${f1(x)}" cy="${f1(y)}" r="2" fill="#fff"/></g>`; }
  return s + c.anim('tcSpin', 36, orbs, { origin: `${CX} ${CY}` });
}

// ───────────────────────── 6. Engranaje alquímico (raro, animado)
function gearPath(cx, cy, rRoot, rTip, n, off = 0, tf = 0.5) {
  const pts = [], step = 360 / n;
  for (let i = 0; i < n; i++) {
    const a = off + i * step, hr = step * tf * 0.5, ht = hr * 0.62;
    pts.push(polar(cx, cy, rRoot, a - hr - 1.6), polar(cx, cy, rTip, a - ht), polar(cx, cy, rTip, a + ht), polar(cx, cy, rRoot, a + hr + 1.6));
  }
  return poly(pts);
}
function engranaje(c) {
  const { k } = c, br = brassGrad(k);
  let s = '';
  const gear = (cx, cy, rRoot, rTip, n, off, rHole, spokes) => {
    const d = gearPath(cx, cy, rRoot, rTip, n, off);
    let g = k.p(d, br, P.ink, 1.6) + k.p(d, k.pat('d3', '#5a3410'), 'none', 0, 'opacity=".4"');
    g += k.c(cx, cy, rRoot - 2.4, 'none', P.ink, 1) + k.c(cx, cy, rRoot - 5, 'none', '#ffe3a1', 0.6, 'opacity=".7"');
    if (rHole) g += k.c(cx, cy, rHole, 'none', P.ink, 1.6);
    if (spokes) for (let i = 0; i < spokes; i++) { const [x, y] = polar(cx, cy, (rRoot - 2.4 + 6) / 2 + 2, off + (i * 360) / spokes + 180 / spokes); g += k.c(x, y, 1.9, '#2a1808', P.ink, 0.5); }
    return g;
  };
  // gran engranaje anular
  let big = `<path d="${annulus(88.5, 98)}" fill="${br}" fill-rule="evenodd"/>` + `<path d="${gearPath(CX, CY, 97.5, 106, 40, 0)}" fill="${br}" stroke="${P.ink}" stroke-width="1.6"/>`;
  big += `<path d="${annulus(88.5, 98)}" fill="${k.pat('d3', '#5a3410')}" fill-rule="evenodd" opacity=".4"/>` + ring(k, 88.9, 2.2, P.ink) + ring(k, 98, 1.2, P.ink) + ring(k, 93, 0.6, '#ffe3a1', 'opacity=".7"');
  for (let i = 0; i < 20; i++) { const [x, y] = polar(CX, CY, 93.3, i * 18 + 9); big += dot(k, x, y, 1.9, '#3a2410', P.ink, 0.4) + k.c(x - 0.5, y - 0.5, 0.6, '#ffe3a1', 'none'); }
  s += c.anim('tcSpin', 150, big, { origin: `${CX} ${CY}` });
  // piñones: el contacto con el engranaje grande está en 40 dientes (9°/diente) → pitch ≈ 102
  const mesh = (angDeg, nS, pitchS, col) => {
    const D = 102 + pitchS, [cx, cy] = polar(CX, CY, D, angDeg), tooth = 360 / nS;
    const off = ((angDeg + 180 + tooth / 2) % tooth + tooth) % tooth;
    const rr = pitchS - 4.2, rt = pitchS + 4.2;
    return at(cx, cy, 0, c.anim(col > 0 ? 'tcSpinR' : 'tcSpin', (150 * nS) / 40, gear(0, 0, rr, rt, nS, off, 0, 0) + hub(rr), { origin: '0 0' }));
  };
  const hub = (rr) => k.c(0, 0, rr * 0.5, '#2a1808', P.ink, 1.2) + k.c(0, 0, rr * 0.28, '#ffe3a1', P.ink, 0.8) + [0, 90, 180, 270].map((a) => k.l(0, 0, polar(0, 0, rr * 0.5, a)[0], polar(0, 0, rr * 0.5, a)[1], 1, P.ink)).join('');
  s += mesh(-48, 9, 23, 1) + mesh(137, 7, 17.8, 1);
  // remaches cardinales
  for (const a of [0, 90, 180, 270]) { const [x, y] = polar(CX, CY, 113.5, a); s += ''; }
  return s;
}

// ───────────────────────── 7. Vitral (raro, animado)
function vitral(c) {
  const { k, A } = c, R = rng(3);
  const cols = ['#b3202e', '#1f4fb0', '#d9a21f', '#1f8a52', '#7a2fa8', '#c8571a'];
  const lead = P.ink;
  const N = 16, step = 360 / N;
  let s = '', over = '', cells = [];
  const glass = (i, c0, c1) => k.lg([[0, c0], [1, c1]], 0, 0, 1, 1);
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16), m = (v) => Math.max(0, Math.min(255, Math.round(v * f))); return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => m(v).toString(16).padStart(2, '0')).join('')}`; };
  for (let i = 0; i < N; i++) {
    const a0 = i * step - step / 2, a1 = a0 + step, col = cols[(i * 5) % cols.length], g = glass(i, shade(col, 1.45), shade(col, 0.62));
    const d = sector(89.5, 105, a0 + 0.8, a1 - 0.8);
    s += `<path d="${d}" fill="${g}" stroke="${lead}" stroke-width="2.2" stroke-linejoin="round"/>`;
    const col2 = cols[(i * 5 + 3) % cols.length], am = (a0 + a1) / 2;
    const [x0, y0] = polar(CX, CY, 105, a0 + 0.8), [x1, y1] = polar(CX, CY, 105, a1 - 0.8), [tx, ty] = polar(CX, CY, 122, am);
    s += `<path d="M${f1(x0)},${f1(y0)}L${f1(tx)},${f1(ty)}L${f1(x1)},${f1(y1)}Z" fill="${glass(i, shade(col2, 1.5), shade(col2, 0.6))}" stroke="${lead}" stroke-width="2.2" stroke-linejoin="round"/>`;
    over += `<g ${A('tcShine', 5 + (i % 5) * 0.9, { delay: i * 0.55 })}><path d="${d}" fill="#fff" opacity=".5"/></g>`;
  }
  s += ring(k, 105, 2.4, lead) + ring(k, 89.2, 2.6, lead) + ring(k, 88.4, 0.8, P.gold);
  for (let i = 0; i < N; i++) { const [x, y] = polar(CX, CY, 97, i * step); s += k.c(x, y, 2, P.goldHi, lead, 0.6); }
  // haz de luz que barre
  const cid = uid('vc');
  k.defs.push(`<clipPath id="${cid}"><path clip-rule="evenodd" d="${annulus(89, 122)}"/></clipPath>`);
  const beam = `<g clip-path="url(#${cid})"><g ${A('tcSweep', 7, { ease: 'ease-in-out' })}><path d="M60,-20L96,-20L26,290L-10,290Z" fill="#fff" opacity=".34"/><path d="M110,-20L124,-20L54,290L40,290Z" fill="#fff" opacity=".2"/></g></g>`;
  return s + over + beam;
}

// ───────────────────────── 8. Calaveras danzantes (raro, animado)
function calaveras(c) {
  const { k, A } = c, wood = k.lg([[0, '#3a1a1a'], [1, '#14080b']], 0, 0, 1, 1);
  let s = `<path d="${annulus(88.5, 118)}" fill="${wood}" fill-rule="evenodd" opacity=".92"/>` + ring(k, 88.9, 2, P.gold) + ring(k, 118, 2, P.gold) + ring(k, 114.6, 0.7, P.crimsonHi, 'stroke-dasharray="2 3"');
  // cuentas y estrellas entre calaveras
  const N = 8;
  for (let i = 0; i < N; i++) {
    const a = (i * 360) / N - 90, am = a + 22.5, [x, y] = polar(CX, CY, 100.5, am);
    s += k.star4(x, y, 6.2, { fill: P.goldHi, stroke: P.ink, w: 0.8 });
    const [rx, ry] = polar(CX, CY, 100.5, a);
    const [bx, by] = polar(CX, CY, 100.5, a);
  }
  for (let i = 0; i < N; i++) {
    const a = (i * 360) / N - 90, [x, y] = polar(CX, CY, 103.5, a);
    s += `<g transform="translate(${f1(x)} ${f1(y + 5)})"><g ${A('tcDance', 2.4, { delay: (i % 2) * 1.2 + i * 0.05, origin: '0 12', ease: 'ease-in-out' })}>${k.skull(0, 0, 32, { jaw: true })}${k.c(-10, -15.5, 3.4, P.crimsonHi, P.ink, 0.5)}${k.c(-6.5, -17.8, 2, '#e87a82', P.ink, 0.4)}</g></g>`;
  }
  return s;
}

// ───────────────────────── 9. Serpiente uróboros (épico, animado)
function uroboros(c) {
  const { k, A } = c;
  const r0 = 99, span = 340, ah = -62, a0 = ah + span - 360 + 18; // cola a ah+18 (modulo)
  const tailA = ah + 20 - 360;
  const N = 96, outer = [], inner = [], mid = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = tailA + t * span, w = 3 + 29 * Math.pow(t, 0.8) + 1.5 * Math.sin(t * 50) * t;
    outer.push(polar(CX, CY, r0 + w / 2, a)); inner.push(polar(CX, CY, r0 - w / 2, a)); mid.push([a, w]);
  }
  const body = poly([...outer, ...inner.reverse()]);
  const skin = k.lg([[0, '#f2cf74'], [0.45, '#b98a2e'], [1, '#5d3d0a']], 0, 0, 1, 1);
  let s = k.p(body, skin, P.ink, 2.2) + k.p(body, k.pat('d3', '#3a2208'), 'none', 0, 'opacity=".42"');
  // escamas: costillas y rombos dorsales
  for (let i = 3; i < N; i += 2) {
    const [a, w] = mid[i], [x0, y0] = polar(CX, CY, r0 - w / 2, a), [x1, y1] = polar(CX, CY, r0 + w / 2, a);
    s += k.l(x0, y0, x1, y1, 0.7, P.ink, 'opacity=".7"');
    if (i % 4 === 3 && w > 6) { const [x, y] = polar(CX, CY, r0, a), col = i % 8 === 3 ? P.crimsonHi : P.goldPale; s += at(x, y, a + 90, k.p(`M0,${-w * 0.3}L${w * 0.22},0L0,${w * 0.3}L${-w * 0.22},0Z`, col, P.ink, 0.6)); }
  }
  // cabeza
  const [hx, hy] = polar(CX, CY, r0, ah), tang = ah + 90 + 9;
  s += at(hx, hy, tang, `<g transform="scale(1.35)">` +
    k.p('M0,-11C9,-15 25,-12 38,-4L27,0L38,4C25,12 9,15 0,11Z', skin, P.ink, 2) + k.p('M0,-11C9,-15 25,-12 38,-4L27,0L38,4C25,12 9,15 0,11Z', k.pat('d3', '#3a2208'), 'none', 0, 'opacity=".4"')
    + k.p('M30,-3L33,3.4L35,-3Z', P.bone, P.ink, 0.5) + k.p('M30,3L33,-3.4L35,3Z', P.bone, P.ink, 0.5)
    + k.p('M9,-10Q14,-13 22,-9', 'none', P.ink, 1) + k.p('M3,-5l6,-3M3,5l6,3', 'none', P.ink, 0.8)
    + `<g ${A('tcPulse', 1.8, { origin: 'c' })}><circle cx="14" cy="-5.4" r="4.6" fill="${k.rg(P.crimsonHi, 0.9)}"/></g>` + k.c(14, -5.4, 2.1, P.crimsonHi, P.ink, 0.7) + k.l(14, -7.2, 14, -3.6, 0.7, P.ink) + `</g>`);
  const dir = c.animate ? 1 : 0; void dir; void a0;
  const wrapped = c.anim('tcSpin', 90, s, { origin: `${CX} ${CY}` });
  return `<path d="${annulus(88.5, 93)}" fill="${P.ink2}" fill-rule="evenodd" opacity=".85"/>` + ring(k, 88.9, 1.4, P.goldLo) + wrapped;
}

// ───────────────────────── 10. Círculo de runas (épico, animado)
const RUNES = [
  'M4,0V14M4,4L8,1M4,8L8,5', 'M1,14V0L7,5V14', 'M2,0V14M2,3L7,7L2,11', 'M2,0V14M2,0L7,4M2,5L7,9', 'M2,0V14M2,0L7,4L2,8L7,14',
  'M6,2L2,7L6,12', 'M1,1L7,13M7,1L1,13', 'M1,0V14M7,0V14M1,5L7,9', 'M4,0V14M1,9L7,5', 'M4,0V14M4,0L1,3M4,14L7,11', 'M4,0V14M4,5L0,0M4,5L8,0',
  'M6,0L2,5L6,9L2,14', 'M4,0V14M4,0L1,4M4,0L7,4', 'M2,0V14M2,0L6,3.5L2,7L6,10.5L2,14', 'M1,0V14M7,0V14M1,0L4,4L7,0', 'M1,0V14M7,0V14M1,0L7,7M7,0L1,7',
  'M4,1L7,7L4,13L1,7Z', 'M1,1V13L7,1V13Z', 'M4,0L7,5L4,10L1,5ZM1,14L4,10L7,14', 'M2,0V14M2,0L7,4', 'M1,0V14M1,3L7,7M1,9L7,13',
];
function runas(c) {
  const { k, A } = c;
  const body = k.lg([[0, '#1b0d36'], [1, '#0a0618']], 0, 0, 1, 1);
  let s = `<path d="${annulus(88.5, 126)}" fill="${body}" fill-rule="evenodd" opacity=".93"/>`;
  s += ring(k, 89, 2.2, P.gold) + ring(k, 106, 1.1, P.goldLo) + ring(k, 125, 1.8, P.gold) + ring(k, 122, 0.5, P.goldLo);
  const mk = (rr, n, size, off) => {
    let g = '';
    for (let i = 0; i < n; i++) {
      const a = off + (i * 360) / n, [x, y] = polar(CX, CY, rr, a), sc = size / 14;
      const d = RUNES[(i * 7 + (n % 5)) % RUNES.length];
      g += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a + 90)}) scale(${f1(sc * 1000) / 1000}) translate(-4 -7)">${k.p(d, 'none', '#b79bff', 3.8, 'opacity=".34"')}${k.p(d, 'none', P.goldHi, 1.5)}</g>`;
    }
    return g;
  };
  s += c.anim('tcSpin', 80, mk(115.5, 22, 15.5, 0), { origin: `${CX} ${CY}` }) + c.anim('tcSpinR', 55, mk(97.5, 15, 12.5, 11), { origin: `${CX} ${CY}` });
  // destellos y sigilos en las diagonales
  for (let i = 0; i < 4; i++) { const [x, y] = polar(CX, CY, 105, i * 90 + 45); s += `<g ${A('tcTwinkle', 3, { delay: i * 0.8, origin: 'c' })}>${k.star4(x, y, 5.5, { fill: '#e0d0ff', stroke: P.ink, w: 0.6 })}</g>`; }
  s += `<g ${A('tcPulse', 4.2)}>${ring(k, 89.8, 3.2, '#a883ff', 'opacity=".5"')}${ring(k, 121, 3, '#a883ff', 'opacity=".4"')}</g>`;
  return s;
}

// ───────────────────────── 11. Alas de polilla (épico, animado)
function polilla(c) {
  const { k, A } = c, R = rng(21);
  const fw = k.lg([[0, '#f6d896'], [0.5, '#c0803a'], [1, '#4a2410']], 1, 0.2, 0, 0.9), hw = k.lg([[0, '#f0b04a'], [0.5, '#a3201f'], [1, '#2a0a10']], 1, 0.1, 0, 0.9);
  const eye = (x, y, r) => k.c(x, y, r, '#f5e6b8', P.ink, 1.2) + k.c(x, y, r * 0.78, '#17120d', 'none') + k.c(x, y, r * 0.56, P.crimsonHi, 'none') + k.c(x, y, r * 0.3, '#17120d', 'none') + k.c(x - r * 0.14, y - r * 0.14, r * 0.14, '#fff3d0', 'none');
  const powder = (x0, y0, w, h, n) => { let g = ''; for (let i = 0; i < n; i++) g += k.c(x0 + R() * w, y0 + R() * h, 0.7 + R() * 0.9, '#fff3d0', 'none', 0, `opacity="${f1(0.2 + R() * 0.35)}"`); return g; };
  const fore = () => {
    const d = 'M60,124C36,104 8,72 2,6Q22,18 34,8Q54,24 70,10Q86,24 104,12C100,44 94,76 84,104C78,120 70,128 60,124Z';
    let g = k.p(d, fw, P.ink, 2.2) + k.p(d, k.pat('d3', '#2a1408'), 'none', 0, 'opacity=".4"');
    for (const [x, y] of [[4, 14], [22, 14], [40, 14], [62, 14], [84, 16], [100, 20]]) g += k.p(`M62,122Q${(x + 62) / 2 - 6},${(y + 122) / 2} ${x},${y}`, 'none', P.ink, 0.7, 'opacity=".65"');
    g += k.p('M3,10Q10,50 40,92', 'none', P.goldPale, 1.2, 'opacity=".7"') + k.p('M8,12Q60,24 104,14', 'none', P.ink, 0.8, 'opacity=".6"');
    g += eye(46, 54, 13) + k.c(22, 36, 3.4, '#f5e6b8', P.ink, 0.7) + k.c(76, 40, 3.4, '#f5e6b8', P.ink, 0.7) + powder(6, 14, 90, 100, 36);
    return g;
  };
  const hind = () => {
    const d = 'M58,134C34,150 6,178 2,246Q22,234 34,248Q52,230 66,240C82,228 92,204 96,176C98,154 82,134 58,134Z';
    let g = k.p(d, hw, P.ink, 2.2) + k.p(d, k.pat('d3', '#1a0508'), 'none', 0, 'opacity=".4"');
    for (const [x, y] of [[4, 240], [24, 240], [44, 236], [66, 236], [88, 214]]) g += k.p(`M60,138Q${(x + 60) / 2 - 8},${(y + 138) / 2} ${x},${y}`, 'none', P.ink, 0.7, 'opacity=".65"');
    g += k.p('M58,138C30,170 10,206 6,240', 'none', P.goldPale, 1.1, 'opacity=".7"') + eye(44, 196, 11) + powder(6, 140, 88, 100, 30);
    return g;
  };
  const wing = (mirror) => `<g${mirror ? ' transform="translate(256 0) scale(-1 1)"' : ''}><g ${A('tcFlap', 3.4, { origin: '62 124', ease: 'ease-in-out' })}>${fore()}</g><g ${A('tcFlap', 3.4, { origin: '60 136', ease: 'ease-in-out', delay: 0.22 })}>${hind()}</g></g>`;
  let s = wing(false) + wing(true);
  // anillo de pelaje
  s += `<path d="${annulus(88.5, 99)}" fill="${k.lg([[0, '#e2c58a'], [1, '#6e4a22']], 0, 0, 1, 1)}" fill-rule="evenodd"/><path d="${annulus(88.5, 99)}" fill="${k.pat('d3', '#2a1408')}" fill-rule="evenodd" opacity=".55"/>` + ring(k, 88.9, 2.2, P.ink) + ring(k, 99, 2, P.ink);
  for (let i = 0; i < 56; i++) { const a = i * 6.4 + 3, [x, y] = polar(CX, CY, 94, a); s += k.p(`M${f1(x)},${f1(y)}l${f1(Math.cos(rad(a + 70)) * 4)},${f1(Math.sin(rad(a + 70)) * 4)}`, 'none', '#fff3d0', 0.8, 'opacity=".65"'); }
  // cabeza de la polilla y antenas plumosas
  s += k.c(128, 28, 12, '#c9a468', P.ink, 1.8) + k.c(128, 28, 12, k.pat('d3', '#2a1408'), 'none', 0, 'opacity=".5"') + k.c(123, 25, 3.6, P.crimsonHi, P.ink, 0.8) + k.c(133, 25, 3.6, P.crimsonHi, P.ink, 0.8) + k.c(122.2, 24.2, 1, '#fff', 'none') + k.c(132.2, 24.2, 1, '#fff', 'none');
  for (const sx of [-1, 1]) {
    const bx = 128 + sx * 6, ant = A('tcSway', 3.6, { origin: `${bx} 20`, delay: sx > 0 ? 0.6 : 0, ease: 'ease-in-out' });
    const sp = `M${bx},20C${bx + sx * 4},8 ${bx + sx * 18},-2 ${bx + sx * 34},2`;
    let g = k.p(sp, 'none', P.ink, 3) + k.p(sp, 'none', '#d9b980', 1.2);
    for (let i = 1; i < 12; i++) { const t = i / 12, x = bx + sx * 34 * t, y = 20 - 20 * Math.sin(t * 1.9) + (t > 0.9 ? 2 : 0); g += k.l(x, y, x + sx * 1.5, y - 8 * (1 - t * 0.5), 0.9, P.ink) + k.l(x, y, x - sx * 1, y + 7 * (1 - t * 0.5), 0.8, P.ink); }
    s += `<g ${ant}>${g}</g>`;
  }
  return s;
}

// ───────────────────────── 12. Constelaciones (épico, animado)
function constelacion(c) {
  const { k, A } = c, R = rng(33);
  let s = `<path d="${annulus(88.5, 124)}" fill="#070a20" fill-rule="evenodd" opacity=".9"/>` + `<path d="${annulus(88.5, 124)}" fill="${k.pat('d3', '#4a5cc0')}" fill-rule="evenodd" opacity=".12"/>`;
  s += ring(k, 89, 2, P.gold) + ring(k, 123.5, 1.4, P.goldLo);
  for (let i = 0; i < 70; i++) { const [x, y] = polar(CX, CY, 91 + R() * 31, R() * 360); s += k.c(x, y, 0.5 + R() * 0.7, '#c9d6ff', 'none', 0, `opacity="${f1(0.3 + R() * 0.5)}"`); }
  const N = 15, pts = [];
  for (let i = 0; i < N; i++) pts.push(polar(CX, CY, 96 + R() * 21, (i * 360) / N + (R() - 0.5) * 12));
  let lines = '';
  for (let i = 0; i < N; i++) { const a = pts[i], b = pts[(i + 1) % N]; lines += `<g ${A('tcDraw', 12, { delay: i * 0.8 })}>${k.l(a[0], a[1], b[0], b[1], 3, '#8fb0ff', 'opacity=".25"')}${k.l(a[0], a[1], b[0], b[1], 1, '#dbe6ff')}</g>`; }
  for (const [i, j] of [[0, 5], [3, 9], [7, 12]]) lines += k.l(pts[i][0], pts[i][1], pts[j][0], pts[j][1], 0.5, '#8fb0ff', 'opacity=".35" stroke-dasharray="2 3"');
  s += lines;
  pts.forEach(([x, y], i) => {
    const big = i % 3 === 0;
    s += `<g ${A('tcTwinkle', 3.4 + (i % 4) * 0.6, { delay: i * 0.8, origin: 'c' })}><circle cx="${f1(x)}" cy="${f1(y)}" r="${big ? 11 : 7}" fill="${k.rg('#bcd0ff', 0.7)}"/>${k.star4(x, y, big ? 6.4 : 4.2, { fill: big ? P.goldPale : '#fff', stroke: 'none', fat: 0.16 })}</g>`;
  });
  return s;
}

// ───────────────────────── 13. Ojo que parpadea y sigue (épico, animado)
function ojo(c) {
  const { k, A } = c, g = goldGrad(k);
  let s = `<path d="${annulus(88.5, 99)}" fill="${g}" fill-rule="evenodd"/>` + `<path d="${annulus(88.5, 99)}" fill="${k.pat('d3', P.goldLo)}" fill-rule="evenodd" opacity=".35"/>` + ring(k, 88.9, 2.4, P.ink) + ring(k, 99, 2.4, P.ink) + ring(k, 94, 0.8, P.ink, 'opacity=".7"');
  // rayos alrededor
  for (let i = 0; i < 40; i++) {
    const a = i * 9 - 90, long = i % 2 === 0, [x0, y0] = polar(CX, CY, 100, a - 2.6), [x1, y1] = polar(CX, CY, long ? 121 : 110, a), [x2, y2] = polar(CX, CY, 100, a + 2.6);
    if (Math.abs(((a + 90 + 540) % 360) - 180) < 38) continue;
    s += k.p(`M${f1(x0)},${f1(y0)}L${f1(x1)},${f1(y1)}L${f1(x2)},${f1(y2)}Z`, long ? g : P.goldHi, P.ink, 0.9);
  }
  for (let i = 0; i < 12; i++) { const [x, y] = polar(CX, CY, 94, 90 + i * 30 + 15); s += dot(k, x, y, 1.6, P.crimsonHi, P.ink, 0.4); }
  // ojo mayor arriba
  const eyeD = 'M78,26C98,6 158,6 178,26C158,46 98,46 78,26Z', cy = 26;
  s += k.p('M70,26C94,-4 162,-4 186,26C162,56 94,56 70,26Z', P.ink, 'none', 0, 'opacity=".55"');
  const cid = uid('ec');
  k.defs.push(`<clipPath id="${cid}"><path d="${eyeD}"/></clipPath>`);
  let inner = `<rect x="70" y="0" width="116" height="56" fill="${k.lg([[0, '#f6ecd0'], [0.5, '#fffaf0'], [1, '#d9c9a0']], 0, 0, 1, 0)}"/>`;
  inner += k.p('M80,26Q96,22 108,26M176,26Q160,22 148,26M92,20L104,24M164,20L152,24M90,32L102,28M166,32L154,28', 'none', P.crimson, 0.7, 'opacity=".6"');
  const iris = `<circle cx="128" cy="${cy}" r="15.5" fill="${k.rg(P.goldHi, 1)}"/><circle cx="128" cy="${cy}" r="14" fill="${k.lg([[0, '#f2cf74'], [0.6, '#b9731a'], [1, '#6a2a08']], 0, 0, 1, 1)}" stroke="${P.ink}" stroke-width="1.2"/>`
    + Array.from({ length: 18 }, (_, i) => { const [ax, ay] = polar(128, cy, 5, i * 20), [bx, by] = polar(128, cy, 13.2, i * 20); return k.l(ax, ay, bx, by, 0.5, '#3a1a08', 'opacity=".7"'); }).join('')
    + k.c(128, cy, 6.2, P.ink, 'none') + k.c(124.8, cy - 3, 2, '#fff', 'none') + k.c(131, cy + 2.4, 0.9, '#fff', 'none', 0, 'opacity=".7"');
  inner += `<g ${A('tcGaze', 9, { ease: 'ease-in-out' })}>${iris}</g>`;
  const lidShade = k.lg([[0, '#000', 0.55], [0.35, '#000', 0], [0.7, '#000', 0], [1, '#000', 0.4]], 0, 0, 0, 1);
  inner += `<rect x="70" y="0" width="116" height="56" fill="${lidShade}"/>`;
  s += `<g ${A('tcBlink', 5.6, { origin: `128 ${cy}` })}><g clip-path="url(#${cid})">${inner}</g>${k.p(eyeD, 'none', P.ink, 2.4)}${k.p('M74,24C98,-4 158,-4 182,24', 'none', P.ink, 1.1)}${k.p('M84,34C108,50 148,50 172,34', 'none', P.ink, 0.8, 'opacity=".7"')}`;
  for (let i = 1; i < 10; i++) { const t = i / 10, x = 78 + t * 100, y = 26 - Math.sin(t * Math.PI) * 17, a = (t - 0.5) * 55; s += `<path d="M${f1(x)},${f1(y)}l${f1(Math.sin(rad(a)) * 6)},${f1(-Math.cos(rad(a)) * 7)}" stroke="${P.ink}" stroke-width="1" fill="none" stroke-linecap="round"/>`; }
  s += `</g>`;
  s += k.crescent(128, 241, 11, { rot: 90, fill: P.goldHi, stroke: P.ink, w: 1.2, tone: 'd3' });
  s += glint(k, 24, 30, 5) + glint(k, 232, 30, 5);
  return s;
}

// ───────────────────────── 14. Eclipse con corona solar (mítico, animado)
function eclipse(c) {
  const { k, A } = c, R = rng(14);
  let s = '';
  const streamers = (n, rIn, lo, hi, seed, op, col) => {
    const Rr = rng(seed); let g = '';
    for (let i = 0; i < n; i++) {
      const a = (i * 360) / n + Rr() * 5, len = lo + Rr() * (hi - lo), wd = 2.4 + Rr() * 3, [x0, y0] = polar(CX, CY, rIn, a - wd), [x1, y1] = polar(CX, CY, rIn + len, a + (Rr() - 0.5) * 5), [x2, y2] = polar(CX, CY, rIn, a + wd), [m, n2] = polar(CX, CY, rIn + len * 0.5, a);
      g += `<path d="M${f1(x0)},${f1(y0)}Q${f1(m - 1)},${f1(n2 + 1)} ${f1(x1)},${f1(y1)}Q${f1(m + 1)},${f1(n2 - 1)} ${f1(x2)},${f1(y2)}Z" fill="${col}" opacity="${op}"/>`;
    }
    return g;
  };
  s += c.anim('tcSpin', 160, streamers(34, 96, 22, 32, 4, 0.55, '#ffd98a'), { origin: `${CX} ${CY}` });
  s += c.anim('tcSpinR', 110, streamers(22, 96, 10, 24, 8, 0.55, '#fff3cf'), { origin: `${CX} ${CY}` });
  s += `<g ${A('tcBreath', 6, { origin: `${CX} ${CY}` })}>${ring(k, 101, 9, '#ffcf6a', 'opacity=".28"')}${ring(k, 99.5, 4, '#fff1b8', 'opacity=".6"')}</g>`;
  // luna negra
  s += `<path d="${annulus(88.5, 98)}" fill="${k.lg([[0, '#17151c'], [1, '#050407']], 0, 0, 1, 1)}" fill-rule="evenodd"/>` + `<path d="${annulus(88.5, 98)}" fill="${k.pat('d3', '#4a4466')}" fill-rule="evenodd" opacity=".25"/>`;
  for (let i = 0; i < 9; i++) { const [x, y] = polar(CX, CY, 93.3, i * 40 + 12); s += k.c(x, y, 1.2 + (i % 3) * 0.6, '#000', '#2a2535', 0.5); }
  s += ring(k, 89, 1.6, '#3a3550') + ring(k, 98.2, 1.8, '#fff6d0') + ring(k, 99.2, 0.6, P.ink);
  // perla de Baily
  s += `<g ${A('tcBreath', 3.2, { origin: 'c' })}><circle cx="${f1(polar(CX, CY, 99, -42)[0])}" cy="${f1(polar(CX, CY, 99, -42)[1])}" r="22" fill="${k.rg('#fff3c0', 0.95)}"/>${k.star4(polar(CX, CY, 99, -42)[0], polar(CX, CY, 99, -42)[1], 15, { fill: '#fff', stroke: 'none', fat: 0.1 })}</g>`;
  for (let i = 0; i < 3; i++) { const [x, y] = polar(CX, CY, 118, 130 + i * 40); s += `<g ${A('tcTwinkle', 3, { delay: i * 1.1, origin: 'c' })}>${k.star4(x, y, 3.6, { fill: '#fff', stroke: 'none' })}</g>`; }
  return s;
}

// ───────────────────────── 15. Aura mítica con rayos (mítico, animado)
function aura(c) {
  const { k, A } = c;
  const halo = uid('ah');
  k.defs.push(`<radialGradient id="${halo}" cx=".5" cy=".5" r=".5"><stop offset=".66" stop-color="#fff2b0" stop-opacity="1"/><stop offset=".76" stop-color="#f5b73e" stop-opacity=".75"/><stop offset=".9" stop-color="#c8302f" stop-opacity=".3"/><stop offset="1" stop-color="#a31f29" stop-opacity="0"/></radialGradient>`);
  const rayG = k.lg([[0, '#fff6c8'], [0.5, '#f2b83e'], [1, '#c8302f']], 0, 1, 0, 0);
  const rays = (n, r0, long, short, gradFill, op) => {
    let g = '';
    for (let i = 0; i < n; i++) {
      const a = (i * 360) / n, len = i % 2 ? short : long, wd = 360 / n * 0.34, [x0, y0] = polar(CX, CY, r0, a - wd), [x1, y1] = polar(CX, CY, r0 + len, a), [x2, y2] = polar(CX, CY, r0, a + wd);
      g += `<path d="M${f1(x0)},${f1(y0)}L${f1(x1)},${f1(y1)}L${f1(x2)},${f1(y2)}Z" fill="${gradFill}" opacity="${op}"/>`;
    }
    return g;
  };
  // los rayos usan un degradado radial para atenuar hacia fuera
  const rg2 = uid('rr');
  k.defs.push(`<radialGradient id="${rg2}" gradientUnits="userSpaceOnUse" cx="128" cy="128" r="128"><stop offset=".68" stop-color="#fff6c8"/><stop offset=".82" stop-color="#f2b83e"/><stop offset="1" stop-color="#c8302f"/></radialGradient>`);
  let s = `<path d="${annulus(88.5, 128)}" fill="url(#${halo})" fill-rule="evenodd"/>`;
  s += c.anim('tcSpin', 120, rays(24, 94, 31, 18, `url(#${rg2})`, 0.95), { origin: `${CX} ${CY}` });
  s += c.anim('tcSpinR', 80, rays(12, 94, 24, 12, '#fff6c8', 0.55), { origin: `${CX} ${CY}` });
  s += `<g ${A('tcBreath', 4.5, { origin: `${CX} ${CY}` })}>${ring(k, 96, 7, '#fff2b0', 'opacity=".35"')}</g>`;
  s += `<path d="${annulus(88.5, 96.5)}" fill="${goldGrad(k)}" fill-rule="evenodd"/>` + ring(k, 88.9, 2, P.ink) + ring(k, 96.5, 2, P.ink) + ring(k, 92.7, 0.7, P.goldPale);
  for (let i = 0; i < 24; i++) { const [x, y] = polar(CX, CY, 92.7, i * 15); s += k.c(x, y, 1.3, i % 2 ? P.bone : P.crimsonHi, P.ink, 0.4); }
  let orb = '';
  for (let i = 0; i < 8; i++) { const [x, y] = polar(CX, CY, 109 + (i % 2) * 8, i * 45 + 10); orb += `<g ${A('tcTwinkle', 2.4, { delay: i * 0.4, origin: 'c' })}>${glint(k, x, y, 5 + (i % 2) * 2, '#fff')}</g>`; }
  s += c.anim('tcSpin', 36, orb, { origin: `${CX} ${CY}` });
  // gema cenital
  s += k.p('M128,10L136,22L128,36L120,22Z', P.crimsonHi, P.ink, 1.4) + k.p('M128,10L136,22L128,22Z', '#ff9aa0', 'none') + k.l(128, 22, 128, 36, 0.6, P.crimsonLo);
  return s;
}

export const FRAMES = {
  frame_filo: filo, frame_cadenas: cadenas, frame_espinas: espinas, frame_velas: velas, frame_fatuas: fatuas, frame_engranaje: engranaje,
  frame_vitral: vitral, frame_calaveras: calaveras, frame_uroboros: uroboros, frame_runas: runas, frame_polilla: polilla,
  frame_constelacion: constelacion, frame_ojo: ojo, frame_eclipse: eclipse, frame_aura: aura,
};

/** Marco 256×256 (hueco central de radio HOLE_R transparente). */
export function drawFrame(id, { size = 128, animate = true, label = 'Marco' } = {}) {
  const fn = FRAMES[id];
  if (!fn) throw new Error('Marco desconocido: ' + id);
  const c = makeCtx({ animate });
  const body = fn(c);
  const hc = holeClip(c);
  return svgWrap(c, { vb: '0 0 256 256', w: size, h: size, label, body: `<g clip-path="url(#${hc})">${body}</g>` });
}
