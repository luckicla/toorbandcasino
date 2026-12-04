// Recargar la página (F5) en una sala online con el backend Supabase (falso, en memoria):
// el invitado se reengancha sin duplicarse ni cobrarse otra vez; el anfitrión restaura la partida desde el almacenamiento
// del navegador y los invitados ven una espera de 30 s; si no vuelve, cierre normal y cada uno cobra.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { createSupabaseSocket } = await imp('public/js/backend/supabase-socket.js');
const { createHostRoom, HOST_RETURN_MS } = await imp('public/js/backend/host-room.js').then((m) => ({ ...m, HOST_RETURN_MS: m.HOST_RETURN_MS }));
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

/* ───────── Supabase falso (como el de supabase-host.test.js + presencia realista, kill() y room_settle) ───────── */
function createFakeSupabase({ mode, roomId, hostId }) {
  const topics = new Map();
  const rpcLog = [];
  const wire = [];
  const db = { balances: new Map([[HOST.id, 5000], [GUEST.id, 5000]]), seats: new Map(), closed: false, heartbeats: 0, syncs: [] };
  const room = { id: roomId, name: 'Mesa de prueba', mode, private: false, players: 0, maxPlayers: 4, stakes: 'low', hostId };
  const ok = (data) => ({ data, error: null });
  const bad = (message) => ({ data: null, error: { message, code: 'P0001' } });
  const base = 10;
  const refund = (uid) => { const s = db.seats.get(uid); let r = 0; if (s) { r = s.chips; db.balances.set(uid, db.balances.get(uid) + r); db.seats.delete(uid); } return r; };

  const handlers = {
    get_collection: () => ok({ cards: [{ id: 'magician', level: 2 }, { id: 'star', level: 1 }], items: {}, loadout: ['magician', 'star'] }),
    get_friends: () => ok({ friends: [], incoming: [], outgoing: [] }),
    me: (u) => ok({ id: u.id, username: u.username, balance: db.balances.get(u.id) }),
    room_join: (u, a) => {
      if (a.p_room !== roomId) return bad('La sala no existe');
      if (!db.seats.has(u.id)) {
        if (db.closed) return bad('La sala no está disponible');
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
      const refunded = refund(u.id);
      if (u.id === hostId) db.closed = true;
      return ok({ refunded, balance: db.balances.get(u.id) });
    },
    room_settle: (u, a) => {
      if (u.id !== hostId) return bad('Solo el anfitrión puede hacer esto');
      if (a.p_user === hostId) return bad('El anfitrión sale con room_leave');
      return ok({ refunded: refund(a.p_user) });
    },
  };

  class FakeChannel {
    constructor(topic, opts, client) { this.topic = topic; this.client = client; this.key = opts?.config?.presence?.key; this.bc = new Map(); this.pr = []; this.meta = null; this.on_ = false; client.channels.add(this); }
    on(type, filter, fn) {
      if (type === 'broadcast') { if (!this.bc.has(filter.event)) this.bc.set(filter.event, []); this.bc.get(filter.event).push(fn); }
      else if (type === 'presence') this.pr.push({ event: filter.event, fn });
      return this;
    }
    subscribe(cb) {
      setImmediate(() => {
        if (this.client.dead) return;
        if (!topics.has(this.topic)) topics.set(this.topic, new Set());
        const others = [...topics.get(this.topic)].filter((p) => p.meta);
        topics.get(this.topic).add(this);
        this.on_ = true;
        cb?.('SUBSCRIBED');
        // como Supabase: al suscribirse llegan los `join` de los que ya estaban presentes
        setImmediate(() => { for (const p of others) for (const h of this.pr) if (h.event === 'join' || h.event === 'sync') h.fn({ key: p.key, event: h.event }); });
      });
      return this;
    }
    peers() { return [...(topics.get(this.topic) || [])]; }
    send({ type, event, payload }) {
      assert.equal(type, 'broadcast');
      if (!this.on_ || this.client.dead) return Promise.resolve('error');
      const copy = JSON.parse(JSON.stringify(payload ?? {}));
      wire.push({ topic: this.topic, event, payload: copy, from: this.key });
      for (const p of this.peers()) {
        if (p === this) continue;
        setImmediate(() => { if (p.on_) for (const fn of p.bc.get(event) || []) fn({ type: 'broadcast', event, payload: JSON.parse(JSON.stringify(copy)) }); });
      }
      return Promise.resolve('ok');
    }
    emitPresence(event, key) { for (const p of this.peers()) setImmediate(() => { for (const h of p.pr) if (h.event === event) h.fn({ key, event }); }); }
    track(meta) {
      const first = !this.meta;
      this.meta = meta;
      if (first) this.emitPresence('join', this.key);
      this.emitPresence('sync', this.key);
      return Promise.resolve('ok');
    }
    presenceState() { const out = {}; for (const p of this.peers()) if (p.meta) (out[p.key] ||= []).push(p.meta); return out; }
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
    const client = {
      user, dead: false, channels: new Set(),
      channel: (topic, opts) => new FakeChannel(topic, opts, client),
      removeChannel: (ch) => ch.unsubscribe(),
      rpc: async (name, args) => {
        if (client.dead) return { data: null, error: { message: 'Failed to fetch' } };
        rpcLog.push({ user: user.id, name, args });
        await Promise.resolve();
        const h = handlers[name];
        return h ? h(user, args) : bad('rpc sin stub: ' + name);
      },
      auth: { getSession: async () => ({ data: { session: { user: { id: user.id } } } }) },
      from: (table) => ({
        select: () => {
          const rows = table === 'room_seats' && db.seats.has(user.id) ? [{ room_id: roomId }] : [];
          const res = { data: rows, error: null };
          return { eq: () => ({ maybeSingle: async () => ({ data: table === 'rooms' ? { bots: true } : null, error: null }) }), then: (f, r) => Promise.resolve(res).then(f, r) };
        },
      }),
      /** La pestaña muere de golpe: se cae el canal (presencia `leave`) y ya no hay red ni RPC. */
      kill() { client.dead = true; for (const ch of client.channels) ch.unsubscribe(); },
    };
    return client;
  }
  return { newClient, rpcLog, wire, db, room };
}

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, _m: m }; };
/** Un «navegador»: socket Supabase del usuario con su cliente falso, registro de mensajes y su almacenamiento (la sesión sobrevive a F5). */
function browser(fake, user, { mode, timing, guestTiming, storage = { session: mem(), local: mem() } } = {}) {
  const client = fake.newClient(user);
  const socket = createSupabaseSocket({
    getClient: async () => client, getUser: () => user, timing, guestTiming, storage,
    loadEngine: async (m) => ENGINES[m], loadArcana: async () => ARCANA,
  });
  const got = { room: [], state: [], events: [], chat: [], left: [], error: [], host: [] };
  socket.on('*', (m) => { got[m.t]?.push(m); });
  const me = { act: [] };
  me.autoplay = () => socket.on('state', ({ view }) => {
    if (!view || !view.you) return;
    const l = view.you.legal || {};
    let a = null;
    if (mode === 'blackjack') {
      if (view.phase === 'betting' && l.bet) a = { type: 'bet', amount: 20 };
      else if (view.phase === 'playing' && view.turn === user.id) a = l.hit && (view.players.find((p) => p.id === user.id)?.hand?.total ?? 21) < 15 ? { type: 'hit' } : { type: 'stand' };
    } else if (view.turn === user.id) a = l.check ? { type: 'check' } : { type: 'fold' };
    if (!a) return;
    const key = view.handNo + ':' + view.phase + ':' + JSON.stringify(a) + ':' + (view.log?.length ?? 0);
    if (me.last === key) return;
    me.last = key;
    me.act.push(a);
    socket.act(a);
  });
  return { socket, client, got, me, user, storage };
}
/** F5: la pestaña vieja muere sin avisar (pagehide guarda la partida del anfitrión) y no queda nada de ella en marcha. */
async function die(b) {
  b.socket._pagehide?.();
  b.client.kill();
  if (b.socket._halt) b.socket._halt(); else b.socket.disconnect();
}

const FAST = { lobbyMs: 0, turnMs: 400, betweenHandsMs: 40, botDelay: [1, 3], startDelayMs: 10, graceMs: 150 };
const GFAST = { joinRetryMs: 40, joinTimeoutMs: 1500, leaveWaitMs: 400, heartbeatMs: 60, hostReturnMs: 1200, presenceSettleMs: 100 };

async function seat(mode, { guestAutoplay = true, hostAutoplay = true } = {}) {
  const roomId = uuid(mode === 'holdem' ? 801 : 800);
  const fake = createFakeSupabase({ mode, roomId, hostId: HOST.id });
  const host = browser(fake, HOST, { mode, timing: FAST, guestTiming: GFAST });
  const guest = browser(fake, GUEST, { mode, timing: FAST, guestTiming: GFAST });
  if (hostAutoplay) host.me.autoplay();
  if (guestAutoplay) guest.me.autoplay();
  host.socket.send({ t: 'join', roomId });
  await until(() => host.got.state.length, 4000, 'estado del anfitrión');
  guest.socket.send({ t: 'join', roomId });
  await until(() => guest.got.room.length && guest.got.state.length, 4000, 'sala/estado del invitado');
  return { fake, host, guest, roomId, mode };
}
const reopen = (fake, old, mode, extra = {}) => {
  const b = browser(fake, old.user, { mode, timing: FAST, guestTiming: GFAST, storage: old.storage, ...extra });
  b.me.autoplay();
  return b;
};
const handNo = (b) => Math.max(0, ...b.got.state.map((m) => m.view.handNo || 0));

/* ───────── (a) el invitado recarga ───────── */
for (const mode of ['blackjack', 'holdem']) {
  test(`${mode}: el invitado recarga (F5): room_join idempotente, el host lo reconoce y le reenvía sala + estado, sin duplicar ni cobrar otra vez`, async () => {
    const { fake, host, guest, roomId } = await seat(mode);
    const live = [host];
    try {
      await until(() => handNo(guest) >= 1, 8000, 'primera mano');
      const paid = 5000 - fake.db.balances.get(GUEST.id);
      assert.ok(paid > 0);
      for (let i = 0; i < 3; i++) {
        const old = live.length > 1 ? live.pop() : guest;
        await die(old);
        const g2 = reopen(fake, guest, mode);
        live.push(g2);
        g2.socket.send({ t: 'join', roomId });
        await until(() => g2.got.room.length && g2.got.state.length, 4000, `sala/estado tras recarga ${i + 1}`);
        assert.equal(g2.got.room.at(-1).room.players.filter((p) => p.id === GUEST.id).length, 1, 'sentado una sola vez');
        assert.equal(g2.got.state[0].view.you.id, GUEST.id);
        assert.equal(5000 - fake.db.balances.get(GUEST.id), paid, 'no se le cobra otro buy-in');
        assert.equal(fake.db.seats.size, 2);
        assert.deepEqual(host.socket._hostRoom().humanIds().sort(), [HOST.id, GUEST.id].sort(), 'el host no lo duplica');
        // la partida sigue: llegan manos nuevas y no se le retira
        const h0 = handNo(g2);
        await until(() => handNo(g2) > h0, 8000, 'la partida sigue');
        assert.equal(g2.got.left.length, 0);
        // (un «Ya has apostado.» del autoplay de pruebas es un duplicado RECHAZADO por el motor: correcto)
        assert.deepEqual(g2.got.error.filter((e) => /No estás en una sala|inactividad|llena|No se pudo/.test(e.error)), []);
      }
      assert.equal(host.got.left.length, 0);
      assert.equal(fake.db.closed, false);
    } finally { for (const b of live) await b.socket.disconnect(); await guest.socket.disconnect(); }
  });
}

test('el invitado recarga y la presencia `leave` del viejo llega DESPUÉS del `join` del nuevo: el host no lo retira', async () => {
  const { fake, host, guest, roomId } = await seat('blackjack');
  let g2;
  try {
    await until(() => handNo(guest) >= 1, 8000);
    g2 = reopen(fake, guest, 'blackjack');
    g2.socket.send({ t: 'join', roomId });
    await until(() => g2.got.state.length, 4000);
    await die(guest);                      // el viejo se va cuando el nuevo ya está
    await sleep(FAST.graceMs * 3);
    assert.deepEqual(host.socket._hostRoom().humanIds().sort(), [HOST.id, GUEST.id].sort(), 'sigue sentado pasada la gracia');
    assert.equal(g2.got.left.length, 0);
    assert.equal(fake.db.seats.has(GUEST.id), true);
  } finally { await host.socket.disconnect(); await g2?.socket.disconnect(); }
});

/* ───────── (b) el anfitrión recarga ───────── */
for (const mode of ['blackjack', 'holdem']) {
  test(`${mode}: el anfitrión recarga: restaura la partida desde el almacenamiento, los invitados ven la espera y todo sigue sin cerrar la sala`, async () => {
    const { fake, host, guest, roomId } = await seat(mode);
    let host2;
    try {
      await until(() => handNo(guest) >= 2, 12000, 'dos manos');
      host.socket._pagehide?.();
      const before = JSON.parse(JSON.stringify(host.socket._hostRoom().state));
      const stBefore = guest.got.state.length;
      await die(host);
      // los invitados ven el aviso con cuenta atrás y la mesa congelada (no llegan estados)
      const w = await until(() => guest.got.host.find((m) => m.state === 'reconnecting'), 3000, 'aviso «El anfitrión se está reconectando…»');
      assert.equal(w.ms, GFAST.hostReturnMs);
      assert.ok(w.until > Date.now());
      await sleep(150);
      assert.ok(guest.got.state.length - stBefore <= 1, 'mesa congelada mientras el anfitrión no está');

      host2 = reopen(fake, host, mode);
      host2.socket.send({ t: 'join', roomId });
      await until(() => host2.got.state.length, 4000, 'estado del anfitrión restaurado');
      const hr = host2.socket._hostRoom();
      assert.equal(hr.restored, true, 'restaurado, no partida nueva');
      assert.ok(hr.state.handNo >= before.handNo);
      assert.deepEqual(hr.state.players.map((p) => p.id).sort(), before.players.map((p) => p.id).sort(), 'mismos jugadores y bots');
      assert.deepEqual(hr.humanIds().sort(), [HOST.id, GUEST.id].sort());
      await until(() => guest.got.host.some((m) => m.state === 'back'), 3000, 'aviso de vuelta');
      // la partida continúa para el invitado, que no pierde asiento ni cobra de más
      const h0 = handNo(guest);
      await until(() => handNo(guest) > h0, 10000, 'sigue la partida');
      assert.equal(guest.got.left.length, 0);
      assert.equal(fake.db.closed, false);
      assert.equal(fake.rpcLog.filter((c) => c.name === 'room_close').length, 0);
      assert.equal(fake.rpcLog.filter((c) => c.name === 'room_leave').length, 0);
      assert.equal(fake.db.seats.size, 2);
      // el turno vuelve con plazo futuro (los timers se rearman al volver)
      const last = host2.got.state.at(-1).view;
      assert.ok(last.deadline === null || last.deadline > Date.now() - 50);
    } finally { await guest.socket.disconnect(); await host2?.socket.disconnect(); }
  });
}

test('el anfitrión recarga y NO vuelve en el plazo: el invitado se retira y cobra con room_leave; al volver tarde la sala está cerrada', async () => {
  const { fake, host, guest, roomId } = await seat('blackjack');
  try {
    await until(() => handNo(guest) >= 1, 8000);
    await die(host);
    await until(() => guest.got.host.some((m) => m.state === 'reconnecting'), 3000);
    const before = fake.db.balances.get(GUEST.id);
    const left = await until(() => guest.got.left[0], GFAST.hostReturnMs + 2500, 'cierre por ausencia');
    assert.equal(left.reason, 'closed');
    assert.ok(guest.got.host.some((m) => m.state === 'gone'));
    assert.ok(left.refunded > 0 && fake.db.balances.get(GUEST.id) === before + left.refunded);
    assert.ok(fake.rpcLog.some((c) => c.name === 'room_leave' && c.user === GUEST.id));
    assert.equal(fake.db.seats.has(GUEST.id), false);
    // el anfitrión vuelve tarde: no se restaura nada viejo; se cierra la sala y cobra
    await sleep(100);
    const h2 = reopen(fake, host, 'blackjack');
    h2.socket.send({ t: 'join', roomId });
    const err = await until(() => h2.got.error[0], 4000, 'error del anfitrión tardío');
    assert.match(err.error, /cerr|expir|tarde|disponible/i);
    assert.equal(fake.db.closed, true);
    assert.equal(fake.db.seats.size, 0);
    assert.equal(h2.storage.session.getItem(`tbc.host.${roomId}`), null, 'se borra la copia vieja');
    assert.equal(h2.storage.local.getItem(`tbc.host.${roomId}`), null);
    await h2.socket.disconnect();
  } finally { await guest.socket.disconnect(); }
});

test('el anfitrión guarda la partida en sessionStorage y localStorage (roomId + marca de tiempo) y la borra al cerrar la sala', async () => {
  const { fake, host, guest, roomId } = await seat('holdem');
  try {
    await until(() => handNo(guest) >= 1, 8000);
    for (const area of ['session', 'local']) {
      const raw = host.storage[area].getItem(`tbc.host.${roomId}`);
      assert.ok(raw, `copia en ${area}Storage`);
      const snap = JSON.parse(raw);
      assert.equal(snap.roomId, roomId);
      assert.ok(Math.abs(snap.savedAt - Date.now()) < 5000);
      assert.ok(snap.state && snap.seats.length === 2);
    }
    host.socket.leave();
    await until(() => host.got.left[0], 4000, 'cierre');
    assert.equal(host.storage.session.getItem(`tbc.host.${roomId}`), null);
    assert.equal(host.storage.local.getItem(`tbc.host.${roomId}`), null);
  } finally { await host.socket.disconnect(); await guest.socket.disconnect(); }
});

/* ───────── (c) recargas en mitad de apertura/turno ───────── */
test('recargas repetidas del invitado y del anfitrión en cualquier punto de la mano: sin zombis, sin duplicados, sin cobros dobles', async () => {
  const { fake, host, guest, roomId } = await seat('blackjack');
  let h = host, g = guest;
  try {
    await until(() => handNo(g) >= 1, 8000);
    const paidG = 5000 - fake.db.balances.get(GUEST.id);
    const paidH = 5000 - fake.db.balances.get(HOST.id);
    for (let i = 0; i < 4; i++) {
      await sleep(15 + i * 37);                                // puntos distintos: apuestas, turno, reparto…
      if (i % 2 === 0) { await die(g); g = reopen(fake, g, 'blackjack'); g.socket.send({ t: 'join', roomId }); }
      else { await die(h); h = reopen(fake, h, 'blackjack'); h.socket.send({ t: 'join', roomId }); }
      const target = i % 2 === 0 ? g : h;
      await until(() => target.got.state.length && target.got.room.length, 5000, `reenganche ${i}`);
      const n = handNo(g);
      await until(() => handNo(g) > n && handNo(h) > 0, 12000, `la mesa sigue tras recarga ${i}`);
    }
    assert.equal(5000 - fake.db.balances.get(GUEST.id), paidG);
    assert.equal(5000 - fake.db.balances.get(HOST.id), paidH);
    assert.equal(fake.db.seats.size, 2);
    assert.equal(fake.db.closed, false);
    assert.equal(g.got.left.length, 0);
    assert.equal(h.got.left.length, 0);
    assert.deepEqual(h.socket._hostRoom().humanIds().sort(), [HOST.id, GUEST.id].sort());
    assert.deepEqual([...g.got.error, ...h.got.error].filter((e) => /No estás en una sala|inactividad|llena|No se pudo/.test(e.error)), []);
    assert.ok(g.me.act.length > 0);
  } finally { await h.socket.disconnect(); await g.socket.disconnect(); }
});

/* ───────── (2) el invitado cierra la pestaña de verdad ───────── */
test('el invitado cierra la pestaña: pasada la gracia el host lo retira y liquida su asiento (room_settle) sin que él haga nada', async () => {
  const { fake, host, guest } = await seat('blackjack');
  try {
    await until(() => handNo(guest) >= 1, 8000);
    const before = fake.db.balances.get(GUEST.id);
    await die(guest);
    await until(() => !host.socket._hostRoom().humanIds().includes(GUEST.id), 3000, 'retirado por desconexión');
    await until(() => !fake.db.seats.has(GUEST.id), 3000, 'asiento liquidado');
    assert.ok(fake.rpcLog.some((c) => c.name === 'room_settle' && c.user === HOST.id && c.args.p_user === GUEST.id));
    assert.ok(fake.db.balances.get(GUEST.id) > before, 'cobra las fichas sincronizadas');
    assert.equal(fake.db.closed, false, 'la sala del anfitrión sigue');
  } finally { await host.socket.disconnect(); }
});

/* ───────── unidad: copia/restauración del motor ───────── */
for (const mode of ['blackjack', 'holdem']) {
  test(`host-room (${mode}): snapshot → JSON → restore reproduce el estado y el ciclo continúa`, async () => {
    const sent = [];
    let snap = null;
    const info = { id: uuid(700), name: 'x', mode, private: false, maxPlayers: 4, stakes: 'low', bots: true };
    const mk = (restore) => createHostRoom({
      room: info, hostId: HOST.id, engine: ENGINES[mode], arcana: ARCANA, timing: FAST, restore,
      send: (m) => sent.push(m), rpc: async () => ({}), persist: (s) => { snap = s ? JSON.parse(JSON.stringify(s)) : null; },
    });
    const a = mk();
    a.addPlayer(HOST.id, { username: 'Hostia', displayName: 'Hostia', chips: 1000, arcana: [] });
    await until(() => a.state && a.state.handNo >= 1 && snap, 4000, 'primera mano');
    a.halt();
    assert.equal(snap.roomId, info.id);
    assert.ok(snap.savedAt > 0);
    const state = JSON.parse(JSON.stringify(a.state));
    const b = mk(snap);
    assert.equal(b.restored, true);
    assert.deepEqual(b.state.players.map((p) => p.id), state.players.map((p) => p.id));
    assert.equal(b.state.handNo, state.handNo);
    b.resume();
    await until(() => b.state.handNo > state.handNo || b.state.ctr > state.ctr, 6000, 'la mesa continúa');
    b.halt();
    // una copia de otra sala o de otro anfitrión se ignora
    assert.equal(createHostRoom({ room: info, hostId: GUEST.id, engine: ENGINES[mode], arcana: ARCANA, restore: snap, send() {}, rpc: async () => ({}) }).restored, false);
    assert.equal(createHostRoom({ room: { ...info, id: uuid(701) }, hostId: HOST.id, engine: ENGINES[mode], arcana: ARCANA, restore: snap, send() {}, rpc: async () => ({}) }).restored, false);
  });
}
test('HOST_RETURN_MS = 30 s', () => assert.equal(HOST_RETURN_MS, 30_000));

/* ───────── (2) comprobación al cargar `me`: asiento colgado → room_leave ───────── */
test('al cargar `me` se liquida un asiento colgado (otra pestaña muerta); no si la mesa está en curso o en la URL', async () => {
  const { setClientForTests } = await imp('public/js/backend/supabase-client.js');
  const { request } = await imp('public/js/backend/supabase-api.js');
  const roomId = uuid(850);
  const fake = createFakeSupabase({ mode: 'blackjack', roomId, hostId: HOST.id });
  const client = fake.newClient(GUEST);
  setClientForTests(client);
  const store = mem();
  const prevLoc = globalThis.location, prevLS = globalThis.localStorage;
  globalThis.localStorage = store;
  try {
    client.rpc('room_join', { p_room: roomId });
    await sleep(5);
    const bal0 = fake.db.balances.get(GUEST.id);
    // 0) sin marca en este navegador (el asiento es de otro dispositivo): no se toca
    globalThis.location = { hash: '#/' };
    await request('GET', 'api/me');
    assert.equal(fake.db.seats.has(GUEST.id), true, 'asiento de otro dispositivo intacto');
    // 1) en la URL de esa mesa (recarga en curso): no se toca
    store.setItem(`tbc.seat.${GUEST.id}`, JSON.stringify({ roomId, at: Date.now() - 60_000 }));
    globalThis.location = { hash: `#/table/${roomId}` };
    await request('GET', 'api/me');
    assert.equal(fake.db.seats.has(GUEST.id), true);
    // 2) otra pestaña viva de este navegador (latido reciente): no se toca
    globalThis.location = { hash: '#/' };
    store.setItem(`tbc.seat.${GUEST.id}`, JSON.stringify({ roomId, at: Date.now() }));
    await request('GET', 'api/me');
    assert.equal(fake.db.seats.has(GUEST.id), true);
    // 3) latido viejo de esta sala: asiento colgado → room_leave y el saldo devuelto ya viene en `me`
    store.setItem(`tbc.seat.${GUEST.id}`, JSON.stringify({ roomId, at: Date.now() - 60_000 }));
    const r = await request('GET', 'api/me');
    assert.equal(fake.db.seats.has(GUEST.id), false);
    assert.ok(fake.rpcLog.some((c) => c.name === 'room_leave' && c.user === GUEST.id));
    assert.ok(r.user.balance > bal0, 'me ya refleja el reembolso');
    assert.equal(store.getItem(`tbc.seat.${GUEST.id}`), null, 'marca borrada');
    // 4) sin asiento: no hay llamadas de más
    const n = fake.rpcLog.filter((c) => c.name === 'room_leave').length;
    await request('GET', 'api/me');
    assert.equal(fake.rpcLog.filter((c) => c.name === 'room_leave').length, n);
  } finally {
    globalThis.location = prevLoc; globalThis.localStorage = prevLS; if (!prevLoc) delete globalThis.location; if (!prevLS) delete globalThis.localStorage;
    setClientForTests(null);
  }
});
