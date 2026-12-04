// DSP en JavaScript puro (Float32Array, sin Web Audio): genera una vez los «samples» sintéticos que luego se disparan
// con AudioBufferSourceNode: cuerdas por modelado físico (Karplus-Strong extendido), batería de escobillas, efectos
// de cartas/fichas y respuestas al impulso de las reverbs. Determinista con semilla: se prueba en Node.
import { mulberry32 } from './theory.js';

const TAU = Math.PI * 2;

/* ───────────────────────── Filtros ───────────────────────── */
/** Biquad RBJ. type: lowpass · highpass · bandpass · peaking · lowshelf · highshelf */
export class Biquad {
  constructor(type, f, sr, q = 0.707, gainDb = 0) { this.z1 = this.z2 = 0; this.set(type, f, sr, q, gainDb); }
  set(type, f, sr, q = 0.707, gainDb = 0) {
    const w = TAU * Math.min(f, sr * 0.49) / sr, cw = Math.cos(w), sw = Math.sin(w), al = sw / (2 * q), A = Math.pow(10, gainDb / 40);
    let b0, b1, b2, a0, a1, a2;
    switch (type) {
      case 'lowpass': b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break;
      case 'highpass': b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break;
      case 'bandpass': b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break;
      case 'peaking': b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A; break;
      case 'lowshelf': { const s = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) - (A - 1) * cw + s); b1 = 2 * A * ((A - 1) - (A + 1) * cw); b2 = A * ((A + 1) - (A - 1) * cw - s); a0 = (A + 1) + (A - 1) * cw + s; a1 = -2 * ((A - 1) + (A + 1) * cw); a2 = (A + 1) + (A - 1) * cw - s; break; }
      case 'highshelf': { const s = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) + (A - 1) * cw + s); b1 = -2 * A * ((A - 1) + (A + 1) * cw); b2 = A * ((A + 1) + (A - 1) * cw - s); a0 = (A + 1) - (A - 1) * cw + s; a1 = 2 * ((A - 1) - (A + 1) * cw); a2 = (A + 1) - (A - 1) * cw - s; break; }
      default: throw new Error('biquad ' + type);
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  /** Transposed direct form II. */
  tick(x) { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; return y; }
  run(buf) { for (let i = 0; i < buf.length; i++) buf[i] = this.tick(buf[i]); return buf; }
}
export const filt = (buf, type, f, sr, q, g) => new Biquad(type, f, sr, q, g).run(buf);

/** Filtro con frecuencia variable en el tiempo: fOf(t) se evalúa cada 32 muestras. */
export function sweep(buf, type, sr, fOf, q = 0.707) {
  const bq = new Biquad(type, fOf(0), sr, q);
  for (let i = 0; i < buf.length; i++) {
    if ((i & 31) === 0) { const z1 = bq.z1, z2 = bq.z2; bq.set(type, fOf(i / sr), sr, q); bq.z1 = z1; bq.z2 = z2; }
    buf[i] = bq.tick(buf[i]);
  }
  return buf;
}

/* ───────────────────────── Utilidades ───────────────────────── */
export function noise(n, rng) { const b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = rng() * 2 - 1; return b; }
export function peak(buf) { let p = 0; for (let i = 0; i < buf.length; i++) { const a = Math.abs(buf[i]); if (a > p) p = a; } return p; }
export function rms(buf, from = 0, to = buf.length) { let s = 0; for (let i = from; i < to; i++) s += buf[i] * buf[i]; return Math.sqrt(s / Math.max(1, to - from)); }
export function normalize(buf, target = 0.9) { const p = peak(buf); if (p > 0) { const k = target / p; for (let i = 0; i < buf.length; i++) buf[i] *= k; } return buf; }
export function scale(buf, k) { for (let i = 0; i < buf.length; i++) buf[i] *= k; return buf; }
/** Rampa corta de salida para que ningún sample termine con un salto. */
export function fadeEdges(buf, sr, inMs = 0.3, outMs = 6) {
  const a = Math.max(1, Math.floor(inMs * sr / 1000)), b = Math.max(1, Math.floor(outMs * sr / 1000));
  for (let i = 0; i < a && i < buf.length; i++) buf[i] *= i / a;
  for (let i = 0; i < b && i < buf.length; i++) buf[buf.length - 1 - i] *= i / b;
  return buf;
}
/** Suma de parcial senoidal con decaimiento exponencial (oscilador por rotación: barato y exacto). */
export function addPartial(buf, sr, f, amp, tau, start = 0, phase = 0, attack = 0) {
  if (f >= sr * 0.48 || amp === 0) return buf;
  const w = TAU * f / sr, c = Math.cos(w), s = Math.sin(w);
  let re = Math.cos(phase), im = Math.sin(phase);
  const dec = Math.exp(-1 / (tau * sr));
  let g = amp;
  const i0 = Math.floor(start * sr), na = Math.floor(attack * sr);
  const end = Math.min(buf.length, i0 + Math.ceil(tau * sr * 9));
  for (let i = i0, k = 0; i < end; i++, k++) {
    buf[i] += (k < na ? k / na : 1) * g * im;
    const r = re * c - im * s; im = re * s + im * c; re = r;
    g *= dec;
    if ((k & 1023) === 0) { const m = Math.hypot(re, im); re /= m; im /= m; } // sin deriva numérica
  }
  return buf;
}
/** Envolvente exponencial con ataque lineal. */
export function envExp(buf, sr, attack, tau, start = 0) {
  const i0 = Math.floor(start * sr), na = Math.max(1, Math.floor(attack * sr)), dec = Math.exp(-1 / (tau * sr));
  let g = 1;
  for (let i = 0; i < buf.length; i++) {
    if (i < i0) { buf[i] = 0; continue; }
    const k = i - i0;
    if (k < na) buf[i] *= k / na; else { buf[i] *= g; g *= dec; }
  }
  return buf;
}
/** Ruido «granular»: impulsos aleatorios suavizados (cerdas de escobilla, papel, fricción). density = granos/s. */
export function grains(n, sr, density, rng, smooth = 0.6) {
  const b = new Float32Array(n);
  const p = density / sr;
  for (let i = 0; i < n; i++) if (rng() < p) b[i] = (rng() * 2 - 1) * (0.4 + rng());
  let y = 0;
  for (let i = 0; i < n; i++) { y = smooth * y + (1 - smooth) * b[i]; b[i] = y; }
  return b;
}
export function mix(dst, src, k = 1, offset = 0) { const o = Math.floor(offset); for (let i = 0; i < src.length && i + o < dst.length; i++) if (i + o >= 0) dst[i + o] += src[i] * k; return dst; }

/* ───────────────────────── Cuerdas: Karplus-Strong extendido ─────────────────────────
   Bucle: línea de retardo entera + pasatodo (afinación fraccionaria, Jaffe-Smith) + paso bajo de un polo (amortiguación
   de agudos) + pérdida ρ calculada para que la fundamental caiga 60 dB en t60. Excitación: forma triangular (dedo) +
   ruido filtrado según la velocidad, con filtro peine de posición de pulsación. */
export function ksString({ f, sr, dur = 2, t60 = 2, damp = 0.4, pick = 0.2, bright = 0.5, seed = 1, thump = 0.2, shape = 0.6 }) {
  const n = Math.floor(dur * sr);
  const out = new Float32Array(n);
  const rng = mulberry32(seed);
  const a = damp, w = TAU * f / sr;
  const lpDelay = Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w;
  const P = sr / f - lpDelay;
  const N = Math.max(2, Math.floor(P - 0.15));
  const frac = P - N;                              // [0.15, 1.15)
  const C = (1 - frac) / (1 + frac);               // pasatodo de primer orden: retardo ≈ frac en graves
  const gH = (1 - a) / Math.sqrt(1 - 2 * a * Math.cos(w) + a * a);
  const g = Math.min(0.99997, Math.pow(0.001, 1 / (t60 * f)) / gH);
  // excitación
  const exc = new Float32Array(N);
  const pk = Math.max(1, Math.round(pick * N));
  let lp = 0;
  const bc = 1 - bright * 0.9;                     // coeficiente del paso bajo de la excitación (más brillo = menos filtrado)
  for (let i = 0; i < N; i++) {
    const tri = i < pk ? i / pk : 1 - (i - pk) / (N - pk);
    lp = bc * lp + (1 - bc) * (rng() * 2 - 1);
    exc[i] = shape * tri + (1 - shape) * lp * 1.6;
  }
  let mean = 0; for (let i = 0; i < N; i++) mean += exc[i]; mean /= N;
  for (let i = 0; i < N; i++) exc[i] -= mean;
  const comb = Float32Array.from(exc);
  for (let i = pk; i < N; i++) comb[i] -= 0.85 * exc[i - pk];
  const line = comb;
  let idx = 0, apx = 0, apy = 0, lpy = 0;
  for (let i = 0; i < n; i++) {
    const x = line[idx];
    const ap = C * x + apx - C * apy; apx = x; apy = ap;
    lpy = (1 - a) * ap + a * lpy;
    line[idx] = g * lpy;
    out[i] = x;
    if (++idx >= N) idx = 0;
  }
  // golpe del dedo contra la cuerda/diapasón
  if (thump > 0) {
    const tn = Math.floor(0.012 * sr), th = noise(tn, rng);
    filt(th, 'lowpass', 900, sr, 0.8);
    for (let i = 0; i < tn; i++) out[i] += th[i] * thump * Math.exp(-i / (0.003 * sr));
  }
  // bloqueo de continua + rampa final
  let px = 0, py = 0;
  for (let i = 0; i < n; i++) { const y = out[i] - px + 0.995 * py; px = out[i]; py = y; out[i] = y; }
  return fadeEdges(out, sr, 0.2, 30);
}

/* ───────────────────────── Respuestas al impulso ─────────────────────────
   Ruido decorrelado L/R con decaimiento exponencial (Moorer), reflexiones tempranas dispersas, paso bajo que se va
   cerrando con el tiempo (el aire absorbe agudos) y paso alto para que la cola no embarre los graves. */
export function makeIR({ sr, dur = 3, t60 = 2.6, pre = 0.02, lp0 = 9000, lp1 = 2000, hp = 160, early = 10, build = 0.05, width = 0.9, seed = 7 }) {
  const n = Math.floor(dur * sr);
  const rng = mulberry32(seed);
  const common = noise(n, rng);
  const chans = [0, 1].map((c) => {
    const b = noise(n, rng);
    for (let i = 0; i < n; i++) b[i] = width * b[i] + (1 - width) * common[i];
    const p0 = Math.floor(pre * sr);
    for (let i = 0; i < n; i++) {
      const t = (i - p0) / sr;
      if (t < 0) { b[i] = 0; continue; }
      const env = Math.exp(-6.9078 * t / t60) * (build > 0 ? 1 - Math.exp(-t / build) : 1);
      b[i] *= env;
    }
    for (let k = 0; k < early; k++) {           // reflexiones tempranas (distintas en cada oído)
      const t = pre + 0.004 + rng() * 0.07;
      const i = Math.floor(t * sr);
      if (i < n) b[i] += (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.6) * Math.exp(-t * 9);
    }
    sweep(b, 'lowpass', sr, (t) => lp1 + (lp0 - lp1) * Math.exp(-t / (t60 * 0.35)), 0.6);
    filt(b, 'highpass', hp, sr, 0.6);
    return fadeEdges(b, sr, 0, 60);
  });
  const p = Math.max(peak(chans[0]), peak(chans[1]));
  for (const b of chans) scale(b, 0.7 / p);
  return chans;
}

/* ───────────────────────── Batería (escobillas y ride de jazz) ───────────────────────── */
export const DRUMS = {
  /** Ride: decenas de modos inharmónicos (los graves suenan más) + lavado de ruido + «ping» de la baqueta. */
  ride(sr, seed = 1, bell = false) {
    const rng = mulberry32(seed * 977 + 13);
    const dur = bell ? 2.0 : 2.4, n = Math.floor(dur * sr);
    const b = new Float32Array(n);
    const P = bell ? 14 : 34;
    for (let k = 0; k < P; k++) {
      const f = bell ? 520 * Math.pow(9, rng()) : 330 * Math.pow(36, Math.pow(rng(), 0.8));
      const amp = (0.4 + rng() * 0.6) * Math.pow(f / 1000, bell ? -0.2 : -0.35);
      const tau = (bell ? 0.9 : 0.35) + (bell ? 1.4 : 1.6) * Math.pow(900 / f, 0.6) * (0.6 + rng() * 0.8);
      addPartial(b, sr, f, amp, tau, 0, rng() * TAU, 0.0008);
      if (rng() < 0.45) addPartial(b, sr, f + 0.4 + rng() * 2.2, amp * 0.7, tau * 1.1, 0, rng() * TAU, 0.0008); // batidos
    }
    const wash = filt(filt(noise(n, rng), 'bandpass', bell ? 4200 : 6500, sr, 0.5), 'highpass', 2500, sr, 0.7);
    envExp(wash, sr, 0.001, bell ? 0.18 : 0.75);
    mix(b, wash, bell ? 0.6 : 1.4);
    const stick = filt(noise(Math.floor(0.006 * sr), rng), 'highpass', 3000, sr, 0.7);
    envExp(stick, sr, 0.0002, 0.0012);
    mix(b, stick, bell ? 1.2 : 2.2);
    filt(b, 'highpass', 280, sr, 0.7);
    filt(b, 'highshelf', 9000, sr, 0.7, -3);
    return fadeEdges(normalize(b, 0.8), sr, 0.05, 40);
  },
  /** Charles con el pie: «chick» corto metálico. */
  hat(sr, seed = 1) {
    const rng = mulberry32(seed * 31 + 5);
    const n = Math.floor(0.22 * sr), b = new Float32Array(n);
    for (const f of [3150, 4630, 6120, 8400, 10200]) addPartial(b, sr, f * (0.97 + rng() * 0.06), 0.25, 0.018 + rng() * 0.01, 0.004, rng() * TAU);
    const ns = filt(filt(noise(n, rng), 'bandpass', 8200, sr, 0.9), 'highpass', 5000, sr, 0.7);
    envExp(ns, sr, 0.004, 0.024);
    mix(b, ns, 1.2);
    const chick = filt(noise(n, rng), 'bandpass', 650, sr, 1.5); envExp(chick, sr, 0.001, 0.008); mix(b, chick, 0.5);
    return fadeEdges(normalize(b, 0.8), sr, 0.05, 10);
  },
  /** Escobilla: golpe en el parche (cerdas granuladas + bordonera + un poco de cuerpo). */
  brushTap(sr, seed = 1) {
    const rng = mulberry32(seed * 71 + 3);
    const n = Math.floor(0.35 * sr);
    const g = grains(n, sr, 9000, rng, 0.25);
    const ns = noise(n, rng);
    for (let i = 0; i < n; i++) ns[i] = ns[i] * 0.5 + g[i] * 1.4;
    filt(ns, 'bandpass', 2800 + rng() * 800, sr, 0.6);
    envExp(ns, sr, 0.0015, 0.05 + rng() * 0.02);
    const wires = filt(noise(n, rng), 'highpass', 4500, sr, 0.7); envExp(wires, sr, 0.002, 0.09);
    const body = new Float32Array(n); addPartial(body, sr, 185 + rng() * 20, 0.35, 0.06, 0, 0, 0.001); addPartial(body, sr, 330, 0.12, 0.04, 0, 0, 0.001);
    mix(ns, wires, 0.35); mix(ns, body, 1);
    return fadeEdges(normalize(ns, 0.8), sr, 0.1, 20);
  },
  /** Barrido de escobilla («swish»): ruido de cerdas con envolvente lenta y centro que se mueve. */
  swish(sr, seed = 1, len = 0.55) {
    const rng = mulberry32(seed * 131 + 17);
    const n = Math.floor(len * sr);
    const g = grains(n, sr, 14000, rng, 0.4);
    const ns = noise(n, rng);
    for (let i = 0; i < n; i++) ns[i] = ns[i] * 0.55 + g[i] * 1.2;
    const c0 = 2400 + rng() * 600, c1 = 3800 + rng() * 900;
    sweep(ns, 'bandpass', sr, (t) => c0 + (c1 - c0) * Math.sin(Math.PI * Math.min(1, t / len)), 0.55);
    filt(ns, 'highpass', 900, sr, 0.7);
    for (let i = 0; i < n; i++) { const x = i / n; ns[i] *= Math.pow(Math.sin(Math.PI * Math.min(1, x * 1.15)), 1.3) * (1 + 0.35 * Math.sin(TAU * 3 * x + seed)); }
    return fadeEdges(normalize(ns, 0.7), sr, 2, 20);
  },
  /** Bombo de jazz con mazo de fieltro («feathering»): grave redondo, casi sentido más que oído. */
  kick(sr, seed = 1) {
    const rng = mulberry32(seed * 7 + 1);
    const n = Math.floor(0.6 * sr), b = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, f = 52 + 38 * Math.exp(-t / 0.05);
      ph += TAU * f / sr;
      b[i] = Math.sin(ph) * Math.exp(-t / 0.26) * Math.min(1, t / 0.002);
    }
    const shell = new Float32Array(n); addPartial(shell, sr, 112, 0.25, 0.07, 0, 0, 0.002); mix(b, shell);
    const beat = filt(noise(Math.floor(0.03 * sr), rng), 'lowpass', 750, sr, 0.8); envExp(beat, sr, 0.0005, 0.006); mix(b, beat, 0.5);
    return fadeEdges(normalize(b, 0.85), sr, 0.1, 30);
  },
  /** Baqueta cruzada (aro): «toc» de madera con cuerpo de caja. */
  rim(sr, seed = 1) {
    const rng = mulberry32(seed * 13 + 9);
    const n = Math.floor(0.2 * sr), b = new Float32Array(n);
    addPartial(b, sr, 480 * (0.97 + rng() * 0.06), 0.5, 0.03, 0, 0, 0.0004);
    addPartial(b, sr, 1720 * (0.97 + rng() * 0.06), 0.45, 0.014, 0, 0, 0.0003);
    addPartial(b, sr, 3050, 0.25, 0.008, 0, 0, 0.0003);
    const cl = filt(noise(Math.floor(0.01 * sr), rng), 'bandpass', 3800, sr, 0.8); envExp(cl, sr, 0.0002, 0.0015); mix(b, cl, 1.5);
    return fadeEdges(normalize(b, 0.8), sr, 0.05, 10);
  },
  /** Chasquido de dedos. */
  snap(sr, seed = 1) {
    const rng = mulberry32(seed * 19 + 4);
    const n = Math.floor(0.16 * sr);
    const a = filt(noise(n, rng), 'bandpass', 1900 + rng() * 300, sr, 1.6); envExp(a, sr, 0.0003, 0.011);
    const c = filt(noise(n, rng), 'bandpass', 3400, sr, 2.2); envExp(c, sr, 0.0002, 0.006);
    const skin = new Float32Array(n); addPartial(skin, sr, 320, 0.4, 0.012, 0, 0, 0.0005);
    mix(a, c, 0.8); mix(a, skin, 0.6);
    return fadeEdges(normalize(a, 0.8), sr, 0.05, 10);
  },
  /** Shaker / maracas suaves. */
  shaker(sr, seed = 1) {
    const rng = mulberry32(seed * 23 + 2);
    const n = Math.floor(0.12 * sr);
    const g = grains(n, sr, 20000, rng, 0.2);
    filt(g, 'highpass', 4200, sr, 0.7); filt(g, 'bandpass', 7500, sr, 0.8);
    for (let i = 0; i < n; i++) { const t = i / sr; g[i] *= Math.min(1, t / 0.018) * Math.exp(-Math.max(0, t - 0.018) / 0.03); }
    return fadeEdges(normalize(g, 0.7), sr, 0.1, 10);
  },
  /** Timbal grave de mazo suave (rellenos). */
  tom(sr, seed = 1) {
    const rng = mulberry32(seed * 3 + 8);
    const n = Math.floor(0.7 * sr), b = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / sr, f = 98 + 22 * Math.exp(-t / 0.06); ph += TAU * f / sr; b[i] = Math.sin(ph) * Math.exp(-t / 0.3); }
    addPartial(b, sr, 162, 0.25, 0.12);
    const hit = filt(noise(Math.floor(0.03 * sr), rng), 'lowpass', 1400, sr, 0.7); envExp(hit, sr, 0.0005, 0.008); mix(b, hit, 0.4);
    return fadeEdges(normalize(b, 0.8), sr, 0.1, 30);
  },
};

/* ───────────────────────── Efectos de mesa ───────────────────────── */
export const FOLEY = {
  /** Ficha cerámica contra ficha: modos inharmónicos muy cortos + clic de impacto. */
  chip(sr, seed = 1) {
    const rng = mulberry32(seed * 101 + 7);
    const n = Math.floor(0.12 * sr), b = new Float32Array(n);
    const base = [2150, 3480, 4920, 6330, 8150, 9900];
    base.forEach((f, k) => addPartial(b, sr, f * (0.9 + rng() * 0.2), (0.9 - k * 0.11) * (0.6 + rng() * 0.6), 0.006 + rng() * 0.02 * Math.pow(0.8, k), 0, rng() * TAU, 0.0002));
    const cl = filt(noise(Math.floor(0.004 * sr), rng), 'highpass', 2500, sr, 0.7); envExp(cl, sr, 0.0001, 0.0008); mix(b, cl, 1.2);
    const body = new Float32Array(n); addPartial(body, sr, 880 + rng() * 200, 0.3, 0.005, 0, 0, 0.0003); mix(b, body);
    return fadeEdges(normalize(b, 0.85), sr, 0.02, 8);
  },
  /** Deslizamiento de cartón sobre tapete: fricción granulada con banda que sube. */
  slide(sr, seed = 1) {
    const rng = mulberry32(seed * 43 + 1);
    const len = 0.13 + rng() * 0.04, n = Math.floor(len * sr);
    const g = grains(n, sr, 7000, rng, 0.3), ns = noise(n, rng);
    for (let i = 0; i < n; i++) ns[i] = ns[i] * 0.6 + g[i] * 1.3;
    sweep(ns, 'bandpass', sr, (t) => 900 + 2600 * (t / len), 0.7);
    for (let i = 0; i < n; i++) { const x = i / n; ns[i] *= Math.pow(x, 0.6) * Math.pow(1 - x, 1.4) * 2.6; }
    return fadeEdges(normalize(ns, 0.7), sr, 1, 8);
  },
  /** La carta aterriza: golpe sordo de cartón + clic seco. */
  tap(sr, seed = 1) {
    const rng = mulberry32(seed * 59 + 3);
    const n = Math.floor(0.08 * sr);
    const lo = filt(noise(n, rng), 'lowpass', 1100, sr, 0.8); envExp(lo, sr, 0.0005, 0.009);
    const cl = filt(noise(n, rng), 'bandpass', 3200, sr, 1.1); envExp(cl, sr, 0.0002, 0.0025);
    const th = new Float32Array(n); addPartial(th, sr, 190, 0.5, 0.014, 0, 0, 0.0008);
    mix(lo, cl, 0.8); mix(lo, th, 0.7);
    return fadeEdges(normalize(lo, 0.8), sr, 0.05, 6);
  },
  /** Volteo: soplo de aire + chasquido del canto. */
  flip(sr, seed = 1) {
    const rng = mulberry32(seed * 67 + 11);
    const len = 0.2, n = Math.floor(len * sr);
    const ns = noise(n, rng);
    sweep(ns, 'bandpass', sr, (t) => 1100 + 2400 * Math.sin(Math.PI * Math.min(1, t / 0.16)), 0.8);
    for (let i = 0; i < n; i++) { const t = i / sr; ns[i] *= Math.sin(Math.PI * Math.min(1, t / 0.16)) * 0.5; }
    const sn = filt(noise(Math.floor(0.03 * sr), rng), 'highpass', 1800, sr, 0.8); envExp(sn, sr, 0.0003, 0.004);
    mix(ns, sn, 0.9, 0.15 * sr);
    return fadeEdges(normalize(ns, 0.75), sr, 1, 8);
  },
  /** Papel que se rasga: granos irregulares con banda que asciende y cuerpo grave del desgarro. */
  tear(sr, seed = 1) {
    const rng = mulberry32(seed * 89 + 5);
    const len = 0.5, n = Math.floor(len * sr);
    const g = grains(n, sr, 2600, rng, 0.15);
    for (let i = 0; i < n; i++) if (rng() < 0.0009) for (let k = 0; k < 60 && i + k < n; k++) g[i + k] += (rng() * 2 - 1) * 1.6 * Math.exp(-k / 12); // crujidos
    const hi = sweep(Float32Array.from(g), 'bandpass', sr, (t) => 1800 + 3200 * (t / len), 0.6);
    const lo = filt(Float32Array.from(g), 'bandpass', 650, sr, 0.9);
    for (let i = 0; i < n; i++) { const x = i / n; const e = Math.min(1, x / 0.08) * Math.pow(1 - x, 0.8); hi[i] = (hi[i] + lo[i] * 0.7) * e; }
    return fadeEdges(normalize(hi, 0.8), sr, 0.5, 15);
  },
  /** Soplo («whoosh») genérico; up=true sube. */
  whoosh(sr, seed = 1, len = 0.6, up = true) {
    const rng = mulberry32(seed * 97 + 2);
    const n = Math.floor(len * sr), ns = noise(n, rng);
    sweep(ns, 'bandpass', sr, (t) => { const x = t / len; return up ? 400 + 4200 * x * x : 4600 - 4000 * x; }, 1.1);
    for (let i = 0; i < n; i++) { const x = i / n; ns[i] *= Math.pow(Math.sin(Math.PI * x), up ? 2.2 : 1.4) * (up ? Math.pow(x, 0.4) : 1); }
    return fadeEdges(normalize(ns, 0.7), sr, 1, 10);
  },
  /** Barrido inverso de platillo (crescendo de ruido brillante). */
  swell(sr, seed = 1, len = 2.5) {
    const rng = mulberry32(seed * 7 + 99);
    const n = Math.floor(len * sr), ns = noise(n, rng);
    sweep(ns, 'bandpass', sr, (t) => 1500 + 7000 * Math.pow(t / len, 1.6), 0.6);
    filt(ns, 'highpass', 900, sr, 0.7);
    for (let i = 0; i < n; i++) { const x = i / n; ns[i] *= Math.pow(x, 2.6); }
    return fadeEdges(normalize(ns, 0.7), sr, 1, 4);
  },
};
