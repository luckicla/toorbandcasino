// Efectos de la ruleta «La Rueda del Destino» (agente G). Se registran en el mapa SFX de stingers.js SIN tocar music.js:
// quien importe este módulo (public/js/roulette/sound.js) ya puede llamar music.sfx('rl_chip') etc. Todo es síntesis
// (osciladores, ruido filtrado y los samples de fichas que ya genera el motor), por los buses de efectos.
import { INSTR } from './instruments.js';
import { SFX, SFX_COOLDOWN, STINGERS } from './stingers.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const play = (E, bus, inst, t, n, dur, v, o = {}) => { const ins = INSTR[inst]; ins.play(E, E.strip(bus, inst, ins.strip), t, n, dur, v, o); };
const foley = (E, bus, key, t, o = {}) => { E.need('foley'); return E.sample(E.buf('foley', key), E.strip(bus, 'foley', {}), t, o); };
const pickKey = (E, base, n) => E.pick('fx:' + base, Array.from({ length: n }, (_, i) => base + (i + 1)));
const dest = (E, name = 'rl') => E.strip('fx', name, { eq: [['highpass', 200, 0.7]] });

function noiseBuf(E) {
  if (!E._noise) {
    const n = Math.floor(E.sr * 1.5), b = E.ctx.createBuffer(1, n, E.sr), d = b.getChannelData(0);
    let s = 12345; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; }
    E._noise = b;
  }
  return E._noise;
}
/** «Tok» de bola de marfil contra madera/metal: seno agudo muy corto + soplo de ruido. */
function tok(E, t, { f = 2200, amp = 0.2, tau = 0.012, pan = 0, noise = 0.5 } = {}) {
  const c = E.ctx;
  const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * 1.25, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.012);
  const g = E.G(0);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.0012); g.gain.setTargetAtTime(0, t + 0.0012, tau);
  let out = g;
  if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
  o.connect(g); out.connect(dest(E));
  o.start(t); o.stop(t + tau * 9 + 0.02);
  if (noise > 0) {
    const s = c.createBufferSource(); s.buffer = noiseBuf(E);
    const bq = E.F('bandpass', f * 1.4, 1.2), ng = E.G(0);
    ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(amp * noise, t + 0.0008); ng.gain.setTargetAtTime(0, t + 0.0008, tau * 0.5);
    s.connect(bq).connect(ng).connect(dest(E));
    s.start(t, Math.random() * 0.5); s.stop(t + 0.12);
  }
}
function chipsDrop(E, t, n, gain) {
  let at = t;
  for (let k = 0; k < n; k++) {
    foley(E, 'fx', pickKey(E, 'chip', 6), at, { rate: rnd(0.93, 1.08), gain: gain * Math.pow(0.84, k) * rnd(0.75, 1), pan: rnd(-0.3, 0.3) });
    at += rnd(0.03, 0.07) * Math.pow(0.86, k) + (k === 0 ? 0.015 : 0);
  }
  return at - t + 0.15;
}

// ───── bucle de la bola rodando: UN solo ruido con filtro y ganancia que siguen su velocidad ─────
let roll = null;
function rollTo(E, t, speed, on) {
  const c = E.ctx;
  if (!roll || roll.ctx !== c) {
    const s = c.createBufferSource(); s.buffer = noiseBuf(E); s.loop = true;
    const bq = E.F('bandpass', 500, 0.9), g = E.G(0), lp = E.F('lowpass', 2600, 0.5);
    s.connect(bq).connect(lp).connect(g).connect(dest(E, 'rlroll'));
    s.start(0, Math.random());
    roll = { ctx: c, s, bq, g };
  }
  const sp = Math.max(0, Math.min(14, speed));
  const k = sp / 14;
  roll.g.gain.setTargetAtTime(on ? 0.016 + 0.1 * k * k : 0, t, 0.07);
  roll.bq.frequency.setTargetAtTime(280 + 1500 * k, t, 0.08);
}

Object.assign(SFX, {
  rl_chip: (E, t, o = {}) => { foley(E, 'fx', pickKey(E, 'chip', 6), t, { gain: 0.55 * (o.gain ?? 1), rate: rnd(0.96, 1.1), pan: o.pan ?? rnd(-0.15, 0.15) }); if (o.n > 1) chipsDrop(E, t + 0.04, Math.min(5, o.n), 0.3 * (o.gain ?? 1)); foley(E, 'fx', pickKey(E, 'tap', 3), t, { gain: 0.22, rate: rnd(0.6, 0.75) }); return 0.4; },
  rl_chipoff: (E, t, o = {}) => { foley(E, 'fx', pickKey(E, 'slide', 3), t, { gain: 0.3, rate: 1.5 }); foley(E, 'fx', pickKey(E, 'chip', 6), t + 0.05, { gain: 0.3, rate: 1.25 }); return 0.3; },
  rl_pick: (E, t) => { foley(E, 'fx', pickKey(E, 'chip', 6), t, { gain: 0.3, rate: rnd(1.25, 1.4) }); tok(E, t, { f: 3000, amp: 0.05, tau: 0.01, noise: 0 }); return 0.2; },
  rl_err: (E, t) => { tok(E, t, { f: 420, amp: 0.16, tau: 0.05, noise: 0 }); tok(E, t + 0.09, { f: 330, amp: 0.15, tau: 0.07, noise: 0 }); return 0.4; },
  rl_tick: (E, t, o = {}) => { tok(E, t, { f: o.last ? 1700 : 1250, amp: o.last ? 0.2 : 0.11, tau: 0.02, noise: 0.15 }); if (o.last) play(E, 'fxw', 'celesta', t + 0.01, 93, 0.4, 0.2, { ring: true }); return 0.3; },
  rl_nomore: (E, t) => {
    play(E, 'fxw', 'bell', t, 62, 3.5, 0.55);
    play(E, 'fxw', 'bell', t + 0.01, 74, 3, 0.3, { short: true });
    play(E, 'fx', 'boom', t, 38, 0.8, 0.5);
    foley(E, 'fxw', 'whoosh2', t + 0.05, { gain: 0.22 });
    return 3.5;
  },
  rl_launch: (E, t) => { foley(E, 'fx', 'whoosh1', t, { gain: 0.25, rate: 1.7 }); for (let k = 0; k < 5; k++) tok(E, t + 0.03 + k * 0.045 * (1 + k * 0.2), { f: rnd(1900, 2700), amp: 0.09 * (1 - k * 0.12), pan: rnd(-0.4, 0.4) }); return 0.6; },
  rl_clack: (E, t, o = {}) => {
    const p = Math.max(0.1, Math.min(1, o.power ?? 0.5));
    tok(E, t, { f: rnd(1500, 2600) * (o.kind === 'hop' ? 0.8 : 1.1), amp: 0.06 + 0.2 * p, tau: o.kind === 'hop' ? 0.02 : 0.011, pan: o.pan ?? rnd(-0.5, 0.5) });
    if (o.kind === 'hop') foley(E, 'fx', pickKey(E, 'tap', 3), t, { gain: 0.25 * p, rate: rnd(0.55, 0.8) });
    return 0.2;
  },
  rl_roll: (E, t, o = {}) => { rollTo(E, t, o.speed ?? 0, !o.stop); return 0.05; },
  rl_land: (E, t) => {
    [0, 0.07, 0.12, 0.155].forEach((d, k) => tok(E, t + d, { f: 1800 - k * 220, amp: 0.2 * Math.pow(0.6, k), tau: 0.016, pan: 0.1 * k }));
    foley(E, 'fx', pickKey(E, 'tap', 3), t, { gain: 0.35, rate: 0.55 });
    play(E, 'fxw', 'bell', t + 0.2, 74, 2.2, 0.28, { short: true });
    return 1.5;
  },
  rl_win1: (E, t) => { STINGERS.ganar.build(E, t); return 2.4; },
  rl_win2: (E, t) => { STINGERS.ganar.build(E, t); chipsDrop(E, t + 0.5, 8, 0.4); play(E, 'fxw', 'bell', t + 0.3, 86, 3, 0.4); return 3; },
  rl_win3: (E, t) => { SFX.blackjack(E, t); chipsDrop(E, t + 0.4, 10, 0.45); chipsDrop(E, t + 1.1, 8, 0.4); [74, 78, 81, 86, 90].forEach((n, k) => play(E, 'fxw', 'celesta', t + 1.6 + k * 0.1, n, 1.4, 0.4, { ring: true })); return 4; },
  rl_lose: (E, t) => { foley(E, 'fx', pickKey(E, 'slide', 3), t, { gain: 0.3, rate: 0.8 }); chipsDrop(E, t + 0.12, 3, 0.2); return 0.7; },
  rl_react: (E, t) => { const n = [86, 89, 93, 98][Math.floor(Math.random() * 4)]; play(E, 'fxw', 'celesta', t, n, 0.5, 0.3, { ring: true }); return 0.6; },
  rl_msg: (E, t) => { tok(E, t, { f: 1500, amp: 0.05, tau: 0.02, noise: 0 }); tok(E, t + 0.07, { f: 2000, amp: 0.05, tau: 0.02, noise: 0 }); return 0.2; },
});
Object.assign(SFX_COOLDOWN, { rl_chip: 0.025, rl_chipoff: 0.05, rl_pick: 0.05, rl_err: 0.15, rl_tick: 0.2, rl_nomore: 1, rl_launch: 1, rl_clack: 0.012, rl_roll: 0.03, rl_land: 0.5, rl_win1: 0.6, rl_win2: 0.6, rl_win3: 0.6, rl_lose: 0.6, rl_react: 0.12, rl_msg: 0.2 });

export const ROULETTE_SFX = ['rl_chip', 'rl_chipoff', 'rl_pick', 'rl_err', 'rl_tick', 'rl_nomore', 'rl_launch', 'rl_clack', 'rl_roll', 'rl_land', 'rl_win1', 'rl_win2', 'rl_win3', 'rl_lose', 'rl_react', 'rl_msg'];
