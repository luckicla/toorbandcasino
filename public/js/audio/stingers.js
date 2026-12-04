// Stingers: fragmentos cortos para momentos clave. Todos en Re (D, A, E, G, C: notas que encajan con cualquier acorde de la rejilla)
// salvo los de apertura, que suenan con la música «ahogada» y pueden permitirse armonía propia.
// build(E, t) programa las notas desde el instante t y devuelve su duración total en segundos.
import { midi as M } from './theory.js';
import { INSTR } from './instruments.js';

function player(E, t) {
  const L = E.layer('st');
  return (inst, dt, ev) => INSTR[inst](E, L, t + dt, ev);
}
const run = (p, inst, t0, notes, gap, ev = {}) => notes.forEach((n, k) => p(inst, t0 + k * gap, { n: M(n), ...ev, v: (ev.v ?? 0.7) * (1 + (ev.cresc ?? 0) * k) }));

export const STINGERS = {
  /** Abrir sobre: ritual en crescendo (2,75 s) y golpe final sincronizado con el rasgado. */
  sobre: {
    quant: 'none', drown: true, hitAt: 2.75, duck: { depth: 0.2, hold: 5, rel: 1.5 },
    build(E, t) {
      const p = player(E, t);
      const HIT = 2.75;
      p('swell', 0, { dur: HIT, from: 220, to: 9500, v: 0.85, q: 1.3 });
      p('swell', 0.4, { dur: HIT - 0.4, from: 90, to: 1400, v: 0.55, q: 2 });
      p('choir', 0.3, { notes: [M('D3'), M('A3'), M('D4'), M('F4')], dur: HIT - 0.2, v: 0.6, a: 2.2, r: 0.4, vowel: 'o' });
      // campanillas del ritual: aceleran hacia el golpe
      const ladder = ['D5', 'A5', 'C6', 'E6', 'F6', 'A6', 'C6', 'D6', 'E6', 'F6', 'A6', 'D6', 'F6', 'A6'];
      let tt = 0.35, gap = 0.5;
      ladder.forEach((n, k) => { if (tt < HIT - 0.04) p('celesta', tt, { n: M(n), v: 0.28 + k * 0.035, ring: 1.2 }); tt += gap; gap = Math.max(0.1, gap * 0.8); });
      // redoble de timbal creciente
      for (let k = 0, x = 1.1; x < HIT - 0.05; k++, x += Math.max(0.07, 0.2 - k * 0.006)) p('timp', x, { n: 38, v: 0.12 + (x - 1.1) / (HIT - 1.1) * 0.7, ring: 0.35 });
      // golpe
      p('boom', HIT, { v: 1, ring: 2.2 });
      p('gong', HIT, { n: 26, v: 0.95, ring: 7 });
      p('crash', HIT, { v: 0.7, len: 2.6 });
      ['D4', 'A4', 'D5', 'F5', 'A5'].forEach((n) => p('bell', HIT, { n: M(n), v: 0.5, ring: 4.5, index: 1.3 }));
      run(p, 'celesta', HIT + 0.05, ['A4', 'D5', 'F5', 'A5', 'C6', 'E6', 'A6'], 0.055, { v: 0.5, ring: 2.4 });
      p('choir', HIT, { notes: [M('D3'), M('A3'), M('F4'), M('C5'), M('E5')], dur: 3, v: 0.62, a: 0.05, r: 2.2, vowel: 'a' });
      return HIT + 5.5;
    },
  },

  /** Carta común: un tintineo. */
  comun: {
    quant: 'none', duck: null,
    build(E, t) {
      const p = player(E, t);
      p('celesta', 0, { n: M('A5'), v: 0.42, ring: 1.0 });
      p('celesta', 0.07, { n: M('D6'), v: 0.36, ring: 1.4 });
      return 1.6;
    },
  },

  /** Carta rara: arpegio ascendente con metal y campana. */
  rara: {
    quant: 'none', duck: { depth: 0.25, hold: 1, rel: 0.8 },
    build(E, t) {
      const p = player(E, t);
      run(p, 'celesta', 0, ['A4', 'D5', 'E5', 'A5'], 0.1, { v: 0.6, ring: 1.6, cresc: 0.12 });
      p('brass', 0.32, { notes: [M('D5'), M('A5')], dur: 0.45, v: 0.55 });
      p('bell', 0.42, { n: M('A5'), v: 0.65, ring: 3, index: 1.4 });
      p('bell', 0.42, { n: M('D6'), v: 0.45, ring: 3.4 });
      p('crash', 0.42, { v: 0.35, len: 1.2 });
      p('timp', 0.42, { n: 38, v: 0.6, ring: 0.8 });
      return 3.4;
    },
  },

  /** Carta épica: fanfarria en tres golpes (Dm9 → Bbmaj7#11 → Dm9). */
  epica: {
    quant: 'none', duck: { depth: 0.4, hold: 2, rel: 1.2 },
    build(E, t) {
      const p = player(E, t);
      p('boom', 0, { v: 0.8, ring: 1.4 });
      p('timp', 0, { n: 38, v: 0.85, ring: 1.1 });
      run(p, 'celesta', 0.08, ['D4', 'F4', 'A4', 'C5', 'E5', 'A5', 'D6'], 0.065, { v: 0.5, ring: 1.4, cresc: 0.07 });
      p('brass', 0.6, { notes: [M('D4'), M('A4'), M('C5'), M('F5'), M('A5')], dur: 0.5, v: 0.8 });
      p('timp', 0.6, { n: 45, v: 0.7, ring: 0.9 });
      p('brass', 1.25, { notes: [M('Bb3'), M('F4'), M('A4'), M('D5'), M('E5')], dur: 0.5, v: 0.8 });
      p('timp', 1.25, { n: 34, v: 0.7, ring: 0.9 });
      p('brass', 1.9, { notes: [M('D4'), M('A4'), M('D5'), M('F5'), M('C6')], dur: 1.1, v: 0.95, r: 0.8 });
      p('choir', 1.8, { notes: [M('D3'), M('A3'), M('F4'), M('A4'), M('E5')], dur: 1.8, v: 0.7, a: 0.2, r: 1.8, vowel: 'a' });
      p('gong', 1.9, { n: 26, v: 0.8, ring: 5.5 });
      p('crash', 1.9, { v: 0.5, len: 2.4 });
      ['D5', 'A5', 'F6'].forEach((n, k) => p('bell', 1.9 + k * 0.05, { n: M(n), v: 0.6, ring: 4.2, index: 1.5 }));
      run(p, 'celesta', 2.2, ['F5', 'A5', 'C6', 'E6', 'A6'], 0.12, { v: 0.4, ring: 2.4 });
      return 6.5;
    },
  },

  /** Carta mítica: sub-caída, ascenso y apoteosis en Re mayor (tercera picarda) con coro. */
  mitica: {
    quant: 'none', duck: { depth: 0.6, hold: 3.5, rel: 1.6 },
    build(E, t) {
      const p = player(E, t);
      const H = 1.5;
      p('swell', 0, { dur: H, from: 250, to: 10000, v: 0.8, q: 1.2 });
      for (let k = 0, x = 0; x < H - 0.04; k++, x += Math.max(0.06, 0.2 - k * 0.012)) p('timp', x, { n: 38, v: 0.18 + x / H * 0.7, ring: 0.3 });
      p('boom', H, { v: 1, ring: 3 });
      p('gong', H, { n: 26, v: 1, ring: 8 });
      p('crash', H, { v: 0.7, len: 3.2 });
      p('choir', H, { notes: [M('D3'), M('A3'), M('D4'), M('F#4'), M('A4'), M('D5')], dur: 3.6, v: 0.85, a: 0.3, r: 2.6, vowel: 'a' });
      p('brass', H, { notes: [M('D4'), M('A4'), M('D5'), M('F#5')], dur: 0.4, v: 0.7 });
      [['A4', 0.3], ['D5', 0.6], ['F#5', 0.9], ['A5', 1.2]].forEach(([n, dt], k) => p('brass', H + dt, { notes: [M(n), M(n) - 12], dur: k === 3 ? 1.6 : 0.26, v: 0.7 + k * 0.08, r: 0.6 }));
      run(p, 'celesta', H + 0.04, ['D5', 'E5', 'F#5', 'A5', 'B5', 'D6', 'E6', 'F#6', 'A6', 'D7'], 0.09, { v: 0.45, ring: 2.8, cresc: 0.04 });
      run(p, 'bell', H + 0.3, ['D5', 'A5', 'F#6'], 0.3, { v: 0.5, ring: 5, index: 1.5 });
      [3.2, 3.55, 3.8, 4.2, 4.5].forEach((dt, k) => p('celesta', dt, { n: M(['A6', 'D6', 'F#6', 'D7', 'A6'][k]), v: 0.3 - k * 0.03, ring: 3 }));
      return 8;
    },
  },

  /** Baraja exótica: carrera frigia, tensión (Ebmaj7#11 → A7b9) y resolución en Re mayor a los 1,2 s (el destello de la caja). */
  exotica: {
    quant: 'none', duck: { depth: 0.6, hold: 3.2, rel: 1.6 },
    build(E, t) {
      const p = player(E, t);
      const T = 1.2;
      p('boom', 0, { v: 0.7, ring: 1.6 });
      p('choir', 0, { notes: [M('D3'), M('A3')], dur: T + 0.1, v: 0.5, a: 1.0, r: 0.6, vowel: 'o' });
      p('swell', 0.1, { dur: T - 0.1, from: 400, to: 9000, v: 0.6 });
      ['D4', 'Eb4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5'].forEach((n, k) => {
        const dt = 0.02 + k * 0.125;
        p('lead', dt, { n: M(n), dur: 0.16, v: 0.6 + k * 0.04, timbre: 'oboe' });
        p('celesta', dt, { n: M(n) + 12, v: 0.4, ring: 1.2 });
        if (k % 4 === 0) p('timp', dt, { n: 38, v: 0.75, ring: 0.6 });
      });
      p('brass', 0.5, { notes: [M('Eb4'), M('G4'), M('Bb4'), M('D5'), M('A5')], dur: 0.25, v: 0.7 });
      p('brass', 0.85, { notes: [M('A3'), M('C#4'), M('E4'), M('G4'), M('Bb4')], dur: 0.25, v: 0.75 });
      p('timp', 0.85, { n: 33, v: 0.8, ring: 0.6 });
      p('brass', T, { notes: [M('D4'), M('A4'), M('D5'), M('F#5'), M('A5')], dur: 1.5, v: 1, r: 0.8 });
      p('choir', T, { notes: [M('D3'), M('A3'), M('D4'), M('F#4'), M('A4')], dur: 2.8, v: 0.85, a: 0.2, r: 2.6, vowel: 'a' });
      p('boom', T, { v: 1, ring: 2.6 });
      p('gong', T, { n: 26, v: 1, ring: 8 });
      p('crash', T, { v: 0.6, len: 3 });
      run(p, 'celesta', T + 0.05, ['D5', 'F#5', 'A5', 'D6', 'F#6', 'A6'], 0.08, { v: 0.45, ring: 3 });
      run(p, 'bell', T + 0.2, ['A5', 'D6', 'F#6'], 0.35, { v: 0.5, ring: 5, index: 1.4 });
      return 7;
    },
  },

  /** Ganar mano: salto alegre en quintas (D–A–E–A) con destello de campana. */
  ganar: {
    quant: 'beat', duck: { depth: 0.3, hold: 0.7, rel: 0.7 },
    build(E, t) {
      const p = player(E, t);
      run(p, 'celesta', 0, ['A4', 'D5', 'E5', 'A5'], 0.085, { v: 0.62, ring: 1.4, cresc: 0.1 });
      run(p, 'marimba', 0, ['A3', 'D4', 'E4', 'A4'], 0.085, { v: 0.5, dec: 0.3 });
      p('brass', 0.34, { notes: [M('D5'), M('A5')], dur: 0.25, v: 0.5, r: 0.4 });
      p('bell', 0.34, { n: M('A5'), v: 0.6, ring: 2.4, index: 1.3 });
      p('bell', 0.34, { n: M('D6'), v: 0.45, ring: 2.8 });
      p('clap', 0.34, { v: 0.5 });
      for (let k = 0; k < 5; k++) p('shaker', 0.4 + k * 0.045, { v: 0.35 + k * 0.06, f: 8000 });
      return 3;
    },
  },

  /** Perder mano: descenso en quintas (A–G–E–D), timbal grave y música «hundida». */
  perder: {
    quant: 'beat', duck: { depth: 0.4, hold: 1.0, rel: 1.0 }, dip: true,
    build(E, t) {
      const p = player(E, t);
      [['A4', 0], ['G4', 0.2], ['E4', 0.42], ['D4', 0.72]].forEach(([n, dt], k) => {
        p('ep', dt, { n: M(n), dur: k === 3 ? 0.9 : 0.2, v: 0.62 - k * 0.04 });
        p('celesta', dt + 0.01, { n: M(n) + 12, v: 0.25, ring: 1.2, bright: 0.4 });
      });
      p('timp', 0.72, { n: 38, v: 0.8, ring: 1.3 });
      p('boom', 0.72, { v: 0.45, ring: 1.4 });
      p('choir', 0.6, { notes: [M('D3'), M('A3'), M('F4')], dur: 0.9, v: 0.5, a: 0.3, r: 1.4, vowel: 'u' });
      p('swell', 0.5, { dur: 1.0, from: 3000, to: 200, v: 0.3, down: true });
      return 3.2;
    },
  },

  /** Invocar un arcano: barrido inverso, glissando de celesta en dórico y campanada. */
  arcano: {
    quant: 'beat', duck: { depth: 0.35, hold: 1.2, rel: 1.0 },
    build(E, t) {
      const p = player(E, t);
      p('swell', 0, { dur: 0.85, from: 400, to: 7000, v: 0.55, q: 1.6 });
      p('choir', 0.1, { notes: [M('D4'), M('A4'), M('D5')], dur: 1.6, v: 0.55, a: 0.8, r: 1.4, vowel: 'a' });
      run(p, 'celesta', 0.5, ['D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6', 'D6'], 0.065, { v: 0.4, ring: 1.8, cresc: 0.06 });
      p('bell', 0.98, { n: M('A5'), v: 0.6, ring: 3.2, index: 1.5 });
      p('bell', 0.98, { n: M('D6'), v: 0.5, ring: 3.6 });
      p('bell', 0.98, { n: M('E6'), v: 0.35, ring: 3.6 });
      p('gong', 0.98, { n: 38, v: 0.55, ring: 5 });
      p('crash', 0.98, { v: 0.25, len: 1.6 });
      return 4.5;
    },
  },
};

export const STINGER_NAMES = Object.keys(STINGERS);

/** Nombres alternativos (las rarezas del juego están en masculino y sin tilde). */
export const STINGER_ALIAS = { raro: 'rara', epico: 'epica', mitico: 'mitica', exotico: 'exotica', win: 'ganar', lose: 'perder', arcana: 'arcano', pack: 'sobre' };
export const COOLDOWN = { comun: 0.05, ganar: 0.8, perder: 0.8, arcano: 0.9, sobre: 3, rara: 0.5, epica: 0.5, mitica: 0.5, exotica: 2 };
