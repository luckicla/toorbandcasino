// Banda sonora adaptativa: teoría, melodías, escenas y stingers, ejecutados contra un Web Audio simulado que valida los argumentos
// (tiempos no negativos, valores finitos, rampas exponenciales > 0…). No necesita navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AUDIO = path.join(ROOT, 'public/js/audio');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);

const T = await imp('public/js/audio/theory.js');
const H = await imp('public/js/audio/hooks.js');
const { SCENES, LAYER_NAMES, sceneForRoute } = await imp('public/js/audio/scenes.js');
const { STINGERS, STINGER_ALIAS } = await imp('public/js/audio/stingers.js');
const { INSTR } = await imp('public/js/audio/instruments.js');
const { Engine } = await imp('public/js/audio/engine.js');
const { Director } = await imp('public/js/audio/director.js');
const { music } = await imp('public/js/audio/music.js');

/* ---------- Web Audio simulado con validación ---------- */
const bad = [];
const chk = (cond, msg) => { if (!cond) bad.push(msg); };
class Param {
  constructor(v = 0) { this.value = v; }
  setValueAtTime(v, t) { chk(Number.isFinite(v) && Number.isFinite(t) && t >= 0, `setValueAtTime(${v},${t})`); return this; }
  linearRampToValueAtTime(v, t) { chk(Number.isFinite(v) && Number.isFinite(t) && t >= 0, `linearRamp(${v},${t})`); return this; }
  exponentialRampToValueAtTime(v, t) { chk(Number.isFinite(v) && v > 0 && Number.isFinite(t) && t >= 0, `expRamp(${v},${t})`); return this; }
  setTargetAtTime(v, t, tc) { chk(Number.isFinite(v) && Number.isFinite(t) && t >= 0 && tc > 0, `setTarget(${v},${t},${tc})`); return this; }
  cancelScheduledValues(t) { chk(t >= 0, 'cancel'); return this; }
}
const node = (params = {}, extra = {}) => {
  const n = { connect(x) { return x; }, disconnect() {}, ...extra };
  for (const [k, v] of Object.entries(params)) n[k] = new Param(v);
  return n;
};
class MockCtx {
  constructor() { this.sampleRate = 48000; this.currentTime = 0; this.destination = node(); }
  createGain() { return node({ gain: 1 }); }
  createOscillator() {
    const o = node({ frequency: 440, detune: 0 }, { type: 'sine', setPeriodicWave() {} });
    o.start = (t = 0) => { chk(Number.isFinite(t) && t >= 0, `osc.start(${t})`); o._s = t; };
    o.stop = (t) => { chk(Number.isFinite(t) && t >= (o._s ?? 0), `osc.stop(${t}) < start ${o._s}`); };
    return o;
  }
  createBufferSource() {
    const s = node({}, { buffer: null, loop: false });
    s.start = (t = 0, off = 0) => { chk(Number.isFinite(t) && t >= 0 && off >= 0, `src.start(${t},${off})`); s._s = t; };
    s.stop = (t) => { chk(Number.isFinite(t) && t >= (s._s ?? 0), `src.stop(${t}) < start`); };
    return s;
  }
  createBiquadFilter() { return node({ frequency: 350, Q: 1, gain: 0, detune: 0 }, { type: 'lowpass' }); }
  createStereoPanner() { return node({ pan: 0 }); }
  createDelay() { return node({ delayTime: 0 }); }
  createConvolver() { return node({}, { buffer: null }); }
  createWaveShaper() { return node({}, { curve: null, oversample: 'none' }); }
  createDynamicsCompressor() { return node({ threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 }); }
  createPeriodicWave(r, i) { chk(r.length === i.length && r.length > 1, 'periodicWave'); return {}; }
  createBuffer(ch, len, sr) { return { length: len, sampleRate: sr, getChannelData: () => new Float32Array(len) }; }
}

/* ---------- Teoría y melodías ---------- */
test('teoría: notas, rejillas armónicas y posición', () => {
  assert.equal(T.midi('A4'), 69); assert.equal(T.midi('C4'), 60); assert.equal(T.midi('Bb3'), 58); assert.equal(T.midi('F#5'), 78);
  assert.ok(Math.abs(T.hz(69) - 440) < 1e-9);
  assert.equal(T.GRID_X.length, 16); assert.equal(T.GRID_Y.length, 16);
  for (const g of [T.GRID_X, T.GRID_Y]) for (const bar of g) { assert.equal(bar.length, 2); for (const ch of bar) assert.ok(ch.iv.length >= 4 && ch.root >= 0 && ch.root < 12); }
  assert.equal(T.GRID_X[0][0].sym, 'Dm9');
  assert.equal(T.position(0).cyc, 0); assert.equal(T.position(16).cyc, 1); assert.equal(T.position(32).grid, T.GRID_Y); assert.equal(T.position(64).cyc, 0);
  assert.equal(T.position(8).sec, 1); assert.equal(T.position(7).sb, 7);
  assert.throws(() => T.parseChord('H7'));
  const v = T.voicing(T.GRID_X[0][0], 50, 72);
  assert.ok(v.every((n) => n >= 50 && n <= 72) && v.length >= 4);
  assert.ok(T.rootMidi(T.GRID_X[0][0]) === 38);
  assert.equal(T.BPM, 96); assert.ok(Math.abs(T.BAR - 2.5) < 1e-9);
});

test('melodías: 4 hooks de 8 compases con notas de la escala (Re dórico/frigio) y pasos válidos', () => {
  const PCS = new Set([0, 2, 3, 4, 5, 7, 9, 10, 11, 1, 6]); // C D Eb E F G A Bb B C# F# respecto a C
  for (const [name, hook] of Object.entries({ A: H.HOOK_A, B: H.HOOK_B, C: H.HOOK_C, D: H.HOOK_D })) {
    assert.equal(hook.length, 8, name);
    hook.forEach((bar, i) => {
      assert.ok(bar.length >= 3, `${name}${i} muy corto`);
      for (const e of bar) {
        assert.ok(e.s >= 0 && e.s < 16 && e.d > 0 && e.s + e.d <= 16.0001, `${name}${i} paso ${e.s}+${e.d}`);
        assert.ok(e.n >= 55 && e.n <= 86, `${name}${i} registro ${e.n}`);
        assert.ok(PCS.has(e.n % 12));
      }
    });
  }
  assert.equal(H.hookBar(2, 0, 0).length, H.HOOK_C[0].length);
  const sk = H.skeleton(H.HOOK_A[0], 4); assert.ok(sk.length >= 1 && sk.every((e) => e.d >= 4));
  const q = H.toEighths(H.HOOK_A[1]); assert.ok(q.every((e) => e.s % 2 === 0));
});

/* ---------- Escenas ---------- */
const ctxOf = (bar) => {
  const pos = T.position(bar);
  return { bar, ...pos, ch: pos.halves, nextCh: T.position(bar + 1).halves[0], rng: T.mulberry32(bar) };
};

test('escenas: 6 bandas, capas conocidas, eventos válidos en los 64 compases del superciclo', () => {
  assert.deepEqual(Object.keys(SCENES).sort(), ['blackjack', 'coleccion', 'holdem', 'login', 'menu', 'tienda']);
  for (const [name, sc] of Object.entries(SCENES)) {
    assert.equal(sc.name, name);
    for (const l of LAYER_NAMES) assert.ok(sc.mix[l], `${name}.mix.${l}`);
    let total = 0;
    for (let bar = 0; bar < 64; bar++) {
      const c = ctxOf(bar);
      const on = sc.arr(c).split(/\s+/).filter(Boolean);
      for (const l of on) {
        assert.ok(LAYER_NAMES.includes(l) && sc.layers[l], `${name}: capa ${l}`);
        for (const e of sc.layers[l](c)) {
          total++;
          assert.ok(INSTR[e.i], `${name}.${l}: instrumento ${e.i}`);
          assert.ok(e.s >= 0 && e.s < 16 && e.d > 0, `${name}.${l} bar ${bar}: s=${e.s} d=${e.d}`);
          if (e.n !== undefined) assert.ok(e.n >= 24 && e.n <= 100, `${name}.${l} bar ${bar}: nota ${e.n}`);
          if (e.notes) assert.ok(e.notes.length > 0 && e.notes.every((n) => n >= 24 && n <= 100));
          assert.ok(e.v === undefined || (e.v >= 0 && e.v <= 1.3), `${name}.${l}: vel ${e.v}`);
        }
      }
    }
    assert.ok(total > 300, `${name} demasiado vacía (${total})`);
  }
});

test('escenas: determinista (mismo compás → mismos eventos)', () => {
  for (const sc of Object.values(SCENES)) {
    const a = JSON.stringify(sc.layers.bass ? sc.layers.bass(ctxOf(21)) : []);
    const b = JSON.stringify(sc.layers.bass ? sc.layers.bass(ctxOf(21)) : []);
    assert.equal(a, b);
  }
});

test('ruta → escena', () => {
  const r = (view, params) => sceneForRoute({ route: { view }, params });
  assert.equal(r('login'), 'login'); assert.equal(r('home'), 'menu'); assert.equal(r('play'), 'menu'); assert.equal(r('shop'), 'tienda');
  assert.equal(r('collection'), 'coleccion'); assert.equal(r('table'), 'blackjack');
  assert.equal(r('offline', { mode: 'holdem' }), 'holdem'); assert.equal(r('offline', { mode: 'blackjack' }), 'blackjack');
  assert.equal(sceneForRoute(null), 'menu');
});

/* ---------- Motor con Web Audio simulado ---------- */
test('director: genera y reproduce las 6 escenas (64 compases) y las transiciones sin argumentos inválidos', () => {
  bad.length = 0;
  const warns = []; const w = console.warn; console.warn = (...a) => warns.push(a.join(' '));
  try {
    for (const name of Object.keys(SCENES)) {
      const E = new Engine(new MockCtx(), { offline: true });
      const D = new Director(E, { offline: true });
      D.setScene(name); D.start(0);
      for (let i = 0; i < 64; i++) D.generateBar(0);
      D.flushAll();
      assert.equal(D.sceneName, name);
    }
    // transición menú → tienda → blackjack → holdem → login con cambios entre compases
    const E = new Engine(new MockCtx(), { offline: true });
    const D = new Director(E, { offline: true });
    D.setScene('menu'); D.start(0);
    const plan = { 4: 'tienda', 9: 'blackjack', 14: 'holdem', 19: 'login', 23: 'coleccion' };
    for (let i = 0; i < 28; i++) { if (plan[i]) D.setScene(plan[i]); D.generateBar(0); }
    D.flushAll();
    assert.deepEqual(D.log.map((l) => [l.bar, l.scene]), [[0, 'menu'], [4, 'tienda'], [9, 'blackjack'], [14, 'holdem'], [19, 'login'], [23, 'coleccion']]);
    // un cambio de escena pedido dos veces en el mismo compás se aplica una sola vez
    D.setScene('menu'); D.setScene('menu'); D.generateBar(0);
    assert.equal(D.log.filter((l) => l.scene === 'menu').length, 2);
  } finally { console.warn = w; }
  assert.deepEqual(warns, []);
  assert.deepEqual(bad.slice(0, 5), []);
});

test('stingers: todos se construyen con argumentos válidos; alias de rareza', () => {
  bad.length = 0;
  const names = Object.keys(STINGERS);
  for (const n of ['sobre', 'comun', 'rara', 'epica', 'mitica', 'exotica', 'cajaexotica', 'ganar', 'perder', 'arcano']) assert.ok(names.includes(n), n);
  for (const [alias, real] of Object.entries(STINGER_ALIAS)) assert.ok(STINGERS[real], `${alias}→${real}`);
  const warns = []; const w = console.warn; console.warn = (...a) => warns.push(a.join(' '));
  try {
    for (const n of names) {
      const E = new Engine(new MockCtx(), { offline: true });
      const D = new Director(E, { offline: true });
      D.start(0);
      const at = D.stinger(n, { at: 1.5 });
      assert.equal(at, 1.5, n);
      const dur = STINGERS[n].build(E, 2);
      assert.ok(dur > 0.5 && dur < 12, `${n} dur ${dur}`);
    }
  } finally { console.warn = w; }
  assert.deepEqual(warns, []);
  assert.deepEqual(bad.slice(0, 5), []);
});

test('API: sin navegador no hace nada y no lanza; volumen/silencio se acotan', () => {
  assert.equal(music.stinger('epica'), false);
  assert.equal(music.setScene('tienda'), true);
  assert.equal(music.setScene('no-existe'), false);
  music.setVolume(3); assert.equal(music.getVolume(), 1);
  music.setVolume(-1); assert.equal(music.getVolume(), 0);
  music.setVolume(0.7);
  music.drown(false);
  assert.equal(music.scene, 'tienda');
});

test('node --check de todos los módulos de audio', () => {
  const files = readdirSync(AUDIO).filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 8);
  for (const f of files) execFileSync(process.execPath, ['--check', path.join(AUDIO, f)]);
});
