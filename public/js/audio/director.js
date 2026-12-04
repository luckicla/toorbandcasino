// Director: reloj de secuenciador con lookahead. Genera la música compás a compás, conserva el compás global
// (así todas las escenas comparten posición armónica), aplica los cambios de escena en la barra de compás y
// programa stingers alineados a la rejilla.
import { BAR, BEAT, STEP, position, mulberry32 } from './theory.js';
import { INSTR } from './instruments.js';
import { SCENES, LAYER_NAMES } from './scenes.js';
import { STINGERS } from './stingers.js';

export const LOOK_BAR = 1.0;   // se genera el compás siguiente cuando falta ≤ 1 s para que empiece
export const LOOK_EV = 0.3;    // los nodos de cada nota se crean ≤ 0,3 s antes de sonar
const FADE_BARS = 1.6;         // duración aproximada del crossfade de capas

export class Director {
  constructor(engine, { offline = false } = {}) {
    this.E = engine;
    this.offline = offline;
    this.scene = null;
    this.pending = null;
    this.bar = 0;
    this.barTime = 0;
    this.anchor = { t: 0, bar: 0 };
    this.queue = [];
    this.layerLv = Object.fromEntries(LAYER_NAMES.map((n) => [n, 0]));
    this.solo = null;         // (para medir) solo estas capas
    this.log = [];            // (para pruebas) escenas aplicadas: { bar, scene }
  }

  get sceneName() { return this.scene?.name || null; }

  start(t0) {
    this.barTime = t0;
    this.anchor = { t: t0, bar: this.bar };
    this.E.jumpLayer('st', { lv: 0.85, rev: 0.3, room: 0.1, lp: 20000, hp: 30 }, 0);
  }

  setScene(name) {
    if (!SCENES[name]) return false;
    this.pending = name;
    return true;
  }

  /** Reinicia el reloj tras una pausa larga (conserva el compás armónico). */
  resync(t0) {
    this.queue.length = 0;
    this.barTime = t0;
    this.anchor = { t: t0, bar: this.bar };
  }

  tick(now = this.E.now()) {
    while (this.barTime - now < LOOK_BAR) this.generateBar(now);
    this.flush(now + LOOK_EV, now);
  }

  flush(until, now = -Infinity) {
    const q = this.queue;
    while (q.length && q[0].t < until) {
      const e = q.shift();
      if (!this.offline && e.t < now - 0.1) continue; // tarde de más (pestaña dormida): se descarta
      const L = this.E.layer(e.layer);
      try { INSTR[e.inst](this.E, L, e.t, e.ev); } catch (err) { console.warn('[audio]', e.inst, err); }
    }
  }
  flushAll() { this.flush(Infinity); }

  generateBar(now = this.E.now()) {
    const bar = this.bar, t0 = this.barTime;
    if (this.pending && (!this.scene || this.pending !== this.scene.name)) this._switch(SCENES[this.pending], t0, bar, now);
    this.pending = null;
    const sc = this.scene;
    const pos = position(bar);
    const c = { bar, ...pos, ch: pos.halves, nextCh: position(bar + 1).halves[0], rng: mulberry32(bar * 7919 + 1) };
    const on = new Set(sc.arr(c).split(/\s+/).filter(Boolean));
    const auto = sc.auto?.(c);
    if (auto) for (const [name, p] of Object.entries(auto)) this.E.setLayer(name, p, t0, BAR * 0.3);
    for (const name of on) {
      if (this.solo && !this.solo.has(name)) continue;
      const fn = sc.layers[name];
      if (!fn) continue;
      let evs;
      try { evs = fn(c); } catch (err) { console.warn('[audio] capa', sc.name, name, err); continue; }
      for (const ev of evs) this._push(t0, sc, name, ev, c.rng);
    }
    this.queue.sort((a, b) => a.t - b.t);
    this.bar++;
    this.barTime += BAR;
  }

  _swing(sc, s) {
    const si = Math.floor(s);
    let sh = 0;
    if (sc.swing8 && s % 4 >= 2) sh += sc.swing8 * 2;
    if (sc.swing16 && si % 2 === 1) sh += sc.swing16;
    return sh;
  }

  _push(t0, sc, layer, ev, rng) {
    const hum = ev.i === 'kick' ? 0 : (rng() - 0.5) * 0.008;
    const t = Math.max(0, t0 + (ev.s + this._swing(sc, ev.s)) * STEP + hum);
    const dur = Math.max(0.05, ev.d * STEP);
    const v = ev.v === undefined ? undefined : ev.v * (0.94 + rng() * 0.12);
    this.queue.push({ t, layer, inst: ev.i, ev: { ...ev, v, dur: ev.dur ?? dur } });
  }

  /** Cambio de arreglo en la barra de compás: capas que entran (filtro abierto desde grave), salen y continúan. */
  _switch(sc, t0, bar, now) {
    const E = this.E, first = !this.scene;
    const tau = (BAR * FADE_BARS) / 3;
    for (const name of LAYER_NAMES) {
      const m = sc.mix[name] || {};
      const lv = (m.lv ?? 0) * sc.trim;
      const p = { lv, lp: m.lp ?? 20000, hp: m.hp ?? 20, rev: m.rev ?? 0, room: m.room ?? 0, dly: m.dly ?? 0 };
      const was = this.layerLv[name] > 0;
      if (first) E.jumpLayer(name, p, 0);
      else if (lv > 0 && !was) {
        E.jumpLayer(name, { lp: Math.min(p.lp, 650), hp: Math.max(p.hp, 500) }, t0);
        E.setLayer(name, p, t0 + 0.01, tau);
      } else if (lv === 0 && was) E.setLayer(name, { lv: 0, lp: 700 }, t0, tau * 0.8);
      else E.setLayer(name, p, t0, tau);
      this.layerLv[name] = lv;
    }
    if (!first) {
      // dip de filtro + barrido + platillo en la barra
      const ts = Math.max(this.offline ? 0 : now + 0.03, t0 - 0.85);
      E.dip(ts, { to: 4200, closeTime: 0.6, openAt: t0 + 0.05, openTime: 1.5 });
      this.queue.push({ t: ts, layer: 'fx', inst: 'swell', ev: { dur: Math.max(0.25, t0 - ts), from: 500, to: 9000, v: 0.4 } });
      this.queue.push({ t: t0, layer: 'fx', inst: 'crash', ev: { v: 0.42, len: 1.5, dur: 1 } });
    }
    this.scene = sc;
    this.log.push({ bar, scene: sc.name, t: t0 });
  }

  /** Programa un stinger. Devuelve el instante en el que empieza. */
  stinger(name, { at } = {}) {
    const def = STINGERS[name];
    if (!def) return null;
    const E = this.E, now = E.now();
    let t;
    if (at != null) t = at;
    else if (def.quant === 'beat') t = this._grid(now + 0.03, 2);
    else t = now + 0.03;
    def.build(E, t);
    if (def.duck) E.duckMusic(t, def.duck.depth, def.duck.hold, def.duck.rel);
    if (def.drown) E.drown(true, t, 0.6);
    if (def.dip) E.dip(t, { to: 900, closeTime: 0.15, openAt: t + 0.9, openTime: 1.2 });
    return t;
  }

  _grid(t, stepsPer) {
    const g = STEP * stepsPer;
    const k = Math.ceil((t - this.anchor.t) / g - 1e-9);
    return this.anchor.t + Math.max(0, k) * g;
  }
}

export { BEAT };
