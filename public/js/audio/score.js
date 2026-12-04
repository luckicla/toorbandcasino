// La partitura: el leitmotiv (original) y sus transformaciones. Notación «paso:nota:duración[:vel]» en corcheas (0-8).
//
// Tema A (8 compases) sobre el cliché de línea de Re menor: la célula «Re–Mi–Fa–La | Sol–Fa–Mi–Do#» se repite un tono abajo
// («Do–Re–Mi–Sol | Fa–Mi–Re–Si»), siguiendo la voz que baja (D–C#–C–B): se tararea a la primera. Después sube al Sib, flota
// sobre el La (#11 del Eb lidio) y cadencia. El puente cita la célula sobre Bbmaj7#11 (mismas notas, otro color) y baja
// cromáticamente (Reb–Do–Sib–La) hacia la vuelta.
import { midi, chordAt, scaleNotes, nearestPc, chordTones, clamp, position } from './theory.js';

const parseBar = (str) => str.trim().split(/\s+/).map((tok) => {
  const [s, n, d, v] = tok.split(':');
  return { s: Number(s), n: midi(n), d: Number(d), v: v ? Number(v) : 0.8 };
});
const P = (arr) => arr.map(parseBar);

export const THEME = {
  A1: P([
    '0:D5:3 3:E5:1 4:F5:2 6:A5:2',
    '0:G5:1 1:F5:1 2:E5:2 4:C#5:4',
    '0:C5:3 3:D5:1 4:E5:2 6:G5:2',
    '0:F5:1 1:E5:1 2:D5:2 4:B4:4',
    '0:D5:2 2:G5:2 4:Bb5:3 7:A5:1',
    '0:A5:3 3:G5:1 4:D5:4',
    '0:D5:1 1:E5:1 2:G5:2 4:F5:2 6:C#5:2',
    '0:D5:5 6:A4:2',
  ]),
  B: P([
    '0:A5:3 3:G5:1 4:D5:2 6:Bb4:2',
    '0:A4:1 1:Bb4:1 2:E5:2 4:G5:4',
    '0:G5:3 3:F5:1 4:E5:2 6:C5:2',
    '0:D5:1 1:E5:1 2:F5:2 4:A5:4',
    '0:G5:1 1:F5:1 2:E5:2 4:Bb4:4',
    '0:C#5:2 2:E5:2 4:F5:3 7:E5:1',
    '0:D5:3 3:E5:1 4:A5:4',
    '0:Db5:3 3:C5:1 4:Bb4:2 6:A4:2',
  ]),
};
THEME.A2 = [...THEME.A1.slice(0, 7), parseBar('0:D5:4 4:C#5:1 5:E5:1 6:G5:1 7:Bb5:1')];
THEME.A3 = THEME.A1;

const clone = (ev) => ev.map((e) => ({ ...e }));
/** Compás del tema, sin variar. */
export const themeBar = (pos) => clone(THEME[pos.sec][pos.sb]);

/* ───────────── transformaciones ───────────── */
/** Solo las notas largas, ligadas hasta la siguiente (versiones íntimas/ambientales). */
export function skeleton(ev, minLen = 2) {
  const k = ev.filter((e) => e.d >= minLen);
  return k.map((e, i) => ({ ...e, d: (i + 1 < k.length ? k[i + 1].s : 8) - e.s }));
}
/** Juguetón: notas cortas en staccato, algunas anticipadas una corchea. */
export function playful(ev, rng) {
  const taken = new Set(ev.map((e) => e.s));
  return ev.map((e) => {
    let s = e.s, d = e.d;
    if (d >= 3 && s >= 2 && s % 2 === 0 && !taken.has(s - 1) && rng() < 0.45) { taken.add(s - 1); s -= 1; d += 1; }
    return { ...e, s, d: d <= 1 ? 0.6 : d <= 2 ? 1.2 : d - 0.4 };
  });
}
/** Adornos: apoyatura cromática por debajo y giros en las notas largas. */
export function ornament(ev, rng) {
  const out = [];
  for (const e of ev) {
    if (e.d >= 3 && rng() < 0.45 && e.s >= 0.34) out.push({ s: e.s - 0.34, n: e.n - 1, d: 0.34, v: e.v * 0.6 });
    if (e.d >= 4 && rng() < 0.5) {
      out.push({ ...e, d: e.d - 1.5 });
      out.push({ s: e.s + e.d - 1.5, n: e.n + 2, d: 0.5, v: e.v * 0.7 }, { s: e.s + e.d - 1, n: e.n, d: 1, v: e.v * 0.75 });
    } else out.push(e);
  }
  return out.filter((e) => e.s >= 0 && e.s < 8);
}
/** Improvisación motívica: el ritmo y el contorno del tema con notas nuevas de la escala de cada acorde;
 *  en las notas largas, a veces, una carrera bebop que cae en nota del acorde. */
export function improvise(ev, pos, rng, lo = 62, hi = 86) {
  if (!ev.length) return [];
  const out = [];
  let cur = null;
  ev.forEach((e, i) => {
    const ch = chordAt(pos, e.s);
    const sc = scaleNotes(ch, lo, hi);
    const tones = chordTones(ch);
    if (cur === null) {
      cur = nearestPc(tones[(1 + Math.floor(rng() * 3)) % tones.length], e.n + (rng() < 0.5 ? 3 : -2), lo, hi);
    } else {
      const dir = Math.sign(e.n - ev[i - 1].n) || (rng() < 0.5 ? 1 : -1);
      const steps = Math.max(1, Math.round(Math.abs(e.n - ev[i - 1].n) / 2 + (rng() - 0.5)));
      let k = sc.findIndex((m) => m >= cur);
      if (k < 0) k = sc.length - 1;
      cur = sc[clamp(k + dir * steps, 0, sc.length - 1)];
    }
    if (e.s % 2 === 0 && e.d >= 2) cur = nearestPc(tones.reduce((a, pc) => (Math.abs(nearestPc(pc, cur) - cur) < Math.abs(nearestPc(a, cur) - cur) ? pc : a), tones[0]), cur, lo, hi);
    if (e.d >= 4 && rng() < 0.5) {
      // carrera: corcheas descendentes por la escala con aproximación cromática a la nota de llegada
      out.push({ s: e.s, n: cur, d: 1, v: e.v });
      const target = cur - 5;
      let k = sc.findIndex((m) => m >= cur);
      for (let j = 1; j < Math.min(4, e.d); j++) {
        k = Math.max(0, k - 1);
        const n = j === e.d - 1 ? nearestPc(((target % 12) + 12 + 1) % 12, target) : sc[k];
        out.push({ s: e.s + j, n: clamp(n, lo, hi), d: 1, v: e.v * (0.85 - j * 0.04) });
      }
      cur = out[out.length - 1].n;
    } else out.push({ ...e, n: cur });
  });
  return out.filter((e) => e.s < 8);
}

/** Melodía del compás según la vuelta (cyc): 0 tema · 1 tema adornado · 2 improvisación en las A · 3 pregunta-respuesta. */
export function melodyFor(pos, rng, opt = {}) {
  let ev = themeBar(pos);
  if (opt.form === 'skeleton') return skeleton(ev, opt.minLen ?? 2);
  if (pos.cyc === 1 && !opt.plain) ev = ornament(ev, rng);
  if (pos.cyc === 2 && pos.sec !== 'B' && !opt.plain) ev = improvise(ev, pos, rng);
  if (opt.form === 'play') ev = playful(ev, rng);
  return ev;
}
/** En la 4.ª vuelta, los compases 3-4 y 7-8 de cada A los contesta el segundo solista. */
export const isResponse = (pos) => pos.cyc === 3 && pos.sec !== 'B' && (pos.sb % 4 >= 2);

/** ¿Hay hueco en la melodía al final del compás para una respuesta del acompañamiento? → paso donde empieza o null. */
export function gapAt(pos) {
  const ev = themeBar(pos);
  const last = ev[ev.length - 1];
  if (last.d >= 4 && last.s <= 4) return last.s + 2;
  return null;
}
/** Respuesta corta (3-4 notas) que baja por la escala hasta una nota del acorde siguiente. */
export function fillLick(pos, rng, from, lo = 60, hi = 79) {
  const ch = chordAt(pos, from);
  const sc = scaleNotes(ch, lo, hi);
  const tgtCh = from >= 4 ? pos.next : pos.chords[1];
  const tgt = nearestPc(chordTones(tgtCh)[1], (lo + hi) / 2, lo, hi);
  const n = Math.min(4, 8 - from);
  let k = sc.findIndex((m) => m >= tgt + 3 + Math.floor(rng() * 4));
  if (k < 0) k = sc.length - 1;
  const out = [];
  for (let j = 0; j < n; j++) out.push({ s: from + j * (n === 4 ? 0.5 : 1) + (n === 4 && j === 3 ? 0.5 : 0), n: sc[Math.max(0, k - j)], d: 0.8, v: 0.5 - j * 0.03 });
  return out;
}
export { position };
