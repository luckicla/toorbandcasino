// Toorband Casino — cajas de las barajas (estuche/tuck box de lujo), una por baraja.
//   deckBoxSVG(deckId, {exotic=false, open=false, face='front'|'back'|'side'|'top'|'inner'|'seal', noSeal=false, half=null})
//     front/back 250×350 · side (lomo) 70×350 · top (tapa) 250×70 · inner (cara interior de la tapa) 250×70 · seal 250×100
//   open: front/seal → sello roto; top → boca de la caja abierta con las cartas dentro.
//   noSeal: el frente sin sello (el componente 3D lo coloca aparte para poder romperlo). half 'l'|'r': mitad del sello.
// Cada baraja tiene su estética (shared/art/deckboxes/s*.js). La exótica es una caja de material extraordinario y animada
// (CSS dentro del SVG, con prefers-reduced-motion). Sin recursos externos; ids únicos por instancia.
import { DECKS } from '../decks.js';
import { makeCtx } from './decks/kit.js';
import { SPECS } from './deckboxes/registry.js';
import { BW, BH, BD, FLAP, BASE_PAL, T, lines, shade, frame, bevel, foilGrad, grain, rect, circ, line, path, star4, sealGroup, FX_KINDS, sparkles, hash, f1, FONT_SERIF } from './deckboxes/base.js';

const META = Object.fromEntries(DECKS.map((d) => [d.id, d]));
const DIMS = { front: [BW, BH], back: [BW, BH], side: [BD, BH], top: [BW, BD], inner: [BW, BD], seal: [BW, 100] };
export const DECK_BOX_FACES = Object.keys(DIMS);
/** Proporciones de la caja (ancho : alto : fondo) para el componente 3D. */
export const DECK_BOX_RATIO = { w: BW, h: BH, d: BD };

const estW = (str, size, ls) => str.length * (size * 0.74 + ls);

function titleBlock(c, spec, P, name) {
  const ls = lines(name.toUpperCase(), spec.lineMax || 15);
  const two = ls.length > 1, size = spec.titleSize ? (two ? spec.titleSize * 0.8 : spec.titleSize) : two ? 20 : 26, tls = spec.titleLs ?? 2.4;
  const fill = P.title || foilGrad(c, P, BW, BH);
  const font = spec.font || FONT_SERIF, w = spec.fw || 700;
  let g = '';
  const cy = spec.plateY ?? 286;
  if (spec.plate !== false) g += spec.plate ? spec.plate(c, P, cy) : `<g>${rect(24, cy - 31, 202, 62, P.plate, 'none', 0, `rx="5" opacity="${P.plateOp}"`)}${rect(24, cy - 31, 202, 62, 'none', foilGrad(c, P, BW, BH), 1.4, 'rx="5"')}${rect(28, cy - 27, 194, 54, 'none', foilGrad(c, P, BW, BH), 0.6, 'rx="3"')}${path(star4(24, cy, 6, 0.3), foilGrad(c, P, BW, BH))}${path(star4(226, cy, 6, 0.3), foilGrad(c, P, BW, BH))}</g>`;
  const ys = two ? [cy - 6, cy + 18] : [cy + 9];
  const body = ls.map((t, i) => T(125, ys[i], t, size, fill, { font, w, ls: tls, tl: Math.min(184, estW(t, size, tls)), halo: P.titleHalo, haloW: 2.4 })).join('');
  g += `<g filter="url(#${bevel(c, 2.4)})">${body}</g>`;
  return g;
}
function subline(c, P, x) {
  return T(125, 334, x ? 'EDICIÓN EXÓTICA · 52 CARTAS' : 'BARAJA DE PÓKER · 52 CARTAS', 7.2, P.sub, { ls: 2.4, w: 600, tl: 164, op: 0.92, font: FONT_SERIF });
}
function flapBand(c, P) {
  let g = rect(0, 0, BW, FLAP, '#000', 'none', 0, 'opacity=".18"') + rect(0, FLAP - 1.4, BW, 2.6, '#000', 'none', 0, 'opacity=".45"') + rect(0, FLAP + 1.2, BW, 1, '#fff', 'none', 0, 'opacity=".28"');
  g += T(93, 27, 'TOORBAND', 7.6, P.sub, { anchor: 'end', ls: 3, w: 600, op: 0.9 }) + T(157, 27, 'CASINO', 7.6, P.sub, { anchor: 'start', ls: 3, w: 600, op: 0.9 });
  return g;
}
function exoticLayer(c, spec, P, w, h, clipId, face) {
  const fx = (FX_KINDS[spec.fxk] || FX_KINDS.gold)(c, w, h, P);
  const extra = spec.xfx ? spec.xfx(c, w, h, P, face) : '';
  return `<g clip-path="url(#${clipId})" style="pointer-events:none">${extra}${fx}</g>`;
}

function emblemG(c, spec, P, x, cy, sc) {
  const inner = `<g transform="translate(125 ${cy}) scale(${sc})">${spec.emblem(c, P, x)}</g>`;
  return spec.relief ? `<g filter="url(#${bevel(c, 2.6)})">${inner}</g>` : inner;
}

function buildFront(c, spec, P, x, name, { open, noSeal }) {
  let g = spec.bg(c, P, BW, BH, x) + shade(c, BW, BH) + flapBand(c, P);
  g += spec.frame ? spec.frame(c, P, BW, BH, x) : frame(c, P, BW, BH);
  g += emblemG(c, spec, P, x, spec.ey ?? 156, spec.es ?? 1);
  g += titleBlock(c, spec, P, name) + subline(c, P, x);
  return g;
}
function buildBack(c, spec, P, x, name, meta) {
  let g = spec.bg(c, P, BW, BH, x) + shade(c, BW, BH);
  g += spec.frame ? spec.frame(c, P, BW, BH, x) : frame(c, P, BW, BH);
  g += emblemG(c, spec, P, x, 104, 0.62);
  const fill = P.title || foilGrad(c, P, BW, BH), font = spec.font || FONT_SERIF;
  g += `<g filter="url(#${bevel(c, 2)})">${T(125, 176, name.toUpperCase(), 15, fill, { font, w: spec.fw || 700, ls: 2.2, tl: Math.min(180, estW(name, 15, 2.2)), halo: P.titleHalo, haloW: 2 })}</g>`;
  g += T(125, 194, `ESTILO ${String(meta.theme || '').toUpperCase()}`, 7.4, P.sub, { ls: 2.6, w: 600, op: 0.9 });
  g += line(70, 205, 180, 205, foilGrad(c, P), 1) + path(star4(125, 205, 4.4, 0.3), foilGrad(c, P));
  const rows = ['52 CARTAS · 2 COMODINES', 'ACABADO DE LUJO · CAJA ESTUCHE', x ? 'EDICIÓN EXÓTICA · PIEZA ÚNICA' : 'APERTURA CON PRECINTO DE SEGURIDAD', 'ÓBOLOS: MONEDA FICTICIA · SIN VALOR REAL'];
  rows.forEach((t, i) => { g += T(125, 224 + i * 12.5, t, 6.8, P.sub, { ls: 1.8, w: 600, op: 0.82, tl: Math.min(190, estW(t, 6.8, 1.8) * 0.9) }); });
  // código de barras ornamental
  const R = hash(name) % 997;
  let bars = '', bx = 78;
  for (let i = 0; bx < 172; i++) { const wd = 1 + ((R * (i + 3) * 7919) % 5) * 0.6; bars += `<rect x="${f1(bx)}" y="282" width="${f1(wd)}" height="34" fill="#15110d"/>`; bx += wd + 1.2 + ((R + i * 31) % 3) * 0.7; }
  g += rect(64, 272, 122, 54, '#f3ead2', '#15110d', 0.8, 'rx="3" opacity=".94"') + bars + T(125, 323, 'TBC-' + String(hash(name)).slice(0, 8), 6, '#15110d', { font: 'monospace', ls: 1.6, w: 600 });
  return g;
}
function buildSide(c, spec, P, x, name) {
  const w = BD, h = BH;
  let g = spec.bg(c, P, w, h, x) + shade(c, w, h);
  g += frame(c, P, w, h, { inset: 5, gap: 4, sw: 1.6, dots: false });
  g += rect(0, 0, w, 12, '#000', 'none', 0, 'opacity=".2"') + rect(0, 11, w, 1.4, '#000', 'none', 0, 'opacity=".4"');
  const size = spec.sideSize || 19, ls = 3, fill = P.title || foilGrad(c, P, w, h);
  g += `<g filter="url(#${bevel(c, 2)})">${T(35, 175 + size * 0.34, name.toUpperCase(), size, fill, { font: spec.font || FONT_SERIF, w: spec.fw || 700, ls, tl: Math.min(214, estW(name, size, ls)), rot: 90, halo: P.titleHalo, haloW: 2 })}</g>`;
  g += `<g transform="translate(35 322) scale(.36)">${spec.mini ? spec.mini(c, P, x) : spec.emblem(c, P, x).replace(/<text\b[^>]*>[^<]*<\/text>/g, '')}</g>`; // a escala del lomo (×.36) un rótulo sería ilegible y pisaría el marco
  g += path(star4(35, 40, 7, 0.3), foilGrad(c, P, w, h));
  g += T(35, 66, 'TBC', 7, P.sub, { ls: 2.4, w: 700, op: 0.9 });
  return g;
}
function buildTop(c, spec, P, x, name, meta, open) {
  const w = BW, h = BD;
  if (open) {
    let g = rect(0, 0, w, h, '#050304') + rect(0, 0, w, h, c.lg([[0, '#000', 0.9], [0.5, '#000', 0], [1, '#000', 0.5]], 0, 0, 0, 1));
    g += rect(15, 12, 220, 46, c.lg([[0, '#f4ead0'], [1, '#bfb08a']], 0, 0, 0, 1), '#000', 1, 'rx="1.5"');
    for (let i = 0; i < 24; i++) g += rect(15, 13 + i * 1.9, 220, 0.7, '#6d6246', 'none', 0, 'opacity=".5"');
    g += rect(15, 12, 220, 46, c.lg([[0, '#000', 0.55], [0.18, '#000', 0], [0.82, '#000', 0], [1, '#000', 0.55]], 0, 0, 1, 0), 'none', 0);
    g += rect(0, 0, w, 10, '#000', 'none', 0, 'opacity=".6"');
    return g;
  }
  let g = spec.bg(c, P, w, h, x) + shade(c, w, h, { fold: false, top: false });
  g += frame(c, P, w, h, { inset: 5, gap: 4, sw: 1.6, dots: false });
  const fill = P.title || foilGrad(c, P, w, h);
  const tsz = name.length > 16 ? 13 : 17;
  g += `<g filter="url(#${bevel(c, 2)})">${T(125, 43, name.toUpperCase(), tsz, fill, { font: spec.font || FONT_SERIF, w: spec.fw || 700, ls: 3, tl: Math.min(176, estW(name, tsz, 3)), halo: P.titleHalo, haloW: 2 })}</g>`;
  g += T(125, 24, 'TOORBAND CASINO', 6.4, P.sub, { ls: 3, w: 600, op: 0.9 });
  g += path(star4(34, 35, 7, 0.3), foilGrad(c, P, w, h)) + path(star4(216, 35, 7, 0.3), foilGrad(c, P, w, h));
  g += rect(0, h - 3, w, 3, '#000', 'none', 0, 'opacity=".4"');
  return g;
}
function buildInner(c, spec, P, x) {
  const w = BW, h = BD;
  let g = spec.bg(c, P, w, h, x) + rect(0, 0, w, h, '#000', 'none', 0, 'opacity=".5"') + shade(c, w, h, { fold: false, top: false });
  g += frame(c, P, w, h, { inset: 5, gap: 4, sw: 1.4, dots: false });
  g += T(125, 41, '¡BUENA SUERTE!', 14, P.sub, { ls: 4, w: 600, tl: 150, op: 0.95 });
  return g;
}

export function deckBoxSVG(deckId, { exotic = false, open = false, face = 'front', noSeal = false, half = null } = {}) {
  const spec = SPECS[deckId] || SPECS.grabado;
  const meta = META[deckId] || { id: deckId, name: deckId, exoticName: deckId, theme: '' };
  const x = !!exotic;
  const P = { ...BASE_PAL, ...spec.pal(x) };
  const c = makeCtx(P, x, hash(deckId + face));
  const [w, h] = DIMS[face] || DIMS.front;
  const name = x ? meta.exoticName || meta.name : meta.name;
  const clipId = c.clipRect(0, 0, w, h, face === 'seal' ? 0 : 5);
  let body;
  switch (face) {
    case 'back': body = buildBack(c, spec, P, x, name, meta); break;
    case 'side': body = buildSide(c, spec, P, x, name); break;
    case 'top': body = buildTop(c, spec, P, x, name, meta, open); break;
    case 'inner': body = buildInner(c, spec, P, x); break;
    case 'seal': body = sealGroup(c, P, spec, { open, half }) + (x ? `<g style="pointer-events:none">${sparkles(c, 250, 100, { n: 9, color: P.fxA || '#fff', size: 5 })}</g>` : ''); break;
    default: body = buildFront(c, spec, P, x, name, { open, noSeal });
  }
  let out;
  if (face === 'seal') out = body;
  else {
    out = `<g clip-path="url(#${clipId})">${body}${x && !(face === 'top' && open) ? exoticLayer(c, spec, P, w, h, clipId, face) : ''}</g>`;
    if (face === 'front' && !noSeal) out += `<g transform="translate(0 ${FLAP - 50})">${sealGroup(c, P, spec, { open })}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Caja de la baraja ${name}${x ? ' (exótica)' : ''}${open ? ', abierta' : ''}">${c.styleString()}<defs>${c.defs.join('')}</defs>${out}</svg>`;
}
export { SPECS as DECK_BOX_SPECS };
