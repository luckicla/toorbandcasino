// Ruleta «La Rueda del Destino» sobre Supabase (GitHub Pages): la BASE DE DATOS manda.
// No hay anfitrión: cada cliente consulta `roulette_round` (que además es su latido), y al vencer el plazo cualquiera sentado
// pide `roulette_spin` (idempotente: el primero sortea el número con el CSPRNG de la BD, los demás reciben el mismo resultado).
// Este módulo traduce el estado de la BD a las MISMAS vistas que emite el motor (shared/engine/roulette.js), de modo que
// la mesa (public/js/roulette/index.js) no distingue si juega contra Node o contra Supabase. Sin DOM: se prueba en Node.
import { tableConfig, WHEEL_ORDER, SPIN_MS } from '../../shared/roulette.js';

const num = (x) => Number(x) || 0;
const cleanBet = (b) => ({ kind: String(b?.kind || ''), nums: Array.isArray(b?.nums) ? b.nums.map((n) => Math.trunc(Number(n))) : [], amount: Math.trunc(num(b?.amount)) });

/** Semilla estable (la misma en todos los clientes) para que la bola dibuje la misma trayectoria; el número ya lo fijó la BD. */
export function spinSeed(roomId, round, number) {
  let h = 2166136261;
  const s = `${roomId}:${round}:${number}`;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 1) % 2147483647;
}

const resultOf = (r) => (r ? {
  stake: num(r.staked), payout: num(r.returned), net: num(r.net),
  wins: (r.bets || []).filter((b) => b.won).map((b) => ({ kind: b.kind, nums: (b.nums || []).slice(), amount: num(b.amount), payout: num(b.payout) })),
} : null);
const plainBets = (list) => (list || []).map((b) => ({ kind: b.kind, nums: (b.nums || []).slice(), amount: num(b.amount) }));

/**
 * Estado de la BD (`round` de roulette_round/roulette_spin) → vista del motor.
 * @param {object} rd     round: { no, phase, opensAtMs, phaseEndsAt, history, table, you, last, limits }
 * @param {object} o      { nowSrv, myId, roomId, lastBets }
 */
export function roundToView(rd, o) {
  const cfg = tableConfig(rd.limits?.base || 10);
  const now = o.nowSrv;
  const last = rd.last && rd.last.number != null ? rd.last : null;
  const spunAt = last ? num(last.spunAtMs) : 0;
  const byUser = new Map((last?.results || []).map((r) => [String(r.id), r]));
  let phase, handNo, until = null, deadline = null, number = null, spin = null, showLast = false;
  if (rd.phase === 'waiting') {
    showLast = !!last;
    handNo = last ? last.round : rd.no;
    if (last && now < spunAt + cfg.spinMs) { phase = 'spin'; until = spunAt + cfg.spinMs; } else { phase = 'payout'; }
    if (last) { number = last.number; spin = { seed: spinSeed(o.roomId, last.round, last.number), ms: cfg.spinMs, number: last.number, startedAt: spunAt }; }
  } else {
    phase = 'betting'; handNo = rd.no; until = deadline = num(rd.phaseEndsAt);
  }
  const open = phase === 'betting' && now < num(rd.phaseEndsAt);
  const players = (rd.table || []).map((p) => {
    const id = String(p.id);
    const r = showLast ? byUser.get(id) : null;
    const bets = showLast ? plainBets(r?.bets) : plainBets(p.bets);
    const stake = bets.reduce((t, b) => t + b.amount, 0);
    return {
      id, name: p.displayName || p.username || id, avatarUrl: p.avatarUrl || null, chips: num(p.chips), bet: stake, bets,
      ready: showLast ? !!r : !!p.ready, bot: false, ether: 0, arcanaUsed: [], lastAction: null, idle: 0, result: r ? resultOf(r) : null,
    };
  });
  const me = players.find((p) => p.id === String(o.myId)) || null;
  const winners = phase === 'payout' ? players.filter((p) => p.result && p.result.net > 0).map((p) => ({ id: p.id, amount: p.result.net, payout: p.result.payout })) : null;
  return {
    mode: 'roulette', phase, handNo, omen: null, turn: null, deadline, until, config: cfg, log: [],
    history: (rd.history || []).map((h) => h.number), skipped: false, number, spin, wheel: WHEEL_ORDER, players, winners, serverNow: now,
    you: me ? {
      id: me.id, ether: 0, arcana: [], chips: me.chips, bets: me.bets.map((b) => ({ ...b })), last: (o.lastBets || []).map((b) => ({ ...b })), ready: me.ready,
      legal: { bet: open && !me.ready, confirm: open && !me.ready, clear: open && !me.ready },
    } : null,
  };
}

/**
 * @param {object} o {
 *   rpc(name, args) → Promise, roomId, myId, username, room (resumen de sala), emit(msg), errMsg(e),
 *   broadcast?(event, payload), now?, timers?, rng?, pollMs?, onFatal?(reason)
 * }
 */
export function createRouletteRoom(o) {
  const now = o.now || (() => Date.now());
  const T = o.timers || { setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a) };
  const rng = o.rng || Math.random;
  const pollBet = o.pollMs || 2000, pollWait = Math.max(pollBet, 2500);
  const errText = o.errMsg || ((e) => String(e?.message || e));
  let rd = null, offset = 0, bestRtt = Infinity, timer = null, dead = false, lastBets = [], roomSig = '', viewSig = '', errs = 0, polling = false, again = false, spinning = false, lastChatAt = 0;
  let chain = Promise.resolve();
  const srv = () => now() + offset;
  const emit = (m) => { if (!dead) try { o.emit(m); } catch (e) { console.error(e); } };

  function emitRoom() {
    if (!rd) return;
    const players = (rd.table || []).map((p) => ({ id: String(p.id), username: p.username, displayName: p.displayName || p.username, bio: p.bio || '', avatarUrl: p.avatarUrl || null, level: p.level || 1 }));
    const sig = players.map((p) => `${p.id}:${p.displayName}:${p.avatarUrl || ''}`).join('|');
    if (sig === roomSig) return;
    roomSig = sig;
    emit({ t: 'room', room: { ...(o.room || {}), id: o.roomId, mode: 'roulette', maxPlayers: o.room?.maxPlayers || 8, players, lobby: null } });
  }

  function emitView({ force = false } = {}) {
    if (!rd) return;
    const v = roundToView(rd, { nowSrv: srv(), myId: o.myId, roomId: o.roomId, lastBets });
    const sig = `${v.phase}|${v.handNo}|${rd.phaseEndsAt}|${JSON.stringify(v.players.map((p) => [p.id, p.chips, p.ready, p.bets, p.result && p.result.net]))}|${v.history[0]}|${v.you?.legal?.bet}`;
    if (!force && sig === viewSig) return;
    viewSig = sig;
    emit({ t: 'state', view: v });
  }

  function ingest(round, t0, t1) {
    if (!round) return;
    const rtt = Math.max(0, t1 - t0);
    if (rtt <= bestRtt * 1.5 + 50 || rtt < 700) { offset = num(round.serverNow) - (t0 + t1) / 2; bestRtt = Math.min(bestRtt * 1.3 + 10, rtt); }
    rd = round;
    const mine = (round.last?.results || []).find((r) => String(r.id) === String(o.myId));
    if (mine && mine.bets?.length) lastBets = plainBets(mine.bets);
    errs = 0;
    emitRoom();
    emitView();
  }

  async function call(name, args) {
    const t0 = now();
    const res = await o.rpc(name, { p_room: o.roomId, ...args });
    return { res, t0, t1: now() };
  }
  const fatal = (e) => /no est[aá]s sentado|est[aá] cerrada|no existe|sala no v[aá]lida/i.test(errText(e));

  async function refresh() {
    if (dead) return;
    if (polling) { again = true; return; }
    polling = true;
    try {
      const { res, t0, t1 } = await call('roulette_round', {});
      ingest(res?.round, t0, t1);
    } catch (e) {
      if (fatal(e)) { dead = true; clear(); o.onFatal?.(errText(e)); return; }
      errs++;
      if (errs === 3) emit({ t: 'error', error: 'Conexión inestable con la mesa…' });
    } finally { polling = false; }
    if (again && !dead) { again = false; refresh(); }
  }

  async function trySpin() {
    if (spinning || dead) return;
    spinning = true;
    try {
      const { res, t0, t1 } = await call('roulette_spin', {});
      ingest(res?.round, t0, t1);
    } catch (e) {
      if (fatal(e)) { dead = true; clear(); o.onFatal?.(errText(e)); return; }
      // «Aún se puede apostar»: el reloj local va un pelo adelantado; se reintenta enseguida.
      errs++;
    } finally { spinning = false; }
  }

  function clear() { if (timer != null) T.clearTimeout(timer); timer = null; }

  function schedule() {
    clear();
    if (dead) return;
    let delay = pollWait;
    if (rd) {
      const t = srv();
      if (rd.phase === 'waiting') {
        const spunAt = num(rd.last?.spunAtMs);
        const marks = [num(rd.opensAtMs), spunAt ? spunAt + SPIN_MS : 0].filter((m) => m > t);
        delay = Math.min(pollWait, marks.length ? Math.min(...marks) - t + 20 : pollWait);
      } else {
        const end = num(rd.phaseEndsAt);
        delay = t < end ? Math.min(pollBet, end - t + 40 + rng() * 350) : 350;
      }
    }
    timer = T.setTimeout(tick, Math.max(30, delay));
  }

  async function tick() {
    if (dead) return;
    emitView(); // transiciones de reloj (giro → pago) sin esperar a la red
    if (rd && rd.phase !== 'waiting' && srv() >= num(rd.phaseEndsAt) - 10) await trySpin(); else await refresh();
    schedule();
  }

  /** Cola de acciones del jugador: se ejecutan en orden y cada una refresca la mesa. */
  function queue(fn) { chain = chain.then(fn).catch((e) => { emit({ t: 'error', error: errText(e) }); }).then(() => refresh()).then(schedule); return chain; }

  const api = {
    async start() { await refresh(); schedule(); },
    poke() { if (!dead) { clear(); timer = T.setTimeout(tick, 120); } },
    resend() { roomSig = ''; viewSig = ''; emitRoom(); emitView({ force: true }); },
    send(msg) {
      if (dead || !msg) return;
      if (msg.t === 'bets' || msg.t === 'clear') {
        const bets = msg.t === 'clear' ? [] : (Array.isArray(msg.bets) ? msg.bets.map(cleanBet) : []);
        queue(async () => {
          await call('roulette_place_bets', { p_bets: bets });
          if (msg.ready === true) await call('roulette_ready', { p_ready: true });
          o.broadcast?.('poke', {});
        });
      } else if (msg.t === 'ready') {
        queue(async () => { await call('roulette_ready', { p_ready: msg.ready !== false }); o.broadcast?.('poke', {}); });
      }
    },
    chat(text) {
      const t = String(text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200);
      if (!t || dead) return;
      const at = now();
      if (at - lastChatAt < 500) return;
      lastChatAt = at;
      const msg = { from: o.username, text: t, at };
      emit({ t: 'chat', ...msg });
      o.broadcast?.('chat', msg);
    },
    onChat(p) {
      if (dead || !p || typeof p.text !== 'string') return;
      const text = p.text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200);
      if (!text) return;
      emit({ t: 'chat', from: String(p.from || '?').slice(0, 40), text, at: num(p.at) || now() });
    },
    destroy() { dead = true; clear(); },
    get view() { return rd ? roundToView(rd, { nowSrv: srv(), myId: o.myId, roomId: o.roomId, lastBets }) : null; },
    get offset() { return offset; },
  };
  return api;
}
export default createRouletteRoom;
