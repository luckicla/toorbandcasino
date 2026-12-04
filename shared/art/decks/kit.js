// Toorband Casino — kit común de las barajas (skins). Sin dependencias externas; funciona en navegador y Node.
// Cada carta se dibuja con un «contexto» (makeCtx): ids únicos por instancia, defs, CSS animado propio
// (con prefers-reduced-motion) y helpers de degradados/patrones/filtros.
import { fit } from '../textfit.js';
import { uid, f1, rad, rng, hash, smooth, poly } from '../core.js';
export { uid, f1, rad, rng, hash, smooth, poly };

// hueco del índice de esquina (centrado en x=24): a ambos lados queda margen respecto al borde/marco
export const IDX_W = 25;
export const W = 250, H = 350;
export const CARD_D = 'M12,3H238A9,9 0 0 1 247,12V338A9,9 0 0 1 238,347H12A9,9 0 0 1 3,338V12A9,9 0 0 1 12,3Z';
export const RED = (s) => s === 'H' || s === 'D';
export const SUIT_NAME = { S: 'picas', H: 'corazones', D: 'diamantes', C: 'tréboles' };
export const RANK_NAME = { A: 'As', J: 'Jota', Q: 'Reina', K: 'Rey' };
export const SUIT_KEY = { S: 'spade', H: 'heart', D: 'diamond', C: 'club' };
export const FONT_SERIF = "'Cinzel','Trajan Pro',Georgia,'Times New Roman',serif";
export const FONT_SANS = "'Helvetica Neue',Helvetica,Arial,'DejaVu Sans',sans-serif";
export const FONT_MONO = "'Courier New',Courier,'DejaVu Sans Mono',monospace";

// Siluetas de los palos, centradas, caja ≈ ±50
export const SHAPE = {
  heart: 'M0,40C-62,-4 -46,-42 -22,-42C-10,-42 0,-32 0,-21C0,-32 10,-42 22,-42C46,-42 62,-4 0,40Z',
  diamond: 'M0,-50Q8,-22 36,0Q8,22 0,50Q-8,22 -36,0Q-8,-22 0,-50Z',
  spade: 'M0,-46C-10,-26 -50,-10 -44,16C-40,34 -14,34 -6,19C-8,33 -10,41 -19,47L19,47C10,41 8,33 6,19C14,34 40,34 44,16C50,-10 10,-26 0,-46Z',
  club: 'M0,-46A18,18 0 1 1 11,-14A18,18 0 1 1 30,17A18,18 0 0 1 8,13C8,32 10,40 18,47L-18,47C-10,40 -8,32 -8,13A18,18 0 0 1 -30,17A18,18 0 1 1 -11,-14A18,18 0 1 1 0,-46Z',
};
export const shapeOf = (s) => SHAPE[SUIT_KEY[s]];
// Rombo de rombos geométrico (decos/minimal): polígonos de cada palo, rectos
export const FLAT = {
  heart: [[0, 44], [-46, -4], [-46, -26], [-30, -42], [-12, -42], [0, -28], [12, -42], [30, -42], [46, -26], [46, -4]],
  diamond: [[0, -50], [34, 0], [0, 50], [-34, 0]],
  spade: [[0, -48], [44, 8], [44, 24], [28, 36], [10, 30], [14, 48], [-14, 48], [-10, 30], [-28, 36], [-44, 24], [-44, 8]],
  club: [[-14, -46], [14, -46], [14, -22], [44, -22], [44, 8], [14, 8], [14, 22], [22, 48], [-22, 48], [-14, 22], [-14, 8], [-44, 8], [-44, -22], [-14, -22]],
};

// Disposición de pips 2–10 (como en cards.js)
export const LAYOUT = (() => {
  const L = 76, C = 125, R = 174, t = 76, b = 274, m = 175;
  const four = [t, t + (b - t) * 0.31, b - (b - t) * 0.31, b];
  return {
    '2': [[C, t], [C, b]], '3': [[C, t], [C, m], [C, b]],
    '4': [[L, t], [R, t], [L, b], [R, b]], '5': [[L, t], [R, t], [C, m], [L, b], [R, b]],
    '6': [[L, t], [R, t], [L, m], [R, m], [L, b], [R, b]],
    '7': [[L, t], [R, t], [C, (t + m) / 2], [L, m], [R, m], [L, b], [R, b]],
    '8': [[L, t], [R, t], [C, (t + m) / 2], [L, m], [R, m], [C, (m + b) / 2], [L, b], [R, b]],
    '9': [...four.flatMap((y) => [[L, y], [R, y]]), [C, m]],
    '10': [...four.flatMap((y) => [[L, y], [R, y]]), [C, (t + four[1]) / 2], [C, (b + four[2]) / 2]],
  };
})();

// ---------- primitivas SVG ----------
const q = (v) => (typeof v === 'number' ? f1(v) : v);
export const path = (d, fill = 'none', stroke = 'none', sw = 1, ex = '') =>
  `<path d="${d}" fill="${fill}"${stroke !== 'none' ? ` stroke="${stroke}" stroke-width="${q(sw)}" stroke-linecap="round" stroke-linejoin="round"` : ''}${ex ? ' ' + ex : ''}/>`;
export const circ = (cx, cy, r, fill = 'none', stroke = 'none', sw = 1, ex = '') =>
  `<circle cx="${q(cx)}" cy="${q(cy)}" r="${q(r)}" fill="${fill}"${stroke !== 'none' ? ` stroke="${stroke}" stroke-width="${q(sw)}"` : ''}${ex ? ' ' + ex : ''}/>`;
export const ell = (cx, cy, rx, ry, fill = 'none', stroke = 'none', sw = 1, ex = '') =>
  `<ellipse cx="${q(cx)}" cy="${q(cy)}" rx="${q(rx)}" ry="${q(ry)}" fill="${fill}"${stroke !== 'none' ? ` stroke="${stroke}" stroke-width="${q(sw)}"` : ''}${ex ? ' ' + ex : ''}/>`;
export const rect = (x, y, w, h, fill = 'none', stroke = 'none', sw = 1, ex = '') =>
  `<rect x="${q(x)}" y="${q(y)}" width="${q(w)}" height="${q(h)}" fill="${fill}"${stroke !== 'none' ? ` stroke="${stroke}" stroke-width="${q(sw)}"` : ''}${ex ? ' ' + ex : ''}/>`;
export const line = (x1, y1, x2, y2, stroke, sw = 1, ex = '') =>
  `<path d="M${q(x1)},${q(y1)}L${q(x2)},${q(y2)}" fill="none" stroke="${stroke}" stroke-width="${q(sw)}" stroke-linecap="round"${ex ? ' ' + ex : ''}/>`;
export const polyg = (pts, fill = 'none', stroke = 'none', sw = 1, ex = '') => path(poly(pts), fill, stroke, sw, ex);
export const grp = (inner, tr = '', ex = '') => `<g${tr ? ` transform="${tr}"` : ''}${ex ? ' ' + ex : ''}>${inner}</g>`;
export const at = (x, y, inner, sc = 1, rot = 0) => `<g transform="translate(${q(x)} ${q(y)})${rot ? ` rotate(${q(rot)})` : ''}${sc !== 1 ? ` scale(${sc})` : ''}">${inner}</g>`;
export const text = (x, y, str, size, fill, o = {}) => {
  const { font = FONT_SERIF, w = 700, anchor = 'middle', haloW = 3, halo, ex = '' } = o;
  let ls = o.ls || 0, tl = 0;
  // ancho máximo del texto (hueco interior): los índices de esquina (10, Q, K…) llevan uno por defecto
  const maxW = o.maxW ?? (anchor === 'middle' && +x === 24 && /^(10|[AJQK])$/.test(str) ? IDX_W - (halo ? haloW / 2 : 0) : 0);
  if (maxW) { const ft = fit(str, maxW, size, { ls, min: o.minK ?? 0.78 }); size = ft.size; ls = ft.ls; tl = ft.tl; }
  return `<text x="${q(x)}" y="${q(y)}" font-family="${font}" font-size="${q(size)}" font-weight="${w}" text-anchor="${anchor}" letter-spacing="${ls}"${tl ? ` textLength="${q(tl)}" lengthAdjust="spacingAndGlyphs"` : ''} fill="${fill}"${halo ? ` stroke="${halo}" stroke-width="${haloW}" stroke-linejoin="round" paint-order="stroke"` : ''}${ex ? ' ' + ex : ''}>${str}</text>`;
};
export const stars = (n, cx, cy, ro, ri, rot = -90) => {
  const pts = [];
  for (let i = 0; i < n * 2; i++) { const a = rad(rot + (i * 180) / n), r = i % 2 ? ri : ro; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return poly(pts);
};
export const star4 = (cx, cy, r, k = 0.28) => `M${q(cx)},${q(cy - r)}Q${q(cx + r * k)},${q(cy - r * k)} ${q(cx + r)},${q(cy)}Q${q(cx + r * k)},${q(cy + r * k)} ${q(cx)},${q(cy + r)}Q${q(cx - r * k)},${q(cy + r * k)} ${q(cx - r)},${q(cy)}Q${q(cx - r * k)},${q(cy - r * k)} ${q(cx)},${q(cy - r)}Z`;
export const ring = (cx, cy, n, r, fn) => { let s = ''; for (let i = 0; i < n; i++) { const a = (i * 360) / n; s += fn(cx + Math.cos(rad(a - 90)) * r, cy + Math.sin(rad(a - 90)) * r, a, i); } return s; };
export const suitCol = (c, s) => (RED(s) ? c.pal.red : c.pal.blk);

// ---------- contexto por carta ----------
export function makeCtx(pal, exotic = false, seed = 1) {
  const pre = uid('d');
  const defs = [], css = [], motion = [];
  let n = 0;
  const nid = (p = 'i') => `${pre}${p}${(n++).toString(36)}`;
  const c = { pal, x: !!exotic, pre, defs, css, rnd: rng(seed), nid };
  const stopsStr = (stops) => stops.map(([o, col, op = 1]) => `<stop offset="${o}" stop-color="${col}"${op !== 1 ? ` stop-opacity="${op}"` : ''}/>`).join('');
  c.lg = (stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1, extra = '') => { const id = nid('l'); defs.push(`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${extra}>${stopsStr(stops)}</linearGradient>`); return `url(#${id})`; };
  c.lgu = (stops, x1, y1, x2, y2) => c.lg(stops, x1, y1, x2, y2, ' gradientUnits="userSpaceOnUse"');
  c.rg = (stops, cx = 0.5, cy = 0.5, r = 0.5) => { const id = nid('r'); defs.push(`<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stopsStr(stops)}</radialGradient>`); return `url(#${id})`; };
  c.rgu = (stops, cx, cy, r) => { const id = nid('r'); defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stopsStr(stops)}</radialGradient>`); return `url(#${id})`; };
  c.pat = (w, h, inner, tr = '') => { const id = nid('p'); defs.push(`<pattern id="${id}" patternUnits="userSpaceOnUse" width="${w}" height="${h}"${tr ? ` patternTransform="${tr}"` : ''}>${inner}</pattern>`); return `url(#${id})`; };
  c.clipPath = (d) => { const id = nid('c'); defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`); return id; };
  c.clipRect = (x, y, w, h, rx = 0) => { const id = nid('c'); defs.push(`<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''}/></clipPath>`); return id; };
  c.clip = (d, inner) => `<g clip-path="url(#${c.clipPath(d)})">${inner}</g>`;
  c.blur = (std = 2) => { const id = nid('f'); defs.push(`<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${std}"/></filter>`); return id; };
  c.filter = (inner, attrs = 'x="-20%" y="-20%" width="140%" height="140%"') => { const id = nid('f'); defs.push(`<filter id="${id}" ${attrs}>${inner}</filter>`); return id; };
  c.cardClip = c.clipPath(CARD_D);
  c.glow = (cx, cy, r, color, op = 0.6) => `<circle cx="${q(cx)}" cy="${q(cy)}" r="${q(r)}" fill="${c.rg([[0, color, op], [0.5, color, op * 0.4], [1, color, 0]])}"/>`;
  // Papel con ruido (grano) — feTurbulence sin recursos externos
  c.grain = (w = H, h = H, op = 0.25, freq = 0.8, col = '0 0 0') => {
    const [r, g, b] = col.split(' ');
    const f = c.filter(`<feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${(seed % 90) + 2}"/><feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  0 0 0 1.4 -.5"/>`, 'x="0" y="0" width="100%" height="100%"');
    return `<rect width="${W}" height="${H}" filter="url(#${f})" opacity="${op}"/>`;
  };
  // Animación CSS con nombre único; devuelve la clase. Sin movimiento si prefers-reduced-motion.
  c.anim = (frames, { dur = 3, ease = 'ease-in-out', iter = 'infinite', delay = 0, dir = 'alternate', box = true } = {}) => {
    const name = nid('k'), cls = nid('a');
    css.push(`@keyframes ${name}{${frames}}`);
    css.push(`.${cls}{animation:${name} ${dur}s ${ease} ${delay}s ${iter} ${dir};${box ? 'transform-box:fill-box;transform-origin:center;' : ''}}`);
    motion.push(cls);
    return cls;
  };
  c.styleString = () => (css.length ? `<style>${css.join('')}@media (prefers-reduced-motion:reduce){${motion.map((m) => '.' + m).join(',')}{animation:none!important}}</style>` : '');
  return c;
}

// ---------- efectos animados (exóticas) ----------
export const fx = {
  // brillo diagonal que cruza la carta
  sheen(c, { color = '#fff', op = 0.5, w = 56, dur = 3.6, delay = 0, blend = '' } = {}) {
    const cls = c.anim('from{opacity:1;transform:translateX(-170px) skewX(-18deg)}60%,to{opacity:1;transform:translateX(300px) skewX(-18deg)}', { dur, delay, ease: 'ease-in-out', dir: 'normal', box: false });
    const g = c.lg([[0, color, 0], [0.5, color, op], [1, color, 0]], 0, 0, 1, 0);
    return `<g clip-path="url(#${c.cardClip})" style="pointer-events:none${blend ? ';mix-blend-mode:' + blend : ''}"><rect class="${cls}" x="0" y="-20" width="${w}" height="${H + 40}" fill="${g}" opacity="0"/></g>`;
  },
  // estrellitas titilantes
  sparkles(c, { n = 8, area = [10, 10, 240, 340], color = '#fff', size = 5, dur = 2.4, seed = 5, shape = 'star' } = {}) {
    const R = rng(seed + hash(c.pre) % 7), cls = c.anim('0%,100%{opacity:.15;transform:scale(.4)}50%{opacity:1;transform:scale(1)}', { dur, dir: 'normal' });
    let s = '';
    for (let i = 0; i < n; i++) {
      const x = area[0] + R() * (area[2] - area[0]), y = area[1] + R() * (area[3] - area[1]), r = size * (0.6 + R() * 0.8);
      const body = shape === 'dot' ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 0.45)}" fill="${color}"/>` : `<path d="${star4(x, y, r)}" fill="${color}"/>`;
      s += `<g class="${cls}" style="animation-delay:${f1(R() * dur)}s" opacity=".8">${body}</g>`;
    }
    return `<g style="pointer-events:none">${s}</g>`;
  },
  // partículas que suben (brasas, polen) o caen (pétalos, copos) con deriva
  drift(c, { n = 10, area = [8, 8, 242, 342], color = '#fff', r = 2, dy = -70, dx = 8, dur = 4, seed = 9, shape = 'dot', op = 0.9 } = {}) {
    const R = rng(seed + hash(c.pre) % 11);
    const cls = c.anim(`0%{opacity:0;transform:translate(0,0)}15%{opacity:${op}}85%{opacity:${op * 0.7}}100%{opacity:0;transform:translate(${dx}px,${dy}px)}`, { dur, ease: 'ease-in', dir: 'normal' });
    let s = '';
    for (let i = 0; i < n; i++) {
      const x = area[0] + R() * (area[2] - area[0]), y = area[1] + R() * (area[3] - area[1]), rr = r * (0.6 + R() * 0.9);
      const body = shape === 'petal' ? `<path d="M${f1(x)},${f1(y - rr * 1.6)}C${f1(x + rr * 1.5)},${f1(y - rr)} ${f1(x + rr * 1.1)},${f1(y + rr)} ${f1(x)},${f1(y + rr * 1.4)}C${f1(x - rr * 1.1)},${f1(y + rr)} ${f1(x - rr * 1.5)},${f1(y - rr)} ${f1(x)},${f1(y - rr * 1.6)}Z" fill="${color}"/>` : shape === 'star' ? `<path d="${star4(x, y, rr * 1.8)}" fill="${color}"/>` : `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="${color}"/>`;
      s += `<g class="${cls}" style="animation-delay:${f1(R() * dur)}s;animation-duration:${f1(dur * (0.7 + R() * 0.6))}s" opacity="0">${body}</g>`;
    }
    return `<g clip-path="url(#${c.cardClip})" style="pointer-events:none">${s}</g>`;
  },
  // aura que late alrededor del borde
  aura(c, { color = '#fff', w = 6, dur = 2.6, op = 0.9, inset = 4 } = {}) {
    const cls = c.anim(`from{opacity:.25}to{opacity:${op}}`, { dur, box: false });
    const f = c.blur(3.5);
    return `<g clip-path="url(#${c.cardClip})" style="pointer-events:none"><rect class="${cls}" x="${inset}" y="${inset}" width="${W - inset * 2}" height="${H - inset * 2}" rx="10" fill="none" stroke="${color}" stroke-width="${w}" filter="url(#${f})" opacity=".6"/></g>`;
  },
  // holografía: bandas arcoíris que se desplazan, mezcladas con la carta
  holo(c, { op = 0.45, dur = 6, blend = 'color-dodge', hues = ['#ff6ec7', '#ffd36a', '#6affc9', '#6ac7ff', '#b06aff', '#ff6ec7'] } = {}) {
    const g = c.lgu(hues.map((h, i) => [i / (hues.length - 1), h]), 0, 0, 250, 120);
    const cls = c.anim('from{transform:translate(-90px,-40px)}to{transform:translate(90px,40px)}', { dur, box: false });
    return `<g clip-path="url(#${c.cardClip})" style="pointer-events:none;mix-blend-mode:${blend}" opacity="${op}"><rect class="${cls}" x="-120" y="-60" width="500" height="470" fill="${g}"/></g>`;
  },
  // pulso suave de un grupo (latido de luz)
  pulse(c, inner, { dur = 2.4, from = 0.4, to = 1, scale = 1 } = {}) {
    const cls = c.anim(`from{opacity:${from};transform:scale(${scale === 1 ? 1 : 1 / scale})}to{opacity:${to};transform:scale(${scale})}`, { dur });
    return `<g class="${cls}">${inner}</g>`;
  },
  spin(c, inner, { dur = 20, dir = 1, cx = 0, cy = 0 } = {}) {
    const cls = c.anim(`from{transform:rotate(0deg)}to{transform:rotate(${360 * dir}deg)}`, { dur, ease: 'linear', dir: 'normal' });
    return `<g transform="translate(${cx} ${cy})"><g class="${cls}">${inner}</g></g>`;
  },
};

// índice por defecto (esquina superior izquierda): rango legible + palo pequeño
export function defaultIndex(c, deck, rank, s, o = {}) {
  const col = o.col || suitCol(c, s);
  const fs = (o.size || 34) - (rank === '10' ? 6 : 0);
  let g = o.plate ? o.plate(c, s) : '';
  g += text(24, o.y || 51, rank, fs, col, { font: o.font || FONT_SERIF, w: o.w || 700, ls: rank === '10' ? -2 : 0, halo: o.halo, haloW: o.haloW || 3 });
  g += grp(deck.suit(c, s, { small: true }), `translate(24 ${o.sy || 77}) scale(${o.ss || 0.26})`);
  return g;
}

// Sector anular (de a0 a a1 grados, 0 = arriba)
export function ringSeg(cx, cy, r0, r1, a0, a1) {
  const P = (r, a) => `${f1(cx + Math.cos(rad(a - 90)) * r)},${f1(cy + Math.sin(rad(a - 90)) * r)}`;
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${P(r0, a0)}L${P(r1, a0)}A${r1},${r1} 0 ${large} 1 ${P(r1, a1)}L${P(r0, a1)}A${r0},${r0} 0 ${large} 0 ${P(r0, a0)}Z`;
}
// Pétalo/hoja apuntada de longitud L (ancho w) desde el origen hacia -y
export const leafD = (L, w) => `M0,0C${f1(w)},${f1(-L * 0.3)} ${f1(w * 0.8)},${f1(-L * 0.75)} 0,${f1(-L)}C${f1(-w * 0.8)},${f1(-L * 0.75)} ${f1(-w)},${f1(-L * 0.3)} 0,0Z`;
// Estrella de n puntas (como string de path)
export const starD = (n, cx, cy, ro, ri, rot = -90) => { const pts = []; for (let i = 0; i < n * 2; i++) { const a = rad(rot + (i * 180) / n), r = i % 2 ? ri : ro; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return poly(pts); };
