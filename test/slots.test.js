// Tragaperras «El Oráculo»: matemáticas exactas, simulación de RTP (≥ 1 M tiradas), API, bote, bonus, límites y paridad con schema.sql.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as S from '../shared/slots.js';

/* ───────────── lógica pura ───────────── */
test('anillos y símbolos: 5 rodillos de 32, solo letras conocidas, comodín fuera del rodillo 1', () => {
  assert.equal(S.STRIPS.length, 5);
  for (const s of S.STRIPS) { assert.equal(s.length, 32); for (const c of s) assert.ok(c in S.SYMBOL, c); }
  assert.ok(!S.STRIPS[0].includes('F'), 'el comodín no abre línea');
  assert.ok(!S.STRIPS[4].includes('F'), 'el comodín no aparece en el último rodillo');
  assert.ok(S.STRIPS.every((s) => s.includes('R')), 'todos los rodillos tienen dispersor');
});

test('vectores dorados (los mismos que supabase/test/tests.sql)', () => {
  const ev = (stops, n = 10) => S.evaluate(S.gridFromStops(stops), n);
  assert.equal(ev([0, 4, 7, 17, 4]).lineMult, 0);
  assert.equal(ev([0, 18, 7, 31, 18]).lineMult, 60);
  assert.equal(ev([0, 0, 7, 13, 0]).lineMult, 2);
  assert.equal(ev([6, 10, 13, 23, 28]).wheels, 3);
  for (const st of [[0, 4, 7, 17, 4], [0, 18, 7, 31, 18], [0, 0, 7, 13, 0], [6, 10, 13, 23, 28]]) {
    assert.equal(S.evaluateFast(st, 10), ev(st).lineMult, 'evaluateFast = evaluate');
    assert.equal(S.fastWheels.n, ev(st).wheels);
  }
});

test('apuestas: escala por línea, 1–10 líneas, rechaza lo demás', () => {
  assert.deepEqual(S.checkBet(2, 10), { perLine: 2, lines: 10, total: 20 });
  for (const [p, l] of [[3, 10], [1, 0], [1, 11], [1, 1.5], [0, 5], [-1, 5], [NaN, 5]]) assert.equal(S.checkBet(p, l), null, `${p}/${l}`);
});

test('celebración por niveles y sin celebrar pérdidas disfrazadas de premio', () => {
  assert.equal(S.celebration(0, 10), 'none');
  assert.equal(S.celebration(9, 10), 'none');
  assert.equal(S.celebration(10, 10), 'small');
  assert.equal(S.celebration(50, 10), 'good');
  assert.equal(S.celebration(200, 10), 'big');
  assert.equal(S.celebration(1000, 10), 'epic');
  assert.equal(S.celebration(1, 10, { jackpot: true }), 'jackpot');
});

test('RTP exacto por enumeración de los 32⁵ estados (implementación independiente) = fórmula cerrada (96,016 %)', () => {
  const pl = S.lineProbabilities();
  const code = (c) => Object.keys(S.SYMBOL).indexOf(c), W = code(S.WILD), R = code(S.SCATTER);
  const C = S.STRIPS.map((s) => { const a = new Int8Array(96); for (let st = 0; st < 32; st++) for (let k = 0; k < 3; k++) a[st * 3 + k] = code(s[(st + k) % 32]); return a; });
  const PAYN = new Float64Array(60);
  for (const [c, v] of Object.entries(S.PAY)) for (const [n, m] of Object.entries(v)) PAYN[code(c) * 6 + Number(n)] = m;
  const L = S.LINES;
  let sum = 0, hit = 0, ge = 0, b3 = 0, b4 = 0, b5 = 0, n = 0;
  for (let a = 0; a < 32; a++) for (let b = 0; b < 32; b++) for (let c = 0; c < 32; c++) for (let d = 0; d < 32; d++) for (let e = 0; e < 32; e++) {
    let w = 0, m = 0;
    for (let k = 0; k < 3; k++) {
      if (C[0][a * 3 + k] === R) w++; if (C[1][b * 3 + k] === R) w++; if (C[2][c * 3 + k] === R) w++; if (C[3][d * 3 + k] === R) w++; if (C[4][e * 3 + k] === R) w++;
    }
    for (let li = 0; li < 10; li++) {
      const ln = L[li], f = C[0][a * 3 + ln[0]];
      if (f === R || f === W) continue;
      let k = 1, s = C[1][b * 3 + ln[1]];
      if (s === f || s === W) { k = 2; s = C[2][c * 3 + ln[2]]; if (s === f || s === W) { k = 3; s = C[3][d * 3 + ln[3]]; if (s === f || s === W) { k = 4; s = C[4][e * 3 + ln[4]]; if (s === f || s === W) k = 5; } } }
      m += PAYN[f * 6 + k];
    }
    n++; sum += m; if (m > 0) hit++; if (m >= 10) ge++;
    if (w === 3) b3++; else if (w === 4) b4++; else if (w >= 5) b5++;
  }
  assert.equal(n, 32 ** 5);
  assert.ok(Math.abs(sum / n / 10 - pl.lineRtp) < 1e-12, `línea ${sum / n / 10} vs ${pl.lineRtp}`);
  assert.ok(Math.abs((b3 + b4 + b5) / n - pl.pBonus) < 1e-12, 'probabilidad de bonus');
  assert.ok(Math.abs(b3 / n - pl.wheelProb[3]) < 1e-12 && Math.abs(b4 / n - pl.wheelProb[4]) < 1e-12 && Math.abs(b5 / n - pl.wheelProb[5]) < 1e-12);
  // cada elección vale, de media, meanCard × apuesta TOTAL → en fracción de la apuesta total es meanCard por elección
  assert.ok(Math.abs(pl.bonusRtp - ((b3 * 3 + b4 * 4 + b5 * 5) / n) * pl.meanCard) < 1e-12, 'RTP del bonus');
  assert.ok(Math.abs(hit / n - S.ODDS.hitAny) < 5e-5, `acierta algo ${hit / n}`);
  assert.ok(Math.abs(ge / n - S.ODDS.hitGeBet) < 5e-5, `acierta ≥ apuesta ${ge / n}`);
  assert.ok(Math.abs(pl.rtp - 0.96016) < 5e-5, `RTP total ${pl.rtp}`);
  assert.ok(pl.rtp > 0.95 && pl.rtp < 0.97, 'dentro del rango publicado 95–97 %');
  assert.ok(Math.abs(pl.bonusEvery - 140.4) < 0.1);
});

test('probabilidad de acierto con 1 línea (cifra publicada): cuenta exacta con poda', () => {
  const R = S.SCATTER, W = S.WILD;
  const cells = S.STRIPS.map((s) => Array.from({ length: 32 }, (_, st) => s[(st + 1) % 32]));   // fila central
  let hit = 0;
  const walk = (r, f, weight) => {
    // r = rodillo siguiente a evaluar, f = símbolo de la línea; weight = nº de estados que llevan hasta aquí (por rodillo, 32 posiciones)
    const n = r;                                            // símbolos iguales hasta ahora
    for (let st = 0; st < 32; st++) {
      const s = cells[r][st];
      if (r < 5 && (s === f || s === W)) { if (r === 4) { if (S.PAY[f][5]) hit += weight; } else walk(r + 1, f, weight); }
      else if (r < 5 && S.PAY[f]?.[n]) hit += weight * 32 ** (4 - r);
    }
  };
  for (let st = 0; st < 32; st++) { const f = cells[0][st]; if (f !== R && f !== W) walk(1, f, 1); }
  assert.ok(Math.abs(hit / 32 ** 5 - S.ODDS.hitAny1Line) < 5e-5, `1 línea ${hit / 32 ** 5}`);
});

// PRNG determinista (mulberry32): la simulación es reproducible, sin pruebas intermitentes.
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test('simulación Monte Carlo de 2 M de tiradas: el RTP medido cuadra con el exacto (4σ)', () => {
  const rng = mulberry(20240607), N = 2_000_000, st = [0, 0, 0, 0, 0];
  const cards = S.BONUS_CARDS.slice();
  let total = 0, total2 = 0, bonuses = 0;
  for (let i = 0; i < N; i++) {
    for (let r = 0; r < 5; r++) st[r] = Math.floor(rng() * 32);
    let win = S.evaluateFast(st, 10) / 10;                       // en múltiplos de la apuesta total
    const w = S.fastWheels.n;
    if (w >= 3) {
      bonuses++;
      const picks = S.bonusPicks(w), a = cards.slice();
      for (let k = 0; k < picks; k++) { const j = k + Math.floor(rng() * (a.length - k)); [a[k], a[j]] = [a[j], a[k]]; win += a[k]; }
    }
    total += win; total2 += win * win;
  }
  const mean = total / N, sd = Math.sqrt(total2 / N - mean * mean), se = sd / Math.sqrt(N);
  const pl = S.lineProbabilities(), expected = pl.lineRtp + pl.bonusRtp;
  assert.ok(Math.abs(mean - expected) < 4 * se, `RTP sin bote medido ${mean.toFixed(5)} vs ${expected.toFixed(5)} (σ ${se.toFixed(5)})`);
  assert.ok(Math.abs(bonuses / N - pl.pBonus) < 4 * Math.sqrt(pl.pBonus / N), 'frecuencia de bonus');
  // con el bote: RTP total = línea + bonus + (aporte 2,5 % + semilla/500 000) ≈ 96,0 %
  assert.ok(Math.abs(mean + pl.jackpotRtp - 0.96016) < 4 * se + 5e-5);
});

test('aleatoriedad del servidor: rollSpin sin sesgo y bonusDeal es una permutación', () => {
  const cnt = new Array(32).fill(0);
  const rng = mulberry(7);
  for (let i = 0; i < 64000; i++) for (const s of S.rollSpin((n) => Math.floor(rng() * n)).stops) cnt[s]++;
  const exp = (64000 * 5) / 32;
  assert.ok(cnt.every((c) => Math.abs(c - exp) < 5 * Math.sqrt(exp)), 'posiciones uniformes');
  for (let i = 0; i < 200; i++) assert.deepEqual(S.bonusDeal((n) => Math.floor(rng() * n)).sort((a, b) => a - b), S.BONUS_CARDS.slice().sort((a, b) => a - b));
  assert.throws(() => S.rollSpin(() => 0, 'inexistente'));
});

test('el bote: 2,5 % de aporte, 1 entre 500 000 por Óbolo, tope 1', () => {
  assert.equal(S.JACKPOT.contribution, 0.025);
  assert.equal(S.jackpotChance(10), 10 / 500000);
  assert.equal(S.jackpotChance(1e9), 1);
  assert.equal(S.jackpotHit(() => 0.5, 1e9), true);
  assert.equal(S.jackpotHit(() => 0.999, 10), false);
});

test('schema.sql lleva la MISMA configuración que shared/slots.js (paridad SQL/Node)', () => {
  const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  const grab = (fn) => { const m = sql.match(new RegExp(`${fn}\\(\\)[\\s\\S]*?select '([\\s\\S]*?)'::jsonb`)); assert.ok(m, fn); return JSON.parse(m[1]); };
  assert.deepEqual(grab('_tbc_slots_cfg'), JSON.parse(JSON.stringify(S.slotsConfig())));
  assert.deepEqual(grab('_tbc_slots_missions_cfg'), JSON.parse(JSON.stringify(S.SLOT_MISSIONS)));
});

/* ───────────── servidor ───────────── */
const tmp = mkdtempSync(path.join(tmpdir(), 'tbc-slots-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'test.db');
process.env.RL_AUTH_MAX = '1000';
process.env.TBC_LOBBY_MS = '0';
let server, base, mod, slotsMod, dbMod;

before(async () => {
  mod = await import('../server/index.js');
  slotsMod = await import('../server/slots.js');
  dbMod = await import('../server/db.js');
  server = await mod.start(0, '127.0.0.1');
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await server.stop();
  dbMod.closeDb();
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
  return { cookie: (r.setCookie.find((c) => c.startsWith('tbc_session=')) || '').split(';')[0], id: r.json.user.id };
}
// Fuerza las posiciones de los rodillos; lo siguiente que pide el servidor (baraja del bonus) vuelve a ser aleatorio.
function force(stops) { let i = 0; slotsMod._test.rint((n) => (i < 5 ? stops[i++] : (i++, Math.floor(Math.random() * n)))); }
function unforce() { slotsMod._test.rint(null); slotsMod._test.rnd = null; }
const unthrottle = () => dbMod.q('UPDATE slot_spins SET created_at = created_at - 5000').run();
const nonce = () => 'n-' + Math.random().toString(36).slice(2) + Date.now();
const spin = (c, perLine = 1, lines = 10, extra = {}) => api('POST', '/api/slots/spin', { cookie: c.cookie, body: { perLine, lines, nonce: nonce(), ...extra } });

test('API: estado inicial, config pública y requisitos de sesión', async () => {
  assert.equal((await api('GET', '/api/slots')).status, 401);
  assert.equal((await api('POST', '/api/slots/spin', { body: { perLine: 1, lines: 10, nonce: 'abcdefgh' } })).status, 401);
  const u = await register('Selene');
  const r = await api('GET', '/api/slots', { cookie: u.cookie });
  assert.equal(r.status, 200);
  assert.equal(r.json.balance, 1000);
  assert.equal(r.json.jackpot.pool, 1000);
  assert.equal(r.json.config.strips.length, 5);
  assert.ok(Math.abs(r.json.config.rtp - 0.96016) < 5e-5);
  assert.equal(r.json.pendingBonus, null);
  assert.equal(r.json.stats.spins, 0);
});

test('API: tirada cobra, paga, aporta al bote, es idempotente por nonce y respeta las reglas', async () => {
  const u = await register('Sirio');
  force([0, 4, 7, 17, 4]);
  let r = await spin(u);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.balance, 990);
  assert.equal(r.json.totalWin, 0);
  assert.equal(r.json.celebration, 'none');
  assert.deepEqual(r.json.stops, [0, 4, 7, 17, 4]);
  assert.equal(r.json.grid.length, 5);
  assert.equal((await api('GET', '/api/slots/jackpot', { cookie: u.cookie })).json.pool, 1000, '0,25 de aporte aún no sube el bote entero');
  // limitación de ritmo
  force([0, 18, 7, 31, 18]);
  const rl = await spin(u);
  assert.equal(rl.status, 429);
  unthrottle();
  const n = nonce();
  r = await api('POST', '/api/slots/spin', { cookie: u.cookie, body: { perLine: 1, lines: 10, nonce: n } });
  assert.equal(r.json.balance, 1040); assert.equal(r.json.lineWin, 60); assert.equal(r.json.celebration, 'good');
  const again = await api('POST', '/api/slots/spin', { cookie: u.cookie, body: { perLine: 1, lines: 10, nonce: n } });
  assert.equal(again.json.replay, true); assert.equal(again.json.balance, 1040);
  assert.equal((await api('GET', '/api/slots', { cookie: u.cookie })).json.balance, 1040, 'el reintento no cobra');
  unthrottle();
  // apuestas inválidas
  for (const [p, l] of [[3, 10], [1, 11], [1, 0], ['x', 5]]) { const bad = await spin(u, p, l); assert.equal(bad.status, 400, `${p}/${l}`); }
  assert.equal((await api('POST', '/api/slots/spin', { cookie: u.cookie, body: { perLine: 1, lines: 10 } })).status, 400, 'sin nonce');
  assert.equal((await spin(u, 1, 10, { machine: 'otra' })).status, 400);
  unforce();
  const st = (await api('GET', '/api/slots/stats', { cookie: u.cookie })).json.stats;
  assert.equal(st.spins, 2); assert.equal(st.wagered, 20); assert.equal(st.returned, 60);
  const h = (await api('GET', '/api/slots/history', { cookie: u.cookie })).json.spins;
  assert.equal(h.length, 2);
});

test('API: tres dispersores abren la Tirada del Destino (elección real, paga suma × apuesta total)', async () => {
  const u = await register('Selene2');
  force([6, 10, 13, 23, 28]);
  const r = await spin(u);
  unforce();
  assert.equal(r.json.bonus.picks, 3);
  assert.equal(r.json.balance, 990);
  const bonusId = r.json.bonus.bonusId;
  unthrottle();
  const blocked = await spin(u);
  assert.equal(blocked.status, 409); assert.equal(blocked.json.pendingBonus.bonusId, bonusId);
  assert.equal((await api('GET', '/api/slots', { cookie: u.cookie })).json.pendingBonus.picks, 3);
  // las cartas NO viajan al cliente hasta revelarse
  const pend = (await api('GET', '/api/slots', { cookie: u.cookie })).json.pendingBonus;
  assert.equal(pend.cards, 9); assert.deepEqual(pend.revealed, []);
  const cards = JSON.parse(dbMod.q('SELECT cards FROM slot_bonus WHERE id = ?').get(bonusId).cards);
  const pick = (i) => api('POST', '/api/slots/bonus/pick', { cookie: u.cookie, body: { bonusId, index: i } });
  const a = await pick(4); assert.equal(a.json.value, cards[4]); assert.equal(a.json.picksLeft, 2);
  assert.equal((await pick(4)).json.picksLeft, 2, 'repetir carta no gasta elección');
  assert.equal((await pick(10)).status, 400, 'carta fuera del tablero');
  const b = await pick(0); assert.equal(b.json.picksLeft, 1);
  const c = await pick(8); assert.equal(c.json.done, true);
  const expected = (cards[4] + cards[0] + cards[8]) * 10;
  assert.equal(c.json.total, expected);
  assert.equal(c.json.balance, 990 + expected);
  assert.equal(c.json.remaining.length, 6);
  assert.equal((await pick(1)).json.total, expected, 'un bonus cerrado no paga otra vez');
  assert.equal((await api('GET', '/api/slots', { cookie: u.cookie })).json.balance, 990 + expected);
  // otro jugador no puede tocarlo
  const other = await register('Intruso');
  assert.equal((await api('POST', '/api/slots/bonus/pick', { cookie: other.cookie, body: { bonusId, index: 1 } })).status, 404);
  assert.equal((await spin(u)).status, 200, 'cerrado el bonus se puede volver a tirar');
});

test('API: el bote paga lo acumulado y vuelve a la semilla; sale en el muro', async () => {
  const u = await register('Ganadora');
  force([0, 4, 7, 17, 4]);
  slotsMod._test.rnd = () => 0;            // el sorteo del bote acierta
  const r = await spin(u, 1, 10);
  unforce();
  assert.equal(r.json.celebration, 'jackpot');
  assert.ok(r.json.jackpot.amount >= 1000);
  assert.equal(r.json.pool, 1000, 'tras el premio, el bote vuelve a la semilla');
  assert.equal(r.json.balance, 990 + r.json.jackpot.amount);
  const j = (await api('GET', '/api/slots/jackpot', { cookie: u.cookie })).json;
  assert.equal(j.wins[0].username, 'Ganadora'); assert.equal(j.wins[0].amount, r.json.jackpot.amount);
});

test('API: saldo insuficiente, límite diario voluntario y misiones', async () => {
  const u = await register('Limitada');
  dbMod.q('UPDATE users SET balance = 5 WHERE id = ?').run(u.id);
  assert.equal((await spin(u)).status, 402);
  assert.equal((await api('GET', '/api/slots', { cookie: u.cookie })).json.balance, 5, 'sin saldo no se cobra');
  dbMod.q('UPDATE users SET balance = 1000 WHERE id = ?').run(u.id);
  assert.equal((await api('PUT', '/api/play-limits', { cookie: u.cookie, body: { dailyWager: 15 } })).json.limits.dailyWager, 15);
  force([0, 4, 7, 17, 4]);
  assert.equal((await spin(u)).status, 200);
  unthrottle();
  assert.equal((await spin(u)).status, 403, '10 + 10 > 15');
  unforce();
  // subir el tope solo surte efecto a las 24 h
  const up = await api('PUT', '/api/play-limits', { cookie: u.cookie, body: { dailyWager: 500 } });
  assert.equal(up.json.limits.dailyWager, 15); assert.ok(up.json.limits.pending);
  assert.equal((await api('PUT', '/api/play-limits', { cookie: u.cookie, body: { dailyWager: 5 } })).status, 400);
  assert.equal((await api('PUT', '/api/play-limits', { cookie: u.cookie, body: { breakMinutes: 30 } })).status, 400);
  // misión sin cumplir
  assert.equal((await api('POST', '/api/slots/mission/claim', { cookie: u.cookie, body: { id: 'd_oraculo' } })).status >= 400, true);
  assert.equal((await api('POST', '/api/slots/mission/claim', { cookie: u.cookie, body: { id: 'inventada' } })).status >= 400, true);
});

test('API: un bonus abandonado más de 24 h se resuelve solo al volver', async () => {
  const u = await register('Dormilon');
  force([6, 10, 13, 23, 28]);
  const r = await spin(u);
  unforce();
  dbMod.q('UPDATE slot_bonus SET created_at = created_at - ? WHERE id = ?').run(25 * 3600 * 1000, r.json.bonus.bonusId);
  const st = await api('GET', '/api/slots', { cookie: u.cookie });
  assert.equal(st.json.pendingBonus, null);
  assert.ok(st.json.balance > 990, 'cobró lo elegido por él');
  const b = dbMod.q('SELECT status, picked FROM slot_bonus WHERE id = ?').get(r.json.bonus.bonusId);
  assert.equal(b.status, 'done'); assert.equal(JSON.parse(b.picked).length, 3);
});

test('API: bestiario y límites de juego existen y son por usuario', async () => {
  const u = await register('Coleccionista');
  force([0, 0, 7, 13, 0]);
  await spin(u);
  unforce();
  const b = (await api('GET', '/api/bestiary', { cookie: u.cookie })).json;
  assert.ok(b.seen.length >= 1); assert.ok(b.total > b.seen.length);
  const l = (await api('GET', '/api/play-limits', { cookie: u.cookie })).json.limits;
  assert.equal(l.dailyWager, null); assert.equal(l.breakMinutes, 45); assert.equal(l.wageredToday, 10);
});
