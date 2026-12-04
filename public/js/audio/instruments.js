// Instrumentos. Cada uno: { strip (EQ/panorama/trémolo de su canal), play(E, dest, t, n, dur, v, o) }.
//   · Piano eléctrico: FM de dos pares (cuerpo 1:1 con índice que decae + «tine» 14:1 muy corto), trémolo estéreo.
//   · Vibráfono: aditivo con los parciales reales de la lámina (1 : 4 : 10), golpe de maza y trémolo de motor.
//   · Celesta, campanas: aditivos (campana con hum/prime/tercera menor/quinta/nominal y batidos).
//   · Contrabajo pizzicato y arpa: Karplus-Strong extendido (dsp.js) multimuestreado cada 3-4 semitonos.
//   · Pad: supersaw (3 sierras desafinadas y abiertas en estéreo por nota) con ataque lento; el filtro está en el bus.
//   · Vientos suaves (fliscorno con sordina, clarinete), órgano de ruedas con leslie lento, coro de formantes.
//   · Batería de escobillas: samples sintéticos (dsp.js) con variantes «round robin».
import { hz, clamp } from './theory.js';
import { ksString, noise, DRUMS, FOLEY } from './dsp.js';

const TAU = Math.PI * 2;

/* ───────────────────────── Bancos de samples ───────────────────────── */
const BASS_BASES = [28, 31, 34, 37, 40, 43, 46, 49, 52, 55];
const HARP_BASES = [43, 47, 51, 55, 59, 63, 67, 71, 75, 79, 83, 87, 91, 95];
const nearestBase = (bases, n) => bases.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a), bases[0]);

export const BANKS = {
  bass: {
    sr: 24000,
    items: () => BASS_BASES.flatMap((m) => ['s', 'h'].map((L, li) => ({
      key: m + L,
      gen: () => ksString({ f: hz(m), sr: 24000, dur: 2.6, t60: clamp(2.6 - (m - 28) * 0.03, 1.4, 2.6), damp: li ? 0.36 : 0.5, pick: 0.17, bright: li ? 0.55 : 0.25, shape: 0.7, thump: li ? 0.35 : 0.18, seed: m * 3 + li }),
    }))),
  },
  harp: {
    sr: 32000,
    items: () => HARP_BASES.map((m) => ({
      key: String(m),
      gen: () => ksString({ f: hz(m), sr: 32000, dur: 3.4, t60: clamp(6.5 - (m - 43) * 0.09, 1.8, 6.5), damp: clamp(0.18 - (m - 43) * 0.003, 0.02, 0.18), pick: 0.42, bright: 0.45, shape: 0.55, thump: 0.05, seed: m * 7 + 1 }),
    })),
  },
  drums: {
    items: (sr) => [
      ...[1, 2, 3].map((s) => ({ key: 'ride' + s, gen: () => DRUMS.ride(sr, s) })),
      ...[1, 2].map((s) => ({ key: 'bell' + s, gen: () => DRUMS.ride(sr, s + 10, true) })),
      ...[1, 2, 3].map((s) => ({ key: 'hat' + s, gen: () => DRUMS.hat(sr, s) })),
      ...[1, 2, 3, 4].map((s) => ({ key: 'tap' + s, gen: () => DRUMS.brushTap(sr, s) })),
      ...[[1, 0.38], [2, 0.6], [3, 0.95], [4, 0.6]].map(([s, l]) => ({ key: 'swish' + s, gen: () => DRUMS.swish(sr, s, l) })),
      ...[1, 2].map((s) => ({ key: 'kick' + s, gen: () => DRUMS.kick(sr, s) })),
      ...[1, 2].map((s) => ({ key: 'rim' + s, gen: () => DRUMS.rim(sr, s) })),
      ...[1, 2, 3].map((s) => ({ key: 'snap' + s, gen: () => DRUMS.snap(sr, s) })),
      ...[1, 2, 3].map((s) => ({ key: 'shaker' + s, gen: () => DRUMS.shaker(sr, s) })),
      { key: 'tom1', gen: () => DRUMS.tom(sr, 1) },
    ],
  },
  foley: {
    items: (sr) => [
      ...[1, 2, 3, 4, 5, 6].map((s) => ({ key: 'chip' + s, gen: () => FOLEY.chip(sr, s) })),
      ...[1, 2, 3].map((s) => ({ key: 'slide' + s, gen: () => FOLEY.slide(sr, s) })),
      ...[1, 2, 3].map((s) => ({ key: 'tap' + s, gen: () => FOLEY.tap(sr, s) })),
      ...[1, 2, 3].map((s) => ({ key: 'flip' + s, gen: () => FOLEY.flip(sr, s) })),
      ...[1, 2].map((s) => ({ key: 'tear' + s, gen: () => FOLEY.tear(sr, s) })),
      { key: 'whoosh1', gen: () => FOLEY.whoosh(sr, 1, 0.55, true) },
      { key: 'whoosh2', gen: () => FOLEY.whoosh(sr, 2, 0.9, true) },
      { key: 'whooshDown', gen: () => FOLEY.whoosh(sr, 3, 0.7, false) },
      { key: 'swell275', gen: () => FOLEY.swell(sr, 1, 2.75) },
      { key: 'swell15', gen: () => FOLEY.swell(sr, 2, 1.5) },
      { key: 'swell12', gen: () => FOLEY.swell(sr, 3, 1.2) },
      { key: 'noise', gen: () => noise(Math.floor(sr * 2), ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(7)) },
    ],
  },
};

/* ───────────────────────── utilidades de voz ───────────────────────── */
function osc(E, type, f) { const o = E.ctx.createOscillator(); o.type = type; o.frequency.value = Math.min(f, E.sr * 0.45); return o; }
function gain(E, v = 0) { return E.G(v); }
function noiseBuf(E) {
  if (!E._noise) {
    const n = Math.floor(E.sr * 1.5), b = E.ctx.createBuffer(1, n, E.sr), d = b.getChannelData ? b.getChannelData(0) : new Float32Array(n);
    let s = 12345; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; }
    E._noise = b;
  }
  return E._noise;
}
/** Ruido filtrado corto (golpe de maza, clic de tecla, soplo). */
function burst(E, dest, t, { f = 3000, q = 1, type = 'bandpass', amp = 0.1, decay = 0.01, attack = 0.0005, len = null }) {
  const s = E.ctx.createBufferSource(); s.buffer = noiseBuf(E);
  const bq = E.F(type, f, q);
  const g = gain(E, 0);
  s.connect(bq).connect(g).connect(dest);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + attack); g.gain.setTargetAtTime(0, t + attack, decay);
  s.start(t, Math.random() * 0.8); s.stop(t + (len ?? attack + decay * 8));
  return g;
}
/** Parcial senoidal con envolvente (ataque lineal, caída exponencial, apagado al soltar). */
function partial(E, dest, t, f, amp, tau, end, rel = 0.1, attack = 0.002, type = 'sine', detune = 0) {
  if (f >= E.sr * 0.45 || amp <= 0) return null;
  const o = osc(E, type, f); if (detune) o.detune.value = detune;
  const g = gain(E, 0);
  o.connect(g).connect(dest);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(amp, t + attack);
  g.gain.setTargetAtTime(0, t + attack, tau);
  const off = Math.min(end, t + attack + tau * 7);
  if (off > t + attack) g.gain.setTargetAtTime(0, off, rel);
  o.start(t); o.stop(Math.max(t + attack + 0.01, off) + rel * 6);
  return o;
}
const keyTrack = (n, lo, hi, a, b) => a + (b - a) * clamp((n - lo) / (hi - lo), 0, 1);

/* ───────────────────────── Instrumentos ───────────────────────── */
export const INSTR = {
  rhodes: {
    strip: { eq: [['highpass', 110, 0.7], ['peaking', 260, 1, -2], ['peaking', 2300, 0.9, 1.5], ['highshelf', 7000, 0.7, -3]], autopan: { rate: 4.4, depth: 0.32 } },
    play(E, dest, t, n, dur, v, o = {}) {
      const f = hz(n), c = E.ctx;
      const out = gain(E, 0); out.connect(dest);
      const car = osc(E, 'sine', f); car.detune.value = o.det || 0;
      const m1 = osc(E, 'sine', f), g1 = gain(E, 0);
      const kt = keyTrack(n, 48, 84, 1.25, 0.55);
      const I1 = (0.7 + 2.3 * v * v) * kt * f;
      m1.connect(g1).connect(car.frequency);
      g1.gain.setValueAtTime(I1, t); g1.gain.setTargetAtTime(I1 * 0.16, t + 0.004, 0.22 + 0.25 * (1 - v));
      const r2 = f * 14 < 12000 ? 14 : 7;
      const m2 = osc(E, 'sine', f * r2), g2 = gain(E, 0);
      const I2 = (0.25 + 0.75 * v) * 0.9 * kt * f;
      m2.connect(g2).connect(car.frequency);
      g2.gain.setValueAtTime(I2, t); g2.gain.setTargetAtTime(0, t + 0.001, 0.014);
      car.connect(out);
      const A = 0.22 * (0.2 + 0.8 * Math.pow(v, 1.3));
      const tau = keyTrack(n, 40, 88, 2.2, 0.55);
      out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(A, t + 0.0025);
      out.gain.setTargetAtTime(0, t + 0.0025, tau);
      out.gain.setTargetAtTime(0, t + dur, 0.07 + (o.pedal ? 0.4 : 0));
      const stop = t + dur + 0.6 + (o.pedal ? 1.6 : 0);
      for (const x of [car, m1, m2]) { x.start(t); x.stop(stop); }
    },
  },

  vibes: {
    strip: { eq: [['highpass', 170, 0.7], ['peaking', 3200, 1, 1], ['highshelf', 9000, 0.7, -2]], trem: { rate: 5.4, depth: 0.28 }, pan: -0.18 },
    play(E, dest, t, n, dur, v, o = {}) {
      const f = hz(n);
      const L = keyTrack(n, 53, 89, 3.4, 1.3);
      const end = o.ring ? t + 9 : t + dur;
      const out = gain(E, 0.17 * (0.25 + 0.75 * v)); out.connect(dest);
      partial(E, out, t, f, 1, L, end, 0.12, 0.0015);
      partial(E, out, t, f * 3.984, 0.18 * (0.5 + v), L * 0.28, end, 0.08, 0.001);
      partial(E, out, t, f * 9.95, 0.045 * (0.4 + v), 0.09, end, 0.05, 0.0008);
      burst(E, out, t, { f: Math.min(9000, f * 2.6), q: 1.2, amp: 0.25 * v, decay: 0.006 });
    },
  },

  celesta: {
    strip: { eq: [['highpass', 300, 0.7], ['highshelf', 8000, 0.7, -2]], pan: 0.22 },
    play(E, dest, t, n, dur, v, o = {}) {
      const f = hz(n);
      const L = keyTrack(n, 60, 100, 1.9, 0.7);
      const end = t + Math.max(dur, 0.25) + (o.ring ? 2 : 0.4);
      const out = gain(E, 0.13 * (0.3 + 0.7 * v)); out.connect(dest);
      partial(E, out, t, f, 1, L, end, 0.2, 0.0012);
      partial(E, out, t, f * 2, 0.16, L * 0.4, end, 0.15, 0.001);
      partial(E, out, t, f * 4.07, 0.12 * (0.5 + v), L * 0.15, end, 0.1, 0.0008);
      partial(E, out, t, f * 8.8, 0.03 * v, 0.04, end, 0.05, 0.0005);
      burst(E, out, t, { f: 4200, q: 1, amp: 0.08 * v, decay: 0.003 });
    },
  },

  bell: {
    strip: { eq: [['highpass', 160, 0.7], ['highshelf', 9000, 0.7, -2]] },
    play(E, dest, t, n, dur, v, o = {}) {
      const f = hz(n);
      const out = gain(E, 0.09 * (0.3 + 0.7 * v)); out.connect(dest);
      const end = t + Math.max(dur, 4);
      // [razón, amplitud, decaimiento s] — campana de tercera menor con hum una octava abajo y batidos
      const P = [[0.5, 0.42, 4.5], [0.5025, 0.25, 4.2], [1, 0.55, 3.2], [1.19, 0.4, 2.4], [1.5, 0.22, 1.6], [2, 0.6, 2.6], [2.006, 0.3, 2.4], [2.52, 0.16, 0.9], [3, 0.18, 0.7], [4.07, 0.12, 0.35], [5.4, 0.06, 0.18]];
      const ks = o.short ? 0.45 : 1;
      for (const [r, a, d] of P) partial(E, out, t, f * r, a * (r > 2.5 ? 0.6 + 0.6 * v : 1), d * ks, end, 0.6, r < 1 ? 0.01 : 0.0012);
      burst(E, out, t, { f: Math.min(8000, f * 6), q: 0.8, amp: 0.2 * v, decay: 0.004 });
    },
  },

  harp: {
    strip: { eq: [['highpass', 85, 0.7], ['peaking', 240, 1.2, 2], ['peaking', 2800, 1, 1.5], ['highshelf', 9500, 0.7, 1]], pan: -0.22 },
    play(E, dest, t, n, dur, v, o = {}) {
      const base = nearestBase(HARP_BASES, n);
      const b = E.buf('harp', String(base));
      if (!b) { E.need('harp'); return; }
      const rate = Math.pow(2, (n - base) / 12);
      const r = E.sample(b, dest, t, { rate, gain: 0.5 * (0.25 + 0.75 * v), dur: o.damp ? dur + 0.05 : null, rel: 0.12 });
      if (r) { r.src.playbackRate.setValueAtTime(rate * 1.003, t); r.src.playbackRate.setTargetAtTime(rate, t, 0.02); }
    },
  },

  bass: {
    strip: { eq: [['highpass', 36, 0.7], ['peaking', 98, 1, 2.5], ['peaking', 330, 1.1, -3], ['peaking', 850, 1.4, 1.8], ['lowpass', 3400, 0.7]] },
    play(E, dest, t, n, dur, v, o = {}) {
      const base = nearestBase(BASS_BASES, n);
      const layer = v > 0.62 ? 'h' : 's';
      const b = E.buf('bass', base + layer);
      if (!b) { E.need('bass'); return; }
      const rate = Math.pow(2, (n - base) / 12);
      const r = E.sample(b, dest, t, { rate, gain: 0.85 * (0.3 + 0.7 * v), dur: dur, rel: o.rel ?? 0.045 });
      if (r) { r.src.playbackRate.setValueAtTime(rate * Math.pow(2, (o.bend ?? 14) / 1200), t); r.src.playbackRate.setTargetAtTime(rate, t, 0.035); }
    },
  },

  pad: {
    strip: { eq: [['highpass', 150, 0.7], ['peaking', 420, 0.8, -2.5], ['highshelf', 6000, 0.7, -3]] },
    play(E, dest, t, notes, dur, v, o = {}) {
      const ns = Array.isArray(notes) ? notes : [notes];
      const att = o.att ?? 1.1, rel = o.rel ?? 1.5;
      const A = 0.06 * v / Math.sqrt(ns.length);
      const wave = o.wave || 'sawtooth';
      ns.forEach((n, k) => {
        const f = hz(n);
        [-12, 0, 12].forEach((d, j) => {
          const os = osc(E, wave, f); os.detune.value = d + (k % 2 ? 3 : -3);
          const g = gain(E, 0);
          const p = E.ctx.createStereoPanner ? E.ctx.createStereoPanner() : null;
          os.connect(g);
          if (p) { p.pan.value = [-0.75, 0, 0.75][(j + k) % 3]; g.connect(p).connect(dest); } else g.connect(dest);
          const a = A * (d ? 0.8 : 1);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + att);
          g.gain.setTargetAtTime(0, t + Math.max(att, dur), rel / 3);
          os.start(t, 0); os.stop(t + Math.max(att, dur) + rel * 2.5);
        });
      });
    },
  },

  organ: {
    strip: { eq: [['highpass', 70, 0.7], ['lowpass', 5200, 0.7], ['peaking', 900, 1, -1.5]], autopan: { rate: 0.75, depth: 0.45 } },
    play(E, dest, t, notes, dur, v, o = {}) {
      const ns = Array.isArray(notes) ? notes : [notes];
      if (!E._organWave) {
        const real = new Float32Array(9), imag = new Float32Array(9);
        const bars = { 1: 1, 2: 0.55, 3: 0.3, 4: 0.18, 6: 0.06, 8: 0.04 };
        for (const [h, a] of Object.entries(bars)) imag[h] = a;
        E._organWave = E.ctx.createPeriodicWave(real, imag);
      }
      const vib = E.lfo(6.1);
      const A = 0.055 * v / Math.sqrt(ns.length), att = o.att ?? 0.02, rel = o.rel ?? 0.12;
      for (const n of ns) {
        const f = hz(n);
        const g = gain(E, 0); g.connect(dest);
        const o1 = osc(E, 'sine', f); if (o1.setPeriodicWave) o1.setPeriodicWave(E._organWave);
        const o2 = osc(E, 'sine', f / 2);
        const g2 = gain(E, 0.45); o2.connect(g2).connect(g); o1.connect(g);
        const vg = gain(E, 7); vib.connect(vg); vg.connect(o1.detune); vg.connect(o2.detune);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(A, t + att);
        g.gain.setTargetAtTime(0, t + dur, rel / 3);
        for (const x of [o1, o2]) { x.start(t); x.stop(t + dur + rel * 3); }
        if (!o.noClick) burst(E, g, t, { f: 2500, q: 0.7, amp: 0.4, decay: 0.002 });
      }
    },
  },

  horn: {
    strip: { eq: [['highpass', 150, 0.7], ['peaking', 1350, 1.2, 2.5], ['peaking', 3200, 1.5, -1.5], ['highshelf', 6000, 0.7, -5]], pan: 0.12 },
    play(E, dest, t, n, dur, v, o = {}) { brass(E, dest, t, n, dur, v, { ...o, wave: 'sawtooth', bright: 1 }); },
  },
  clar: {
    strip: { eq: [['highpass', 110, 0.7], ['peaking', 1500, 1, 1.5], ['lowpass', 4800, 0.7]], pan: 0.1 },
    play(E, dest, t, n, dur, v, o = {}) { brass(E, dest, t, n, dur, v, { ...o, wave: 'square', bright: 0.7, breath: 0.6 }); },
  },

  choir: {
    strip: { eq: [['highpass', 160, 0.7], ['highshelf', 7000, 0.7, -4]] },
    play(E, dest, t, notes, dur, v, o = {}) {
      const ns = Array.isArray(notes) ? notes : [notes];
      const att = o.att ?? 0.6, rel = o.rel ?? 1.2, A = 0.16 * v / Math.sqrt(ns.length);
      const vib = E.lfo(4.8);
      for (const n of ns) {
        const f = hz(n);
        const sum = gain(E, 0); sum.connect(dest);
        const forms = [[n < 62 ? 650 : 800, 7, 1], [1150, 9, 0.55], [2850, 11, 0.22]];
        const srcs = [-7, 6].map((d) => { const s = osc(E, 'sawtooth', f); s.detune.value = d; const vg = gain(E, 9); vib.connect(vg).connect(s.detune); return s; });
        for (const [ff, q, a] of forms) { const bp = E.F('bandpass', ff, q); const ga = gain(E, a); for (const s of srcs) s.connect(bp); bp.connect(ga).connect(sum); }
        sum.gain.setValueAtTime(0, t); sum.gain.linearRampToValueAtTime(A, t + att); sum.gain.setTargetAtTime(0, t + Math.max(att, dur), rel / 3);
        for (const s of srcs) { s.start(t); s.stop(t + Math.max(att, dur) + rel * 2.5); }
      }
    },
  },

  /** Golpe grave (timbal/«boom» cinematográfico) para los stingers. */
  boom: {
    strip: { eq: [['lowpass', 2500, 0.7]] },
    play(E, dest, t, n, dur, v) {
      const o = osc(E, 'sine', hz(n) * 2.2), g = gain(E, 0);
      o.connect(g).connect(dest);
      o.frequency.setValueAtTime(hz(n) * 2.2, t); o.frequency.setTargetAtTime(hz(n), t, 0.05);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5 * v, t + 0.004); g.gain.setTargetAtTime(0, t + 0.004, 0.35 + dur * 0.2);
      o.start(t); o.stop(t + 3 + dur);
      burst(E, dest, t, { f: 300, type: 'lowpass', q: 0.7, amp: 0.35 * v, decay: 0.03 });
    },
  },
};

/** Viento con soplo: tono (sierra/cuadrada) por paso bajo con envolvente, ataque «scoop», vibrato que entra tarde y ruido de aire. */
function brass(E, dest, t, n, dur, v, o) {
  const f = hz(n);
  const out = gain(E, 0); out.connect(dest);
  const s1 = osc(E, o.wave, f), s2 = osc(E, 'triangle', f); s2.detune.value = 4;
  const lp = E.F('lowpass', f * 1.2, 0.9);
  const g2 = gain(E, 0.5);
  s1.connect(lp); s2.connect(g2).connect(lp); lp.connect(out);
  const scoop = o.scoop ?? (dur > 0.3 ? -45 : -20);
  for (const s of [s1, s2]) { s.detune.setValueAtTime(scoop + (s === s2 ? 4 : 0), t); s.detune.setTargetAtTime(s === s2 ? 4 : 0, t, 0.04); }
  if (dur > 0.45) {
    const vo = osc(E, 'sine', 5.1 + Math.random() * 0.4), vg = gain(E, 0);
    vo.connect(vg); vg.connect(s1.detune); vg.connect(s2.detune);
    vg.gain.setValueAtTime(0, t); vg.gain.setTargetAtTime(13, t + 0.3, 0.25);
    vo.start(t); vo.stop(t + dur + 0.6);
  }
  const top = Math.min(9000, f * (2.2 + 4 * v) * o.bright), sus = Math.min(7000, f * (1.8 + 2.4 * v) * o.bright);
  lp.frequency.setValueAtTime(f * 1.1, t); lp.frequency.setTargetAtTime(top, t, 0.045); lp.frequency.setTargetAtTime(sus, t + 0.12, 0.25);
  lp.frequency.setTargetAtTime(f * 1.2, t + dur, 0.06);
  const A = 0.2 * (0.35 + 0.65 * v);
  out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(A, t + 0.04); out.gain.setTargetAtTime(A * 0.82, t + 0.05, 0.5);
  out.gain.setTargetAtTime(0, t + dur, 0.08);
  s1.start(t); s2.start(t); s1.stop(t + dur + 0.7); s2.stop(t + dur + 0.7);
  burst(E, out, t, { f: 1500 + f, q: 0.8, amp: 0.25 * (o.breath ?? 1), decay: Math.max(0.05, dur * 0.6), attack: 0.03, len: dur + 0.4 });
}

/* ───────────────────────── Batería ───────────────────────── */
const KIT = {
  ride: { keys: ['ride1', 'ride2', 'ride3'], pan: 0.32, g: 0.55, eq: [['highpass', 320, 0.7], ['highshelf', 9000, 0.7, -2]] },
  bell: { keys: ['bell1', 'bell2'], pan: 0.32, g: 0.4, eq: [['highpass', 400, 0.7]] },
  hat: { keys: ['hat1', 'hat2', 'hat3'], pan: -0.32, g: 0.4, eq: [['highpass', 1800, 0.7]] },
  tap: { keys: ['tap1', 'tap2', 'tap3', 'tap4'], pan: -0.06, g: 0.5, eq: [['highpass', 160, 0.7], ['peaking', 3000, 0.8, 1.5]] },
  swish: { keys: ['swish1', 'swish2', 'swish3', 'swish4'], pan: -0.06, g: 0.33, eq: [['highpass', 900, 0.7]] },
  kick: { keys: ['kick1', 'kick2'], pan: 0, g: 0.75, eq: [['lowpass', 1600, 0.7], ['peaking', 62, 1, 2]] },
  rim: { keys: ['rim1', 'rim2'], pan: -0.08, g: 0.38, eq: [['highpass', 300, 0.7]] },
  snap: { keys: ['snap1', 'snap2', 'snap3'], pan: 0.42, g: 0.42, eq: [['highpass', 500, 0.7]] },
  shaker: { keys: ['shaker1', 'shaker2', 'shaker3'], pan: 0.5, g: 0.22, eq: [['highpass', 3000, 0.7]] },
  tom: { keys: ['tom1'], pan: 0.18, g: 0.5, eq: [['highpass', 50, 0.7]] },
};
for (const [name, k] of Object.entries(KIT)) {
  INSTR[name] = {
    drum: true,
    strip: { eq: k.eq, pan: k.pan },
    play(E, dest, t, n, dur, v, o = {}) {
      if (!E.ready('drums')) { E.need('drums'); return; }
      let keys = k.keys;
      if (name === 'swish' && o.len) keys = o.len > 0.8 ? ['swish3'] : o.len < 0.45 ? ['swish1'] : ['swish2', 'swish4'];
      const key = E.pick(name, keys, o.rng);
      const rate = (o.rate ?? 1) * (1 + ((o.rng ? o.rng() : Math.random()) - 0.5) * 0.03);
      E.sample(E.buf('drums', key), dest, t, { rate, gain: k.g * v * v * 1.4, pan: o.pan ?? null });
    },
  };
}

export const INSTR_NAMES = Object.keys(INSTR);
