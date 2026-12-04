// «El Oráculo» · arte de la máquina (grabado místico): cuerpo, marquesina, marco de rodillos, panel, palanca, vela, telones y suelo.
// SVG generado por código, SIN <text> (el rótulo lo pone el HTML con Cinzel). Cada pieza es una imagen estática: la animación
// (luces, llamas, palanca) vive en CSS con transform/opacity, nunca en filtros. Ids únicos con uid() y memoizado con memoArt.
import { f1 } from '../core.js';
import { memoArt } from '../cache.js';

const G_HI = '#fff0b8', G_1 = '#f1c964', G_2 = '#b98524', G_3 = '#7a5214', G_4 = '#3a2505';

function defs(parts) { return `<defs>${parts.join('')}</defs>`; }
function lg(id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) { return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`; }
function rg(id, stops, cx = 0.5, cy = 0.5, r = 0.5) { return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`; }
const svg = (w, h, body, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" ${extra} aria-hidden="true">${body}</svg>`;
const star4 = (x, y, r, fill = '#f6dc8c', stroke = '#2a1a05', w = 0.8) => {
  const a = r * 0.28;
  return `<path d="M${f1(x)},${f1(y - r)}Q${f1(x + a)},${f1(y - a)} ${f1(x + r)},${f1(y)}Q${f1(x + a)},${f1(y + a)} ${f1(x)},${f1(y + r)}Q${f1(x - a)},${f1(y + a)} ${f1(x - r)},${f1(y)}Q${f1(x - a)},${f1(y - a)} ${f1(x)},${f1(y - r)}Z" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
};

/** Trama de buril (líneas finas cruzadas) para el cuerpo de la máquina. */
function hatch(id, c = '#d9aa45', a = 0.09) {
  return `<pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M0,3.5H7" stroke="${c}" stroke-width=".6" opacity="${a}"/><path d="M3.5,0V7" stroke="${c}" stroke-width=".4" opacity="${a * 0.6}"/></pattern>`;
}

/** Fondo de la sala: telones granates con pliegues, arco oscuro, brillo de escenario. Se estira a toda la vista (slice). */
export const roomSVG = memoArt(function roomSVG() {
  const d = [
    rg('rb', [[0, '#2a1634'], [0.5, '#130a1c'], [1, '#050307']], 0.5, 0.42, 0.85),
    lg('cl', [[0, '#3a0a14'], [0.18, '#7a1426'], [0.3, '#4a0b18'], [0.46, '#8a1830'], [0.6, '#3c0912'], [0.8, '#6a1022'], [1, '#2a060c']], 0, 0, 1, 0),
    lg('cr', [[0, '#2a060c'], [0.2, '#6a1022'], [0.4, '#3c0912'], [0.54, '#8a1830'], [0.7, '#4a0b18'], [0.82, '#7a1426'], [1, '#3a0a14']], 0, 0, 1, 0),
    lg('cs', [[0, '#000', 0.55], [0.35, '#000', 0], [1, '#000', 0.7]], 0, 0, 0, 1),
    lg('fl', [[0, '#0d0812'], [1, '#1d1226']], 0, 0, 0, 1),
    rg('fg', [[0, '#e8c56d', 0.25], [1, '#e8c56d', 0]], 0.5, 0.5, 0.5),
    hatch('ht', '#b8913f', 0.1),
  ];
  let b = `<rect width="1600" height="1000" fill="url(#rb)"/><rect width="1600" height="1000" fill="url(#ht)" opacity=".7"/>`;
  // rayos suaves del escenario
  for (let i = 0; i < 13; i++) { const a = -Math.PI / 2 + (i - 6) * 0.17; b += `<path d="M800,-40L${f1(800 + Math.cos(a) * 1300)},${f1(-40 + Math.sin(a) * -1300 * -1)}L${f1(800 + Math.cos(a + 0.05) * 1300)},${f1(-40 + Math.sin(a + 0.05) * -1300 * -1)}Z" fill="#e8c56d" opacity=".025"/>`; }
  b += `<ellipse cx="800" cy="520" rx="760" ry="430" fill="url(#fg)" opacity=".5"/>`;
  // arco de proscenio
  b += `<path d="M0,0H1600V190Q800,40 0,190Z" fill="#0a0610" opacity=".85"/><path d="M0,190Q800,40 1600,190" fill="none" stroke="#b8913f" stroke-width="3" opacity=".7"/><path d="M0,200Q800,52 1600,200" fill="none" stroke="#e8c56d" stroke-width="1" opacity=".35"/>`;
  for (let i = 0; i < 7; i++) b += star4(220 + i * 193, 118 - Math.abs(i - 3) * -8 + Math.abs(i - 3) * 6 - 10, 8 - Math.abs(i - 3) * 0.6, '#e8c56d', '#2a1a05', 0.5).replace('<path', '<path opacity=".55"');
  // telones
  const curtain = (x0, w, id, flip) => {
    let s = `<path d="M${x0},0H${x0 + w}Q${x0 + w + (flip ? -26 : 26)},500 ${x0 + w + (flip ? -8 : 8)},1000H${x0}Z" fill="url(#${id})"/>`;
    for (let i = 1; i < 6; i++) { const x = x0 + (w / 6) * i; s += `<path d="M${f1(x)},0Q${f1(x + (flip ? -9 : 9))},500 ${f1(x + (flip ? -3 : 3))},1000" stroke="#000" stroke-width="3" opacity=".22" fill="none"/><path d="M${f1(x + 5)},0Q${f1(x + 14 * (flip ? -1 : 1))},500 ${f1(x + 8 * (flip ? -1 : 1))},1000" stroke="#ffb0c0" stroke-width="1.4" opacity=".08" fill="none"/>`; }
    s += `<path d="M${x0},0H${x0 + w}V1000H${x0}Z" fill="url(#cs)"/>`;
    return s;
  };
  b += curtain(-10, 235, 'cl', false) + curtain(1375, 235, 'cr', true);
  // borlas doradas
  for (const x of [225, 1385]) { b += `<path d="M${x},300Q${x - 20},330 ${x - 4},360M${x},300Q${x + 20},330 ${x + 4},360" stroke="#e8c56d" stroke-width="2.4" fill="none"/><circle cx="${x}" cy="296" r="9" fill="#d9aa45" stroke="#2a1a05" stroke-width="1.2"/>`; for (let k = 0; k < 9; k++) b += `<path d="M${x},362q${(k - 4) * 3},34 ${(k - 4) * 4.6},68" stroke="#d9aa45" stroke-width="1.6" fill="none"/>`; }
  // suelo de mármol en perspectiva
  b += `<path d="M0,820Q800,790 1600,820V1000H0Z" fill="url(#fl)"/>`;
  for (let i = 0; i < 12; i++) { const x = (i / 11) * 1600; b += `<path d="M${f1(800 + (x - 800) * 0.35)},806L${f1(800 + (x - 800) * 1.6)},1000" stroke="#b8913f" stroke-width="1" opacity=".13"/>`; }
  for (let i = 1; i < 6; i++) b += `<path d="M0,${f1(806 + i * i * 6.4)}H1600" stroke="#b8913f" stroke-width="1" opacity="${f1(0.06 + i * 0.02)}"/>`;
  b += `<path d="M0,820Q800,790 1600,820" fill="none" stroke="#e8c56d" stroke-width="2" opacity=".35"/>`;
  return svg(1600, 1000, defs(d) + b, 'preserveAspectRatio="xMidYMid slice"');
});

/** Cuerpo de la máquina (vista frontal): laca oscura con filigrana, marquesina arqueada y hueco de la ventana de rodillos.
 *  w,h = tamaño; win = {x,y,w,h} hueco de los rodillos (en coords de la máquina); marq = altura de la marquesina. */
export const cabinetSVG = memoArt(function cabinetSVG(w, h, win, marq) {
  const d = [
    lg('bd', [[0, '#2c1840'], [0.35, '#1a0e28'], [1, '#0b0612']], 0, 0, 0, 1),
    lg('sh', [[0, '#fff', 0.1], [0.12, '#fff', 0.02], [0.5, '#000', 0], [1, '#000', 0.35]], 0, 0, 0, 1),
    lg('gd', [[0, G_HI], [0.25, G_1], [0.55, G_2], [0.8, '#e2b04a'], [1, G_3]], 0, 0, 1, 1),
    lg('gv', [[0, G_HI], [0.3, G_1], [0.6, G_2], [1, G_3]], 0, 0, 0, 1),
    hatch('hc', '#e8c56d', 0.12),
    rg('vg', [[0, '#000', 0], [0.7, '#000', 0.15], [1, '#000', 0.55]], 0.5, 0.45, 0.78),
  ];
  const r = 34, top = 6;
  const body = `M${r},${top}H${w - r}Q${w - 6},${top} ${w - 6},${r + top}V${h - 24}Q${w - 6},${h - 6} ${w - 24},${h - 6}H24Q6,${h - 6} 6,${h - 24}V${r + top}Q6,${top} ${r},${top}Z`;
  let b = `<path d="${body}" fill="url(#bd)"/><path d="${body}" fill="url(#hc)"/>`;
  // filigrana: arcos concéntricos tras la marquesina y paneles
  for (let i = 0; i < 4; i++) b += `<path d="M${40 + i * 26},${marq}Q${w / 2},${marq - 120 - i * 14} ${w - 40 - i * 26},${marq}" fill="none" stroke="#e8c56d" stroke-width="${f1(1.4 - i * 0.25)}" opacity="${f1(0.28 - i * 0.05)}"/>`;
  // tallo central y roleos laterales
  for (const sx of [1, -1]) {
    const x0 = sx > 0 ? 34 : w - 34;
    b += `<path d="M${x0},${win.y + 20}V${win.y + win.h - 20}" stroke="url(#gv)" stroke-width="3" opacity=".8"/>`;
    for (let k = 0; k < 7; k++) { const y = win.y + 50 + k * ((win.h - 100) / 6); b += `<path d="M${x0},${f1(y)}q${sx * 12},-14 ${sx * 24},0q${sx * -12},14 ${sx * -24},0Z" fill="none" stroke="#e8c56d" stroke-width="1.2" opacity=".6"/>` + star4(x0, y, 4, '#e8c56d', 'none', 0); }
  }
  b += `<path d="${body}" fill="url(#sh)"/><path d="${body}" fill="url(#vg)"/>`;
  // marco dorado exterior (bisel doble)
  b += `<path d="${body}" fill="none" stroke="url(#gd)" stroke-width="7"/><path d="${body}" fill="none" stroke="#000" stroke-width="1.5" opacity=".6" transform="translate(0 0)"/>`;
  b += `<path d="M${r + 4},${top + 9}H${w - r - 4}Q${w - 15},${top + 9} ${w - 15},${r + top + 4}V${h - 33}Q${w - 15},${h - 15} ${w - 33},${h - 15}H33Q15,${h - 15} 15,${h - 33}V${r + top + 4}Q15,${top + 9} ${r + 4},${top + 9}Z" fill="none" stroke="#e8c56d" stroke-width="1" opacity=".55"/>`;
  // separador marquesina / ventana
  b += `<path d="M20,${marq}H${w - 20}" stroke="url(#gv)" stroke-width="5"/><path d="M20,${marq + 5}H${w - 20}" stroke="#000" stroke-width="1.4" opacity=".6"/>`;
  // esquinas
  for (const [x, y] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) b += star4(x, y, 9, '#f6dc8c', '#2a1a05', 0.7);
  return svg(w, h, defs(d) + b);
}, { key: (w, h, win, marq) => [w, h, win.x, win.y, win.w, win.h, marq].join(':') });

/** Marco dorado de la ventana de rodillos (con hueco). w,h = tamaño exterior; pad = grosor del marco. */
export const windowFrameSVG = memoArt(function windowFrameSVG(w, h, pad) {
  const d = [
    lg('g1', [[0, G_HI], [0.22, G_1], [0.5, G_2], [0.78, '#e2b04a'], [1, G_3]], 0, 0, 1, 1),
    lg('g2', [[0, G_3], [0.4, G_2], [0.7, G_1], [1, G_HI]], 0, 0, 1, 1),
    lg('ins', [[0, '#000', 0.85], [0.1, '#000', 0.3], [0.3, '#000', 0]], 0, 0, 0, 1),
  ];
  const ro = 26, ri = 10;
  const outer = `M${ro},0H${w - ro}Q${w},0 ${w},${ro}V${h - ro}Q${w},${h} ${w - ro},${h}H${ro}Q0,${h} 0,${h - ro}V${ro}Q0,0 ${ro},0Z`;
  const inner = `M${pad + ri},${pad}H${w - pad - ri}Q${w - pad},${pad} ${w - pad},${pad + ri}V${h - pad - ri}Q${w - pad},${h - pad} ${w - pad - ri},${h - pad}H${pad + ri}Q${pad},${h - pad} ${pad},${h - pad - ri}V${pad + ri}Q${pad},${pad} ${pad + ri},${pad}Z`;
  let b = `<path d="${outer} ${inner}" fill-rule="evenodd" fill="url(#g1)"/>`;
  // biseles
  b += `<path d="${inner}" fill="none" stroke="#000" stroke-width="3" opacity=".7"/><path d="${outer}" fill="none" stroke="${G_4}" stroke-width="2"/>`;
  b += `<path d="M${ro + 2},5H${w - ro - 2}" stroke="#fff" stroke-width="1.6" opacity=".7"/><path d="M${pad + ri},${pad - 5}H${w - pad - ri}" stroke="#fff" stroke-width="1" opacity=".35"/>`;
  // acanaladura central del marco
  const mid = `M${ro + 6},${pad / 2 + 1}H${w - ro - 6}`;
  b += `<path d="${mid}" stroke="${G_3}" stroke-width="1.4" opacity=".8"/><path d="M${ro + 6},${h - pad / 2 - 1}H${w - ro - 6}" stroke="${G_3}" stroke-width="1.4" opacity=".8"/>`;
  b += `<path d="M${pad / 2 + 1},${ro + 6}V${h - ro - 6}" stroke="${G_3}" stroke-width="1.4" opacity=".8"/><path d="M${w - pad / 2 - 1},${ro + 6}V${h - ro - 6}" stroke="${G_3}" stroke-width="1.4" opacity=".8"/>`;
  // joyas a lo largo del marco superior e inferior
  for (let i = 0; i < 9; i++) {
    const x = ro + 22 + (i / 8) * (w - 2 * ro - 44), col = i % 2 ? '#c0182c' : '#2a78d8';
    for (const y of [pad / 2 + 1, h - pad / 2 - 1]) b += `<circle cx="${f1(x)}" cy="${f1(y)}" r="4.4" fill="${col}" stroke="${G_4}" stroke-width=".9"/><circle cx="${f1(x - 1.3)}" cy="${f1(y - 1.4)}" r="1.3" fill="#fff" opacity=".75"/>`;
  }
  // esquinas ornamentales
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) {
    b += `<g transform="translate(${x} ${y}) scale(${sx} ${sy})"><path d="M4,40Q4,4 40,4" fill="none" stroke="${G_HI}" stroke-width="2.4"/><path d="M12,50Q12,12 50,12" fill="none" stroke="${G_4}" stroke-width="1.2"/><circle cx="22" cy="22" r="9" fill="url(#g2)" stroke="${G_4}" stroke-width="1.2"/>${star4(22, 22, 6.4, '#fff0b8', G_4, 0.6)}</g>`;
  }
  // sombra interior (profundidad de la ventana)
  b += `<path d="${inner}" fill="url(#ins)"/>`;
  return svg(w, h, defs(d) + b);
});

/** Panel inferior (bandeja de controles): cuero oscuro con filo dorado. */
export const trayChassisSVG = memoArt(function trayChassisSVG(w, h) {
  const d = [lg('tg', [[0, '#3a2250'], [0.5, '#1d1030'], [1, '#0d0716']], 0, 0, 0, 1), lg('tr', [[0, G_HI], [0.3, G_1], [0.65, G_2], [1, G_3]], 0, 0, 0, 1), hatch('th', '#e8c56d', 0.1)];
  const p = `M18,0H${w - 18}Q${w},0 ${w},18V${h - 18}Q${w},${h} ${w - 18},${h}H18Q0,${h} 0,${h - 18}V18Q0,0 18,0Z`;
  let b = `<path d="${p}" fill="url(#tg)"/><path d="${p}" fill="url(#th)"/><path d="M6,3H${w - 6}" stroke="#fff" stroke-width="1.4" opacity=".35"/>`;
  b += `<path d="${p}" fill="none" stroke="url(#tr)" stroke-width="3.6"/><path d="M12,10H${w - 12}Q${w - 8},10 ${w - 8},14V${h - 14}Q${w - 8},${h - 10} ${w - 12},${h - 10}H12Q8,${h - 10} 8,${h - 14}V14Q8,10 12,10Z" fill="none" stroke="#e8c56d" stroke-width=".8" opacity=".5"/>`;
  return svg(w, h, defs(d) + b);
});

/** Marquesina: placa arqueada con filo dorado y ornamentos; los focos son HTML (dos capas, solo opacity). w×h. */
export const marqueeSVG = memoArt(function marqueeSVG(w, h) {
  const d = [
    lg('mg', [[0, '#52286e'], [0.45, '#2a1244'], [1, '#12081e']], 0, 0, 0, 1),
    lg('mr', [[0, G_HI], [0.3, G_1], [0.6, G_2], [1, G_3]], 0, 0, 0, 1),
    rg('mh', [[0, '#ffd36a', 0.34], [1, '#ffd36a', 0]], 0.5, 0.55, 0.55),
    hatch('mp', '#e8c56d', 0.12),
  ];
  const sag = Math.min(46, h * 0.28);
  const p = `M14,${h - 6}V${sag + 14}Q14,${sag - 2} ${w * 0.12},${sag - 14}Q${w / 2},${-sag * 0.9} ${w * 0.88},${sag - 14}Q${w - 14},${sag - 2} ${w - 14},${sag + 14}V${h - 6}Z`;
  let b = `<path d="${p}" fill="url(#mg)"/><path d="${p}" fill="url(#mp)"/><ellipse cx="${w / 2}" cy="${h * 0.55}" rx="${w * 0.4}" ry="${h * 0.5}" fill="url(#mh)"/>`;
  // rayos
  for (let i = 0; i < 17; i++) { const a = Math.PI + (i / 16) * Math.PI; b += `<path d="M${w / 2},${h * 0.95}L${f1(w / 2 + Math.cos(a) * w * 0.7)},${f1(h * 0.95 + Math.sin(a) * h * 1.6)}" stroke="#e8c56d" stroke-width="1" opacity=".09"/>`; }
  b += `<path d="${p}" fill="none" stroke="url(#mr)" stroke-width="6"/><path d="${p}" fill="none" stroke="#000" stroke-width="1.2" opacity=".6" transform="translate(0 2)"/>`;
  const q = `M26,${h - 10}V${sag + 18}Q26,${sag + 2} ${w * 0.13},${sag - 8}Q${w / 2},${-sag * 0.72} ${w * 0.87},${sag - 8}Q${w - 26},${sag + 2} ${w - 26},${sag + 18}V${h - 10}`;
  b += `<path d="${q}" fill="none" stroke="#e8c56d" stroke-width="1" opacity=".6"/>`;
  // luna creciente y estrellas del remate
  b += `<g transform="translate(${w / 2} ${f1(sag * 0.12 + 8)})"><circle r="15" fill="url(#mr)" stroke="${G_4}" stroke-width="1.2"/><circle cx="6" cy="-2" r="12" fill="#2a1244"/>${star4(11, -8, 5, '#fff0b8', G_4, 0.5)}</g>`;
  for (const x of [w * 0.1, w * 0.9]) b += star4(x, h * 0.62, 11, '#f6dc8c', G_4, 0.7);
  return svg(w, h, defs(d) + b);
});

/** Foco (bombilla) apagado y encendido, para las dos capas de opacidad. */
export const bulbSVG = memoArt(function bulbSVG(on) {
  const d = [rg('bo', on ? [[0, '#fff'], [0.35, '#ffe9a0'], [0.7, '#f1b93a'], [1, '#9a5d08']] : [[0, '#a8864a'], [0.6, '#5a3d12'], [1, '#2a1a05']], 0.4, 0.38, 0.65)];
  const glow = on ? `<circle cx="16" cy="16" r="15" fill="#ffd36a" opacity=".38"/><circle cx="16" cy="16" r="10.5" fill="#ffe08a" opacity=".35"/>` : '';
  return svg(32, 32, defs(d) + glow + `<circle cx="16" cy="16" r="7" fill="url(#bo)" stroke="#2a1a05" stroke-width="1.2"/><circle cx="13.6" cy="13.5" r="2" fill="#fff" opacity="${on ? 0.9 : 0.35}"/>`);
});

/** Vela (sin llama): candelabro dorado con cera derretida; la llama es HTML animado. 80×200 */
export const candleSVG = memoArt(function candleSVG() {
  const d = [lg('cw', [[0, '#9a8d68'], [0.3, '#fff3d0'], [0.62, '#eadfb4'], [1, '#a89a6a']], 0, 0, 1, 0), lg('cg', [[0, G_HI], [0.3, G_1], [0.6, G_2], [1, G_3]], 0, 0, 1, 0)];
  let b = `<path d="M40,196Q16,196 14,186Q14,178 28,176H52Q66,178 66,186Q64,196 40,196Z" fill="url(#cg)" stroke="${G_4}" stroke-width="1.4"/>`;
  b += `<path d="M34,176Q30,164 36,152H44Q50,164 46,176Z" fill="url(#cg)" stroke="${G_4}" stroke-width="1.2"/><ellipse cx="40" cy="150" rx="22" ry="6" fill="url(#cg)" stroke="${G_4}" stroke-width="1.2"/>`;
  b += `<path d="M26,146V70Q26,66 30,66H50Q54,66 54,70V146Q54,152 40,152Q26,152 26,146Z" fill="url(#cw)" stroke="#6a5a30" stroke-width="1.2"/>`;
  b += `<path d="M28,70Q34,80 36,72Q38,92 42,74Q46,84 52,70Q50,64 40,64Q30,64 28,70Z" fill="#fff8e0" stroke="#6a5a30" stroke-width="1"/><path d="M30,100Q32,116 34,100M46,110Q48,130 50,108" stroke="#c9bc8a" stroke-width="2" fill="none" opacity=".8"/>`;
  b += `<path d="M40,66V58" stroke="#2a1a05" stroke-width="2"/>`;
  return svg(80, 200, defs(d) + b);
});

/** Palanca: base (placa) y brazo con bola. Se montan por separado para poder tirar del brazo en 3D. */
export const leverBaseSVG = memoArt(function leverBaseSVG() {
  const d = [lg('lb', [[0, G_HI], [0.3, G_1], [0.65, G_2], [1, G_3]], 0, 0, 1, 1), rg('lr', [[0, '#5a4630'], [1, '#1a1008']], 0.4, 0.36, 0.7)];
  let b = `<path d="M10,150Q10,140 22,138H78Q90,140 90,150V190Q90,200 78,202H22Q10,200 10,190Z" fill="url(#lb)" stroke="${G_4}" stroke-width="2"/>`;
  b += `<path d="M18,148H82M18,192H82" stroke="${G_4}" stroke-width="1" opacity=".6"/>` + star4(50, 170, 13, '#fff0b8', G_4, 0.8);
  b += `<ellipse cx="50" cy="144" rx="27" ry="12" fill="url(#lb)" stroke="${G_4}" stroke-width="1.6"/><ellipse cx="50" cy="143" rx="17" ry="7" fill="url(#lr)" stroke="${G_4}" stroke-width="1"/>`;
  return svg(100, 210, defs(d) + b);
});
export const leverArmSVG = memoArt(function leverArmSVG() {
  const d = [lg('ls', [[0, '#5a6a80'], [0.3, '#f4f8ff'], [0.55, '#b6c4d6'], [1, '#3f4d63']], 0, 0, 1, 0), rg('lk', [[0, '#ffb0b0'], [0.25, '#e2263a'], [0.75, '#8e0a1a'], [1, '#3a0408']], 0.36, 0.32, 0.75)];
  let b = `<rect x="43" y="52" width="14" height="150" rx="6" fill="url(#ls)" stroke="#222c3c" stroke-width="1.4"/>`;
  b += `<rect x="40" y="186" width="20" height="14" rx="4" fill="${G_2}" stroke="${G_4}" stroke-width="1.2"/>`;
  b += `<circle cx="50" cy="38" r="34" fill="url(#lk)" stroke="#2a0408" stroke-width="2.4"/><ellipse cx="40" cy="24" rx="12" ry="8" fill="#fff" opacity=".6" transform="rotate(-30 40 24)"/><circle cx="50" cy="38" r="33" fill="none" stroke="#fff" stroke-width="1" opacity=".2"/>`;
  return svg(100, 210, defs(d) + b);
});

/** Botón redondo del panel (tamaño libre): disco dorado con tapa de color. kind: gold | red | teal | violet */
export const buttonSVG = memoArt(function buttonSVG(kind = 'gold') {
  const cols = { gold: ['#fff0b8', '#e8b94a', '#8a5a10', '#3a2505'], red: ['#ffb0b8', '#d3243c', '#6e0a18', '#2a0408'], teal: ['#c8fff4', '#2ec9b4', '#0b6a60', '#04201e'], violet: ['#e6c8ff', '#8a46d6', '#3c1670', '#14062a'] }[kind] || [];
  const d = [rg('bb', [[0, cols[0]], [0.35, cols[1]], [0.85, cols[2]], [1, cols[3]]], 0.4, 0.32, 0.8), lg('br', [[0, G_HI], [0.5, G_2], [1, G_3]], 0, 0, 1, 1)];
  const b = `<circle cx="60" cy="64" r="56" fill="#000" opacity=".5"/><circle cx="60" cy="60" r="56" fill="url(#br)" stroke="${G_4}" stroke-width="2"/><circle cx="60" cy="60" r="46" fill="url(#bb)" stroke="${G_4}" stroke-width="1.6"/><ellipse cx="48" cy="38" rx="22" ry="12" fill="#fff" opacity=".42" transform="rotate(-24 48 38)"/><circle cx="60" cy="60" r="44" fill="none" stroke="#fff" stroke-width="1" opacity=".2"/>`;
  return svg(120, 124, defs(d) + b);
}, { key: (k) => k });

/** Muro lateral (pared de la máquina vista en escorzo): estrecha, con trama y filo. w×h */
export const sideWallSVG = memoArt(function sideWallSVG(w, h) {
  const d = [lg('sw', [[0, '#3a2252'], [0.5, '#1b0f2c'], [1, '#08040f']], 0, 0, 1, 0), hatch('sp', '#e8c56d', 0.14), lg('se', [[0, G_HI], [0.5, G_2], [1, G_3]], 0, 0, 0, 1)];
  let b = `<rect width="${w}" height="${h}" fill="url(#sw)"/><rect width="${w}" height="${h}" fill="url(#sp)"/>`;
  for (let k = 0; k < 8; k++) b += `<path d="M${w * 0.15},${f1(h * (0.1 + k * 0.115))}H${w * 0.85}" stroke="#e8c56d" stroke-width="1" opacity=".25"/>`;
  b += `<rect x="0" y="0" width="${w}" height="${h}" fill="none" stroke="url(#se)" stroke-width="5"/>`;
  return svg(w, h, defs(d) + b);
});

/** Llave de los iconos del panel (24×24, trazo dorado): paytable, odds, history, missions, sound, shield. */
export const GLYPHS = {
  pay: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" fill="none"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  odds: '<circle cx="12" cy="12" r="9" fill="none"/><path d="M12 12V6M12 12l4 3"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  history: '<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" fill="none"/><path d="M12 8v4l3 2"/>',
  quests: '<path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.4 6.8 19.2l1-5.9L3.5 9.2l5.9-.8z" fill="none"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9z" fill="none"/><path d="M16 9c1.6 1.6 1.6 4.4 0 6M18.5 6.5c3 3 3 8 0 11"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9z" fill="none"/><path d="M16 9l5 6M21 9l-5 6"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.4 8.4-8 9-4.6-.6-8-4-8-9V6z" fill="none"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  back: '<path d="M15 5l-7 7 7 7" fill="none"/>',
  eye: '<path d="M2 12q10-14 20 0q-10 14-20 0z" fill="none"/><circle cx="12" cy="12" r="3.2"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z" fill="none"/><path d="M10 21h4"/>',
};
export const glyph = (name, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[name] || ''}</svg>`;

/** Galería de revisión visual (shared/art/slots/gallery.html?only=cabinet). */
export function gallery(sec) {
  const put = (d, label, html, style = '') => { const f = document.createElement('figure'); f.style.cssText = style; f.innerHTML = html + label; d.append(f); };
  const d = sec('Máquina');
  put(d, 'marquesina', marqueeSVG(900, 150), 'width:640px;background:#111');
  put(d, 'marco ventana', windowFrameSVG(838, 480, 24), 'width:640px;background:#111');
  put(d, 'panel', trayChassisSVG(900, 130), 'width:640px;background:#111');
  put(d, 'cuerpo', cabinetSVG(980, 790, { x: 70, y: 170, w: 838, h: 480 }, 160), 'width:300px;background:#111');
  put(d, 'vela', candleSVG(), 'width:90px');
  put(d, 'palanca base', leverBaseSVG(), 'width:100px'); put(d, 'palanca brazo', leverArmSVG(), 'width:100px');
  for (const k of ['gold', 'red', 'teal', 'violet']) put(d, k, buttonSVG(k), 'width:80px');
  put(d, 'foco off', bulbSVG(false), 'width:40px'); put(d, 'foco on', bulbSVG(true), 'width:40px');
  put(d, 'sala', roomSVG(), 'width:640px');
  put(d, 'muro', sideWallSVG(120, 400), 'width:80px');
}
