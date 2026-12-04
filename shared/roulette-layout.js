// Geometría del tapete de la ruleta: todas las casillas de apuesta como rectángulos en una rejilla. Pura (sin DOM): la usa
// public/js/roulette/felt.js para pintar y para saber qué casilla hay bajo el dedo, y los tests comprueban que no falta ni sobra ninguna.
//
// Rejilla «apaisada» (landscape): x en columnas 0..14 (0 = el cero, 1..12 = números, 13 = «2 a 1»), y en filas 0..5
// (0-2 = números, 3 = docenas, 4 = apuestas simples). Número n: columna ceil(n/3), fila 2 - ((n-1) % 3) (arriba 3·6·9…).
// La versión vertical es la transpuesta (x' = 5 - (y + h), y' = x): el 1-2-3 queda arriba, de izquierda a derecha.
import { coverage, spotKey, colorOf, WHEEL_ORDER } from './roulette.js';

export const GRID = { w: 14, h: 5 };
/** Mitad del grosor de las zonas de caballo/cuadro/transversal/seisena (en columnas y filas). */
export const HOT = 0.2;

const col = (n) => Math.ceil(n / 3);
const row = (n) => 2 - ((n - 1) % 3);

function mk(kind, nums, rect, extra = {}) {
  const key = spotKey(kind, nums);
  const keep = kind === 'dozen' || kind === 'column' || ['straight', 'split', 'street', 'corner', 'sixline'].includes(kind);
  return { key, kind, nums: keep ? nums.slice().sort((x, y) => x - y) : [], rect, ...extra };
}

/** Todas las casillas, interiores «calientes» (hot) incluidas. Las rectángulos no se solapan entre sí. */
export function buildSpots() {
  const cells = [], hot = [];
  // cero y números
  cells.push(mk('straight', [0], { x: 0, y: 0, w: 1, h: 3 }, { label: '0', color: 'green' }));
  for (let n = 1; n <= 36; n++) cells.push(mk('straight', [n], { x: col(n), y: row(n), w: 1, h: 1 }, { label: String(n), color: colorOf(n) }));
  // columnas (2 a 1), docenas y apuestas simples
  for (let c = 1; c <= 3; c++) cells.push(mk('column', [c], { x: 13, y: 3 - c, w: 1, h: 1 }, { label: '2 a 1' }));
  for (let d = 1; d <= 3; d++) cells.push(mk('dozen', [d], { x: 1 + 4 * (d - 1), y: 3, w: 4, h: 1 }, { label: ['1ª docena', '2ª docena', '3ª docena'][d - 1] }));
  const simple = [['low', 1, '1-18'], ['even', 3, 'Par'], ['red', 5, 'Rojo'], ['black', 7, 'Negro'], ['odd', 9, 'Impar'], ['high', 11, '19-36']];
  for (const [kind, x, label] of simple) cells.push(mk(kind, [], { x, y: 4, w: 2, h: 1 }, { label, color: kind === 'red' ? 'red' : kind === 'black' ? 'black' : undefined }));

  const sq = (cx, cy) => ({ x: cx - HOT, y: cy - HOT, w: 2 * HOT, h: 2 * HOT });
  const hz = (bx, r) => ({ x: bx - HOT, y: r + HOT * 1.1, w: 2 * HOT, h: 1 - 2.2 * HOT });   // sobre una frontera vertical, a media altura de la fila
  const vt = (c, by) => ({ x: c + HOT * 1.1, y: by - HOT, w: 1 - 2.2 * HOT, h: 2 * HOT });   // sobre una frontera horizontal, a media anchura de la columna
  // caballos con el cero
  for (let a = 1; a <= 3; a++) hot.push(mk('split', [0, a], hz(1, row(a))));
  // trío 0-1-2 y 0-2-3
  hot.push(mk('street', [0, 1, 2], sq(1, 2)));
  hot.push(mk('street', [0, 2, 3], sq(1, 1)));
  for (let n = 1; n <= 36; n++) {
    if (n + 3 <= 36) hot.push(mk('split', [n, n + 3], hz(col(n) + 1, row(n))));          // horizontales (columna siguiente)
    if (n % 3 !== 0) hot.push(mk('split', [n, n + 1], vt(col(n), row(n))));                // verticales (fila de arriba)
  }
  for (let c = 1; c <= 12; c++) hot.push(mk('street', [3 * c - 2, 3 * c - 1, 3 * c], vt(c, 3)));          // transversales
  for (let c = 1; c <= 11; c++) {
    hot.push(mk('sixline', [3 * c - 2, 3 * c - 1, 3 * c, 3 * c + 1, 3 * c + 2, 3 * c + 3], sq(c + 1, 3)));  // seisenas
    for (let r = 0; r <= 1; r++) {                                                                           // cuadros
      const lo = 3 * c - 2 + (1 - r); // número de la fila r+1 (más bajo) en la columna c
      hot.push(mk('corner', [lo, lo + 1, lo + 3, lo + 4], sq(c + 1, r + 1)));
    }
  }
  // Los cuadros: la fila r (0 = arriba) tiene el número 3c-r; la inferior (r+1) tiene 3c-r-1.
  return { cells, hot, all: [...hot.map((s) => ({ ...s, hot: true })), ...cells] };
}

/** Rectángulo (en unidades de la rejilla vertical) a partir del de la apaisada. */
export const toPortrait = (r) => ({ x: GRID.h - (r.y + r.h), y: r.x, w: r.h, h: r.w });
/** Punto de la rejilla vertical → apaisada. */
export const fromPortraitPoint = (px, py) => ({ x: py, y: GRID.h - px });

const inside = (r, x, y, pad = 0) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
const center = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Casilla bajo un punto de la rejilla apaisada (x 0..14, y 0..5) o null. Las zonas calientes ganan; si se está entre varias, la más cercana. */
export function spotAtPoint(spots, x, y) {
  let best = null, bd = Infinity;
  for (const s of spots.hot) {
    if (!inside(s.rect, x, y, 0.02)) continue;
    const c = center(s.rect), d = Math.hypot(c.x - x, c.y - y);
    if (d < bd) { bd = d; best = s; }
  }
  if (best) return best;
  for (const s of spots.cells) if (x >= s.rect.x && x < s.rect.x + s.rect.w && y >= s.rect.y && y < s.rect.y + s.rect.h) return s;
  return null;
}

export const centerOf = center;
export { WHEEL_ORDER };
