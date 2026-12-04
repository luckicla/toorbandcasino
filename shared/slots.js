// «El Oráculo» · tragaperras de Toorband Casino. Lógica PURA (sin Node ni DOM): la usan el servidor Node, los tests,
// el generador de la constante SQL y el cliente (que solo anima lo que el servidor ya ha decidido). Moneda ficticia (Óbolos).
// Diseño y cifras: docs/diseno-tragaperras-ruleta.md §4 (verificadas con docs/rtp-check.mjs). NO cambiar un valor sin repetir la auditoría.
//
//   · 5 rodillos × 3 filas, 1–10 líneas, apuesta por línea elegible. Cada rodillo es un anillo de 32 posiciones y se ven 3
//     consecutivas (i, i+1, i+2); la posición de parada es UNIFORME (CSPRNG en el servidor). Nada depende de quién juega.
//   · Pagos de izquierda a derecha por nº de símbolos iguales consecutivos desde el rodillo 1. El Loco (comodín) sustituye a
//     todos menos a La Rueda y solo sale en los rodillos 2–4. La Rueda (dispersor): 3/4/5 en cualquier sitio = Tirada del Destino.
//   · Tirada del Destino: 9 cartas boca abajo con premios en múltiplos de la apuesta TOTAL; se eligen 3/4/5 según las Ruedas.
//   · Bote de los Amigos: apuesta/500 000 de probabilidad por tirada; el 2,5 % de cada apuesta lo alimenta; semilla 1000.
export const REEL_LEN = 32;
export const REELS = 5;
export const ROWS = 3;

/** Una cadena por rodillo; cada letra es un símbolo (ver SYMBOL). */
export const STRIPS = [
  'OMUOCWCOKOWTCTWMRKWOUOSKMWUWUCOU',
  'KOCOWUMUFOWRWOUSWTMCOTOKOWKFMUCF',
  'UKTMWKOMUKCFWOUROCUWSFOWOFOTCWMO',
  'CMUFOKOUMCRWKUTOKOFWMOCTWOWSOUWF',
  'WCWOUCUKWOKCMWOSMUWOUKWCTOMOTORU',
];
/** letra → id de símbolo (ids del arte en shared/art/slots/). */
export const SYMBOL = { S: 'sun', T: 'star', M: 'moon', K: 'skull', C: 'candle', U: 'cups', W: 'swords', O: 'coins', F: 'fool', R: 'wheel' };
export const CODE_OF = Object.fromEntries(Object.entries(SYMBOL).map(([c, id]) => [id, c]));
export const WILD = 'F';
export const SCATTER = 'R';
/** De menor a mayor valor (tablas, bestiario). */
export const SYMBOLS = [
  { code: 'O', id: 'coins', name: 'Oros', tier: 'low' },
  { code: 'W', id: 'swords', name: 'Espadas', tier: 'low' },
  { code: 'U', id: 'cups', name: 'Copas', tier: 'low' },
  { code: 'C', id: 'candle', name: 'La Vela', tier: 'mid' },
  { code: 'K', id: 'skull', name: 'La Calavera', tier: 'mid' },
  { code: 'M', id: 'moon', name: 'La Luna', tier: 'mid' },
  { code: 'T', id: 'star', name: 'La Estrella', tier: 'high' },
  { code: 'S', id: 'sun', name: 'El Sol', tier: 'high' },
  { code: 'F', id: 'fool', name: 'El Loco', tier: 'wild' },
  { code: 'R', id: 'wheel', name: 'La Rueda', tier: 'scatter' },
];

/** Múltiplos de la apuesta POR LÍNEA según nº de símbolos iguales consecutivos desde el rodillo 1. */
export const PAY = {
  S: { 2: 2, 3: 50, 4: 200, 5: 1000 },
  T: { 2: 1, 3: 30, 4: 100, 5: 400 },
  M: { 3: 20, 4: 60, 5: 250 },
  K: { 3: 12, 4: 40, 5: 150 },
  C: { 3: 8, 4: 25, 5: 100 },
  U: { 3: 6, 4: 15, 5: 60 },
  W: { 3: 4, 4: 10, 5: 40 },
  O: { 2: 1, 3: 3, 4: 8, 5: 30 },
};
/** Fila (0 arriba · 1 centro · 2 abajo) de cada rodillo por línea. */
export const LINES = [[1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2], [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [0, 1, 1, 1, 2]];
export const BONUS_CARDS = [2, 2, 4, 4, 6, 8, 12, 22, 50];
export const BONUS_PICKS = { 3: 3, 4: 4, 5: 5 };
/** Arcano que ilustra cada premio del bonus (fijo por valor; los pares 2 y 4 usan dos arcanos, uno por ejemplar). */
export const BONUS_ART = { 2: ['hermit', 'hanged_man'], 4: ['temperance', 'justice'], 6: ['lovers'], 8: ['chariot'], 12: ['empress'], 22: ['emperor'], 50: ['magician'] };
export const JACKPOT = { perObolo: 1 / 500_000, oneIn: 500_000, contribution: 0.025, seed: 1000, poolId: 'global' };

export const BET_STEPS = [1, 2, 5, 10, 20, 50];     // por línea
export const MAX_LINES = LINES.length;
export const MAX_TOTAL_BET = BET_STEPS[BET_STEPS.length - 1] * MAX_LINES;
export const MIN_SPIN_MS = 1200;
export const DEFAULT_BET = { perLine: 1, lines: 10 };
export const BONUS_ABANDON_MS = 24 * 3600 * 1000;
/** Tiempos FIJOS de parada de cada rodillo tras el giro (s): iguales para todos y siempre (principio ético nº 3). */
export const STOP_TIMES = [0.9, 1.2, 1.5, 1.8, 2.1];

export const MACHINES = {
  oraculo: { id: 'oraculo', name: 'El Oráculo', unlockLevel: 1, lines: LINES, strips: STRIPS, pay: PAY, bonus: { cards: BONUS_CARDS, picks: BONUS_PICKS }, jackpot: JACKPOT },
};

/** XP: 1 cada 5 tiradas, hasta 40 al día. */
export const XP_EVERY = 5;
export const XP_DAILY_CAP = 40;
/** El muro de victorias de los amigos anuncia desde esta escala (múltiplo de la apuesta total). */
export const FEED_MIN_MULT = 20;

/**
 * Misiones de la tragaperras (diarias, día natural en Europe/Madrid; ids del documento §7.2 que se alimentan solo de tiradas).
 * Recompensas pequeñas y topadas; ninguna depende de ganar ni de apostar mucho.
 */
export const SLOT_MISSIONS = [
  { id: 'd_oraculo', title: 'Diez giros', desc: 'Haz 10 tiradas', stat: 'spins', goal: 10, reward: { obolos: 40, xp: 15 } },
  { id: 'd_apuestas', title: 'Probar suerte', desc: 'Juega con 3 apuestas por línea distintas', stat: 'steps', goal: 3, reward: { obolos: 50, xp: 15 } },
  { id: 'd_rueda', title: 'La Rueda gira', desc: 'Abre una Tirada del Destino', stat: 'bonuses', goal: 1, reward: { obolos: 100, xp: 30 } },
];

/* ───────── celebración (escala por múltiplo de la apuesta TOTAL, §4.8) ───────── */
export const CELEBRATION_MIN = { small: 1, good: 5, big: 20, epic: 100 };
/** 'none' (< 1×: solo texto gris, sin sonido ni monedas) · small · good · big · epic · jackpot */
export function celebration(win, total, { jackpot = false } = {}) {
  if (jackpot) return 'jackpot';
  if (!(win > 0) || !(total > 0)) return 'none';
  const m = win / total;
  if (m >= CELEBRATION_MIN.epic) return 'epic';
  if (m >= CELEBRATION_MIN.big) return 'big';
  if (m >= CELEBRATION_MIN.good) return 'good';
  if (m >= CELEBRATION_MIN.small) return 'small';
  return 'none';
}

/* ───────── cálculo ───────── */
/** grid[rodillo][fila] (letras) a partir de las posiciones de parada (fila 0 = la posición `stop`). */
export function gridFromStops(stops) {
  return stops.map((s, r) => [0, 1, 2].map((k) => STRIPS[r][(s + k) % REEL_LEN]));
}

/** Apuesta válida → { perLine, lines, total } o null. */
export function checkBet(perLine, lines) {
  if (!Number.isInteger(lines) || lines < 1 || lines > MAX_LINES) return null;
  if (!BET_STEPS.includes(perLine)) return null;
  return { perLine, lines, total: perLine * lines };
}

/** → { wins:[{line,sym,count,mult,cells}], lineMult (suma de múltiplos de la apuesta por línea), wheels (nº de Ruedas), wheelCells } */
export function evaluate(grid, nLines = MAX_LINES) {
  const wins = [];
  let lineMult = 0;
  for (let li = 0; li < nLines; li++) {
    const ln = LINES[li];
    const f = grid[0][ln[0]];
    if (f === SCATTER || f === WILD) continue;
    let n = 1;
    for (let r = 1; r < REELS; r++) { const s = grid[r][ln[r]]; if (s === f || s === WILD) n++; else break; }
    const m = PAY[f]?.[n];
    if (m) { wins.push({ line: li + 1, sym: f, count: n, mult: m, cells: ln.slice(0, n).map((row, r) => [r, row]) }); lineMult += m; }
  }
  const wheelCells = [];
  for (let r = 0; r < REELS; r++) for (let k = 0; k < ROWS; k++) if (grid[r][k] === SCATTER) wheelCells.push([r, k]);
  return { wins, lineMult, wheels: wheelCells.length, wheelCells };
}

/** Misma cuenta que evaluate() sin reservar memoria (simulaciones de millones de tiradas). Devuelve lineMult; las Ruedas en fastWheels.n. */
const NUM = Object.fromEntries(Object.keys(SYMBOL).map((c, i) => [c, i]));
const STRIP_N = STRIPS.map((s) => Int8Array.from(s, (c) => NUM[c]));
const PAY_N = new Float64Array(Object.keys(SYMBOL).length * 6);
for (const [c, v] of Object.entries(PAY)) for (const [n, m] of Object.entries(v)) PAY_N[NUM[c] * 6 + Number(n)] = m;
const WILD_N = NUM[WILD], SCAT_N = NUM[SCATTER];
const cell = new Int8Array(REELS * ROWS);
export const fastWheels = { n: 0 };
export function evaluateFast(stops, nLines = MAX_LINES) {
  let wheels = 0;
  for (let r = 0; r < REELS; r++) for (let k = 0; k < ROWS; k++) { const s = STRIP_N[r][(stops[r] + k) % REEL_LEN]; cell[r * ROWS + k] = s; if (s === SCAT_N) wheels++; }
  fastWheels.n = wheels;
  let lineMult = 0;
  for (let li = 0; li < nLines; li++) {
    const ln = LINES[li], first = cell[ln[0]];
    if (first === SCAT_N || first === WILD_N) continue;
    let n = 1;
    for (let r = 1; r < REELS; r++) { const s = cell[r * ROWS + ln[r]]; if (s === first || s === WILD_N) n++; else break; }
    lineMult += PAY_N[first * 6 + n];
  }
  return lineMult;
}

/** Posiciones de parada de una tirada: 5 enteros uniformes 0..31. `rint(n)` → entero uniforme 0..n-1 (CSPRNG en servidor). */
export function rollSpin(rint, machineId = 'oraculo') {
  if (!MACHINES[machineId]) throw new Error('Máquina desconocida');
  return { stops: Array.from({ length: REELS }, () => rint(REEL_LEN)) };
}
/** Baraja del bonus mezclada (Fisher–Yates con `rint`). */
export function bonusDeal(rint) {
  const a = BONUS_CARDS.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = rint(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const bonusPicks = (wheels) => BONUS_PICKS[Math.min(5, wheels)] || 0;
/** Probabilidad de bote de una tirada: min(1, apuestaTotal / 500 000). `rnd()` → [0,1). */
export const jackpotChance = (totalBet) => Math.min(1, totalBet / JACKPOT.oneIn);
export const jackpotHit = (rnd, totalBet) => rnd() < jackpotChance(totalBet);

/** Frases del Oráculo (neutrales; jamás «casi», «tan cerca», «otra más»…). */
export const ORACLE_PHRASES = ['Las cartas hablan.', 'Un presagio cumplido.', 'El destino no tiene prisa.', 'Lo escrito se cumple.'];

/* ───────── probabilidades exactas (sin simular) ───────── */
/**
 * Pantalla «Probabilidades»: por símbolo y nº de iguales, recuento exacto sobre 32⁵ y 1-de-X; RTP por componente.
 * Cada rodillo/fila es uniforme sobre su anillo e independiente: las líneas se cuentan por producto; las Ruedas, por
 * convolución de la distribución de «nº de Ruedas en 3 posiciones consecutivas» de cada rodillo.
 */
export function lineProbabilities() {
  const TOTAL = REEL_LEN ** REELS;
  const cnt = (r, c) => { let n = 0; for (const x of STRIPS[r]) if (x === c) n++; return n; };
  const rows = [];
  let lineRtp = 0;
  for (const [f, tbl] of Object.entries(PAY)) {
    let alive = cnt(0, f);                 // el rodillo 1 no tiene comodín
    for (let n = 1; n <= REELS; n++) {
      let combos, next = 0;
      if (n < REELS) { next = alive * (cnt(n, f) + cnt(n, WILD)); combos = alive * (REEL_LEN - cnt(n, f) - cnt(n, WILD)) * REEL_LEN ** (REELS - n - 1); }
      else combos = alive;
      const m = tbl[n];
      if (m) { rows.push({ sym: f, count: n, mult: m, combos, prob: combos / TOTAL, oneIn: TOTAL / combos, rtp: (combos / TOTAL) * m }); lineRtp += (combos / TOTAL) * m; }
      alive = next;
    }
  }
  let wd = [1];
  for (let r = 0; r < REELS; r++) {
    const c = [0, 0, 0, 0];
    for (let s = 0; s < REEL_LEN; s++) { let k = 0; for (let j = 0; j < ROWS; j++) if (STRIPS[r][(s + j) % REEL_LEN] === SCATTER) k++; c[k] += 1 / REEL_LEN; }
    const nd = new Array(wd.length + 3).fill(0);
    wd.forEach((p, i) => c.forEach((q, j) => { nd[i + j] += p * q; }));
    wd = nd;
  }
  const meanCard = BONUS_CARDS.reduce((a, b) => a + b, 0) / BONUS_CARDS.length;
  let bonusRtp = 0, pBonus = 0;
  wd.forEach((p, k) => { if (k >= 3) { bonusRtp += p * BONUS_PICKS[Math.min(5, k)] * meanCard; pBonus += p; } });
  const jackpotRtp = JACKPOT.contribution + JACKPOT.seed / JACKPOT.oneIn;
  return { rows, lineRtp, bonusRtp, jackpotRtp, rtp: lineRtp + bonusRtp + jackpotRtp, wheelProb: { 3: wd[3], 4: wd[4], 5: wd[5] }, pBonus, bonusEvery: 1 / pBonus, meanCard, jackpotOneIn: JACKPOT.oneIn };
}

/** Cifras de la pantalla «Probabilidades» (exactas, del documento §4.7; test/slots.test.js las recalcula por enumeración). */
export const ODDS = { hitAny: 0.6007, hitGeBet: 0.1826, hitAny1Line: 0.1122 };

/**
 * Configuración que ve el cliente (GET /api/slots → config; RPC slots_state). Node la calcula de aquí y Supabase la lleva
 * como constante SQL `_tbc_slots_cfg()` generada de este objeto (test/slots.test.js comprueba que coinciden).
 */
export function slotsConfig() {
  const pl = lineProbabilities();
  return {
    betSteps: BET_STEPS, maxLines: MAX_LINES, defaultBet: DEFAULT_BET, minSpinMs: MIN_SPIN_MS, strips: STRIPS, lines: LINES, pay: PAY,
    bonusCards: BONUS_CARDS, bonusPicks: BONUS_PICKS, bonusAbandonMs: BONUS_ABANDON_MS, stopTimes: STOP_TIMES,
    rtp: pl.rtp, rtpParts: { lines: pl.lineRtp, bonus: pl.bonusRtp, jackpot: pl.jackpotRtp },
    odds: { ...ODDS, bonusEvery: pl.bonusEvery, wheel3: pl.wheelProb[3], wheel4: pl.wheelProb[4], wheel5: pl.wheelProb[5], jackpotPerObolo: JACKPOT.perObolo },
    jackpot: { oneIn: JACKPOT.oneIn, contribution: JACKPOT.contribution, seed: JACKPOT.seed },
    feedMinMult: FEED_MIN_MULT, xp: { every: XP_EVERY, cap: XP_DAILY_CAP },
  };
}
