// Teoría musical de la banda sonora: tempo, tonalidad (Re menor), acordes con sus tensiones, forma AABA de 32 compases
// y voicings con conducción de voces. Todo puro y determinista (sin Web Audio): se prueba en Node.

export const BPM = 88;
export const BEAT = 60 / BPM;          // negra
export const BAR = 4 * BEAT;           // 4/4 → 2,727 s
export const STEP = BEAT / 2;          // corchea (la rejilla de las partituras)
export const STEPS = 8;                // corcheas por compás
export const SECTION = 8;              // compases por sección
export const CYCLE = 32;               // AABA
export const SUPER = 4 * CYCLE;        // 4 vueltas con variaciones distintas (≈ 5 min 49 s antes de repetirse)

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'A4' → 69 · 'Bb3' → 58 · 'C#5' → 73 */
export function midi(name) {
  if (typeof name === 'number') return name;
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(String(name).trim());
  if (!m) throw new Error('nota inválida ' + name);
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** PRNG determinista (mulberry32). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const seedOf = (...xs) => xs.reduce((h, x) => Math.imul(h ^ (typeof x === 'string' ? [...x].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) : x | 0), 0x9e3779b1) >>> 0, 0x1234567);

/* ───────────────────────── Acordes ─────────────────────────
   iv: notas del acorde · rl: voicings sin fundamental (tipo A / tipo B, estilo Bill Evans) · sc: escala para líneas */
export const TYPES = {
  m9:      { iv: [0, 3, 7, 10, 14], rl: [[3, 7, 10, 14], [10, 14, 15, 19]], sc: [0, 2, 3, 5, 7, 9, 10] },
  mMaj9:   { iv: [0, 3, 7, 11, 14], rl: [[3, 7, 11, 14], [11, 14, 15, 19]], sc: [0, 2, 3, 5, 7, 9, 11] },
  m7:      { iv: [0, 3, 7, 10],     rl: [[3, 7, 10, 14], [10, 14, 15, 19]], sc: [0, 2, 3, 5, 7, 9, 10] },
  m6:      { iv: [0, 3, 7, 9, 14],  rl: [[3, 7, 9, 14], [9, 14, 15, 19]],   sc: [0, 2, 3, 5, 7, 9, 10] },
  m11:     { iv: [0, 3, 7, 10, 17], rl: [[3, 5, 10, 14], [10, 14, 15, 17]], sc: [0, 2, 3, 5, 7, 9, 10] },
  m7b5:    { iv: [0, 3, 6, 10],     rl: [[3, 6, 10, 14], [10, 14, 15, 18]], sc: [0, 2, 3, 5, 6, 8, 10] },
  maj9:    { iv: [0, 4, 7, 11, 14], rl: [[4, 7, 11, 14], [11, 14, 16, 19]], sc: [0, 2, 4, 5, 7, 9, 11] },
  maj7s11: { iv: [0, 4, 7, 11, 18], rl: [[4, 6, 11, 14], [11, 14, 16, 18]], sc: [0, 2, 4, 6, 7, 9, 11] },
  dom13:   { iv: [0, 4, 7, 10, 21], rl: [[4, 9, 10, 14], [10, 14, 16, 21]], sc: [0, 2, 4, 5, 7, 9, 10] },
  dom7b9:  { iv: [0, 4, 7, 10, 13], rl: [[4, 7, 10, 13], [10, 13, 16, 19]], sc: [0, 1, 4, 5, 7, 8, 10] },
  dom7b13: { iv: [0, 4, 7, 10, 20], rl: [[4, 8, 10, 14], [10, 14, 16, 20]], sc: [0, 2, 4, 5, 7, 8, 10] },
  alt:     { iv: [0, 4, 10, 13, 20], rl: [[4, 10, 13, 20], [10, 13, 16, 20]], sc: [0, 1, 3, 4, 6, 8, 10] },
  dom7s11: { iv: [0, 4, 7, 10, 18], rl: [[4, 6, 10, 14], [10, 14, 16, 18]], sc: [0, 2, 4, 6, 7, 9, 10] },
  sus13:   { iv: [0, 5, 7, 10, 21], rl: [[5, 10, 14, 21], [10, 14, 17, 21]], sc: [0, 2, 4, 5, 7, 9, 10] },
};
const SYM = [['mMaj9', 'mMaj9'], ['maj7#11', 'maj7s11'], ['m7b5', 'm7b5'], ['maj9', 'maj9'], ['7#11', 'dom7s11'], ['7b13', 'dom7b13'], ['7b9', 'dom7b9'], ['7alt', 'alt'],
  ['13sus', 'sus13'], ['m11', 'm11'], ['m9', 'm9'], ['m7', 'm7'], ['m6', 'm6'], ['13', 'dom13']];

/** 'Dm9' · 'Ebmaj7#11' · 'A7alt' · 'Dm9/C' → { sym, root (0-11), type, iv, bass (0-11) } */
export function parseChord(sym) {
  const [main, slash] = String(sym).split('/');
  const m = /^([A-G])(#|b)?(.*)$/.exec(main);
  if (!m) throw new Error('acorde inválido ' + sym);
  const root = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  const hit = SYM.find(([s]) => s === m[3]);
  if (!hit) throw new Error('tipo de acorde desconocido ' + sym);
  const T = TYPES[hit[1]];
  let bass = root;
  if (slash) { const b = /^([A-G])(#|b)?$/.exec(slash); if (!b) throw new Error('bajo inválido ' + sym); bass = (PC[b[1]] + (b[2] === '#' ? 1 : b[2] === 'b' ? -1 : 0) + 12) % 12; }
  return { sym, root, type: hit[1], iv: T.iv, rl: T.rl, sc: T.sc, bass };
}

/* ───────────────────────── Forma: AABA en Re menor ─────────────────────────
   Cada compás: [acorde 1ª mitad, acorde 2ª mitad]. La A baja por el cliché de línea (D–C#–C–B) que la melodía subraya;
   el sexto compás va al bII (Eb lidio: el color «místico»); el puente engaña hacia Bb y vuelve por sustitutos de tritono. */
const bar = (a, b = a) => [a, b];
const A_BASE = [bar('Dm9'), bar('DmMaj9/C#'), bar('Dm9/C'), bar('Dm6/B'), bar('Gm9'), bar('Ebmaj7#11'), bar('Em7b5', 'A7b13'), bar('Dm9', 'Eb7#11')];
const A2 = [...A_BASE.slice(0, 7), bar('Dm9', 'A7b9')];
const B = [bar('Gm9'), bar('C13'), bar('Fmaj9'), bar('Bbmaj7#11'), bar('Em7b5'), bar('A7b13', 'A7b9'), bar('Bbmaj7#11'), bar('Eb7#11', 'A7alt')];
const A3 = [...A_BASE.slice(0, 7), bar('Dm9', 'A7alt')];
export const SECTIONS = ['A1', 'A2', 'B', 'A3'];
export const FORM = { A1: A_BASE, A2, B, A3 };
const PARSED = Object.fromEntries(Object.entries(FORM).map(([k, v]) => [k, v.map((b) => b.map(parseChord))]));

/** Posición musical de un compás absoluto. */
export function position(barN) {
  const b = ((barN % SUPER) + SUPER) % SUPER;
  const cyc = Math.floor(b / CYCLE);
  const inCyc = b % CYCLE;
  const si = Math.floor(inCyc / SECTION);
  const sec = SECTIONS[si];
  const sb = inCyc % SECTION;
  const chords = PARSED[sec][sb];
  const nb = (b + 1) % SUPER, nsi = Math.floor((nb % CYCLE) / SECTION);
  const next = PARSED[SECTIONS[nsi]][nb % SECTION][0];
  return { bar: barN, sbar: b, cyc, inCyc, si, sec, sb, chords, next, phraseEnd: sb === 7, sectionStart: sb === 0 };
}
/** Acorde que suena en la corchea `s` (0-8) de un compás. */
export const chordAt = (pos, s) => (s >= 4 ? pos.chords[1] : pos.chords[0]);

/* ───────────────────────── Voicings ───────────────────────── */
/** Todas las colocaciones de un conjunto de intervalos (rotaciones/octavas) entre lo y hi. */
function placements(root, ivs, lo, hi) {
  const out = [];
  for (let base = root - 24; base <= hi; base += 12) {
    const v = ivs.map((i) => base + i);
    if (v[0] >= lo && v[v.length - 1] <= hi) out.push(v);
  }
  return out;
}
const dist = (a, b) => { if (!b) return 0; let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - (b[i] ?? b[b.length - 1])); return d; };

/** Voicing sin fundamental (tipo A/B) más cercano al anterior. lo/hi en MIDI. */
export function rootless(ch, prev, lo = 50, hi = 74) {
  const cands = [];
  for (const form of ch.rl) cands.push(...placements(ch.root, form, lo, hi));
  if (!cands.length) return ch.rl[0].map((i) => 60 + ((ch.root + i) % 12));
  cands.sort((a, b) => dist(a, prev) - dist(b, prev) || Math.abs(a[0] - 58) - Math.abs(b[0] - 58));
  return cands[0];
}
/** Voicing abierto para pads (fundamental + 5ª/7ª + 3ª/9ª arriba), conducido. */
export function spread(ch, prev, lo = 48, hi = 79) {
  const r = ch.root, has = (i) => ch.iv.includes(i);
  const third = ch.iv[1], seventh = ch.iv.find((i) => i >= 9 && i <= 11) ?? 7, top = ch.iv[ch.iv.length - 1] % 12 + 12;
  const forms = [[0, 7, third + 12, seventh + 12, top + 12].filter((x, i, a) => a.indexOf(x) === i),
    [0, seventh, third + 12, top + 12], [has(7) ? 7 : 0, seventh + 12, third + 24, top + 12]];
  const cands = [];
  for (const f of forms) cands.push(...placements(r, [...f].sort((a, b) => a - b), lo, hi));
  if (!cands.length) return [r + 48, r + 55, r + 60 + third];
  cands.sort((a, b) => dist(a, prev) - dist(b, prev) || Math.abs(a[0] - 52) - Math.abs(b[0] - 52));
  return cands[0];
}
/** Nota MIDI de clase `pc` más cercana a `near` dentro de [lo, hi]. */
export function nearestPc(pc, near, lo = 0, hi = 127) {
  let best = null;
  for (let m = lo; m <= hi; m++) if (((m % 12) + 12) % 12 === pc && (best === null || Math.abs(m - near) < Math.abs(best - near))) best = m;
  return best ?? near;
}
export const chordTones = (ch) => ch.iv.map((i) => (ch.root + i) % 12);
export const scaleTones = (ch) => ch.sc.map((i) => (ch.root + i) % 12);
/** Escala del acorde como lista de notas MIDI entre lo y hi. */
export function scaleNotes(ch, lo, hi) {
  const pcs = new Set(scaleTones(ch));
  const out = [];
  for (let m = lo; m <= hi; m++) if (pcs.has(m % 12)) out.push(m);
  return out;
}

/** Corchea (0-8, fraccionaria) → fracción de negra con swing. ratio 0.5 = recto · 0.667 = tresillo. */
export function swingPos(s, ratio = 0.5) {
  const beat = Math.floor(s / 2), r = s / 2 - beat;
  const t = r <= 0.5 ? (r / 0.5) * ratio : ratio + ((r - 0.5) / 0.5) * (1 - ratio);
  return beat + t;
}
