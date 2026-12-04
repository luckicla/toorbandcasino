// Banda sonora: teoría, partitura, DSP (Karplus-Strong afinado, IR), escenas, transiciones, stingers y efectos,
// ejecutados contra un Web Audio simulado que valida los argumentos. No necesita navegador.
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
const S = await imp('public/js/audio/score.js');
const DSP = await imp('public/js/audio/dsp.js');
const { SCENES, PART_NAMES, sceneForRoute } = await imp('public/js/audio/scenes.js');
const { STINGERS, STINGER_ALIAS, SFX } = await imp('public/js/audio/stingers.js');
const { INSTR } = await imp('public/js/audio/instruments.js');
const { Engine } = await imp('public/js/audio/engine.js');
const { Director } = await imp('public/js/audio/director.js');
const { music } = await imp('public/js/audio/music.js');
const { sfx, DECK_SFX, DECK_EVENTS, deckSfx } = await imp('public/js/audio/sfx.js');
const { DECKS } = await imp('shared/decks.js');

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
    const s = node({ playbackRate: 1, detune: 0 }, { buffer: null, loop: false });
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
  createBuffer(ch, len, sr) { chk(len > 0 && sr >= 3000, 'createBuffer'); const d = Array.from({ length: ch }, () => new Float32Array(len)); return { length: len, sampleRate: sr, duration: len / sr, numberOfChannels: ch, getChannelData: (i) => d[i], copyToChannel: (x, i) => d[i].set(x) }; }
}


const quiet = (fn) => { const warns = []; const w = console.warn; console.warn = (...a) => warns.push(a.join(' ')); try { fn(); } finally { console.warn = w; } return warns; };

test('teoría: notas, acordes, forma AABA y voicings', () => {
  assert.equal(T.midi('A4'), 69); assert.equal(T.midi('Bb3'), 58); assert.equal(T.midi('C#5'), 73);
  assert.equal(T.BPM, 88);
  const c = T.parseChord('Ebmaj7#11'); assert.equal(c.root, 3); assert.equal(c.type, 'maj7s11');
  assert.equal(T.parseChord('Dm9/C').bass, 0);
  assert.throws(() => T.parseChord('H7'));
  for (let b = 0; b < T.SUPER; b++) { const p = T.position(b); assert.equal(p.chords.length, 2); assert.ok(p.next.iv.length >= 4); }
  assert.equal(T.position(0).sec, 'A1'); assert.equal(T.position(16).sec, 'B'); assert.equal(T.position(32).cyc, 1); assert.equal(T.position(128).cyc, 0);
  let prev = null;
  for (let b = 0; b < 32; b++) { const v = T.rootless(T.position(b).chords[0], prev); assert.ok(v.every((n) => n >= 50 && n <= 74), String(v)); if (prev) assert.ok(v.reduce((a, n, i) => a + Math.abs(n - prev[i]), 0) <= 16, 'conducción de voces'); prev = v; }
  assert.ok(Math.abs(T.swingPos(1, 0.667) - 0.667) < 1e-9 && T.swingPos(2, 0.6) === 1);
});

test('partitura: el tema encaja en compás, registro y armonía; variaciones válidas', () => {
  for (const sec of T.SECTIONS) {
    assert.equal(S.THEME[sec].length, 8);
    S.THEME[sec].forEach((bar, i) => {
      for (const e of bar) assert.ok(e.s >= 0 && e.s + e.d <= 8.0001 && e.n >= 66 && e.n <= 84, `${sec}${i}`);
      // las notas largas en parte fuerte son del acorde o tensiones de su escala
      const pos = T.position(T.SECTIONS.indexOf(sec) * 8 + i);
      for (const e of bar.filter((x) => x.d >= 2)) assert.ok(T.scaleTones(T.chordAt(pos, e.s)).includes(e.n % 12) || T.chordTones(T.chordAt(pos, e.s)).includes(e.n % 12), `${sec}${i} nota ${e.n}`);
    });
  }
  for (let b = 0; b < T.SUPER; b++) {
    const pos = T.position(b), rng = T.mulberry32(b);
    for (const opt of [{}, { form: 'play' }, { form: 'skeleton' }]) for (const e of S.melodyFor(pos, rng, opt)) assert.ok(e.s >= 0 && e.s < 8 && e.d > 0 && e.n > 40 && e.n < 100, `bar ${b}`);
  }
});

test('DSP: Karplus-Strong afinado (±3 cents), IR estéreo, samples sin saltos', () => {
  const pitch = (buf, sr, f0) => { const from = Math.floor(0.12 * sr), L = Math.floor(0.3 * sr), P0 = sr / f0; let best = -1, bk = 0; const vals = {};
    for (let k = Math.floor(P0 * 0.9); k <= Math.ceil(P0 * 1.1); k++) { let s = 0; for (let i = from; i < from + L; i++) s += buf[i] * buf[i + k]; vals[k] = s; if (s > best) { best = s; bk = k; } }
    const a = vals[bk - 1], b = vals[bk], c = vals[bk + 1]; return sr / (bk + 0.5 * (a - c) / (a - 2 * b + c)); };
  for (const [m, sr, o] of [[31, 24000, { damp: 0.45 }], [49, 24000, { damp: 0.4 }], [67, 32000, { damp: 0.1, pick: 0.42 }], [91, 32000, { damp: 0.03, pick: 0.42 }]]) {
    const f = T.hz(m), b = DSP.ksString({ f, sr, dur: 1, t60: 2, ...o });
    const cents = 1200 * Math.log2(pitch(b, sr, f) / f);
    assert.ok(Math.abs(cents) < 3, `KS ${m}: ${cents.toFixed(2)} cents`);
    assert.ok(DSP.peak(b) < 4 && b.every(Number.isFinite));
  }
  const [L, R] = DSP.makeIR({ sr: 16000, dur: 1, t60: 0.8 });
  let c = 0, l2 = 0, r2 = 0; for (let i = 0; i < L.length; i++) { c += L[i] * R[i]; l2 += L[i] * L[i]; r2 += R[i] * R[i]; }
  assert.ok(Math.abs(c / Math.sqrt(l2 * r2)) < 0.4, 'reverb decorrelada');
  for (const [k, f] of Object.entries({ ...DSP.DRUMS, ...DSP.FOLEY })) {
    const b = f(16000, 1);
    assert.ok(b.length > 100 && DSP.peak(b) <= 0.91 && Math.abs(b[b.length - 1]) < 1e-3, k);
  }
});

const ctxOf = (bar) => ({ pos: T.position(bar), rng: T.mulberry32(bar) });
test('escenas: 6 arreglos, partes conocidas, eventos válidos en el superciclo completo', () => {
  for (const base of ['blackjack', 'coleccion', 'holdem', 'login', 'menu', 'tienda', 'slots']) assert.ok(SCENES[base], 'escena ' + base); // las escenas de modos nuevos (tragaperras, ruleta…) se suman
  for (const [name, sc] of Object.entries(SCENES)) {
    let total = 0;
    const st = Object.fromEntries(PART_NAMES.map((p) => [p, {}]));
    for (const [p, spec] of Object.entries(sc.parts)) assert.ok(PART_NAMES.includes(p) && typeof spec.gen === 'function' && spec.lv > 0, `${name}.${p}`);
    for (let bar = 0; bar < T.SUPER; bar++) {
      const { pos, rng } = ctxOf(bar);
      for (const [p, spec] of Object.entries(sc.parts)) for (const e of spec.gen(pos, st[p], rng)) {
        total++;
        assert.ok(INSTR[e.i], `${name}.${p}: ${e.i}`);
        assert.ok(e.s >= 0 && e.s < 8 && e.d > 0, `${name}.${p} bar ${bar}: s=${e.s} d=${e.d}`);
        if (e.n !== undefined) assert.ok(e.n >= 26 && e.n <= 102, `${name}.${p} nota ${e.n}`);
        if (e.notes) assert.ok(e.notes.length && e.notes.every((n) => n >= 26 && n <= 102));
        assert.ok(e.v > 0 && e.v <= 1, `${name}.${p} vel ${e.v}`);
        if (p === 'bass') assert.ok(e.n >= 28 && e.n <= 51, `contrabajo fuera de registro ${e.n}`);
      }
    }
    assert.ok(total > 400, `${name} demasiado vacía (${total})`);
  }
});

test('ruta → escena', () => {
  const r = (view, params) => sceneForRoute({ route: { view }, params });
  assert.equal(r('login'), 'login'); assert.equal(r('home'), 'menu'); assert.equal(r('shop'), 'tienda');
  assert.equal(r('collection'), 'coleccion'); assert.equal(r('table'), 'blackjack');
  assert.equal(r('offline', { mode: 'holdem' }), 'holdem'); assert.equal(sceneForRoute(null), 'menu'); assert.equal(r('slots'), 'slots');
});

test('director: 6 escenas y transiciones en el siguiente compás, sin argumentos inválidos', () => {
  bad.length = 0;
  const warns = quiet(() => {
    for (const name of Object.keys(SCENES)) {
      const D = new Director(new Engine(new MockCtx(), { offline: true }), { offline: true });
      D.setScene(name); D.start(0);
      for (let i = 0; i < 40; i++) D.generateBar();
      assert.equal(D.sceneName, name);
    }
    const D = new Director(new Engine(new MockCtx(), { offline: true }), { offline: true });
    D.setScene('menu'); D.start(0);
    const plan = { 4: 'tienda', 9: 'blackjack', 14: 'holdem', 19: 'login', 23: 'coleccion' };
    for (let i = 0; i < 28; i++) { if (plan[i]) D.setScene(plan[i]); D.generateBar(); }
    assert.deepEqual(D.log.map((l) => [l.bar, l.scene]), [[0, 'menu'], [4, 'tienda'], [9, 'blackjack'], [14, 'holdem'], [19, 'login'], [23, 'coleccion']]);
    D.setScene('menu'); D.setScene('menu'); D.generateBar();
    assert.equal(D.log.filter((l) => l.scene === 'menu').length, 2);
  });
  assert.deepEqual(warns, []);
  assert.deepEqual(bad.slice(0, 5), []);
});

test('stingers y efectos: se construyen con argumentos válidos; alias', () => {
  bad.length = 0;
  for (const n of ['sobre', 'comun', 'rara', 'epica', 'mitica', 'exotica', 'cajaexotica', 'ganar', 'perder', 'arcano']) assert.ok(STINGERS[n], n);
  for (const n of ['deal', 'flip', 'chips', 'bet', 'call', 'win', 'lose', 'blackjack', 'arcano', 'presagio', 'rasgar', 'click', 'hover', 'menu']) assert.ok(SFX[n], n);
  for (const [alias, real] of Object.entries(STINGER_ALIAS)) assert.ok(STINGERS[real], `${alias}→${real}`);
  const warns = quiet(() => {
    const E = new Engine(new MockCtx(), { offline: true });
    for (const b of ['drums', 'bass', 'foley', 'harp']) E.need(b);
    for (const [n, s] of Object.entries(STINGERS)) { const d = s.build(E, 1); assert.ok(d > 0.5 && d < 12, `${n} ${d}`); }
    for (const [n, f] of Object.entries(SFX)) { const d = f(E, 2, {}); assert.ok(d > 0 && d < 12, `${n} ${d}`); }
  });
  assert.deepEqual(warns, []);
  assert.deepEqual(bad.slice(0, 5), []);
});

test('sonidos por baraja: las 21 barajas tienen repartir/voltear/barajar con argumentos válidos y la exótica añade su toque', () => {
  bad.length = 0;
  assert.deepEqual(DECK_EVENTS, ['deal', 'flip', 'shuffle']);
  assert.equal(DECKS.length, 21);
  for (const d of DECKS) for (const ev of DECK_EVENTS) assert.equal(typeof DECK_SFX[d.id]?.[ev], 'function', `${d.id}.${ev}`);
  assert.equal(Object.keys(DECK_SFX).length, DECKS.length, 'ni más ni menos que las del catálogo');
  const count = (E) => { let n = 0; const o = E.ctx.createOscillator; E.ctx.createOscillator = function () { n++; return o.call(this); }; const s = E.ctx.createBufferSource; E.ctx.createBufferSource = function () { n++; return s.call(this); }; return () => n; };
  const warns = quiet(() => {
    for (const d of DECKS) for (const ev of DECK_EVENTS) {
      const E = new Engine(new MockCtx(), { offline: true });
      const n = count(E);
      const dur = deckSfx({ id: d.id, exotic: false }, ev)(E, 1, {});
      assert.ok(dur > 0.2 && dur < 4, `${d.id}.${ev} ${dur}`);
      const normal = n();
      const E2 = new Engine(new MockCtx(), { offline: true });
      const n2 = count(E2);
      deckSfx({ id: d.id, exotic: true }, ev)(E2, 1, { gain: 0.8, pan: -0.3 });
      assert.ok(n2() > normal, `${d.id}.${ev}: la exótica suma su toque extra (${n2()} > ${normal})`);
    }
    // id desconocido o cadena: usa la baraja de la casa; un evento que no es de baraja no existe
    const E = new Engine(new MockCtx(), { offline: true });
    assert.ok(deckSfx('nope', 'deal')(E, 1, {}) > 0);
    assert.ok(deckSfx('talavera', 'shuffle')(E, 1, {}) > 0);
    assert.equal(deckSfx({ id: 'hielo' }, 'chips'), null);
  });
  assert.deepEqual(warns, []);
  assert.deepEqual(bad.slice(0, 5), []);
});

test('sonidos por baraja: cada baraja suena distinta (los sets no son copias) y sin audio vivo no hacen nada', () => {
  const sig = (id, ev) => { const E = new Engine(new MockCtx(), { offline: true }); const f = []; const o = E.ctx.createOscillator; E.ctx.createOscillator = function () { const x = o.call(this); const set = x.frequency.setValueAtTime.bind(x.frequency); x.frequency.setValueAtTime = (v, t) => { f.push(Math.round(v)); return set(v, t); }; return x; }; const dur = deckSfx(id, ev)(E, 1, { pan: 0 }); return JSON.stringify([f.sort((a, b) => a - b), Math.round(dur * 100)]); };
  for (const ev of ['deal', 'flip']) {
    const seen = new Map();
    for (const d of DECKS) { if (d.id === 'grabado') continue; const k = sig(d.id, ev); assert.ok(!seen.has(k), `${d.id}.${ev} repite el set de ${seen.get(k)}`); seen.set(k, d.id); }
  }
  assert.equal(sfx.play('deal', { deck: { id: 'talavera', exotic: false } }), false);
  assert.equal(sfx.play('shuffle', { deck: { id: 'hielo', exotic: true } }), false);
  assert.equal(sfx.play('shuffle'), false);
});

test('API: sin navegador no hace nada ni lanza; volúmenes separados y acotados', () => {
  assert.equal(music.stinger('epica'), false);
  assert.equal(music.sfx('deal'), false);
  assert.equal(sfx.play('chips', { n: 3 }), false);
  assert.equal(sfx.play('no-existe'), false);
  assert.equal(music.setScene('tienda'), true);
  assert.equal(music.setScene('no-existe'), false);
  music.setVolume(3); assert.equal(music.getVolume(), 1);
  music.setSfxVolume(-1); assert.equal(music.getSfxVolume(), 0);
  music.setVolume(0.7); music.setSfxVolume(0.8);
  assert.equal(music.isMuted(), false, 'la versión nueva arranca con sonido');
  music.drown(false);
  assert.equal(music.scene, 'tienda');
});

test('node --check de todos los módulos de audio', () => {
  const files = readdirSync(AUDIO).filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 10);
  for (const f of files) execFileSync(process.execPath, ['--check', path.join(AUDIO, f)]);
});
