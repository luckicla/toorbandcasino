// «El Oráculo» (tragaperras): tiradas, Tirada del Destino, bote, estadísticas, misiones y límites. TODO el azar sale de aquí
// (CSPRNG de Node); el cliente solo anima. La lógica pura está en shared/slots.js (la misma que replica supabase/schema.sql).
// Contrato: docs/diseno-tragaperras-ruleta.md §9.2. Tablas: migración v4 de server/db.js.
import { randomInt, randomUUID } from 'node:crypto';
import { q, tx, addXp } from './db.js';
import { HttpError } from './http.js';
import { userById } from './users.js';
import * as S from '../shared/slots.js';

let rint = (n) => randomInt(0, n);
const rnd = () => randomInt(0, 2 ** 47) / 2 ** 47;
/** Solo para pruebas: sustituye el generador (rint(n) → 0..n-1) y el real del bote. */
export const _test = { rint: (fn) => { rint = fn || ((n) => randomInt(0, n)); }, rnd: null };
const roll = () => (_test.rnd ? _test.rnd() : rnd());

const madridDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(d);
const CONTRIB_MILLI = Math.round(S.JACKPOT.contribution * 1000);   // milésimas de Óbolo por Óbolo apostado (2,5 % = 25)
const POOL = S.JACKPOT.poolId;
const json = (x) => JSON.stringify(x);

/** Aviso a los amigos (lo engancha server/api/slots.js con ws.js para no crear dependencias circulares). */
let notifier = null;
export const setNotifier = (fn) => { notifier = fn; };
const notify = (uid, msg) => { try { notifier?.(uid, msg); } catch { /* el aviso es cosmético */ } };

/* ───────── lecturas ───────── */
function jackpotState() {
  const j = q('SELECT * FROM slot_jackpot WHERE pool_id = ?').get(POOL);
  const last = j.last_at ? { username: userById(j.last_user)?.username, amount: j.last_amount, at: j.last_at } : null;
  return { pool: Math.floor(j.amount_milli / 1000), seed: j.seed, hits: j.hits, lastWin: last };
}
export function slotsJackpot() {
  const j = jackpotState();
  return { pool: j.pool, seed: j.seed, wins: jackpotWins(10) };
}
export function jackpotWins(n = 10) {
  return q(`SELECT w.amount, w.created_at AS at, w.bet, u.username, u.display_name AS dn FROM slot_jackpot_wins w JOIN users u ON u.id = w.user_id
            WHERE w.pool_id = ? ORDER BY w.id DESC LIMIT ?`).all(POOL, n).map((r) => ({ username: r.username, name: r.dn || r.username, amount: r.amount, bet: r.bet, at: r.at }));
}

function dailyRow(uid, day = madridDay()) {
  q('INSERT OR IGNORE INTO slot_daily (user_id, day) VALUES (?, ?)').run(uid, day);
  return q('SELECT * FROM slot_daily WHERE user_id = ? AND day = ?').get(uid, day);
}
export function missionsOf(uid) {
  const d = dailyRow(uid), steps = JSON.parse(d.steps), claimed = JSON.parse(d.claimed);
  const val = { spins: d.spins, steps: steps.length, bonuses: d.bonuses };
  return S.SLOT_MISSIONS.map((m) => ({ id: m.id, kind: 'daily', title: m.title, desc: m.desc, goal: m.goal, progress: Math.min(m.goal, val[m.stat] || 0), reward: m.reward, done: (val[m.stat] || 0) >= m.goal, claimed: claimed.includes(m.id) }));
}

export function limitsOf(uid) {
  const l = q('SELECT * FROM user_limits WHERE user_id = ?').get(uid);
  const now = Date.now();
  let daily = l?.daily_wager ?? null, pending = null;
  if (l?.effective_at) {
    if (l.effective_at <= now) daily = l.pending_daily_wager;          // la subida/retirada ya ha surtido efecto
    else pending = { dailyWager: l.pending_daily_wager, effectiveAt: l.effective_at };
  }
  return { dailyWager: daily, breakMinutes: l?.break_minutes ?? 45, pending, wageredToday: dailyRow(uid).wagered };
}
/** Bajar el tope es inmediato; subirlo o quitarlo surte efecto a las 24 h (§8). null = sin tope. */
export function setLimits(uid, body = {}) {
  const wantDaily = body.dailyWager === null || body.dailyWager === undefined || body.dailyWager === '' ? null : Math.floor(Number(body.dailyWager));
  if (wantDaily !== null && !(wantDaily >= 10 && wantDaily <= 1_000_000)) throw new HttpError(400, 'El límite debe estar entre 10 y 1 000 000 Óbolos.');
  const wantBreak = body.breakMinutes === undefined ? null : Math.floor(Number(body.breakMinutes));
  if (wantBreak !== null && ![45, 60, 90].includes(wantBreak)) throw new HttpError(400, 'El descanso puede ser cada 45, 60 o 90 minutos.');
  return tx(() => {
    q('INSERT OR IGNORE INTO user_limits (user_id) VALUES (?)').run(uid);
    const cur = limitsOf(uid);
    const row = q('SELECT * FROM user_limits WHERE user_id = ?').get(uid);
    let daily = row.daily_wager, pending = row.pending_daily_wager, eff = row.effective_at;
    if (eff && eff <= Date.now()) { daily = pending; pending = null; eff = null; }
    if (body.dailyWager !== undefined) {
      const lower = wantDaily !== null && (cur.dailyWager === null ? true : wantDaily < cur.dailyWager);
      if (lower || wantDaily === cur.dailyWager) { daily = wantDaily; pending = null; eff = null; }
      else { pending = wantDaily; eff = Date.now() + 24 * 3600 * 1000; }
    }
    q('UPDATE user_limits SET daily_wager = ?, pending_daily_wager = ?, effective_at = ?, break_minutes = COALESCE(?, break_minutes) WHERE user_id = ?').run(daily, pending, eff, wantBreak, uid);
    return { limits: limitsOf(uid) };
  });
}

export function statsOf(uid) {
  const s = q('SELECT * FROM user_slot_stats WHERE user_id = ?').get(uid);
  if (!s) return { spins: 0, wagered: 0, returned: 0, bonuses: 0, bestMult: 0, bestWin: 0, biggestLine: null, rtp: null };
  return { spins: s.spins, wagered: s.wagered, returned: s.returned, bonuses: s.bonuses, bestMult: s.best_mult, bestWin: s.best_win, biggestLine: s.biggest_line, rtp: s.wagered > 0 ? s.returned / s.wagered : null };
}

export function historyOf(uid, limit = 50) {
  const n = Math.max(1, Math.min(200, Math.floor(Number(limit)) || 50));
  return q(`SELECT id, created_at AS at, per_line, lines, bet, total_win, jackpot_win, result FROM slot_spins WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?`).all(uid, n)
    .map((r) => { const res = JSON.parse(r.result); return { id: r.id, at: r.at, bet: { perLine: r.per_line, lines: r.lines, total: r.bet }, totalWin: r.total_win, wheels: res.wheels, jackpot: r.jackpot_win > 0, stops: res.stops }; });
}

/** Muro de victorias de los amigos (desde 20× la apuesta; incluye bote y bonus ya cobrados). */
export function feedOf(uid, n = 8) {
  return q(`SELECT s.id, s.created_at AS at, s.bet, s.total_win, s.jackpot_win, u.username, u.display_name AS dn
            FROM slot_spins s JOIN users u ON u.id = s.user_id
            WHERE s.total_win >= s.bet * ? AND (s.user_id = ? OR s.user_id IN (
              SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END FROM friendships
              WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)))
            ORDER BY s.created_at DESC LIMIT ?`).all(S.FEED_MIN_MULT, uid, uid, uid, uid, n)
    .map((r) => ({ id: r.id, at: r.at, name: r.dn || r.username, amount: r.total_win, mult: Math.round((r.total_win / r.bet) * 10) / 10, jackpot: r.jackpot_win > 0 }));
}

/** Sesión actual: tiradas encadenadas con menos de 30 min entre sí (§8). */
function sessionOf(uid) {
  const rows = q('SELECT created_at, bet, total_win FROM slot_spins WHERE user_id = ? ORDER BY created_at DESC LIMIT 2000').all(uid);
  let since = null, spins = 0, wagered = 0, returned = 0, prev = Date.now();
  for (const r of rows) {
    if (prev - r.created_at > 30 * 60 * 1000) break;
    since = r.created_at; spins++; wagered += r.bet; returned += r.total_win; prev = r.created_at;
  }
  return { since, spins, wagered, returned };
}

const openBonusOf = (uid) => q("SELECT * FROM slot_bonus WHERE user_id = ? AND status = 'open'").get(uid);
function pendingBonus(uid) {
  const b = openBonusOf(uid);
  if (!b) return null;
  const spin = q('SELECT bet FROM slot_spins WHERE id = ?').get(b.spin_id);
  const cards = JSON.parse(b.cards), picked = JSON.parse(b.picked);
  return { bonusId: b.id, picks: b.picks, cards: cards.length, total: spin?.bet ?? 0, revealed: picked.map((i) => ({ index: i, value: cards[i] })) };
}

/** Un bonus abandonado más de 24 h se resuelve solo eligiendo por el jugador al azar (§9.2 regla 5). */
function resolveAbandoned(uid) {
  const b = openBonusOf(uid);
  if (!b || Date.now() - b.created_at < S.BONUS_ABANDON_MS) return;
  let picked = JSON.parse(b.picked);
  const free = [...Array(S.BONUS_CARDS.length).keys()].filter((i) => !picked.includes(i));
  while (picked.length < b.picks) picked.push(free.splice(rint(free.length), 1)[0]);
  finishBonus(uid, b, picked);
}

export function slotsState(uid) {
  resolveAbandoned(uid);
  const u = userById(uid);
  return {
    balance: u.balance,
    machines: [{ id: 'oraculo', name: 'El Oráculo', unlocked: true, unlockLevel: 1 }],
    config: S.slotsConfig(),
    jackpot: jackpotState(), pendingBonus: pendingBonus(uid), session: sessionOf(uid), limits: limitsOf(uid),
    missions: missionsOf(uid), feed: feedOf(uid), stats: statsOf(uid), level: u.level,
  };
}

/* ───────── tirada ───────── */
function markSeen(uid, key) { q('INSERT OR IGNORE INTO slot_seen (user_id, key, first_at) VALUES (?, ?, ?)').run(uid, key, Date.now()); }

export function spin(uid, body = {}) {
  const machine = body.machine || 'oraculo';
  if (!S.MACHINES[machine]) throw new HttpError(400, 'Máquina desconocida');
  const b = S.checkBet(Number(body.perLine), Number(body.lines));
  if (!b) throw new HttpError(400, 'Apuesta no válida');
  const nonce = String(body.nonce ?? '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(nonce)) throw new HttpError(400, 'Falta el identificador de la tirada (nonce)');
  return tx(() => {
    // Reintento (doble clic, red caída): mismo resultado, sin cobrar de nuevo.
    const dup = q('SELECT result FROM slot_spins WHERE user_id = ? AND nonce = ?').get(uid, nonce);
    if (dup) return { ...JSON.parse(dup.result), replay: true };
    resolveAbandoned(uid);
    const open = pendingBonus(uid);
    if (open) { const e = new HttpError(409, 'Tienes una Tirada del Destino sin abrir.'); e.extra = { pendingBonus: open }; throw e; }
    const last = q('SELECT created_at FROM slot_spins WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').get(uid);
    if (last && Date.now() - last.created_at < S.MIN_SPIN_MS) throw new HttpError(429, 'Despacio: una tirada cada segundo y medio.');
    const lim = limitsOf(uid);
    if (lim.dailyWager !== null && lim.wageredToday + b.total > lim.dailyWager) throw new HttpError(403, 'Has llegado a tu límite de hoy.');
    const u = userById(uid);
    if (u.balance < b.total) throw new HttpError(402, 'No tienes Óbolos suficientes.');

    // 1) cobra  2) tira  3) evalúa  4) bote  5) paga
    q('UPDATE users SET balance = balance - ? WHERE id = ?').run(b.total, uid);
    const { stops } = S.rollSpin(rint, machine);
    const grid = S.gridFromStops(stops);
    const ev = S.evaluate(grid, b.lines);
    const lineWin = ev.lineMult * b.perLine;
    q('UPDATE slot_jackpot SET amount_milli = amount_milli + ? WHERE pool_id = ?').run(b.total * CONTRIB_MILLI, POOL);
    let jackpot = null;
    if (S.jackpotHit(roll, b.total)) {
      const j = q('SELECT amount_milli, seed FROM slot_jackpot WHERE pool_id = ?').get(POOL);
      const amount = Math.floor(j.amount_milli / 1000);
      q('UPDATE slot_jackpot SET amount_milli = ?, hits = hits + 1, last_user = ?, last_amount = ?, last_at = ? WHERE pool_id = ?').run(j.seed * 1000, uid, amount, Date.now(), POOL);
      q('INSERT INTO slot_jackpot_wins (pool_id, user_id, amount, bet, created_at) VALUES (?, ?, ?, ?, ?)').run(POOL, uid, amount, b.total, Date.now());
      jackpot = { amount, pool: j.seed };
    }
    const totalWin = lineWin + (jackpot?.amount || 0);
    if (totalWin > 0) q('UPDATE users SET balance = balance + ? WHERE id = ?').run(totalWin, uid);

    const id = randomUUID();
    let bonus = null;
    if (ev.wheels >= 3) {
      const bonusId = randomUUID(), picks = S.bonusPicks(ev.wheels);
      q('INSERT INTO slot_bonus (id, user_id, spin_id, cards, picks, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(bonusId, uid, id, json(S.bonusDeal(rint)), picks, Date.now());
      bonus = { bonusId, picks, cards: S.BONUS_CARDS.length };
    }
    // estadísticas, misiones, XP y bestiario
    const bestLine = ev.wins.reduce((m, w) => (w.mult * b.perLine > (m?.pay || 0) ? { pay: w.mult * b.perLine, key: `${S.SYMBOL[w.sym]}${w.count}` } : m), null);
    q(`INSERT INTO user_slot_stats (user_id, spins, wagered, returned, bonuses, best_mult, best_win, biggest_line) VALUES (?, 1, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET spins = spins + 1, wagered = wagered + excluded.wagered, returned = returned + excluded.returned, bonuses = bonuses + excluded.bonuses,
         best_mult = MAX(best_mult, excluded.best_mult), best_win = MAX(best_win, excluded.best_win),
         biggest_line = CASE WHEN excluded.best_win > best_win AND excluded.biggest_line IS NOT NULL THEN excluded.biggest_line ELSE biggest_line END`)
      .run(uid, b.total, totalWin, bonus ? 1 : 0, totalWin / b.total, totalWin, bestLine?.key || null);
    const d = dailyRow(uid), steps = JSON.parse(d.steps);
    if (!steps.includes(b.perLine)) steps.push(b.perLine);
    const spinsToday = d.spins + 1;
    const xpGain = spinsToday % S.XP_EVERY === 0 && d.xp < S.XP_DAILY_CAP ? 1 : 0;
    q('UPDATE slot_daily SET spins = spins + 1, steps = ?, bonuses = bonuses + ?, xp = xp + ?, wagered = wagered + ? WHERE user_id = ? AND day = ?').run(json(steps), bonus ? 1 : 0, xpGain, b.total, uid, d.day);
    if (xpGain) addXp(uid, xpGain);
    for (const w of ev.wins) markSeen(uid, `${S.SYMBOL[w.sym]}${w.count}`);
    if (bonus) markSeen(uid, `bonus${ev.wheels >= 5 ? 5 : ev.wheels}`);
    if (jackpot) markSeen(uid, 'jackpot');

    const after = userById(uid);
    const result = {
      spinId: id, balance: after.balance, bet: { perLine: b.perLine, lines: b.lines, total: b.total }, stops, grid,
      wins: ev.wins.map((w) => ({ line: w.line, sym: w.sym, count: w.count, mult: w.mult, amount: w.mult * b.perLine, cells: w.cells })),
      lineWin, wheels: ev.wheels, wheelCells: ev.wheelCells, bonus, jackpot, totalWin,
      celebration: S.celebration(totalWin, b.total, { jackpot: !!jackpot }),
      xp: { gained: xpGain, level: after.level }, missions: missionsOf(uid), pool: jackpotState().pool, machine,
    };
    q(`INSERT INTO slot_spins (id, user_id, machine, per_line, lines, bet, stops, line_win, jackpot_win, total_win, bonus_id, nonce, result, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, uid, machine, b.perLine, b.lines, b.total, json(stops), lineWin, jackpot?.amount || 0, totalWin, bonus?.bonusId || null, nonce, json(result), Date.now());
    if (jackpot) notify(uid, { t: 'jackpot', username: after.username, name: after.display_name || after.username, amount: jackpot.amount, at: Date.now() });
    else if (b.total > 0 && totalWin >= b.total * S.FEED_MIN_MULT) notify(uid, { t: 'bigwin', username: after.username, name: after.display_name || after.username, machine, amount: totalWin, mult: Math.round((totalWin / b.total) * 10) / 10, at: Date.now() });
    return result;
  });
}

/* ───────── Tirada del Destino ───────── */
function finishBonus(uid, b, picked) {
  const cards = JSON.parse(b.cards);
  const spin = q('SELECT bet FROM slot_spins WHERE id = ?').get(b.spin_id);
  const payout = picked.reduce((a, i) => a + cards[i], 0) * spin.bet;
  q("UPDATE slot_bonus SET picked = ?, status = 'done', payout = ?, resolved_at = ? WHERE id = ?").run(json(picked), payout, Date.now(), b.id);
  q('UPDATE users SET balance = balance + ? WHERE id = ?').run(payout, uid);
  q('UPDATE slot_spins SET bonus_win = ?, total_win = total_win + ? WHERE id = ?').run(payout, payout, b.spin_id);
  q(`UPDATE user_slot_stats SET returned = returned + ?,
       best_win = MAX(best_win, (SELECT total_win FROM slot_spins WHERE id = ?)),
       best_mult = MAX(best_mult, (SELECT total_win * 1.0 / bet FROM slot_spins WHERE id = ?)) WHERE user_id = ?`).run(payout, b.spin_id, b.spin_id, uid);
  const row = q('SELECT total_win, bet FROM slot_spins WHERE id = ?').get(b.spin_id);
  if (row.total_win >= row.bet * S.FEED_MIN_MULT) { const u = userById(uid); notify(uid, { t: 'bigwin', username: u.username, name: u.display_name || u.username, machine: 'oraculo', amount: row.total_win, mult: Math.round((row.total_win / row.bet) * 10) / 10, at: Date.now() }); }
  return { payout, bet: spin.bet, cards };
}

export function bonusPick(uid, body = {}) {
  const bonusId = String(body.bonusId ?? '');
  const index = Number(body.index);
  return tx(() => {
    const b = q('SELECT * FROM slot_bonus WHERE id = ? AND user_id = ?').get(bonusId, uid);
    if (!b) throw new HttpError(404, 'No existe esa Tirada del Destino.');
    const cards = JSON.parse(b.cards);
    let picked = JSON.parse(b.picked);
    const spin = q('SELECT bet FROM slot_spins WHERE id = ?').get(b.spin_id);
    const view = (done, payout) => ({
      bonusId, index, value: cards[index], picksLeft: Math.max(0, b.picks - picked.length), done, total: done ? payout : 0, bet: spin.bet,
      picked: picked.map((i) => ({ index: i, value: cards[i] })), balance: userById(uid).balance,
      remaining: done ? cards.map((v, i) => ({ index: i, value: v })).filter((c) => !picked.includes(c.index)) : null,
    });
    if (b.status === 'done') return view(true, b.payout);                         // idempotente
    if (!Number.isInteger(index) || index < 0 || index >= cards.length) throw new HttpError(400, 'Carta no válida.');
    if (picked.includes(index)) return view(false, 0);                             // repetir una carta ya elegida no cambia nada
    picked = [...picked, index];
    if (picked.length < b.picks) {
      q('UPDATE slot_bonus SET picked = ? WHERE id = ?').run(json(picked), bonusId);
      return view(false, 0);
    }
    const { payout } = finishBonus(uid, b, picked);
    return view(true, payout);
  });
}

/* ───────── misiones ───────── */
export function claimMission(uid, id) {
  const m = S.SLOT_MISSIONS.find((x) => x.id === id);
  if (!m) throw new HttpError(400, 'Misión no válida');
  return tx(() => {
    const cur = missionsOf(uid).find((x) => x.id === id);
    if (!cur.done) throw new HttpError(409, 'Aún no has completado esa misión.');
    if (cur.claimed) throw new HttpError(409, 'Ya has cobrado esa misión hoy.');
    const d = dailyRow(uid), claimed = JSON.parse(d.claimed);
    claimed.push(id);
    q('UPDATE slot_daily SET claimed = ? WHERE user_id = ? AND day = ?').run(json(claimed), uid, d.day);
    q('UPDATE users SET balance = balance + ? WHERE id = ?').run(m.reward.obolos, uid);
    addXp(uid, m.reward.xp);
    const u = userById(uid);
    return { balance: u.balance, xp: u.xp, level: u.level, mission: missionsOf(uid).find((x) => x.id === id) };
  });
}

export function bestiaryOf(uid) {
  const total = Object.entries(S.PAY).reduce((n, [, t]) => n + Object.keys(t).length, 0) + 3 + 1;   // combinaciones + bonus 3/4/5 + bote
  return { seen: q('SELECT key FROM slot_seen WHERE user_id = ?').all(uid).map((r) => r.key), total };
}
