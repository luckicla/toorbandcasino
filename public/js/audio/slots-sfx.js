// Sonido de la tragaperras «El Oráculo». Se suma a los efectos del motor (SFX de stingers.js) sin tocar sus archivos:
//   import { registerSlotsSfx } from '../audio/slots-sfx.js'; registerSlotsSfx();  → sfx.play('slotLever') …
// Todo es síntesis + foley del motor, en Re menor y por los buses 'fx' (seco) y 'fxw' (con reverb), así empasta con la música.
// Reglas de diseño responsable: lo que no llega a 1× la apuesta NO suena a premio (silencio); el crescendo de la anticipación
// es el mismo para cualquier resultado que lo dispare; nada de «casi».
import { INSTR } from './instruments.js';
import { SFX, SFX_COOLDOWN } from './stingers.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const play = (E, bus, inst, t, n, dur, v, o = {}) => { const ins = INSTR[inst]; ins.play(E, E.strip(bus, inst, ins.strip), t, n, dur, v, o); };
const foley = (E, bus, key, t, o = {}) => { E.need('foley'); return E.sample(E.buf('foley', key), E.strip(bus, 'foley', {}), t, o); };
const pickKey = (E, base, n) => E.pick('fx:' + base, Array.from({ length: n }, (_, i) => base + (i + 1)));
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

function noiseBuf(E) {
  if (!E._slNoise) {
    const n = Math.floor(E.sr * 2), b = E.ctx.createBuffer(1, n, E.sr), d = b.getChannelData(0);
    let s = 16807;
    for (let i = 0; i < n; i++) { s = (s * 48271) % 2147483647; d[i] = s / 1073741823.5 - 1; }
    E._slNoise = b;
  }
  return E._slNoise;
}
/** Soplo de ruido filtrado: el filtro y la ganancia siguen las curvas [[t, valor], …] (relativas a t). */
function whirr(E, bus, t, dur, { f = [[0, 500], [1, 500]], g = [[0, 0], [0.05, 0.1], [1, 0]], q = 1.2, type = 'bandpass', pan = 0 } = {}) {
  const c = E.ctx, src = c.createBufferSource();
  src.buffer = noiseBuf(E); src.loop = true;
  const flt = E.F(type, f[0][1], q), gn = E.G(0);
  flt.frequency.setValueAtTime(f[0][1], t);
  for (const [k, v] of f.slice(1)) flt.frequency.linearRampToValueAtTime(v, t + k * dur);
  gn.gain.setValueAtTime(0, t);
  for (const [k, v] of g) gn.gain.linearRampToValueAtTime(v, t + k * dur);
  let out = gn;
  if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; gn.connect(p); out = p; }
  src.connect(flt).connect(gn);
  out.connect(E.strip(bus, 'slotwhirr', { eq: [['highpass', 120, 0.7]] }));
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
}
function blip(E, bus, t, f, amp, tau, type = 'sine', f2 = null) {
  const o = E.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + tau * 3);
  const g = E.G(0);
  o.connect(g).connect(E.strip(bus, 'slotblip', { eq: [['highpass', 50, 0.7]] }));
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.002); g.gain.setTargetAtTime(0, t + 0.002, tau);
  o.start(t); o.stop(t + tau * 9 + 0.02);
}
function coins(E, t, n, gain = 0.5, gap = 0.06, bus = 'fx') {
  let at = t;
  for (let k = 0; k < n; k++) {
    foley(E, bus, pickKey(E, 'chip', 6), at, { rate: rnd(0.9, 1.2), gain: gain * rnd(0.55, 1), pan: rnd(-0.5, 0.5) });
    if (k % 3 === 0) blip(E, bus, at + 0.004, rnd(2400, 3600), 0.018, 0.05);
    at += gap * rnd(0.6, 1.3);
  }
  return at - t;
}
const gliss = (E, t, notes, span, v, bus = 'fxw') => notes.forEach((n, k) => play(E, bus, E.ready?.('harp') ? 'harp' : 'celesta', t + (k / Math.max(1, notes.length - 1)) * span, n, 1.4, v * (0.75 + 0.25 * k / notes.length)));

// Escala de Re menor (notas MIDI) para los repiques de los rodillos y las cartas
const PENT = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84];

const LEVELS = {
  small(E, t) { play(E, 'fxw', 'celesta', t, 81, 0.7, 0.4, { ring: true }); play(E, 'fxw', 'celesta', t + 0.09, 86, 0.9, 0.42, { ring: true }); return coins(E, t + 0.1, 4, 0.4) + 0.6; },
  good(E, t) {
    gliss(E, t, [69, 72, 76, 81, 84, 88], 0.36, 0.5);
    play(E, 'fxw', 'vibes', t + 0.34, 74, 1.6, 0.5, { ring: true }); play(E, 'fxw', 'bell', t + 0.34, 86, 2.4, 0.3, { short: true });
    return coins(E, t + 0.2, 9, 0.46, 0.07) + 1.4;
  },
  big(E, t) {
    foley(E, 'fxw', 'whoosh1', t, { gain: 0.24, rate: 1.1 });
    play(E, 'fxw', 'choir', t, [50, 57, 62, 65], 1.6, 0.5, { att: 0.2, rel: 1 });
    gliss(E, t + 0.05, [62, 65, 69, 72, 74, 77, 81, 84, 86, 89], 0.5, 0.55);
    play(E, 'fx', 'boom', t + 0.55, 38, 0.9, 0.7); play(E, 'fxw', 'bell', t + 0.55, 62, 3, 0.55);
    [74, 77, 81, 86].forEach((n, k) => play(E, 'fxw', 'celesta', t + 0.6 + k * 0.07, n, 1.4, 0.45, { ring: true }));
    return coins(E, t + 0.5, 16, 0.5, 0.075) + 2;
  },
  epic(E, t) {
    foley(E, 'fxw', 'swell15', t, { gain: 0.34 });
    play(E, 'fxw', 'choir', t, [50, 57, 62, 65, 69], 2.2, 0.62, { att: 1.4, rel: 1.2 });
    [0, 0.5, 0.95, 1.3, 1.55].forEach((dt, k) => play(E, 'fx', 'boom', t + dt, 38, 0.3, 0.3 + k * 0.1));
    const h = t + 1.6;
    play(E, 'fx', 'boom', h, 36, 1.4, 1); play(E, 'fxw', 'bell', h, 62, 4, 0.7);
    gliss(E, h - 0.2, [62, 65, 69, 72, 74, 77, 81, 84, 86, 89, 93], 0.5, 0.6);
    [74, 77, 81, 86, 89].forEach((n, k) => play(E, 'fxw', 'celesta', h + 0.04 + k * 0.06, n, 1.8, 0.55, { ring: true }));
    return coins(E, h, 30, 0.52, 0.07) + 3;
  },
  jackpot(E, t) {
    foley(E, 'fxw', 'swell275', t, { gain: 0.5 });
    play(E, 'fxw', 'choir', t, [50, 57, 64, 65, 72], 2.8, 0.7, { att: 2.4, rel: 0.4 });
    [0, 1, 1.7, 2.2, 2.5, 2.65].forEach((dt, k) => play(E, 'fx', 'boom', t + dt, 36, 0.3, 0.34 + k * 0.1));
    const h = t + 2.75;
    play(E, 'fx', 'boom', h, 36, 1.8, 1); play(E, 'fxw', 'bell', h, 62, 5, 0.8); play(E, 'fxw', 'bell', h + 0.02, 69, 5, 0.5);
    play(E, 'fxw', 'choir', h, [50, 57, 64, 65, 69], 2.4, 0.62, { att: 0.03, rel: 1.8 });
    gliss(E, h - 0.4, [57, 62, 65, 69, 72, 74, 77, 81, 84, 86, 89, 93, 96], 0.7, 0.66);
    [74, 77, 81, 86, 89, 93].forEach((n, k) => play(E, 'fxw', 'celesta', h + 0.05 + k * 0.07, n, 2, 0.6, { ring: true }));
    [0, 0.8, 1.6, 2.4].forEach((dt, k) => play(E, 'fxw', 'vibes', h + 1 + dt, PENT[(k * 2) % PENT.length] + 12, 1.6, 0.4, { ring: true }));
    return coins(E, h + 0.1, 60, 0.55, 0.06) + 4;
  },
};

const DESIGNS = {
  /** Palanca: roce grave, trinquete descendente y golpe de resorte. */
  slotLever(E, t) {
    foley(E, 'fx', 'slide', t, { gain: 0.5, rate: 0.55 });
    for (let k = 0; k < 7; k++) blip(E, 'fx', t + 0.02 + k * 0.034, 1500 - k * 90, 0.03, 0.004, 'square');
    foley(E, 'fx', pickKey(E, 'tap', 3), t + 0.26, { gain: 0.7, rate: 0.55 });
    blip(E, 'fx', t + 0.26, 110, 0.3, 0.05, 'sine', 55);
    return 0.5;
  },
  /** Arranque de los rodillos: whoosh creciente + resorte (dura lo mismo que el giro más largo, tiempos fijos). */
  slotSpin(E, t, o = {}) {
    const stops = o.stops || [0.9, 1.2, 1.5, 1.8, 2.1], end = stops[stops.length - 1];
    foley(E, 'fxw', 'whoosh2', t, { gain: 0.18, rate: 1.05 });
    whirr(E, 'fx', t, end + 0.1, { f: [[0, 420], [0.18, 900], [0.75, 1000], [1, 520]], g: [[0, 0], [0.1, 0.07], [0.8, 0.06], [1, 0]], q: 0.9 });
    whirr(E, 'fx', t, end + 0.1, { f: [[0, 2800], [0.2, 4200], [1, 2400]], g: [[0, 0], [0.12, 0.02], [0.85, 0.018], [1, 0]], q: 1.8, pan: 0.2 });
    for (let k = 0; k < 18; k++) blip(E, 'fx', t + 0.05 + k * 0.045, 700 + (k % 3) * 40, 0.012, 0.004, 'square');
    return end + 0.2;
  },
  /** Un rodillo se detiene: golpe seco con peso, tono propio por rodillo. */
  slotStop(E, t, o = {}) {
    const i = Math.max(0, Math.min(4, o.i ?? 0)), g = o.gain ?? 1;
    foley(E, 'fx', pickKey(E, 'tap', 3), t, { gain: 0.62 * g, rate: 0.62 + i * 0.02 });
    blip(E, 'fx', t, 130 - i * 4, 0.32 * g, 0.045, 'sine', 62);
    play(E, 'fxw', 'celesta', t + 0.005, PENT[i + (o.high ? 4 : 2)], 0.5, 0.12 * g, { ring: true });
    return 0.5;
  },
  /** Dispersor (Rueda) que cae: campana creciente con cada rueda. */
  slotWheel(E, t, o = {}) {
    const n = Math.max(1, Math.min(5, o.n ?? 1));
    play(E, 'fxw', 'bell', t, 69 + n * 3, 2.5, 0.5, { short: true });
    play(E, 'fxw', 'vibes', t + 0.02, 74 + n * 2, 1.6, 0.4, { ring: true });
    foley(E, 'fxw', 'swell12', t, { gain: 0.1 * n });
    return 2;
  },
  /** Anticipación: crescendo en tensión y latidos. La misma para cualquier resultado que la dispare. */
  slotAnticipate(E, t, o = {}) {
    const d = o.dur ?? 1.2;
    foley(E, 'fxw', 'swell12', t, { gain: 0.34 });
    play(E, 'fxw', 'choir', t, [50, 57, 62], d, 0.4, { att: d * 0.9, rel: 0.3 });
    for (let k = 0; k < 6; k++) { const at = t + (k / 6) * d; blip(E, 'fx', at, 70 + k * 6, 0.16 + k * 0.03, 0.05, 'sine', 48); }
    whirr(E, 'fxw', t, d, { f: [[0, 1000], [1, 5200]], g: [[0, 0], [0.9, 0.07], [1, 0]], q: 1.5, type: 'bandpass' });
    return d + 0.3;
  },
  slotWin(E, t, o = {}) { return (LEVELS[o.level] || LEVELS.small)(E, t); },
  /** Una moneda de la cascada. */
  slotCoin(E, t, o = {}) { foley(E, 'fx', pickKey(E, 'chip', 6), t, { gain: 0.3 * (o.gain ?? 1), rate: rnd(0.95, 1.35), pan: o.pan ?? rnd(-0.5, 0.5) }); return 0.2; },
  /** Cuenta del marcador de premio. */
  slotTick(E, t, o = {}) { blip(E, 'fx', t, 1900 + (o.k ?? 0) * 12, 0.03, 0.01); return 0.1; },
  slotBet(E, t, o = {}) { const k = o.k ?? 0; blip(E, 'fx', t, 1250 + k * 90, 0.05, 0.012); foley(E, 'fx', pickKey(E, 'tap', 3), t, { gain: 0.14, rate: 1.7 + k * 0.05 }); return 0.15; },
  /** Voltear una carta del bonus: tono según el valor (más alto = más agudo y brillante). */
  slotCard(E, t, o = {}) {
    const v = o.v ?? 2, tier = v >= 50 ? 5 : v >= 22 ? 4 : v >= 12 ? 3 : v >= 6 ? 2 : v >= 4 ? 1 : 0;
    foley(E, 'fx', pickKey(E, 'flip', 3), t, { gain: 0.55 });
    play(E, 'fxw', 'celesta', t + 0.12, PENT[2 + tier * 1.4 | 0], 1.2, 0.35 + tier * 0.05, { ring: true });
    if (tier >= 3) { play(E, 'fxw', 'bell', t + 0.14, 74 + tier * 2, 2.5, 0.4, { short: true }); coins(E, t + 0.2, tier * 3, 0.4, 0.06); }
    if (tier >= 5) { play(E, 'fx', 'boom', t + 0.12, 36, 1.2, 0.8); gliss(E, t + 0.1, [69, 72, 76, 81, 84, 88, 93], 0.4, 0.6); }
    return 1.5;
  },
  /** Entrada de la Tirada del Destino: la Rueda gira y se abre el tablero. */
  slotBonusIn(E, t) {
    foley(E, 'fxw', 'swell15', t, { gain: 0.4 });
    play(E, 'fxw', 'choir', t, [50, 57, 64, 65], 1.6, 0.55, { att: 1.1, rel: 0.8 });
    [0, 0.6, 1.0, 1.25].forEach((dt, k) => play(E, 'fx', 'boom', t + dt, 38, 0.3, 0.3 + k * 0.12));
    play(E, 'fxw', 'bell', t + 1.55, 62, 4, 0.6); gliss(E, t + 1.4, [62, 65, 69, 72, 76, 81], 0.3, 0.5);
    return 3;
  },
  /** Cierre del bonus: acorde de resolución. */
  slotBonusEnd(E, t, o = {}) { return (LEVELS[o.level] || LEVELS.small)(E, t); },
  /** Descanso: nota larga y suave (no es una alarma). */
  slotRest(E, t) { play(E, 'fxw', 'celesta', t, 74, 2, 0.3, { ring: true }); play(E, 'fxw', 'celesta', t + 0.3, 69, 2.4, 0.3, { ring: true }); play(E, 'fxw', 'bell', t + 0.3, 57, 3, 0.2); return 3; },
};

const COOL = { slotLever: 0.4, slotSpin: 0.6, slotStop: 0.05, slotWheel: 0.2, slotAnticipate: 0.8, slotWin: 0.5, slotCoin: 0.02, slotTick: 0.025, slotBet: 0.05, slotCard: 0.2, slotBonusIn: 2, slotBonusEnd: 1, slotRest: 5 };

let done = false;
/** Idempotente: añade los efectos de la tragaperras a los del motor. */
export function registerSlotsSfx() {
  if (done) return;
  done = true;
  Object.assign(SFX, DESIGNS);
  Object.assign(SFX_COOLDOWN, COOL);
}
export const SLOTS_SFX = Object.keys(DESIGNS);
