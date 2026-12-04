// Toorband Casino — fondos/cabeceras de perfil (viewBox 800×200, ~4:1; se recortan con slice según w/h).
// Sin filtros SVG (el papel y el grano son patrones) para que animar sea barato.
import { P, polar, makeCtx, svgWrap, flamePath, glint, grainPattern, goldGrad, rng, f1, poly, smooth, uid, rad } from './common.js';

export const BW = 800, BH = 200;
const grad = (c, stops, { x1 = 0, y1 = 0, x2 = 0, y2 = 1 } = {}) => c.k.lg(stops, x1, y1, x2, y2);
const rect = (fill, extra = '') => `<rect width="${BW}" height="${BH}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;
const dots = (pts, r, fill, op = 1) => `<path d="${pts.map(([x, y]) => `M${f1(x)},${f1(y)}h.01`).join('')}" stroke="${fill}" stroke-width="${r * 2}" stroke-linecap="round" fill="none" opacity="${op}"/>`;
const vignette = (c, v = 0.5) => { const id = uid('bv'); c.k.defs.push(`<radialGradient id="${id}" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${v}"/></radialGradient>`); return rect(`url(#${id})`); };
const twinkles = (c, n, seed, o = {}) => { const R = rng(seed), { y0 = 4, y1 = BH - 40, col = P.goldPale, big = 4 } = o; let g = ''; for (let i = 0; i < n; i++) g += `<g ${c.A('tcTwinkle', 2.4 + R() * 3, { delay: R() * 5, origin: 'c' })}>${c.k.star4(10 + R() * (BW - 20), y0 + R() * (y1 - y0), 1.8 + R() * big, { fill: col, stroke: 'none', fat: 0.14 })}</g>`; return g; };

// ───────────────────────── 1. Pergamino quemado
function pergamino(c) {
  const { k, A } = c, R = rng(7), g = uid('pp');
  k.defs.push(`<radialGradient id="${g}" cx=".5" cy=".5" r=".72"><stop offset="0" stop-color="#f3e3b8"/><stop offset=".6" stop-color="#dcc38c"/><stop offset="1" stop-color="#a47634"/></radialGradient>`);
  let s = rect(`url(#${g})`) + rect(grainPattern(c, { seed: 4, n: 60 }));
  s += `<g stroke="#4a2c10" fill="none" stroke-linecap="round" opacity=".5">`;
  for (let y = 46; y < 170; y += 18) { let d = `M${60 + R() * 20},${y}`; let x = 60; while (x < 520) { const w = 14 + R() * 40; d += `q${f1(w / 2)},${f1(-3 + R() * 6)} ${f1(w)},0m${f1(5 + R() * 5)},0`; x += w + 8; } s += `<path d="${d}" stroke-width="${f1(0.8 + R() * 0.6)}"/>`; }
  s += `</g>`;
  const pent = poly([0, 1, 2, 3, 4].map((i) => polar(652, 100, 48, -90 + ((i * 2) % 5) * 72)));
  s += `<g fill="none" stroke="#5a3410" opacity=".7"><circle cx="652" cy="100" r="58" stroke-width="1.6"/><circle cx="652" cy="100" r="48" stroke-width=".7"/><path d="${pent}" stroke-width="1.2"/></g>`;
  s += k.crescent(652, 100, 12, { rot: -90, fill: '#a47634', stroke: '#4a2c10', w: 1, tone: 'd3' });
  // borde quemado
  const base = 12, nx = 30, ny = 8, pts = [], n = () => R() * 17 + (R() < 0.18 ? R() * 26 : 0);
  for (let i = 0; i <= nx; i++) pts.push([(i * BW) / nx, base + n()]);
  for (let j = 1; j <= ny; j++) pts.push([BW - base - n() * 1.2, (j * BH) / ny]);
  for (let i = nx - 1; i >= 0; i--) pts.push([(i * BW) / nx, BH - base - n()]);
  for (let j = ny - 1; j >= 1; j--) pts.push([base + n() * 1.2, (j * BH) / ny]);
  const inner = poly(pts);
  s += `<path d="M-2,-2H${BW + 2}V${BH + 2}H-2Z${inner}" fill="#0d0603" fill-rule="evenodd"/>`;
  s += `<path d="${inner}" fill="none" stroke="#2a1006" stroke-width="12" stroke-linejoin="round" opacity=".85"/>`;
  s += `<path d="${inner}" fill="none" stroke="#5a2208" stroke-width="5" stroke-linejoin="round" opacity=".9"/>`;
  const seg = 7, per = Math.ceil(pts.length / seg);
  for (let i = 0; i < seg; i++) {
    const part = pts.slice(i * per, (i + 1) * per + 1);
    if (part.length < 2) continue;
    const d = 'M' + part.map((p) => `${f1(p[0])},${f1(p[1])}`).join('L');
    s += `<g ${A('tcPulse', 2.2 + (i % 4) * 0.8, { delay: i * 0.9 })}><path d="${d}" fill="none" stroke="#ff3a00" stroke-width="12" stroke-linejoin="round" opacity=".28"/><path d="${d}" fill="none" stroke="#ff8a2a" stroke-width="3.6" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#ffe3a0" stroke-width="1.1" stroke-linejoin="round"/></g>`;
  }
  for (let i = 0; i < 18; i++) { const p = pts[Math.floor(R() * pts.length)]; s += `<g ${A('tcRise', 3 + R() * 3.5, { delay: R() * 6 })}><circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(0.8 + R() * 1.4)}" fill="#ffb050"/></g>`; }
  return s + vignette(c, 0.35);
}

// ───────────────────────── 2. Cielo estrellado que gira
function cielo(c) {
  const { k, A } = c, R = rng(17);
  let s = rect(grad(c, [[0, '#0a1230'], [0.6, '#060a1c'], [1, '#02030a']]));
  s += k.c(400, 100, 300, k.rg('#2a3a8a', 0.22), 'none');
  const poleX = 400, poleY = 100;
  // estelas fijas (arcos concéntricos)
  for (let r = 90; r < 420; r += 38) s += `<circle cx="${poleX}" cy="${poleY}" r="${r}" fill="none" stroke="#8fb0ff" stroke-width=".5" opacity="${f1(0.1 + R() * 0.12)}" stroke-dasharray="${f1(40 + R() * 160)} ${f1(30 + R() * 90)}"/>`;
  const sm = [], md = [], lg = [], big = [];
  for (let i = 0; i < 1700; i++) {
    const a = R() * Math.PI * 2, r = Math.sqrt(R()) * 420, x = poleX + Math.cos(a) * r, y = poleY + Math.sin(a) * r;
    if (x < -10 || x > BW + 10 || y < -10 || y > BH + 10) { if (R() < 0.7) continue; }
    const t = R(); (t < 0.62 ? sm : t < 0.88 ? md : t < 0.97 ? lg : big).push([x, y]);
  }
  let field = dots(sm, 0.5, '#c9d6ff', 0.7) + dots(md, 0.85, '#e6ecff', 0.85) + dots(lg, 1.3, '#fff', 0.95);
  for (const [x, y] of big) field += k.star4(x, y, 3 + R() * 3, { fill: '#fff6d0', stroke: 'none', fat: 0.14 });
  // constelaciones doradas
  for (let q = 0; q < 5; q++) { const a0 = R() * 360, r0 = 60 + R() * 300, p = []; for (let i = 0; i < 5; i++) p.push(polar(poleX, poleY, r0 + R() * 50, a0 + i * 6 + R() * 5)); field += `<path d="${poly(p, false)}" fill="none" stroke="${P.goldHi}" stroke-width=".8" opacity=".6"/>` + p.map(([x, y]) => k.c(x, y, 1.8, P.goldPale, 'none')).join(''); }
  s += `<g ${A('tcSpin', 700, { origin: `${poleX} ${poleY}` })}>${field}</g>`;
  // luna, nubes de buril y silueta
  s += k.c(690, 52, 46, k.rg('#cfe0ff', 0.45), 'none') + k.crescent(690, 52, 26, { rot: 25, thick: 0.58, fill: '#f4f0da', stroke: 'none', w: 0, tone: 'd3' });
  s += `<g opacity=".55">${k.cloudBand(176, 0, BW, 7, 5, { h: 24, fill: '#0b1230', tone: 'h2', sw: 0.8, shade: true })}</g>`;
  let sil = 'M0,200V176'; for (let x = 0; x <= BW; x += 20) sil += `L${x},${176 - (Math.sin(x * 0.07) + Math.sin(x * 0.19)) * 5 - ((x * 7) % 5)}`; sil += `V200Z`;
  s += `<path d="${sil}" fill="#02030a"/>`;
  for (const [x, h] of [[90, 46], [150, 30], [330, 56], [520, 38], [760, 50]]) s += `<path d="M${x - 10},176V${176 - h * 0.6}L${x},${176 - h}L${x + 10},${176 - h * 0.6}V176Z" fill="#02030a"/>`;
  return s + vignette(c, 0.45);
}

// ───────────────────────── 3. Niebla de cementerio
function niebla(c) {
  const { k, A } = c, R = rng(23);
  let s = rect(grad(c, [[0, '#142428'], [0.7, '#0a1417'], [1, '#04080a']]));
  s += k.c(560, 64, 120, k.rg('#bfe6dc', 0.4), 'none') + k.c(560, 64, 36, '#e8f4ec', 'none') + k.c(560, 64, 36, k.pat('d3', '#7a9a90'), 'none', 0, 'opacity=".45"') + k.c(548, 54, 6, 'none', '#9ab8ae', 1) + k.c(574, 76, 9, 'none', '#9ab8ae', 1);
  s += twinkles(c, 12, 5, { y1: 90, col: '#cfe8e0' });
  // árboles muertos
  const tree = (x, y, h, flip) => { let g = ''; const br = (x0, y0, ang, len, w, d) => { if (d > 4 || len < 6) return; const x1 = x0 + Math.cos(rad(ang)) * len, y1 = y0 + Math.sin(rad(ang)) * len; g += k.l(x0, y0, x1, y1, w, '#03070a'); br(x1, y1, ang + (flip ? 1 : -1) * (18 + R() * 24), len * 0.74, w * 0.7, d + 1); br(x1, y1, ang - (flip ? 1 : -1) * (14 + R() * 26), len * 0.66, w * 0.62, d + 1); }; br(x, y, -90 + (flip ? -8 : 8), h * 0.4, 7, 0); return g; };
  s += tree(60, 170, 120, false) + tree(740, 172, 100, true);
  // lápidas
  const stones = [[130, 'round', 52], [210, 'cross', 66], [290, 'round', 44], [360, 'obelisk', 70], [440, 'cross', 50], [640, 'round', 58], [700, 'cross', 46], [560, 'obelisk', 54], [20, 'round', 40], [780, 'round', 42]];
  for (const [x, t, h] of stones) {
    const w = 26, y = 176;
    let d = t === 'round' ? `M${x - w / 2},${y}V${y - h + 12}Q${x - w / 2},${y - h} ${x},${y - h}Q${x + w / 2},${y - h} ${x + w / 2},${y - h + 12}V${y}Z` : t === 'cross' ? `M${x - 5},${y}V${y - h * 0.55}H${x - 16}V${y - h * 0.7}H${x - 5}V${y - h}H${x + 5}V${y - h * 0.7}H${x + 16}V${y - h * 0.55}H${x + 5}V${y}Z` : `M${x - 11},${y}L${x - 8},${y - h}L${x},${y - h - 12}L${x + 8},${y - h}L${x + 11},${y}Z`;
    s += k.p(d, '#0c1a1e', '#3a5a60', 1.2) + k.p(d, k.pat('v2', '#000'), 'none', 0, 'opacity=".5"');
    if (t === 'round') s += k.p(`M${x - 4},${y - h * 0.6}h8M${x},${y - h * 0.6 - 5}v10`, 'none', '#3a5a60', 1);
  }
  // niebla
  const fog = (y, ry, n, dur, op, delay, col = '#cfe4e4') => { let g = ''; for (let i = 0; i < n; i++) g += k.e(60 + i * (BW / (n - 1)) * 0.95 - 20 + R() * 40, y + (R() - 0.5) * 12, 150 + R() * 100, ry, k.rg(col, op), 'none', 0); return `<g ${A('tcDrift', dur, { delay, ease: 'ease-in-out' })}>${g}</g>`; };
  s += fog(120, 22, 6, 24, 0.5, 0) + fog(158, 26, 7, 18, 0.62, 7) + fog(188, 20, 7, 30, 0.7, 12) + fog(96, 18, 5, 36, 0.35, 3);
  // verja
  let fence = '';
  for (let x = 0; x < BW; x += 14) fence += `<path d="M${x + 4},200V172L${x + 7},166L${x + 10},172V200Z" fill="#020506"/>`;
  s += `<g opacity=".95">${fence}<rect y="184" width="${BW}" height="3" fill="#020506"/></g>`;
  return s + vignette(c, 0.5);
}

// ───────────────────────── 4. Vitral gótico
function vitral(c) {
  const { k, A } = c, R = rng(29);
  let s = rect(grad(c, [[0, '#14161e'], [1, '#07080c']])) + rect(k.pat('x2', '#000'), 'opacity=".55"');
  const pal = ['#b3202e', '#1f4fb0', '#d9a21f', '#1f8a52', '#7a2fa8', '#c8571a', '#2aa0b8'];
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16), m = (v) => Math.max(0, Math.min(255, Math.round(v * f))); return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => m(v).toString(16).padStart(2, '0')).join('')}`; };
  const win = (cx, w, top, bot, seed) => {
    const x0 = cx - w / 2, x1 = cx + w / 2, yS = top + 0.866 * w, d = `M${x0},${bot}V${yS}A${w},${w} 0 0 1 ${cx},${top}A${w},${w} 0 0 1 ${x1},${yS}V${bot}Z`;
    const Rw = rng(seed), cid = uid('wc');
    k.defs.push(`<clipPath id="${cid}"><path d="${d}"/></clipPath>`);
    let g = '', over = '', sz = 15, n = 0;
    for (let j = 0; j * sz * 0.5 < bot - top + sz; j++) for (let i = -1; i * sz < w + sz; i++) {
      const x = x0 + i * sz + (j % 2 ? sz / 2 : 0), y = top + j * sz * 0.5, col = pal[Math.floor(Rw() * pal.length)], f = 0.7 + Rw() * 0.6;
      const dd = `M${f1(x)},${f1(y - sz / 2)}L${f1(x + sz / 2)},${f1(y)}L${f1(x)},${f1(y + sz / 2)}L${f1(x - sz / 2)},${f1(y)}Z`;
      g += `<path d="${dd}" fill="${shade(col, f)}" stroke="#05060a" stroke-width="2.2" stroke-linejoin="round"/>`;
      if (Rw() < 0.1 && n < 9) { n++; over += `<g ${A('tcShine', 3 + Rw() * 4, { delay: Rw() * 6 })}><path d="${dd}" fill="#fff" opacity=".7"/></g>`; }
    }
    // rosetón y juntas
    g += `<circle cx="${cx}" cy="${top + w * 0.78}" r="${w * 0.2}" fill="${shade(pal[Math.floor(Rw() * 4)], 1.3)}" stroke="#05060a" stroke-width="3"/>` + k.starN(cx, top + w * 0.78, w * 0.17, w * 0.07, 8, -90, { fill: '#f2cf74', stroke: '#05060a', w: 1.2 });
    return `<g clip-path="url(#${cid})">${g}${over}</g><path d="${d}" fill="none" stroke="#2a2c36" stroke-width="7"/><path d="${d}" fill="none" stroke="#05060a" stroke-width="2.4"/><path d="M${x0 - 3.5},${bot}V${yS}" stroke="#5a5c6a" stroke-width="1" opacity=".6"/>`;
  };
  const xs = [120, 260, 400, 540, 680];
  // haces de luz
  xs.forEach((x, i) => { s += `<g ${A('tcPulse', 6 + i * 1.3, { delay: i * 1.4 })}><path d="M${x - 40},120L${x + 40},120L${x + 140},210L${x - 10},210Z" fill="${['#ff6a7a', '#6a9aff', '#ffd25a', '#6aff9a', '#c27aff'][i]}" opacity=".13"/></g>`; });
  xs.forEach((x, i) => { s += win(x, 84, 10 + (i % 2) * 6, 200, 100 + i * 7); });
  for (const x of [190, 330, 470, 610]) s += `<path d="M${x - 5},0V200M${x - 5},0V200" stroke="#2a2c36" stroke-width="2" opacity=".6"/>`;
  return s + vignette(c, 0.55);
}

// ───────────────────────── 5. Tapiz de tarot
function tapiz(c) {
  const { k } = c;
  let s = rect(grad(c, [[0, '#5a0f1c'], [1, '#2a0510']])) + rect(k.pat('x2', '#000'), 'opacity=".38"');
  // tejido
  s += `<g stroke="#000" stroke-width=".5" opacity=".28">${Array.from({ length: 100 }, (_, i) => `<path d="M${i * 8},0V200"/>`).join('')}</g>`;
  const band = (y, h) => { let g = `<rect y="${y}" width="${BW}" height="${h}" fill="#14070a"/>`; for (let x = 0; x < BW; x += 16) g += `<path d="M${x},${y + h - 3}L${x + 8},${y + 3}L${x + 16},${y + h - 3}" fill="none" stroke="${P.goldHi}" stroke-width="1.8"/>` + k.c(x + 8, y + h / 2, 1.4, P.crimsonHi, 'none'); return g + `<path d="M0,${y}H${BW}M0,${y + h}H${BW}" stroke="${P.gold}" stroke-width="2.4"/>`; };
  s += band(8, 20) + band(172, 20);
  const motif = (i, x, y) => {
    const t = i % 5, col = P.goldHi;
    if (t === 0) return k.sun(x, y, 11, { face: true, n: 16, c: P.gold });
    if (t === 1) return k.crescent(x, y, 17, { rot: -30, fill: '#e8dcc0', stroke: P.ink, w: 1.2, tone: 'd3' }) + k.star4(x + 14, y - 8, 4, { fill: col, stroke: 'none' });
    if (t === 2) return k.starN(x, y, 17, 7, 8, -90, { fill: col, stroke: P.ink, w: 1 }) + k.c(x, y, 3.4, P.crimsonHi, P.ink, 0.8);
    if (t === 3) return k.eye(x, y, 38, { h: 8, iris: P.gold, lashes: false, rays: 7, raysC: P.gold });
    return k.p(`M${x - 11},${y - 17}H${x + 11}V${y + 17}H${x - 11}Z`, '#e8dcc0', P.ink, 1.4) + k.p(`M${x},${y - 9}L${x + 5},${y}L${x},${y + 9}L${x - 5},${y}Z`, P.crimson, P.ink, 0.8);
  };
  const cell = 80;
  for (let i = 0; i < 10; i++) {
    const x = 40 + i * cell;
    s += `<path d="M${x - 34},100L${x},56L${x + 34},100L${x},144Z" fill="#14070a" stroke="${P.gold}" stroke-width="1.6"/><path d="M${x - 28},100L${x},62L${x + 28},100L${x},138Z" fill="none" stroke="${P.goldLo}" stroke-width=".8"/>`;
    s += motif(i, x, 100);
    s += k.c(x + 40, 100, 2.6, P.goldHi, P.ink, 0.5);
    s += k.star4(x, 42, 5, { fill: P.goldHi, stroke: 'none' }) + k.star4(x, 158, 5, { fill: P.goldHi, stroke: 'none' });
  }
  // flecos
  for (let y = 0; y < 200; y += 6) s += k.l(0, y, 9, y + 2, 1.4, '#c9a45a', 'opacity=".8"') + k.l(BW, y, BW - 9, y + 2, 1.4, '#c9a45a', 'opacity=".8"');
  return s + vignette(c, 0.4);
}

// ───────────────────────── 6. Mapa celeste alquímico
function mapa(c) {
  const { k, A } = c, R = rng(37);
  let s = rect(grad(c, [[0, '#1a1432'], [1, '#0a0716']])) + rect(grainPattern(c, { seed: 8, n: 36, dark: '#000', light: '#c9b3ff', opD: 0.3, opL: 0.18 }));
  for (let i = 0; i < 90; i++) s += k.c(R() * BW, R() * BH, 0.4 + R() * 0.9, '#d9ccff', 'none', 0, `opacity="${f1(0.3 + R() * 0.5)}"`);
  const cx = 400, cy = 100, G = P.goldHi, G2 = P.gold;
  // constelaciones de los lados
  for (const [x0, sg] of [[40, 1], [760, -1]]) { const pts = [[x0, 40], [x0 + sg * 36, 70], [x0 + sg * 20, 112], [x0 + sg * 70, 140], [x0 + sg * 110, 120]]; s += `<path d="${poly(pts, false)}" fill="none" stroke="${G2}" stroke-width=".8" opacity=".65" stroke-dasharray="3 3"/>` + pts.map(([x, y]) => k.star4(x, y, 3.6, { fill: G, stroke: 'none' })).join(''); }
  s += `<path d="M0,100H${BW}M400,0V200" stroke="${G2}" stroke-width=".5" opacity=".4"/>`;
  s += `<circle cx="${cx}" cy="${cy}" r="96" fill="none" stroke="${G}" stroke-width="2.4"/><circle cx="${cx}" cy="${cy}" r="92" fill="none" stroke="${G2}" stroke-width=".6"/>`;
  // anillo exterior con zodíaco (gira)
  let outer = '';
  for (let i = 0; i < 72; i++) { const a = i * 5, [x0, y0] = polar(cx, cy, 82, a), [x1, y1] = polar(cx, cy, i % 6 === 0 ? 92 : i % 2 ? 86 : 88, a); outer += k.l(x0, y0, x1, y1, i % 6 === 0 ? 1.4 : 0.6, G); }
  for (let i = 0; i < 12; i++) { const [x, y] = polar(cx, cy, 74, i * 30 + 15); outer += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${i * 30 + 15 + 90})">${[k.p('M-4,3L0,-5L4,3Z M-4,0H4', 'none', G, 1), k.c(0, 0, 4, 'none', G, 1) + k.l(-4, 4, 4, -4, 0.8, G), k.p('M-4,-4V4M4,-4V4M-4,0H4', 'none', G, 1), k.p('M-4,-3Q0,-6 4,-3M-4,3Q0,6 4,3', 'none', G, 1)][i % 4]}</g>`; }
  outer += `<circle cx="${cx}" cy="${cy}" r="82" fill="none" stroke="${G}" stroke-width="1.2"/><circle cx="${cx}" cy="${cy}" r="66" fill="none" stroke="${G2}" stroke-width="1"/>`;
  s += `<g ${A('tcSpin', 220, { origin: `${cx} ${cy}` })}>${outer}</g>`;
  // anillo medio (contragira)
  let mid = '';
  mid += k.p(poly([0, 1, 2].map((i) => polar(cx, cy, 58, -90 + i * 120))), 'none', G, 1.2) + k.p(poly([0, 1, 2].map((i) => polar(cx, cy, 58, 90 + i * 120))), 'none', G, 1.2);
  mid += k.c(cx, cy, 58, 'none', G2, 1) + k.c(cx, cy, 36, 'none', G, 1.2);
  for (let i = 0; i < 7; i++) { const [x, y] = polar(cx, cy, 58, i * 51.4); mid += k.c(x, y, 4, ['#e8dcc0', '#ffd25a', '#e0434c', '#8fd0ff', '#c9a6ff', '#9aff9a', '#ffb070'][i], P.ink, 0.8); }
  s += `<g ${A('tcSpinR', 150, { origin: `${cx} ${cy}` })}>${mid}</g>`;
  s += k.sun(cx, cy, 10, { face: false, n: 12, c: G2 }) + `<g ${A('tcBreath', 4, { origin: 'c' })}>${k.c(cx, cy, 26, k.rg(G, 0.4), 'none')}</g>`;
  s += twinkles(c, 14, 12, { col: '#fff' });
  return s + vignette(c, 0.4);
}

export const BANNERS = { banner_pergamino: pergamino, banner_cielo: cielo, banner_niebla: niebla, banner_vitral: vitral, banner_tapiz: tapiz, banner_mapa: mapa };
export { vignette, twinkles, dots, rect, grad };

/** Dibuja un fondo (función de ctx). w/h en píxeles; el viewBox 800×200 se recorta con «slice». */
export function renderBanner(fn, { w = 800, h = 200, animate = true, label = 'Fondo de perfil' } = {}) {
  const c = makeCtx({ animate });
  const body = fn(c);
  return svgWrap(c, { vb: `0 0 ${BW} ${BH}`, w, h, label, body, par: 'xMidYMid slice' });
}
