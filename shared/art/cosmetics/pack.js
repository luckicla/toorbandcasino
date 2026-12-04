// Sobre del Espejo: mismo formato que shared/art/packs.js (viewBox 0 0 320 460, sellado dentado arriba y abajo),
// con un espejo mágico en la ventana, paleta de plata y violeta y destellos animados.
import { fit } from '../textfit.js';
import { cartouche, uid, f1, rad } from '../core.js';
import { P, makeCtx, svgWrap, polar, goldGrad, rng } from './common.js';

function packBody(w, h, tooth = 8, band = 34) {
  const top = [], bot = [], n = Math.round((w - 20) / tooth);
  for (let i = 0; i <= n; i++) { const x = 10 + (i * (w - 20)) / n; top.push([x, i % 2 ? 9 : 2]); bot.push([w - x, h - (i % 2 ? 9 : 2)]); }
  let d = `M${top.map((p) => p.join(',')).join('L')}`;
  d += `L${w - 10},${band}Q${w + 3},${h / 2} ${w - 10},${h - band}`;
  d += `L${bot.map((p) => p.join(',')).join('L')}`;
  d += `L10,${h - band}Q${-3},${h / 2} 10,${band}Z`;
  return d;
}

export function drawMirrorPack({ animate = true } = {}) {
  const c = makeCtx({ variant: 'noir', animate });
  const { k, A } = c, T = k.T, R = rng(77);
  const C = ['#0b0820', '#2a2060', '#6a58b0', '#241a52', '#070516'], trim = '#ece4f8', trimLo = '#9a90b8', glow = '#b79bff', jewel = '#d9c9ff';
  const w = 300, h = 440, band = 36;
  const body = packBody(w, h, 8, band), bodyId = k.clipId(body);
  const grad = k.lg([[0, C[0]], [0.18, C[1]], [0.5, C[2]], [0.82, C[3]], [1, C[4]]], 0, 0, 0, 1);
  const side = k.lg([[0, '#000', 0.55], [0.14, '#000', 0], [0.86, '#000', 0], [1, '#000', 0.6]], 0, 0, 1, 0);
  const shine = k.lg([[0, '#fff', 0], [0.38, '#fff', 0], [0.46, '#fff', 0.38], [0.54, '#fff', 0.05], [0.62, '#fff', 0.2], [0.7, '#fff', 0], [1, '#fff', 0]], 0, 0, 1, 0.55);
  const metal = k.lg([[0, trim], [0.5, trimLo], [1, trim]], 0, 0, 1, 0);
  const blur = uid('bl');
  k.defs.push(`<filter id="${blur}" x="-30%" y="-20%" width="160%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>`);
  let s = `<g transform="translate(10 10)"><path d="${body}" fill="${glow}" opacity=".45" filter="url(#${blur})"/></g>`;
  let g = `<path d="${body}" fill="${grad}"/>`;
  let inner = '';
  const lat = uid('lat');
  k.defs.push(`<pattern id="${lat}" patternUnits="userSpaceOnUse" width="20" height="20" patternTransform="rotate(45)"><path d="M0,10H20M10,0V20" stroke="${trim}" stroke-width=".5" opacity=".35"/></pattern>`);
  inner += `<rect width="${w}" height="${h}" fill="url(#${lat})"/><circle cx="${w / 2}" cy="${h / 2 - 10}" r="190" fill="${k.rg(glow, 0.55)}"/>`;
  const crimp = (y0) => {
    let cc = `<rect x="0" y="${y0}" width="${w}" height="${band}" fill="${C[1]}"/>`;
    for (let x = 6; x < w; x += 4) cc += `<path d="M${x},${y0}V${y0 + band}" stroke="${x % 8 ? '#fff' : '#000'}" stroke-width="1.6" opacity="${x % 8 ? 0.16 : 0.22}"/>`;
    return cc + `<rect x="0" y="${y0}" width="${w}" height="${band}" fill="${k.lg([[0, '#000', 0.35], [0.5, '#fff', 0.12], [1, '#000', 0.35]])}"/>`;
  };
  inner += crimp(0) + crimp(h - band);
  inner += `<path d="M0,${band}H${w}M0,${h - band}H${w}" stroke="${trim}" stroke-width="2.4"/><path d="M0,${band + 3}H${w}M0,${h - band - 3}H${w}" stroke="#000" stroke-width="1.2" opacity=".5"/>`;
  inner += k.l(70, 56, 120, 56, 1, trim) + k.l(180, 56, 230, 56, 1, trim) + k.star4(150, 56, 8, { fill: trim, stroke: 'none' }) + k.c(126, 56, 2, jewel, 'none') + k.c(174, 56, 2, jewel, 'none');
  // ventana
  const ww = 176, wh = 264, wx = (w - ww) / 2, wy = 70;
  const outline = `M${wx},${wy + 22}Q${wx},${wy} ${wx + 22},${wy}H${wx + ww - 22}Q${wx + ww},${wy} ${wx + ww},${wy + 22}V${wy + wh}H${wx}Z`;
  const winClip = k.clipId(outline);
  inner += k.p(`M${wx - 7},${wy + 27}Q${wx - 7},${wy - 7} ${wx + 27},${wy - 7}H${wx + ww - 27}Q${wx + ww + 7},${wy - 7} ${wx + ww + 7},${wy + 27}V${wy + wh + 7}H${wx - 7}Z`, '#000', 'none', 0, 'opacity=".45"');
  // --- ilustración del espejo (coordenadas locales 176×264)
  let art = `<rect width="${ww}" height="${wh}" fill="${k.lg([[0, '#1c1448'], [0.55, '#0c0828'], [1, '#05031a']])}"/>`;
  for (let i = 0; i < 26; i++) { const a = (i * 360) / 26, [x1, y1] = polar(88, 128, 220, a - 3), [x2, y2] = polar(88, 128, 220, a + 3); art += `<path d="M88,128L${f1(x1)},${f1(y1)}L${f1(x2)},${f1(y2)}Z" fill="#b79bff" opacity=".1"/>`; }
  art += k.stars(4, 4, 168, 256, 40, 5, { c: '#e6dcff', big: 3, small: 0.9 });
  const gold = goldGrad(k);
  // base y patas
  art += k.p('M42,262L60,236H116L134,262Z', gold, '#000', 2) + k.p('M70,236L88,222L106,236Z', gold, '#000', 1.6);
  // marco ovalado barroco
  art += k.e(88, 128, 70, 98, 'none', '#000', 16) + k.e(88, 128, 70, 98, 'none', gold, 12) + k.e(88, 128, 76.5, 104.5, 'none', '#000', 2) + k.e(88, 128, 63.4, 91.4, 'none', '#000', 2);
  for (let i = 0; i < 24; i++) { const a = i * 15, x = 88 + Math.cos(rad(a)) * 70, y = 128 + Math.sin(rad(a)) * 98; art += k.c(x, y, 2.4, i % 2 ? '#fff1b8' : '#a31f29', '#000', 0.6); }
  // corona superior
  art += k.p('M62,34L68,14L80,26L88,8L96,26L108,14L114,34Q88,26 62,34Z', gold, '#000', 1.6) + k.c(88, 12, 3, '#e0434c', '#000', 0.8) + k.c(68, 16, 2, '#e0434c', '#000', 0.6) + k.c(108, 16, 2, '#e0434c', '#000', 0.6);
  // cristal
  const glassId = k.clipId('M88,36.6A63.4,91.4 0 1 0 88.01,36.6Z');
  let glass = `<rect x="20" y="30" width="136" height="200" fill="${k.lg([[0, '#f0f4ff'], [0.35, '#a8b4e8'], [0.7, '#4a56a0'], [1, '#1c1858']])}"/>`;
  glass += `<path d="M20,60Q60,40 90,90T156,120V230H20Z" fill="#fff" opacity=".1"/>`;
  glass += k.eye(88, 118, 76, { h: 17, iris: '#b3202e', c: '#0b0820', lashes: true, rays: 0, glow: false, pupil: '#0b0820' });
  glass += k.crescent(88, 66, 11, { rot: -90, fill: '#fff1b8', stroke: '#0b0820', w: 1, tone: 'd3' });
  for (let i = 0; i < 4; i++) glass += k.sm([[30 + i * 10, 170 + i * 12], [60, 176 + i * 10], [90, 168 + i * 12], [120, 176 + i * 10], [150, 170 + i * 12]], 0.7, '#fff', 'opacity=".35"');
  glass += `<g ${A('tcSweep', 5.2, { ease: 'ease-in-out' })}><path d="M-30,20L-4,20L60,240L34,240Z" fill="#fff" opacity=".42" transform="translate(30 0)"/></g>`;
  art += `<g clip-path="url(#${glassId})">${glass}</g>` + k.e(88, 128, 63.4, 91.4, 'none', '#000', 1.4) + k.p('M54,82Q60,60 80,48', 'none', '#fff', 2.4, 'opacity=".6"');
  for (let i = 0; i < 7; i++) art += `<g ${A('tcTwinkle', 2.4 + R() * 2, { delay: R() * 4, origin: 'c' })}>${k.star4(10 + R() * 156, 20 + R() * 220, 2.4 + R() * 2.6, { fill: '#fff', stroke: 'none', fat: 0.14 })}</g>`;
  inner += `<g clip-path="url(#${winClip})"><g transform="translate(${wx} ${wy})">${art}</g><rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" fill="${k.lg([[0, '#000', 0.35], [0.12, '#000', 0], [0.85, '#000', 0], [1, '#000', 0.45]])}"/></g>`;
  inner += k.p(outline, 'none', '#000', 5) + k.p(outline, 'none', metal, 3.4) + k.p(outline, 'none', trimLo, 0.8);
  for (const [x, y] of [[wx, wy + wh], [wx + ww, wy + wh], [wx + 4, wy + 6], [wx + ww - 4, wy + 6]]) inner += k.c(x, y, 5, jewel, '#000', 1) + k.c(x - 1.2, y - 1.4, 1.4, '#fff', 'none', 0, 'opacity=".8"');
  // cartela
  const cy = 372;
  inner += cartouche(k, w / 2, cy, 232, 46, 'EL ESPEJO', { size: 21 });
  inner += k.text(w / 2, cy - 12, 'SOBRE DE', 7.6, { c: T.fg, w: 700, ls: 3.4 });
  const cardsTxt = '3 OBJETOS · MARCOS, RETRATOS Y MÁS', cft = fit(cardsTxt, w - 70, 8.4, { ls: 2, min: 0.6 });
  inner += k.text(w / 2, h - band + 17, cardsTxt, cft.size, { c: trim, w: 700, ls: cft.ls, tl: cft.tl, ex: 'opacity=".95"' });
  inner += `<rect width="${w}" height="${h}" fill="${side}"/><rect width="${w}" height="${h}" fill="${shine}"/>`;
  inner += k.p(`M24,${band + 8}V${h - band - 8}`, 'none', '#fff', 2.4, 'opacity=".28"');
  inner += `<g ${A('tcTwinkle', 3, { origin: 'c' })}>${k.sparkle(48, 120, 4, '#fff')}</g><g ${A('tcTwinkle', 3.6, { delay: 1, origin: 'c' })}>${k.sparkle(260, 300, 3, '#fff')}</g><g ${A('tcTwinkle', 2.8, { delay: 2, origin: 'c' })}>${k.sparkle(244, 92, 2.4, '#fff')}</g>`;
  g += `<g clip-path="url(#${bodyId})">${inner}</g>`;
  g += `<path d="${body}" fill="none" stroke="#000" stroke-width="2.6"/><path d="${body}" fill="none" stroke="${trim}" stroke-width=".9" opacity=".7"/>`;
  s += `<g transform="translate(10 10)">${g}</g>`;
  return svgWrap(c, { vb: '0 0 320 460', label: 'Sobre del Espejo', body: s });
}
