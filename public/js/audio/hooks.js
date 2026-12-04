// Las melodías del tema («los hooks»). Notación: "paso nota duración [vel]" (pasos = semicorcheas dentro del compás).
// A y B suenan sobre la rejilla X (ciclos 0, 1 y 3); C y D sobre la rejilla Y (puente, ciclo 2).
import { parseMelody, midi } from './theory.js';

const L = (arr) => arr.map(parseMelody);

export const HOOK_A = L([
  '0 A4 2, 2 D5 2, 4 F5 3, 8 E5 2, 10 D5 2, 12 A4 4',
  '0 A4 2, 2 D5 2, 4 F5 2, 6 G5 2, 8 F5 2, 10 E5 2, 12 D5 2, 14 B4 2',
  '0 D5 3, 3 F5 1, 4 A5 4, 10 G5 2, 12 F5 4',
  '0 E5 3, 4 D5 4, 8 F5 2, 10 D5 2, 12 C5 4',
  '0 D5 3, 3 Bb4 1, 4 G4 4, 8 A4 2, 10 Bb4 2, 12 D5 4',
  '0 F5 2, 2 D5 2, 4 Bb4 4, 8 C#5 2, 10 E5 2, 12 G5 2, 14 E5 2',
  '0 D5 6, 6 A4 2, 8 C5 2, 10 D5 2, 12 E5 4',
  '0 G5 2, 2 F5 2, 8 E5 2, 10 D5 2, 12 Bb4 2, 14 A4 2',
]);

export const HOOK_B = L([
  '0 C5 3, 3 E5 1, 4 A5 4, 8 G5 2, 10 E5 2, 12 C5 4',
  '0 D5 3, 3 E5 1, 4 G5 4, 8 E5 2, 10 D5 2, 12 B4 4',
  '0 D5 3, 3 F5 1, 4 A5 3, 7 G5 1, 8 F5 2, 10 E5 2, 12 D5 4',
  '0 D5 4, 4 Bb4 4, 8 C#5 2, 10 E5 2, 12 A5 4',
  '0 G5 3, 3 F5 1, 4 D5 4, 8 Bb4 2, 10 D5 2, 12 F5 4',
  '0 Bb4 2, 2 D5 2, 4 G5 4, 8 E5 2, 10 C#5 2, 12 Bb4 2, 14 A4 2',
  '0 G5 4, 4 F5 2, 6 Eb5 2, 8 D5 4, 12 Bb4 4',
  '0 A4 2, 2 D5 2, 4 E5 2, 6 G5 2, 8 E5 2, 10 C#5 2, 12 A4 4',
]);

export const HOOK_C = L([
  '0 C5 6, 6 E5 2, 8 G5 4, 12 F5 4',
  '0 A4 2, 2 C5 2, 4 B4 4, 8 A4 2, 10 G4 2, 12 A4 4',
  '0 F5 6, 6 E5 2, 8 D5 4, 12 A4 4',
  '0 G4 4, 4 A4 4, 8 C5 4, 12 D5 4',
  '0 F5 6, 6 D5 2, 8 C5 4, 12 D5 4',
  '0 E5 4, 4 F5 4, 8 A5 6, 14 G5 2',
  '0 F5 4, 4 D5 4, 8 Bb4 4, 12 C5 4',
  '0 D5 4, 4 Bb4 4, 8 C#5 4, 12 E5 4',
]);

export const HOOK_D = L([
  '0 D5 2, 2 F5 2, 4 G5 2, 6 F5 2, 8 D5 2, 10 F5 2, 12 G5 2, 14 A5 2',
  '0 A5 4, 4 G5 2, 6 F5 2, 8 D5 4, 12 F5 4',
  '0 G5 3, 3 A5 1, 4 G5 4, 8 F5 2, 10 G5 2, 12 D5 4',
  '0 Bb4 3, 3 D5 1, 4 G5 4, 8 F5 2, 10 D5 2, 12 Bb4 4',
  '0 G5 4, 4 E5 4, 8 D5 4, 12 Bb4 4',
  '0 C#5 2, 2 E5 2, 4 G5 2, 6 E5 2, 8 C#5 2, 10 Bb4 2, 12 A4 4',
  '0 D5 4, 4 F5 4, 8 C#5 4, 12 A4 4',
  '0 E5 3, 3 D5 1, 4 Bb4 4, 8 A4 8',
]);

/** Hook del compás `sb` de la mitad (`sec`) del ciclo `cyc`. */
export function hookBar(cyc, sec, sb) {
  const h = cyc === 2 ? (sec === 0 ? HOOK_C : HOOK_D) : (sec === 0 ? HOOK_A : HOOK_B);
  return h[sb].map((e) => ({ ...e }));
}

/* ───────── Transformaciones (misma melodía, otra personalidad) ───────── */

export const transpose = (ev, semis) => ev.map((e) => ({ ...e, n: e.n + semis }));
export const scaleVel = (ev, k) => ev.map((e) => ({ ...e, v: Math.min(1, e.v * k) }));

/** Solo las notas largas (≥ minLen pasos): el esqueleto del tema, para versiones íntimas/ambientales. */
export function skeleton(ev, minLen = 4, stretch = 1.5) {
  return ev.filter((e) => e.d >= minLen).map((e) => ({ ...e, d: Math.min(16 - e.s, Math.round(e.d * stretch)) }));
}

/** Cuantiza a corcheas (para balancear con swing). Si dos notas caen en el mismo paso, gana la más larga. */
export function toEighths(ev) {
  const map = new Map();
  for (const e of ev) {
    const s = 2 * Math.round(e.s / 2);
    const cur = map.get(s);
    if (!cur || e.d > cur.d) map.set(s, { ...e, s, d: Math.max(2, 2 * Math.round(e.d / 2)) });
  }
  return [...map.values()].sort((a, b) => a.s - b.s);
}

/** Adelanta (síncopa) algunas notas largas un paso, de forma determinista. */
export function anticipate(ev, rng, p = 0.5) {
  return ev.map((e) => (e.d >= 3 && e.s >= 2 && rng() < p ? { ...e, s: e.s - 1, d: e.d + 1 } : e));
}

/** Adornos: apoyatura (nota vecina superior) delante de notas largas. */
export function graceNotes(ev, rng, p = 0.5) {
  const out = [];
  for (const e of ev) {
    if (e.d >= 4 && e.s >= 1 && rng() < p) out.push({ s: e.s - 0.5, n: e.n + 2, d: 0.5, v: e.v * 0.5 });
    out.push(e);
  }
  return out;
}

export const NOTE = midi;
