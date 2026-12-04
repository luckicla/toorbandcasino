// Toorband Casino — arte de los cosméticos de perfil. ES module sin dependencias (navegador y Node).
//   frameSVG(id,{size,animate})        marco 256×256 con hueco central circular transparente (radio FRAME_HOLE_R)
//   portraitSVG(id,{size,animate})     retrato exclusivo cuadrado 256×256 (para recorte circular)
//   bannerSVG(id,{w,h,animate})        fondo de cabecera (viewBox 800×200, preserveAspectRatio slice)
//   titleBadge(id,text?,{maxW})        insignia de título (SVG; el ancho sale del texto)
//   cosmeticPreviewSVG(id)             miniatura para la tienda
//   mirrorPackSVG({animate})           sobre del espejo (a juego con shared/art/packs.js)
//   sampleAvatarSVG(size)              avatar de muestra (para galería y vistas previas)
// Animación: CSS en el SVG con transform/opacity; `prefers-reduced-motion` la ralentiza (×2.6), no la apaga.
// `animate:false` da el SVG estático. Si el catálogo marca `animated:false`, siempre sale estático.
// Cada llamada genera ids nuevos (uid): se pueden poner varias copias en la misma página.
import { COSMETICS_BY_ID } from '../cosmetics.js';
import { drawFrame, FRAMES, HOLE_R } from './cosmetics/frames.js';
import { renderPortrait, PORTRAITS as PQ1 } from './cosmetics/portraits.js';
import { PORTRAITS as PQ2 } from './cosmetics/portraits2.js';
import { PORTRAITS as PQ3 } from './cosmetics/portraits3.js';
import { renderBanner, BANNERS as BN1, BW, BH } from './cosmetics/banners.js';
import { BANNERS as BN2 } from './cosmetics/banners2.js';
import { titleParts } from './cosmetics/titles.js';
import { drawMirrorPack } from './cosmetics/pack.js';
import { makeCtx, svgWrap, P, uid } from './cosmetics/common.js';

const PORTRAITS = { ...PQ1, ...PQ2, ...PQ3 }, BANNERS = { ...BN1, ...BN2 };

/** Radio del hueco del marco y proporción del avatar respecto al lado del marco (avatar = size · FRAME_AVATAR_RATIO). */
export const FRAME_HOLE_R = HOLE_R;
export const FRAME_AVATAR_RATIO = (2 * HOLE_R) / 256;
export const BANNER_ASPECT = BW / BH;

const item = (id, kind) => {
  const it = COSMETICS_BY_ID[id];
  if (!it || it.kind !== kind) throw new Error(`Cosmético desconocido (${kind}): ${id}`);
  return it;
};
const live = (it, o) => o.animate !== false && it.animated;

export function frameSVG(id, o = {}) {
  const it = item(id, 'frame');
  return drawFrame(id, { size: o.size || 128, animate: live(it, o), label: 'Marco: ' + it.name });
}
export function portraitSVG(id, o = {}) {
  const it = item(id, 'portrait');
  return renderPortrait(PORTRAITS[id], { size: o.size, animate: live(it, o), label: 'Retrato: ' + it.name });
}
export function bannerSVG(id, o = {}) {
  const it = item(id, 'banner');
  return renderBanner(BANNERS[id], { w: o.w || 800, h: o.h || 200, animate: live(it, o), label: 'Fondo: ' + it.name });
}
/** Insignia de título. `text` sustituye al nombre del catálogo (p. ej. un texto propio con el estilo de la rareza). */
export function titleBadge(id, text, o = {}) {
  const it = item(id, 'title');
  return titleParts(it.rarity, text || it.name, { maxW: o.maxW || 320, animate: o.animate !== false }).svg;
}
export function mirrorPackSVG(o = {}) { return drawMirrorPack({ animate: o.animate !== false }); }

/** Avatar de muestra 256×256 (silueta con luna): para mostrar marcos cuando no hay foto. */
export function sampleAvatarSVG(size = 128) {
  const c = makeCtx({ variant: 'noir', animate: false }), { k } = c;
  const g = k.lg([[0, '#4a3a66'], [1, '#14101e']], 0.5, 0, 0.5, 1);
  const sa = uid('sa');
  const body = `<defs><clipPath id="${sa}"><circle cx="128" cy="128" r="${HOLE_R + 4}"/></clipPath></defs><g clip-path="url(#${sa})"><rect width="256" height="256" fill="${g}"/>${k.crescent(180, 86, 22, { rot: 20, fill: P.goldHi, stroke: P.ink, w: 1.2 })}${k.c(128, 112, 30, '#c8b896', P.ink, 2)}<path d="M52,256C56,200 88,176 128,176C168,176 200,200 204,256Z" fill="#241a38" stroke="${P.ink}" stroke-width="2"/>${k.stars(40, 40, 100, 80, 8, 3, { c: P.goldPale })}</g>`;
  return svgWrap(c, { vb: '0 0 256 256', w: size, h: size, label: 'Avatar de muestra', body });
}

/** Miniatura para la tienda (SVG autocontenido). */
export function cosmeticPreviewSVG(id) {
  const it = COSMETICS_BY_ID[id];
  if (!it) throw new Error('Cosmético desconocido: ' + id);
  const nest = (svg, x, y, w, h) => svg.replace('<svg ', `<svg x="${x}" y="${y}" width="${w}" height="${h}" `).replace(/(<svg [^>]*?) width="[^"]*" height="[^"]*"( role=)/, '$1$2');
  if (it.kind === 'frame') {
    const body = nest(sampleAvatarSVG(256), 0, 0, 256, 256) + nest(frameSVG(id, { size: 256 }), 0, 0, 256, 256);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="${it.name}">${body}</svg>`;
  }
  if (it.kind === 'portrait') {
    const pc = uid('pc');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="${it.name}"><defs><clipPath id="${pc}"><circle cx="128" cy="128" r="120"/></clipPath></defs><g clip-path="url(#${pc})">${nest(portraitSVG(id), 0, 0, 256, 256)}</g><circle cx="128" cy="128" r="120" fill="none" stroke="${P.ink}" stroke-width="5"/><circle cx="128" cy="128" r="122" fill="none" stroke="${P.gold}" stroke-width="3"/></svg>`;
  }
  if (it.kind === 'banner') {
    return bannerSVG(id, { w: 320, h: 128 });
  }
  const t = titleParts(it.rarity, it.name, { maxW: 300 });
  const W = 340, H = 96, sc = Math.min(1.2, 300 / t.w);
  const bw = t.w * sc, bh = t.h * sc;
  const tg = uid('tg');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${it.name}"><defs><radialGradient id="${tg}" cx=".5" cy=".5" r=".7"><stop offset="0" stop-color="#2a1e14"/><stop offset="1" stop-color="#0a0706"/></radialGradient></defs><rect width="${W}" height="${H}" rx="10" fill="url(#${tg})" stroke="${P.goldLo}" stroke-width="1.5"/>${nest(t.svg, (W - bw) / 2, (H - bh) / 2, bw, bh)}</svg>`;
}

export { PORTRAITS as PORTRAIT_DRAWERS, BANNERS as BANNER_DRAWERS, FRAMES as FRAME_DRAWERS };
