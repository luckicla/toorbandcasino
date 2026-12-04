// Instrumentos sintetizados. Firma común: (E: Engine, L: capa, t: instante absoluto, ev: evento).
// ev: { n | notes, dur (s), v (0..1), pan, ...opciones }. Todo se construye con nodos nativos de Web Audio.
import { hz } from './theory.js';
import { adsr, pluckEnv, tidy } from './engine.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function out(E, L, node, pan) {
  if (pan) {
    const p = E.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    node.connect(p); p.connect(L.in);
    return p;
  }
  node.connect(L.in);
  return node;
}
const osc = (E, type, f, t, stop, detune = 0) => {
  const o = E.ctx.createOscillator();
  o.type = type; o.frequency.value = f; if (detune) o.detune.value = detune;
  o.start(t); o.stop(stop);
  return o;
};
const gain = (E, v = 1) => { const g = E.ctx.createGain(); g.gain.value = v; return g; };
const filt = (E, type, f, q = 0.707, g = 0) => { const b = E.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = g; return b; };

/* ═══════════ Graves ═══════════ */

/** Bajo. style: 'saw' (sintetizador cálido), 'sub' (redondo), 'pluck' (contrabajo pulsado). */
export function bass(E, L, t, ev) {
  const f = hz(ev.n), v = ev.v ?? 0.9, style = ev.style || 'saw';
  const dur = Math.max(0.06, ev.dur ?? 0.3);
  const g = gain(E, 0);
  const end = style === 'pluck'
    ? pluckEnv(g.gain, t, { a: 0.004, d: clamp(dur * 1.5 + 0.1, 0.18, 0.9), peak: 0.62 * v })
    : adsr(g.gain, t, { a: style === 'sub' ? 0.02 : 0.006, d: 0.14, s: 0.72, r: style === 'sub' ? 0.2 : 0.09, peak: 0.6 * v }, dur);
  const stop = end + 0.05;
  const sub = osc(E, 'sine', f, t, stop);
  const subG = gain(E, style === 'sub' ? 1 : 0.75); sub.connect(subG); subG.connect(g);
  const body = osc(E, style === 'pluck' ? 'triangle' : 'sawtooth', f, t, stop);
  const sh = E.ctx.createWaveShaper(); sh.curve = E.satCurve;
  const lp = filt(E, 'lowpass', 900, 2.2);
  const hi = clamp(f * (style === 'sub' ? 4 : style === 'pluck' ? 5 : 9), 200, 2600);
  lp.frequency.setValueAtTime(hi, t);
  lp.frequency.exponentialRampToValueAtTime(clamp(f * 2.2, 90, 900), t + 0.22);
  const bodyG = gain(E, style === 'sub' ? 0.22 : style === 'pluck' ? 0.55 : 0.42);
  body.connect(sh); sh.connect(lp); lp.connect(bodyG); bodyG.connect(g);
  const nodes = [g, subG, sh, lp, bodyG];
  if (style === 'pluck') {
    const n = E.noiseSrc(t, 0.02); const hp = filt(E, 'bandpass', 1800, 0.8); const ng = gain(E, 0);
    pluckEnv(ng.gain, t, { a: 0.001, d: 0.012, peak: 0.1 * v });
    n.connect(hp); hp.connect(ng); ng.connect(g); nodes.push(hp, ng);
  }
  out(E, L, g, ev.pan);
  tidy(body, ...nodes);
}

/** Pad de sierras desafinadas con filtro: ev.notes[], ev.a, ev.r, ev.cut. */
export function pad(E, L, t, ev) {
  const notes = ev.notes || [ev.n];
  const dur = Math.max(0.3, ev.dur), v = ev.v ?? 0.7;
  const a = ev.a ?? 0.45, r = ev.r ?? 1.3;
  const cut = ev.cut ?? 1500;
  const stopAt = t + Math.max(dur, a + 0.2) + r + 0.1;
  const lfo = osc(E, 'sine', 0.18 + (ev.rate ?? 0), t, stopAt);
  notes.forEach((n, i) => {
    const f = hz(n);
    const g = gain(E, 0);
    adsr(g.gain, t, { a, d: 0.7, s: 0.82, r, peak: 0.2 * v / Math.sqrt(notes.length / 3) }, dur);
    const lp = filt(E, 'lowpass', cut * 0.55, 0.9);
    lp.frequency.setValueAtTime(cut * 0.45, t);
    lp.frequency.linearRampToValueAtTime(cut, t + a + 0.4);
    const lg = gain(E, cut * 0.12); lfo.connect(lg); lg.connect(lp.frequency);
    [-8, 0, 8].forEach((d) => { const o = osc(E, 'sawtooth', f, t, stopAt, d + (i % 2 ? 2 : -2)); o.connect(lp); });
    lp.connect(g);
    out(E, L, g, (i / Math.max(1, notes.length - 1) - 0.5) * 0.8);
    tidy(lfo, g, lp, lg);
  });
}

/** Coro «ahh/ooh»: sierras filtradas por formantes con vibrato lento. */
export function choir(E, L, t, ev) {
  const notes = ev.notes || [ev.n];
  const dur = Math.max(0.4, ev.dur), v = ev.v ?? 0.7, a = ev.a ?? 0.7, r = ev.r ?? 1.6;
  const F = { a: [800, 1150, 2900], o: [450, 800, 2830], u: [325, 700, 2700] }[ev.vowel || 'o'];
  const stopAt = t + Math.max(dur, a + 0.2) + r + 0.1;
  const mix = gain(E, 1);
  const lfo = osc(E, 'sine', 5.1, t, stopAt);
  const vib = gain(E, 0); vib.gain.setValueAtTime(0, t); vib.gain.linearRampToValueAtTime(10, t + a + 0.6); lfo.connect(vib);
  notes.forEach((n, i) => {
    const f = hz(n);
    [-7, 7].forEach((d) => { const o = osc(E, 'sawtooth', f, t, stopAt, d + i); vib.connect(o.detune); o.connect(mix); });
  });
  const g = gain(E, 0);
  adsr(g.gain, t, { a, d: 0.6, s: 0.85, r, peak: 0.34 * v / Math.sqrt(notes.length / 3) }, dur);
  const nodes = [mix, vib, g];
  F.forEach((fr, k) => {
    const b = filt(E, 'bandpass', fr, 6); const bg = gain(E, [1, 0.55, 0.22][k]);
    mix.connect(b); b.connect(bg); bg.connect(g); nodes.push(b, bg);
  });
  out(E, L, g, ev.pan);
  tidy(lfo, ...nodes);
}

/** Órgano de barras (una sola onda periódica por nota) con trémolo tipo Leslie. */
export function organ(E, L, t, ev) {
  const notes = ev.notes || [ev.n];
  const dur = Math.max(0.2, ev.dur), v = ev.v ?? 0.7;
  const w = E.wave('organ', [0.5, 1, 0.45, 0.6, 0.0, 0.3, 0, 0.2]);
  const stopAt = t + dur + 0.5;
  const trem = gain(E, 0.9);
  const lfo = osc(E, 'sine', 5.6, t, stopAt); const lg = gain(E, 0.1); lfo.connect(lg); lg.connect(trem.gain);
  const g = gain(E, 0);
  adsr(g.gain, t, { a: ev.a ?? 0.02, d: 0.1, s: 0.9, r: ev.r ?? 0.18, peak: 0.17 * v / Math.sqrt(notes.length / 3) }, dur);
  const lp = filt(E, 'lowpass', ev.cut ?? 3200, 0.6);
  notes.forEach((n) => {
    const o = E.ctx.createOscillator(); o.setPeriodicWave(w); o.frequency.value = hz(n) / 2; o.start(t); o.stop(stopAt);
    o.connect(trem);
  });
  trem.connect(lp); lp.connect(g);
  out(E, L, g, ev.pan);
  tidy(lfo, trem, lg, g, lp);
}

/* ═══════════ Melódicos ═══════════ */

/** Celesta / caja de música: seno + armónico agudo que decae rápido + clic de martillo. */
export function celesta(E, L, t, ev) {
  const f = hz(ev.n), v = ev.v ?? 0.8;
  const ring = ev.ring ?? clamp(2.4 - (ev.n - 60) * 0.03, 0.7, 2.6);
  const bright = ev.bright ?? 1;
  const g = gain(E, 0);
  const end = pluckEnv(g.gain, t, { a: 0.002, d: ring, peak: 0.42 * v });
  const o1 = osc(E, 'sine', f, t, end + 0.05, (E.rng() - 0.5) * 6);
  const o2 = osc(E, 'sine', f * 4, t, end + 0.05); const g2 = gain(E, 0);
  pluckEnv(g2.gain, t, { a: 0.001, d: ring * 0.18, peak: 0.2 * bright * v });
  const o3 = osc(E, 'sine', f * 2.005, t, end + 0.05); const g3 = gain(E, 0);
  pluckEnv(g3.gain, t, { a: 0.001, d: ring * 0.4, peak: 0.1 * v });
  o1.connect(g); o2.connect(g2); g2.connect(g); o3.connect(g3); g3.connect(g);
  const click = E.noiseSrc(t, 0.02); const ch = filt(E, 'highpass', 5500, 0.7); const cg = gain(E, 0);
  pluckEnv(cg.gain, t, { a: 0.0005, d: 0.006, peak: 0.07 * v });
  click.connect(ch); ch.connect(cg); cg.connect(g);
  out(E, L, g, ev.pan);
  tidy(o1, g, g2, g3, ch, cg);
}

/** Campana FM (inarmónica): cristalina, con cola larga. */
export function bell(E, L, t, ev) {
  const f = hz(ev.n), v = ev.v ?? 0.8;
  const ring = ev.ring ?? 2.8;
  const ratio = ev.ratio ?? 3.5, idx = ev.index ?? 1.5;
  const g = gain(E, 0);
  const end = pluckEnv(g.gain, t, { a: 0.002, d: ring, peak: 0.4 * v });
  const car = osc(E, 'sine', f, t, end + 0.05);
  const mod = osc(E, 'sine', f * ratio, t, end + 0.05);
  const mg = gain(E, 0);
  const dev = f * idx;
  mg.gain.setValueAtTime(dev, t); mg.gain.exponentialRampToValueAtTime(Math.max(1, dev * 0.05), t + ring * 0.55);
  mod.connect(mg); mg.connect(car.frequency); car.connect(g);
  const p2 = osc(E, 'sine', f * 2.76, t, end + 0.05); const g2 = gain(E, 0);
  pluckEnv(g2.gain, t, { a: 0.001, d: ring * 0.4, peak: 0.14 * v });
  p2.connect(g2); g2.connect(g);
  out(E, L, g, ev.pan);
  tidy(car, g, mg, g2);
}

/** Clavecín: ondas de pulso estrechas desafinadas + filtro que cierra + clic de pluma. */
export function pluck(E, L, t, ev) {
  const f = hz(ev.n), v = ev.v ?? 0.8;
  const dec = ev.dec ?? 0.3;
  const w = E.wave('pulse', Array.from({ length: 40 }, (_, i) => (i === 0 ? 0 : Math.sin((i + 1) * Math.PI * 0.18) / (i + 1)) + (i === 0 ? Math.sin(Math.PI * 0.18) : 0)));
  const g = gain(E, 0);
  const end = pluckEnv(g.gain, t, { a: 0.002, d: dec, peak: 0.36 * v });
  const lp = filt(E, 'lowpass', 3000, 1.1);
  lp.frequency.setValueAtTime(clamp(f * 14, 1500, 8000), t);
  lp.frequency.exponentialRampToValueAtTime(clamp(f * 2.5, 500, 3000), t + dec * 0.9);
  [-5, 5].forEach((d) => {
    const o = E.ctx.createOscillator(); o.setPeriodicWave(w); o.frequency.value = f; o.detune.value = d; o.start(t); o.stop(end + 0.05); o.connect(lp);
  });
  lp.connect(g);
  const click = E.noiseSrc(t, 0.02); const ch = filt(E, 'bandpass', 4200, 1); const cg = gain(E, 0);
  pluckEnv(cg.gain, t, { a: 0.0005, d: 0.008, peak: 0.08 * v });
  click.connect(ch); ch.connect(cg); cg.connect(g);
  out(E, L, g, ev.pan);
  tidy(click, g, lp, ch, cg);
}

/** Marimba / xilófono madera: seno + armónico 4× corto + golpe de baqueta. */
export function marimba(E, L, t, ev) {
  const f = hz(ev.n), v = ev.v ?? 0.8, dec = ev.dec ?? 0.34;
  const g = gain(E, 0);
  const end = pluckEnv(g.gain, t, { a: 0.001, d: dec, peak: 0.5 * v });
  const o1 = osc(E, 'sine', f, t, end + 0.05);
  const o2 = osc(E, 'sine', f * 3.97, t, end + 0.05); const g2 = gain(E, 0);
  pluckEnv(g2.gain, t, { a: 0.001, d: dec * 0.25, peak: 0.28 * v });
  const o3 = osc(E, 'sine', f * 9.9, t, end + 0.05); const g3 = gain(E, 0);
  pluckEnv(g3.gain, t, { a: 0.001, d: dec * 0.08, peak: 0.07 * v });
  o1.connect(g); o2.connect(g2); g2.connect(g); o3.connect(g3); g3.connect(g);
  const n = E.noiseSrc(t, 0.02); const nb = filt(E, 'bandpass', 2400, 1.2); const ng = gain(E, 0);
  pluckEnv(ng.gain, t, { a: 0.0005, d: 0.01, peak: 0.09 * v });
  n.connect(nb); nb.connect(ng); ng.connect(g);
  out(E, L, g, ev.pan);
  tidy(o1, g, g2, g3, nb, ng);
}

/** Piano eléctrico FM (tipo Rhodes): cuerpo suave con «ladrido» inicial. ev.notes[] o ev.n */
export function ep(E, L, t, ev) {
  const notes = ev.notes || [ev.n];
  const v = ev.v ?? 0.7;
  const dec = clamp((ev.dur ?? 0.4) * 1.4 + 0.5, 0.5, 2.4);
  const lp = filt(E, 'lowpass', 4800, 0.6);
  const g = gain(E, 0);
  const end = pluckEnv(g.gain, t, { a: 0.004, d: dec, peak: 0.3 * v / Math.sqrt(notes.length / 2) });
  lp.connect(g);
  const nodes = [lp, g];
  notes.forEach((n) => {
    const f = hz(n);
    const car = osc(E, 'sine', f, t, end + 0.05);
    const mod = osc(E, 'sine', f, t, end + 0.05);
    const mg = gain(E, 0);
    mg.gain.setValueAtTime(f * (0.5 + v * 1.4), t); mg.gain.exponentialRampToValueAtTime(f * 0.12, t + dec * 0.45);
    mod.connect(mg); mg.connect(car.frequency); car.connect(lp);
    const tine = osc(E, 'sine', f * 14, t, t + 0.2); const tg = gain(E, 0);
    pluckEnv(tg.gain, t, { a: 0.001, d: 0.06, peak: 0.04 * v });
    tine.connect(tg); tg.connect(lp);
    nodes.push(mg, tg);
  });
  out(E, L, g, ev.pan);
  tidy(g, ...nodes);
}

/** Lead tipo oboe / theremín: dientes de sierra + onda de caña, formantes, vibrato retardado, portamento. */
export function lead(E, L, t, ev) {
  const f = hz(ev.n), v = ev.v ?? 0.8;
  const timbre = ev.timbre || 'oboe';
  const th = timbre === 'theremin';
  const dur = Math.max(0.12, ev.dur);
  const g = gain(E, 0);
  const end = adsr(g.gain, t, { a: th ? 0.07 : 0.035, d: 0.12, s: 0.82, r: th ? 0.3 : 0.2, peak: (th ? 0.3 : 0.26) * v }, dur);
  const stop = end + 0.05;
  const reed = E.wave('reed', Array.from({ length: 24 }, (_, i) => ((i + 1) % 2 ? 1 : 0.35) / Math.pow(i + 1, 0.8)));
  const mix = gain(E, 1);
  const voices = [];
  if (th) {
    voices.push(osc(E, 'sine', f, t, stop, -3), osc(E, 'triangle', f, t, stop, 4));
  } else {
    voices.push(osc(E, 'sawtooth', f, t, stop, -6));
    const o = E.ctx.createOscillator(); o.setPeriodicWave(reed); o.frequency.value = f; o.detune.value = 6; o.start(t); o.stop(stop); voices.push(o);
  }
  const glT = th ? 0.11 : 0.055;
  voices.forEach((o) => {
    if (ev.glide != null && Math.abs(ev.glide - ev.n) <= 12 && ev.glide !== ev.n) {
      o.frequency.setValueAtTime(hz(ev.glide), t);
      o.frequency.exponentialRampToValueAtTime(f, t + glT);
    }
    o.connect(mix);
  });
  // vibrato retardado
  const lfo = osc(E, 'sine', th ? 5.8 : 5.3, t, stop);
  const vib = gain(E, 0); vib.gain.setValueAtTime(0, t); vib.gain.setValueAtTime(0, t + 0.16);
  vib.gain.linearRampToValueAtTime(th ? 20 : 11, t + 0.55);
  lfo.connect(vib); voices.forEach((o) => vib.connect(o.detune));
  // formantes
  const nodes = [mix, g, vib];
  let chain = mix;
  if (!th) {
    const f1 = filt(E, 'peaking', 1050, 2, 7), f2 = filt(E, 'peaking', 2450, 3, 5);
    chain.connect(f1); f1.connect(f2); chain = f2; nodes.push(f1, f2);
  }
  const lp = filt(E, 'lowpass', th ? 2400 : clamp(f * 7, 2200, 4800), 0.7);
  chain.connect(lp); lp.connect(g); nodes.push(lp);
  // soplo
  const br = E.noiseSrc(t, dur + 0.5); const bb = filt(E, 'bandpass', 2800, 0.9); const bg = gain(E, 0);
  adsr(bg.gain, t, { a: 0.04, d: 0.1, s: 0.8, r: 0.15, peak: th ? 0.012 : 0.03 * v }, dur);
  br.connect(bb); bb.connect(bg); bg.connect(g); nodes.push(bb, bg);
  out(E, L, g, ev.pan);
  tidy(voices[0], ...nodes);
}

/** Metal/trompa sintético para fanfarrias: sierras con filtro que se abre («blat»). */
export function brass(E, L, t, ev) {
  const notes = ev.notes || [ev.n];
  const v = ev.v ?? 0.8, dur = Math.max(0.15, ev.dur);
  const g = gain(E, 0);
  const end = adsr(g.gain, t, { a: 0.045, d: 0.1, s: 0.85, r: ev.r ?? 0.3, peak: 0.26 * v / Math.sqrt(notes.length) }, dur);
  const lp = filt(E, 'lowpass', 800, 0.8);
  const fmax = clamp(hz(Math.max(...notes)) * 6, 1800, 5200);
  lp.frequency.setValueAtTime(fmax * 0.22, t); lp.frequency.exponentialRampToValueAtTime(fmax, t + 0.14);
  lp.frequency.setValueAtTime(fmax, t + dur); lp.frequency.exponentialRampToValueAtTime(fmax * 0.3, t + dur + 0.25);
  notes.forEach((n) => [-9, 0, 9].forEach((d) => { osc(E, 'sawtooth', hz(n), t, end + 0.05, d).connect(lp); }));
  lp.connect(g);
  out(E, L, g, ev.pan);
  const sig = E.ctx.createOscillator(); sig.start(t); sig.stop(end + 0.05); tidy(sig, g, lp);
}

/* ═══════════ Percusión ═══════════ */

export function kick(E, L, t, ev) {
  const v = ev.v ?? 0.9, heart = ev.style === 'heart';
  const g = gain(E, 0);
  const end = pluckEnv(g.gain, t, { a: 0.003, d: heart ? 0.55 : 0.34, peak: 0.95 * v });
  const o = osc(E, 'sine', 140, t, end + 0.05);
  o.frequency.setValueAtTime(heart ? 90 : 150, t);
  o.frequency.exponentialRampToValueAtTime(heart ? 38 : 47, t + (heart ? 0.2 : 0.11));
  o.connect(g);
  if (!heart) {
    const c = E.noiseSrc(t, 0.03); const lp = filt(E, 'lowpass', 1800, 0.7); const cg = gain(E, 0);
    pluckEnv(cg.gain, t, { a: 0.0005, d: 0.014, peak: 0.28 * v });
    c.connect(lp); lp.connect(cg); cg.connect(g);
    tidy(c, lp, cg);
  }
  out(E, L, g, 0);
  tidy(o, g);
  E.duck(t, ev.duck ?? 0.42, 0.24);
}

export function hat(E, L, t, ev) {
  const v = ev.v ?? 0.6, open = !!ev.open;
  const n = E.noiseSrc(t, (open ? 0.35 : 0.08)); const hp = filt(E, 'highpass', 7200, 0.7); const bp = filt(E, 'peaking', 10500, 1.2, 4);
  const g = gain(E, 0);
  pluckEnv(g.gain, t, { a: 0.001, d: open ? 0.22 : ev.dec ?? 0.04, peak: 0.34 * v });
  n.connect(hp); hp.connect(bp); bp.connect(g);
  out(E, L, g, ev.pan);
  tidy(n, hp, bp, g);
}

export function shaker(E, L, t, ev) {
  const v = ev.v ?? 0.5;
  const n = E.noiseSrc(t, 0.12); const bp = filt(E, 'bandpass', ev.f ?? 6200, 1.1); const g = gain(E, 0);
  g.gain.setValueAtTime(FLOORV, t);
  g.gain.linearRampToValueAtTime(0.36 * v, t + 0.014);
  g.gain.exponentialRampToValueAtTime(FLOORV, t + 0.014 + (ev.dec ?? 0.06));
  n.connect(bp); bp.connect(g);
  out(E, L, g, ev.pan);
  tidy(n, bp, g);
}
const FLOORV = 0.0001;

export function clap(E, L, t, ev) {
  const v = ev.v ?? 0.7;
  const g = gain(E, 1);
  for (let k = 0; k < 3; k++) {
    const tk = t + k * 0.0105 + (E.rng() - 0.5) * 0.002;
    const n = E.noiseSrc(tk, 0.05); const bp = filt(E, 'bandpass', 1350 + k * 120, 1.0); const eg = gain(E, 0);
    pluckEnv(eg.gain, tk, { a: 0.0008, d: 0.011, peak: 0.55 * v });
    n.connect(bp); bp.connect(eg); eg.connect(g);
    tidy(n, bp, eg);
  }
  const tt = t + 0.032;
  const n2 = E.noiseSrc(tt, 0.4); const bp2 = filt(E, 'bandpass', 1500, 0.9); const eg2 = gain(E, 0);
  pluckEnv(eg2.gain, tt, { a: 0.002, d: 0.17 * (ev.len ?? 1), peak: 0.4 * v });
  n2.connect(bp2); bp2.connect(eg2); eg2.connect(g);
  out(E, L, g, ev.pan);
  tidy(n2, bp2, eg2, g);
}

/** Clic de madera / rim: el «tic» del reloj de Hold'em y el golpe seco del Blackjack. */
export function rim(E, L, t, ev) {
  const v = ev.v ?? 0.6, f = ev.f ?? 1700;
  const g = gain(E, 0);
  const end = pluckEnv(g.gain, t, { a: 0.0005, d: ev.dec ?? 0.05, peak: 0.5 * v });
  const o = osc(E, 'sine', f, t, end + 0.03);
  o.frequency.setValueAtTime(f * 1.15, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.012);
  const o2 = osc(E, 'triangle', f * 1.52, t, end + 0.03); const g2 = gain(E, 0.35);
  o.connect(g); o2.connect(g2); g2.connect(g);
  const n = E.noiseSrc(t, 0.02); const bp = filt(E, 'bandpass', 3200, 1.2); const ng = gain(E, 0);
  pluckEnv(ng.gain, t, { a: 0.0005, d: 0.008, peak: 0.25 * v });
  n.connect(bp); bp.connect(ng); ng.connect(g);
  out(E, L, g, ev.pan);
  tidy(o, g, g2, bp, ng);
}

export function snap(E, L, t, ev) {
  const v = ev.v ?? 0.6;
  const n = E.noiseSrc(t, 0.12); const bp = filt(E, 'bandpass', 2100, 3.2); const g = gain(E, 0);
  pluckEnv(g.gain, t, { a: 0.0007, d: 0.055, peak: 0.6 * v });
  const o = osc(E, 'sine', 1000, t, t + 0.06);
  o.frequency.exponentialRampToValueAtTime(420, t + 0.04);
  const og = gain(E, 0); pluckEnv(og.gain, t, { a: 0.0005, d: 0.03, peak: 0.12 * v });
  n.connect(bp); bp.connect(g); o.connect(og); og.connect(g);
  out(E, L, g, ev.pan);
  tidy(n, bp, g, og);
}

/** Escobilla: soplo de ruido suave (Blackjack). */
export function brush(E, L, t, ev) {
  const v = ev.v ?? 0.5, len = ev.len ?? 0.16;
  const n = E.noiseSrc(t, len + 0.1); const hp = filt(E, 'highpass', 2600, 0.6); const lp = filt(E, 'lowpass', 9500, 0.6); const g = gain(E, 0);
  g.gain.setValueAtTime(FLOORV, t);
  g.gain.linearRampToValueAtTime(0.3 * v, t + len * 0.35);
  g.gain.exponentialRampToValueAtTime(FLOORV, t + len);
  n.connect(hp); hp.connect(lp); lp.connect(g);
  out(E, L, g, ev.pan);
  tidy(n, hp, lp, g);
}

/** Timbal / tom afinado. */
export function timp(E, L, t, ev) {
  const f = hz(ev.n ?? 38), v = ev.v ?? 0.8, ring = ev.ring ?? 0.9;
  const g = gain(E, 0);
  const end = pluckEnv(g.gain, t, { a: 0.002, d: ring, peak: 0.85 * v });
  const o = osc(E, 'sine', f * 1.5, t, end + 0.05);
  o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
  const o2 = osc(E, 'sine', f * 1.504 * 1.5, t, end + 0.05); const g2 = gain(E, 0);
  pluckEnv(g2.gain, t, { a: 0.001, d: ring * 0.35, peak: 0.25 * v });
  o.connect(g); o2.connect(g2); g2.connect(g);
  const n = E.noiseSrc(t, 0.05); const lp = filt(E, 'lowpass', 700, 0.8); const ng = gain(E, 0);
  pluckEnv(ng.gain, t, { a: 0.001, d: 0.03, peak: 0.35 * v });
  n.connect(lp); lp.connect(ng); ng.connect(g);
  out(E, L, g, ev.pan);
  tidy(o, g, g2, lp, ng);
}

/* ═══════════ Efectos / texturas ═══════════ */

/** Barrido de ruido filtrado: ev.from → ev.to (Hz) durante ev.dur; crece hasta el final (riser) o decae (ev.down). */
export function swell(E, L, t, ev) {
  const v = ev.v ?? 0.6, dur = ev.dur, down = !!ev.down;
  const n = E.noiseSrc(t, dur + 0.3); const bp = filt(E, 'bandpass', ev.from ?? 300, ev.q ?? 1.4); const g = gain(E, 0);
  bp.frequency.setValueAtTime(ev.from ?? 300, t);
  bp.frequency.exponentialRampToValueAtTime(ev.to ?? 6000, t + dur);
  if (down) {
    g.gain.setValueAtTime(FLOORV, t); g.gain.linearRampToValueAtTime(0.5 * v, t + 0.04); g.gain.exponentialRampToValueAtTime(FLOORV, t + dur);
  } else {
    g.gain.setValueAtTime(FLOORV, t);
    g.gain.exponentialRampToValueAtTime(0.5 * v, t + dur * 0.97);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.12);
  }
  n.connect(bp); bp.connect(g);
  out(E, L, g, ev.pan);
  tidy(n, bp, g);
}

/** Platillo suave / crash. */
export function crash(E, L, t, ev) {
  const v = ev.v ?? 0.5, len = ev.len ?? 1.6;
  const n = E.noiseSrc(t, len + 0.2); const hp = filt(E, 'highpass', 4300, 0.7); const bp = filt(E, 'peaking', 8200, 0.8, 4); const g = gain(E, 0);
  pluckEnv(g.gain, t, { a: 0.004, d: len, peak: 0.34 * v });
  n.connect(hp); hp.connect(bp); bp.connect(g);
  out(E, L, g, ev.pan);
  tidy(n, hp, bp, g);
}

/** Gong / tam-tam: parciales inarmónicos con cola larga. */
export function gong(E, L, t, ev) {
  const f = hz(ev.n ?? 38), v = ev.v ?? 0.8, ring = ev.ring ?? 5;
  const g = gain(E, 1);
  [[1, 1, 1], [1.47, 0.75, 0.82], [2.09, 0.55, 0.7], [2.56, 0.42, 0.55], [3.04, 0.3, 0.42], [4.13, 0.2, 0.3]].forEach(([r, a, dk], i) => {
    const eg = gain(E, 0);
    const end = pluckEnv(eg.gain, t, { a: 0.004 + i * 0.002, d: ring * dk, peak: 0.3 * a * v });
    const o = osc(E, 'sine', f * r * (1 + (i % 2 ? 0.0021 : -0.0017)), t, end + 0.05);
    o.connect(eg); eg.connect(g);
    tidy(o, eg);
  });
  const n = E.noiseSrc(t, 0.2); const bp = filt(E, 'bandpass', 700, 0.7); const ng = gain(E, 0);
  pluckEnv(ng.gain, t, { a: 0.002, d: 0.12, peak: 0.2 * v });
  n.connect(bp); bp.connect(ng); ng.connect(g);
  out(E, L, g, ev.pan);
  tidy(n, bp, ng, g);
}

/** Golpe de graves (sub-boom). */
export function boom(E, L, t, ev) {
  const v = ev.v ?? 0.9, ring = ev.ring ?? 1.6;
  const g = gain(E, 0);
  const end = pluckEnv(g.gain, t, { a: 0.004, d: ring, peak: 0.9 * v });
  const o = osc(E, 'sine', 90, t, end + 0.05);
  o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.6);
  o.connect(g);
  const n = E.noiseSrc(t, 0.4); const lp = filt(E, 'lowpass', 180, 0.7); const ng = gain(E, 0);
  pluckEnv(ng.gain, t, { a: 0.003, d: 0.3, peak: 0.4 * v });
  n.connect(lp); lp.connect(ng); ng.connect(g);
  out(E, L, g, 0);
  tidy(o, g, lp, ng);
}

export const INSTR = {
  bass, pad, choir, organ, celesta, bell, pluck, marimba, ep, lead, brass,
  kick, hat, shaker, clap, rim, snap, brush, timp, swell, crash, gong, boom,
};
