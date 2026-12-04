// Stingers musicales y efectos de sonido. Todos en la tonalidad de la banda (Re menor) para que, aunque suenen encima
// de la música, empasten. Van por los buses de efectos ('fx' casi seco, 'fxw' con mucha reverb), que no se ahogan.
// Cada diseño: build(E, t, o) → duración en s.
import { INSTR } from './instruments.js';

const play = (E, bus, inst, t, n, dur, v, o = {}) => { const ins = INSTR[inst]; ins.play(E, E.strip(bus, inst, ins.strip), t, n, dur, v, o); };
const foley = (E, bus, key, t, o = {}) => { E.need('foley'); return E.sample(E.buf('foley', key), E.strip(bus, 'foley', {}), t, o); };
const rnd = (a, b) => a + Math.random() * (b - a);
const pickKey = (E, base, n) => E.pick('fx:' + base, Array.from({ length: n }, (_, i) => base + (i + 1)));

/** Sonido sintético muy corto (clic/hover). */
function blip(E, bus, t, f, amp, tau, type = 'sine') {
  const o = E.ctx.createOscillator(); o.type = type; o.frequency.value = f;
  const g = E.G(0);
  o.connect(g).connect(E.strip(bus, 'blip', { eq: [['highpass', 400, 0.7]] }));
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.0015); g.gain.setTargetAtTime(0, t + 0.0015, tau);
  o.start(t); o.stop(t + tau * 10 + 0.01);
}
/** Fichas que caen y se asientan: choques cada vez más juntos y suaves. */
function chips(E, t, n = 4, gain = 0.6, bus = 'fx') {
  let at = t;
  for (let k = 0; k < n; k++) {
    foley(E, bus, pickKey(E, 'chip', 6), at, { rate: rnd(0.93, 1.08), gain: gain * Math.pow(0.82, k) * rnd(0.75, 1), pan: rnd(-0.3, 0.3) });
    at += rnd(0.035, 0.075) * Math.pow(0.85, k) + (k === 0 ? 0.02 : 0);
  }
  return at - t + 0.15;
}
/** Glissando: arpa si su banco ya está listo; si no, celesta. */
function gliss(E, bus, t, notes, span, v) {
  E.need('harp');
  const inst = E.ready('harp') ? 'harp' : 'celesta';
  notes.forEach((n, k) => play(E, bus, inst, t + (k / Math.max(1, notes.length - 1)) * span, n, 1.5, v * (0.75 + 0.25 * k / notes.length)));
}
const DMIN = [50, 52, 53, 55, 57, 58, 60, 62, 64, 65, 67, 69, 70, 72, 74, 76, 77, 79, 81, 82, 84, 86];
const range = (lo, hi) => DMIN.filter((n) => n >= lo && n <= hi);
const WHOLE = [84, 82, 80, 78, 76, 74, 72, 70];

export const STINGERS = {
  /* ── apertura de sobres ── */
  sobre: {
    drown: true,
    build(E, t) {
      const HIT = 2.75;
      foley(E, 'fxw', 'swell275', t, { gain: 0.42 });
      play(E, 'fxw', 'choir', t, [50, 57, 64, 65, 72], HIT, 0.62, { att: HIT * 0.95, rel: 0.3 });
      [0, 0.95, 1.6, 2.08, 2.42].forEach((dt, k) => play(E, 'fx', 'boom', t + dt, 38, 0.3, 0.3 + k * 0.1));
      gliss(E, 'fxw', t + HIT - 0.55, range(62, 86), 0.5, 0.5);
      const h = t + HIT;
      play(E, 'fx', 'boom', h, 38, 1.2, 0.95);
      play(E, 'fxw', 'bell', h, 62, 4, 0.7);
      play(E, 'fxw', 'choir', h, [50, 57, 64, 65, 69], 1.2, 0.55, { att: 0.03, rel: 1.4 });
      [74, 77, 81, 86].forEach((n, k) => play(E, 'fxw', 'celesta', h + 0.05 + k * 0.06, n, 1.5, 0.5, { ring: true }));
      return HIT + 3.2;
    },
  },
  comun: {
    build(E, t) { play(E, 'fxw', 'celesta', t, 81, 0.6, 0.45, { ring: true }); play(E, 'fxw', 'celesta', t + 0.09, 86, 0.8, 0.5, { ring: true }); return 1.4; },
  },
  rara: {
    build(E, t) {
      [86, 89, 93].forEach((n, k) => play(E, 'fxw', 'celesta', t + k * 0.07, n, 1, 0.5, { ring: true }));
      play(E, 'fxw', 'vibes', t, 74, 1.4, 0.55, { ring: true });
      foley(E, 'fxw', 'whoosh1', t - 0.05, { gain: 0.12, rate: 1.4 });
      return 2.2;
    },
  },
  epica: {
    build(E, t) {
      gliss(E, 'fxw', t, range(62, 86), 0.5, 0.5);
      play(E, 'fxw', 'bell', t + 0.5, 74, 3, 0.6);
      play(E, 'fxw', 'choir', t + 0.3, [50, 57, 64, 65, 69], 1.4, 0.45, { att: 0.4, rel: 1.2 });
      play(E, 'fxw', 'celesta', t + 0.55, 88, 1, 0.45, { ring: true }); play(E, 'fxw', 'celesta', t + 0.62, 93, 1, 0.4, { ring: true });
      return 3.2;
    },
  },
  mitica: {
    build(E, t) {
      const HIT = 1.5;
      foley(E, 'fxw', 'swell15', t, { gain: 0.45 });
      play(E, 'fxw', 'choir', t, [50, 57, 65, 72, 76], HIT, 0.55, { att: HIT, rel: 0.2 });
      gliss(E, 'fxw', t + 0.95, range(57, 81), 0.5, 0.45);
      const h = t + HIT;
      play(E, 'fx', 'boom', h, 38, 1.5, 1);
      play(E, 'fxw', 'bell', h, 62, 5, 0.8); play(E, 'fxw', 'bell', h + 0.02, 69, 4, 0.45);
      play(E, 'fxw', 'choir', h, [50, 57, 66, 73, 76], 2.4, 0.62, { att: 0.04, rel: 1.6 });   // Re mayor: la luz al final
      [98, 93, 90, 86, 81, 78, 74].forEach((n, k) => play(E, 'fxw', 'celesta', h + 0.08 + k * 0.11, n, 1, 0.42 - k * 0.03, { ring: true }));
      play(E, 'fxw', 'vibes', h, [62, 66, 69, 73].at(0), 2, 0.5, { ring: true });
      return HIT + 4;
    },
  },
  exotica: {
    build(E, t) {
      play(E, 'fxw', 'organ', t, [63, 69, 74], 1.6, 0.55, { att: 0.15, rel: 0.8 });
      play(E, 'fxw', 'bell', t, 75, 3, 0.5); play(E, 'fxw', 'bell', t + 0.11, 81, 3, 0.45);
      WHOLE.forEach((n, k) => play(E, 'fxw', 'celesta', t + 0.2 + k * 0.065, n, 1, 0.4, { ring: true }));
      foley(E, 'fxw', 'whooshDown', t, { gain: 0.2 });
      return 3.4;
    },
  },
  cajaexotica: {
    build(E, t) {
      const HIT = 1.2;
      foley(E, 'fxw', 'swell12', t, { gain: 0.45 });
      play(E, 'fxw', 'choir', t, [51, 57, 62, 67], HIT, 0.5, { att: HIT, rel: 0.2 });
      [...WHOLE].reverse().forEach((n, k) => play(E, 'fxw', 'celesta', t + 0.7 + k * 0.06, n - 12, 0.6, 0.35));
      const h = t + HIT;
      play(E, 'fx', 'boom', h, 38, 1.2, 0.95);
      play(E, 'fxw', 'bell', h, 63, 4, 0.7); play(E, 'fxw', 'bell', h + 0.03, 69, 3.5, 0.5);
      play(E, 'fxw', 'organ', h, [51, 57, 63, 69, 74], 1.8, 0.5, { att: 0.02, rel: 1 });
      return HIT + 3.6;
    },
  },

  /* ── mesa ── */
  ganar: {
    build(E, t) {
      [62, 66, 69, 73, 76, 81].forEach((n, k) => { play(E, 'fxw', 'vibes', t + k * 0.065, n, 1.2, 0.62 + k * 0.03, { ring: true }); play(E, 'fxw', 'celesta', t + k * 0.065 + 0.03, n + 12, 0.6, 0.3); });
      play(E, 'fxw', 'bell', t + 0.42, 81, 2.5, 0.3, { short: true });
      chips(E, t + 0.12, 5, 0.32);
      return 2.4;
    },
  },
  perder: {
    build(E, t) {
      E.need('bass');
      play(E, 'fx', 'bass', t, 38, 1.1, 0.55, { bend: 8, rel: 0.3 });
      [65, 64, 62].forEach((n, k) => play(E, 'fxw', 'rhodes', t + 0.08 + k * 0.32, n, k === 2 ? 1.3 : 0.4, 0.34 - k * 0.03));
      play(E, 'fxw', 'rhodes', t + 0.72, [53, 57, 60], 1.3, 0.26);
      return 2.4;
    },
  },
  arcano: {
    build(E, t) {
      foley(E, 'fxw', 'whoosh2', t, { gain: 0.38 });
      play(E, 'fxw', 'bell', t + 0.38, 62, 4, 0.6);
      play(E, 'fxw', 'choir', t + 0.2, [50, 57, 62, 65, 76], 1.3, 0.4, { att: 0.25, rel: 1.3 });
      [86, 88, 93, 97].forEach((n, k) => play(E, 'fxw', 'celesta', t + 0.42 + k * 0.05 + Math.random() * 0.03, n, 1.2, 0.34, { ring: true }));
      return 4;
    },
  },
};

/* ── efectos de sonido (no tocan la música) ── */
export const SFX = {
  deal: (E, t, o = {}) => { foley(E, 'fx', pickKey(E, 'slide', 3), t, { gain: 0.42 * (o.gain ?? 1), rate: rnd(0.92, 1.1), pan: o.pan ?? rnd(-0.15, 0.15) }); foley(E, 'fx', pickKey(E, 'tap', 3), t + (o.land ?? 0.15), { gain: 0.5 * (o.gain ?? 1), rate: rnd(0.95, 1.08), pan: o.pan ?? 0 }); return 0.4; },
  flip: (E, t) => { foley(E, 'fx', pickKey(E, 'flip', 3), t, { gain: 0.5, rate: rnd(0.95, 1.06) }); return 0.4; },
  chips: (E, t, o = {}) => chips(E, t, Math.max(1, Math.min(8, o.n ?? 4)), 0.55 * (o.gain ?? 1)),
  bet: (E, t, o = {}) => { foley(E, 'fx', pickKey(E, 'slide', 3), t, { gain: 0.28, rate: 0.62 }); return chips(E, t + 0.07, o.n ?? 3, 0.5) + 0.07; },
  call: (E, t, o = {}) => SFX.bet(E, t, o),
  win: (E, t) => STINGERS.ganar.build(E, t),
  lose: (E, t) => STINGERS.perder.build(E, t),
  blackjack: (E, t) => {
    gliss(E, 'fxw', t, [62, 66, 69, 74, 78, 81, 86, 90], 0.36, 0.55);
    play(E, 'fxw', 'vibes', t + 0.4, [62, 66, 69, 73, 76].at(0), 2, 0.6, { ring: true });
    [69, 73, 76].forEach((n, k) => play(E, 'fxw', 'vibes', t + 0.4 + k * 0.02, n, 2, 0.5, { ring: true }));
    play(E, 'fxw', 'bell', t + 0.4, 86, 3, 0.45, { short: true });
    foley(E, 'fxw', 'whoosh1', t + 0.05, { gain: 0.22 });
    chips(E, t + 0.25, 7, 0.38);
    return 3;
  },
  arcano: (E, t) => STINGERS.arcano.build(E, t),
  presagio: (E, t) => {
    play(E, 'fxw', 'choir', t, [57, 63], 1.6, 0.42, { att: 0.7, rel: 1.2 });
    play(E, 'fxw', 'bell', t + 0.15, 57, 4, 0.4);
    foley(E, 'fxw', 'whooshDown', t, { gain: 0.2 });
    play(E, 'fxw', 'celesta', t + 0.5, 100, 1.5, 0.22, { ring: true }); play(E, 'fxw', 'celesta', t + 0.56, 101, 1.5, 0.2, { ring: true });
    return 3;
  },
  rasgar: (E, t) => { foley(E, 'fx', pickKey(E, 'tear', 2), t, { gain: 0.6, rate: rnd(0.95, 1.05) }); foley(E, 'fxw', 'whoosh1', t + 0.05, { gain: 0.1, rate: 1.6 }); return 0.7; },
  click: (E, t) => { blip(E, 'fx', t, rnd(1750, 1950), 0.045, 0.012); foley(E, 'fx', pickKey(E, 'tap', 3), t, { gain: 0.12, rate: rnd(1.7, 2) }); return 0.15; },
  hover: (E, t) => { blip(E, 'fx', t, rnd(2600, 2900), 0.012, 0.018); return 0.1; },
  menu: (E, t) => { foley(E, 'fx', 'whoosh1', t, { gain: 0.16, rate: 1.35 }); play(E, 'fxw', 'celesta', t + 0.04, 93, 0.4, 0.22); play(E, 'fxw', 'celesta', t + 0.1, 98, 0.5, 0.2); return 0.9; },
  whoosh: (E, t) => { foley(E, 'fx', 'whoosh1', t, { gain: 0.3 }); return 0.6; },
};
SFX.open = SFX.menu;
for (const k of ['comun', 'rara', 'epica', 'mitica', 'exotica', 'sobre', 'cajaexotica']) SFX[k] = (E, t) => STINGERS[k].build(E, t);

export const STINGER_ALIAS = { raro: 'rara', epico: 'epica', mitico: 'mitica', exotico: 'exotica', 'caja-exotica': 'cajaexotica', win: 'ganar', lose: 'perder', arcana: 'arcano', pack: 'sobre', common: 'comun', rare: 'rara', epic: 'epica', mythic: 'mitica', legendary: 'mitica', legendaria: 'mitica' };
export const COOLDOWN = { comun: 0.05, ganar: 0.8, perder: 0.8, arcano: 0.9, sobre: 3, rara: 0.3, epica: 0.4, mitica: 0.5, exotica: 2, cajaexotica: 2 };
export const SFX_COOLDOWN = { hover: 0.06, click: 0.04, deal: 0.035, flip: 0.06, chips: 0.05, bet: 0.12, call: 0.12, menu: 0.15, open: 0.15, presagio: 1.5, rasgar: 0.3, blackjack: 1, win: 0.8, lose: 0.8 };
