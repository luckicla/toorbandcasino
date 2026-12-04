// Teoría compartida de la banda sonora: tempo, tonalidad (Re), acordes, rejillas armónicas y utilidades.
// Todo es puro (sin Web Audio ni DOM): se puede importar desde Node para pruebas.

export const BPM = 96;
export const BEAT = 60 / BPM;      // 0,625 s
export const BAR = BEAT * 4;       // 2,5 s
export const STEP = BEAT / 4;      // semicorchea
export const BARS_PER_CYCLE = 16;  // A (8) + B (8)
export const CYCLES = 4;           // superciclo de 64 compases (≈ 2 min 40 s) antes de repetir la forma

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'D4' | 'Bb3' | 'F#5' → número MIDI (C4 = 60). */
export function midi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error('Nota no válida: ' + name);
  return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
}
export const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ───────── Acordes ───────── */
// Intervalos en semitonos desde la fundamental. Orden: [fundamental, 3.ª, 5.ª, 7.ª, extensiones…]
export const QUALITIES = {
  m9: [0, 3, 7, 10, 14],
  m6: [0, 3, 7, 9, 14],
  m11: [0, 3, 7, 10, 14, 17],
  mM7: [0, 3, 7, 11, 14],
  m7b5: [0, 3, 6, 10, 14],
  maj7: [0, 4, 7, 11, 14],
  maj9: [0, 4, 7, 11, 14],
  'maj7#11': [0, 4, 7, 11, 18],
  '7b9': [0, 4, 7, 10, 13],
  '7sus4b9': [0, 5, 7, 10, 13],
};

const SYM_RE = /^([A-G][b#]?)(.*)$/;

export function parseChord(sym) {
  const m = SYM_RE.exec(sym.trim());
  if (!m) throw new Error('Acorde no válido: ' + sym);
  const rootName = m[1];
  const q = m[2];
  const iv = QUALITIES[q];
  if (!iv) throw new Error('Calidad no válida: ' + sym);
  const root = (PC[rootName[0]] + (rootName[1] === '#' ? 1 : rootName[1] === 'b' ? -1 : 0) + 12) % 12;
  return { sym, root, q, iv, name: sym };
}

/** 'Dm9 | Dm6 | Gm9 A7b9' → 16 compases, cada uno con 1 o 2 acordes (mitades). */
export function parseGrid(str) {
  return str.split('|').map((bar) => {
    const chords = bar.trim().split(/\s+/).map(parseChord);
    return chords.length === 1 ? [chords[0], chords[0]] : [chords[0], chords[1]];
  });
}

// Rejilla X (tema principal) e Y (puente). Fundamental Re; colores: dórico (Dm6), lidio (#11), frigio (Eb, A7sus4b9/b9).
export const GRID_X = parseGrid([
  'Dm9 | Dm6 | Bbmaj7#11 | Bbmaj7#11 | Gm9 | Gm9 A7b9 | Dm9 | Ebmaj7#11 A7sus4b9',
  'Fmaj9 | Cmaj9 | Bbmaj7#11 | A7sus4b9 A7b9 | Gm9 | Em7b5 A7b9 | Ebmaj7 | A7sus4b9 A7b9',
].join(' | '));
export const GRID_Y = parseGrid([
  'Fmaj9 | Fmaj7#11 | Dm11 | Dm11 | Bbmaj9 | Bbmaj7#11 | Gm11 | A7sus4b9 A7b9',
  'Gm9 | Gm9 | Ebmaj7#11 | Ebmaj7#11 | Em7b5 | A7b9 | DmM7 | A7sus4b9',
].join(' | '));

/** Posición armónica de un compás global. */
export function position(bar) {
  const cyc = Math.floor(bar / BARS_PER_CYCLE) % CYCLES;
  const bb = ((bar % BARS_PER_CYCLE) + BARS_PER_CYCLE) % BARS_PER_CYCLE;
  const grid = cyc === 2 ? GRID_Y : GRID_X;
  return { cyc, bb, sec: bb < 8 ? 0 : 1, sb: bb % 8, grid, halves: grid[bb] };
}

/** Fundamental en [lo, lo+11]. */
export function rootMidi(ch, lo = 33) {
  return lo + ((ch.root - lo) % 12 + 12) % 12;
}

/** Tonos del acorde (índices 0 fund., 1 3.ª, 2 5.ª, 3 7.ª, 4 ext.) como MIDI sobre una fundamental dada. */
export function tones(ch, base) {
  return ch.iv.map((i) => base + i);
}

/** Voicing cerrado dentro de [lo, hi], ordenado y sin duplicados de altura. */
export function voicing(ch, lo, hi, { skip = [] } = {}) {
  const out = new Set();
  ch.iv.forEach((iv, k) => {
    if (skip.includes(k)) return;
    let n = ch.root + iv;
    while (n < lo) n += 12;
    while (n > hi) n -= 12;
    if (n >= lo) out.add(n);
  });
  return [...out].sort((a, b) => a - b);
}

/** Nota del acorde (por índice, con octava) cerca de un registro. */
export function toneNear(ch, idx, target) {
  const pcs = ch.root + ch.iv[Math.min(idx, ch.iv.length - 1)];
  let n = pcs;
  while (n < target - 6) n += 12;
  while (n > target + 6) n -= 12;
  return n;
}

/* ───────── Melodías: notación compacta ───────── */
// "0 A4 2, 2 D5 2" → [{ s: paso, n: midi, d: duración en pasos, v }]
export function parseMelody(str) {
  if (!str || !str.trim()) return [];
  return str.split(',').map((tok) => {
    const p = tok.trim().split(/\s+/);
    return { s: Number(p[0]), n: midi(p[1]), d: Number(p[2] || 2), v: p[3] ? Number(p[3]) : 0.9 };
  });
}

export function pickRng(arr, rng) { return arr[Math.floor(rng() * arr.length) % arr.length]; }
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
