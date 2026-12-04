// Construcción de la máquina 2.5D «El Oráculo»: capas con perspectiva CSS, marquesina con focos, ventana de rodillos, bandeja de
// controles, palanca, velas. Dos disposiciones de diseño (ancha y alta) con tamaño fijo en píxeles de diseño; el escenario se escala.
import { h } from '../ui.js';
import { svgImageUrl } from '../../shared/art/cache.js';
import { roomSVG, cabinetSVG, windowFrameSVG, trayChassisSVG, marqueeSVG, bulbSVG, candleSVG, leverBaseSVG, leverArmSVG, buttonSVG, sideWallSVG, glyph } from '../../shared/art/slots/cabinet.js';
import { LINES } from '../../shared/slots.js';

const url = (svg) => svgImageUrl(svg, { allowText: true });
const img = (svg, cls = 'sl-img', style = '') => h('img', { class: cls, src: url(svg), alt: '', draggable: 'false', decoding: 'async', style });

/** Disposiciones de diseño. Todas las medidas en píxeles de diseño. */
export const LAYOUTS = {
  wide: {
    key: 'wide', W: 1280, H: 814,
    cab: { x: 150, y: 4, w: 980, h: 806 },
    marq: { x: 28, y: 14, w: 924, h: 170 },
    win: { x: 71, y: 192, w: 838, h: 482, pad: 24 },
    cell: { w: 150, h: 144, gap: 10, sym: 134 },
    tray: { x: 40, y: 686, w: 900, h: 108 },
    lever: { x: 1150, y: 400 },
    candles: [[48, 572, 1.0], [1182, 620, 1.0], [50, 64, 0.8], [1176, 64, 0.8]],
    util: { x: 18, y: 364, dir: 'col', labels: true },   // entre las dos velas izquierdas (la de arriba cuelga hasta y≈345), sin taparlas
    // controles dentro de la bandeja (coordenadas locales)
    ctl: {
      lines: { x: 22, y: 12 }, per: { x: 190, y: 12 }, total: { x: 358, y: 12 }, win: { x: 460, y: 6, w: 260, h: 100 }, bal: { x: 24, y: 64 },
      spin: { x: 768, y: -8 },
    },
    tall: false,
  },
  tall: {
    key: 'tall', W: 720, H: 1240,
    cab: { x: 10, y: 4, w: 700, h: 1232 },
    marq: { x: 20, y: 14, w: 660, h: 210 },
    win: { x: 21, y: 236, w: 658, h: 382, pad: 20 },
    cell: { w: 118, h: 114, gap: 7, sym: 106 },
    tray: { x: 20, y: 630, w: 660, h: 400 },
    lever: { x: 612, y: 640 },
    candles: [[14, 1070, 1.1], [650, 1070, 1.1]],
    util: { x: 100, y: 1052, dir: 'row', labels: true, w: 520 },   // centrada entre las dos velas (x 14 y 650), sin taparlas
    ctl: { win: { x: 20, y: 18, w: 420, h: 100 }, lines: { x: 20, y: 134 }, per: { x: 20, y: 214 }, total: { x: 276, y: 150 }, bal: { x: 20, y: 300 }, spin: { x: 466, y: 134 } },
    tall: true,
  },
};

/**
 * Disposición propia para móvil (pantalla ≤ 820 px o apaisada de teléfono): se calcula con el tamaño REAL de la vista, así que
 * la máquina se muestra a escala ~1 (texto y botones legibles) en vez de reducir la máquina de escritorio entera.
 * Vertical: marquesina compacta, rodillos a ancho completo, fila de iconos y controles grandes abajo. Horizontal: rodillos | controles.
 */
export function mobileLayout(vw, vh) {
  vw = Math.round(vw); vh = Math.round(vh);
  if (vw < vh) {
    const mh = Math.round(Math.min(118, Math.max(92, vh * 0.13))), pad = 12, gap = 4, wx = 8;
    const cw = Math.floor((vw - 2 * wx - 2 * pad - 4 * gap) / 5);
    const winY = 14 + mh + 10, utilH = 46;
    const hfit = Math.floor((vh - winY - 2 * pad - utilH - 16 - 290) / 3);
    const ch = Math.max(48, Math.min(cw + 2, hfit)), cwf = Math.min(cw, ch + 2);
    const winH = 3 * ch + 2 * pad, utilY = winY + winH + 8, trayY = utilY + utilH + 8, trayH = vh - trayY - 8, tw = vw - 20;
    const sp = Math.max(96, Math.min(200, trayH - 176 - 8)), half = Math.floor((tw - 36) / 2);
    return {
      key: 'mobp', mob: 'p', W: vw, H: vh, cab: { x: 0, y: 0, w: vw, h: vh },
      marq: { x: 14, y: 14, w: vw - 28, h: mh }, win: { x: wx, y: winY, w: vw - 2 * wx, h: winH, pad },
      cell: { w: cwf, h: ch, gap, sym: Math.max(40, Math.min(cwf, ch) - 6) },
      tray: { x: 10, y: trayY, w: tw, h: trayH }, lever: { x: -200, y: 0 }, candles: [],
      util: { x: 10, y: utilY, dir: 'row', icons: true, w: tw },
      ctl: { win: { x: 12, y: 10, w: tw - 24, h: 72 }, lines: { x: 12, y: 92, w: half }, per: { x: 24 + half, y: 92, w: half },
        total: { x: 12, y: 166 + Math.max(0, Math.floor((trayH - 166 - sp * 1.03 - 12) / 2)) + Math.max(0, (sp - 66) / 2), w: tw - sp - 36 }, spin: { x: tw - sp - 12, y: 166 + Math.max(0, Math.floor((trayH - 166 - sp * 1.03 - 12) / 2)), w: sp, h: Math.round(sp * 1.03) } },
      tall: false,
    };
  }
  const mh = 58, pad = 10, gap = 4, winY = 6 + mh + 6;
  const ch = Math.max(44, Math.floor((vh - winY - 6 - 2 * pad) / 3)), cw = Math.min(ch + 2, Math.floor((vw * 0.56 - 2 * pad - 4 * gap) / 5));
  const winW = 5 * cw + 4 * gap + 2 * pad, winH = 3 * ch + 2 * pad, rx = 8 + winW + 10, rw = vw - rx - 8, th = vh - 12;
  const sp = Math.max(84, Math.min(140, th - 214 - 8));
  return {
    key: 'mobl', mob: 'l', W: vw, H: vh, cab: { x: 0, y: 0, w: vw, h: vh },
    marq: { x: 14, y: 6, w: winW - 12, h: mh }, win: { x: 8, y: winY, w: winW, h: winH, pad },
    cell: { w: cw, h: ch, gap, sym: Math.max(40, Math.min(cw, ch) - 6) },
    tray: { x: rx, y: 6, w: rw, h: th }, lever: { x: -200, y: 0 }, candles: [],
    util: { x: rx + 6, y: 12, dir: 'row', icons: true, w: rw - 12 },
    ctl: { win: { x: 8, y: 56, w: rw - 16, h: 56 }, lines: { x: 8, y: 120, w: Math.floor((rw - 24) / 2) }, per: { x: 16 + Math.floor((rw - 24) / 2), y: 120, w: Math.floor((rw - 24) / 2) },
      total: { x: 8, y: 204 + Math.max(0, (sp - 56) / 2), w: rw - sp - 28 }, spin: { x: rw - sp - 8, y: 204, w: sp, h: Math.round(sp * 1.03) } },
    tall: false,
  };
}

export function bulbPositions(L) {
  const out = [];
  const m = L.marq, sag = Math.min(46, m.h * 0.28);
  // arco superior de la marquesina (curva de Bézier cuadrática simplificada) y laterales
  const N = 26;
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = 24 + t * (m.w - 48);
    const y = (sag + 4) - Math.sin(t * Math.PI) * (sag * 0.95);
    out.push([x, y + 6]);
  }
  const win = L.win;
  const ww = win.w, wh = win.h;
  const nx = Math.round(ww / 54), ny = Math.round(wh / 54);
  const bulbsWin = [];
  for (let i = 0; i <= nx; i++) bulbsWin.push([i / nx * (ww - 44) + 22, win.pad / 2 - 4], [i / nx * (ww - 44) + 22, wh - win.pad / 2 + 4]);
  for (let j = 1; j < ny; j++) bulbsWin.push([win.pad / 2 - 4, j / ny * (wh - 44) + 22], [ww - win.pad / 2 + 4, j / ny * (wh - 44) + 22]);
  return { marq: out, win: bulbsWin };
}

/** Un trazo de línea de pago (miniatura SVG) para la tabla de líneas. */
export function lineGlyph(idx, cw = 30, ch = 14) {
  const ln = LINES[idx];
  const pts = ln.map((row, r) => `${6 + r * cw},${5 + row * ch}`).join(' ');
  const dots = ln.map((row, r) => `<circle cx="${6 + r * cw}" cy="${5 + row * ch}" r="3" fill="#ffd36a"/>`).join('');
  return `<svg viewBox="0 0 ${12 + 4 * cw} ${10 + 2 * ch}" aria-hidden="true"><rect x="0" y="0" width="${12 + 4 * cw}" height="${10 + 2 * ch}" rx="4" fill="#0a0610" stroke="#4a3818"/><polyline points="${pts}" fill="none" stroke="#ffd36a" stroke-width="2" stroke-linejoin="round" opacity=".85"/>${dots}</svg>`;
}

export function buildMachine(L) {
  const R = {};
  const on = bulbSVG(true), off = bulbSVG(false);
  const bulbVars = `--on:url("${url(on)}");--off:url("${url(off)}")`;

  const stage = h('div.sl-stage.sl-' + L.key, { style: { width: L.W + 'px', height: L.H + 'px' } });
  const scene = h('div.sl-scene'); const rig = h('div.sl-rig'); const sway = h('div.sl-sway');
  rig.append(sway); scene.append(rig); stage.append(scene);
  R.stage = stage; R.rig = rig; R.sway = sway;

  // suelo/sombra bajo la máquina
  sway.append(h('div.sl-shadow', { style: { left: L.cab.x - 30 + 'px', top: L.cab.y + L.cab.h - 40 + 'px', width: L.cab.w + 60 + 'px', height: '70px' } }));

  // muros laterales (se ven al inclinar la cámara)
  const wallW = 130;
  sway.append(
    h('div.sl-wall.l', { style: { left: L.cab.x - wallW + 'px', top: L.cab.y + 10 + 'px', width: wallW + 'px', height: L.cab.h - 20 + 'px', backgroundImage: `url("${url(sideWallSVG(wallW, 400))}")` } }),
    h('div.sl-wall.r', { style: { left: L.cab.x + L.cab.w + 'px', top: L.cab.y + 10 + 'px', width: wallW + 'px', height: L.cab.h - 20 + 'px', backgroundImage: `url("${url(sideWallSVG(wallW, 400))}")` } }),
  );

  // cuerpo
  const cab = h('div.sl-cab', { style: { left: L.cab.x + 'px', top: L.cab.y + 'px', width: L.cab.w + 'px', height: L.cab.h + 'px' } });
  sway.append(cab);
  R.cab = cab;
  const winLocal = { x: L.win.x, y: L.win.y, w: L.win.w, h: L.win.h };
  cab.append(img(cabinetSVG(L.cab.w, L.cab.h, winLocal, L.marq.y + L.marq.h + 4), 'sl-img', `left:0;top:0;width:${L.cab.w}px;height:${L.cab.h}px`));

  // marquesina
  const m = L.marq;
  const marq = h('div.sl-marq', { style: { left: m.x + 'px', top: m.y + 'px', width: m.w + 'px', height: m.h + 'px' } });
  marq.append(h('div.plate', img(marqueeSVG(m.w, m.h), 'sl-img', `width:${m.w}px;height:${m.h}px`)));
  const bulbsM = h('div.sl-bulbs.m-idle', { style: bulbVars });
  const bp = bulbPositions(L);
  bp.marq.forEach(([x, y], k) => bulbsM.append(h('i.sl-bulb', { style: { left: x + 'px', top: y + 'px', '--k': k } })));
  marq.append(bulbsM);
  const title = h('div.ttl', 'EL ORÁCULO', h('small', 'Tragaperras de los arcanos'));
  const jpNum = h('div.num', '0');
  const jpWho = h('div.who', '');
  const jp = h('div.sl-jp', h('div.lab', 'Bote de los Amigos'), jpNum, jpWho);
  if (L.tall) { title.style.fontSize = '46px'; title.style.top = '10%'; jp.style.bottom = '8%'; jp.style.minWidth = '420px'; }
  if (L.mob) { stage.classList.add('sl-mob', 'sl-mob-' + L.mob); }
  marq.append(title, jp);
  cab.append(marq);
  R.marq = marq; R.bulbsM = bulbsM; R.jpNum = jpNum; R.jpWho = jpWho; R.jp = jp; R.title = title;

  // ventana de rodillos
  const wn = L.win;
  const win = h('div.sl-win', { style: { left: wn.x + 'px', top: wn.y + 'px', width: wn.w + 'px', height: wn.h + 'px' } });
  const well = h('div.well', { style: { left: wn.pad + 'px', top: wn.pad + 'px', width: wn.w - 2 * wn.pad + 'px', height: wn.h - 2 * wn.pad + 'px' } });
  const reelsW = 5 * L.cell.w + 4 * L.cell.gap, reelsH = 3 * L.cell.h;
  const inner = h('div', { style: { position: 'absolute', left: (wn.w - 2 * wn.pad - reelsW) / 2 + 'px', top: (wn.h - 2 * wn.pad - reelsH) / 2 + 'px', width: reelsW + 'px', height: reelsH + 'px' } });
  const cv = h('canvas'); const ov = h('canvas');
  inner.append(cv, ov);
  for (let i = 1; i < 5; i++) inner.append(h('div.sep', { style: { left: i * (L.cell.w + L.cell.gap) - L.cell.gap + (L.cell.gap - 10) / 2 + 'px' } }));
  const tease = [];
  for (let i = 0; i < 5; i++) { const t = h('div.tease-glow', { style: { left: i * (L.cell.w + L.cell.gap) + 'px', width: L.cell.w + 'px' } }); tease.push(t); inner.append(t); }
  well.append(inner, h('div.glass'));
  win.append(well);
  win.append(h('div.frame', img(windowFrameSVG(wn.w, wn.h, wn.pad), 'sl-img', `width:${wn.w}px;height:${wn.h}px`)));
  // lengüetas de las líneas (números 1–10 a ambos lados)
  const tabs = [];
  const rowsY = (k) => wn.pad + (wn.h - 2 * wn.pad - reelsH) / 2 + (k + 0.5) * L.cell.h;
  const leftIdx = [0, 1, 2, 3, 4], rightIdx = [5, 6, 7, 8, 9];
  const mk = (idx, left, slot) => {
    const row = LINES[idx][left ? 0 : 4];
    const slotsAtRow = (arr) => arr.filter((i) => LINES[i][left ? 0 : 4] === row);
    const grp = slotsAtRow(left ? leftIdx : rightIdx), pos = grp.indexOf(idx);
    const y = rowsY(row) + (pos - (grp.length - 1) / 2) * 26;
    const t = h('i.tab', { style: { left: (left ? 1 : wn.w - 23) + 'px', top: y + 'px' } }, String(idx + 1));
    tabs[idx] = t; win.append(t);
    void slot;
  };
  // ambos lados: 1-5 a la izquierda (inicio de la línea), 6-10 a la derecha (fin de la línea)
  for (let i = 0; i < 5; i++) mk(i, true); for (let i = 5; i < 10; i++) mk(i, false);
  const bulbsW = h('div.sl-bulbs.m-idle', { style: bulbVars });
  bp.win.forEach(([x, y], k) => bulbsW.append(h('i.sl-bulb', { style: { left: x + 'px', top: y + 'px', '--k': k, width: '18px', height: '18px', margin: '-9px 0 0 -9px' } })));
  win.append(bulbsW);
  cab.append(win);
  R.win = win; R.canvas = cv; R.over = ov; R.tabs = tabs; R.tease = tease; R.bulbsW = bulbsW; R.reelsBox = { w: reelsW, h: reelsH };

  // bandeja
  const t = L.tray;
  const tray = h('div.sl-tray', { style: { left: t.x + 'px', top: t.y + 'px', width: t.w + 'px', height: t.h + 'px', transform: L.mob ? 'none' : `translateZ(${Math.round(26 + Math.max(0, t.h - 108) * 0.17)}px) rotateX(-9deg)` } });
  tray.append(h('div.chassis', img(trayChassisSVG(t.w, t.h), 'sl-img', `width:${t.w}px;height:${t.h}px`)));
  cab.append(tray);
  R.tray = tray;

  // palanca y velas fuera del cuerpo
  const lever = h('div.sl-lever', { style: { left: L.lever.x + 'px', top: L.lever.y + 'px' }, role: 'button', tabindex: '0', 'aria-label': 'Palanca: tira para girar' },
    h('div.base', img(leverBaseSVG(), 'sl-img', 'width:100px;height:210px')), h('div.arm', img(leverArmSVG(), 'sl-img', 'width:100px;height:210px')), h('div.hit'));
  sway.append(lever);
  R.lever = lever;
  if (L.tall || L.mob) { lever.style.display = 'none'; } // en vertical el botón GIRAR hace de palanca
  for (const [x, y, s] of L.candles) {
    const c = h('div.sl-candle', { style: { left: x + 'px', top: y + 'px', transform: `scale(${s})`, transformOrigin: '50% 100%' } }, img(candleSVG(), 'sl-img'), h('i.sl-flame'));
    sway.append(c);
  }

  // controles base (los rellena la vista)
  R.btn = (kind) => url(buttonSVG(kind));
  R.glyph = glyph;
  R.url = url;
  R.room = url(roomSVG());
  return R;
}

export { img, url };
