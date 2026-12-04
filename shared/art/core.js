// Toorband Casino — núcleo del arte grabado. Sin dependencias; funciona en navegador y en Node.
// Todo devuelve strings SVG. Cada «kit» (makeKit) es una instancia con ids únicos,
// su tema (pergamino/noir) y sus defs (patrones de tramado, degradados, filtros).

import { tw, fit } from './textfit.js';

export const FONT = "'Cinzel','IM Fell English SC','Trajan Pro',Georgia,serif";
export const FONT_BODY = "'IM Fell English','Cinzel',Georgia,serif";

let SEQ = 0;
export const uid = (p = 'a') => `${p}${(++SEQ).toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;
export const f1 = (v) => Math.round(v * 10) / 10;
export const rad = (d) => (d * Math.PI) / 180;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(str) {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export const THEMES = {
  parchment: {
    paper: '#e4d2a6', paper2: '#cfb683', paper3: '#9d7f4a', fill: '#eddfb8', fill2: '#d9c593',
    fg: '#17120d', mid: '#5a4630', gold: '#a8761a', goldHi: '#d2a23a', goldLo: '#7a5410',
    crimson: '#85161f', crimsonHi: '#b32a32', bone: '#f3ead2', boneLine: '#17120d', night: '#1d1710',
  },
  noir: {
    paper: '#08070a', paper2: '#15110f', paper3: '#2b2218', fill: '#0b0a0c', fill2: '#1a1612',
    fg: '#eee5cc', mid: '#a89d85', gold: '#c99a3b', goldHi: '#f2cf74', goldLo: '#8a6420',
    crimson: '#a31f29', crimsonHi: '#da3d46', bone: '#f3ead4', boneLine: '#0a090b', night: '#050405',
  },
};

// Catmull-Rom -> Bézier. pts: [[x,y],...]
export function smooth(pts, closed = false) {
  const n = pts.length;
  if (n < 2) return '';
  const P = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f1(c1[0])},${f1(c1[1])} ${f1(c2[0])},${f1(c2[1])} ${f1(p2[0])},${f1(p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
}
export const poly = (pts, close = true) =>
  'M' + pts.map((p) => `${f1(p[0])},${f1(p[1])}`).join('L') + (close ? 'Z' : '');

export function makeKit(variant = 'parchment') {
  const T = { ...(THEMES[variant] || THEMES.parchment) };
  const defs = [];
  const cache = new Map();
  const k = { T, variant, defs };
  const COL = { fg: T.fg, mid: T.mid, gold: T.gold, goldHi: T.goldHi, goldLo: T.goldLo, crimson: T.crimson, crimsonHi: T.crimsonHi, bl: T.boneLine, bone: T.bone };
  const colr = (c) => COL[c] || c;
  const memo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

  // ---------- tramado ----------
  const SP = { 1: 7, 2: 4.6, 3: 3.3, 4: 2.4 };
  const ANG = { d: -45, b: 45, h: 0, v: 90, x: -45, y: 0, s: -30, t: 30 };
  k.pat = (kind = 'd2', col = 'fg') => memo('p' + kind + col, () => {
    const dir = kind[0], dens = +kind[1] || 2, s = SP[dens], id = uid('h'), c = colr(col);
    const sw = f1(0.5 + dens * 0.11);
    let body = `<path d="M0 ${s / 2}H${s}" stroke="${c}" stroke-width="${sw}"/>`;
    if (dir === 'x' || dir === 'y') body += `<path d="M${s / 2} 0V${s}" stroke="${c}" stroke-width="${sw}"/>`;
    defs.push(`<pattern id="${id}" patternUnits="userSpaceOnUse" width="${s}" height="${s}" patternTransform="rotate(${ANG[dir] ?? 0})">${body}</pattern>`);
    return `url(#${id})`;
  });
  k.rg = (color, o0 = 0.9, o1 = 0) => memo(`g${color}${o0}${o1}`, () => {
    const id = uid('g');
    defs.push(`<radialGradient id="${id}"><stop offset="0" stop-color="${colr(color)}" stop-opacity="${o0}"/><stop offset=".55" stop-color="${colr(color)}" stop-opacity="${f1(o0 * 0.45)}"/><stop offset="1" stop-color="${colr(color)}" stop-opacity="${o1}"/></radialGradient>`);
    return `url(#${id})`;
  });
  k.lg = (stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => {
    const id = uid('l');
    defs.push(`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, op = 1]) => `<stop offset="${o}" stop-color="${colr(c)}" stop-opacity="${op}"/>`).join('')}</linearGradient>`);
    return `url(#${id})`;
  };
  k.clipId = (d) => { const id = uid('c'); defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`); return id; };
  k.clipRect = (x, y, w, h) => { const id = uid('c'); defs.push(`<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>`); return id; };
  k.clip = (d, inner) => `<g clip-path="url(#${k.clipId(d)})">${inner}</g>`;
  k.rough = (scale = 1.1, freq = 0.03, seed = 3) => memo('rough' + scale, () => {
    const id = uid('r');
    defs.push(`<filter id="${id}" x="-3%" y="-3%" width="106%" height="106%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${seed}" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/></filter>`);
    return id;
  });
  k.defsString = () => `<defs>${defs.join('')}</defs>`;

  // ---------- primitivas ----------
  k.p = (d, fill = 'none', stroke = T.fg, w = 1, ex = '') =>
    `<path d="${d}" fill="${fill}"${stroke && stroke !== 'none' ? ` stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"` : ''}${ex ? ' ' + ex : ''}/>`;
  k.obj = (d, tone, o = {}) => {
    const { fill = T.fill, stroke = T.fg, w = 1.1, col = 'fg', ex = '' } = o;
    let s = fill !== 'none' ? k.p(d, fill, 'none', 0, ex) : '';
    if (tone) s += k.p(d, k.pat(tone, col), 'none', 0, ex);
    return s + (stroke !== 'none' ? k.p(d, 'none', stroke, w, ex) : '');
  };
  k.l = (x1, y1, x2, y2, w = 1, c = T.fg, ex = '') => k.p(`M${f1(x1)},${f1(y1)}L${f1(x2)},${f1(y2)}`, 'none', c, w, ex);
  k.pl = (pts, w = 1, c = T.fg, ex = '') => k.p(poly(pts, false), 'none', c, w, ex);
  k.sm = (pts, w = 1, c = T.fg, ex = '') => k.p(smooth(pts), 'none', c, w, ex);
  k.c = (cx, cy, r, fill = T.fill, stroke = T.fg, w = 1, ex = '') =>
    `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${fill}"${stroke !== 'none' ? ` stroke="${stroke}" stroke-width="${w}"` : ''}${ex ? ' ' + ex : ''}/>`;
  k.e = (cx, cy, rx, ry, fill = T.fill, stroke = T.fg, w = 1, rot = 0, ex = '') =>
    `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="${fill}"${stroke !== 'none' ? ` stroke="${stroke}" stroke-width="${w}"` : ''}${rot ? ` transform="rotate(${rot} ${f1(cx)} ${f1(cy)})"` : ''}${ex ? ' ' + ex : ''}/>`;
  k.r = (x, y, w, h, fill = T.fill, stroke = T.fg, sw = 1, ex = '') =>
    `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${fill}"${stroke !== 'none' ? ` stroke="${stroke}" stroke-width="${sw}"` : ''}${ex ? ' ' + ex : ''}/>`;
  k.g = (inner, tr = '', ex = '') => `<g${tr ? ` transform="${tr}"` : ''}${ex ? ' ' + ex : ''}>${inner}</g>`;
  k.at = (x, y, s = 1, rot = 0, inner = '') => `<g transform="translate(${f1(x)} ${f1(y)})${rot ? ` rotate(${rot})` : ''}${s !== 1 ? ` scale(${s})` : ''}">${inner}</g>`;
  k.mirror = (cx, inner) => `<g>${inner}</g><g transform="translate(${cx * 2} 0) scale(-1 1)">${inner}</g>`;
  k.text = (x, y, str, size = 12, o = {}) => {
    const { anchor = 'middle', c = T.fg, w = 600, tl = 0, ls = 0.5, font = FONT, ex = '' } = o;
    return `<text x="${f1(x)}" y="${f1(y)}" font-family="${font}" font-size="${size}" font-weight="${w}" text-anchor="${anchor}" letter-spacing="${ls}" fill="${c}"${tl ? ` textLength="${tl}" lengthAdjust="spacingAndGlyphs"` : ''}${ex ? ' ' + ex : ''}>${str}</text>`;
  };

  // ---------- tonos grabados ----------
  // Líneas horizontales/verticales cuyo grosor crece: degradado «de buril».
  k.gl = (x, y, w, h, o = {}) => {
    const { n = 16, a = 0.25, b = 1.5, dir = 'h', c = T.fg, op = 1, clip, wob = 0.3, broken = false } = o;
    const R = rng(Math.round(x * 7 + y * 13 + n));
    let s = '';
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(1, n - 1), sw = f1(a + (b - a) * t), pos = (i + 0.5) / n;
      const seg = (p0, p1) => dir === 'h'
        ? `<path d="M${f1(x + p0)} ${f1(y + pos * h)}q${f1((p1 - p0) / 2)} ${f1(wob * (R() - 0.5) * 2)} ${f1(p1 - p0)} 0" stroke="${c}" stroke-width="${sw}" fill="none"/>`
        : `<path d="M${f1(x + pos * w)} ${f1(y + p0)}q${f1(wob * (R() - 0.5) * 2)} ${f1((p1 - p0) / 2)} 0 ${f1(p1 - p0)}" stroke="${c}" stroke-width="${sw}" fill="none"/>`;
      const L = dir === 'h' ? w : h;
      if (!broken) { s += seg(0, L); continue; }
      let p0 = R() * L * 0.18;
      while (p0 < L) {
        const len = L * (0.18 + R() * 0.5), p1 = Math.min(L, p0 + len);
        s += seg(p0, p1);
        p0 = p1 + 3 + R() * L * 0.12;
      }
    }
    s = `<g${op < 1 ? ` opacity="${op}"` : ''} stroke-linecap="round">${s}</g>`;
    return clip ? k.clip(clip, s) : s;
  };
  // Cielo de buril: en noir las líneas son más finas (las líneas claras sobre negro «pesan» más).
  k.sky = (x, y, w, h, o = {}) => { const f = variant === 'noir' ? 0.45 : 1; return k.gl(x, y, w, h, { broken: true, wob: 1.2, ...o, a: (o.a ?? 0.25) * f * 0.8, b: (o.b ?? 1.5) * f * 0.8 }); };
  k.rl = (cx, cy, r0, r1, n, o = {}) => {
    const { a = 1.4, b = 0.2, c = T.fg, op = 1, start = 0, end = 360 } = o;
    let s = '';
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(1, n - 1), r = r0 + (r1 - r0) * t, sw = f1(a + (b - a) * t);
      if (end - start >= 360) s += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="none" stroke="${c}" stroke-width="${sw}"/>`;
      else {
        const p = (ang) => `${f1(cx + r * Math.cos(rad(ang)))},${f1(cy + r * Math.sin(rad(ang)))}`;
        s += `<path d="M${p(start)}A${f1(r)} ${f1(r)} 0 ${end - start > 180 ? 1 : 0} 1 ${p(end)}" fill="none" stroke="${c}" stroke-width="${sw}"/>`;
      }
    }
    return `<g${op < 1 ? ` opacity="${op}"` : ''}>${s}</g>`;
  };
  k.glow = (cx, cy, r, color = 'goldHi', o0 = 0.8) => `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${k.rg(color, o0)}"/>`;

  // ---------- rayos ----------
  k.rays = (cx, cy, r0, r1, n, o = {}) => {
    const { c = T.gold, w = 1, wavy = true, rot = -90, a0 = 0, a1 = 360, fillS = true, amp } = o;
    const full = a1 - a0 >= 360;
    const step = full ? 360 / n : (a1 - a0) / Math.max(1, n - 1);
    const P = (r, ang) => [cx + r * Math.cos(rad(ang)), cy + r * Math.sin(rad(ang))];
    let s = '';
    for (let i = 0; i < n; i++) {
      const ang = rot + a0 + i * step;
      if (!wavy || i % 2 === 0) {
        const dl = Math.min(8, step * 0.3);
        const A = P(r0, ang - dl), B = P(r1, ang), C = P(r0, ang + dl);
        s += `<path d="${poly([A, B, C])}" fill="${fillS ? c : 'none'}" stroke="${c}" stroke-width="${w * 0.7}" stroke-linejoin="round"/>`;
      } else {
        const pts = [], N = 9, am = amp ?? Math.max(1.4, (r1 - r0) * 0.05);
        for (let j = 0; j <= N; j++) {
          const t = j / N, r = r0 + (r1 - r0) * 0.9 * t, off = Math.sin(t * Math.PI * 3) * am * (0.4 + t * 0.6);
          const q = P(r, ang), nx = -Math.sin(rad(ang)), ny = Math.cos(rad(ang));
          pts.push([q[0] + nx * off, q[1] + ny * off]);
        }
        s += k.p(smooth(pts), 'none', c, w * 1.1);
      }
    }
    return s;
  };

  // ---------- estrellas, lunas, soles ----------
  k.star4 = (cx, cy, r, o = {}) => {
    const { fill = T.goldHi, stroke = T.fg, w = 0.6, fat = 0.14, diag = false } = o;
    const c = r * fat;
    const d = `M${f1(cx)},${f1(cy - r)}Q${f1(cx + c)},${f1(cy - c)} ${f1(cx + r)},${f1(cy)}Q${f1(cx + c)},${f1(cy + c)} ${f1(cx)},${f1(cy + r)}Q${f1(cx - c)},${f1(cy + c)} ${f1(cx - r)},${f1(cy)}Q${f1(cx - c)},${f1(cy - c)} ${f1(cx)},${f1(cy - r)}Z`;
    let s = k.p(d, fill, stroke, w);
    if (diag) { const q = r * 0.5; s += k.l(cx - q, cy - q, cx + q, cy + q, 0.5, stroke) + k.l(cx + q, cy - q, cx - q, cy + q, 0.5, stroke); }
    return s;
  };
  k.starN = (cx, cy, R, r, n = 5, rot = -90, o = {}) => {
    const { fill = T.goldHi, stroke = T.fg, w = 0.8 } = o;
    const pts = [];
    for (let i = 0; i < n * 2; i++) { const rr = i % 2 ? r : R, a = rad(rot + (i * 180) / n); pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); }
    return k.p(poly(pts), fill, stroke, w);
  };
  k.sparkle = (cx, cy, r, c = T.goldHi) => k.star4(cx, cy, r, { fill: c, stroke: 'none', fat: 0.12 }) + k.l(cx - r * 1.5, cy, cx + r * 1.5, cy, 0.4, c, 'opacity=".7"') + k.l(cx, cy - r * 1.5, cx, cy + r * 1.5, 0.4, c, 'opacity=".7"');
  k.stars = (x, y, w, h, n, seed = 1, o = {}) => {
    const R = rng(seed), { c = T.goldHi, big = 3.2, small = 1.1, dots = true } = o;
    let s = '';
    for (let i = 0; i < n; i++) {
      const px = x + R() * w, py = y + R() * h, big4 = R() < 0.35;
      s += big4 ? k.star4(px, py, big * (0.6 + R() * 0.6), { fill: c, stroke: 'none', fat: 0.12 }) : (dots ? k.c(px, py, small * (0.5 + R()), c, 'none') : '');
    }
    return s;
  };
  k.crescent = (cx, cy, r, o = {}) => {
    const { rot = 0, thick = 0.62, fill = T.goldHi, stroke = T.fg, w = 1, tone = 'd2', dir = 1 } = o;
    const b = r * (1 - thick), ri = (r * r + b * b) / (2 * b);
    const d = `M0,${-r}A${f1(r)} ${f1(r)} 0 0 0 0,${r}A${f1(ri)} ${f1(ri)} 0 0 1 0,${-r}Z`;
    return `<g transform="translate(${f1(cx)} ${f1(cy)}) rotate(${rot}) scale(${dir} 1)">${k.obj(d, tone, { fill, stroke, w, col: 'goldLo' })}</g>`;
  };
  k.faceBits = (cx, cy, r, o = {}) => { // rostro frontal estilizado para soles/lunas
    const { closed = true, c = T.fg } = o;
    const ey = cy - r * 0.12, ex = r * 0.34;
    let s = '';
    for (const sx of [-1, 1]) {
      const x = cx + sx * ex;
      s += closed
        ? k.p(`M${f1(x - r * 0.2)},${f1(ey)}Q${f1(x)},${f1(ey + r * 0.2)} ${f1(x + r * 0.2)},${f1(ey)}`, 'none', c, 1) + k.l(x - r * 0.2, ey, x - r * 0.28, ey - r * 0.05, 0.7, c)
        : k.e(x, ey, r * 0.17, r * 0.09, 'none', c, 0.9) + k.c(x, ey, r * 0.05, c, 'none');
      s += k.p(`M${f1(x - r * 0.22)},${f1(ey - r * 0.2)}Q${f1(x)},${f1(ey - r * 0.3)} ${f1(x + r * 0.22)},${f1(ey - r * 0.18)}`, 'none', c, 0.8);
    }
    s += k.p(`M${f1(cx)},${f1(ey)}Q${f1(cx - r * 0.05)},${f1(cy + r * 0.2)} ${f1(cx - r * 0.1)},${f1(cy + r * 0.24)}Q${f1(cx)},${f1(cy + r * 0.28)} ${f1(cx + r * 0.1)},${f1(cy + r * 0.24)}`, 'none', c, 1);
    s += k.p(`M${f1(cx - r * 0.22)},${f1(cy + r * 0.45)}Q${f1(cx)},${f1(cy + r * 0.56)} ${f1(cx + r * 0.22)},${f1(cy + r * 0.45)}`, 'none', c, 1.1);
    s += k.l(cx - r * 0.08, cy + r * 0.44, cx + r * 0.08, cy + r * 0.44, 0.6, c);
    return s;
  };
  k.sun = (cx, cy, r, o = {}) => {
    const { face = true, rayLen = 1.9, n = 24, c = T.gold } = o;
    let s = k.glow(cx, cy, r * 2.4, 'goldHi', 0.55);
    s += k.rays(cx, cy, r * 1.08, r * rayLen, n, { c, w: 1.1 });
    s += k.rl(cx, cy, r * 1.0, r * 1.5, 6, { a: 0.9, b: 0.2, c: T.goldLo, op: 0.8 });
    s += k.c(cx, cy, r, T.goldHi, T.fg, 1.4);
    s += k.c(cx, cy, r, k.pat('d3', 'goldLo'), T.fg, 0, 'opacity=".55"');
    s += k.c(cx, cy, r * 0.88, 'none', T.fg, 0.5);
    if (face) s += k.faceBits(cx, cy, r * 0.9, { closed: false });
    return s;
  };

  // ---------- ojo ----------
  k.eye = (cx, cy, w, o = {}) => {
    const { h = w * 0.3, iris = T.gold, rays = 0, raysC = T.gold, lashes = true, lid = true, c = T.fg, pupil = T.fg, glow = false } = o;
    const x0 = cx - w / 2, x1 = cx + w / 2;
    const d = `M${f1(x0)},${f1(cy)}Q${f1(cx)},${f1(cy - h * 2)} ${f1(x1)},${f1(cy)}Q${f1(cx)},${f1(cy + h * 2)} ${f1(x0)},${f1(cy)}Z`;
    let s = '';
    if (glow) s += k.glow(cx, cy, w * 0.9, 'goldHi', 0.5);
    if (rays) s += k.rays(cx, cy, w * 0.62, w * 0.62 + rays, 28, { c: raysC, w: 0.9, rot: -90 });
    s += k.p(d, T.bone, 'none');
    const inner = k.c(cx, cy, h * 1.15, iris, c, 0.9)
      + Array.from({ length: 16 }, (_, i) => { const a = rad(i * 22.5); return k.l(cx + Math.cos(a) * h * 0.5, cy + Math.sin(a) * h * 0.5, cx + Math.cos(a) * h * 1.12, cy + Math.sin(a) * h * 1.12, 0.45, c); }).join('')
      + k.c(cx, cy, h * 0.52, pupil, 'none') + k.c(cx - h * 0.25, cy - h * 0.25, h * 0.14, T.bone, 'none')
      + k.gl(x0, cy - h * 2, w, h * 2, { n: 6, a: 0.3, b: 1.1, c: T.boneLine, op: 0.4 });
    s += k.clip(d, inner);
    s += k.p(d, 'none', c, 1.4);
    if (lid) s += k.p(`M${f1(x0 - w * 0.06)},${f1(cy + h * 0.1)}Q${f1(cx)},${f1(cy - h * 2.7)} ${f1(x1 + w * 0.06)},${f1(cy + h * 0.1)}`, 'none', c, 0.8);
    if (lashes) for (let i = 1; i < 9; i++) { const t = i / 9, x = x0 + w * t, y = cy - h * 2 * 2 * t * (1 - t) - h * 0.1, a = (t - 0.5) * 1.1; k; s += k.l(x, y, x + Math.sin(a) * h * 0.7, y - h * 0.55, 0.6, c); }
    s += k.p(`M${f1(x0 + w * 0.12)},${f1(cy + h * 1.55)}Q${f1(cx)},${f1(cy + h * 2.6)} ${f1(x1 - w * 0.12)},${f1(cy + h * 1.55)}`, 'none', c, 0.5);
    return s;
  };

  // ---------- cráneo ----------
  k.skull = (cx, cy, w, o = {}) => {
    const { rot = 0, jaw = true, fill = T.bone, line = T.boneLine, crown = false, shade = true } = o;
    const sc = w / 100;
    const cran = 'M-42,-8C-50,-54 -22,-70 0,-70C22,-70 50,-54 42,-8C40,6 31,12 25,20L25,30L-25,30L-25,20C-31,12 -40,6 -42,-8Z';
    let s = k.obj(cran, null, { fill, stroke: line, w: 2.2 / sc * 0.7 });
    if (shade) s += k.clip(cran, k.p('M-60,-70L-20,-70L-44,40L-60,40Z', k.pat('d3', 'bl'), 'none', 0, 'opacity=".6"') + k.p('M60,-70L24,-70L46,40L60,40Z', k.pat('d3', 'bl'), 'none', 0, 'opacity=".6"') + k.p('M-14,-70C-10,-62 -4,-60 0,-60', 'none', line, 1.2));
    s += k.p('M-26,-10C-30,-24 -8,-26 -6,-8C-6,6 -26,10 -26,-10Z', line, 'none') + k.p('M26,-10C30,-24 8,-26 6,-8C6,6 26,10 26,-10Z', line, 'none');
    s += k.p('M0,4L-7,19Q0,15 7,19Z', line, 'none');
    s += k.p('M-36,6C-34,14 -30,16 -27,18M36,6C34,14 30,16 27,18', 'none', line, 1.4);
    s += k.p('M-34,-34L-24,-50M-10,-62L-4,-56', 'none', line, 0.9, 'opacity=".7"');
    if (jaw) {
      s += k.p('M-24,28L-24,46Q0,56 24,46L24,28Z', fill, line, 2.2 / sc * 0.7);
      for (let i = -3; i <= 3; i++) s += k.l(i * 7, 30, i * 7, i === 0 ? 51 : (Math.abs(i) < 3 ? 50 : 47), 1.1 / sc * 0.7, line);
      s += k.p('M-24,36Q0,40 24,36', 'none', line, 1.1 / sc * 0.7);
    }
    if (crown) s += k.p('M-38,-52L-34,-76L-20,-62L-8,-82L0,-64L8,-82L20,-62L34,-76L38,-52Z', T.goldHi, T.fg, 2) + k.c(0, -70, 3, T.crimsonHi, line, 1);
    return `<g transform="translate(${f1(cx)} ${f1(cy)}) rotate(${rot}) scale(${f1(sc * 1000) / 1000})">${s}</g>`;
  };

  // ---------- huesos / esqueleto ----------
  k.bone = (x1, y1, x2, y2, w = 3) => {
    const knob = (x, y) => k.c(x, y, w * 0.78, T.bone, T.boneLine, 0.9);
    return k.l(x1, y1, x2, y2, w + 1.6, T.boneLine) + k.l(x1, y1, x2, y2, w, T.bone) + knob(x1, y1) + knob(x2, y2);
  };
  k.ribcage = (cx, cy, w, h) => {
    let s = k.l(cx, cy - h / 2, cx, cy + h / 2, 3.4, T.boneLine) + k.l(cx, cy - h / 2, cx, cy + h / 2, 1.8, T.bone);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), y = cy - h / 2 + 4 + t * (h - 10), hw = w / 2 * (0.62 + 0.38 * Math.sin(Math.PI * (0.18 + t * 0.62)) );
      for (const sx of [-1, 1]) {
        const d = `M${f1(cx)},${f1(y)}C${f1(cx + sx * hw * 0.5)},${f1(y - 5)} ${f1(cx + sx * hw)},${f1(y - 2)} ${f1(cx + sx * hw * 0.92)},${f1(y + h * 0.1)}`;
        s += k.p(d, 'none', T.boneLine, 3) + k.p(d, 'none', T.bone, 1.5);
      }
    }
    for (let i = 0; i < 7; i++) s += k.c(cx, cy - h / 2 + 2 + i * (h / 6.5), 1.4, T.bone, T.boneLine, 0.6);
    return s;
  };
  k.pelvis = (cx, cy, w) => {
    const d = `M${f1(cx - w / 2)},${f1(cy - 4)}C${f1(cx - w / 2 - 2)},${f1(cy + 6)} ${f1(cx - w / 4)},${f1(cy + 12)} ${f1(cx - 3)},${f1(cy + 10)}L${f1(cx)},${f1(cy + 14)}L${f1(cx + 3)},${f1(cy + 10)}C${f1(cx + w / 4)},${f1(cy + 12)} ${f1(cx + w / 2 + 2)},${f1(cy + 6)} ${f1(cx + w / 2)},${f1(cy - 4)}Q${f1(cx)},${f1(cy - 9)} ${f1(cx - w / 2)},${f1(cy - 4)}Z`;
    return k.obj(d, 'd3', { fill: T.bone, stroke: T.boneLine, w: 1.1, col: 'bl' }) + k.p(`M${f1(cx - 5)},${f1(cy + 1)}Q${f1(cx)},${f1(cy + 6)} ${f1(cx + 5)},${f1(cy + 1)}`, 'none', T.boneLine, 1);
  };
  // J: puntos clave del esqueleto. Dibuja todo salvo la cabeza (usa k.skull).
  k.skeleton = (J, o = {}) => {
    const { w = 3, hands = true, ribW = 30 } = o;
    let s = '';
    const [nx, ny] = J.neck, [px, py] = J.pelvis;
    // piernas y brazos detrás
    for (const side of ['l', 'r']) {
      const [hx, hy] = J[side + 'hip'] || J.pelvis, [kx, ky] = J[side + 'kn'] || [hx, hy + 20], [fx, fy] = J[side + 'ft'] || [kx, ky + 20];
      s += k.bone(hx, hy, kx, ky, w * 1.15) + k.bone(kx, ky, fx, fy, w * 0.95);
      s += k.p(`M${f1(fx - 2)},${f1(fy + 1)}l${side === 'l' ? -1 : 1} 6h${f1((J.dir || 1) * 7)}l-2-5Z`, T.bone, T.boneLine, 1);
    }
    s += k.l(nx, ny, px, py, 3.2, T.boneLine) + k.l(nx, ny, px, py, 1.8, T.bone);
    s += k.pelvis(px, py, ribW * 0.9);
    s += k.ribcage((nx + px) / 2 * 0.5 + nx * 0.5, ny + (py - ny) * 0.36, ribW, (py - ny) * 0.72);
    s += k.l(nx - ribW * 0.55, ny + 3, nx + ribW * 0.55, ny + 3, 3.4, T.boneLine) + k.l(nx - ribW * 0.55, ny + 3, nx + ribW * 0.55, ny + 3, 1.9, T.bone);
    for (const side of ['l', 'r']) {
      const sh = J[side + 'sh'] || [nx + (side === 'l' ? -1 : 1) * ribW * 0.55, ny + 3], el = J[side + 'el'], ha = J[side + 'ha'];
      if (!el) continue;
      s += k.bone(sh[0], sh[1], el[0], el[1], w) + k.bone(el[0], el[1], ha[0], ha[1], w * 0.8);
      if (hands) s += k.c(ha[0], ha[1], 2.6, T.bone, T.boneLine, 0.9) + k.pl([[ha[0], ha[1]], [ha[0] + (ha[0] - el[0]) * 0.25, ha[1] + (ha[1] - el[1]) * 0.25]], 1.2, T.boneLine);
    }
    return s;
  };

  // ---------- cabezas humanas ----------
  k.face = (cx, cy, r, o = {}) => {
    const { hair = null, beard = false, old = false, closed = false, hood = false, fill = T.fill, side = 0, lips = true, c = T.fg } = o;
    const rx = r * 0.78;
    let s = '';
    if (hair === 'long') s += k.obj(`M${f1(cx - rx - 2)},${f1(cy - r * 0.2)}C${f1(cx - rx - 6)},${f1(cy + r * 2.3)} ${f1(cx + rx + 6)},${f1(cy + r * 2.3)} ${f1(cx + rx + 2)},${f1(cy - r * 0.2)}C${f1(cx + rx)},${f1(cy - r * 1.4)} ${f1(cx - rx)},${f1(cy - r * 1.4)} ${f1(cx - rx - 2)},${f1(cy - r * 0.2)}Z`, 'd3', { fill: T.fill2, w: 1 });
    s += k.obj(`M${f1(cx - rx)},${f1(cy - r * 0.1)}C${f1(cx - rx)},${f1(cy - r * 1.05)} ${f1(cx + rx)},${f1(cy - r * 1.05)} ${f1(cx + rx)},${f1(cy - r * 0.1)}C${f1(cx + rx)},${f1(cy + r * 0.75)} ${f1(cx + rx * 0.4)},${f1(cy + r * 1.05)} ${f1(cx)},${f1(cy + r * 1.05)}C${f1(cx - rx * 0.4)},${f1(cy + r * 1.05)} ${f1(cx - rx)},${f1(cy + r * 0.75)} ${f1(cx - rx)},${f1(cy - r * 0.1)}Z`, null, { fill, w: 1 });
    s += k.clip(`M${f1(cx + rx * 0.2)},${f1(cy - r)}L${f1(cx + rx + 3)},${f1(cy - r)}L${f1(cx + rx + 3)},${f1(cy + r * 1.1)}L${f1(cx + rx * 0.15)},${f1(cy + r * 1.1)}Z`, k.p(`M${f1(cx)},${f1(cy)}m-${rx} 0`, 'none', 'none') + k.e(cx, cy + r * 0.05, rx, r * 1.02, k.pat('d3'), 'none', 0, 0, 'opacity=".55"'));
    const ey = cy - r * 0.05, ex = rx * 0.45 + side * 0;
    for (const sx of [-1, 1]) {
      const x = cx + sx * ex;
      s += closed ? k.p(`M${f1(x - r * 0.2)},${f1(ey)}Q${f1(x)},${f1(ey + r * 0.14)} ${f1(x + r * 0.2)},${f1(ey)}`, 'none', c, 0.9) : k.p(`M${f1(x - r * 0.2)},${f1(ey)}Q${f1(x)},${f1(ey - r * 0.16)} ${f1(x + r * 0.2)},${f1(ey)}`, 'none', c, 0.8) + k.c(x, ey + r * 0.02, r * 0.07, c, 'none');
      s += k.l(x - r * 0.25, ey - r * 0.28, x + r * 0.22, ey - r * 0.3, old ? 1.1 : 0.8, c);
    }
    s += k.p(`M${f1(cx)},${f1(ey + r * 0.05)}L${f1(cx - r * 0.1)},${f1(cy + r * 0.38)}L${f1(cx + r * 0.08)},${f1(cy + r * 0.4)}`, 'none', c, 0.7);
    if (old) s += k.p(`M${f1(cx - rx * 0.6)},${f1(cy + r * 0.2)}q${f1(rx * 0.1)} ${f1(r * 0.2)} ${f1(rx * 0.3)} ${f1(r * 0.25)}M${f1(cx + rx * 0.6)},${f1(cy + r * 0.2)}q${f1(-rx * 0.1)} ${f1(r * 0.2)} ${f1(-rx * 0.3)} ${f1(r * 0.25)}`, 'none', c, 0.5);
    if (beard) s += k.obj(`M${f1(cx - rx * 0.97)},${f1(cy + r * 0.1)}C${f1(cx - rx * 1.3)},${f1(cy + r * 2.0)} ${f1(cx + rx * 1.3)},${f1(cy + r * 2.0)} ${f1(cx + rx * 0.97)},${f1(cy + r * 0.1)}C${f1(cx + rx * 0.8)},${f1(cy + r * 0.35)} ${f1(cx + rx * 0.4)},${f1(cy + r * 0.46)} ${f1(cx)},${f1(cy + r * 0.5)}C${f1(cx - rx * 0.4)},${f1(cy + r * 0.46)} ${f1(cx - rx * 0.8)},${f1(cy + r * 0.35)} ${f1(cx - rx * 0.97)},${f1(cy + r * 0.1)}Z`, 'd3', { fill: T.fill2 });
    if (hair && hair !== 'long') s += k.obj(`M${f1(cx - rx - 1)},${f1(cy)}C${f1(cx - rx - 3)},${f1(cy - r * 1.4)} ${f1(cx + rx + 3)},${f1(cy - r * 1.4)} ${f1(cx + rx + 1)},${f1(cy)}C${f1(cx + rx * 0.6)},${f1(cy - r * 0.55)} ${f1(cx - rx * 0.6)},${f1(cy - r * 0.55)} ${f1(cx - rx - 1)},${f1(cy)}Z`, 'd3', { fill: T.fill2 });
    if (hair === 'long' || hair === 'long2') s += k.obj(`M${f1(cx - rx - 1)},${f1(cy)}C${f1(cx - rx - 3)},${f1(cy - r * 1.4)} ${f1(cx + rx + 3)},${f1(cy - r * 1.4)} ${f1(cx + rx + 1)},${f1(cy)}C${f1(cx + rx * 0.6)},${f1(cy - r * 0.55)} ${f1(cx - rx * 0.6)},${f1(cy - r * 0.55)} ${f1(cx - rx - 1)},${f1(cy)}Z`, 'd3', { fill: T.fill2 });
    if (lips) s += k.p(`M${f1(cx - r * 0.2)},${f1(cy + r * 0.62)}Q${f1(cx)},${f1(cy + r * 0.7)} ${f1(cx + r * 0.2)},${f1(cy + r * 0.62)}`, 'none', beard ? c : T.crimson, 1);
    return s;
  };

  // ---------- naturaleza y escenario ----------
  k.cloud = (cx, cy, w, h, o = {}) => {
    const { seed = 1, fill = T.fill, tone = 'h1', sw = 1, shade = true } = o;
    const R = rng(seed + 11), nb = Math.max(3, Math.round(w / 24)), yb = cy + h * 0.28;
    const pts = [];
    for (let i = 0; i <= nb; i++) { const t = i / nb; pts.push([cx - w / 2 + w * t, yb - h * 0.55 * Math.pow(Math.sin(Math.PI * t), 0.8) * (0.7 + R() * 0.5) - (i === 0 || i === nb ? 0 : R() * 2)]); }
    let d = `M${f1(pts[0][0])},${f1(yb)}`, inner = '';
    for (let i = 0; i < nb; i++) {
      const a = pts[i], b = pts[i + 1], ch = Math.hypot(b[0] - a[0], b[1] - a[1]), r = ch * (0.52 + R() * 0.12);
      d += `A${f1(r)} ${f1(r)} 0 0 1 ${f1(b[0])},${f1(b[1])}`;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      inner += k.p(`M${f1(a[0] + ch * 0.22)},${f1(a[1] + h * 0.16)}A${f1(r * 0.62)} ${f1(r * 0.62)} 0 0 1 ${f1(b[0] - ch * 0.2)},${f1(b[1] + h * 0.16)}`, 'none', T.fg, 0.6) + k.p(`M${f1(mx - ch * 0.1)},${f1(my + h * 0.3)}q${f1(ch * 0.1)} ${f1(-h * 0.1)} ${f1(ch * 0.2)} 0`, 'none', T.fg, 0.5);
    }
    d += `L${f1(pts[nb][0])},${f1(yb)}Q${f1(cx)},${f1(yb + h * 0.2)} ${f1(pts[0][0])},${f1(yb)}Z`;
    let s = k.obj(d, shade ? tone : null, { fill, w: sw }) + inner;
    if (shade) s += k.clip(d, k.gl(cx - w / 2, yb - h * 0.1, w, h * 0.5, { n: 6, a: 0.2, b: 1.1, c: T.fg, op: 0.7 }));
    return s;
  };
  k.cloudBand = (y, x0, x1, n, seed = 2, o = {}) => {
    const R = rng(seed); let s = ''; const w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) s += k.cloud(x0 + w * (i + 0.5) + (R() - 0.5) * 8, y + (R() - 0.5) * 8, w * (1.1 + R() * 0.5), o.h || 20 + R() * 8, { seed: seed + i, ...o });
    return s;
  };
  k.mountains = (y, x0, x1, n, seed = 1, o = {}) => {
    const { hgt = 50, fill = T.fill, tone = 'd2', base = y + 40, snow = false } = o;
    const R = rng(seed); const pts = [[x0, base]]; let x = x0; const step = (x1 - x0) / n;
    for (let i = 0; i <= n; i++) { pts.push([x, y - hgt * (0.35 + R() * 0.65) * (i % 2 ? 0.6 : 1)]); x += step; if (i < n) pts.push([x - step / 2, y - hgt * (0.1 + R() * 0.25)]); }
    pts.push([x1, base]);
    const d = poly(pts); let s = k.obj(d, tone, { fill, w: 1 });
    s += k.clip(d, pts.map((p, i) => (i > 0 && i < pts.length - 1 && i % 2 === 1 ? k.pl([[p[0], p[1]], [p[0] + 6, p[1] + hgt * 0.55]], 0.7, T.fg) + k.pl([[p[0], p[1]], [p[0] - 5, p[1] + hgt * 0.4]], 0.6, T.fg) : '')).join(''));
    if (snow) s += pts.filter((p, i) => i > 0 && i < pts.length - 1 && i % 2 === 1).map((p) => k.p(`M${f1(p[0] - 7)},${f1(p[1] + 9)}L${f1(p[0] - 2)},${f1(p[1] + 5)}L${f1(p[0] + 1)},${f1(p[1] + 9)}L${f1(p[0] + 4)},${f1(p[1] + 4)}L${f1(p[0])},${f1(p[1])}Z`, T.bone, T.fg, 0.6)).join('');
    return s;
  };
  k.water = (x, y, w, h, o = {}) => {
    const { n = 8, c = T.fg, seed = 1 } = o; const R = rng(seed); let s = '';
    for (let i = 0; i < n; i++) {
      const yy = y + (i + 0.5) * (h / n), amp = 1.2 + (i / n) * 1.8;
      let d = `M${f1(x)},${f1(yy)}`; for (let xx = x; xx < x + w; xx += 12) d += `q3,${f1(-amp)} 6,0t6,0`;
      s += k.p(d, 'none', c, f1(0.35 + (i / n) * 0.9), `transform="translate(${f1(R() * 6 - 3)} 0)"`);
    }
    return s;
  };
  k.grass = (x0, x1, y, seed = 1, o = {}) => {
    const R = rng(seed), { c = T.fg, h = 7, step = 5 } = o; let s = '';
    for (let x = x0; x < x1; x += step * (0.6 + R() * 0.8)) { const hh = h * (0.5 + R()); s += k.p(`M${f1(x)},${f1(y)}q${f1((R() - 0.5) * 3)},${f1(-hh * 0.6)} ${f1((R() - 0.5) * 5)},${f1(-hh)}`, 'none', c, 0.6); }
    return s;
  };
  k.tree = (x, y, h, o = {}) => {
    const { leaf = T.fill, tone = 'd2', seed = 3, w = h * 0.12, fruit = null } = o; const R = rng(seed);
    let s = k.obj(`M${f1(x - w)},${f1(y)}Q${f1(x - w * 0.4)},${f1(y - h * 0.4)} ${f1(x - w * 0.5)},${f1(y - h * 0.62)}L${f1(x + w * 0.5)},${f1(y - h * 0.62)}Q${f1(x + w * 0.4)},${f1(y - h * 0.4)} ${f1(x + w)},${f1(y)}Z`, 'v3', { w: 1 });
    const bumps = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; bumps.push([x + Math.cos(a) * h * 0.3 * (0.8 + R() * 0.3), y - h * 0.72 + Math.sin(a) * h * 0.26 * (0.8 + R() * 0.3)]); }
    let d = `M${f1(bumps[0][0])},${f1(bumps[0][1])}`; for (let i = 0; i < 9; i++) { const b = bumps[(i + 1) % 9]; d += `A${f1(h * 0.13)} ${f1(h * 0.13)} 0 0 1 ${f1(b[0])},${f1(b[1])}`; }
    s += k.obj(d + 'Z', tone, { fill: leaf });
    for (let i = 0; i < 6; i++) { const px = x + (R() - 0.5) * h * 0.5, py = y - h * 0.72 + (R() - 0.5) * h * 0.35; s += k.p(`M${f1(px)},${f1(py)}q4,-3 8,0`, 'none', T.fg, 0.6); if (fruit) s += k.c(px + 4, py + 4, 2.2, fruit, T.fg, 0.5); }
    return s;
  };
  k.pillar = (x, y, w, h, o = {}) => {
    const { tone = 'v2', fill = T.fill, cap = true, base = true } = o;
    let s = k.obj(`M${f1(x)},${f1(y)}L${f1(x + w)},${f1(y)}L${f1(x + w)},${f1(y + h)}L${f1(x)},${f1(y + h)}Z`, tone, { fill });
    for (let i = 1; i < 5; i++) s += k.l(x + (w * i) / 5, y, x + (w * i) / 5, y + h, 0.45, T.fg);
    if (cap) s += k.r(x - 3, y - 5, w + 6, 5, fill, T.fg, 1) + k.r(x - 1, y - 8, w + 2, 3, fill, T.fg, 0.9);
    if (base) s += k.r(x - 3, y + h, w + 6, 5, fill, T.fg, 1);
    return s;
  };
  k.hatchBg = (w, h, o = {}) => { // cielo de buril: líneas horizontales que oscurecen hacia arriba o abajo
    const { dark = 'top', a = 0.15, b = 1.7, n = 38, c = T.fg } = o;
    return k.gl(0, 0, w, h, { n, a: dark === 'top' ? b : a, b: dark === 'top' ? a : b, c, wob: 0.6 });
  };
  k.crown = (cx, cy, w, o = {}) => {
    const { fill = T.goldHi, n = 5, h = w * 0.55, jewel = T.crimsonHi } = o;
    const pts = [[cx - w / 2, cy]]; for (let i = 0; i < n; i++) { pts.push([cx - w / 2 + (w * (i + 0.5)) / n, cy - h * (i % 2 ? 0.65 : 1)]); pts.push([cx - w / 2 + (w * (i + 1)) / n, cy - h * 0.25]); }
    pts[pts.length - 1] = [cx + w / 2, cy];
    let s = k.obj(poly(pts) , 'd3', { fill, col: 'goldLo', w: 1 }) + k.r(cx - w / 2, cy, w, h * 0.22, fill, T.fg, 1);
    for (let i = 0; i < n; i++) s += k.c(cx - w / 2 + (w * (i + 0.5)) / n, cy - h * (i % 2 ? 0.65 : 1), w * 0.035, jewel, T.fg, 0.5);
    return s;
  };
  k.halo = (cx, cy, r, o = {}) => k.glow(cx, cy, r * 1.8, 'goldHi', 0.7) + k.c(cx, cy, r, 'none', T.gold, 2.2) + k.c(cx, cy, r * 0.82, 'none', T.fg, 0.6) + k.rays(cx, cy, r * 1.05, r * (o.len || 1.8), o.n || 20, { c: T.gold, w: 0.9 });
  k.rose = (cx, cy, r, o = {}) => {
    const { c = T.crimson, hi = T.crimsonHi } = o;
    let s = k.c(cx, cy, r, c, T.fg, 0.9);
    for (let i = 0; i < 5; i++) { const a = rad(-90 + i * 72); s += k.c(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.46, hi, T.fg, 0.7); }
    s += k.c(cx, cy, r * 0.56, c, T.fg, 0.7) + k.p(`M${f1(cx - r * 0.3)},${f1(cy + r * 0.05)}A${f1(r * 0.3)} ${f1(r * 0.3)} 0 1 1 ${f1(cx + r * 0.1)},${f1(cy + r * 0.3)}A${f1(r * 0.18)} ${f1(r * 0.18)} 0 1 1 ${f1(cx - r * 0.1)},${f1(cy - r * 0.1)}`, 'none', T.fg, 0.7);
    return s;
  };
  k.leaf = (x, y, len, ang, o = {}) => {
    const { fill = T.fill, w = len * 0.34, tone = 'd3' } = o;
    return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${ang})">${k.obj(`M0,0C${f1(len * 0.3)},${f1(-w)} ${f1(len * 0.8)},${f1(-w * 0.8)} ${f1(len)},0C${f1(len * 0.8)},${f1(w * 0.8)} ${f1(len * 0.3)},${f1(w)} 0,0Z`, tone, { fill, w: 0.8 })}${k.l(0, 0, len * 0.9, 0, 0.5)}</g>`;
  };
  k.vine = (pts, o = {}) => {
    const { leaf = 6, every = 9, c = T.fg, fill = T.fill, w = 0.9, flip = 1 } = o;
    let s = k.sm(pts, w, c);
    // hojas alternas a lo largo
    const path = pts; let acc = 0, side = 1;
    for (let i = 0; i < path.length - 1; i++) {
      const [x0, y0] = path[i], [x1, y1] = path[i + 1], L = Math.hypot(x1 - x0, y1 - y0), a = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
      acc += L; if (acc >= every) { acc = 0; side *= -1; s += k.leaf((x0 + x1) / 2, (y0 + y1) / 2, leaf, a + side * 55 * flip, { fill, tone: 'd3' }); }
    }
    return s;
  };
  k.chain = (x1, y1, x2, y2, o = {}) => {
    const { n = 8, w = 5, c = T.fg } = o;
    const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI; let s = '';
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t, L = Math.hypot(x2 - x1, y2 - y1) / n; s += i % 2 ? k.e(x, y, L * 0.62, w * 0.26, 'none', c, 1.1, ang) : k.e(x, y, L * 0.62, w * 0.5, 'none', c, 1, ang); }
    return s;
  };
  k.snake = (pts, o = {}) => {
    const { w = 5, fill = T.fill2, c = T.fg, head = true } = o;
    let s = k.sm(pts, w + 2.2, c) + k.sm(pts, w, fill) + k.sm(pts, w * 0.55, k.pat('d3'), 'opacity=".7"');
    s += k.sm(pts, w * 0.9, c, `stroke-dasharray="0.8 3.4" opacity=".8"`);
    if (head) {
      const [x, y] = pts[pts.length - 1], [px, py] = pts[pts.length - 2], a = (Math.atan2(y - py, x - px) * 180) / Math.PI;
      s += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${a})">${k.p(`M-2,${-w * 0.7}C${w * 0.6},${-w * 1.1} ${w * 1.8},${-w * 0.4} ${w * 2},0C${w * 1.8},${w * 0.4} ${w * 0.6},${w * 1.1} -2,${w * 0.7}Z`, fill, c, 1.1)}${k.c(w * 0.7, -w * 0.3, 0.9, c, 'none')}${k.p(`M${w * 2},0l${w * 0.7},-1.2M${w * 2},0l${w * 0.7},1.2`, 'none', T.crimson, 0.8)}</g>`;
    }
    return s;
  };
  k.candle = (x, y, h, o = {}) => {
    const { w = 7, lit = true } = o;
    let s = lit ? k.glow(x, y - h - 6, 20, 'goldHi', 0.7) : '';
    s += k.obj(`M${f1(x - w / 2)},${f1(y)}L${f1(x - w / 2)},${f1(y - h)}L${f1(x + w / 2)},${f1(y - h)}L${f1(x + w / 2)},${f1(y)}Z`, 'v2', { fill: T.bone, w: 1 });
    s += k.p(`M${f1(x - w / 2)},${f1(y - h)}q${f1(w * 0.2)},${f1(h * 0.25)} ${f1(w * 0.3)},${f1(h * 0.1)}`, T.bone, T.fg, 0.7) + k.l(x, y - h, x, y - h - 3, 0.9);
    if (lit) s += k.p(`M${f1(x)},${f1(y - h - 15)}C${f1(x + 5)},${f1(y - h - 8)} ${f1(x + 4)},${f1(y - h - 3)} ${f1(x)},${f1(y - h - 3)}C${f1(x - 4)},${f1(y - h - 3)} ${f1(x - 5)},${f1(y - h - 8)} ${f1(x)},${f1(y - h - 15)}Z`, T.goldHi, T.fg, 0.8) + k.p(`M${f1(x)},${f1(y - h - 9)}q2,3 0,5q-2,-2 0,-5Z`, T.crimsonHi, 'none');
    return s;
  };
  k.cup = (x, y, s = 1, o = {}) => {
    const { fill = T.goldHi } = o;
    return k.at(x, y, s, 0, k.obj('M-9,-14L9,-14C9,-3 4,0 1.5,3L1.5,9L6,12L-6,12L-1.5,9L-1.5,3C-4,0 -9,-3 -9,-14Z', 'd3', { fill, col: 'goldLo', w: 1 }) + k.p('M-9,-14Q0,-11 9,-14', 'none', T.fg, 0.7));
  };
  k.sword = (x, y, len, o = {}) => { // vertical, punta arriba, empuñadura en y
    const { rot = 0, fill = T.fill2 } = o;
    return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot})">${k.obj(`M-2.2,0L-2.2,${-len}L0,${-len - 8}L2.2,${-len}L2.2,0Z`, 'v3', { fill, w: 0.9 })}${k.l(0, -2, 0, -len, 0.4)}${k.p('M-9,0Q0,-4 9,0L9,2Q0,-2 -9,2Z', T.goldHi, T.fg, 0.9)}${k.l(0, 2, 0, 12, 3, T.fg)}${k.c(0, 14, 2.5, T.goldHi, T.fg, 0.8)}</g>`;
  };
  k.wand = (x1, y1, x2, y2) => k.l(x1, y1, x2, y2, 3.4, T.fg) + k.l(x1, y1, x2, y2, 1.8, T.goldHi) + k.c(x2, y2, 2.2, T.goldHi, T.fg, 0.8) + k.c(x1, y1, 2.2, T.goldHi, T.fg, 0.8);
  k.coin = (x, y, r) => k.c(x, y, r, T.goldHi, T.fg, 1) + k.c(x, y, r * 0.72, 'none', T.fg, 0.6) + k.starN(x, y, r * 0.5, r * 0.2, 5, -90, { fill: T.goldLo, stroke: 'none' });
  k.lemniscate = (cx, cy, w, c = T.fg, sw = 1.6) => k.p(`M${cx},${cy}C${cx + w * 0.3},${cy - w * 0.34} ${cx + w * 0.62},${cy - w * 0.28} ${cx + w * 0.5},${cy}C${cx + w * 0.62},${cy + w * 0.28} ${cx + w * 0.3},${cy + w * 0.34} ${cx},${cy}C${cx - w * 0.3},${cy - w * 0.34} ${cx - w * 0.62},${cy - w * 0.28} ${cx - w * 0.5},${cy}C${cx - w * 0.62},${cy + w * 0.28} ${cx - w * 0.3},${cy + w * 0.34} ${cx},${cy}Z`, 'none', c, sw);
  k.wing = (x, y, len, o = {}) => { // ala hacia la derecha, base en (x,y); usar mirror para la otra
    const { rot = 0, rows = 3, fill = T.fill, tone = 'd2', sc = 1 } = o;
    let s = '';
    for (let r = rows - 1; r >= 0; r--) {
      const n = 5 + (rows - r), wdt = len * (0.13 + 0.03 * r);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), a = -64 + t * 94 + r * 5, l = len * (0.5 + 0.5 * t) * (1 - r * 0.2);
        const ex = Math.cos(rad(a)) * l, ey = Math.sin(rad(a)) * l - r * len * 0.04;
        const nx = -Math.sin(rad(a)) * wdt, ny = Math.cos(rad(a)) * wdt;
        s += k.obj(`M0,${f1(-r * 2)}Q${f1(ex * 0.5 + nx)},${f1(ey * 0.5 + ny)} ${f1(ex)},${f1(ey)}Q${f1(ex * 0.5 - nx * 0.8)},${f1(ey * 0.5 - ny * 0.8)} 0,${f1(-r * 2)}Z`, i % 2 ? tone : null, { fill, w: 0.8 }) + k.l(0, -r * 2, ex * 0.92, ey * 0.92, 0.4);
      }
    }
    return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot}) scale(${sc})">${s}</g>`;
  };
  // caballo (de perfil mirando a la derecha). Origen: pezuñas en (0,0), ancho ~110, alto ~100.
  k.horse = (x, y, s = 1, o = {}) => {
    const { flip = false, fill = T.fill, tone = 'd2', col = 'fg', skel = false, step = 0 } = o;
    const body = 'M-50,-52C-48,-68 -22,-70 0,-66C14,-64 24,-68 32,-74C40,-92 46,-108 56,-116L62,-119L72,-112C86,-98 94,-86 96,-80C98,-74 94,-70 88,-72C80,-74 74,-82 70,-88C64,-80 58,-72 54,-62C54,-50 50,-40 44,-34C24,-24 -10,-24 -32,-30C-48,-32 -58,-42 -50,-52Z';
    const fl = step ? 'M40,-36L52,-22L56,-8L64,-6' : 'M40,-36L46,-18L42,-2';
    const fl2 = 'M30,-32L28,-16L30,-2';
    const hl = 'M-40,-36L-32,-18L-40,-2';
    const hl2 = step ? 'M-30,-34L-46,-20L-60,-8' : 'M-30,-34L-20,-18L-24,-2';
    const leg = (d, w = 8.4) => k.p(d, 'none', T.fg, w + 2) + k.p(d, 'none', fill, w) + k.p(d, 'none', k.pat('v3', col), w, 'opacity=".55"');
    let g = leg(fl2) + leg(hl2);
    g += k.p('M-50,-52C-66,-50 -78,-34 -72,-12C-70,-4 -66,-2 -63,-10C-66,-26 -60,-38 -46,-46', fill, T.fg, 1.1) + k.sm([[-52, -50], [-68, -36], [-70, -16], [-66, -8]], 0.6, T.fg) + k.sm([[-50, -48], [-62, -30], [-64, -14]], 0.6, T.fg);
    g += k.obj(body, tone, { fill, col }) + leg(fl) + leg(hl);
    g += k.p('M56,-116C44,-110 36,-94 32,-76C40,-84 46,-94 56,-116', k.pat('d3'), T.fg, 0.8);
    for (let i = 0; i < 7; i++) g += k.p(`M${56 - i * 3.6},${-115 + i * 6}q${-9 - i},${3} ${-11 - i},${13 + i}`, 'none', T.fg, 0.7);
    g += k.c(71, -103, 1.5, T.fg, 'none') + k.p('M93,-80q-2,3 -6,2', 'none', T.fg, 0.7) + k.p('M62,-118l1,-10l6,8', fill, T.fg, 0.9) + k.p('M74,-98C80,-92 84,-88 88,-84', 'none', T.fg, 0.6);
    g += k.p('M16,-62C20,-48 18,-36 10,-30M-14,-60C-12,-48 -14,-40 -22,-34', 'none', T.fg, 0.5);
    if (skel) for (let i = 0; i < 6; i++) g += k.p(`M${-26 + i * 9},-64q${3},${14} ${-3},${28}`, 'none', T.bone, 1.3, 'opacity=".9"');
    return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${flip ? -s : s} ${s})">${g}</g>`;
  };
  return k;
}

// ---------- marco de carta y adornos ----------
export function tornPath(w, h, seed = 1, amp = 3, step = 9, m = 3) {
  const R = rng(seed), pts = [];
  const j = () => (R() - 0.5) * 2 * amp * (R() < 0.15 ? 2 : 1);
  for (let x = m; x < w - m; x += step * (0.6 + R() * 0.8)) pts.push([x, m + Math.abs(j())]);
  for (let y = m; y < h - m; y += step * (0.6 + R() * 0.8)) pts.push([w - m - Math.abs(j()), y]);
  for (let x = w - m; x > m; x -= step * (0.6 + R() * 0.8)) pts.push([x, h - m - Math.abs(j())]);
  for (let y = h - m; y > m; y -= step * (0.6 + R() * 0.8)) pts.push([m + Math.abs(j()), y]);
  return poly(pts);
}

export const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];

// Fondo de papel: pergamino envejecido o negro. Devuelve {bg, shape}
export function paperBg(k, w, h, o = {}) {
  const { seed = 5, torn = true, amp = 3, m = 3 } = o;
  const T = k.T, shape = torn ? tornPath(w, h, seed, amp, 9, m) : `M${m},${m}H${w - m}V${h - m}H${m}Z`;
  const gid = uid('pg'), f1id = uid('pf'), f2id = uid('pn');
  k.defs.push(`<radialGradient id="${gid}" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="${k.variant === 'noir' ? '#17120f' : '#efe0b6'}"/><stop offset=".7" stop-color="${T.paper}"/><stop offset="1" stop-color="${T.paper2}"/></radialGradient>`);
  k.defs.push(`<filter id="${f1id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".011 .017" numOctaves="3" seed="${seed}"/><feColorMatrix type="matrix" values="0 0 0 0 ${k.variant === 'noir' ? '.28' : '.42'}  0 0 0 0 ${k.variant === 'noir' ? '.2' : '.28'}  0 0 0 0 ${k.variant === 'noir' ? '.12' : '.1'}  1.15 0 0 0 ${k.variant === 'noir' ? '-.5' : '-.38'}"/></filter>`);
  k.defs.push(`<filter id="${f2id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="${seed + 3}"/><feColorMatrix type="matrix" values="0 0 0 0 ${k.variant === 'noir' ? '.9' : '.2'}  0 0 0 0 ${k.variant === 'noir' ? '.85' : '.13'}  0 0 0 0 ${k.variant === 'noir' ? '.7' : '.05'}  0 0 0 ${k.variant === 'noir' ? '.5' : '.7'} ${k.variant === 'noir' ? '-.22' : '-.32'}"/></filter>`);
  const cid = k.clipId(shape);
  const bg = `<g clip-path="url(#${cid})"><rect width="${w}" height="${h}" fill="url(#${gid})"/><rect width="${w}" height="${h}" filter="url(#${f1id})" opacity="${k.variant === 'noir' ? 0.55 : 0.8}"/><rect width="${w}" height="${h}" filter="url(#${f2id})" opacity=".55"/><path d="${shape}" fill="none" stroke="${k.variant === 'noir' ? '#3a2e1e' : T.paper3}" stroke-width="${k.variant === 'noir' ? 5 : 11}" opacity="${k.variant === 'noir' ? 0.8 : 0.45}"/><path d="${shape}" fill="none" stroke="${k.variant === 'noir' ? '#000' : '#4a3720'}" stroke-width="3" opacity=".5"/></g><path d="${shape}" fill="none" stroke="${k.variant === 'noir' ? '#4d3d27' : '#3a2c1a'}" stroke-width=".8" opacity=".9"/>`;
  return { bg, shape, clipId: cid };
}

export function medallion(k, cx, cy, r, label, o = {}) {
  const T = k.T, { size } = o;
  let s = k.glow(cx, cy, r * 1.9, 'goldHi', 0.35) + k.c(cx, cy, r, T.fill, T.fg, 1.8) + k.c(cx, cy, r * 0.86, 'none', T.gold, 1.4) + k.c(cx, cy, r * 0.76, 'none', T.fg, 0.6);
  for (let i = 0; i < 16; i++) { const a = rad(i * 22.5); s += k.l(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cx + Math.cos(a) * (r + 3.2), cy + Math.sin(a) * (r + 3.2), 1, T.gold); }
  let fs = size || (label.length > 4 ? r * 0.58 : label.length > 2 ? r * 0.72 : r * 0.9);
  const mls = label.length > 3 ? 0 : 1, Rin = r * 0.76 - 1.6;
  // el texto (caja de mayúsculas ≈ .73·fs de alto) debe caber dentro del aro interior, aunque la fuente sea ancha
  while (fs > 5 && Math.hypot(tw(label, fs, mls) / 2, fs * 0.37) > Rin) fs -= 0.25;
  s += k.text(cx, cy + fs * 0.34, label, f1(fs), { c: T.fg, w: 700, ls: mls });
  return s;
}

export function cartouche(k, cx, cy, w, h, label, o = {}) {
  const T = k.T, x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, nt = h * 0.32;
  const body = `M${f1(x0 + 16)},${f1(y0)}L${f1(x1 - 16)},${f1(y0)}L${f1(x1)},${f1(y0)}L${f1(x1 - 10)},${f1(cy)}L${f1(x1)},${f1(y1)}L${f1(x1 - 16)},${f1(y1)}L${f1(x0 + 16)},${f1(y1)}L${f1(x0)},${f1(y1)}L${f1(x0 + 10)},${f1(cy)}L${f1(x0)},${f1(y0)}Z`;
  let s = k.p(body, T.fill, T.fg, 1.8) + k.p(`M${f1(x0 + 16)},${f1(y0 + 3)}L${f1(x1 - 16)},${f1(y0 + 3)}M${f1(x0 + 16)},${f1(y1 - 3)}L${f1(x1 - 16)},${f1(y1 - 3)}`, 'none', T.gold, 1.1);
  s += k.p(`M${f1(x0 + 16)},${f1(y0)}L${f1(x0 + 16)},${f1(y1)}M${f1(x1 - 16)},${f1(y0)}L${f1(x1 - 16)},${f1(y1)}`, 'none', T.fg, 0.7);
  s += k.p(`M${f1(x0 + 3)},${f1(y0 + 2)}L${f1(x0 + 16)},${f1(y0 + 2)}L${f1(x0 + 16)},${f1(y1 - 2)}L${f1(x0 + 3)},${f1(y1 - 2)}L${f1(x0 + 10)},${f1(cy)}Z`, k.pat('d3'), 'none', 0, 'opacity=".5"');
  s += k.p(`M${f1(x1 - 3)},${f1(y0 + 2)}L${f1(x1 - 16)},${f1(y0 + 2)}L${f1(x1 - 16)},${f1(y1 - 2)}L${f1(x1 - 3)},${f1(y1 - 2)}L${f1(x1 - 10)},${f1(cy)}Z`, k.pat('d3'), 'none', 0, 'opacity=".5"');
  const avail = w - 52 - 2, ft = fit(label, avail, o.size || 17, { ls: 1.2, min: 0.62 }), fs = ft.size;
  s += k.text(cx, cy + fs * 0.34, label, f1(fs), { c: T.fg, w: 700, ls: ft.ls, tl: ft.tl });
  return s;
}

// Esquina ornamental (esquina sup-izq en (0,0), crece hacia +x +y)
export function cornerOrnament(k, size = 22) {
  const T = k.T, s = size;
  return k.sm([[0, s], [s * 0.15, s * 0.35], [s * 0.45, s * 0.12], [s, 0]], 1.1, T.fg)
    + k.leaf(s * 0.22, s * 0.5, s * 0.34, -60, { fill: T.fill }) + k.leaf(s * 0.5, s * 0.2, s * 0.34, 20, { fill: T.fill })
    + k.c(s * 0.1, s * 0.1, 2.6, T.goldHi, T.fg, 0.8) + k.c(0, s, 1.4, T.gold, 'none') + k.c(s, 0, 1.4, T.gold, 'none');
}

export function foilLayer(w, h, shapeD, o = {}) {
  const gid = uid('fo'), cid = uid('fc'), fid = uid('fs');
  const { stroke = true } = o;
  return `<defs><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w * 0.9}" y2="${h * 0.5}"><stop offset="0" stop-color="#ffe9a0" stop-opacity="0"/><stop offset=".2" stop-color="#ffd36a" stop-opacity=".65"/><stop offset=".38" stop-color="#7ef0ff" stop-opacity=".55"/><stop offset=".55" stop-color="#ff7fd8" stop-opacity=".55"/><stop offset=".72" stop-color="#ffe08a" stop-opacity=".6"/><stop offset="1" stop-color="#ffe9a0" stop-opacity="0"/></linearGradient><linearGradient id="${fid}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff6d6" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="${cid}"><path d="${shapeD}"/></clipPath></defs>`
    + `<style>.foil .foil-iris{animation:tbcFoilIris 6s ease-in-out infinite alternate}.foil .foil-sheen{animation:tbcFoilSheen 3.6s linear infinite}@keyframes tbcFoilIris{from{transform:translate(-${f1(w * 0.35)}px,-${f1(h * 0.2)}px)}to{transform:translate(${f1(w * 0.35)}px,${f1(h * 0.2)}px)}}@keyframes tbcFoilSheen{from{transform:translateX(-${w * 1.4}px)}to{transform:translateX(${w * 1.4}px)}}@media (prefers-reduced-motion:reduce){.foil .foil-iris,.foil .foil-sheen{animation:none}}</style>`
    + `<g class="foil" clip-path="url(#${cid})" style="pointer-events:none"><g style="mix-blend-mode:color-dodge" opacity=".75"><rect class="foil-iris" x="${-w * 0.5}" y="${-h * 0.3}" width="${w * 2}" height="${h * 1.6}" fill="url(#${gid})"/></g><g style="mix-blend-mode:overlay"><rect class="foil-sheen" x="${-w * 0.2}" y="0" width="${w * 0.4}" height="${h}" fill="url(#${fid})" transform="skewX(-18)"/></g></g>`;
}
