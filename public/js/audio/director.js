// Director: reloj de compases, generación por compás con antelación, humanización (micro-timing, swing por capa,
// velocidad) y transiciones estilo Balatro entre escenas: el cambio entra en el siguiente compás; cada bus funde
// nivel y filtro hacia su mezcla nueva; las partes que desaparecen tocan un compás más mientras se cierran (paso bajo
// + volumen) y las que aparecen entran desde un filtro cerrado. Las comunes no se interrumpen.
import { BAR, BEAT, STEP, position, swingPos, mulberry32, seedOf, SUPER } from './theory.js';
import { SCENES, PART_NAMES } from './scenes.js';
import { INSTR } from './instruments.js';

const LOOKAHEAD = 0.45;   // s antes del compás en que se genera

export class Director {
  constructor(engine, { offline = false } = {}) {
    this.E = engine;
    this.offline = offline;
    this.bar = 0;
    this.t0 = 0;
    this.scene = null;
    this.sceneName = null;
    this.pending = null;
    this.state = Object.fromEntries(PART_NAMES.map((p) => [p, {}]));
    this.log = [];
    this.solo = null;
    this.silent = false;      // volumen de música a 0: el reloj sigue pero no se generan notas
    this.running = false;
  }

  barTime(k) { return this.t0 + k * BAR; }

  start(at) {
    this.t0 = Math.max(0, at) - this.bar * BAR;
    this.running = true;
    if (!this.scene) this.setScene(this.pending || 'menu');
  }
  /** Tras una suspensión (pestaña oculta): sigue desde el próximo compás sin intentar recuperar lo perdido. */
  resync(at) {
    const k = Math.max(this.bar, Math.ceil((at - this.t0) / BAR));
    this.bar = k;
    this.t0 = at - k * BAR + 0.05;
  }

  setScene(name) {
    if (!SCENES[name]) return false;
    if (!this.scene) {                       // primera escena: se aplica ya, sin fundido
      this.scene = SCENES[name]; this.sceneName = name; this.pending = null;
      const t = this.running ? this.barTime(this.bar) : 0;
      for (const p of PART_NAMES) { const sp = this.scene.parts[p]; this.E.setBus(p, sp ? sp : { lv: 0 }, Math.max(0, t - 0.05), 0.02); }
      this.E.setScene(this.scene, Math.max(0, t - 0.05), 0.02);
      this.log.push({ bar: this.bar, scene: name });
      return true;
    }
    this.pending = name === this.sceneName ? null : name;
    return true;
  }

  /** Llamado por el temporizador: genera los compases cuyo inicio está a menos de LOOKAHEAD. */
  tick() {
    if (!this.running) return;
    const now = this.E.now();
    let guard = 0;
    if (this.barTime(this.bar) < now - 0.05) this.resync(now + 0.1);   // nos hemos quedado atrás (pestaña dormida)
    while (this.barTime(this.bar) - now < LOOKAHEAD && guard++ < 2) this.generateBar();
  }

  /** Genera y programa el compás this.bar. */
  generateBar() {
    const k = this.bar;
    const tb = this.barTime(k);
    const pos = position(k);
    let tail = null;
    if (this.pending && this.pending !== this.sceneName) tail = this._transition(this.pending, tb, k);
    this.pending = null;
    if (!this.silent) {
      this._play(this.scene, pos, tb, null);
      if (tail) this._play(tail.scene, pos, tb, tail.parts);
    }
    this.bar = k + 1;
  }

  _transition(name, tb, k) {
    const from = this.scene, to = SCENES[name];
    const E = this.E;
    const fade = BAR / 3.2;
    const leaving = [];
    for (const p of PART_NAMES) {
      const a = from.parts[p], b = to.parts[p];
      if (b && !a) {                               // entra: desde filtro cerrado y silencio
        E.setBus(p, { lv: 0, lp: 500, hall: b.hall, plate: b.plate }, tb - 0.25, 0.04);
        E.setBus(p, b, tb, fade * 0.8);
      } else if (b) E.setBus(p, b, tb, fade);      // común: funde nivel/filtro/envíos
      else if (a) {                                // sale: un compás más, cerrándose
        leaving.push(p);
        E.setBus(p, { lv: 0, lp: 450, hall: a.hall, plate: a.plate }, tb + BEAT * 0.5, fade);
      }
    }
    E.setScene(to, tb, fade);
    this.scene = to; this.sceneName = name;
    this.log.push({ bar: k, scene: name });
    return leaving.length ? { scene: from, parts: leaving } : null;
  }

  _play(scene, pos, tb, only) {
    const E = this.E;
    for (const p of PART_NAMES) {
      if (only && !only.includes(p)) continue;
      if (this.solo && !this.solo.has(p)) continue;
      const spec = scene.parts[p];
      if (!spec) continue;
      const st = this.state[p];
      st.hasLead2 = !!scene.parts.lead2;
      const rng = mulberry32(seedOf(pos.sbar, p, scene === SCENES.tienda ? 3 : 1));
      let ev;
      try { ev = spec.gen(pos, st, rng) || []; } catch (e) { console.warn('[audio] generador', p, e); continue; }
      const hr = mulberry32(seedOf(this.bar, p, 77));
      const sw = p === 'drums' || p === 'bass' ? scene.swing.ride : scene.swing.mel;
      const hm = spec.human || {};
      const jit = hm.jit ?? 0.004, lay = hm.lay ?? 0;
      for (const e of ev) {
        const ins = INSTR[e.i];
        if (!ins) continue;
        const onBeat = Math.abs(e.s - Math.round(e.s)) < 0.01 && Math.round(e.s) % 2 === 0;
        let t = tb + swingPos(e.s, sw) * BEAT + (hr() - 0.5) * 2 * jit + (onBeat ? lay : lay * 0.4);
        if (ins.drum && (e.i === 'tap' || e.i === 'rim' || e.i === 'snap')) t += 0.003;     // backbeat un pelín detrás del ride
        t = Math.max(t, E.now() + 0.005, 0);
        const dur = Math.max(0.05, e.d * STEP);
        const v = Math.min(1, Math.max(0.03, e.v * (1 + (hr() - 0.5) * 0.08)));
        const dest = E.strip(p, e.i, ins.strip);
        try { ins.play(E, dest, t, e.notes || e.n, dur, v, { ...(e.o || {}), rng: hr }); } catch (err) { console.warn('[audio] voz', e.i, err); }
        if (e.i === 'kick') E.duck('pad', t, 2.2);
      }
    }
  }

  flushAll() { /* compatibilidad: todo se programa al generar */ }
  get position() { return position(this.bar); }
}
export { SUPER };
