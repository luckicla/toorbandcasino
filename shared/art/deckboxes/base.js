// Toorband Casino — cajas de barajas: utilidades comunes (materiales, texto en relieve, sellos y efectos exóticos).
// Sin recursos externos. Todo devuelve strings SVG con ids únicos por instancia (vía makeCtx de decks/kit.js).
import { f1, rad, rng, hash, poly, path, circ, ell, rect, line, grp, star4, starD, ring, leafD, FONT_SERIF, FONT_SANS, FONT_MONO } from '../decks/kit.js';
export { f1, rad, rng, hash, poly, path, circ, ell, rect, line, grp, star4, starD, ring, leafD, FONT_SERIF, FONT_SANS, FONT_MONO };

export const BW = 250, BH = 350, BD = 70;   // frente/trasera 250×350 · lomo 70×350 · tapa 250×70 · sello 250×100
export const FLAP = 46;                        // y de la costura de la solapa en el frente

export const BASE_PAL = { foilHi: '#fff3bd', foil: '#e8bd55', foil2: '#c4902c', foilLo: '#7c5413', plate: '#100c0a', plateOp: 0.8, plateInk: '#f2dca0', sub: '#e9cf8c' };

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const polar = (r, a, cx = 0, cy = 0) => [cx + Math.cos(rad(a - 90)) * r, cy + Math.sin(rad(a - 90)) * r];
const P2 = ([x, y]) => `${f1(x)},${f1(y)}`;

/** Texto con ajuste de ancho (textLength) para que el nombre quepa con cualquier fuente. */
export function T(x, y, str, size, fill, o = {}) {
  const { font = FONT_SERIF, w = 700, anchor = 'middle', ls = 0, tl, halo, haloW = 3, rot = 0, ex = '', italic = false, op } = o;
  const s = esc(str);
  const tr = rot ? ` transform="rotate(${rot} ${f1(x)} ${f1(y)})"` : '';
  return `<text x="${f1(x)}" y="${f1(y)}" font-family="${font}" font-size="${f1(size)}" font-weight="${w}"${italic ? ' font-style="italic"' : ''} text-anchor="${anchor}" letter-spacing="${ls}"${tl ? ` textLength="${f1(tl)}" lengthAdjust="spacingAndGlyphs"` : ''} fill="${fill}"${op != null ? ` opacity="${op}"` : ''}${halo ? ` stroke="${halo}" stroke-width="${haloW}" stroke-linejoin="round" paint-order="stroke"` : ''}${tr}${ex ? ' ' + ex : ''}>${s}</text>`;
}
/** Divide un nombre en 1–2 líneas equilibradas. */
export function lines(name, max = 14) {
  const words = String(name).split(/\s+/);
  if (name.length <= max || words.length < 2) return [name];
  let best = [name, ''], diff = 1e9, acc = '';
  for (let i = 0; i < words.length - 1; i++) {
    acc = words.slice(0, i + 1).join(' ');
    const rest = words.slice(i + 1).join(' ');
    const d = Math.abs(acc.length - rest.length);
    if (d < diff) { diff = d; best = [acc, rest]; }
  }
  return best;
}

/** Grano de papel/cartón (feTurbulence). */
export function grain(c, w, h, op = 0.2, freq = 0.8, col = '0 0 0') {
  const [r, g, b] = col.split(' ');
  const f = c.filter(`<feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${(hash(c.pre) % 90) + 2}"/><feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  0 0 0 1.4 -.5"/>`, 'x="0" y="0" width="100%" height="100%"');
  return `<rect width="${w}" height="${h}" filter="url(#${f})" opacity="${op}"/>`;
}
/** Dorado estampado (degradado de lámina). */
export const foilGrad = (c, P, w = BW, h = BH) => c.lgu([[0, P.foilHi], [0.28, P.foil], [0.5, P.foil2], [0.74, P.foil], [1, P.foilLo]], 0, 0, w * 0.8, h);
/** Relieve: realce especular sobre la silueta del elemento (estampado en caliente). */
export function bevel(c, k = 3, expo = 24) {
  if (c._bev) return c._bev;
  return (c._bev = c.filter(`<feGaussianBlur in="SourceAlpha" stdDeviation="1.1" result="b"/><feSpecularLighting in="b" surfaceScale="${k}" specularConstant=".95" specularExponent="${expo}" lighting-color="#fff" result="s"><feDistantLight azimuth="235" elevation="46"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/><feComposite in="SourceGraphic" in2="s2" operator="arithmetic" k1="0" k2="1" k3=".75" k4="0"/>`));
}
/** Sombra paralela suave para piezas que sobresalen (lacre, remaches…). */
export function dropShadow(c, dy = 2, std = 1.6, op = 0.55) {
  const key = '_ds' + dy + std + op;
  return c[key] || (c[key] = c.filter(`<feGaussianBlur in="SourceAlpha" stdDeviation="${std}"/><feOffset dy="${dy}" result="o"/><feComponentTransfer><feFuncA type="linear" slope="${op}"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>`, 'x="-30%" y="-30%" width="160%" height="170%"'));
}

/** Luz y volumen de cartón doblado: bordes claros/oscuros y degradado general. */
export function shade(c, w, h, { fold = true, top = true } = {}) {
  let g = `<rect width="${w}" height="${h}" fill="${c.lg([[0, '#fff', 0.14], [0.45, '#fff', 0], [1, '#000', 0.26]], 0, 0, 0.7, 1)}"/>`;
  if (fold) {
    g += `<rect x="0" y="0" width="7" height="${h}" fill="${c.lg([[0, '#fff', 0.22], [1, '#fff', 0]], 0, 0, 1, 0)}"/>`;
    g += `<rect x="${w - 7}" y="0" width="7" height="${h}" fill="${c.lg([[0, '#000', 0], [1, '#000', 0.34]], 0, 0, 1, 0)}"/>`;
    if (top) g += `<rect x="0" y="0" width="${w}" height="5" fill="${c.lg([[0, '#fff', 0.2], [1, '#fff', 0]], 0, 0, 0, 1)}"/>`;
    g += `<rect x="0" y="${h - 6}" width="${w}" height="6" fill="${c.lg([[0, '#000', 0], [1, '#000', 0.4]], 0, 0, 0, 1)}"/>`;
  }
  return g;
}

/** Marco de lámina dorada estándar. */
export function frame(c, P, w, h, { inset = 8, gap = 5, sw = 2.2, r = 3, dots = true } = {}) {
  const fg = foilGrad(c, P, w, h);
  let g = rect(inset, inset, w - inset * 2, h - inset * 2, 'none', fg, sw, `rx="${r}"`) + rect(inset + gap, inset + gap, w - (inset + gap) * 2, h - (inset + gap) * 2, 'none', fg, 0.8, `rx="${Math.max(0, r - 1)}"`);
  if (dots) for (const [x, y] of [[inset + gap, inset + gap], [w - inset - gap, inset + gap], [inset + gap, h - inset - gap], [w - inset - gap, h - inset - gap]]) g += path(star4(x, y, 5.2, 0.3), fg);
  return `<g filter="url(#${bevel(c, 2)})">${g}</g>`;
}

// ───────────── piezas geométricas reutilizables ─────────────
export function gearD(n, ro, ri, hole = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = 360 / n, a0 = i * a;
    pts.push(polar(ri, a0), polar(ro, a0 + a * 0.14), polar(ro, a0 + a * 0.36), polar(ri, a0 + a * 0.5));
  }
  let d = poly(pts);
  if (hole) d += `M${f1(hole)},0A${f1(hole)},${f1(hole)} 0 1 0 ${f1(-hole)},0A${f1(hole)},${f1(hole)} 0 1 0 ${f1(hole)},0Z`;
  return d;
}
export const petal = (L, w) => leafD(L, w);
/** Flor de n pétalos centrada en 0,0. */
export function flower(n, L, w, fill, stroke, sw = 0.8, centre = null) {
  let g = '';
  for (let i = 0; i < n; i++) g += `<g transform="rotate(${f1((i * 360) / n)})">${path(leafD(L, w), fill, stroke, sw)}</g>`;
  if (centre) g += circ(0, 0, L * 0.2, centre, stroke, sw);
  return g;
}
/** Bitmap de píxeles (filas de texto). */
export function pixels(rows, px, cols, ox = 0, oy = 0) {
  let g = '';
  rows.forEach((row, y) => { [...row].forEach((ch, x) => { if (ch !== '.' && ch !== ' ') g += `<rect x="${f1(ox + x * px)}" y="${f1(oy + y * px)}" width="${px + 0.3}" height="${px + 0.3}" fill="${cols[ch] || cols['#']}"/>`; }); });
  return g;
}
/** Línea quebrada (grieta) entre dos puntos. */
export function crack(x1, y1, x2, y2, n, amp, seed) {
  const R = rng(seed), pts = [[x1, y1]];
  for (let i = 1; i < n; i++) { const t = i / n; pts.push([x1 + (x2 - x1) * t + (R() - 0.5) * amp, y1 + (y2 - y1) * t + (R() - 0.5) * amp]); }
  pts.push([x2, y2]);
  return poly(pts, false);
}

// ───────────── sellos (viewBox 250×100, centro 125,50) ─────────────
// Cada sello puede ser una cinta/banda que rodea la caja (se extiende a todo el ancho) + una pieza central.
function band(c, s, h = 16, y = 50) {
  if (!s.band) return '';
  const g = c.lg([[0, s.band2 || s.band], [0.5, s.band], [1, s.band2 || s.band]], 0, 0, 0, 1);
  return rect(-2, y - h / 2, 254, h, g, 'none', 0, 'opacity=".96"') + rect(-2, y - h / 2, 254, 1.4, '#fff', 'none', 0, 'opacity=".28"') + rect(-2, y + h / 2 - 1.8, 254, 1.8, '#000', 'none', 0, 'opacity=".3"')
    + (s.bandTrim ? rect(-2, y - h / 2 + 3, 254, 1, s.bandTrim, 'none', 0, 'opacity=".9"') + rect(-2, y + h / 2 - 4, 254, 1, s.bandTrim, 'none', 0, 'opacity=".9"') : '');
}
const blobD = (r, seed, n = 14, jit = 0.14) => {
  const R = rng(seed), pts = [];
  for (let i = 0; i < n; i++) pts.push(polar(r * (1 + (R() - 0.5) * 2 * jit), (i * 360) / n));
  // Catmull-Rom cerrado sencillo
  let d = `M${P2(pts[0])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)},${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)},${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${P2(p2)}`;
  }
  return d + 'Z';
};
export const SEALS = {
  // lacre de cera con relieve
  wax(c, P, s) {
    const r = s.r || 27, d = blobD(r, s.seed || 7), body = c.rg([[0, s.hi || s.col, 1], [0.7, s.col, 1], [1, s.dk || s.col, 1]], 0.38, 0.32, 0.8);
    let g = band(c, s) + `<g transform="translate(125 50)" filter="url(#${dropShadow(c, 3, 2, 0.6)})">`;
    g += path(d, body, s.dk || '#000', 0.8);
    g += circ(0, 0, r * 0.7, 'none', s.hi || '#fff', 1.2, 'opacity=".55"') + circ(0, 0, r * 0.7, 'none', s.dk || '#000', 0.8, 'opacity=".5" transform="translate(.8 .8)"');
    g += `<g transform="scale(${s.gs || 1})" fill="none">${s.glyph ? s.glyph(c, P) : ''}</g>`;
    g += path(`M${f1(-r * 0.55)},${f1(-r * 0.45)}Q${f1(-r * 0.2)},${f1(-r * 0.8)} ${f1(r * 0.25)},${f1(-r * 0.7)}`, 'none', '#fff', 2.2, 'opacity=".4"');
    return g + '</g>';
  },
  // pegatina holográfica
  holo(c, P, s) {
    const r = s.r || 27, id = c.lgu([[0, '#ff6ec7'], [0.25, '#ffd36a'], [0.5, '#6affc9'], [0.75, '#6ac7ff'], [1, '#b06aff']], -r, -r, r, r);
    const shape = s.shape === 'rect' ? `<rect x="${-r * 1.25}" y="${-r * 0.8}" width="${r * 2.5}" height="${r * 1.6}" rx="5"` : `<circle r="${r}"`;
    let g = band(c, s) + `<g transform="translate(125 50)" filter="url(#${dropShadow(c, 2, 1.5, 0.5)})">`;
    g += `${shape} fill="${s.base || '#10101c'}"/>${shape} fill="${id}" opacity=".85"/>`;
    g += `${shape} fill="none" stroke="#fff" stroke-width="1.4" opacity=".7"/>`;
    g += `<g transform="scale(${s.gs || 1})">${s.glyph ? s.glyph(c, P) : ''}</g>`;
    if (!s.noSheen) g += `<g opacity=".7" transform="rotate(-24)">${rect(-r * 1.6, -r * 0.3, r * 3.2, r * 0.22, '#fff', 'none', 0, 'opacity=".5"')}</g>`;
    return g + '</g>';
  },
  // banda de cinta/papel (ancho completo) o pegatina rectangular (s.w)
  tape(c, P, s) {
    const w = s.w || 250, h = s.h || 30, x0 = 125 - w / 2;
    let g = '';
    const fill = s.pat ? s.pat(c, P) : (s.col2 ? c.lg([[0, s.col], [1, s.col2]], 0, 0, 0, 1) : s.col);
    let shape;
    if (w >= 250) shape = `M-2,${50 - h / 2}H252V${50 + h / 2}H-2Z`;
    else { const zz = []; for (let i = 0; i <= 8; i++) zz.push(`${f1(x0 + (w * i) / 8)},${50 - h / 2 + (i % 2 ? 1.6 : -1)}`); const zb = []; for (let i = 8; i >= 0; i--) zb.push(`${f1(x0 + (w * i) / 8)},${50 + h / 2 + (i % 2 ? 1 : -1.6)}`); shape = `M${zz.join('L')}L${zb.join('L')}Z`; }
    g += `<g filter="url(#${dropShadow(c, 2, 1.4, 0.5)})">${path(shape, fill, s.edge || 'none', s.edge ? 1 : 0)}${rect(x0, 50 - h / 2 + 2, w, 1, '#fff', 'none', 0, 'opacity=".3"')}</g>`;
    if (s.trim) g += rect(x0, 50 - h / 2 + 4, w, 1, s.trim, 'none', 0, 'opacity=".9"') + rect(x0, 50 + h / 2 - 5, w, 1, s.trim, 'none', 0, 'opacity=".9"');
    g += `<g transform="translate(125 50) scale(${s.gs || 1})">${s.glyph ? s.glyph(c, P) : ''}</g>`;
    return g;
  },
  // medalla/cierre metálico con remaches sobre una correa
  medal(c, P, s) {
    const r = s.r || 25, rim = c.lg([[0, s.hi || '#fff1b8'], [0.5, s.col], [1, s.dk || '#6a4510']], 0, 0, 1, 1);
    let g = band(c, s, 22) + `<g transform="translate(125 50)" filter="url(#${dropShadow(c, 3, 2, 0.65)})">`;
    g += circ(0, 0, r, rim, s.dk || '#3a2608', 1) + circ(0, 0, r * 0.82, s.face || s.col, s.dk || '#3a2608', 1.2) + circ(0, 0, r * 0.7, 'none', s.hi || '#fff', 0.8, 'opacity=".5"');
    if (!s.flat) for (let i = 0; i < 6; i++) { const [x, y] = polar(r * 0.91, i * 60 + 30); g += circ(x, y, 1.5, s.hi || '#fff', s.dk || '#000', 0.5); }
    g += `<g transform="scale(${s.gs || 1})">${s.glyph ? s.glyph(c, P) : ''}</g>`;
    g += path(`M${f1(-r * 0.6)},${f1(-r * 0.5)}Q${f1(-r * 0.2)},${f1(-r * 0.85)} ${f1(r * 0.3)},${f1(-r * 0.7)}`, 'none', '#fff', 2, 'opacity=".35"');
    return g + '</g>';
  },
  // gema engastada
  jewel(c, P, s) {
    const r = s.r || 22, gem = c.rg([[0, s.hi || '#fff', 0.95], [0.3, s.col], [1, s.dk || '#000']], 0.36, 0.3, 0.85);
    let g = band(c, s) + `<g transform="translate(125 50)" filter="url(#${dropShadow(c, 3, 2, 0.65)})">`;
    const bez = c.lg([[0, s.metalHi || '#fff1b8'], [0.5, s.metal || '#c4902c'], [1, s.metalLo || '#5a3a0c']], 0, 0, 1, 1);
    if (s.hex) {
      const hexD = (k) => poly(Array.from({ length: 6 }, (_, i) => polar(k, i * 60)));
      g += path(hexD(r + 6), bez, s.metalLo || '#3a2608', 1) + path(hexD(r), gem, s.dk || '#000', 1);
      for (let i = 0; i < 6; i++) { const [x, y] = polar(r, i * 60); g += line(0, 0, x, y, '#fff', 0.7, 'opacity=".35"'); }
    } else {
      g += circ(0, 0, r + 6, bez, s.metalLo || '#3a2608', 1) + circ(0, 0, r, gem, s.dk || '#000', 1);
      for (let i = 0; i < 8; i++) { const [x, y] = polar(r + 3, i * 45); g += circ(x, y, 1.6, s.metalHi || '#fff', s.metalLo || '#000', 0.5); }
    }
    g += `<g transform="scale(${s.gs || 1})">${s.glyph ? s.glyph(c, P) : ''}</g>`;
    g += ell(-r * 0.32, -r * 0.4, r * 0.3, r * 0.17, '#fff', 'none', 0, 'opacity=".55" transform="rotate(-30 ' + f1(-r * 0.32) + ' ' + f1(-r * 0.4) + ')"');
    return g + '</g>';
  },
  // cordel atado con flor/adorno
  twine(c, P, s) {
    const col = s.col || '#b9985a', d1 = 'M-2,44C40,52 80,40 125,50S210,58 252,46', d2 = 'M-2,54C40,60 80,48 125,50S210,44 252,54';
    let g = `<g filter="url(#${dropShadow(c, 2, 1.2, 0.45)})">` + path(d1, 'none', col, 3.2) + path(d2, 'none', s.col2 || col, 3.2) + path(d1, 'none', '#fff', 0.8, 'opacity=".35" stroke-dasharray="2 3"') + path(d2, 'none', '#000', 0.8, 'opacity=".25" stroke-dasharray="2 3"') + '</g>';
    g += `<g transform="translate(125 50) scale(${s.gs || 1})" filter="url(#${dropShadow(c, 2, 1.6, 0.55)})">${s.glyph ? s.glyph(c, P) : ''}</g>`;
    return g;
  },
  // sello hanko (tampón) sobre banda de papel
  hanko(c, P, s) {
    let g = band(c, s, 26);
    g += `<g transform="translate(125 50) rotate(-4)" filter="url(#${dropShadow(c, 2, 1.4, 0.45)})">${rect(-19, -19, 38, 38, s.col, s.dk || '#7a1008', 1.4, 'rx="3"')}${rect(-15, -15, 30, 30, 'none', s.ink || '#fbe9dc', 1.2, 'rx="1.5"')}<g transform="scale(${s.gs || 1})">${s.glyph ? s.glyph(c, P) : ''}</g></g>`;
    return g;
  },
};

/** Sello completo; si open, se parte por la mitad (grieta) con las mitades separadas y giradas. */
export function sealGroup(c, P, spec, { open = false, half = null } = {}) {
  const s = spec.seal;
  const fn = SEALS[s.type];
  const body = fn(c, P, s);
  const L = c.clipRect(-10, -10, 135, 130), Rr = c.clipRect(125, -10, 140, 130);
  if (half === 'l') return `<g clip-path="url(#${L})">${body}</g>`;
  if (half === 'r') return `<g clip-path="url(#${Rr})">${body}</g>`;
  if (!open) return body;
  const cr = crack(125, 20, 125, 82, 7, 9, 31);
  return `<g transform="translate(-13 6) rotate(-9 125 50)"><g clip-path="url(#${L})">${body}</g></g><g transform="translate(13 8) rotate(10 125 50)"><g clip-path="url(#${Rr})">${body}</g></g>`
    + path(cr, 'none', '#000', 1, 'opacity=".25" transform="translate(0 0)"');
}

// ───────────── efectos animados de las exóticas ─────────────
export function sheen(c, w, h, { color = '#fff', op = 0.55, bw = 52, dur = 3.8, delay = 0, blend = '' } = {}) {
  const cls = c.anim(`from{transform:translateX(${-bw * 2}px) skewX(-18deg)}60%,to{transform:translateX(${w + bw * 2 + h * 0.4}px) skewX(-18deg)}`, { dur, delay, ease: 'ease-in-out', dir: 'normal', box: false });
  const g = c.lg([[0, color, 0], [0.5, color, op], [1, color, 0]], 0, 0, 1, 0);
  return `<rect class="${cls}" x="0" y="${-h * 0.2}" width="${bw}" height="${h * 1.4}" fill="${g}"${blend ? ` style="mix-blend-mode:${blend}"` : ''}/>`;
}
export function sparkles(c, w, h, { n = 8, color = '#fff', size = 5, dur = 2.4, seed = 5 } = {}) {
  const R = rng(seed + (hash(c.pre) % 7)), cls = c.anim('0%,100%{opacity:.1;transform:scale(.3)}50%{opacity:1;transform:scale(1)}', { dur, dir: 'normal' });
  let s = '';
  for (let i = 0; i < n; i++) { const x = 8 + R() * (w - 16), y = 8 + R() * (h - 16), r = size * (0.6 + R() * 0.8); s += `<g class="${cls}" style="animation-delay:${f1(R() * dur)}s" opacity=".8"><path d="${star4(x, y, r)}" fill="${color}"/></g>`; }
  return s;
}
export function drift(c, w, h, { n = 10, color = '#fff', r = 2, dy = -70, dx = 8, dur = 4, seed = 9, shape = 'dot', op = 0.9, blur = false } = {}) {
  const R = rng(seed + (hash(c.pre) % 11));
  const cls = c.anim(`0%{opacity:0;transform:translate(0,0)}15%{opacity:${op}}85%{opacity:${op * 0.7}}100%{opacity:0;transform:translate(${dx}px,${dy}px)}`, { dur, ease: 'ease-in', dir: 'normal' });
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = 6 + R() * (w - 12), y = 6 + R() * (h - 12), rr = r * (0.6 + R() * 0.9);
    const body = shape === 'petal' ? `<path d="M${f1(x)},${f1(y - rr * 1.6)}C${f1(x + rr * 1.5)},${f1(y - rr)} ${f1(x + rr * 1.1)},${f1(y + rr)} ${f1(x)},${f1(y + rr * 1.4)}C${f1(x - rr * 1.1)},${f1(y + rr)} ${f1(x - rr * 1.5)},${f1(y - rr)} ${f1(x)},${f1(y - rr * 1.6)}Z" fill="${color}"/>` : shape === 'star' ? `<path d="${star4(x, y, rr * 1.8)}" fill="${color}"/>` : `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="${color}"/>`;
    s += `<g class="${cls}" style="animation-delay:${f1(R() * dur)}s;animation-duration:${f1(dur * (0.7 + R() * 0.6))}s" opacity="0">${body}</g>`;
  }
  return s;
}
export function edgeGlow(c, w, h, { color = '#fff', sw = 6, dur = 2.6, op = 0.9, inset = 4 } = {}) {
  const cls = c.anim(`from{opacity:.25}to{opacity:${op}}`, { dur, box: false });
  return `<rect class="${cls}" x="${inset}" y="${inset}" width="${w - inset * 2}" height="${h - inset * 2}" rx="8" fill="none" stroke="${color}" stroke-width="${sw}" filter="url(#${c.blur(3.5)})" opacity=".6"/>`;
}
export function holoBand(c, w, h, { op = 0.4, dur = 6, blend = 'color-dodge', hues = ['#ff6ec7', '#ffd36a', '#6affc9', '#6ac7ff', '#b06aff', '#ff6ec7'] } = {}) {
  const g = c.lgu(hues.map((x, i) => [i / (hues.length - 1), x]), 0, 0, w, h * 0.5);
  const cls = c.anim(`from{transform:translate(${-w * 0.35}px,${-h * 0.12}px)}to{transform:translate(${w * 0.35}px,${h * 0.12}px)}`, { dur, box: false });
  return `<g style="mix-blend-mode:${blend}" opacity="${op}"><rect class="${cls}" x="${-w * 0.5}" y="${-h * 0.3}" width="${w * 2}" height="${h * 1.6}" fill="${g}"/></g>`;
}
export function scanlines(c, w, h, { color = '#000', op = 0.22, dur = 4, band: bd = '#fff' } = {}) {
  const pt = c.pat(4, 3, `<rect width="4" height="1.2" fill="${color}"/>`);
  const cls = c.anim(`from{transform:translateY(${-h * 0.3}px)}to{transform:translateY(${h * 1.1}px)}`, { dur, ease: 'linear', dir: 'normal', box: false });
  return `<rect width="${w}" height="${h}" fill="${pt}" opacity="${op}"/><rect class="${cls}" x="0" y="0" width="${w}" height="${h * 0.14}" fill="${c.lg([[0, bd, 0], [0.5, bd, 0.22], [1, bd, 0]], 0, 0, 0, 1)}"/>`;
}
export function mist(c, w, h, { color = '#9affd0', n = 4, dur = 9, op = 0.28, seed = 3 } = {}) {
  const R = rng(seed + (hash(c.pre) % 5)), f = c.blur(9);
  let s = '';
  for (let i = 0; i < n; i++) {
    const cls = c.anim(`from{transform:translateX(${-w * 0.25}px)}to{transform:translateX(${w * 0.25}px)}`, { dur: dur * (0.8 + R() * 0.6), box: false });
    s += `<ellipse class="${cls}" cx="${f1(w * (0.2 + R() * 0.6))}" cy="${f1(h * (0.15 + R() * 0.7))}" rx="${f1(w * (0.25 + R() * 0.2))}" ry="${f1(h * 0.07)}" fill="${color}" opacity="${op}" filter="url(#${f})"/>`;
  }
  return s;
}
export function pulseGlow(c, cx, cy, r, color, { dur = 2.4, op = 0.7 } = {}) {
  const cls = c.anim(`from{opacity:.25;transform:scale(.85)}to{opacity:${op};transform:scale(1.1)}`, { dur });
  return `<circle class="${cls}" cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${c.rg([[0, color, 0.9], [0.5, color, 0.3], [1, color, 0]])}"/>`;
}
export function flicker(c, inner, { dur = 3.2 } = {}) {
  const cls = c.anim('0%,18%,22%,60%,64%,100%{opacity:1}20%,62%{opacity:.35}', { dur, dir: 'normal', ease: 'steps(1)', box: false });
  return `<g class="${cls}">${inner}</g>`;
}
export const spinG = (c, inner, { dur = 20, dir = 1 } = {}) => `<g class="${c.anim(`from{transform:rotate(0deg)}to{transform:rotate(${360 * dir}deg)}`, { dur, ease: 'linear', dir: 'normal' })}">${inner}</g>`;

/** Conjuntos de efectos por «tipo» de exótica. P.fxA / P.fxB son los colores de acento. */
export const FX_KINDS = {
  gold: (c, w, h, P) => sheen(c, w, h, { color: '#fff7c8', op: 0.7 }) + sparkles(c, w, h, { n: Math.round(w * h / 5200) + 4, color: '#fff3b0', size: 5 }) + edgeGlow(c, w, h, { color: P.fxA, dur: 2.8 }),
  neon: (c, w, h, P) => edgeGlow(c, w, h, { color: P.fxA, sw: 7, dur: 1.8, op: 1 }) + scanlines(c, w, h, { op: 0.16, bd: P.fxB }) + sparkles(c, w, h, { n: 6, color: P.fxB, size: 4 }),
  ember: (c, w, h, P) => drift(c, w, h, { n: Math.round(w * h / 4200) + 6, color: P.fxA, r: 1.8, dy: -h * 0.4, dx: 10, dur: 3.6, op: 0.95 }) + edgeGlow(c, w, h, { color: P.fxB, dur: 2.2 }) + sheen(c, w, h, { color: P.fxA, op: 0.35, dur: 5 }),
  aurora: (c, w, h, P) => holoBand(c, w, h, { op: P.fxOp ?? 0.5, dur: 7, blend: 'screen', hues: [P.fxA, P.fxB, '#b8ffe8', P.fxA, P.fxB] }) + sparkles(c, w, h, { n: 7, color: '#eaffff', size: 4 }) + sheen(c, w, h, { color: '#fff', op: 0.45 }),
  prism: (c, w, h, P) => holoBand(c, w, h, { op: P.fxOp ?? 0.55, dur: 5 }) + sheen(c, w, h, { color: '#fff', op: 0.6, dur: 3.2 }) + sparkles(c, w, h, { n: 6, color: '#fff', size: 5 }),
  mist: (c, w, h, P) => mist(c, w, h, { color: P.fxA, op: 0.3 }) + drift(c, w, h, { n: Math.round(w * h / 6000) + 4, color: P.fxB, r: 1.6, dy: -h * 0.3, dx: 6, dur: 5, op: 0.9 }) + edgeGlow(c, w, h, { color: P.fxA, dur: 3.2 }),
  petals: (c, w, h, P) => drift(c, w, h, { n: Math.round(w * h / 5500) + 4, color: P.fxA, r: 2.4, dy: h * 0.45, dx: 30, dur: 6, shape: 'petal', op: 0.95 }) + sheen(c, w, h, { color: '#fff', op: 0.3, dur: 5.5 }) + sparkles(c, w, h, { n: 5, color: P.fxB, size: 4 }),
  stars: (c, w, h, P) => sparkles(c, w, h, { n: Math.round(w * h / 2400) + 8, color: '#fff', size: 4.4, dur: 2 }) + holoBand(c, w, h, { op: 0.35, dur: 9, blend: 'screen', hues: [P.fxA, P.fxB, '#fff', P.fxA] }) + edgeGlow(c, w, h, { color: P.fxB, dur: 3 }),
  frost: (c, w, h, P) => sheen(c, w, h, { color: '#fff', op: 0.8, bw: 70, dur: 3.4 }) + sparkles(c, w, h, { n: Math.round(w * h / 3600) + 6, color: '#fff', size: 5.5, dur: 1.9 }) + edgeGlow(c, w, h, { color: P.fxA, dur: 2.6 }),
  aether: (c, w, h, P) => drift(c, w, h, { n: Math.round(w * h / 4200) + 6, color: P.fxA, r: 1.8, dy: -h * 0.35, dx: 4, dur: 3, op: 1 }) + edgeGlow(c, w, h, { color: P.fxA, sw: 6, dur: 1.6, op: 1 }) + sheen(c, w, h, { color: P.fxA, op: 0.4, dur: 4.4 }),
};
