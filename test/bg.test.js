// Fondo místico: partes puras (escenas, rutas, colores, transiciones). El shader se verifica en navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, NUMERIC, COLORS, sceneForHash, parseColor, lerpParams, cloneParams, resolveScene, smootherstep } from '../public/js/bg/scenes.js';

test('todas las escenas tienen todos los parámetros y colores válidos', () => {
  for (const [name, s] of Object.entries(SCENES)) {
    for (const k of NUMERIC) assert.ok(Number.isFinite(s[k]), `${name}.${k}`);
    for (const k of COLORS) assert.ok(s[k].length === 3 && s[k].every((v) => v >= 0 && v <= 1), `${name}.${k}`);
  }
  for (const n of ['login', 'hub', 'shop', 'collection', 'blackjack', 'holdem', 'opening']) assert.ok(SCENES[n], n);
});

test('rutas → escena', () => {
  assert.equal(sceneForHash('#/login'), 'login');
  assert.equal(sceneForHash('#/'), 'hub');
  assert.equal(sceneForHash(''), 'hub');
  assert.equal(sceneForHash('#/shop?tab=barajas'), 'shop');
  assert.equal(sceneForHash('#/collection'), 'collection');
  assert.equal(sceneForHash('#/offline/holdem'), 'holdem');
  assert.equal(sceneForHash('#/offline/blackjack'), 'blackjack');
  assert.equal(sceneForHash('#/table/abc', 'holdem'), 'holdem');
  assert.equal(sceneForHash('#/table/abc'), 'blackjack');
  assert.equal(sceneForHash('#/profile'), 'hub');
});

test('parseColor acepta hex, rarezas y arrays; devuelve fallback si es basura', () => {
  assert.deepEqual(parseColor('#ff0000'), [1, 0, 0]);
  assert.deepEqual(parseColor('#f00'), [1, 0, 0]);
  assert.equal(parseColor('mitico').length, 3);
  assert.deepEqual(parseColor([255, 0, 0]), [1, 0, 0]);
  assert.deepEqual(parseColor([0.5, 0.5, 0.5]), [0.5, 0.5, 0.5]);
  assert.deepEqual(parseColor('nope', [1, 1, 1]), [1, 1, 1]);
  assert.deepEqual(parseColor([NaN, 0, 0], [0, 1, 0]), [0, 1, 0]);
});

test('lerpParams interpola extremos y no muta las escenas', () => {
  const a = cloneParams(SCENES.login), b = cloneParams(SCENES.opening), snapshot = JSON.stringify(SCENES.login);
  const o0 = lerpParams(a, b, 0), o1 = lerpParams(a, b, 1);
  assert.equal(o0.spin, a.spin); assert.equal(o1.spin, b.spin);
  o1.c2.forEach((v, i) => assert.ok(Math.abs(v - b.c2[i]) < 1e-9));
  const mid = lerpParams(a, b, 0.5);
  assert.ok(mid.contrast > a.contrast && mid.contrast < b.contrast);
  assert.equal(JSON.stringify(SCENES.login), snapshot);
  assert.equal(smootherstep(0), 0); assert.equal(smootherstep(1), 1); assert.equal(smootherstep(2), 1);
});

test('resolveScene: nombre, parámetros sueltos y desconocidos', () => {
  assert.equal(resolveScene('nope'), null);
  const r = resolveScene({ base: 'shop', spin: 1.5, gold: '#ffffff' });
  assert.equal(r.spin, 1.5); assert.deepEqual(r.gold, [1, 1, 1]); assert.equal(r.flow, SCENES.shop.flow);
});
