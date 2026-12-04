// Mesa offline: controlador de partida local (sin DOM), utilidades puras y comprobación de sintaxis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TABLE = path.join(ROOT, 'public/js/table');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);

const {
  createOfflineController, buildLoadout, randomBotArcana, MYSTIC_NAMES, DEFAULT_LOADOUT, YOU, CONFIG,
} = await imp('public/js/table/offline.js');
const { seatLayout } = await imp('public/js/table/layout.js');
const { needsTarget, fmtAction } = await imp('public/js/table/parts.js');
const { betRange } = await imp('public/js/table/blackjack.js');

/* ---------- utilidades ---------- */
function clock() {
  let t = 0, id = 0;
  const q = new Map();
  return {
    now: () => t,
    timers: { setTimeout: (f, ms) => { const i = ++id; q.set(i, { f, at: t + Math.max(0, ms) }); return i; }, clearTimeout: (i) => { q.delete(i); } },
    size: () => q.size,
    advance(ms) {
      const end = t + ms;
      for (let guard = 0; guard < 5000; guard++) {
        let best = null;
        for (const [i, x] of q) if (x.at <= end && (!best || x.at < best[1].at)) best = [i, x];
        if (!best) break;
        q.delete(best[0]);
        t = Math.max(t, best[1].at);
        best[1].f();
      }
      t = end;
    },
  };
}
function lcg(seed = 7) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------- motor de mentira: todos se plantan, una mano cada vez ---------- */
function fakeEngine() {
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const E = {
    createGame: ({ players, config }) => ({ config, players: clone(players).map((p) => ({ ...p, acted: false })), hand: 0, phase: 'idle', turn: null, log: [] }),
    startHand(s) { s = clone(s); s.hand++; s.phase = 'playing'; s.players.forEach((p) => { p.acted = false; }); s.turn = s.players[0].id; return { state: s, events: [{ type: 'omen', text: 'Presagio de prueba', id: 'moon' }] }; },
    pending(s) {
      if (s.phase === 'settle') return { playerId: null, phase: 'settle', handOver: true };
      return { playerId: s.turn, phase: s.phase, handOver: false };
    },
    applyAction(s, id, a) {
      s = clone(s);
      if (a.type === 'arcana') return { state: s, events: [{ type: 'arcana', id: a.id, playerId: id, text: 'invoca' }] };
      if (s.turn !== id) return { state: s, events: [], error: 'No es tu turno.' };
      const p = s.players.find((x) => x.id === id);
      p.acted = true;
      if (a.type === 'broke') p.chips = 0;
      const next = s.players.find((x) => !x.acted);
      if (next) s.turn = next.id; else { s.turn = null; s.phase = 'settle'; }
      return { state: s, events: [{ type: 'action', text: id + ' actúa', playerId: id }] };
    },
    timeoutAction: () => ({ type: 'stand' }),
    botAction: () => ({ type: 'stand' }),
    view(s, id) {
      return {
        mode: 'blackjack', phase: s.phase, handNo: s.hand, omen: { id: 'moon' }, turn: s.turn, deadline: null, log: [],
        players: s.players.map((p) => ({ id: p.id, name: p.name, chips: p.chips, bet: 0, ether: 1, bot: !!p.bot })),
        you: { id, ether: 1, arcana: s.players.find((p) => p.id === id).arcana.map((a) => ({ ...a, usedThisHand: false, cost: 1 })), legal: { stand: s.turn === id } },
      };
    },
    addPlayer(s, p) { s = clone(s); s.players.push({ ...p, acted: false }); return s; },
    removePlayer(s, id) { s = clone(s); s.players = s.players.filter((p) => p.id !== id); return s; },
  };
  return E;
}

/* ---------- sintaxis ---------- */
test('node --check de todos los archivos de la mesa', () => {
  const files = readdirSync(TABLE).filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 8);
  for (const f of files) execFileSync(process.execPath, ['--check', path.join(TABLE, f)], { stdio: 'pipe' });
});

/* ---------- Tirada / bots ---------- */
test('buildLoadout: colección, huecos y valor por defecto', () => {
  assert.deepEqual(buildLoadout(null).map((a) => a.id), DEFAULT_LOADOUT);
  const col = { cards: [{ id: 'tower', level: 2 }, { id: 'sun', level: 1 }, { id: 'star', level: 3 }, { id: 'moon', level: 1 }], loadout: ['star', 'tower', 'sun', 'moon'] };
  const l = buildLoadout(col, ['tower', 'sun', 'star', 'moon']);
  assert.deepEqual(l, [{ id: 'star', level: 3 }, { id: 'tower', level: 2 }, { id: 'sun', level: 1 }]);
  assert.deepEqual(buildLoadout({ cards: [{ id: 'sun', level: 1 }], loadout: [] }).map((a) => a.id), ['sun']);
  assert.equal(buildLoadout({ cards: [], loadout: [] }).length, 3);
});

test('randomBotArcana: 3 distintos con nivel 1–3', () => {
  const rng = lcg(3);
  for (let i = 0; i < 30; i++) {
    const a = randomBotArcana(rng);
    assert.equal(a.length, 3);
    assert.equal(new Set(a.map((x) => x.id)).size, 3);
    assert.ok(a.every((x) => x.level >= 1 && x.level <= 3));
  }
  assert.ok(MYSTIC_NAMES.includes('La Viuda de Ceniza') && MYSTIC_NAMES.includes('El Barquero'));
});

/* ---------- controlador con motor de mentira ---------- */
test('controlador: 2–5 bots, turnos con retardo, timeout del humano y entre manos', () => {
  const ck = clock();
  const views = [], events = [], errors = [];
  const eng = fakeEngine();
  const c = createOfflineController({
    mode: 'blackjack', engine: eng, rng: lcg(11), timers: ck.timers, now: ck.now, botCount: 3,
    onView: (v) => views.push(v), onEvents: (e) => events.push(...e), onError: (m) => errors.push(m),
  });
  c.start();
  const v0 = views.at(-1);
  assert.equal(v0.players.length, 4);
  assert.equal(v0.players[0].id, YOU);
  assert.equal(v0.players.filter((p) => p.bot).length, 3);
  assert.ok(v0.players.every((p) => p.chips === 1000));
  assert.ok(events.some((e) => e.type === 'omen'));
  // es tu turno: deadline a 25 s
  assert.equal(v0.turn, YOU);
  assert.equal(v0.deadline, 25000);
  // fuera de turno no se puede actuar; arcano sí
  const arc = c.act({ type: 'arcana', id: 'fool', orientation: 'upright' });
  assert.ok(!arc.error);
  assert.equal(views.at(-1).deadline, 25000, 'un arcano no reinicia el temporizador');
  // el humano no actúa: vence el turno y juegan los bots
  ck.advance(25000);
  const v1 = views.at(-1);
  assert.notEqual(v1.turn, YOU);
  assert.ok(v1.deadline > 25000 && v1.deadline - 25000 <= 1500, 'los bots tienen retardo de pensar');
  assert.ok(c.act({ type: 'stand' }).error, 'no es tu turno');
  let settledAt = null;
  for (let i = 0; i < 100 && settledAt === null; i++) { ck.advance(100); if (views.at(-1).phase === 'settle') settledAt = ck.now(); }
  assert.ok(settledAt !== null, 'la mano termina');
  assert.equal(c.handNo, 1);
  // entre manos: 3 s
  ck.advance(2800);
  assert.equal(c.handNo, 1);
  ck.advance(300);
  assert.equal(c.handNo, 2);
  assert.equal(views.at(-1).turn, YOU);
  assert.deepEqual(errors, []);
  c.destroy();
  const n = views.length;
  ck.advance(60000);
  assert.equal(views.length, n, 'destroy detiene los temporizadores');
});

test('controlador: acción del humano avanza y repone fichas de práctica', () => {
  const ck = clock();
  const views = [];
  const c = createOfflineController({ mode: 'holdem', engine: fakeEngine(), rng: lcg(5), timers: ck.timers, now: ck.now, botCount: 2, onView: (v) => views.push(v) });
  c.start();
  assert.ok(!c.act({ type: 'broke' }).error);
  for (let i = 0; i < 80 && views.at(-1).phase !== 'settle'; i++) ck.advance(100);
  assert.equal(views.at(-1).phase, 'settle');
  assert.equal(views.at(-1).players.find((p) => p.id === YOU).chips, 0);
  ck.advance(3100);
  const v = views.at(-1);
  assert.equal(c.handNo, 2);
  assert.equal(v.players.find((p) => p.id === YOU).chips, 1000, 'fichas de práctica repuestas');
  assert.equal(v.players.length, 3);
  c.destroy();
});

test('controlador: nº de bots entre 2 y 5 con azar', () => {
  const seen = new Set();
  for (let s = 1; s < 60; s++) {
    const ck = clock();
    let n = 0;
    const c = createOfflineController({ mode: 'blackjack', engine: fakeEngine(), rng: lcg(s), timers: ck.timers, now: ck.now, onView: (v) => { n = v.players.length - 1; } });
    c.start(); c.destroy();
    assert.ok(n >= 2 && n <= 5, 'bots=' + n);
    seen.add(n);
  }
  assert.ok(seen.size >= 3);
});

/* ---------- utilidades puras ---------- */
test('seatLayout: tú abajo, posiciones dentro del escenario y sin solaparse', () => {
  for (const mode of ['blackjack', 'holdem']) for (const compact of [false, true]) {
    for (let n = 2; n <= 7; n++) {
      const l = seatLayout(n, { mode, compact });
      assert.equal(l.length, n);
      assert.ok(l[0].y > 70 && Math.abs(l[0].x - 50) < 1, `${mode}/${compact}/${n}`);
      for (const p of l) { assert.ok(p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100); assert.ok(Number.isFinite(p.dx) && Number.isFinite(p.dy)); }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert.ok(Math.hypot(l[i].x - l[j].x, l[i].y - l[j].y) > 8, `solape ${mode}/${compact}/${n}: ${i},${j}`);
    }
  }
});

test('needsTarget y fmtAction', () => {
  assert.equal(needsTarget({}, 'reversed', ''), true);
  assert.equal(needsTarget({}, 'upright', 'Robas dos cartas.'), false);
  assert.equal(needsTarget({}, 'upright', 'Ves una carta oculta de un rival a tu elección.'), true);
  assert.equal(needsTarget({}, 'upright', 'Todos los rivales pierden éter.'), false);
  assert.equal(needsTarget({ target: { upright: true } }, 'upright', ''), true);
  assert.equal(fmtAction('raise 40'), 'Sube 40');
  assert.equal(fmtAction({ type: 'allin' }), 'All-in');
  assert.equal(fmtAction(null), '');
});

test('betRange tolera las formas de you.legal', () => {
  assert.deepEqual(betRange({ bet: { min: 10, max: 100 } }), { min: 10, max: 100 });
  assert.equal(betRange({ bet: false }), null);
  assert.equal(betRange(null), null);
  assert.deepEqual(betRange({ bet: true, minBet: 5, maxBet: 50 }), { min: 5, max: 50 });
});

/* ---------- motores reales (si ya existen) ---------- */
for (const mode of ['blackjack', 'holdem']) {
  const file = path.join(ROOT, `shared/engine/${mode}.js`);
  test(`controlador con el motor real de ${mode}: 6 manos sin errores`, { skip: !existsSync(file) }, async () => {
    const engine = await imp(`shared/engine/${mode}.js`);
    const ck = clock();
    const views = [], errors = [];
    const rng = lcg(21);
    let ctl;
    const play = (v) => {
      // el humano juega con una política simple, igual que lo haría la UI según you.legal
      if (!v.you || v.turn !== YOU) return;
      const lg = v.you.legal || {};
      let a = null;
      if (mode === 'blackjack') {
        if (lg.bet) a = { type: 'bet', amount: lg.bet.min };
        else if (lg.stand) a = (v.players.find((p) => p.id === YOU).hand.total || 0) < 15 && lg.hit ? { type: 'hit' } : { type: 'stand' };
      } else if (lg.check) a = { type: 'check' };
      else if (lg.call) a = { type: 'call' };
      else if (lg.fold) a = { type: 'fold' };
      if (a) queueMicrotask(() => { const r = ctl.act(a); if (r.error) errors.push('act: ' + r.error); });
    };
    ctl = createOfflineController({
      mode, engine, rng, timers: ck.timers, now: ck.now, botCount: 3,
      knownArcana: (await imp('shared/arcana.js')).ARCANA_IDS,
      onView: (v) => { views.push(v); play(v); }, onError: (m) => errors.push(m),
    });
    ctl.start();
    for (let i = 0; i < 400 && ctl.handNo < 6; i++) { ck.advance(500); await Promise.resolve(); }
    assert.ok(ctl.handNo >= 6, 'manos jugadas: ' + ctl.handNo);
    assert.deepEqual(errors, []);
    for (const v of views) {
      assert.equal(v.mode, mode);
      assert.ok(v.players.length >= 3 && v.players.length <= 6);
      for (const p of v.players) assert.ok(p.ether >= 0 && p.ether <= 6, 'éter fuera de rango');
      assert.equal(v.you.id, YOU);
      assert.equal(v.you.arcana.length, 3);
    }
    ctl.destroy();
  });
}

test('offline: la regla de cartas de los rivales (reveal) llega a la config del motor, con valor por defecto según modo', () => {
  const cfg = (mode, reveal) => createOfflineController({ mode, engine: fakeEngine(), reveal, rng: lcg(3), timers: clock().timers, now: () => 0, botCount: 2, onView: () => {} }).state.config;
  assert.equal(cfg('blackjack').reveal, 'all');
  assert.equal(cfg('holdem').reveal, 'none');
  assert.equal(cfg('blackjack', 'none').reveal, 'none');
  assert.equal(cfg('holdem', 'one').reveal, 'one');
  assert.equal(cfg('holdem', 'rara').reveal, 'none');
  assert.equal(CONFIG.holdem.reveal, undefined, 'CONFIG base no se muta');
});
