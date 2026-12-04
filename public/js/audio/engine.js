// Grafo de Web Audio: buses por parte con filtro y nivel (para los fundidos entre escenas), reverbs de convolución
// (sala y placa con respuestas generadas), cinta (wow/flutter + saturación suave), compresor de bus, limitador y techo
// duro a -1,2 dBFS. Música y efectos van por buses separados con su volumen. También guarda los bancos de samples
// sintéticos (dsp.js), que se generan por trozos en segundo plano para no congelar la interfaz.
import { makeIR } from './dsp.js';
import { BANKS } from './instruments.js';
import { BAR } from './theory.js';

const DB = (d) => Math.pow(10, d / 20);

function shaperCurve(fn, n = 2048) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = fn((i / (n - 1)) * 2 - 1);
  return c;
}
// Cinta: tanh con un pelín de asimetría (armónicos pares), ganancia unidad en señales pequeñas.
const TAPE = shaperCurve((x) => { const d = 1.25, b = 0.06; return (Math.tanh(d * (x + b)) - Math.tanh(d * b)) / d; }, 4096);
// Techo: lineal hasta 0,7 y rodilla suave que nunca pasa de 0,874 (-1,17 dBFS).
const CEIL = shaperCurve((x) => { const a = Math.abs(x); return Math.sign(x) * (a <= 0.7 ? a : 0.7 + 0.19 * Math.tanh((a - 0.7) / 0.19)); }, 8192);

export class Engine {
  constructor(ctx, { offline = false } = {}) {
    this.ctx = ctx;
    this.offline = offline;
    this.sr = ctx.sampleRate;
    this.banks = new Map();
    this.queue = [];
    this.buses = new Map();
    this.strips = new Map();
    this.lfos = new Map();
    this.rr = new Map();
    const c = ctx;
    const G = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g; };
    const F = (type, f, q = 0.707, gain = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; return b; };
    this.G = G; this.F = F;

    /* ── salida ── */
    this.master = G(1);
    this.master.connect(c.destination);
    this.ceil = c.createWaveShaper(); this.ceil.curve = CEIL; this.ceil.oversample = 'none';
    this.ceil.connect(this.master);
    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = -5; this.limiter.knee.value = 3; this.limiter.ratio.value = 16; this.limiter.attack.value = 0.002; this.limiter.release.value = 0.12;
    this.limiter.connect(this.ceil);
    this.makeup = G(DB(2));
    this.makeup.connect(this.limiter);
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -18; this.comp.knee.value = 9; this.comp.ratio.value = 2.2; this.comp.attack.value = 0.025; this.comp.release.value = 0.28;
    this.comp.connect(this.makeup);
    this.sum = G(1);
    this.sum.connect(this.comp);

    /* ── música: escena → ahogo → volumen → cinta → tono ── */
    this.musicIn = G(1);
    this.sceneTone = F('highshelf', 3200, 0.707, 0);
    this.sceneGain = G(1);
    this.drownLP = F('lowpass', 20000, 0.5);
    this.drownGain = G(1);
    this.musicVol = G(1);
    this.wow = c.createDelay(0.05); this.wow.delayTime.value = 0.008;
    this.tapeIn = G(0.9);
    this.tape = c.createWaveShaper(); this.tape.curve = TAPE; this.tape.oversample = '2x';
    this.tapeOut = G(1 / 0.9);
    this.hp = F('highpass', 32, 0.6);
    this.lowShelf = F('lowshelf', 95, 0.707, 1);
    this.airShelf = F('highshelf', 11000, 0.707, -1.5);
    this.musicIn.connect(this.sceneTone).connect(this.sceneGain).connect(this.drownLP).connect(this.drownGain).connect(this.musicVol)
      .connect(this.wow).connect(this.tapeIn).connect(this.tape).connect(this.tapeOut).connect(this.hp).connect(this.lowShelf).connect(this.airShelf).connect(this.sum);
    // wow (0,5 Hz) y flutter (6,3 Hz): ±3 y ±1 cents, el vaivén de una cinta buena
    this._mod(this.wow.delayTime, 0.52, 0.00045);
    this._mod(this.wow.delayTime, 6.3, 0.000018);

    /* ── efectos ── */
    this.sfxIn = G(1);
    this.sfxVol = G(1);
    this.sfxIn.connect(this.sfxVol).connect(this.sum);

    /* ── reverbs ── */
    this.hall = c.createConvolver();
    this.plate = c.createConvolver();
    this.room = c.createConvolver();
    this.hallIn = G(1); this.plateIn = G(1); this.roomIn = G(1);
    const pre = c.createDelay(0.1); pre.delayTime.value = 0.018;
    this.hallIn.connect(pre).connect(this.hall);
    this.plateIn.connect(this.plate);
    this.roomIn.connect(this.room);
    this.hallRet = G(DB(-3)); this.plateRet = G(DB(-4)); this.roomRet = G(DB(-5));
    const retEq = F('lowshelf', 300, 0.707, -4);
    this.hall.connect(retEq).connect(this.hallRet).connect(this.musicIn);
    this.plate.connect(this.plateRet).connect(this.musicIn);
    this.room.connect(this.roomRet).connect(this.sfxIn);
    this.need('irs');
  }

  now() { return this.ctx.currentTime; }

  /** Oscilador de modulación (LFO) conectado a un parámetro. */
  _mod(param, rate, depth, type = 'sine', phase = 0) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = rate;
    const g = this.G(depth);
    o.connect(g).connect(param);
    o.start(Math.max(0, this.now() + phase));
    return o;
  }
  /** LFO compartido (vibrato del órgano, trémolo…): devuelve un nodo de salida ±1. */
  lfo(rate, type = 'sine') {
    const k = rate + type;
    if (!this.lfos.has(k)) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = rate; const g = this.G(1); o.connect(g); o.start(this.now()); this.lfos.set(k, g); }
    return this.lfos.get(k);
  }

  /* ── buses de parte: in → duck → lp → out(nivel) → música (+ envíos a reverbs) ── */
  bus(name) {
    let b = this.buses.get(name);
    if (b) return b;
    const fx = name.startsWith('fx');                    // buses de efectos: no se ahogan y van a su propia reverb
    const inp = this.G(1), duck = this.G(1), lp = this.F('lowpass', 18000, 0.6), out = this.G(fx ? 1 : 0);
    const hall = this.G(0), plate = this.G(fx ? (name === 'fxw' ? 0.55 : 0.14) : 0);
    inp.connect(duck).connect(lp).connect(out);
    if (fx) { out.connect(this.sfxIn); out.connect(plate).connect(this.roomIn); }
    else { out.connect(this.musicIn); out.connect(hall).connect(this.hallIn); out.connect(plate).connect(this.plateIn); }
    b = { name, in: inp, duck, lp, out, hall, plate, lv: 0, lpf: 18000 };
    this.buses.set(name, b);
    return b;
  }
  /** Lleva un bus a su mezcla de escena: nivel, filtro y envíos, con constante de tiempo tau (s). */
  setBus(name, { lv = 0, lp = 18000, hall = 0, plate = 0 }, t, tau = BAR / 4) {
    const b = this.bus(name);
    const at = Math.max(0, t);
    b.out.gain.setTargetAtTime(lv, at, tau);
    b.lp.frequency.setTargetAtTime(lp, at, tau);
    b.hall.gain.setTargetAtTime(hall, at, tau);
    b.plate.gain.setTargetAtTime(plate, at, tau);
    b.lv = lv; b.lpf = lp;
  }
  /** «Sidechain» suave: hunde un bus unos dB al ritmo del bombo. */
  duck(name, t, depthDb = 2.5, rel = 0.18) {
    const b = this.buses.get(name);
    if (!b) return;
    const g = b.duck.gain;
    g.setTargetAtTime(DB(-depthDb), Math.max(0, t), 0.006);
    g.setTargetAtTime(1, Math.max(0, t + 0.03), rel);
  }

  /** Tira de canal por instrumento (EQ, panorama, trémolo) dentro de un bus. spec viene de INSTR[i].strip. */
  strip(busName, inst, spec = {}) {
    const k = busName + ':' + inst;
    let s = this.strips.get(k);
    if (s) return s.in;
    const c = this.ctx;
    const inp = this.G(spec.gain ?? 1);
    let node = inp;
    for (const e of spec.eq || []) { const f = this.F(e[0], e[1], e[2] ?? 0.707, e[3] ?? 0); node.connect(f); node = f; }
    if (spec.trem) {                                     // trémolo de amplitud (vibráfono)
      const tg = this.G(1 - spec.trem.depth / 2);
      const lg = this.G(spec.trem.depth / 2);
      this.lfo(spec.trem.rate).connect(lg).connect(tg.gain);
      node.connect(tg); node = tg;
    }
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    if (pan) {
      pan.pan.value = spec.pan ?? 0;
      if (spec.autopan) { const lg = this.G(spec.autopan.depth); this.lfo(spec.autopan.rate).connect(lg).connect(pan.pan); }
      node.connect(pan); node = pan;
    }
    node.connect(this.bus(busName).in);
    s = { in: inp };
    this.strips.set(k, s);
    return inp;
  }

  /* ── bancos de samples ── */
  /** Pide un banco: en offline se genera ya; en vivo se encola y se genera por trozos. */
  need(name) {
    if (this.banks.has(name)) return;
    const def = name === 'irs' ? IRS : BANKS[name];
    if (!def) return;
    const bank = { ready: false, buf: new Map(), def };
    this.banks.set(name, bank);
    const items = def.items(this.sr);
    const jobs = items.map((it) => () => {
      const data = it.gen();
      const sr = it.sr || def.sr || this.sr;
      const chans = Array.isArray(data) ? data : [data];
      const ab = this.ctx.createBuffer(chans.length, chans[0].length, sr);
      chans.forEach((d, i) => { if (ab.copyToChannel) ab.copyToChannel(d, i); else ab.getChannelData(i).set(d); });
      bank.buf.set(it.key, ab);
      if (it.onReady) it.onReady(this, ab);
    });
    jobs.push(() => { bank.ready = true; });
    if (this.offline || typeof setTimeout === 'undefined') { for (const j of jobs) j(); return; }
    this.queue.push(...jobs);
    this._pump();
  }
  _pump() {
    if (this._pumping) return;
    this._pumping = true;
    const step = () => {
      const t0 = Date.now();
      while (this.queue.length && Date.now() - t0 < 12) { try { this.queue.shift()(); } catch (e) { console.warn('[audio] banco', e); } }
      if (this.queue.length) setTimeout(step, 4); else this._pumping = false;
    };
    setTimeout(step, 0);
  }
  ready(name) { return !!this.banks.get(name)?.ready; }
  buf(name, key) { return this.banks.get(name)?.buf.get(key) || null; }
  /** Variante «round robin» que no repite la anterior. */
  pick(name, keys, rng = Math.random) {
    const last = this.rr.get(name);
    let k = keys[Math.floor(rng() * keys.length)];
    if (keys.length > 1 && k === last) k = keys[(keys.indexOf(k) + 1) % keys.length];
    this.rr.set(name, k);
    return k;
  }
  /** Dispara un sample. */
  sample(buffer, dest, t, { rate = 1, gain = 1, pan = null, dur = null, rel = 0.05, offset = 0 } = {}) {
    if (!buffer) return null;
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = buffer; s.playbackRate.value = rate;
    const g = this.G(gain);
    s.connect(g);
    let out = g;
    if (pan !== null && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); out = p; }
    out.connect(dest);
    const at = Math.max(0, t);
    s.start(at, offset);
    const natural = (buffer.duration - offset) / rate;
    if (dur != null && dur < natural) { g.gain.setValueAtTime(gain, at + dur); g.gain.setTargetAtTime(0, at + dur, rel); s.stop(at + dur + rel * 8); }
    else s.stop(at + natural + 0.01);
    return { src: s, gain: g };
  }

  /* ── controles globales ── */
  setMusicVolume(v, t = this.now(), tau = 0.12) { this.musicVol.gain.setTargetAtTime(Math.max(0, v), Math.max(0, t), tau); }
  setSfxVolume(v, t = this.now(), tau = 0.05) { this.sfxVol.gain.setTargetAtTime(Math.max(0, v), Math.max(0, t), tau); }
  setMaster(v, t = this.now(), tau = 0.08) { this.master.gain.setTargetAtTime(Math.max(0, v), Math.max(0, t), tau); }
  /** Ahoga la música (paso bajo + -10 dB) para los rituales de apertura; on=false la devuelve. */
  drown(on, t = this.now(), tau = on ? 0.35 : 0.8) {
    const at = Math.max(0, t);
    this.drownLP.frequency.setTargetAtTime(on ? 650 : 20000, at, tau);
    this.drownGain.gain.setTargetAtTime(on ? DB(-11) : 1, at, tau);
  }
  /** Color global de la escena: brillo (dB en agudos) y ganancia de compensación. */
  setScene({ bright = 0, gain = 1 }, t, tau = BAR / 4) {
    this.sceneTone.gain.setTargetAtTime(bright, Math.max(0, t), tau);
    this.sceneGain.gain.setTargetAtTime(gain, Math.max(0, t), tau);
  }
  /** Para el render sin cadena de cinta/compresión (calibración por capas). */
  bypassMaster() {
    try { this.sum.disconnect(); this.sum.connect(this.master); } catch { /* ignore */ }
  }
}

/* Respuestas al impulso: sala (cola larga y oscura), placa (densa y brillante) y una sala corta para los efectos. */
const IRS = {
  items: (sr) => [
    { key: 'hall', gen: () => makeIR({ sr, dur: 3.4, t60: 2.9, pre: 0.012, lp0: 8000, lp1: 1700, hp: 170, early: 12, build: 0.06, width: 0.92, seed: 11 }), onReady: (E, ab) => { E.hall.buffer = ab; } },
    { key: 'plate', gen: () => makeIR({ sr, dur: 2.2, t60: 1.8, pre: 0.003, lp0: 11000, lp1: 4200, hp: 220, early: 0, build: 0.012, width: 0.96, seed: 23 }), onReady: (E, ab) => { E.plate.buffer = ab; } },
    { key: 'room', gen: () => makeIR({ sr, dur: 2.6, t60: 2.1, pre: 0.008, lp0: 10000, lp1: 2800, hp: 220, early: 8, build: 0.015, width: 0.92, seed: 37 }), onReady: (E, ab) => { E.room.buffer = ab; } },
  ],
};
