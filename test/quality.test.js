// Calidad gráfica (public/js/quality.js): niveles, API y reglas de bajada automática (sin DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import { quality, FX, LEVELS, hardwareHint, nextLevel } from '../public/js/quality.js';
import { createFx } from '../public/js/slots/fx.js';
import { packRig, boxRig } from '../public/js/tiltrig.js';

test('niveles y banderas: Alta todo, Media sin tilt continuo, Baja sin WebGL ni partículas ni 3D', () => {
  assert.deepEqual(LEVELS, ['high', 'mid', 'low']);
  assert.equal(FX.high.tilt, true); assert.equal(FX.mid.tilt, false); assert.equal(FX.low.tilt, false);
  assert.equal(FX.high.bg, 'gl'); assert.equal(FX.mid.bg, 'gl'); assert.equal(FX.low.bg, 'static');
  assert.ok(FX.mid.bgScale < 1 && FX.mid.bgFps === 30 && FX.high.bgFps === 30 && FX.mid.bgScale < FX.high.bgScale);
  assert.ok(FX.mid.particles > 0 && FX.mid.particles < 1 && FX.low.particles === 0);
  assert.equal(FX.low.flip3d, false); assert.equal(FX.low.solids3d, false); assert.equal(FX.high.flip3d, true);
});

test('quality.set cambia nivel, avisa a los oyentes y calcula partículas/monedas', () => {
  const seen = [];
  const off = quality.onChange((d) => seen.push(d));
  quality.set('high');
  assert.equal(quality.mode, 'high'); assert.equal(quality.level, 'high'); assert.equal(quality.particles(100), 100); assert.equal(quality.coins(10), 10);
  quality.set('mid');
  assert.equal(quality.level, 'mid'); assert.equal(quality.particles(100), 40); assert.ok(quality.atLeast('mid') && !quality.atLeast('high'));
  quality.set('low');
  assert.equal(quality.level, 'low'); assert.equal(quality.particles(100), 0); assert.equal(quality.coins(10), 2); assert.equal(quality.coins(1), 1); assert.equal(quality.coins(0), 0);
  assert.equal(quality.fx.bg, 'static');
  quality.set('invalido');                       // se ignora
  assert.equal(quality.level, 'low');
  assert.ok(seen.length >= 2 && seen.every((d) => d.reason === 'user' && LEVELS.includes(d.level)));
  assert.equal(seen.at(-1).level, 'low');
  off();
  quality.set('auto');
  assert.equal(quality.mode, 'auto'); assert.ok(LEVELS.includes(quality.level));
});

test('pista de hardware y reglas de bajada por fps', () => {
  assert.equal(hardwareHint({ hardwareConcurrency: 16, deviceMemory: 8 }), 'high');
  assert.equal(hardwareHint({ hardwareConcurrency: 4, deviceMemory: 8 }), 'mid');
  assert.equal(hardwareHint({ hardwareConcurrency: 8, deviceMemory: 4 }), 'mid');
  assert.equal(hardwareHint({ hardwareConcurrency: 2, deviceMemory: 8 }), 'low');
  assert.equal(hardwareHint({ hardwareConcurrency: 16, deviceMemory: 8 }, true), 'mid');   // prefers-reduced-motion: tope Media
  assert.equal(hardwareHint({ hardwareConcurrency: 2, deviceMemory: 8 }, true), 'low');
  assert.equal(nextLevel('high', 58), 'high'); assert.equal(nextLevel('high', 35), 'mid');
  assert.equal(nextLevel('mid', 35), 'mid'); assert.equal(nextLevel('mid', 20), 'low'); assert.equal(nextLevel('low', 5), 'low');
});

test('los montajes de inclinación existen y aceptan un elemento sin hijos (sin DOM no se llama)', () => {
  assert.equal(typeof packRig, 'function'); assert.equal(typeof boxRig, 'function');
  assert.equal(typeof createFx, 'function');
});
