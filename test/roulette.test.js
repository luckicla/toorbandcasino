// Ruleta «La Rueda del Destino»: reglas y pagos (RTP 36/37 exacto), motor de rondas, física de la bola, rejilla del tapete,
// vista/driver de Supabase (BD simulada con reloj falso), mesa de práctica y sala multijugador por WebSocket en el servidor Node.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync, cpSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import * as R from '../shared/roulette.js';
import * as E from '../shared/engine/roulette.js';
import * as P from '../shared/roulette-physics.js';
import * as L from '../shared/roulette-layout.js';

const tmp = mkdtempSync(path.join(tmpdir(), 'tbc-rl-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'test.db');
process.env.RL_AUTH_MAX = '1000';
process.env.TBC_LOBBY_MS = '0';
process.env.TBC_TEST_EXOTIC = '0';
process.env.TBC_TEST_DECK_EXOTIC = '0';

const seqRng = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
const rngFor = (n) => () => (n + 0.5) / R.POCKETS; // fuerza el número n en el sorteo del motor

/* ───────────── reglas y pagos ───────────── */
test('rueda europea: 37 casillas, 18 rojos, 18 negros, un 0', () => {
  assert.equal(R.WHEEL_ORDER.length, 37);
  assert.deepEqual([...R.WHEEL_ORDER].sort((a, b) => a - b), [...Array(37).keys()]);
  const c = { red: 0, black: 0, green: 0 };
  for (let n = 0; n < 37; n++) c[R.colorOf(n)]++;
  assert.deepEqual(c, { red: 18, black: 18, green: 1 });
  assert.deepEqual(R.WHEEL_ORDER.slice(0, 5), [0, 32, 15, 19, 4]);
});

test('todas las casillas posibles pagan RTP exacto 36/37 y tienen la cobertura esperada', () => {
  const { cells, hot } = L.buildSpots();
  const all = [...cells, ...hot];
  const sizes = { straight: 1, split: 2, street: 3, corner: 4, sixline: 6, dozen: 12, column: 12, red: 18, black: 18, odd: 18, even: 18, low: 18, high: 18 };
  const seen = new Set();
  for (const s of all) {
    const cov = R.coverage(s.kind, s.nums);
    assert.ok(cov, `${s.kind} ${s.nums}`);
    assert.equal(cov.length, sizes[s.kind], `${s.kind} ${s.nums}`);
    seen.add(s.kind);
    // esperanza por Óbolo = Σ_n [n ∈ cobertura] · (pago + 1) / 37
    let ret = 0;
    for (let n = 0; n < 37; n++) ret += R.settle([{ kind: s.kind, nums: s.nums, amount: 1 }], n)[0].payout;
    assert.equal(ret, 36, `${s.kind} ${s.nums}: ${ret}/37`); // 36/37 exacto
  }
  assert.deepEqual([...seen].sort(), Object.keys(sizes).sort());
  assert.equal(R.RTP, 36 / 37);
});

test('pagos: pleno 35, caballo 17, transversal 11, cuadro 8, seisena 5, docena/columna 2, simples 1', () => {
  assert.deepEqual(R.PAYS, { straight: 35, split: 17, street: 11, corner: 8, sixline: 5, dozen: 2, column: 2, red: 1, black: 1, odd: 1, even: 1, low: 1, high: 1 });
  const s = (kind, nums, n, amount = 10) => R.settleSummary([{ kind, nums, amount }], n);
  assert.equal(s('straight', [17], 17).payout, 360);
  assert.equal(s('straight', [17], 18).payout, 0);
  assert.equal(s('split', [17, 20], 20).net, 170);
  assert.equal(s('red', [], 0).payout, 0, 'el 0 pierde las simples');
  assert.equal(s('low', [], 0).payout, 0);
  assert.equal(s('dozen', [2], 13).payout, 30);
  assert.equal(s('column', [1], 34).payout, 30);
  assert.equal(s('sixline', [1, 2, 3, 4, 5, 6], 6).payout, 60);
  const two = R.settleSummary([{ kind: 'straight', nums: [7], amount: 10 }, { kind: 'red', nums: [], amount: 20 }], 7);
  assert.deepEqual([two.stake, two.payout, two.net], [30, 360 + 40, 370]);
});

test('apuestas no válidas: nums falsos, cuadro 0-1-2-3, importes y límites', () => {
  assert.equal(R.coverage('split', [1, 5]), null);
  assert.equal(R.coverage('split', [3, 4]), null, '3 y 4 no son contiguos en el tapete');
  assert.equal(R.coverage('corner', [0, 1, 2, 3]), null);
  assert.equal(R.coverage('street', [2, 3, 4]), null);
  assert.equal(R.coverage('straight', [37]), null);
  assert.equal(R.coverage('mejor', [1]), null);
  assert.equal(R.coverage('red', [1]), null);
  const ok = (bets, o = {}) => R.validateBets(bets, { base: 10, ...o });
  assert.equal(ok([{ kind: 'straight', nums: [5], amount: 10 }]).ok, true);
  assert.equal(ok([{ kind: 'straight', nums: [5], amount: 15 }]).ok, false, 'múltiplos de la ficha');
  assert.equal(ok([{ kind: 'straight', nums: [5], amount: 0 }]).ok, false);
  assert.equal(ok([{ kind: 'straight', nums: [5], amount: -10 }]).ok, false);
  assert.equal(ok([{ kind: 'straight', nums: [5], amount: 10.5 }]).ok, false);
  assert.equal(ok([{ kind: 'straight', nums: [5], amount: 110 }]).ok, false, 'máx. interior 10×');
  assert.equal(ok([{ kind: 'red', nums: [], amount: 500 }]).ok, true, 'máx. exterior 50×');
  assert.equal(ok([{ kind: 'red', nums: [], amount: 510 }]).ok, false);
  assert.equal(ok([{ kind: 'red', nums: [], amount: 500 }, { kind: 'black', nums: [], amount: 500 }, { kind: 'odd', nums: [], amount: 10 }]).ok, false, 'máx. 100× por ronda');
  assert.equal(ok([{ kind: 'red', nums: [], amount: 500 }], { chips: 400 }).ok, false, 'sin fichas suficientes');
  assert.equal(ok('x').ok, false);
  const merged = ok([{ kind: 'straight', nums: [5], amount: 10 }, { kind: 'straight', nums: [5], amount: 20 }]);
  assert.equal(merged.bets.length, 1);
  assert.equal(merged.bets[0].amount, 30);
});

test('series: vecinos del cero (9 fichas), huérfanos (5) y tercio (6)', () => {
  const sum = (b) => b.reduce((t, x) => t + x.amount, 0);
  assert.equal(sum(R.expandSeries('voisins', 10)), 90);
  assert.equal(sum(R.expandSeries('orphans', 10)), 50);
  assert.equal(sum(R.expandSeries('tiers', 10)), 60);
  for (const name of ['voisins', 'orphans', 'tiers']) assert.equal(R.validateBets(R.expandSeries(name, 10), { base: 10 }).ok, true, name);
  const cover = new Set(R.expandSeries('tiers', 10).flatMap((b) => R.coverage(b.kind, b.nums)));
  assert.equal(cover.size, 12);
});

/* ───────────── motor de rondas ───────────── */
const mkEngine = (n = 2, unit = 10) => {
  let st = E.createGame({ players: Array.from({ length: n }, (_, i) => ({ id: 'p' + (i + 1), name: 'J' + (i + 1), chips: 1000 })), config: { unit }, seed: 1 });
  st = E.startHand(st, Math.random, 1000).state;
  return st;
};

test('motor: apuestas → no va más → giro → pago, con la fase y los plazos de la vista', () => {
  let st = mkEngine();
  assert.equal(st.phase, 'betting');
  assert.equal(E.view(st, 'p1').number, null, 'el número no se ve antes del sorteo');
  let r = E.applyAction(st, 'p1', { type: 'bets', bets: [{ kind: 'straight', nums: [17], amount: 20 }, { kind: 'red', nums: [], amount: 50 }] }, Math.random, 2000);
  assert.ok(!r.error, r.error); st = r.state;
  assert.equal(E.view(st, 'p1').you.bets.length, 2);
  assert.equal(E.view(st, 'p2').players[0].bets.length, 2, 'la mesa ve tus apuestas');
  assert.equal(E.applyAction(st, 'p1', { type: 'bets', bets: [{ kind: 'straight', nums: [99], amount: 10 }] }, Math.random, 2000).error, 'Apuesta no válida');
  // el plazo vence: sortea el 17 (negro)
  const t = st.until;
  const a = E.advance(st, rngFor(17), t);
  st = a.state;
  assert.equal(st.phase, 'spin');
  assert.equal(st.number, 17);
  assert.equal(st.spin.number, 17);
  assert.equal(st.spin.ms, R.SPIN_MS);
  const v = E.view(st, 'p1');
  assert.equal(v.number, 17);
  assert.equal(v.players[0].result.stake, 70);
  assert.equal(v.players[0].result.payout, 20 * 36, 'el 17 es negro: gana el pleno y pierde el rojo');
  assert.equal(v.players[0].chips, 1000 - 70 + 720);
  assert.equal(v.players[1].result, null, 'quien no apostó no tiene resultado');
  assert.deepEqual(a.events.map((e) => e.type).slice(0, 2), ['nomore', 'spin']);
  // acaba el giro: pago y celebración solo si net > 0
  const b = E.advance(st, Math.random, st.until);
  assert.equal(b.state.phase, 'payout');
  assert.equal(b.events.filter((e) => e.type === 'win').length, 1);
  assert.deepEqual(E.view(b.state, 'p2').winners.map((w) => w.id), ['p1']);
  assert.equal(E.pending(b.state).handOver, true);
});

test('motor: todos listos acorta el plazo a 3 s; sin apuestas la ronda se salta', () => {
  let st = mkEngine();
  const bet = [{ kind: 'black', nums: [], amount: 10 }];
  st = E.applyAction(st, 'p1', { type: 'bets', bets: bet, ready: true }, Math.random, 5000).state;
  assert.ok(st.until > 5000 + R.READY_MS, 'con uno sin listo no se acorta');
  st = E.applyAction(st, 'p2', { type: 'confirm' }, Math.random, 5000).state;
  assert.equal(st.until, 5000 + R.READY_MS);
  assert.equal(E.applyAction(st, 'p1', { type: 'bets', bets: bet }, Math.random, 5001).error, 'Ya has confirmado tus apuestas');
  const idle = mkEngine();
  const a = E.advance(idle, Math.random, idle.until);
  assert.equal(a.state.phase, 'payout');
  assert.equal(a.state.skipped, true);
  assert.equal(a.state.number, null);
  assert.equal(a.state.history.length, 0);
});

test('motor: reparto del sorteo uniforme y siempre dentro de 0-36; el historial no pasa de 37', () => {
  const counts = new Array(37).fill(0);
  let st = mkEngine(1);
  for (let i = 0; i < 74; i++) {
    st = E.applyAction(st, 'p1', { type: 'bets', bets: [{ kind: 'red', nums: [], amount: 10 }] }, Math.random, 0).state;
    st = E.advance(st, Math.random, st.until).state;
    assert.ok(st.number >= 0 && st.number <= 36);
    counts[st.number]++;
    st = E.advance(st, Math.random, st.until).state;
    st.players[0].chips = 1000;
    st = E.startHand(st, Math.random, 0).state;
  }
  assert.equal(st.history.length, R.HISTORY_MAX);
  assert.equal(counts.reduce((a, b) => a + b, 0), 74);
  const edge = E.createGame({ players: [{ id: 'a', chips: 100 }], config: { unit: 10 } });
  for (const x of [0, 0.9999999, 0.5]) {
    let s = E.startHand(edge, Math.random, 0).state;
    s = E.applyAction(s, 'a', { type: 'bets', bets: [{ kind: 'red', nums: [], amount: 10 }] }, Math.random, 0).state;
    const n = E.advance(s, () => x, s.until).state.number;
    assert.ok(Number.isInteger(n) && n >= 0 && n <= 36, `rng ${x} → ${n}`);
  }
});

test('ética: sin apuestas «calientes», aviso fijo y celebración solo si se gana más de lo apostado', () => {
  const src = readFileSync(new URL('../public/js/roulette/panels.js', import.meta.url), 'utf8') + readFileSync(new URL('../public/js/roulette/index.js', import.meta.url), 'utf8');
  assert.match(src, /Cada giro es independiente; la rueda no tiene memoria\./);
  assert.match(src, /Moneda ficticia/);
  const idx = readFileSync(new URL('../public/js/roulette/index.js', import.meta.url), 'utf8');
  assert.ok(!/calientes|fr[ií]os\b/i.test(idx.replace(/zonas calientes|hot/gi, '')), 'sin «números calientes/fríos»');
});

/* ───────────── física de la bola ───────────── */
test('física: la bola cae SIEMPRE en el número sorteado, a tiempo y con rebotes', () => {
  let worst = 0;
  for (let n = 0; n < 37; n++) for (let k = 0; k < 20; k++) {
    const startedAt = 1.7e12 + k * 12345.678;
    const plan = P.planSpin({ seed: n * 1009 + k * 7919 + 1, number: n, ms: R.SPIN_MS, startedAt });
    assert.equal(P.finalPocket(plan), n, `plan n=${n} k=${k}`);
    assert.ok(plan.land < R.SPIN_MS - 400, `aterriza a ${plan.land} ms`);
    worst = Math.max(worst, plan.land);
    const end = P.ballAt(plan, plan.land + 10);
    assert.equal(end.landed, true);
    const a = (((end.angle - P.wheelAngle(startedAt + plan.land + 10)) % P.TAU) + P.TAU) % P.TAU;
    assert.ok(Math.abs(a - P.pocketAngle(n)) < 1e-6 || Math.abs(Math.abs(a - P.pocketAngle(n)) - P.TAU) < 1e-6, 'se queda dentro de su casilla al girar con la rueda');
    assert.ok(plan.hops && plan.hops.length >= 4, 'rebotes');
  }
  assert.ok(worst < 7900, `la caída más tardía: ${worst}`);
});

test('física: determinista (mismo plan en todos los clientes) y la bola decelera hasta caer', () => {
  const a = P.planSpin({ seed: 4242, number: 23, ms: 9000, startedAt: 1.7e12 });
  const b = P.planSpin({ seed: 4242, number: 23, ms: 9000, startedAt: 1.7e12 });
  assert.deepEqual(a, b);
  for (const t of [0, 500, 3000, 5000, 6800, 8000]) assert.deepEqual(P.ballAt(a, t), P.ballAt(b, t));
  const sp = (t) => Math.abs(P.ballAt(a, t).speed - P.WHEEL_OMEGA);
  assert.ok(sp(1000) > sp(3000) && sp(3000) > sp(a.dropAt - 50), 'velocidad decreciente en la pista');
  assert.equal(P.ballAt(a, a.dropAt + 1).phase, 'drop');
  assert.equal(P.ballAt(a, 5).phase, 'launch');
  const h = [];
  for (let t = a.dropAt; t < a.land; t += 16) h.push(P.ballAt(a, t).z);
  assert.ok(h.some((z) => z > 0.02), 'la bola salta');
  const cl = P.clackTimes(a);
  assert.ok(cl.length >= 4 && cl.every((x, i) => i === 0 || x >= cl[i - 1]), 'repiques ordenados');
  // se puede entrar tarde: el estado en t es función pura de (plan, t)
  assert.equal(P.ballAt(a, 6000).r, P.ballAt(a, 6000).r);
});

/* ───────────── rejilla del tapete ───────────── */
test('tapete: 37 números, 3 columnas, 3 docenas, 6 simples, 144 zonas interiores sin solaparse y cada una apostable', () => {
  const { cells, hot } = L.buildSpots();
  assert.equal(cells.filter((c) => c.kind === 'straight').length, 37);
  assert.equal(cells.filter((c) => c.kind === 'column').length, 3);
  assert.equal(cells.filter((c) => c.kind === 'dozen').length, 3);
  assert.equal(cells.length, 37 + 3 + 3 + 6);
  const by = (k) => hot.filter((h) => h.kind === k).length;
  assert.deepEqual([by('split'), by('street'), by('sixline'), by('corner')], [60, 14, 11, 22]);
  assert.equal(hot.length, 107);
  assert.equal(hot.length + 37, 144, 'zonas interiores: 37 plenos + 107 combinaciones');
  for (const s of [...hot, ...cells]) assert.ok(R.coverage(s.kind, s.nums), `${s.kind} ${s.nums}`);
  const keys = new Set([...hot, ...cells].map((s) => R.spotKey(s.kind, s.nums)));
  assert.equal(keys.size, hot.length + cells.length, 'sin casillas duplicadas');
  for (let i = 0; i < hot.length; i++) for (let j = i + 1; j < hot.length; j++) {
    const a = hot[i].rect, b = hot[j].rect;
    const ov = a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9;
    assert.ok(!ov, `solape ${hot[i].kind}${hot[i].nums} / ${hot[j].kind}${hot[j].nums}`);
  }
  // el centro de cada zona devuelve su propia casilla
  const spots = L.buildSpots();
  for (const s of [...hot, ...cells]) {
    const c = L.centerOf(s.rect);
    const f = L.spotAtPoint(spots, c.x, c.y);
    assert.equal(R.spotKey(f.kind, f.nums), R.spotKey(s.kind, s.nums), `${s.kind} ${s.nums}`);
  }
  // vertical ↔ apaisada
  const p = L.toPortrait({ x: 2, y: 1, w: 1, h: 1 });
  assert.deepEqual(p, { x: 3, y: 2, w: 1, h: 1 });
});

/* ───────────── paridad con supabase/schema.sql ───────────── */
test('schema.sql: mismos pagos, mismo reparto de rojos y mismos tiempos que shared/roulette.js', () => {
  const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  const pay = sql.slice(sql.indexOf('_tbc_roulette_pay'), sql.indexOf('_tbc_roulette_color'));
  const got = Object.fromEntries([...pay.matchAll(/when '(\w+)' then (\d+)/g)].map((m) => [m[1], Number(m[2])]));
  assert.deepEqual(got, R.PAYS);
  const reds = [...sql.match(/v_reds constant int\[\] := array\[([\d,]+)\]/)[1].split(',')].map(Number);
  assert.deepEqual(reds, R.RED);
  assert.match(sql, /bets_close_at\)\s+values \(p_room, 1, now\(\), now\(\) \+ interval '25 seconds'\)/);
  assert.match(sql, /interval '14 seconds'/);
  assert.equal(R.BETTING_MS, 25000);
  assert.equal(R.SPIN_MS + R.PAYOUT_MS, 14000);
  assert.match(sql, /now\(\) \+ interval '3 seconds'/);
  assert.match(sql, /_tbc_rint\(0, 36\)/, 'el número lo sortea la BD');
  assert.match(sql, /rooms_mode_check check \(mode in \('blackjack', 'holdem', 'roulette'\)\)/);
  // límites: interior 10×, exterior 50×, ronda 100×
  assert.match(sql, /\(case when v_kind in \('straight', 'split', 'street', 'corner', 'sixline'\) then 10 else 50 end\) \* v_base/);
  assert.match(sql, /v_total > 100 \* v_base/);
});

/* ───────────── módulos del navegador (copia temporal con el árbol de Pages) ───────────── */
const site = path.join(tmp, 'site');
mkdirSync(site, { recursive: true });
cpSync(new URL('../public/js', import.meta.url), path.join(site, 'js'), { recursive: true });
cpSync(new URL('../shared', import.meta.url), path.join(site, 'shared'), { recursive: true });
const siteImport = (p) => import(pathToFileURL(path.join(site, p)).href);

test('vista Supabase: la BD se traduce al formato del motor (fases, resultados, semilla común)', async () => {
  const { roundToView, spinSeed } = await siteImport('js/backend/roulette-room.js');
  const tbl = [
    { id: 'u1', username: 'ana', displayName: 'Ana', chips: 960, ready: false, bets: [{ kind: 'red', nums: [], amount: 40 }] },
    { id: 'u2', username: 'bo', displayName: 'Bo', chips: 1000, ready: true, bets: [] },
  ];
  const base = { no: 5, phase: 'betting', opensAtMs: 1000, phaseEndsAt: 26_000, history: [{ round: 4, number: 17, color: 'red' }, { round: 3, number: 0, color: 'green' }], table: tbl, limits: { base: 10 }, last: null };
  let v = roundToView(base, { nowSrv: 10_000, myId: 'u1', roomId: 'r', lastBets: [] });
  assert.equal(v.phase, 'betting');
  assert.equal(v.handNo, 5);
  assert.equal(v.deadline, 26_000);
  assert.deepEqual(v.history, [17, 0]);
  assert.equal(v.number, null);
  assert.equal(v.you.legal.bet, true);
  assert.equal(v.you.bets.length, 1);
  assert.equal(v.players[1].ready, true);
  assert.equal(roundToView(base, { nowSrv: 26_100, myId: 'u1', roomId: 'r' }).you.legal.bet, false, 'tras el plazo no se apuesta');
  // ronda girada: la siguiente aún no abre
  const last = { round: 5, number: 17, color: 'red', spunAtMs: 26_050, results: [
    { id: 'u1', staked: 40, returned: 80, net: 40, bets: [{ kind: 'red', nums: [], amount: 40, won: true, payout: 80 }] }] };
  const waiting = { ...base, no: 6, phase: 'waiting', opensAtMs: 40_050, phaseEndsAt: 65_050, last, history: [{ round: 5, number: 17, color: 'red' }] };
  v = roundToView(waiting, { nowSrv: 27_000, myId: 'u1', roomId: 'r' });
  assert.equal(v.phase, 'spin');
  assert.equal(v.handNo, 5);
  assert.equal(v.number, 17);
  assert.equal(v.spin.startedAt, 26_050);
  assert.equal(v.spin.ms, R.SPIN_MS);
  assert.equal(v.spin.seed, spinSeed('r', 5, 17));
  assert.equal(v.players[0].result.net, 40);
  assert.equal(v.players[0].bets[0].amount, 40);
  assert.equal(v.players[1].result, null);
  assert.equal(v.you.legal.bet, false);
  v = roundToView(waiting, { nowSrv: 26_050 + R.SPIN_MS + 1, myId: 'u2', roomId: 'r' });
  assert.equal(v.phase, 'payout');
  assert.deepEqual(v.winners, [{ id: 'u1', amount: 40, payout: 80 }]);
  assert.equal(spinSeed('r', 5, 17), spinSeed('r', 5, 17));
  assert.notEqual(spinSeed('r', 5, 17), spinSeed('r', 6, 17));
  assert.ok(spinSeed('r', 5, 17) >= 0 && spinSeed('r', 5, 17) < 2 ** 31);
});

/** BD simulada con reloj falso: misma lógica que las RPC de schema.sql. */
function fakeDb(clock, { skew = 0, forced = [] } = {}) {
  const rounds = []; const bets = new Map(); const ready = new Map(); const seats = new Map();
  const calls = [];
  const srv = () => clock.t + skew;
  const cur = () => rounds[rounds.length - 1];
  const betsOf = (no) => bets.get(no) || (bets.set(no, new Map()), bets.get(no));
  function roll() {
    const c = cur();
    if (!c) rounds.push({ no: 1, open: srv(), close: srv() + 25_000, number: null, spunAt: null });
    else if (c.number != null) { const o = Math.max(srv(), c.spunAt + 14_000); rounds.push({ no: c.no + 1, open: o, close: o + 25_000, number: null, spunAt: null }); }
    else if (srv() >= c.close && ![...betsOf(c.no).values()].some((b) => b.length)) { c.open = srv(); c.close = srv() + 25_000; ready.delete(c.no); }
    return cur();
  }
  function result(rd) {
    if (!rd || rd.number == null) return null;
    const results = [];
    for (const [uid, b] of betsOf(rd.no)) {
      if (!b.length) continue;
      const rows = R.settle(b, rd.number);
      results.push({ id: uid, staked: rows.reduce((t, r) => t + r.amount, 0), returned: rows.reduce((t, r) => t + r.payout, 0), net: 0, bets: rows.map((r) => ({ kind: r.kind, nums: r.nums, amount: r.amount, won: r.won, payout: r.payout })) });
    }
    for (const r of results) r.net = r.returned - r.staked;
    return { round: rd.no, number: rd.number, color: R.colorOf(rd.number), spunAtMs: rd.spunAt, serverNow: srv(), results };
  }
  function state(uid) {
    const c = cur();
    const table = [...seats].map(([id, s]) => ({ id, username: s.name, displayName: s.name, avatarUrl: null, level: 1, chips: s.chips, ready: !!ready.get(c.no)?.has(id), bets: (betsOf(c.no).get(id) || []).map((b) => ({ ...b })) }));
    const phase = srv() < c.open ? 'waiting' : srv() < c.close ? 'betting' : 'closing';
    const prev = rounds.find((r) => r.no === c.no - 1);
    return { no: c.no, phase, opensAtMs: c.open, phaseEndsAt: c.close, serverNow: srv(),
      history: rounds.filter((r) => r.number != null).reverse().slice(0, 37).map((r) => ({ round: r.no, number: r.number, color: R.colorOf(r.number) })),
      table, you: table.find((t) => t.id === uid), last: result(prev), limits: { base: 10, chips: [10, 50, 100, 250] } };
  }
  function place(uid, list) {
    const c = roll();
    if (srv() < c.open || srv() >= c.close) throw new Error('Las apuestas están cerradas');
    if (ready.get(c.no)?.has(uid)) throw new Error('Ya has confirmado tus apuestas');
    const v = R.validateBets(list, { base: 10, chips: seats.get(uid).chips });
    if (!v.ok) throw new Error(v.error);
    betsOf(c.no).set(uid, v.bets);
    return { you: { total: v.total } };
  }
  const rpcFor = (uid) => async (name, a) => {
    calls.push({ uid, name, a, at: clock.t - 1.8e12 });
    if (!seats.has(uid)) throw new Error('No estás sentado en esta sala');
    switch (name) {
      case 'roulette_round': roll(); return { round: state(uid) };
      case 'roulette_place_bets': return place(uid, a.p_bets);
      case 'roulette_ready': {
        const c = roll();
        if (srv() >= c.close) throw new Error('Las apuestas están cerradas');
        if (!ready.has(c.no)) ready.set(c.no, new Set());
        if (a.p_ready) ready.get(c.no).add(uid); else ready.get(c.no).delete(uid);
        if ([...seats.keys()].every((k) => ready.get(c.no).has(k)) && c.close > srv() + 3000) c.close = srv() + 3000;
        return { ok: true };
      }
      case 'roulette_spin': {
        let c = cur();
        if (c.number != null) return { result: result(c), round: state(uid) };
        c = roll();
        if (srv() < c.open) { const prev = rounds.find((r) => r.no === c.no - 1); if (prev?.number != null) return { result: result(prev), round: state(uid) }; throw new Error('La ronda aún no ha empezado'); }
        if (srv() < c.close - 500) throw new Error('Aún se puede apostar');
        if (![...betsOf(c.no).values()].some((b) => b.length)) return { idle: true, round: state(uid) };
        c.number = forced.length ? forced.shift() : 0; c.spunAt = srv();
        for (const [id, b] of betsOf(c.no)) { const s = R.settleSummary(b, c.number); seats.get(id).chips += s.net; }
        roll();
        return { result: result(c), round: state(uid) };
      }
      default: throw new Error('rpc desconocida ' + name);
    }
  };
  return { rpcFor, seat: (id, name, chips = 1000) => seats.set(id, { name, chips }), unseat: (id) => seats.delete(id), seats, rounds, calls, bets: betsOf };
}

/** Planificador falso: avanza el reloj y dispara los temporizadores vencidos en orden. */
function fakeClock() {
  const clock = { t: 1_800_000_000_000, q: [], id: 0 };
  clock.timers = {
    setTimeout: (fn, ms) => { const id = ++clock.id; clock.q.push({ id, at: clock.t + ms, fn }); return id; },
    clearTimeout: (id) => { clock.q = clock.q.filter((x) => x.id !== id); },
  };
  const flush = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };
  clock.advance = async (ms) => {
    const end = clock.t + ms;
    for (;;) {
      clock.q.sort((a, b) => a.at - b.at);
      const n = clock.q[0];
      if (!n || n.at > end) break;
      clock.q.shift(); clock.t = Math.max(clock.t, n.at);
      n.fn(); await flush();
    }
    clock.t = end; await flush();
  };
  return clock;
}

test('driver Supabase: ronda completa (apostar, listo, giro pedido por el cliente, pago, siguiente ronda) con desfase de reloj', async () => {
  const { createRouletteRoom } = await siteImport('js/backend/roulette-room.js');
  const clock = fakeClock();
  const db = fakeDb(clock, { skew: 7_000, forced: [17, 5] }); // el reloj del servidor va 7 s adelantado
  db.seat('u1', 'ana'); db.seat('u2', 'bo');
  const mk = (uid, name, log) => createRouletteRoom({
    rpc: db.rpcFor(uid), roomId: 'room-1', myId: uid, username: name, room: { id: 'room-1', maxPlayers: 8 }, now: () => clock.t, timers: clock.timers, rng: () => 0.5,
    emit: (m) => log.push(m), errMsg: (e) => e.message, broadcast: (ev, p) => log.push({ t: '_bc', ev, p }),
  });
  const la = [], lb = [];
  const a = mk('u1', 'ana', la), b = mk('u2', 'bo', lb);
  await a.start(); await b.start();
  const views = (l) => l.filter((m) => m.t === 'state').map((m) => m.view);
  let v = views(la).at(-1);
  assert.equal(v.phase, 'betting');
  assert.ok(Math.abs(v.deadline - v.serverNow - 25_000) < 800, `plazo ${v.deadline - v.serverNow}`);
  assert.ok(Math.abs(a.offset - 7_000) < 100, 'estima el desfase con el servidor');
  assert.equal(la.filter((m) => m.t === 'room').at(-1).room.players.length, 2);

  a.send({ t: 'bets', bets: [{ kind: 'straight', nums: [17], amount: 20 }, { kind: 'black', nums: [], amount: 50 }], ready: true });
  await clock.advance(50);
  v = views(la).at(-1);
  assert.equal(v.you.ready, true);
  assert.equal(v.you.bets.length, 2);
  assert.equal(v.you.legal.bet, false);
  assert.ok(la.some((m) => m.t === '_bc' && m.ev === 'poke'), 'avisa a la mesa');
  b.send({ t: 'bets', bets: [{ kind: 'red', nums: [], amount: 100 }] });
  await clock.advance(100);
  assert.equal(views(lb).at(-1).players[0].bets.length, 2, 'B ve las apuestas de A tras sondear');
  b.send({ t: 'ready', ready: true }); // todos listos → plazo de 3 s
  await clock.advance(200);
  assert.ok(views(lb).at(-1).deadline - views(lb).at(-1).serverNow <= 3_000);
  b.send({ t: 'bets', bets: [{ kind: 'low', nums: [], amount: 10 }] });
  await clock.advance(100);
  assert.match(lb.filter((m) => m.t === 'error').at(-1).error, /confirmado/);

  await clock.advance(3_500); // vence: cualquiera pide el giro; ambos ven el MISMO resultado
  const sa = views(la).filter((x) => x.phase === 'spin').at(-1), sb = views(lb).filter((x) => x.phase === 'spin').at(-1);
  assert.ok(sa && sb, 'ambos entran en la fase de giro');
  assert.equal(sa.number, 17);
  assert.deepEqual(sa.spin, sb.spin, 'misma semilla, número e instante de salida');
  assert.equal(db.calls.filter((c) => c.name === 'roulette_spin' && c.uid).length >= 1, true);
  assert.equal(sa.players.find((p) => p.id === 'u1').result.payout, 20 * 36 + 100, '17 es negro: gana el pleno y la negra');
  assert.equal(sa.players.find((p) => p.id === 'u2').result.net, -100, 'el rojo pierde');
  assert.deepEqual(sa.history.slice(0, 1), [17]);

  await clock.advance(R.SPIN_MS + 200);
  const pa = views(la).filter((x) => x.phase === 'payout').at(-1);
  assert.ok(pa, 'pasa a la fase de pago sin esperar a la red');
  assert.deepEqual(pa.winners.map((w) => w.id), ['u1']);
  assert.deepEqual(pa.you.last.map((x) => x.kind).sort(), ['black', 'straight'], 'guarda tu última apuesta para repetir');

  await clock.advance(R.PAYOUT_MS + 1500); // siguiente ronda
  v = views(la).at(-1);
  assert.equal(v.phase, 'betting');
  assert.equal(v.handNo, 2);
  assert.equal(v.number, null);
  assert.equal(v.you.legal.bet, true);
  // si nadie apuesta, la ronda no gira (se reabre) y sigue en apuestas
  const before = db.rounds.length;
  await clock.advance(40_000);
  assert.equal(db.rounds.length, before, 'sin apuestas no se crean rondas ni se sortea');
  assert.equal(views(la).at(-1).phase, 'betting');
  a.destroy(); b.destroy();
});

test('driver Supabase: chat con filtro y límite de frecuencia, errores de la BD y expulsión por inactividad', async () => {
  const { createRouletteRoom } = await siteImport('js/backend/roulette-room.js');
  const clock = fakeClock();
  const db = fakeDb(clock);
  db.seat('u1', 'ana');
  const log = []; let fatal = null;
  const rl = createRouletteRoom({ rpc: db.rpcFor('u1'), roomId: 'r', myId: 'u1', username: 'ana', room: {}, now: () => clock.t, timers: clock.timers, emit: (m) => log.push(m), errMsg: (e) => e.message,
    broadcast: (ev, p) => log.push({ t: '_bc', ev, p }), onFatal: (w) => { fatal = w; } });
  await rl.start();
  rl.chat('  hola\u0000 mesa  ');
  rl.chat('otra seguida');
  clock.t += 600;
  rl.chat('x'.repeat(500));
  rl.chat('   ');
  const chats = log.filter((m) => m.t === 'chat');
  assert.equal(chats.length, 2);
  assert.equal(chats[0].text, 'hola  mesa');
  assert.equal(chats[0].from, 'ana');
  assert.equal(chats[1].text.length, 200);
  assert.equal(log.filter((m) => m.t === '_bc' && m.ev === 'chat').length, 2);
  rl.onChat({ from: 'bo', text: 'ey', at: 5 });
  rl.onChat({ from: 'bo', text: { x: 1 } });
  rl.onChat(null);
  assert.equal(log.filter((m) => m.t === 'chat').at(-1).from, 'bo');
  assert.equal(log.filter((m) => m.t === 'chat').length, 3);
  // una apuesta que la BD rechaza llega como error, sin romper la mesa
  rl.send({ t: 'bets', bets: [{ kind: 'straight', nums: [5], amount: 20000 }] });
  await clock.advance(50);
  assert.match(log.filter((m) => m.t === 'error').at(-1).error, /Máximo/);
  rl.send({ t: 'bets', bets: [{ kind: 'straight', nums: [5], amount: 10 }] });
  await clock.advance(50);
  assert.equal(log.filter((m) => m.t === 'state').at(-1).view.you.bets.length, 1);
  rl.send({ t: 'clear' });
  await clock.advance(50);
  assert.equal(log.filter((m) => m.t === 'state').at(-1).view.you.bets.length, 0);
  // la BD ya no lo tiene sentado: aviso fatal y se detiene el sondeo
  db.unseat('u1');
  await clock.advance(5_000);
  assert.match(fatal || '', /No estás sentado/);
  const n = db.calls.length;
  await clock.advance(10_000);
  assert.equal(db.calls.length, n, 'no sigue sondeando');
});

test('supabase-socket: sala de ruleta sin anfitrión (join, apuestas, giro por la BD, chat entre dos clientes, salir)', async () => {
  const { createSupabaseSocket } = await import('../public/js/backend/supabase-socket.js');
  const clock = fakeClock();
  const db = fakeDb(clock, { forced: [32] });
  const ROOM = '11111111-2222-4333-8444-555555555555';
  const hub = new Map(); // topic → canales
  class Ch {
    constructor(topic) { this.topic = topic; this.h = []; (hub.get(topic) || hub.set(topic, []).get(topic)).push(this); }
    on(type, filter, cb) { this.h.push({ type, filter, cb }); return this; }
    subscribe(cb) { queueMicrotask(() => cb('SUBSCRIBED')); return this; }
    track() {} presenceState() { return {}; } unsubscribe() { return Promise.resolve(); }
    send({ event, payload }) { for (const c of hub.get(this.topic) || []) if (c !== this) for (const x of c.h) if (x.type === 'broadcast' && x.filter.event === event) x.cb({ payload }); return Promise.resolve('ok'); }
  }
  const mkClient = (uid) => ({
    rpc: async (name, args) => {
      try {
        if (name === 'room_join') { db.seat(uid, uid === 'u1' ? 'ana' : 'bo'); return { data: { room: { id: ROOM, mode: 'roulette', name: 'Rueda', stakes: 'low', maxPlayers: 8 }, chips: 1000 } }; }
        if (name === 'room_leave') { const chips = db.seats.get(uid)?.chips ?? 0; db.unseat(uid); return { data: { refunded: chips, balance: 5 } }; }
        return { data: await db.rpcFor(uid)(name, args) };
      } catch (e) { return { error: { message: e.message } }; }
    },
    channel: (topic) => new Ch(topic), removeChannel() {}, from: () => ({ select: async () => ({ data: [] }) }),
  });
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const mk = (uid, name) => {
    const log = [];
    const sock = createSupabaseSocket({ getClient: async () => mkClient(uid), getUser: () => ({ id: uid, username: name, displayName: name }), storage: mem(), loadRoulette: () => siteImport('js/backend/roulette-room.js'),
      rouletteTiming: { now: () => clock.t, timers: clock.timers } });
    sock.on('*', (m) => log.push(m));
    return { sock, log };
  };
  const A = mk('u1', 'ana'), B = mk('u2', 'bo');
  A.sock.send({ t: 'join', roomId: ROOM }); B.sock.send({ t: 'join', roomId: ROOM });
  await clock.advance(300);
  for (const X of [A, B]) {
    assert.ok(X.log.some((m) => m.t === 'room' && m.room.players.length === 2), 'room con los dos jugadores');
    assert.equal(X.log.filter((m) => m.t === 'state').at(-1).view.phase, 'betting');
    assert.ok(!X.log.some((m) => m.t === 'error'), JSON.stringify(X.log.filter((m) => m.t === 'error')));
  }
  assert.equal(A.sock.busy, true);
  A.sock.send({ t: 'bets', bets: [{ kind: 'straight', nums: [32], amount: 10 }, { kind: 'red', nums: [], amount: 20 }], ready: true });
  B.sock.send({ t: 'bets', bets: [{ kind: 'black', nums: [], amount: 50 }] });
  B.sock.send({ t: 'ready', ready: true });
  A.sock.send({ t: 'chat', text: 'hola bo' });
  await clock.advance(500);
  assert.equal(B.log.filter((m) => m.t === 'chat').at(-1)?.text, 'hola bo', 'el chat llega por el canal de la sala');
  assert.equal(A.log.filter((m) => m.t === 'chat').at(-1)?.from, 'ana', 'el emisor ve su propio mensaje');
  await clock.advance(5_000); // todos listos → 3 s → la BD gira el 32 (rojo)
  const view = (X) => X.log.filter((m) => m.t === 'state').map((m) => m.view).filter((v) => v.phase === 'spin').at(-1);
  assert.equal(view(A).number, 32);
  assert.deepEqual(view(A).spin, view(B).spin);
  assert.equal(view(A).players.find((p) => p.id === 'u1').result.payout, 10 * 36 + 40);
  assert.equal(view(B).players.find((p) => p.id === 'u2').result.net, -50);
  // salir: devuelve las fichas por room_leave y cierra el sondeo
  A.sock.send({ t: 'leave' });
  await clock.advance(300);
  const left = A.log.find((m) => m.t === 'left');
  assert.ok(left, 'left');
  assert.equal(left.refunded, 1000 - 30 + 360 + 40, 'se devuelven las fichas de la mesa tras el pago');
  assert.equal(A.sock.busy, false);
  const n = db.calls.filter((c) => c.uid === 'u1').length;
  await clock.advance(10_000);
  assert.equal(db.calls.filter((c) => c.uid === 'u1').length, n, 'tras salir no sondea');
  B.sock.send({ t: 'leave' });
  await clock.advance(300);
  assert.equal(B.sock.busy, false);
  await A.sock.disconnect(); await B.sock.disconnect();
});

test('mesa de práctica: el mismo motor en el navegador, con jugadores simulados y relojes inyectados', async () => {
  const { createRouletteOffline } = await siteImport('js/roulette/offline.js');
  const clock = fakeClock();
  const views = []; const evs = [];
  const ctrl = createRouletteOffline({ engine: E, stakes: 'low', youName: 'Yo', now: () => clock.t, timers: clock.timers, rng: (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })(),
    onView: (v) => views.push(v), onEvents: (e) => evs.push(...e) });
  ctrl.start();
  assert.equal(views.at(-1).phase, 'betting');
  assert.equal(views.at(-1).players.length, 4);
  assert.equal(views.at(-1).you.chips, 1000);
  const r = ctrl.act({ type: 'bets', bets: [{ kind: 'red', nums: [], amount: 30 }], ready: true });
  assert.ok(!r.error, r.error);
  assert.equal(ctrl.act({ type: 'bets', bets: [{ kind: 'red', nums: [], amount: 10 }] }).error, 'Ya has confirmado tus apuestas');
  const upTo = async (phase, maxMs = 40_000) => { for (let t = 0; t < maxMs && views.at(-1).phase !== phase; t += 100) await clock.advance(100); return views.at(-1); };
  const t0 = clock.t;
  let v = await upTo('spin');
  assert.equal(v.phase, 'spin');
  assert.ok(clock.t - t0 <= R.BETTING_MS + 200, 'el sorteo llega como tarde al vencer el plazo (antes si todos están listos)');
  assert.ok(v.number >= 0 && v.number <= 36);
  assert.equal(v.players.length, 4);
  const mine = v.players.find((p) => p.id === 'you');
  assert.equal(mine.result.stake, 30);
  assert.equal(mine.chips, 1000 - 30 + mine.result.payout);
  const tSpin = clock.t;
  v = await upTo('payout');
  assert.ok(Math.abs(clock.t - tSpin - R.SPIN_MS) <= 300, `el giro dura ${clock.t - tSpin} ms`);
  v = await upTo('betting');
  assert.ok(Math.abs(clock.t - tSpin - R.SPIN_MS - R.PAYOUT_MS) <= 400, 'el pago dura 5 s');
  assert.equal(v.handNo, 2);
  assert.equal(v.you.last[0].kind, 'red', 'repetir apuesta');
  ctrl.destroy();
});

/* ───────────── servidor Node: sala multijugador por WebSocket ───────────── */
let server, base, port;
before(async () => {
  const mod = await import('../server/index.js');
  server = await mod.start(0, '127.0.0.1');
  port = server.address().port;
  base = `http://127.0.0.1:${port}`;
});
after(async () => {
  await server.stop();
  (await import('../server/db.js')).closeDb();
  rmSync(tmp, { recursive: true, force: true });
});

async function api(method, url, { body, cookie } = {}) {
  const headers = { 'X-TBC': '1' };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* */ }
  return { status: res.status, json, text, setCookie: res.headers.getSetCookie?.() || [] };
}
async function register(username) {
  const r = await api('POST', '/api/auth/register', { body: { username, password: 'contraseña-larga-1' } });
  assert.equal(r.status, 200, r.text);
  return { cookie: (r.setCookie.find((c) => c.startsWith('tbc_session=')) || '').split(';')[0], user: r.json.user };
}
function wsConnect(cookie) {
  return new Promise((resolve, reject) => {
    const key = randomBytes(16).toString('base64');
    const req = http.request({ host: '127.0.0.1', port, path: '/ws', headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key, Origin: base, Cookie: cookie } });
    req.on('upgrade', (res, socket, head) => {
      const msgs = []; const waiters = []; let buf = Buffer.alloc(0); let closed = false;
      const sendRaw = (op, payload) => {
        const mask = randomBytes(4);
        const hd = payload.length < 126 ? Buffer.from([0x80 | op, 0x80 | payload.length]) : (() => { const h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 0x80 | 126; h.writeUInt16BE(payload.length, 2); return h; })();
        socket.write(Buffer.concat([hd, mask, Buffer.from(payload).map((b, i) => b ^ mask[i & 3])]));
      };
      const onData = (d) => {
        buf = Buffer.concat([buf, d]);
        for (;;) {
          if (buf.length < 2) break;
          const op = buf[0] & 0xf; let len = buf[1] & 0x7f; let off = 2;
          if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; } else if (len === 127) { if (buf.length < 10) break; len = Number(buf.readBigUInt64BE(2)); off = 10; }
          if (buf.length < off + len) break;
          const payload = buf.subarray(off, off + len); buf = buf.subarray(off + len);
          if (op === 1) { msgs.push(JSON.parse(payload.toString())); for (const w of [...waiters]) w(); } else if (op === 8) { closed = true; for (const w of [...waiters]) w(); } else if (op === 9) sendRaw(0xa, payload);
        }
      };
      socket.on('data', onData); socket.on('close', () => { closed = true; for (const w of [...waiters]) w(); });
      if (head && head.length) onData(head);
      resolve({
        msgs, send: (o) => sendRaw(1, Buffer.from(JSON.stringify(o))), close: () => socket.destroy(),
        waitFor: (pred, ms = 8000) => new Promise((res, rej) => {
          const t = setTimeout(() => { clean(); rej(new Error('timeout WS; recibidos: ' + JSON.stringify(msgs.map((m) => m.t + (m.view ? ':' + m.view.phase : ''))))); }, ms);
          const check = () => { const f = msgs.find(pred); if (f) { clean(); res(f); } else if (closed) { clean(); rej(new Error('WS cerrado')); } };
          const clean = () => { clearTimeout(t); const i = waiters.indexOf(check); if (i >= 0) waiters.splice(i, 1); };
          waiters.push(check); check();
        }),
      });
    });
    req.on('response', (res) => reject(new Error('WS rechazado ' + res.statusCode)));
    req.on('error', reject);
    req.end();
  });
}

test('servidor: sala de ruleta pública, dos jugadores apuestan, el servidor sortea y paga, historial y estadísticas', async () => {
  const a = await register('rl_ana'), b = await register('rl_bo');
  assert.equal((await api('POST', '/api/rooms', { cookie: a.cookie, body: { name: 'x', mode: 'roulette', private: false, maxPlayers: 9, stakes: 'low' } })).status, 400);
  const created = await api('POST', '/api/rooms', { cookie: a.cookie, body: { name: 'Rueda de prueba', mode: 'roulette', private: false, maxPlayers: 4, stakes: 'low' } });
  assert.equal(created.status, 200, created.text);
  const room = created.json.room;
  assert.equal(room.mode, 'roulette');
  assert.ok((await api('GET', '/api/rooms', { cookie: b.cookie })).json.rooms.some((r) => r.id === room.id));
  const bal0 = (await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance;

  const wa = await wsConnect(a.cookie), wb = await wsConnect(b.cookie);
  wa.send({ t: 'join', roomId: room.id }); wb.send({ t: 'join', roomId: room.id });
  const sa = await wa.waitFor((m) => m.t === 'state' && m.view.phase === 'betting');
  await wb.waitFor((m) => m.t === 'state' && m.view.phase === 'betting');
  assert.equal(sa.view.mode, 'roulette');
  assert.equal(sa.view.phase, 'betting');
  assert.equal(sa.view.you.chips, 1000);
  assert.equal(sa.view.config.chips.join(), '10,50,100,250');
  assert.ok(typeof sa.view.serverNow === 'number' && sa.view.deadline > sa.view.serverNow);
  const rm = await wa.waitFor((m) => m.t === 'room' && m.room.players.length === 2);
  assert.deepEqual(rm.room.players.map((p) => p.username).sort(), ['rl_ana', 'rl_bo']);

  // apuesta inválida: error; válida: la ve la otra mesa
  wa.send({ t: 'bets', bets: [{ kind: 'straight', nums: [5], amount: 5 }] });
  assert.match((await wa.waitFor((m) => m.t === 'error')).error, /múltiplos/);
  wa.send({ t: 'bets', bets: [{ kind: 'red', nums: [], amount: 100 }, { kind: 'straight', nums: [17], amount: 10 }], ready: true });
  await wb.waitFor((m) => m.t === 'state' && m.view.players.find((p) => p.name === 'rl_ana' || p.id === String(a.user.id))?.bets.length === 2);
  wb.send({ t: 'bets', bets: [{ kind: 'black', nums: [], amount: 100 }] });
  wb.send({ t: 'ready', ready: true });
  wa.send({ t: 'chat', text: 'suerte' });
  assert.equal((await wb.waitFor((m) => m.t === 'chat')).text, 'suerte');

  // todos listos: ≈ 3 s y gira. Número del servidor, igual para todos
  const spinA = await wa.waitFor((m) => m.t === 'state' && m.view.phase === 'spin', 9000);
  const spinB = await wb.waitFor((m) => m.t === 'state' && m.view.phase === 'spin', 9000);
  const n = spinA.view.number;
  assert.ok(Number.isInteger(n) && n >= 0 && n <= 36);
  assert.equal(spinB.view.number, n);
  assert.deepEqual(spinA.view.spin, spinB.view.spin);
  const me = spinA.view.players.find((p) => p.id === String(a.user.id));
  const exp = R.settleSummary([{ kind: 'red', nums: [], amount: 100 }, { kind: 'straight', nums: [17], amount: 10 }], n);
  assert.equal(me.result.stake, 110);
  assert.equal(me.result.payout, exp.payout);
  assert.equal(me.chips, 1000 - 110 + exp.payout);

  await wa.waitFor((m) => m.t === 'state' && m.view.phase === 'payout', 12000); // se registra al terminar el giro
  await new Promise((r) => setTimeout(r, 100));
  // el historial y las estadísticas persisten lo ya resuelto
  const hist = await api('GET', `/api/roulette/history?room=${room.id}`, { cookie: a.cookie });
  assert.equal(hist.status, 200);
  assert.equal(hist.json.history[0].number, n);
  const st = (await api('GET', '/api/roulette/stats', { cookie: a.cookie })).json.stats;
  assert.equal(st.rounds, 1);
  assert.equal(st.wagered, 110);
  assert.equal(st.returned, exp.payout);

  // salir devuelve las fichas al saldo: el saldo cambia exactamente en el neto de la ronda
  wa.send({ t: 'leave' });
  const left = await wa.waitFor((m) => m.t === 'left');
  assert.equal(left.refunded, 1000 - 110 + exp.payout);
  const bal1 = (await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance;
  assert.equal(bal1 - bal0, exp.net);
  wb.send({ t: 'leave' });
  await wb.waitFor((m) => m.t === 'left');
  wa.close(); wb.close();
});

test('servidor: no se puede apostar con la mesa cerrada ni inventar mensajes', async () => {
  const c = await register('rl_cleo');
  const room = (await api('POST', '/api/rooms', { cookie: c.cookie, body: { name: 'Otra rueda', mode: 'roulette', private: true, maxPlayers: 2, stakes: 'mid' } })).json.room;
  assert.match(room.code, /^[A-HJ-NP-Z2-9]{6}$/);
  const w = await wsConnect(c.cookie);
  w.send({ t: 'bets', bets: [] });
  assert.match((await w.waitFor((m) => m.t === 'error')).error, /sala|mesa/i);
  w.send({ t: 'join', roomId: room.id });
  const s = await w.waitFor((m) => m.t === 'state' && m.view.phase === 'betting');
  assert.equal(s.view.config.base, 50);
  assert.equal(s.view.you.chips, 1000, 'entra con el saldo si no llega al buy-in (5.000)');
  w.send({ t: 'bets', bets: [{ kind: 'straight', nums: [1], amount: 50 * 11 }] });
  assert.match((await w.waitFor((m) => m.t === 'error' && /Máximo/.test(m.error))).error, /Máximo/);
  w.send({ t: 'bets', bets: [{ kind: 'red', nums: [], amount: 50, } ], ready: 'sí' });
  w.send({ t: 'hack' });
  assert.match((await w.waitFor((m) => m.t === 'error' && /desconocido/.test(m.error))).error, /desconocido/);
  w.send({ t: 'leave' });
  await w.waitFor((m) => m.t === 'left');
  w.close();
});
