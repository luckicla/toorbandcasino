// Backend Supabase (sin red): un Supabase FALSO en memoria (canales broadcast + presencia compartidos entre clientes,
// y RPC stub) con 1 anfitrión + 1 invitado + bots jugando manos reales de Blackjack y Hold'em con los motores de shared/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { createSupabaseSocket, isHostOf } = await imp('public/js/backend/supabase-socket.js');
const { TURN_MS, BETWEEN_HANDS_MS, HEARTBEAT_MS, GRACE_MS, createHostRoom } = await imp('public/js/backend/host-room.js');
const { dataUrlToBlob } = await imp('public/js/backend/supabase-api.js').catch(() => ({}));
const { ARCANA } = await imp('shared/arcana.js');
const ENGINES = { blackjack: await imp('shared/engine/blackjack.js'), holdem: await imp('shared/engine/holdem.js') };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 8000, what = 'condición') {
  const t0 = Date.now();
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error('Tiempo agotado esperando ' + what);
    await sleep(5);
  }
}
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const HOST = { id: uuid(1), username: 'Hostia', displayName: 'Hostia', bio: '', avatarUrl: null, level: 1 };
const GUEST = { id: uuid(2), username: 'Invitada', displayName: 'Invitada', bio: '', avatarUrl: null, level: 2 };
const GUEST2 = { id: uuid(3), username: 'Tercero', displayName: 'Tercero', bio: '', avatarUrl: null, level: 1 };

/* ───────── Supabase falso ───────── */
function createFakeSupabase({ mode, roomId, hostId }) {
  const topics = new Map();                    // topic → Set<FakeChannel>
  const rpcLog = [];
  const wire = [];                             // todo lo emitido por broadcast {topic, event, payload}
  const db = {
    balances: new Map([[HOST.id, 5000], [GUEST.id, 5000], [GUEST2.id, 5000]]),
    seats: new Map(),                          // userId → { chips, buyin }
    closed: false, heartbeats: 0, syncs: [],
  };
  const base = mode === 'blackjack' ? 10 : 10;       // blackjack minBet 10 / holdem bigBlind 10
  const room = { id: roomId, name: 'Mesa de prueba', mode, private: false, players: 0, maxPlayers: 4, stakes: 'low', hostId };
  const ok = (data) => ({ data, error: null });
  const bad = (message) => ({ data: null, error: { message, code: 'P0001' } });

  const handlers = {
    get_collection: () => ok({ cards: [{ id: 'magician', level: 2, copies: 0, foil: false }, { id: 'star', level: 1, copies: 0, foil: false }], items: {}, loadout: ['magician', 'star'] }),
    get_friends: () => ok({ friends: [], incoming: [], outgoing: [] }),
    room_join: (u, a) => {
      if (a.p_room !== roomId) return bad('La sala no existe');
      if (db.closed) return bad('La sala no está disponible');
      if (!db.seats.has(u.id)) {
        const buy = Math.min(base * 100, db.balances.get(u.id));
        db.balances.set(u.id, db.balances.get(u.id) - buy);
        db.seats.set(u.id, { chips: buy, buyin: buy });
      }
      return ok({ room: { ...room, players: db.seats.size }, chips: db.seats.get(u.id).chips });
    },
    room_sync: (u, a) => {
      if (u.id !== hostId) return bad('Solo el anfitrión puede sincronizar la sala');
      if (db.closed) return bad('La sala está cerrada');
      for (const s of a.p_seats) { const seat = db.seats.get(s.user_id); if (seat) seat.chips = Math.min(s.chips, seat.buyin * 20); }
      db.syncs.push(JSON.parse(JSON.stringify(a)));
      return ok({ ok: true });
    },
    room_heartbeat: (u) => { db.heartbeats++; return u.id === hostId ? ok({ ok: true }) : bad('Solo el anfitrión puede hacer esto'); },
    room_close: (u) => { if (u.id !== hostId) return bad('Solo el anfitrión puede hacer esto'); db.closed = true; return ok({ ok: true }); },
    room_leave: (u) => {
      const s = db.seats.get(u.id);
      let refunded = 0;
      if (s) { refunded = s.chips; db.balances.set(u.id, db.balances.get(u.id) + refunded); db.seats.delete(u.id); }
      if (u.id === hostId) db.closed = true;
      return ok({ refunded, balance: db.balances.get(u.id) });
    },
  };

  class FakeChannel {
    constructor(topic, opts, client) { this.topic = topic; this.client = client; this.key = opts?.config?.presence?.key; this.self = !!opts?.config?.broadcast?.self; this.bc = new Map(); this.pr = []; this.meta = null; this.on_ = false; }
    on(type, filter, fn) {
      if (type === 'broadcast') { if (!this.bc.has(filter.event)) this.bc.set(filter.event, []); this.bc.get(filter.event).push(fn); }
      else if (type === 'presence') this.pr.push({ event: filter.event, fn });
      return this;
    }
    subscribe(cb) {
      setImmediate(() => {
        if (!topics.has(this.topic)) topics.set(this.topic, new Set());
        topics.get(this.topic).add(this);
        this.on_ = true;
        cb?.('SUBSCRIBED');
      });
      return this;
    }
    peers() { return [...(topics.get(this.topic) || [])]; }
    send({ type, event, payload }) {
      assert.equal(type, 'broadcast');
      if (!this.on_) return Promise.resolve('error');
      const copy = JSON.parse(JSON.stringify(payload ?? {}));
      wire.push({ topic: this.topic, event, payload: copy, from: this.key });
      for (const p of this.peers()) {
        if (p === this && !this.self) continue;
        setImmediate(() => { if (p.on_) for (const fn of p.bc.get(event) || []) fn({ type: 'broadcast', event, payload: JSON.parse(JSON.stringify(copy)) }); });
      }
      return Promise.resolve('ok');
    }
    emitPresence(event, key) {
      for (const p of this.peers()) setImmediate(() => { for (const h of p.pr) if (h.event === event) h.fn({ key, event }); });
    }
    track(meta) {
      const first = !this.meta;
      this.meta = meta;
      if (first) this.emitPresence('join', this.key);
      this.emitPresence('sync', this.key);
      return Promise.resolve('ok');
    }
    presenceState() {
      const out = {};
      for (const p of this.peers()) if (p.meta) out[p.key] = [p.meta];
      return out;
    }
    async unsubscribe() {
      if (!this.on_) return 'ok';
      this.on_ = false;
      const peers = this.peers();
      topics.get(this.topic)?.delete(this);
      for (const p of peers) if (p !== this) setImmediate(() => { for (const h of p.pr) if (h.event === 'leave' || h.event === 'sync') h.fn({ key: this.key, event: h.event }); });
      return 'ok';
    }
  }

  function newClient(user) {
    return {
      user,
      channel: (topic, opts) => new FakeChannel(topic, opts, user),
      removeChannel: (ch) => ch.unsubscribe(),
      rpc: async (name, args) => {
        rpcLog.push({ user: user.id, name, args });
        await Promise.resolve();
        const h = handlers[name];
        return h ? h(user, args) : bad('rpc sin stub: ' + name);
      },
      from: (table) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === 'rooms' ? { bots: true } : null, error: null }) }) }) }),
    };
  }
  return { newClient, rpcLog, wire, db, room };
}

/** Un «navegador»: socket Supabase del usuario con su cliente falso y registro de mensajes. */
function browser(fake, user, { mode, timing, guestTiming } = {}) {
  const client = fake.newClient(user);
  const socket = createSupabaseSocket({
    getClient: async () => client, getUser: () => user, timing, guestTiming,
    loadEngine: async (m) => ENGINES[m], loadArcana: async () => ARCANA,
  });
  const got = { room: [], state: [], events: [], chat: [], left: [], error: [], presence: [] };
  socket.on('*', (m) => { got[m.t]?.push(m); });
  const me = { act: [] };
  /** Juega «a lo humano»: siempre actúa cuando es su turno (apuesta 20 en Blackjack para distinguirlo de un timeout). */
  me.autoplay = () => socket.on('state', ({ view }) => {
    if (!view || !view.you) return;
    const l = view.you.legal || {};
    let a = null;
    if (mode === 'blackjack') {
      if (view.phase === 'betting' && l.bet) a = { type: 'bet', amount: 20 };
      else if (view.phase === 'playing' && view.turn === user.id) a = l.hit && (view.players.find((p) => p.id === user.id)?.hand?.total ?? 21) < 15 ? { type: 'hit' } : { type: 'stand' };
    } else if (view.turn === user.id) a = l.check ? { type: 'check' } : { type: 'fold' }; // prudente: no se arruina contra los bots durante la prueba
    if (!a) return;
    const key = view.handNo + ':' + view.phase + ':' + JSON.stringify(a) + ':' + (view.log?.length ?? 0);
    if (me.last === key) return;
    me.last = key;
    me.act.push(a);
    socket.act(a);
  });
  return { socket, client, got, me, user };
}

const FAST = { lobbyMs: 0, turnMs: 400, betweenHandsMs: 40, botDelay: [1, 3], startDelayMs: 10, graceMs: 150 };
const GFAST = { joinRetryMs: 40, joinTimeoutMs: 1500, leaveWaitMs: 400, heartbeatMs: 60, hostReturnMs: 300 };

async function seatHostAndGuest(mode, { guestAutoplay = true, hostAutoplay = true } = {}) {
  const roomId = uuid(900 + (mode === 'holdem' ? 1 : 0));
  const fake = createFakeSupabase({ mode, roomId, hostId: HOST.id });
  const host = browser(fake, HOST, { mode, timing: FAST, guestTiming: GFAST });
  const guest = browser(fake, GUEST, { mode, timing: FAST, guestTiming: GFAST });
  if (hostAutoplay) host.me.autoplay();
  if (guestAutoplay) guest.me.autoplay();
  host.socket.send({ t: 'join', roomId });
  await until(() => host.got.state.length, 4000, 'estado del anfitrión');
  guest.socket.send({ t: 'join', roomId });
  await until(() => guest.got.room.length && guest.got.state.length, 4000, 'sala/estado del invitado');
  return { fake, host, guest, roomId };
}

/* ───────── pruebas ───────── */
test('constantes fieles al servidor Node (turno 25 s, 4 s entre manos, latido 30 s)', () => {
  assert.equal(TURN_MS, 25_000);
  assert.equal(BETWEEN_HANDS_MS, 4_000);
  assert.equal(HEARTBEAT_MS, 30_000);
  assert.equal(GRACE_MS, 60_000);
});

test('isHostOf reconoce hostId, y el código solo visible para el creador', () => {
  assert.equal(isHostOf({ hostId: HOST.id }, HOST.id), true);
  assert.equal(isHostOf({ hostId: HOST.id }, GUEST.id), false);
  assert.equal(isHostOf({ code: 'ABC234' }, GUEST.id), true);
  assert.equal(isHostOf({}, GUEST.id), false);
});

for (const mode of ['blackjack', 'holdem']) {
  test(`${mode}: anfitrión + invitado + bots juegan varias manos; el invitado recibe state/events y sus acciones llegan`, async () => {
    const { fake, host, guest, roomId } = await seatHostAndGuest(mode);
    try {
      // el invitado recibe la sala con humanos y bots
      const room = guest.got.room.at(-1).room;
      assert.equal(room.mode, mode);
      assert.ok(room.players.some((p) => p.id === HOST.id && p.username === 'Hostia'));
      assert.ok(room.players.some((p) => p.id === GUEST.id && p.username === 'Invitada' && p.level === 2));
      assert.ok(room.players.some((p) => p.bot), 'hay bots de relleno');

      // varias manos completas
      await until(() => Math.max(...guest.got.state.map((m) => m.view.handNo || 0)) >= 3, 20000, 'tres manos');
      for (const m of guest.got.state.slice(0, 40)) {
        assert.equal(m.view.mode, mode);
        assert.equal(m.view.you.id, GUEST.id, 'cada invitado solo recibe su propia vista');
        assert.equal(typeof m.view.serverNow, 'number');
      }
      assert.ok(guest.got.events.length > 0 && Array.isArray(guest.got.events[0].events), 'recibe events');
      assert.ok(guest.got.events.some((m) => m.events.some((e) => e.type === 'deal' || e.type === 'omen')), 'events de reparto/presagio');

      // sus acciones llegan al anfitrión y se aplican (20 ≠ apuesta mínima del timeout)
      assert.ok(guest.me.act.length > 0, 'el invitado ha actuado');
      if (mode === 'blackjack') {
        assert.ok(guest.got.state.some((m) => m.view.players.find((p) => p.id === GUEST.id)?.bet === 20), 'su apuesta de 20 se aplicó');
        assert.ok(fake.wire.some((w) => w.event === 'act' && w.from === GUEST.id && w.payload.action.type === 'bet' && w.payload.userId === GUEST.id));
      } else {
        assert.ok(fake.wire.some((w) => w.event === 'act' && w.from === GUEST.id));
        assert.ok(guest.got.state.some((m) => { const p = m.view.players.find((x) => x.id === GUEST.id); return p && p.lastAction && /check|call|fold|pas|igual|retir/i.test(String(p.lastAction.type ?? p.lastAction)); }), 'se ve su última acción');
      }
      // anfitrión e invitado ven la misma mano; el anfitrión no recibe la vista del invitado
      assert.ok(host.got.state.every((m) => m.view.you.id === HOST.id));

      // room_sync tras cada mano (solo humanos, con resultados), y latidos
      await until(() => fake.db.syncs.length >= 3, 5000, 'room_sync');
      const withResults = fake.db.syncs.filter((s) => s.p_results.length);
      assert.ok(withResults.length >= 2, 'resultados por mano');
      for (const s of withResults) {
        assert.ok(s.p_seats.every((x) => [HOST.id, GUEST.id].includes(x.user_id) && Number.isFinite(x.chips)), 'solo usuarios reales en p_seats');
        assert.ok(s.p_results.every((r) => typeof r.won === 'boolean' && Number.isFinite(r.pot) && [HOST.id, GUEST.id].includes(r.user_id)));
      }
      assert.ok(fake.rpcLog.filter((c) => c.name === 'room_sync').every((c) => c.user === HOST.id && c.args.p_room === roomId), 'solo el host sincroniza');
      await until(() => fake.db.heartbeats >= 2, 3000, 'room_heartbeat');
      assert.ok(fake.rpcLog.some((c) => c.name === 'room_join' && c.user === GUEST.id), 'buy-in por room_join de cada jugador');

      // chat de ida y vuelta
      guest.socket.chat('hola mesa');
      await until(() => host.got.chat.some((m) => m.text === 'hola mesa' && m.from === 'Invitada') && guest.got.chat.some((m) => m.text === 'hola mesa'), 3000, 'chat');

      // el invitado se va: el host guarda sus fichas y luego cobra con room_leave
      const before = fake.db.balances.get(GUEST.id);
      guest.socket.leave();
      const left = await until(() => guest.got.left[0], 4000, 'left del invitado');
      assert.equal(left.reason, 'leave');
      assert.ok(left.refunded > 0, 'refunded=' + left.refunded + ' syncs=' + JSON.stringify(fake.db.syncs.slice(-2)));
      assert.equal(fake.db.balances.get(GUEST.id), before + left.refunded);
      assert.equal(fake.db.seats.has(GUEST.id), false);
      assert.equal(guest.socket.room, null);
      const lastRoom = host.got.room.at(-1).room;
      assert.ok(!lastRoom.players.some((p) => p.id === GUEST.id), 'el host actualiza la sala');
    } finally {
      await host.socket.disconnect(); await guest.socket.disconnect();
    }
  });

  test(`${mode}: al irse el anfitrión llega «closed» al invitado y ambos cobran`, async () => {
    const { fake, host, guest } = await seatHostAndGuest(mode);
    try {
      await until(() => guest.got.state.length >= 3, 4000);
      const gBefore = fake.db.balances.get(GUEST.id);
      host.socket.leave();
      await until(() => fake.wire.some((w) => w.event === 'closed'), 4000, 'broadcast closed');
      const left = await until(() => guest.got.left[0], 4000, 'left del invitado');
      assert.equal(left.reason, 'closed');
      assert.ok(left.refunded > 0 && fake.db.balances.get(GUEST.id) === gBefore + left.refunded);
      await until(() => host.got.left[0], 3000, 'left del host');
      assert.equal(fake.db.closed, true);
      assert.ok(fake.rpcLog.some((c) => c.name === 'room_close' && c.user === HOST.id));
      assert.equal(fake.db.seats.size, 0, 'nadie queda sentado');
      // room_sync del cierre antes de room_close
      const iClose = fake.rpcLog.findIndex((c) => c.name === 'room_close');
      assert.ok(fake.rpcLog.slice(0, iClose).some((c) => c.name === 'room_sync'));
    } finally {
      await host.socket.disconnect(); await guest.socket.disconnect();
    }
  });
}

test('un invitado pasivo es sustituido por timeoutAction y expulsado tras 3 timeouts (afk) cobrando sus fichas', async () => {
  const { fake, host, guest } = await seatHostAndGuest('blackjack', { guestAutoplay: false });
  try {
    const left = await until(() => guest.got.left[0], 12000, 'expulsión por inactividad');
    assert.equal(left.reason, 'afk');
    assert.ok(guest.got.error.some((m) => /inactividad/.test(m.error)));
    assert.ok(left.refunded > 0);
    assert.equal(fake.db.seats.has(GUEST.id), false);
    assert.ok(host.got.state.length > 3, 'la mesa siguió viva');
  } finally { await host.socket.disconnect(); await guest.socket.disconnect(); }
});

test('si el anfitrión no responde, el invitado avisa y recupera su buy-in', async () => {
  const roomId = uuid(910);
  const fake = createFakeSupabase({ mode: 'blackjack', roomId, hostId: HOST.id });
  const guest = browser(fake, GUEST, { mode: 'blackjack', timing: FAST, guestTiming: { ...GFAST, joinTimeoutMs: 300 } });
  const start = fake.db.balances.get(GUEST.id);
  guest.socket.send({ t: 'join', roomId });
  const err = await until(() => guest.got.error[0], 3000, 'error');
  assert.match(err.error, /anfitrión/);
  await until(() => guest.got.left[0], 3000, 'left');
  assert.equal(fake.db.balances.get(GUEST.id), start, 'buy-in devuelto');
  await guest.socket.disconnect();
});

test('un segundo invitado entra con la mesa en marcha y no ve cartas ajenas', async () => {
  const { fake, host, guest } = await seatHostAndGuest('holdem');
  const g2 = browser(fake, GUEST2, { mode: 'holdem', timing: FAST, guestTiming: GFAST });
  g2.me.autoplay();
  try {
    g2.socket.send({ t: 'join', roomId: guest.socket.room });
    await until(() => g2.got.state.length >= 2, 4000, 'estado del segundo invitado');
    await until(() => g2.got.state.some((m) => m.view.handNo >= 2), 15000, 'segunda mano');
    let hidden = 0;
    for (const m of g2.got.state) {
      assert.equal(m.view.you.id, GUEST2.id);
      for (const p of m.view.players) if (p.id !== GUEST2.id && Array.isArray(p.cards) && p.cards.length && p.cards.every((c) => c === null)) hidden++;
    }
    assert.ok(hidden > 0, 'las cartas ajenas llegan ocultas (null)');
    assert.ok(host.got.room.at(-1).room.players.filter((p) => !p.bot).length === 3);
  } finally { await host.socket.disconnect(); await guest.socket.disconnect(); await g2.socket.disconnect(); }
});

test('sala de espera: la mano espera al primer humano 10 s o a que todos estén listos; quien entra con la partida en marcha no la para', async () => {
  const roomId = uuid(920);
  const fake = createFakeSupabase({ mode: 'blackjack', roomId, hostId: HOST.id });
  const LOBBY = { ...FAST, lobbyMs: 1500 };
  const host = browser(fake, HOST, { mode: 'blackjack', timing: LOBBY, guestTiming: GFAST });
  const guest = browser(fake, GUEST, { mode: 'blackjack', timing: LOBBY, guestTiming: GFAST });
  const g2 = browser(fake, GUEST2, { mode: 'blackjack', timing: LOBBY, guestTiming: GFAST });
  const handNo = (b) => Math.max(0, ...b.got.state.map((m) => m.view.handNo || 0));
  try {
    host.socket.send({ t: 'join', roomId });
    const r0 = await until(() => host.got.room.find((m) => m.room.lobby), 4000, 'room con espera');
    assert.ok(r0.room.lobby.until > Date.now() && r0.room.lobby.until - r0.room.lobby.serverNow <= 1500);
    guest.socket.send({ t: 'join', roomId });
    await until(() => guest.got.room.some((m) => m.room.lobby), 4000, 'el invitado ve la espera');
    await sleep(400); // muy por encima del arranque normal (10 ms)
    assert.equal(handNo(host), 0, 'sin mano durante la espera');
    assert.equal(handNo(guest), 0);
    // todos listos adelanta el comienzo (antes de que venza el plazo)
    host.socket.ready();
    await until(() => guest.got.room.some((m) => m.room.lobby?.ready.includes(HOST.id)), 3000, 'ready del anfitrión difundido');
    assert.equal(handNo(host), 0, 'falta el invitado');
    guest.socket.ready();
    await until(() => guest.got.room.at(-1).room.lobby === null, 3000, 'fin de la espera');
    await until(() => handNo(guest) >= 1, 3000, 'primera mano');
    // entra un tercero con la mano en marcha: sin espera y los demás siguen jugando
    const before = handNo(host);
    g2.socket.send({ t: 'join', roomId });
    const rg = await until(() => g2.got.room.at(-1), 4000, 'sala del tercero');
    assert.equal(rg.room.lobby, null);
    assert.ok(rg.room.players.some((p) => p.id === GUEST2.id));
    await until(() => g2.got.state.length, 3000, 'estado del tercero');
    host.socket.ready(); // sin espera: se ignora
    await until(() => handNo(host) > before, 8000, 'la mesa sigue');
    assert.ok(!host.got.error.length && !g2.got.error.length);
  } finally { await host.socket.disconnect(); await guest.socket.disconnect(); await g2.socket.disconnect(); }

  // sin nadie listo, la espera vence sola
  const roomId2 = uuid(921);
  const fake2 = createFakeSupabase({ mode: 'blackjack', roomId: roomId2, hostId: HOST.id });
  const solo = browser(fake2, HOST, { mode: 'blackjack', timing: { ...FAST, lobbyMs: 300 }, guestTiming: GFAST });
  try {
    solo.socket.send({ t: 'join', roomId: roomId2 });
    await until(() => solo.got.room.some((m) => m.room.lobby), 4000);
    await until(() => solo.got.room.at(-1).room.lobby === null, 3000, 'vencimiento');
    await until(() => handNo(solo) >= 1, 3000, 'mano tras la espera');
  } finally { await solo.socket.disconnect(); }
});

test('motor incompleto o apuestas inválidas: createHostRoom lo rechaza', () => {
  assert.throws(() => createHostRoom({ room: { mode: 'holdem', stakes: 'low', maxPlayers: 4 }, hostId: 'x', engine: {}, send() {}, rpc() {} }), /incompleto/);
  assert.throws(() => createHostRoom({ room: { mode: 'holdem', stakes: 'nope', maxPlayers: 4 }, hostId: 'x', engine: ENGINES.holdem, send() {}, rpc() {} }), /Apuestas/);
});

for (const [mode, given, want] of [['blackjack', undefined, 'all'], ['holdem', undefined, 'none'], ['blackjack', 'none', 'none'], ['holdem', 'one', 'one'], ['holdem', 'rara', 'none']]) {
  test(`host-room (${mode}, reveal ${given}): la regla llega al resumen, a la config del motor y a las vistas`, async () => {
    const sent = [];
    const room = createHostRoom({
      room: { id: uuid(800), name: 'x', mode, private: false, maxPlayers: 4, stakes: 'low', bots: true, reveal: given },
      hostId: HOST.id, engine: ENGINES[mode], arcana: [], timing: FAST, send: (m) => sent.push(m), rpc: async () => ({}),
    });
    room.addPlayer(HOST.id, { username: 'Hostia', displayName: 'Hostia', chips: 1000, arcana: [] });
    await until(() => room.state && room.state.handNo >= 1, 4000, 'primera mano');
    room.halt();
    assert.equal(room.state.config.reveal, want);
    assert.equal(sent.find((m) => m.t === 'room').room.reveal, want);
    assert.equal(ENGINES[mode].view(room.state, HOST.id).config.reveal, want);
  });
}

for (const [given, want] of [[undefined, { id: 'grabado', exotic: false }], [{ id: 'hielo', exotic: true }, { id: 'hielo', exotic: true }], [{ id: 'talavera' }, { id: 'talavera', exotic: false }], ['mal', { id: 'grabado', exotic: false }]]) {
  test(`host-room (baraja ${JSON.stringify(given)}): llega en el resumen y en el mensaje room`, async () => {
    const sent = [];
    const room = createHostRoom({
      room: { id: uuid(801), name: 'x', mode: 'blackjack', private: false, maxPlayers: 4, stakes: 'low', bots: true, deck: given },
      hostId: HOST.id, engine: ENGINES.blackjack, arcana: [], timing: FAST, send: (m) => sent.push(m), rpc: async () => ({}),
    });
    room.addPlayer(HOST.id, { username: 'Hostia', displayName: 'Hostia', chips: 1000, arcana: [] });
    await until(() => sent.some((m) => m.t === 'room'), 4000, 'mensaje room');
    room.halt();
    assert.deepEqual(sent.find((m) => m.t === 'room').room.deck, want);
  });
}

test('dataUrlToBlob (avatar): acepta png/jpeg/webp y rechaza el resto', async () => {
  if (!dataUrlToBlob) return; // supabase-api necesita ../api.js, que en Node carga igual; si no, se omite
  const b = dataUrlToBlob('data:image/webp;base64,UklGRg==');
  assert.equal(b.type, 'image/webp');
  assert.equal(b.size, 4);
  assert.throws(() => dataUrlToBlob('data:text/html;base64,PGI+'), /PNG, JPEG o WebP/);
});

for (const mode of ['blackjack', 'holdem']) {
  for (const [given, want] of [[undefined, false], [false, false], [true, true], ['si', false]]) {
    test(`host-room (${mode}, Presagio ${JSON.stringify(given)}): ${want ? 'activo' : 'apagado'} en el resumen, la config y las vistas`, async () => {
      const sent = [];
      const room = createHostRoom({
        room: { id: uuid(802), name: 'x', mode, private: false, maxPlayers: 4, stakes: 'low', bots: true, omen: given },
        hostId: HOST.id, engine: ENGINES[mode], arcana: [], timing: FAST, send: (m) => sent.push(m), rpc: async () => ({}),
      });
      room.addPlayer(HOST.id, { username: 'Hostia', displayName: 'Hostia', chips: 1000, arcana: [] });
      await until(() => room.state && room.state.handNo >= 1, 4000, 'primera mano');
      room.halt();
      assert.equal(room.state.config.omen, want);
      assert.equal(sent.find((m) => m.t === 'room').room.omen, want);
      assert.equal(!!ENGINES[mode].view(room.state, HOST.id).omen, want);
    });
  }
}
