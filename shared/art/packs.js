// Toorband Casino — sobres estilo booster: dientes de sellado arriba y abajo, brillo, arcano de portada.
//   packSVG('moon'|'star'|'sun'|'world') -> viewBox 0 0 320 460
import { fit } from './textfit.js';
import { makeKit, cartouche, FONT, uid, f1, rad } from './core.js';
import { arcanaArtBody, ARCANA_NAMES, ART_W, ART_H } from './arcana.js';

export const PACKS = {
  moon: { cover: 'moon', title: 'LA LUNA', cards: 3, note: '', variant: 'noir',
    c: ['#070d1f', '#1b3263', '#3f68b0', '#16264f', '#060a18'], trim: '#d8e0ee', trimLo: '#8b9bb8', glow: '#8fb0ff', jewel: '#9fc0ff' },
  star: { cover: 'star', title: 'LA ESTRELLA', cards: 4, note: '', variant: 'noir',
    c: ['#04282e', '#0c6a70', '#34c9c4', '#0a4a52', '#031c22'], trim: '#e2eef0', trimLo: '#8fb0b4', glow: '#5df0e0', jewel: '#9ff8ee' },
  sun: { cover: 'sun', title: 'EL SOL', cards: 5, note: '1 RARA+ GARANTIZADA', variant: 'parchment',
    c: ['#4a2403', '#a8620a', '#f0b43a', '#8a4a08', '#3a1a02'], trim: '#fff0b8', trimLo: '#b88a2a', glow: '#ffcb55', jewel: '#ff7a3a' },
  world: { cover: 'world', title: 'EL MUNDO', cards: 5, note: '1 ÉPICA+ GARANTIZADA', variant: 'noir',
    c: ['#25040a', '#7a111c', '#c0303a', '#5a0c15', '#1c0307'], trim: '#efc968', trimLo: '#9a7424', glow: '#ff6a5a', jewel: '#ffdf80' },
};

function packBody(w, h, tooth = 8, band = 34) {
  // contorno con sellado dentado arriba y abajo y flancos ligeramente abombados
  const top = [], bot = [];
  const n = Math.round((w - 20) / tooth);
  for (let i = 0; i <= n; i++) {
    const x = 10 + (i * (w - 20)) / n;
    top.push([x, i % 2 ? 9 : 2]);
    bot.push([w - x, h - (i % 2 ? 9 : 2)]);
  }
  let d = `M${top.map((p) => p.join(',')).join('L')}`;
  d += `L${w - 10},${band}Q${w + 3},${h / 2} ${w - 10},${h - band}`;
  d += `L${bot.map((p) => p.join(',')).join('L')}`;
  d += `L10,${h - band}Q${-3},${h / 2} 10,${band}Z`;
  return d;
}

export function packSVG(packId) {
  const P = PACKS[packId];
  if (!P) throw new Error('Sobre desconocido: ' + packId);
  const k = makeKit(P.variant), T = k.T;
  const w = 300, h = 440, band = 36;
  const body = packBody(w, h, 8, band);
  const bodyId = k.clipId(body);
  const grad = k.lg([[0, P.c[0]], [0.18, P.c[1]], [0.5, P.c[2]], [0.82, P.c[3]], [1, P.c[4]]], 0, 0, 0, 1);
  const side = k.lg([[0, '#000', 0.55], [0.14, '#000', 0], [0.86, '#000', 0], [1, '#000', 0.6]], 0, 0, 1, 0);
  const shine = k.lg([[0, '#fff', 0], [0.38, '#fff', 0], [0.46, '#fff', 0.38], [0.54, '#fff', 0.05], [0.62, '#fff', 0.2], [0.7, '#fff', 0], [1, '#fff', 0]], 0, 0, 1, 0.55);
  const metal = k.lg([[0, P.trim], [0.5, P.trimLo], [1, P.trim]], 0, 0, 1, 0);
  const blur = uid('bl');
  k.defs.push(`<filter id="${blur}" x="-30%" y="-20%" width="160%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>`);
  let s = '';
  // resplandor exterior
  s += `<g transform="translate(10 10)"><path d="${body}" fill="${P.glow}" opacity=".45" filter="url(#${blur})"/></g>`;
  let g = `<path d="${body}" fill="${grad}"/>`;
  // inner pack content clipped
  let inner = '';
  // trama de rombos metalizada de fondo
  const lat = uid('lat');
  k.defs.push(`<pattern id="${lat}" patternUnits="userSpaceOnUse" width="20" height="20" patternTransform="rotate(45)"><path d="M0,10H20M10,0V20" stroke="${P.trim}" stroke-width=".5" opacity=".35"/></pattern>`);
  inner += `<rect width="${w}" height="${h}" fill="url(#${lat})"/>`;
  inner += `<circle cx="${w / 2}" cy="${h / 2 - 10}" r="190" fill="${k.rg(P.glow, 0.55)}"/>`;
  // franjas de sellado (pliegues verticales)
  const crimp = (y0) => {
    let c = `<rect x="0" y="${y0}" width="${w}" height="${band}" fill="${P.c[1]}"/>`;
    for (let x = 6; x < w; x += 4) c += `<path d="M${x},${y0}V${y0 + band}" stroke="${x % 8 ? '#fff' : '#000'}" stroke-width="1.6" opacity="${x % 8 ? 0.16 : 0.22}"/>`;
    c += `<rect x="0" y="${y0}" width="${w}" height="${band}" fill="${k.lg([[0, '#000', 0.35], [0.5, '#fff', 0.12], [1, '#000', 0.35]])}"/>`;
    return c;
  };
  inner += crimp(0) + crimp(h - band);
  inner += `<path d="M0,${band}H${w}M0,${h - band}H${w}" stroke="${P.trim}" stroke-width="2.4"/><path d="M0,${band + 3}H${w}M0,${h - band - 3}H${w}" stroke="#000" stroke-width="1.2" opacity=".5"/>`;
  // ornamento superior
  inner += k.l(70, 56, 120, 56, 1, P.trim) + k.l(180, 56, 230, 56, 1, P.trim) + k.star4(150, 56, 8, { fill: P.trim, stroke: 'none' }) + k.c(126, 56, 2, P.jewel, 'none') + k.c(174, 56, 2, P.jewel, 'none');
  // ventana con la ilustración
  const ww = 176, wh = 264, wx = (w - ww) / 2, wy = 70;
  const sc = ww / ART_W;
  const art = arcanaArtBody(k, P.cover);
  const winClip = k.clipId(`M${wx},${wy + 22}Q${wx},${wy} ${wx + 22},${wy}H${wx + ww - 22}Q${wx + ww},${wy} ${wx + ww},${wy + 22}V${wy + wh}H${wx}Z`);
  inner += k.p(`M${wx - 7},${wy + 27}Q${wx - 7},${wy - 7} ${wx + 27},${wy - 7}H${wx + ww - 27}Q${wx + ww + 7},${wy - 7} ${wx + ww + 7},${wy + 27}V${wy + wh + 7}H${wx - 7}Z`, '#000', 'none', 0, 'opacity=".45"');
  inner += `<g clip-path="url(#${winClip})"><rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" fill="${T.paper}"/><g transform="translate(${wx} ${wy}) scale(${f1(sc * 1000) / 1000})">${art}</g><rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" fill="${k.lg([[0, '#000', 0.35], [0.12, '#000', 0], [0.85, '#000', 0], [1, '#000', 0.45]])}"/></g>`;
  const outline = `M${wx},${wy + 22}Q${wx},${wy} ${wx + 22},${wy}H${wx + ww - 22}Q${wx + ww},${wy} ${wx + ww},${wy + 22}V${wy + wh}H${wx}Z`;
  inner += k.p(outline, 'none', '#000', 5) + k.p(outline, 'none', metal, 3.4) + k.p(outline, 'none', P.trimLo, 0.8, `transform="translate(0 0)"`);
  // gemas en esquinas de la ventana
  for (const [x, y] of [[wx, wy + wh], [wx + ww, wy + wh], [wx + 4, wy + 6], [wx + ww - 4, wy + 6]]) inner += k.c(x, y, 5, P.jewel, '#000', 1) + k.c(x - 1.2, y - 1.4, 1.4, '#fff', 'none', 0, 'opacity=".8"');
  // cartela con nombre
  const cy = 372;
  inner += cartouche(k, w / 2, cy, 232, 46, P.title, { size: 21 });
  inner += k.text(w / 2, cy - 12, 'SOBRE DE', 7.6, { c: T.fg, w: 700, ls: 3.4 });
  // insignia de cartas
  const cardsTxt = `${P.cards} CARTAS${P.note ? ' · ' + P.note : ''}`, cft = fit(cardsTxt, w - 70, P.note ? 8.4 : 10, { ls: 2, min: 0.6 });
  inner += k.text(w / 2, h - band + 17, cardsTxt, cft.size, { c: P.trim, w: 700, ls: cft.ls, tl: cft.tl, ex: 'opacity=".95"' });
  // sombreado lateral y brillos
  inner += `<rect width="${w}" height="${h}" fill="${side}"/>`;
  inner += `<rect width="${w}" height="${h}" fill="${shine}"/>`;
  inner += k.p(`M24,${band + 8}V${h - band - 8}`, 'none', '#fff', 2.4, 'opacity=".28"');
  inner += k.sparkle(48, 120, 4, '#fff') + k.sparkle(260, 300, 3, '#fff') + k.sparkle(244, 92, 2.4, '#fff');
  // aristas del sobre
  g += `<g clip-path="url(#${bodyId})">${inner}</g>`;
  g += `<path d="${body}" fill="none" stroke="#000" stroke-width="2.6"/><path d="${body}" fill="none" stroke="${P.trim}" stroke-width=".9" opacity=".7" transform="translate(0 0)"/>`;
  s += `<g transform="translate(10 10)">${g}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 460" role="img" aria-label="Sobre de ${ARCANA_NAMES[P.cover]}">${k.defsString()}${s}</svg>`;
}
