// Motor de audio: grafo de mezcla (capas → buses → reverbs por convolución con impulsos generados → cadena maestra con
// saturación suave, compresor, limitador y techo blando), ducking por sidechain programado y utilidades de síntesis.
// Funciona igual con AudioContext (tiempo real) y OfflineAudioContext (render para medir).
import { BEAT, mulberry32 } from './theory.js';

const DLY_TIME = BEAT * 0.75; // corchea con puntillo

/** Impulso de reverberación estéreo generado por código (ruido con caída exponencial y oscurecimiento progresivo). */
export function makeIR(ctx, { seconds = 2.8, pre = 0.02, bright = 0.62, dark = 0.07, seed = 11, early = [0.011, 0.019, 0.027, 0.041, 0.057] } = {}) {
  const sr = ctx.sampleRate;
  const n = Math.floor(seconds * sr);
  const buf = ctx.createBuffer(2, n, sr);
  const preN = Math.floor(pre * sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const rng = mulberry32(seed + ch * 101);
    let y = 0;
    const k = Math.log(1000) / seconds; // −60 dB al final
    for (let i = preN; i < n; i++) {
      const t = (i - preN) / sr;
      const a = dark + (bright - dark) * Math.exp(-t / 0.4);
      y += a * ((rng() * 2 - 1) - y);
      d[i] = y * Math.exp(-t * k) * Math.min(1, t / 0.006);
    }
    early.forEach((et, j) => {
      const idx = Math.floor((et + ch * 0.0023 * (j + 1) + pre) * sr);
      if (idx < n) d[idx] += (j % 2 ? -1 : 1) * (0.55 - j * 0.07);
    });
  }
  return buf;
}

function curveTanh(drive, n = 2048, norm = true) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = norm ? Math.tanh(drive * x) / drive : Math.tanh(drive * x);
  }
  return c;
}

/** Curva de techo: |y| < ceil siempre (≈ −1,1 dBFS con 0,88). */
function curveCeiling(ceil, n = 4096) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = ceil * Math.tanh(x / ceil);
  }
  return c;
}

export class Engine {
  constructor(ctx, { offline = false } = {}) {
    this.ctx = ctx;
    this.offline = offline;
    this.layers = new Map();
    this.state = { drownLP: 20000, drownG: 1, vol: 1 };
    this.waves = new Map();
    this._build();
  }

  now() { return this.ctx.currentTime; }

  /** (medición) salta la cadena maestra para medir las capas en crudo. */
  bypassMaster() { this.premaster.disconnect(); this.premaster.connect(this.master); }

  _g(v = 1) { const n = this.ctx.createGain(); n.gain.value = v; return n; }
  _bq(type, f, q = 0.707, gain = 0) {
    const b = this.ctx.createBiquadFilter();
    b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain;
    return b;
  }

  _build() {
    const c = this.ctx;
    const sr = c.sampleRate;

    /* ── Cadena maestra ── */
    this.master = this._g(1);                       // volumen del usuario
    this.premaster = this._g(1);
    const hp = this._bq('highpass', 28, 0.6);
    const mud = this._bq('peaking', 320, 0.9, -1.6);
    const air = this._bq('highshelf', 6500, 0.7, -2.5);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -19; comp.knee.value = 12; comp.ratio.value = 2.6; comp.attack.value = 0.02; comp.release.value = 0.22;
    const sat = c.createWaveShaper(); sat.curve = curveTanh(1.25); sat.oversample = '2x';
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -5; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.12;
    const ceil = c.createWaveShaper(); ceil.curve = curveCeiling(0.88); ceil.oversample = '4x';
    this.premaster.connect(hp); hp.connect(mud); mud.connect(air); air.connect(comp); comp.connect(sat); sat.connect(lim); lim.connect(ceil); ceil.connect(this.master);
    this._chainIn = hp;
    this.master.connect(c.destination);
    this.comp = comp; this.lim = lim;

    /* ── Reverbs ── */
    const mkConv = (buf) => { const v = c.createConvolver(); v.buffer = buf; return v; };
    const hallBuf = makeIR(c, { seconds: 3.4, pre: 0.025, bright: 0.55, dark: 0.05, seed: 11 });
    const roomBuf = makeIR(c, { seconds: 1.0, pre: 0.008, bright: 0.7, dark: 0.12, seed: 29, early: [0.006, 0.011, 0.017, 0.026] });
    this.musicSum = this._g(1);
    this.hall = mkConv(hallBuf); this.hallRet = this._g(0.9);
    this.room = mkConv(roomBuf); this.roomRet = this._g(0.8);
    this.hall.connect(this.hallRet); this.hallRet.connect(this.musicSum);
    this.room.connect(this.roomRet); this.roomRet.connect(this.musicSum);
    // reverb de los stingers (independiente del «ahogo» de la música)
    this.hallS = mkConv(hallBuf); this.hallSRet = this._g(0.9);
    this.hallS.connect(this.hallSRet); this.hallSRet.connect(this.premaster);

    /* ── Delay ping-pong sincronizado (corchea con puntillo) ── */
    this.dly = this._g(1);
    const dL = c.createDelay(2), dR = c.createDelay(2);
    dL.delayTime.value = DLY_TIME; dR.delayTime.value = DLY_TIME;
    const fbF = this._bq('lowpass', 3200, 0.5), fbG = this._g(0.4);
    const pL = c.createStereoPanner(), pR = c.createStereoPanner();
    pL.pan.value = -0.65; pR.pan.value = 0.65;
    this.dly.connect(dL); dL.connect(pL); pL.connect(this.musicSum);
    dL.connect(fbF); fbF.connect(fbG); fbG.connect(dR); dR.connect(pR); pR.connect(this.musicSum); dR.connect(dL);
    const dlyRev = this._g(0.3); pL.connect(dlyRev); pR.connect(dlyRev); dlyRev.connect(this.hall);

    /* ── Buses de música: ducking por sidechain, filtros de transición y «ahogo» ── */
    this.duckHard = this._g(1); this.duckSoft = this._g(1);
    this.duckHard.connect(this.musicSum); this.duckSoft.connect(this.musicSum);
    this.dipLP = this._bq('lowpass', 20000, 0.5);       // dip de transición
    this.drownLP = this._bq('lowpass', 20000, 0.6);     // ahogo (apertura de sobres)
    this.duckS = this._g(1);                            // ducking por stinger
    this.drownG = this._g(1);
    this.musicSum.connect(this.dipLP); this.dipLP.connect(this.drownLP); this.drownLP.connect(this.duckS); this.duckS.connect(this.drownG); this.drownG.connect(this.premaster);

    /* ── Capas ── */
    const L = (name, dest, hall = this.hall, room = this.room) => this._layer(name, dest, hall, room);
    L('kick', this.musicSum); L('perc', this.musicSum); L('bass', this.musicSum);
    L('pad', this.duckHard); L('fx', this.duckHard); L('bell', this.duckHard);
    L('arp', this.duckSoft); L('lead', this.duckSoft);
    this._layer('st', this.premaster, this.hallS, this.hallS);   // stingers

    /* ── Fuentes comunes ── */
    const nLen = Math.floor(sr * 2);
    this.noise = c.createBuffer(1, nLen, sr);
    const nd = this.noise.getChannelData(0), nr = mulberry32(99);
    for (let i = 0; i < nLen; i++) nd[i] = nr() * 2 - 1;
    this.satCurve = curveTanh(3.2, 1024, true);
    this.rng = mulberry32(2024);
  }

  _layer(name, dest, hall, room) {
    const c = this.ctx;
    const inn = this._g(1);
    const hp = this._bq('highpass', 20, 0.6), lp = this._bq('lowpass', 20000, 0.6);
    const out = this._g(0);
    const sH = this._g(0), sR = this._g(0), sD = this._g(0);
    inn.connect(hp); hp.connect(lp); lp.connect(out);
    out.connect(dest);
    out.connect(sH); sH.connect(hall);
    out.connect(sR); sR.connect(room);
    if (name !== 'st') { out.connect(sD); sD.connect(this.dly); }
    const L = { name, in: inn, hp, lp, out, sH, sR, sD };
    this.layers.set(name, L);
    return L;
  }

  layer(name) { return this.layers.get(name); }

  /** Rampa (setTargetAtTime) de los parámetros de una capa. tau ≈ tiempo/3. */
  setLayer(name, p, t = this.now(), tau = 0.2) {
    const L = this.layers.get(name);
    if (!L) return;
    const set = (param, v) => { if (v !== undefined && Number.isFinite(v)) param.setTargetAtTime(v, t, tau); };
    set(L.out.gain, p.lv); set(L.lp.frequency, p.lp); set(L.hp.frequency, p.hp);
    set(L.sH.gain, p.rev); set(L.sR.gain, p.room); set(L.sD.gain, p.dly);
  }
  /** Valor inmediato (sin rampa) en el instante t. */
  jumpLayer(name, p, t) {
    const L = this.layers.get(name);
    if (!L) return;
    const set = (param, v) => { if (v !== undefined && Number.isFinite(v)) param.setValueAtTime(v, t); };
    set(L.out.gain, p.lv); set(L.lp.frequency, p.lp); set(L.hp.frequency, p.hp);
    set(L.sH.gain, p.rev); set(L.sR.gain, p.room); set(L.sD.gain, p.dly);
  }

  /** Sidechain programado: baja los buses «duck» en t y los devuelve en `rel` segundos. */
  duck(t, depth = 0.4, rel = 0.2) {
    const dip = (node, d) => {
      const g = node.gain;
      g.setTargetAtTime(1 - d, t, 0.004);
      g.setTargetAtTime(1, t + 0.025, rel / 3);
    };
    dip(this.duckHard, depth); dip(this.duckSoft, depth * 0.55);
  }

  /** Baja la música entera para dejar sitio a un stinger. */
  duckMusic(t, depth = 0.5, hold = 1, rel = 0.8) {
    const g = this.duckS.gain;
    g.setTargetAtTime(1 - depth, t, 0.03);
    g.setTargetAtTime(1, t + hold, rel / 3);
  }

  /** Dip de transición: cierra un poco el filtro general y lo reabre (barrido). */
  dip(t, { to = 5200, closeTime = 0.9, openAt = null, openTime = 1.2 } = {}) {
    const f = this.dipLP.frequency;
    f.setTargetAtTime(to, t, closeTime / 3);
    if (openAt != null) f.setTargetAtTime(20000, openAt, openTime / 3);
  }

  /** «Ahogo» tipo bajo el agua: low-pass + bajada. on=true cierra; on=false abre en `time` s. */
  drown(on, t = this.now(), time = on ? 0.7 : 1.6) {
    const lpT = on ? 380 : 20000, gT = on ? 0.5 : 1;
    const f = this.drownLP.frequency, g = this.drownG.gain;
    f.cancelScheduledValues(t); g.cancelScheduledValues(t);
    f.setValueAtTime(this.state.drownLP, t); g.setValueAtTime(this.state.drownG, t);
    f.exponentialRampToValueAtTime(lpT, t + time);
    g.linearRampToValueAtTime(gT, t + time);
    this.state.drownLP = lpT; this.state.drownG = gT;
  }

  setVolume(v, t = this.now()) {
    const x = Math.max(0, Math.min(1, v));
    this.state.vol = x;
    this.master.gain.setTargetAtTime(x * x, t, 0.04);
  }

  /* ───────── Utilidades de síntesis ───────── */
  noiseSrc(t, dur, offset) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise; s.loop = true;
    s.start(t, (offset ?? this.rng() * 1.5) % 1.9);
    s.stop(t + dur);
    return s;
  }

  /** Onda periódica con armónicos dados (amp[0] = fundamental). Cacheada por clave. */
  wave(key, harmonics) {
    let w = this.waves.get(key);
    if (!w) {
      const real = new Float32Array(harmonics.length + 1), imag = new Float32Array(harmonics.length + 1);
      harmonics.forEach((a, i) => { imag[i + 1] = a; });
      w = this.ctx.createPeriodicWave(real, imag);
      this.waves.set(key, w);
    }
    return w;
  }
}

/* ───────── Envolventes ───────── */
const FLOOR = 0.0001;

/** ADSR con rampas explícitas (compatible con todos los navegadores: sin cancelAndHold). */
export function adsr(param, t, { a = 0.01, d = 0.1, s = 0.7, r = 0.2, peak = 1 }, dur) {
  const hold = Math.max(dur, a + d + 0.001);
  const sus = Math.max(FLOOR, peak * s);
  param.setValueAtTime(FLOOR, t);
  param.linearRampToValueAtTime(peak, t + a);
  param.exponentialRampToValueAtTime(sus, t + a + d);
  param.setValueAtTime(sus, t + hold);
  param.exponentialRampToValueAtTime(FLOOR, t + hold + r);
  return t + hold + r;
}

/** Ataque rápido y caída exponencial (pulsado/percusivo). */
export function pluckEnv(param, t, { a = 0.002, d = 0.3, peak = 1 }) {
  param.setValueAtTime(FLOOR, t);
  param.linearRampToValueAtTime(peak, t + a);
  param.exponentialRampToValueAtTime(FLOOR, t + a + d);
  return t + a + d;
}

/** Desconecta nodos cuando termina la fuente (limpieza de grafo). */
export function tidy(src, ...nodes) {
  src.onended = () => { for (const n of nodes) { try { n.disconnect(); } catch { /* ya desconectado */ } } };
}
