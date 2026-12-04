// Insignias de título: placa con estilo según rareza. El ancho se calcula con textfit (medida conservadora),
// así que el texto cabe con cualquier fuente de la pila aunque Google Fonts no cargue.
import { P, makeCtx, svgWrap, f1, esc, glint, FONT } from './common.js';
import { tw, fit } from '../textfit.js';

export const TITLE_H = 32;

/** -> {w, h, svg}. `maxW` limita el ancho total (el texto se reduce con textfit si hace falta). */
export function titleParts(rarity, label, { maxW = 320, animate = true } = {}) {
  const c = makeCtx({ animate: animate && rarity === 'mitico' });
  const { k, A } = c, H = TITLE_H, text = String(label).toUpperCase(), padX = 30;
  const ft = fit(text, maxW - padX * 2, 13, { ls: 1.3, min: 0.55 });
  const textW = tw(text, ft.size, ft.ls) + 0.12 * ft.size;
  const W = Math.ceil(Math.min(maxW, textW + padX * 2));
  const cy = H / 2, plate = `M11,3H${W - 11}L${W - 2},${cy}L${W - 11},${H - 3}H11L2,${cy}Z`, inner = `M13,6.2H${W - 13}L${W - 6},${cy}L${W - 13},${H - 6.2}H13L6,${cy}Z`;
  const S = {
    comun: { fill: k.lg([[0, '#efe0b6'], [1, '#c9ac72']]), st: P.ink, sw: 1.7, ln: P.goldLo, txt: P.ink, orn: P.ink },
    raro: { fill: k.lg([[0, '#1f1812'], [1, '#080605']]), st: P.gold, sw: 1.8, ln: P.goldLo, txt: P.goldHi, orn: P.goldHi },
    epico: { fill: k.lg([[0, '#8a1826'], [1, '#33060d']]), st: P.goldHi, sw: 2, ln: P.gold, txt: '#fff1c8', orn: P.goldHi },
    mitico: { fill: k.lg([[0, '#20123a'], [0.5, '#0a0614'], [1, '#2a0a18']], 0, 0, 1, 0), st: P.goldHi, sw: 2.2, ln: P.goldPale, txt: '#fff6d0', orn: P.goldPale },
  }[rarity] || null;
  if (!S) throw new Error('Rareza desconocida: ' + rarity);
  let s = '';
  if (rarity === 'mitico') s += `<g ${A('tcPulse', 3)}><path d="${plate}" fill="none" stroke="#ffcf6a" stroke-width="6" opacity=".45" stroke-linejoin="round"/></g>`;
  s += `<path d="${plate}" fill="${S.fill}" stroke="${rarity === 'raro' || rarity === 'epico' || rarity === 'mitico' ? P.ink : S.st}" stroke-width="${S.sw + 2.2}" stroke-linejoin="round"/>`;
  s += `<path d="${plate}" fill="${S.fill}" stroke="${S.st}" stroke-width="${S.sw}" stroke-linejoin="round"/>`;
  s += `<path d="${inner}" fill="none" stroke="${S.ln}" stroke-width=".8" opacity=".85" stroke-linejoin="round"/>`;
  if (rarity === 'comun') s += `<path d="${plate}" fill="${k.pat('d3', '#7a5410')}" opacity=".3"/>`;
  if (rarity === 'epico') s += `<path d="M${W * 0.2},${H - 3}H${W * 0.8}" stroke="${P.goldHi}" stroke-width=".8" opacity=".6"/><path d="M${W * 0.2},3H${W * 0.8}" stroke="${P.goldHi}" stroke-width=".8" opacity=".6"/>`;
  // ornamentos laterales
  const orn = (x, sx) => {
    if (rarity === 'comun') return k.p(`M${x},${cy - 4}L${x + 4},${cy}L${x},${cy + 4}L${x - 4},${cy}Z`, S.orn, 'none');
    if (rarity === 'raro') return k.star4(x, cy, 6.4, { fill: S.orn, stroke: P.ink, w: 0.5 });
    if (rarity === 'epico') return k.crescent(x, cy, 6.6, { rot: sx > 0 ? 90 : 90, fill: S.orn, stroke: P.ink, w: 0.6, tone: 'd3' }) + k.c(x + sx * 7, cy, 1.6, P.crimsonHi, 'none');
    return `<g transform="translate(${x} ${cy})"><g ${A('tcSpin', 14, { origin: '0 0' })}>${k.rays(0, 0, 3, 8.4, 8, { c: S.orn, w: 0.7, wavy: false })}</g>${k.c(0, 0, 2.6, '#fff', 'none')}</g>`;
  };
  s += orn(19, 1) + orn(W - 19, -1);
  // texto (sombra + texto)
  const tl = ft.tl ? ` textLength="${ft.tl}" lengthAdjust="spacingAndGlyphs"` : '';
  const ty = cy + ft.size * 0.35;
  if (rarity !== 'comun') s += `<text x="${W / 2}" y="${f1(ty + 0.9)}" font-family="${FONT}" font-size="${ft.size}" font-weight="700" text-anchor="middle" letter-spacing="${ft.ls}" fill="#000" opacity=".6"${tl}>${esc(text)}</text>`;
  s += `<text x="${W / 2}" y="${f1(ty)}" font-family="${FONT}" font-size="${ft.size}" font-weight="700" text-anchor="middle" letter-spacing="${ft.ls}" fill="${S.txt}"${tl}>${esc(text)}</text>`;
  if (rarity === 'mitico') {
    const cid = `cl${Math.random().toString(36).slice(2, 7)}`;
    k.defs.push(`<clipPath id="${cid}"><path d="${plate}"/></clipPath>`);
    s += `<g clip-path="url(#${cid})"><g ${A('tcSweep', 4.2, { ease: 'ease-in-out' })}><path d="M-10,0L10,0L40,${H}L20,${H}Z" fill="#fff" opacity=".4" transform="translate(${W / 2 - 15} 0)"/></g></g>`;
  }
  const svg = svgWrap(c, { vb: `0 0 ${W} ${H}`, w: W, h: H, label: String(label), body: s });
  return { w: W, h: H, svg };
}
