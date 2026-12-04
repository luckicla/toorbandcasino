// «La Rueda del Destino»: reglas puras de la ruleta europea (un solo 0, pagos clásicos, sin «la partage»).
// Sin DOM ni Node: lo importan el servidor, el modo offline, la vista, el adaptador de Supabase y los tests.
// Moneda ficticia (Óbolos). Contrato: docs/diseno-tragaperras-ruleta.md §5 y §9.1.
//
// Una apuesta es { kind, nums, amount }:
//   interiores: straight [n] · split [a,b] · street [a,b,c] (o los tríos con 0) · corner [a,b,c,d] · sixline [6 números]
//   exteriores: dozen [1|2|3] · column [1|2|3] · red · black · odd · even · low · high (nums: [])

/** Orden físico de los bolsillos en la rueda europea, en sentido horario empezando por el 0. */
export const WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const WHEEL = WHEEL_ORDER;
export const POCKETS = 37;
export const RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
const REDSET = new Set(RED);
export const colorOf = (n) => (n === 0 ? 'green' : REDSET.has(n) ? 'red' : 'black');
export const COLOR_ES = { green: 'verde', red: 'rojo', black: 'negro' };
export const WHEEL_INDEX = Object.fromEntries(WHEEL_ORDER.map((n, i) => [n, i]));

/** Beneficio por Óbolo apostado (el cobro es apuesta × (pago + 1)). */
export const PAYS = { straight: 35, split: 17, street: 11, corner: 8, sixline: 5, dozen: 2, column: 2, red: 1, black: 1, odd: 1, even: 1, low: 1, high: 1 };
export const KINDS = Object.keys(PAYS);
export const INSIDE_KINDS = ['straight', 'split', 'street', 'corner', 'sixline'];
export const KIND_NAME = {
  straight: 'Pleno', split: 'Caballo', street: 'Transversal', corner: 'Cuadro', sixline: 'Seisena', dozen: 'Docena', column: 'Columna',
  red: 'Rojo', black: 'Negro', odd: 'Impar', even: 'Par', low: 'Falta (1-18)', high: 'Pasa (19-36)',
};
/** Ventaja de la casa y retorno esperado: iguales en TODAS las apuestas (36/37). */
export const RTP = 36 / 37;
export const HOUSE_EDGE = 1 / 37;

const range = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };
const SIMPLE = {
  red: RED,
  black: range(1, 36).filter((n) => !REDSET.has(n)),
  odd: range(1, 36).filter((n) => n % 2 === 1),
  even: range(1, 36).filter((n) => n % 2 === 0),
  low: range(1, 18),
  high: range(19, 36),
};
const isInt = (v) => Number.isInteger(v);
const asc = (a) => a.every((v, i) => i === 0 || v > a[i - 1]);

/**
 * Números que cubre una apuesta (ordenados) o null si la forma no es válida
 * (caballo no contiguo, seisena imposible, número fuera de 0–36…).
 */
export function coverage(kind, nums = []) {
  if (!Object.hasOwn(PAYS, kind)) return null;
  if (SIMPLE[kind]) return (Array.isArray(nums) && nums.length === 0) || nums === undefined ? SIMPLE[kind].slice() : null;
  if (!Array.isArray(nums) || !nums.every((n) => isInt(n) && n >= 0 && n <= 36)) return null;
  const v = nums.slice().sort((x, y) => x - y);
  if (!asc(v)) return null; // repetidos
  const [a, b, c, d] = v;
  switch (kind) {
    case 'straight': return v.length === 1 ? v : null;
    case 'split':
      if (v.length !== 2) return null;
      if (a === 0) return b >= 1 && b <= 3 ? v : null;
      return (b === a + 3) || (b === a + 1 && a % 3 !== 0) ? v : null;
    case 'street':
      if (v.length !== 3) return null;
      if (a === 0) return (b === 1 && c === 2) || (b === 2 && c === 3) ? v : null; // tríos con el 0
      return a % 3 === 1 && b === a + 1 && c === a + 2 ? v : null;
    case 'corner':
      if (v.length !== 4 || a === 0) return null; // sin «cuatro primeros»
      return a % 3 !== 0 && b === a + 1 && c === a + 3 && d === a + 4 ? v : null;
    case 'sixline':
      if (v.length !== 6 || a === 0) return null;
      return a % 3 === 1 && v.every((n, i) => n === a + i) ? v : null;
    case 'dozen': return v.length === 1 && v[0] >= 1 && v[0] <= 3 ? range(1 + 12 * (v[0] - 1), 12 * v[0]) : null;
    case 'column': return v.length === 1 && v[0] >= 1 && v[0] <= 3 ? range(1, 36).filter((n) => n % 3 === v[0] % 3) : null;
    default: return null;
  }
}

/** Identificador único de una casilla de apuesta: 'straight:17', 'split:17-20', 'red'… */
export function spotKey(kind, nums = []) {
  const v = SIMPLE[kind] ? [] : (nums || []).slice().sort((x, y) => x - y);
  return v.length ? `${kind}:${v.join('-')}` : kind;
}
export function parseSpot(key) {
  const [kind, rest] = String(key).split(':');
  const nums = rest ? rest.split('-').map(Number) : [];
  return { kind, nums };
}
export const isInside = (kind) => INSIDE_KINDS.includes(kind);

/** Probabilidad (0..1) de ganar la apuesta. */
export const chanceOf = (kind, nums = []) => (coverage(kind, nums)?.length || 0) / POCKETS;

/** Nombre legible: «Pleno al 17», «Caballo 17-20», «Rojo»… */
export function betName(kind, nums = []) {
  const cov = coverage(kind, nums);
  if (!cov) return String(kind);
  switch (kind) {
    case 'straight': return `Pleno al ${cov[0]}`;
    case 'split': return `Caballo ${cov.join('-')}`;
    case 'street': return cov[0] === 0 ? `Trío ${cov.join('-')}` : `Transversal ${cov[0]}-${cov[2]}`;
    case 'corner': return `Cuadro ${cov.join('-')}`;
    case 'sixline': return `Seisena ${cov[0]}-${cov[5]}`;
    case 'dozen': return `${['1ª', '2ª', '3ª'][nums[0] - 1]} docena`;
    case 'column': return `${['1ª', '2ª', '3ª'][nums[0] - 1]} columna`;
    default: return KIND_NAME[kind];
  }
}
export const payText = (kind) => `${PAYS[kind]} a 1`;

// ───────── Mesa: límites y fichas (§5.5) ─────────
/** `base` = ficha mínima (10 / 50 / 250 según las apuestas de la sala; igual que la apuesta mínima del Blackjack). */
export const STAKE_UNITS = { low: 10, mid: 50, high: 250 };
export const CHIP_FACTORS = [1, 5, 10, 25];
export const MAX_SPOTS = 60;
export const BETTING_MS = 25_000;
export const NOMORE_MS = 2_000;
export const SPIN_ONLY_MS = 7_000;
export const SPIN_MS = NOMORE_MS + SPIN_ONLY_MS; // «No va más» + giro de la bola
export const PAYOUT_MS = 5_000;
export const READY_MS = 3_000;                    // todos listos: el plazo se acorta a esto
export const HISTORY_MAX = 37;

export function limitsFor(base) {
  const b = Math.max(1, Math.floor(Number(base)) || 10);
  return {
    base: b, unit: b, minSpot: b, maxInside: 10 * b, maxOutside: 50 * b, maxTotal: 100 * b, chips: CHIP_FACTORS.map((f) => f * b),
    bettingMs: BETTING_MS, spinMs: SPIN_MS, noMoreMs: NOMORE_MS, payoutMs: PAYOUT_MS, readyMs: READY_MS, history: HISTORY_MAX,
  };
}
export const tableConfig = (base, over = {}) => ({ ...limitsFor(base), ...over });

/**
 * Valida y normaliza las apuestas de un jugador: {ok:true, bets, total} o {ok:false, error}.
 * Junta casillas repetidas, exige múltiplos de la ficha mínima, respeta máximos por casilla, por ronda y el saldo.
 * opts: { base, chips (fichas disponibles), maxInside?, maxOutside?, maxTotal? }
 */
export function validateBets(raw, opts = {}) {
  const L = { ...limitsFor(opts.base), ...opts };
  const chips = opts.chips ?? Infinity;
  if (!Array.isArray(raw)) return { ok: false, error: 'Apuestas no válidas' };
  if (raw.length > MAX_SPOTS * 2) return { ok: false, error: 'Demasiadas apuestas' };
  const m = new Map();
  for (const b of raw) {
    if (!b || typeof b !== 'object') return { ok: false, error: 'Apuestas no válidas' };
    const cov = coverage(b.kind, b.nums);
    if (!cov) return { ok: false, error: 'Apuesta no válida' };
    if (!Number.isSafeInteger(b.amount) || b.amount <= 0) return { ok: false, error: 'Importe no válido' };
    const nums = SIMPLE[b.kind] ? [] : (b.kind === 'dozen' || b.kind === 'column' ? b.nums.slice() : cov);
    const k = spotKey(b.kind, nums);
    const cur = m.get(k) || { kind: b.kind, nums, amount: 0 };
    cur.amount += b.amount;
    m.set(k, cur);
  }
  if (m.size > MAX_SPOTS) return { ok: false, error: 'Demasiadas casillas con apuesta' };
  const bets = [];
  let total = 0;
  for (const bet of m.values()) {
    if (bet.amount % L.minSpot !== 0) return { ok: false, error: `Las apuestas son múltiplos de ${L.minSpot}` };
    const max = isInside(bet.kind) ? L.maxInside : L.maxOutside;
    if (bet.amount > max) return { ok: false, error: `Máximo ${max} Óbolos en «${betName(bet.kind, bet.nums)}»` };
    total += bet.amount;
    bets.push(bet);
  }
  if (total > L.maxTotal) return { ok: false, error: `Máximo ${L.maxTotal} Óbolos por ronda` };
  if (total > chips) return { ok: false, error: 'No tienes tantas fichas' };
  return { ok: true, bets, total };
}

/** Liquida apuestas contra un número: [{...bet, won, payout}] (payout = apuesta + ganancia; 0 si pierde). */
export function settle(bets, number) {
  return (bets || []).map((b) => {
    const cov = coverage(b.kind, b.nums) || [];
    const won = cov.includes(number);
    return { ...b, won, payout: won ? b.amount * (PAYS[b.kind] + 1) : 0 };
  });
}
/** Resumen de una ronda de un jugador: { stake, payout, net, wins:[{kind,nums,amount,payout}] }. */
export function settleSummary(bets, number) {
  const rows = settle(bets, number);
  const stake = rows.reduce((t, r) => t + r.amount, 0);
  const payout = rows.reduce((t, r) => t + r.payout, 0);
  return { stake, payout, net: payout - stake, wins: rows.filter((r) => r.won).map((r) => ({ kind: r.kind, nums: r.nums, amount: r.amount, payout: r.payout })) };
}

/** Número ganador uniforme 0–36. `rint(n)` devuelve un entero uniforme 0..n-1 (RNG criptográfico en el servidor). */
export const spin = (rint) => rint(POCKETS);

// ───────── Apuestas de serie (§5.4): atajos que colocan varias fichas estándar ─────────
const nb = (kind, nums, k) => ({ kind, nums, k });
const SERIES = {
  // Vecinos del cero (17 números, 9 fichas): transversal 0-2-3 ×2, caballos 4-7, 12-15, 18-21, 19-22, 32-35 ×1, cuadro 25-26-28-29 ×2.
  voisins: [nb('street', [0, 2, 3], 2), nb('split', [4, 7], 1), nb('split', [12, 15], 1), nb('split', [18, 21], 1), nb('split', [19, 22], 1), nb('split', [32, 35], 1), nb('corner', [25, 26, 28, 29], 2)],
  // Huérfanos: pleno 1 + caballos 6-9, 14-17, 17-20, 31-34 (5 fichas).
  orphans: [nb('straight', [1], 1), nb('split', [6, 9], 1), nb('split', [14, 17], 1), nb('split', [17, 20], 1), nb('split', [31, 34], 1)],
  // Tercio del cilindro: 6 caballos.
  tiers: [nb('split', [5, 8], 1), nb('split', [10, 11], 1), nb('split', [13, 16], 1), nb('split', [23, 24], 1), nb('split', [27, 30], 1), nb('split', [33, 36], 1)],
};
export const SERIES_INFO = {
  voisins: { name: 'Vecinos del cero', chips: 9, desc: '17 números junto al 0' },
  orphans: { name: 'Huérfanos', chips: 5, desc: '8 números fuera de las series' },
  tiers: { name: 'Tercio del cilindro', chips: 6, desc: '12 números frente al 0' },
  neighbors: { name: 'Vecinos de N', chips: 5, desc: 'El número y 2 a cada lado de la rueda' },
};
/** Apuestas de una serie: expandSeries('voisins'|'orphans'|'tiers'|'neighbors', unit, { n }) → [{kind, nums, amount}]. */
export function expandSeries(name, unit = 10, { n = 0 } = {}) {
  const u = Math.max(1, Math.floor(Number(unit)) || 10);
  if (name === 'neighbors') {
    const i = WHEEL_INDEX[n];
    if (i === undefined) return [];
    return [-2, -1, 0, 1, 2].map((d) => ({ kind: 'straight', nums: [WHEEL_ORDER[(i + d + POCKETS) % POCKETS]], amount: u }));
  }
  const s = SERIES[name];
  return s ? s.map((x) => ({ kind: x.kind, nums: x.nums.slice(), amount: x.k * u })) : [];
}

/** Todas las apuestas interiores válidas (para pruebas y para pintar el tapete). */
export function allInsideBets() {
  const out = [];
  const add = (kind, nums) => { if (coverage(kind, nums)) out.push({ kind, nums }); };
  for (let n = 0; n <= 36; n++) add('straight', [n]);
  for (let a = 1; a <= 3; a++) add('split', [0, a]);
  for (let n = 1; n <= 36; n++) { if (n % 3 !== 0) add('split', [n, n + 1]); if (n + 3 <= 36) add('split', [n, n + 3]); }
  add('street', [0, 1, 2]); add('street', [0, 2, 3]);
  for (let s = 1; s <= 34; s += 3) add('street', [s, s + 1, s + 2]);
  for (let n = 1; n <= 32; n++) if (n % 3 !== 0) add('corner', [n, n + 1, n + 3, n + 4]);
  for (let s = 1; s <= 31; s += 3) add('sixline', range(s, s + 5));
  return out;
}
export const ALL_OUTSIDE = ['dozen:1', 'dozen:2', 'dozen:3', 'column:1', 'column:2', 'column:3', 'red', 'black', 'odd', 'even', 'low', 'high'];
