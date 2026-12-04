// Arte de la rueda «La Rueda del Destino»: se pinta con Canvas 2D (un solo lienzo por capa, cacheado) en el cliente.
// Cada función recibe un `ctx` ya preparado: (0,0) en el centro y radio 1 = borde exterior de la rueda.
// Capas: bowl (marco, pista, deflectores; estática), rotor (casillas + cono; la que gira) y gloss (brillo; estático).
import { WHEEL_ORDER, POCKETS, colorOf } from '../../roulette.js';
import { R, POCKET_ANGLE } from '../../roulette-physics.js';

export const PALETTE = {
  gold: '#d9b25c', goldHi: '#f3dc9a', goldLo: '#8a6a2a', red: '#9b1c31', redHi: '#c8344c', black: '#16111f', blackHi: '#2b2238', green: '#14694a', greenHi: '#2b9a70',
  wood0: '#2c1630', wood1: '#170b1c', wood2: '#0c0610', ivory: '#f5efe0',
};
export const POCKET_FILL = { red: [PALETTE.redHi, PALETTE.red], black: [PALETTE.blackHi, PALETTE.black], green: [PALETTE.greenHi, PALETTE.green] };
export const FONT_STACK = "'Cinzel','IM Fell English SC',Georgia,serif";

const TAU = Math.PI * 2;
const pt = (r, a) => [r * Math.sin(a), -r * Math.cos(a)];

function ring(ctx, r0, r1, fill) {
  ctx.beginPath(); ctx.arc(0, 0, r1, 0, TAU); ctx.arc(0, 0, r0, 0, TAU, true); ctx.fillStyle = fill; ctx.fill('evenodd');
}
function stroke(ctx, r, w, color, dash) {
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.lineWidth = w; ctx.strokeStyle = color; ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]);
}
function star(ctx, x, y, r, n = 4, inner = 0.4) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n; const rr = i % 2 ? r * inner : r; ctx.lineTo(x + rr * Math.sin(a), y - rr * Math.cos(a)); }
  ctx.closePath();
}

/** Marco de madera, pista de la bola, deflectores. No gira. */
export function paintBowl(ctx) {
  // marco exterior (madera oscura teñida de púrpura)
  const g = ctx.createRadialGradient(-0.25, -0.3, 0.1, 0, 0, 1.02);
  g.addColorStop(0, '#4a2552'); g.addColorStop(0.55, PALETTE.wood0); g.addColorStop(1, PALETTE.wood2);
  ctx.beginPath(); ctx.arc(0, 0, R.frame, 0, TAU); ctx.fillStyle = g; ctx.fill();
  stroke(ctx, 0.992, 0.014, PALETTE.goldLo);
  stroke(ctx, 0.975, 0.006, PALETTE.goldHi);
  // vetas: arcos finos
  ctx.save(); ctx.globalAlpha = 0.16;
  for (let i = 0; i < 40; i++) { const a = (i * 2.399) % TAU, r = 0.94 + (i % 5) * 0.011; ctx.beginPath(); ctx.arc(0, 0, r, a, a + 0.25 + (i % 3) * 0.12); ctx.lineWidth = 0.004; ctx.strokeStyle = '#000'; ctx.stroke(); }
  ctx.restore();
  // símbolos grabados en el marco (estrellas de 4 puntas y lunas) con relieve
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU; const [x, y] = pt(0.955, a);
    star(ctx, x, y, i % 2 ? 0.016 : 0.026, 4, 0.38); ctx.fillStyle = i % 2 ? PALETTE.goldLo : PALETTE.gold; ctx.fill();
  }
  // labio del cuenco
  ring(ctx, R.lip - 0.012, R.lip, PALETTE.gold);
  ring(ctx, R.lip - 0.022, R.lip - 0.012, '#000');
  // pared inclinada = pista de la bola (degradado radial, más clara arriba)
  const t = ctx.createRadialGradient(0, 0, R.trackFloor, 0, 0, R.lip - 0.022);
  t.addColorStop(0, '#0b0510'); t.addColorStop(0.35, '#241329'); t.addColorStop(0.8, '#3a1f40'); t.addColorStop(1, '#4b2a52');
  ring(ctx, R.trackFloor, R.lip - 0.022, t);
  // surcos concéntricos
  for (const [r, w, c] of [[0.9, 0.003, 'rgba(243,220,154,.28)'], [0.862, 0.002, 'rgba(0,0,0,.45)'], [0.81, 0.0025, 'rgba(243,220,154,.18)'], [0.78, 0.004, 'rgba(0,0,0,.5)']]) stroke(ctx, r, w, c);
  // motivo de la pista: puntos dorados espaciados
  ctx.fillStyle = 'rgba(243,220,154,.34)';
  for (let i = 0; i < 74; i++) { const [x, y] = pt(0.882, (i / 74) * TAU); ctx.beginPath(); ctx.arc(x, y, 0.0038, 0, TAU); ctx.fill(); }
  // deflectores (rombos dorados sobre la pared)
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU; const [x, y] = pt(0.795, a);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(0, -0.032); ctx.lineTo(0.017, 0); ctx.lineTo(0, 0.032); ctx.lineTo(-0.017, 0); ctx.closePath();
    const gg = ctx.createLinearGradient(-0.02, 0, 0.02, 0); gg.addColorStop(0, PALETTE.goldHi); gg.addColorStop(0.5, PALETTE.gold); gg.addColorStop(1, PALETTE.goldLo);
    ctx.fillStyle = gg; ctx.fill(); ctx.lineWidth = 0.003; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.stroke();
    ctx.restore();
  }
  // borde donde empieza el anillo de casillas
  ring(ctx, R.trackFloor - 0.01, R.trackFloor, PALETTE.goldLo);
  ring(ctx, R.trackFloor - 0.004, R.trackFloor, PALETTE.gold);
}

/** Casillas numeradas + cono central. Es la capa que gira. `opts.font` ya cargada o genérica. */
export function paintRotor(ctx, opts = {}) {
  const px = opts.px || 600;                       // píxeles del diámetro (decide si merece la pena el texto fino)
  const font = opts.font || FONT_STACK;
  // base oscura bajo las casillas
  ring(ctx, R.pocketIn - 0.01, R.pocketOut + 0.004, '#05030a');
  for (let i = 0; i < POCKETS; i++) {
    const n = WHEEL_ORDER[i], col = colorOf(n);
    const a0 = (i - 0.5) * POCKET_ANGLE, a1 = (i + 0.5) * POCKET_ANGLE;
    // cuña
    const [c0, c1] = POCKET_FILL[col];
    const g = ctx.createRadialGradient(0, 0, R.pocketIn, 0, 0, R.pocketOut);
    g.addColorStop(0, c1); g.addColorStop(0.55, c1); g.addColorStop(1, c0);
    ctx.beginPath();
    ctx.arc(0, 0, R.pocketOut, a0 - Math.PI / 2, a1 - Math.PI / 2);
    ctx.arc(0, 0, R.pocketIn, a1 - Math.PI / 2, a0 - Math.PI / 2, true);
    ctx.closePath(); ctx.fillStyle = g; ctx.fill();
    // fondo de la casilla (donde descansa la bola): un poco más hundido
    ctx.beginPath();
    ctx.arc(0, 0, R.pocket + 0.045, a0 - Math.PI / 2 + 0.012, a1 - Math.PI / 2 - 0.012);
    ctx.arc(0, 0, R.pocketIn + 0.012, a1 - Math.PI / 2 - 0.012, a0 - Math.PI / 2 + 0.012, true);
    ctx.closePath(); ctx.fillStyle = 'rgba(0,0,0,.34)'; ctx.fill();
    // separadores (frets) dorados
    const [x0, y0] = pt(R.pocketIn, a0), [x1, y1] = pt(R.pocketOut, a0);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineWidth = 0.0085; ctx.strokeStyle = PALETTE.gold; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineWidth = 0.0025; ctx.strokeStyle = PALETTE.goldHi; ctx.stroke();
    // número, de pie respecto al centro
    const am = i * POCKET_ANGLE; const [tx, ty] = pt(0.672, am);
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(am);
    ctx.font = `700 ${n > 9 ? 0.058 : 0.064}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText(String(n), 0.002, 0.003);
    ctx.fillStyle = col === 'green' ? '#d8ffe9' : '#f6ecd0'; ctx.fillText(String(n), 0, 0);
    ctx.restore();
  }
  ring(ctx, R.pocketIn - 0.012, R.pocketIn, PALETTE.goldLo);
  ring(ctx, R.pocketOut, R.pocketOut + 0.012, PALETTE.gold);
  ring(ctx, R.pocketOut + 0.006, R.pocketOut + 0.012, PALETTE.goldHi);

  // cono central en tres anillos con degradados
  const cone = ctx.createRadialGradient(-0.07, -0.09, 0.02, 0, 0, R.pocketIn);
  cone.addColorStop(0, '#6a3d78'); cone.addColorStop(0.45, '#2a1530'); cone.addColorStop(1, '#0d0612');
  ctx.beginPath(); ctx.arc(0, 0, R.pocketIn - 0.012, 0, TAU); ctx.fillStyle = cone; ctx.fill();
  // rayos grabados
  ctx.save(); ctx.globalAlpha = 0.55;
  for (let i = 0; i < 37; i++) {
    const a = i * POCKET_ANGLE; const [x0, y0] = pt(R.hub + 0.05, a), [x1, y1] = pt(R.pocketIn - 0.05, a);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineWidth = 0.0035; ctx.strokeStyle = i % 2 ? PALETTE.goldLo : 'rgba(243,220,154,.5)'; ctx.stroke();
  }
  ctx.restore();
  stroke(ctx, 0.44, 0.012, PALETTE.gold); stroke(ctx, 0.44, 0.004, PALETTE.goldHi);
  stroke(ctx, 0.31, 0.008, PALETTE.goldLo);
  // símbolos: estrellas alrededor
  for (let i = 0; i < 12; i++) { const [x, y] = pt(0.375, (i / 12) * TAU + 0.12); star(ctx, x, y, 0.024, 4, 0.34); ctx.fillStyle = PALETTE.gold; ctx.fill(); }
  // torreta y asas en cruz
  for (let k = 0; k < 4; k++) {
    ctx.save(); ctx.rotate((k * Math.PI) / 2 + 0.3);
    const h = ctx.createLinearGradient(-0.02, 0, 0.02, 0); h.addColorStop(0, PALETTE.goldLo); h.addColorStop(0.5, PALETTE.goldHi); h.addColorStop(1, PALETTE.goldLo);
    ctx.fillStyle = h; ctx.fillRect(-0.014, -0.255, 0.028, 0.255);
    ctx.beginPath(); ctx.arc(0, -0.26, 0.032, 0, TAU); ctx.fillStyle = h; ctx.fill();
    ctx.beginPath(); ctx.arc(-0.008, -0.268, 0.01, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill();
    ctx.restore();
  }
  const hubG = ctx.createRadialGradient(-0.04, -0.05, 0.01, 0, 0, R.hub + 0.04);
  hubG.addColorStop(0, '#fff3c0'); hubG.addColorStop(0.35, PALETTE.gold); hubG.addColorStop(1, PALETTE.goldLo);
  ctx.beginPath(); ctx.arc(0, 0, R.hub * 0.62, 0, TAU); ctx.fillStyle = hubG; ctx.fill();
  stroke(ctx, R.hub * 0.62, 0.006, '#3b2a0a');
  star(ctx, 0, 0, R.hub * 0.5, 8, 0.45); ctx.fillStyle = '#2a1530'; ctx.fill();
}

/** Brillo estático por encima de la rueda (sin pintar la bola): luz de vela desde arriba a la izquierda. */
export function paintGloss(ctx) {
  const g = ctx.createRadialGradient(-0.38, -0.46, 0.02, -0.2, -0.25, 1.05);
  g.addColorStop(0, 'rgba(255,240,200,.30)'); g.addColorStop(0.28, 'rgba(255,230,170,.10)'); g.addColorStop(0.6, 'rgba(255,230,170,0)'); g.addColorStop(1, 'rgba(0,0,0,.38)');
  ctx.beginPath(); ctx.arc(0, 0, 0.995, 0, TAU); ctx.fillStyle = g; ctx.fill();
  // viñeta circular que oscurece el borde del cuenco
  const v = ctx.createRadialGradient(0, 0, 0.7, 0, 0, 1);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.35)');
  ctx.beginPath(); ctx.arc(0, 0, 0.995, 0, TAU); ctx.fillStyle = v; ctx.fill();
  // reflejo en el labio
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R.lip - 0.012, Math.PI * 1.08, Math.PI * 1.55); ctx.lineWidth = 0.014; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,248,220,.45)'; ctx.stroke(); ctx.restore();
}

/** Resplandor sobre la casilla ganadora (se dibuja en el marco de la rueda, ya rotado). */
export function paintPocketGlow(ctx, index, alpha = 1) {
  const a0 = (index - 0.5) * POCKET_ANGLE, a1 = (index + 0.5) * POCKET_ANGLE;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(0, 0, R.pocketOut + 0.01, a0 - Math.PI / 2, a1 - Math.PI / 2);
  ctx.arc(0, 0, R.pocketIn - 0.005, a1 - Math.PI / 2, a0 - Math.PI / 2, true);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,226,140,.38)'; ctx.fill();
  ctx.lineWidth = 0.014; ctx.strokeStyle = PALETTE.goldHi; ctx.stroke();
  ctx.restore();
}

/** Bola de marfil: radial con brillo. Se pinta con el origen en su centro y radio `r` (unidades de la rueda). */
export function paintBall(ctx, r) {
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#f5efe0'); g.addColorStop(0.85, '#b9ad92'); g.addColorStop(1, '#7c705a');
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
}
