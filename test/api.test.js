import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

const tmp = mkdtempSync(path.join(tmpdir(), 'tbc-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'test.db');
process.env.RL_AUTH_MAX = '1000';
process.env.DISCONNECT_GRACE_MS = '300';
process.env.TBC_TEST_EXOTIC = '0'; // sin drops exóticos aleatorios (los tests de barajas lo cambian)
process.env.TBC_TEST_DECK_EXOTIC = '0'; // caja de baraja sin exótica aleatoria
process.env.TBC_LOBBY_MS = '0'; // sala de espera de 10 s desactivada (su prueba la activa)

let server, base, port, mod;

before(async () => {
  mod = await import('../server/index.js');
  server = await mod.start(0, '127.0.0.1');
  port = server.address().port;
  base = `http://127.0.0.1:${port}`;
});

after(async () => {
  await server.stop();
  (await import('../server/db.js')).closeDb();
  rmSync(tmp, { recursive: true, force: true });
});

// --- helpers ---
async function api(method, url, { body, cookie, csrf = true, raw } = {}) {
  const headers = {};
  if (csrf) headers['X-TBC'] = '1';
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined || raw !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + url, { method, headers, body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  let json = null;
  const text = await res.text();
  try { json = JSON.parse(text); } catch { /* no json */ }
  const sc = res.headers.getSetCookie?.() || [];
  return { status: res.status, json, headers: res.headers, text, setCookie: sc };
}
const cookieOf = (r) => (r.setCookie.find((c) => c.startsWith('tbc_session=')) || '').split(';')[0];

async function register(username, password = 'contraseña-larga-1') {
  const r = await api('POST', '/api/auth/register', { body: { username, password } });
  assert.equal(r.status, 200, r.text);
  return { cookie: cookieOf(r), user: r.json.user, password };
}

// Cliente WebSocket mínimo
function wsConnect(cookie, { origin = base } = {}) {
  return new Promise((resolve, reject) => {
    const key = randomBytes(16).toString('base64');
    const req = http.request({
      host: '127.0.0.1', port, path: '/ws',
      headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key, Origin: origin, Cookie: cookie || '' },
    });
    req.on('upgrade', (res, socket, head) => {
      const msgs = [];
      const waiters = [];
      let buf = Buffer.alloc(0);
      let closed = false;
      socket.on('data', (d) => {
        buf = Buffer.concat([buf, d]);
        for (;;) {
          if (buf.length < 2) break;
          const op = buf[0] & 0xf;
          let len = buf[1] & 0x7f; let off = 2;
          if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }
          else if (len === 127) { if (buf.length < 10) break; len = Number(buf.readBigUInt64BE(2)); off = 10; }
          if (buf.length < off + len) break;
          const payload = buf.subarray(off, off + len);
          buf = buf.subarray(off + len);
          if (op === 1) {
            const m = JSON.parse(payload.toString());
            msgs.push(m);
            for (const w of [...waiters]) w();
          } else if (op === 8) { closed = true; for (const w of [...waiters]) w(); }
          else if (op === 9) sendRaw(0xa, payload);
        }
      });
      socket.on('close', () => { closed = true; for (const w of [...waiters]) w(); });
      const sendRaw = (op, payload) => {
        const mask = randomBytes(4);
        let head;
        if (payload.length < 126) head = Buffer.from([0x80 | op, 0x80 | payload.length]);
        else { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 0x80 | 126; head.writeUInt16BE(payload.length, 2); }
        const body = Buffer.from(payload).map((b, i) => b ^ mask[i & 3]);
        socket.write(Buffer.concat([head, mask, body]));
      };
      const c = {
        msgs, socket, get closed() { return closed; },
        send: (o) => sendRaw(1, Buffer.from(JSON.stringify(o))),
        sendRaw,
        waitFor: (pred, ms = 4000) => new Promise((res, rej) => {
          const t = setTimeout(() => { cleanup(); rej(new Error('timeout esperando WS; recibidos: ' + JSON.stringify(msgs.map((m) => m.t)))); }, ms);
          const check = () => { const f = msgs.find(pred); if (f) { cleanup(); res(f); } else if (closed) { cleanup(); rej(new Error('WS cerrado')); } };
          const cleanup = () => { clearTimeout(t); const i = waiters.indexOf(check); if (i >= 0) waiters.splice(i, 1); };
          waiters.push(check); check();
        }),
        close: () => socket.destroy(),
      };
      if (head && head.length) socket.unshift(head);
      resolve(c);
    });
    req.on('response', (res) => resolve({ rejected: res.statusCode }));
    req.on('error', reject);
    req.end();
  });
}

// PNG mínimo válido de 1x1
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const PNG_URL = `data:image/png;base64,${PNG_B64}`;

// --- tests ---
test('cabeceras de seguridad y estáticos seguros', async () => {
  const r = await api('GET', '/api/me');
  assert.equal(r.status, 401);
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(r.headers.get('content-security-policy'), /fonts\.googleapis\.com/);
  assert.match(r.headers.get('content-security-policy'), /img-src 'self' data:/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(r.headers.get('referrer-policy'));
  // path traversal
  for (const p of ['/shared/%2e%2e/server/db.js', '/shared/..%2fserver%2fdb.js', '/%2e%2e/server/db.js', '/shared/%00', '/shared/..\\server\\db.js']) {
    const rr = await fetch(base + p);
    assert.notEqual(rr.status, 200, p);
    const t = await rr.text();
    assert.ok(!t.includes('DatabaseSync'), p);
  }
  const s = await fetch(base + '/shared/packs.js');
  assert.equal(s.status, 200);
  assert.match(s.headers.get('content-type'), /javascript/);
  const spa = await fetch(base + '/sala/abc');
  assert.ok([200, 404].includes(spa.status));
  if (existsSync(new URL('../public/index.html', import.meta.url))) assert.equal(spa.status, 200);
});

test('registro, login, logout y mensajes genéricos', async () => {
  const a = await register('alice_t');
  assert.equal(a.user.balance, 1000);
  assert.equal(a.user.username, 'alice_t');
  assert.ok(a.cookie.startsWith('tbc_session='));
  const rr = await api('POST', '/api/auth/register', { body: { username: 'alice_t', password: 'otra-contraseña-1' } });
  assert.equal(rr.status, 409);
  assert.equal((await api('POST', '/api/auth/register', { body: { username: 'a!', password: 'contraseña-larga-1' } })).status, 400);
  assert.equal((await api('POST', '/api/auth/register', { body: { username: 'corto_pw', password: '1234567' } })).status, 400);

  const me = await api('GET', '/api/me', { cookie: a.cookie });
  assert.equal(me.status, 200);
  assert.equal(me.json.user.username, 'alice_t');
  assert.ok(!('passHash' in me.json.user) && !('pass_hash' in me.json.user));
  const setc = (await api('POST', '/api/auth/login', { body: { username: 'alice_t', password: a.password } })).setCookie.join(';');
  assert.match(setc, /HttpOnly/);
  assert.match(setc, /SameSite=Lax/);

  const bad1 = await api('POST', '/api/auth/login', { body: { username: 'alice_t', password: 'incorrecta-123' } });
  const bad2 = await api('POST', '/api/auth/login', { body: { username: 'no_existe', password: 'incorrecta-123' } });
  assert.equal(bad1.status, 401);
  assert.equal(bad2.status, 401);
  assert.equal(bad1.json.error, bad2.json.error);

  const login = await api('POST', '/api/auth/login', { body: { username: 'ALICE_T', password: a.password } });
  assert.equal(login.status, 200);
  const c2 = cookieOf(login);
  assert.notEqual(c2, a.cookie);
  const out = await api('POST', '/api/auth/logout', { cookie: c2 });
  assert.equal(out.status, 200);
  assert.equal((await api('GET', '/api/me', { cookie: c2 })).status, 401);
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).status, 200);
});

test('CSRF: sin cabecera X-TBC las peticiones que modifican dan 403', async () => {
  const a = await register('csrf_user');
  for (const [m, u, b] of [
    ['POST', '/api/auth/login', { username: 'csrf_user', password: a.password }],
    ['POST', '/api/auth/register', { username: 'otro_csrf', password: 'contraseña-larga-1' }],
    ['PATCH', '/api/me', { bio: 'x' }],
    ['POST', '/api/shop/open', { packId: 'moon' }],
    ['POST', '/api/daily', {}],
  ]) {
    const r = await api(m, u, { body: b, cookie: a.cookie, csrf: false });
    assert.equal(r.status, 403, `${m} ${u}`);
  }
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie, csrf: false })).status, 200);
});

test('límites de cuerpo y JSON', async () => {
  const a = await register('limits_user');
  const big = await api('PATCH', '/api/me', { cookie: a.cookie, raw: JSON.stringify({ bio: 'x'.repeat(700 * 1024) }) });
  assert.equal(big.status, 413);
  const bad = await api('PATCH', '/api/me', { cookie: a.cookie, raw: '{no json' });
  assert.equal(bad.status, 400);
  assert.equal((await api('PATCH', '/api/me', { cookie: a.cookie, body: { bio: 'y'.repeat(281) } })).status, 400);
  assert.equal((await api('PATCH', '/api/me', { cookie: a.cookie, body: { displayName: 'z'.repeat(33) } })).status, 400);
});

test('perfil, avatar y contraseña', async () => {
  const a = await register('perfil_user');
  const p = await api('PATCH', '/api/me', { cookie: a.cookie, body: { displayName: 'La Pitonisa', bio: 'Hola\nmundo' } });
  assert.equal(p.status, 200);
  assert.equal(p.json.user.displayName, 'La Pitonisa');
  assert.equal(p.json.user.bio, 'Hola\nmundo');

  // Avatar: mime declarado no coincide con los magic bytes
  assert.equal((await api('POST', '/api/me/avatar', { cookie: a.cookie, body: { dataUrl: PNG_URL.replace('image/png', 'image/jpeg') } })).status, 400);
  assert.equal((await api('POST', '/api/me/avatar', { cookie: a.cookie, body: { dataUrl: 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64') } })).status, 400);
  assert.equal((await api('POST', '/api/me/avatar', { cookie: a.cookie, body: { dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' } })).status, 400);
  const ok = await api('POST', '/api/me/avatar', { cookie: a.cookie, body: { dataUrl: PNG_URL } });
  assert.equal(ok.status, 200);
  const url1 = ok.json.user.avatarUrl;
  assert.match(url1, /^\/avatars\/[a-f0-9]{32}\.png$/);
  const img = await fetch(base + url1);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  const ok2 = await api('POST', '/api/me/avatar', { cookie: a.cookie, body: { dataUrl: PNG_URL } });
  assert.notEqual(ok2.json.user.avatarUrl, url1);
  assert.equal((await fetch(base + url1)).status, 404, 'el avatar anterior se borra');
  assert.equal((await fetch(base + '/avatars/..%2f..%2fetc%2fpasswd')).status, 404);

  // Contraseña
  assert.equal((await api('POST', '/api/me/password', { cookie: a.cookie, body: { oldPassword: 'mala-contraseña', newPassword: 'nueva-contraseña-2' } })).status, 403);
  assert.equal((await api('POST', '/api/me/password', { cookie: a.cookie, body: { oldPassword: a.password, newPassword: 'corta' } })).status, 400);
  assert.equal((await api('POST', '/api/me/password', { cookie: a.cookie, body: { oldPassword: a.password, newPassword: 'nueva-contraseña-2' } })).status, 200);
  assert.equal((await api('POST', '/api/auth/login', { body: { username: 'perfil_user', password: a.password } })).status, 401);
  assert.equal((await api('POST', '/api/auth/login', { body: { username: 'perfil_user', password: 'nueva-contraseña-2' } })).status, 200);
});

test('diario: una vez al día', async () => {
  const a = await register('diario_user');
  const r = await api('POST', '/api/daily', { cookie: a.cookie, body: {} });
  assert.equal(r.status, 200);
  assert.equal(r.json.amount, 250);
  assert.equal(r.json.balance, 1250);
  assert.equal((await api('POST', '/api/daily', { cookie: a.cookie, body: {} })).status, 409);
});

test('amigos: petición, aceptar, búsqueda y perfil', async () => {
  const a = await register('amiga_a');
  const b = await register('amigo_b');
  const s = await api('GET', '/api/users?q=amig', { cookie: a.cookie });
  assert.equal(s.status, 200);
  assert.ok(s.json.users.some((u) => u.username === 'amigo_b'));
  assert.ok(s.json.users.every((u) => !('balance' in u) && !('id' in u)));
  assert.equal((await api('GET', '/api/users?q=%25', { cookie: a.cookie })).json.users.length, 0, 'el comodín % se escapa');

  assert.equal((await api('POST', '/api/friends/request', { cookie: a.cookie, body: { username: 'amiga_a' } })).status, 400);
  assert.equal((await api('POST', '/api/friends/request', { cookie: a.cookie, body: { username: 'no_existe_x' } })).status, 404);
  assert.equal((await api('POST', '/api/friends/request', { cookie: a.cookie, body: { username: 'amigo_b' } })).status, 200);
  assert.equal((await api('POST', '/api/friends/request', { cookie: a.cookie, body: { username: 'amigo_b' } })).status, 409);

  let prof = await api('GET', '/api/users/amigo_b', { cookie: a.cookie });
  assert.equal(prof.json.user.friendship, 'outgoing');
  assert.deepEqual(Object.keys(prof.json.user.stats).sort(), ['biggestPot', 'hands', 'wins']);
  prof = await api('GET', '/api/users/amiga_a', { cookie: b.cookie });
  assert.equal(prof.json.user.friendship, 'incoming');
  assert.equal((await api('GET', '/api/users/amiga_a', { cookie: a.cookie })).json.user.friendship, 'self');

  const fb = await api('GET', '/api/friends', { cookie: b.cookie });
  assert.deepEqual(fb.json.incoming.map((u) => u.username), ['amiga_a']);
  assert.equal((await api('POST', '/api/friends/amiga_a/accept', { cookie: a.cookie, body: {} })).status, 404, 'solo el destinatario acepta');
  assert.equal((await api('POST', '/api/friends/amiga_a/accept', { cookie: b.cookie, body: {} })).status, 200);

  const fa = await api('GET', '/api/friends', { cookie: a.cookie });
  assert.equal(fa.json.friends.length, 1);
  assert.equal(fa.json.friends[0].username, 'amigo_b');
  assert.equal(fa.json.friends[0].online, false);
  assert.equal(fa.json.friends[0].roomId, null);
  assert.equal((await api('GET', '/api/users/amigo_b', { cookie: a.cookie })).json.user.friendship, 'friends');

  // presencia por WS
  const wa = await wsConnect(a.cookie);
  await wa.waitFor((m) => m.t === 'presence');
  const wb = await wsConnect(b.cookie);
  const pres = await wa.waitFor((m) => m.t === 'presence' && m.friends.some((f) => f.username === 'amigo_b' && f.online));
  assert.ok(pres);
  wb.close(); wa.close();

  assert.equal((await api('DELETE', '/api/friends/amigo_b', { cookie: a.cookie })).status, 200);
  assert.equal((await api('GET', '/api/friends', { cookie: a.cookie })).json.friends.length, 0);
  // declinar
  assert.equal((await api('POST', '/api/friends/request', { cookie: b.cookie, body: { username: 'amiga_a' } })).status, 200);
  assert.equal((await api('POST', '/api/friends/amigo_b/decline', { cookie: a.cookie, body: {} })).status, 200);
  assert.equal((await api('GET', '/api/friends', { cookie: a.cookie })).json.incoming.length, 0);
});

test('tienda: abrir sobre baja saldo y añade a la colección', async () => {
  const a = await register('tienda_user');
  const shop = await api('GET', '/api/shop', { cookie: a.cookie });
  assert.equal(shop.status, 200);
  assert.deepEqual(shop.json.packs.map((p) => p.id), ['moon', 'star', 'sun', 'world']);
  assert.equal(shop.json.balance, 1000);
  const sum = (o) => Object.values(o).reduce((x, y) => x + y, 0);
  for (const p of shop.json.packs) assert.ok(Math.abs(sum(p.odds) - 1) < 1e-9);

  const open = await api('POST', '/api/shop/open', { cookie: a.cookie, body: { packId: 'moon' } });
  assert.equal(open.status, 200, open.text);
  assert.equal(open.json.balance, 850);
  assert.equal(open.json.items.length, 3);
  for (const it of open.json.items) {
    assert.ok(it.kind === 'arcana' || it.kind === 'item');
    if (it.kind === 'arcana') assert.equal(typeof it.isNew, 'boolean');
  }
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance, 850);

  assert.equal((await api('POST', '/api/shop/open', { cookie: a.cookie, body: { packId: 'nope' } })).status, 404);
  // sin saldo suficiente: el saldo no cambia
  assert.equal((await api('POST', '/api/shop/open', { cookie: a.cookie, body: { packId: 'world' } })).status, 402);
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance, 850);

  // Compra hasta quedarse sin saldo: nunca negativo
  for (let i = 0; i < 6; i++) await api('POST', '/api/shop/open', { cookie: a.cookie, body: { packId: 'moon' } });
  const bal = (await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance;
  assert.ok(bal >= 0 && bal < 150);
  const col = await api('GET', '/api/collection', { cookie: a.cookie });
  assert.ok(col.json.cards.length >= 3);
  assert.deepEqual(Object.keys(col.json.items).sort(), ['glifo_mayor', 'glifo_menor', 'polvo']);
});

test('sobres: garantías, odds y duplicados (lógica pura)', async () => {
  const { rollPack } = await import('../server/shop.js');
  const { PACKS_BY_ID } = await import('../shared/packs.js');
  const { BY_ID } = await import('../shared/arcana.js');
  const order = ['comun', 'raro', 'epico', 'mitico'];
  for (let i = 0; i < 300; i++) {
    const sun = rollPack(PACKS_BY_ID.sun);
    assert.equal(sun.length, 5);
    assert.ok(sun.some((x) => x.kind === 'arcana' && order.indexOf(BY_ID[x.id].rarity) >= 1), 'sun: raro+');
    const world = rollPack(PACKS_BY_ID.world);
    assert.ok(world.some((x) => x.kind === 'arcana' && order.indexOf(BY_ID[x.id].rarity) >= 2), 'world: épico+');
  }
});

test('mejora y creación de arcanos (polvo / copias)', async () => {
  const a = await register('mejora_user');
  const col = (await api('GET', '/api/collection', { cookie: a.cookie })).json;
  const id = col.cards[0].id;
  assert.equal((await api('POST', '/api/collection/upgrade', { cookie: a.cookie, body: { id } })).status, 402);
  assert.equal((await api('POST', '/api/collection/upgrade', { cookie: a.cookie, body: { id: 'no_existe' } })).status, 400);
  assert.equal((await api('POST', '/api/collection/craft', { cookie: a.cookie, body: { id } })).status, 402);
  // Dar recursos directamente en BD para probar el camino feliz
  const { q } = await import('../server/db.js');
  const uid = a.user.id;
  q('UPDATE user_cards SET copies = 5 WHERE user_id = ? AND card_id = ?').run(uid, id);
  q("INSERT INTO user_items (user_id, item_id, qty) VALUES (?, 'glifo_menor', 3), (?, 'glifo_mayor', 2), (?, 'polvo', 100)").run(uid, uid, uid);
  const up = await api('POST', '/api/collection/upgrade', { cookie: a.cookie, body: { id } });
  assert.equal(up.status, 200, up.text);
  assert.equal(up.json.card.level, 2);
  assert.equal(up.json.card.copies, 3);
  assert.equal(up.json.items.glifo_menor, 0);
  const up2 = await api('POST', '/api/collection/upgrade', { cookie: a.cookie, body: { id } });
  assert.equal(up2.status, 200, up2.text);
  assert.equal(up2.json.card.level, 3);
  assert.equal(up2.json.card.copies, 0);
  assert.equal((await api('POST', '/api/collection/upgrade', { cookie: a.cookie, body: { id } })).status, 409);
  // craft de un arcano común distinto
  const { ARCANA } = await import('../shared/arcana.js');
  const other = ARCANA.find((x) => x.rarity === 'comun' && !col.cards.some((c) => c.id === x.id));
  const cr = await api('POST', '/api/collection/craft', { cookie: a.cookie, body: { id: other.id } });
  assert.equal(cr.status, 200, cr.text);
  assert.equal(cr.json.card.level, 1);
  assert.equal(cr.json.items.polvo, 60);
});

test('Tirada (loadout) y regalo inicial', async () => {
  const a = await register('tirada_user');
  const col = (await api('GET', '/api/collection', { cookie: a.cookie })).json;
  assert.equal(col.cards.length, 3);
  assert.equal(col.loadout.length, 3);
  assert.equal(new Set(col.loadout).size, 3);
  const { BY_ID } = await import('../shared/arcana.js');
  for (const c of col.cards) assert.equal(BY_ID[c.id].rarity, 'comun');

  const two = col.cards.slice(0, 2).map((c) => c.id);
  const ok = await api('PUT', '/api/loadout', { cookie: a.cookie, body: { arcana: two } });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.json.loadout, two);
  assert.deepEqual((await api('GET', '/api/collection', { cookie: a.cookie })).json.loadout, two);
  assert.equal((await api('PUT', '/api/loadout', { cookie: a.cookie, body: { arcana: ['world'] } })).status, 400);
  assert.equal((await api('PUT', '/api/loadout', { cookie: a.cookie, body: { arcana: [two[0], two[0]] } })).status, 400);
  assert.equal((await api('PUT', '/api/loadout', { cookie: a.cookie, body: { arcana: ['fool', 'magician', 'justice', 'sun'] } })).status, 400);
  assert.equal((await api('PUT', '/api/loadout', { cookie: a.cookie, body: { arcana: [] } })).status, 200);
});

test('salas: crear, listar, código y unirse por WebSocket', async () => {
  const a = await register('sala_user');
  assert.equal((await api('POST', '/api/rooms', { cookie: a.cookie, body: { name: 'x', mode: 'poker', private: false, maxPlayers: 4, stakes: 'low', bots: true } })).status, 400);
  assert.equal((await api('POST', '/api/rooms', { cookie: a.cookie, body: { name: 'x', mode: 'blackjack', private: false, maxPlayers: 99, stakes: 'low', bots: true } })).status, 400);
  const pub = await api('POST', '/api/rooms', { cookie: a.cookie, body: { name: 'Mesa de prueba', mode: 'blackjack', private: false, maxPlayers: 4, stakes: 'low', bots: true } });
  assert.equal(pub.status, 200, pub.text);
  const room = pub.json.room;
  assert.match(room.code, /^[A-HJ-NP-Z2-9]{6}$/);
  const priv = await api('POST', '/api/rooms', { cookie: a.cookie, body: { name: 'Secreta', mode: 'holdem', private: true, maxPlayers: 4, stakes: 'low', bots: true } });
  assert.equal(priv.status, 200, priv.text);

  const list = (await api('GET', '/api/rooms', { cookie: a.cookie })).json.rooms;
  assert.ok(list.some((r) => r.id === room.id));
  assert.ok(!list.some((r) => r.id === priv.json.room.id), 'las privadas no se listan');
  assert.ok(list.every((r) => !('code' in r)));
  const byCode = await api('GET', `/api/rooms/code/${priv.json.room.code.toLowerCase()}`, { cookie: a.cookie });
  assert.equal(byCode.status, 200);
  assert.equal(byCode.json.room.id, priv.json.room.id);
  assert.equal((await api('GET', '/api/rooms/code/ZZZZZZ', { cookie: a.cookie })).status, 404);

  // WS: sin cookie y con Origin ajeno se rechaza
  assert.equal((await wsConnect('')).rejected, 401);
  assert.equal((await wsConnect(a.cookie, { origin: 'https://evil.example' })).rejected, 403);

  const w = await wsConnect(a.cookie);
  assert.ok(!w.rejected);
  await w.waitFor((m) => m.t === 'presence');
  w.send({ t: 'ping' });
  await w.waitFor((m) => m.t === 'pong');
  w.send({ t: 'join', roomId: room.id });
  const rm = await w.waitFor((m) => m.t === 'room');
  assert.equal(rm.room.id, room.id);
  assert.ok(rm.room.players.some((p) => p.username === 'sala_user'));
  assert.ok(rm.room.players.length > 1, 'bots de relleno');
  const st = await w.waitFor((m) => m.t === 'state');
  assert.equal(st.view.mode, 'blackjack');
  assert.equal(st.view.you.id, String(a.user.id));

  // buy-in descontado y amigo ve la sala
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance, 0);
  // chat
  w.send({ t: 'chat', text: 'hola mesa' });
  const ch = await w.waitFor((m) => m.t === 'chat');
  assert.equal(ch.text, 'hola mesa');
  assert.equal(ch.from, 'sala_user');
  w.send({ t: 'chat', text: 'x'.repeat(201) });
  await w.waitFor((m) => m.t === 'error');
  await w.waitFor((m) => m.t === 'events', 5000); // empieza la primera mano
  w.send({ t: 'act', action: { type: 'hack' } });
  await w.waitFor((m) => m.t === 'error' && /no válida/i.test(m.error));

  // salir devuelve el buy-in
  w.send({ t: 'leave' });
  await w.waitFor((m) => m.t === 'left');
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance, 1000);
  w.close();
});

test('WS: desconexión devuelve el buy-in tras la gracia; saldo insuficiente no entra', async () => {
  const a = await register('gracia_user');
  const r = await api('POST', '/api/rooms', { cookie: a.cookie, body: { name: 'G', mode: 'blackjack', private: false, maxPlayers: 3, stakes: 'low', bots: true } });
  const w = await wsConnect(a.cookie);
  w.send({ t: 'join', roomId: r.json.room.id });
  await w.waitFor((m) => m.t === 'state');
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance, 0);
  // mesa de stakes media: sin saldo
  const r2 = await api('POST', '/api/rooms', { cookie: a.cookie, body: { name: 'M', mode: 'holdem', private: false, maxPlayers: 4, stakes: 'mid', bots: true } });
  w.send({ t: 'join', roomId: r2.json.room.id });
  await w.waitFor((m) => m.t === 'error' && /Óbolos|otra sala/.test(m.error));
  w.close();
  await new Promise((res) => setTimeout(res, 900));
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance, 1000);
});

test('WS: recargar la página (F5) reenvía room/state, no expulsa ni cobra dos veces (conexión nueva antes o después de cerrar la vieja)', async () => {
  const a = await register('recarga_user');
  const bal = async () => (await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance;
  const mine = (m) => m.room.players.filter((p) => p.username === 'recarga_user').length;
  const r = await api('POST', '/api/rooms', { cookie: a.cookie, body: { name: 'F5', mode: 'blackjack', private: false, maxPlayers: 3, stakes: 'low', bots: true } });
  const roomId = r.json.room.id;
  const w1 = await wsConnect(a.cookie);
  w1.send({ t: 'join', roomId });
  await w1.waitFor((m) => m.t === 'state');
  assert.equal(await bal(), 0, 'buy-in cobrado una vez');

  // F5 clásico: la vieja se cierra y la nueva conecta. El servidor reengancha solo (sin join): room + state con el asiento y las fichas
  w1.close();
  const w2 = await wsConnect(a.cookie);
  const rm2 = await w2.waitFor((m) => m.t === 'room');
  assert.equal(mine(rm2), 1, 'sentado una sola vez');
  const st2 = await w2.waitFor((m) => m.t === 'state');
  assert.equal(st2.view.you.id, String(a.user.id));
  assert.ok(st2.view.players.find((p) => p.id === String(a.user.id)).chips > 0);
  // y la mesa (tablehost/table) vuelve a pedir la sala con `join`: idempotente, vuelve a llegar room + state, sin cobrar ni duplicar
  const nRoom = w2.msgs.filter((m) => m.t === 'room').length;
  w2.send({ t: 'join', roomId });
  await new Promise((res) => { const t0 = Date.now(); const i = setInterval(() => { if (w2.msgs.filter((m) => m.t === 'room').length > nRoom || Date.now() - t0 > 3000) { clearInterval(i); res(); } }, 20); });
  const rm2b = w2.msgs.filter((m) => m.t === 'room').at(-1);
  assert.ok(w2.msgs.filter((m) => m.t === 'room').length > nRoom, 'el join repetido reenvía la sala');
  assert.equal(mine(rm2b), 1);
  assert.equal(await bal(), 0, 'sin segundo cobro');

  // F5 con la conexión nueva ANTES de que muera la vieja (varias pestañas/red lenta): pasada la gracia (300 ms) no se le retira
  const w3 = await wsConnect(a.cookie);
  await w3.waitFor((m) => m.t === 'state');
  w2.close();
  await new Promise((res) => setTimeout(res, 900));
  assert.equal(await bal(), 0, 'sigue sentado: no se le ha devuelto nada');
  assert.ok(!w3.msgs.some((m) => m.t === 'left'), 'no se le expulsa');
  w3.send({ t: 'join', roomId });
  await w3.waitFor((m) => m.t === 'room' && mine(m) === 1);

  // al salir de verdad cobra lo que tiene, una sola vez
  w3.send({ t: 'leave' });
  const left = await w3.waitFor((m) => m.t === 'left');
  assert.equal(left.reason, 'leave');
  assert.equal(await bal(), left.refunded);
  w3.close();
});

test('WS: frames sin máscara o enormes cierran la conexión', async () => {
  const a = await register('frames_user');
  const w = await wsConnect(a.cookie);
  await w.waitFor((m) => m.t === 'presence');
  // longitud de 64 bits declarada enorme
  const w2 = await wsConnect(a.cookie);
  const h2 = Buffer.alloc(14);
  h2[0] = 0x81; h2[1] = 0x80 | 127; h2.writeBigUInt64BE(1n << 20n, 2);
  w2.socket.write(h2);
  await new Promise((res) => setTimeout(res, 300));
  assert.ok(w2.closed);
  const w3 = await wsConnect(a.cookie);
  w3.socket.write(Buffer.from([0x81, 0x01, 0x41])); // sin máscara
  await new Promise((res) => setTimeout(res, 300));
  assert.ok(w3.closed);
  w.close();
});

test('rate limit de login/registro por IP', async () => {
  const { createRateLimiter } = await import('../server/auth.js');
  const rl = createRateLimiter({ max: 10, windowMs: 5 * 60 * 1000 });
  for (let i = 0; i < 10; i++) assert.equal(rl.take('1.2.3.4'), true);
  assert.equal(rl.take('1.2.3.4'), false);
  assert.equal(rl.take('5.6.7.8'), true);
  rl.stop();
});

test('una mano completa de Blackjack: apuestas, turno, estadísticas y reembolso', async () => {
  const a = await register('mano_user');
  const r = await api('POST', '/api/rooms', { cookie: a.cookie, body: { name: 'Mano', mode: 'blackjack', private: true, maxPlayers: 3, stakes: 'low', bots: true } });
  assert.equal(r.status, 200, r.text);
  const w = await wsConnect(a.cookie);
  const me = String(a.user.id);
  w.send({ t: 'join', roomId: r.json.room.code });
  let done = null;
  const seen = new Set();
  const play = (view) => {
    const key = `${view.handNo}:${view.phase}:${view.turn}`;
    if (seen.has(key)) return;
    seen.add(key);
    const mine = view.players.find((p) => p.id === me);
    if (view.phase === 'betting' && mine && !mine.bet) w.send({ t: 'act', action: { type: 'bet', amount: 10 } });
    else if (view.phase === 'playing' && view.turn === me) w.send({ t: 'act', action: { type: 'stand' } });
    else if (view.phase === 'settle' && view.handNo >= 1) done = view;
  };
  const t0 = Date.now();
  let n = 0;
  while (!done && Date.now() - t0 < 25000) {
    for (; n < w.msgs.length; n++) {
      const m = w.msgs[n];
      if (m.t === 'state') {
        assert.equal(m.view.you.id, me);
        // nunca se filtra información de otros jugadores en la vista propia
        play(m.view);
      }
    }
    await new Promise((res) => setTimeout(res, 50));
  }
  assert.ok(done, 'la mano debe terminar');
  assert.ok(done.deadline === null || typeof done.deadline === 'number');
  await new Promise((res) => setTimeout(res, 200));
  const prof = await api('GET', `/api/users/${a.user.username}`, { cookie: a.cookie });
  assert.equal(prof.json.user.stats.hands, 1);
  const chips = done.players.find((p) => p.id === me).chips;
  w.send({ t: 'leave' });
  const left = await w.waitFor((m) => m.t === 'left');
  assert.equal(left.refunded, chips);
  const bal = (await api('GET', '/api/me', { cookie: a.cookie })).json.user;
  assert.equal(bal.balance, chips);
  assert.ok(bal.xp >= 8);
  w.close();
});

test('una mano de Hold\'em contra bots: el jugador se retira y la mano termina', async () => {
  const a = await register('holdem_user');
  const r = await api('POST', '/api/rooms', { cookie: a.cookie, body: { name: 'HE', mode: 'holdem', private: false, maxPlayers: 4, stakes: 'low', bots: true } });
  assert.equal(r.status, 200, r.text);
  const w = await wsConnect(a.cookie);
  const me = String(a.user.id);
  w.send({ t: 'join', roomId: r.json.room.id });
  let done = null;
  let n = 0;
  const seen = new Set();
  const t0 = Date.now();
  while (!done && Date.now() - t0 < 30000) {
    for (; n < w.msgs.length; n++) {
      const m = w.msgs[n];
      if (m.t !== 'state') continue;
      const v = m.view;
      const key = `${v.handNo}:${v.phase}:${v.turn}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (v.turn === me && v.phase !== 'showdown') w.send({ t: 'act', action: { type: 'fold' } });
      else if (v.winners && v.handNo >= 1) done = v;
    }
    await new Promise((res) => setTimeout(res, 50));
  }
  assert.ok(done, 'la mano debe terminar con ganadores');
  await new Promise((res) => setTimeout(res, 200));
  const prof = await api('GET', `/api/users/${a.user.username}`, { cookie: a.cookie });
  assert.equal(prof.json.user.stats.hands, 1);
  w.send({ t: 'leave' });
  const left = await w.waitFor((m) => m.t === 'left');
  const bal = (await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance;
  assert.equal(bal, left.refunded);
  w.close();
});

test('barajas: tienda, compra única, saldo insuficiente y equipar', async () => {
  const { DECKS } = await import('../shared/decks.js');
  const a = await register('baraja_user');
  const other = await register('baraja_otro');
  const shop = (await api('GET', '/api/shop', { cookie: a.cookie })).json;
  assert.equal(shop.decks.length, DECKS.length);
  const g = shop.decks.find((d) => d.id === 'grabado');
  assert.equal(g.owned, true);
  assert.equal(g.exoticOwned, false);
  assert.ok(shop.decks.filter((d) => d.id !== 'grabado').every((d) => !d.owned && !d.exoticOwned));
  let col = (await api('GET', '/api/collection', { cookie: a.cookie })).json;
  assert.deepEqual(col.decks, [{ id: 'grabado', exotic: false }]);
  assert.deepEqual(col.equippedDeck, { id: 'grabado', exotic: false });
  assert.deepEqual((await api('GET', '/api/me', { cookie: a.cookie })).json.user.equippedDeck, { id: 'grabado', exotic: false });

  // validaciones
  const buy = (cookie, deckId) => api('POST', '/api/shop/deck', { cookie, body: { deckId } });
  assert.equal((await buy(a.cookie, 'nope')).status, 400);
  assert.equal((await buy(a.cookie, 123)).status, 400);
  assert.equal((await buy(a.cookie, 'grabado')).status, 400); // gratis
  assert.equal((await buy(a.cookie, 'deco')).status, 402); // 3000 > 1000
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance, 1000);

  // comprar una vez
  const ok = await buy(a.cookie, 'talavera');
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.json.balance, 700);
  assert.equal(ok.json.decks.find((d) => d.id === 'talavera').owned, true);
  assert.equal((await buy(a.cookie, 'talavera')).status, 409);
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance, 700);
  // la compra de uno no afecta a otro usuario
  assert.equal((await api('GET', '/api/shop', { cookie: other.cookie })).json.decks.find((d) => d.id === 'talavera').owned, false);

  // equipar
  const put = (cookie, body) => api('PUT', '/api/deck', { cookie, body });
  const eq = await put(a.cookie, { id: 'talavera', exotic: false });
  assert.equal(eq.status, 200, eq.text);
  assert.deepEqual(eq.json.equippedDeck, { id: 'talavera', exotic: false });
  col = (await api('GET', '/api/collection', { cookie: a.cookie })).json;
  assert.deepEqual(col.equippedDeck, { id: 'talavera', exotic: false });
  assert.deepEqual(col.decks, [{ id: 'grabado', exotic: false }, { id: 'talavera', exotic: false }]);
  assert.deepEqual((await api('GET', '/api/me', { cookie: a.cookie })).json.user.equippedDeck, { id: 'talavera', exotic: false });
  assert.equal((await put(a.cookie, { id: 'grabado', exotic: false })).status, 200); // la gratuita siempre
  assert.equal((await put(a.cookie, { id: 'marselles', exotic: false })).status, 403); // no la tiene
  assert.equal((await put(a.cookie, { id: 'talavera', exotic: true })).status, 403); // exótica no poseída
  assert.equal((await put(a.cookie, { id: 'grabado', exotic: true })).status, 403);
  assert.equal((await put(a.cookie, { id: 'nope', exotic: false })).status, 400);
  assert.equal((await put(a.cookie, { id: 'talavera', exotic: 'si' })).status, 400);
  // la baraja de otro usuario no se puede equipar
  assert.equal((await put(other.cookie, { id: 'talavera', exotic: false })).status, 403);
  assert.deepEqual((await api('GET', '/api/collection', { cookie: other.cookie })).json.equippedDeck, { id: 'grabado', exotic: false });
  assert.deepEqual(ok.json.deck, { id: 'talavera', exotic: false });
  // caja con exótica (forzada)
  process.env.TBC_TEST_DECK_EXOTIC = '1';
  try {
    const box = await buy(a.cookie, 'marselles');
    assert.equal(box.status, 200, box.text);
    assert.deepEqual(box.json.deck, { id: 'marselles', exotic: true });
    assert.equal((await put(a.cookie, { id: 'marselles', exotic: true })).status, 200);
    assert.equal((await put(a.cookie, { id: 'marselles', exotic: false })).status, 200);
  } finally { process.env.TBC_TEST_DECK_EXOTIC = '0'; }
});

test('barajas: drop exótico en sobres (forzado)', async () => {
  const a = await register('exotica_user');
  process.env.TBC_TEST_EXOTIC = '1';
  try {
    const dust0 = (await api('GET', '/api/collection', { cookie: a.cookie })).json.items.polvo;
    const open = await api('POST', '/api/shop/open', { cookie: a.cookie, body: { packId: 'moon' } });
    assert.equal(open.status, 200, open.text);
    assert.equal(open.json.items.length, 4);
    const d = open.json.items[3];
    assert.equal(d.kind, 'deck');
    assert.equal(d.exotic, true);
    assert.equal(d.isNew, true);
    assert.equal(d.dust, undefined);
    assert.notEqual(d.id, 'grabado');
    let col = (await api('GET', '/api/collection', { cookie: a.cookie })).json;
    assert.ok(col.decks.some((x) => x.id === d.id && x.exotic === true));
    assert.ok(!col.decks.some((x) => x.id === d.id && x.exotic === false)); // la normal no se regala
    const dustAfter1 = col.items.polvo;
    const shopDeck = (await api('GET', '/api/shop', { cookie: a.cookie })).json.decks.find((x) => x.id === d.id);
    assert.equal(shopDeck.exoticOwned, true);
    assert.equal(shopDeck.owned, false);

    // se puede equipar la exótica poseída, no la normal
    assert.equal((await api('PUT', '/api/deck', { cookie: a.cookie, body: { id: d.id, exotic: true } })).status, 200);
    assert.deepEqual((await api('GET', '/api/me', { cookie: a.cookie })).json.user.equippedDeck, { id: d.id, exotic: true });
    assert.equal((await api('PUT', '/api/deck', { cookie: a.cookie, body: { id: d.id, exotic: false } })).status, 403);

    assert.ok(dust0 >= 0 && dustAfter1 >= dust0);
  } finally {
    process.env.TBC_TEST_EXOTIC = '0';
  }
});

test('barajas: duplicado exótico determinista suma 500 de polvo (lógica con BD)', async () => {
  const a = await register('exotica_dupe');
  const { openPack } = await import('../server/shop.js');
  const { q } = await import('../server/db.js');
  process.env.TBC_TEST_EXOTIC = '1';
  try {
    // RNG fijo: siempre la primera baraja de pago
    const first = openPack(a.user.id, 'moon', () => 0.5, (min) => min);
    const dk = first.items.find((x) => x.kind === 'deck');
    assert.equal(dk.isNew, true);
    const second = openPack(a.user.id, 'moon', () => 0.5, (min) => min);
    const dk2 = second.items.find((x) => x.kind === 'deck');
    assert.equal(dk2.id, dk.id);
    assert.equal(dk2.isNew, false);
    assert.equal(dk2.dust, 500);
    const polvo = q("SELECT qty FROM user_items WHERE user_id = ? AND item_id = 'polvo'").get(a.user.id).qty;
    assert.ok(polvo >= 500);
  } finally {
    process.env.TBC_TEST_EXOTIC = '0';
  }
});

// --- cosméticos de perfil ---
const NO_COSMETICS = { frame: null, portrait: null, banner: null, title: null };

test('cosméticos: tienda, compra, no repetir, sin saldo, price:0 no comprable', async () => {
  const { COSMETICS, COSMETIC_PACK } = await import('../shared/cosmetics.js');
  const a = await register('cosm_user');
  const other = await register('cosm_otro');
  const shop = (await api('GET', '/api/shop', { cookie: a.cookie })).json;
  assert.equal(shop.cosmetics.length, COSMETICS.length);
  assert.ok(shop.cosmetics.every((c) => c.owned === false && c.id && c.kind && c.rarity));
  assert.deepEqual(shop.cosmeticPack, COSMETIC_PACK);
  assert.ok(!shop.packs.some((p) => p.id === 'mirror'));
  let col = (await api('GET', '/api/collection', { cookie: a.cookie })).json;
  assert.deepEqual(col.cosmetics, []);
  assert.deepEqual(col.profileCosmetics, NO_COSMETICS);
  assert.deepEqual((await api('GET', '/api/me', { cookie: a.cookie })).json.user.cosmetics, NO_COSMETICS);

  const buy = (cookie, id) => api('POST', '/api/shop/cosmetic', { cookie, body: { id } });
  assert.equal((await buy(a.cookie, 'nope')).status, 400);
  assert.equal((await buy(a.cookie, 123)).status, 400);
  assert.equal((await buy(a.cookie, 'frame_ojo')).status, 400); // price:0, solo en sobre
  assert.equal((await buy(a.cookie, 'portrait_polilla')).status, 400); // mítico
  assert.equal((await buy(a.cookie, 'banner_aurora')).status, 402); // 2800 > 1000
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance, 1000);

  const ok = await buy(a.cookie, 'frame_filo');
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.json.balance, 800);
  assert.deepEqual(ok.json.item, { kind: 'cosmetic', id: 'frame_filo', isNew: true });
  assert.equal(ok.json.cosmetics.find((c) => c.id === 'frame_filo').owned, true);
  assert.equal(ok.json.cosmetics.filter((c) => c.owned).length, 1);
  assert.equal((await buy(a.cookie, 'frame_filo')).status, 409);
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance, 800);
  col = (await api('GET', '/api/collection', { cookie: a.cookie })).json;
  assert.deepEqual(col.cosmetics, ['frame_filo']);
  assert.equal((await api('GET', '/api/shop', { cookie: other.cookie })).json.cosmetics.find((c) => c.id === 'frame_filo').owned, false);
});

test('cosméticos: equipar propio, ajeno, tipo equivocado y null; perfil público', async () => {
  const a = await register('cosm_equipa');
  const b = await register('cosm_amigo');
  const buy = (cookie, id) => api('POST', '/api/shop/cosmetic', { cookie, body: { id } });
  const put = (cookie, body) => api('PUT', '/api/profile/cosmetics', { cookie, body });
  assert.equal((await buy(a.cookie, 'frame_filo')).status, 200);
  assert.equal((await buy(a.cookie, 'title_aprendiz')).status, 200);
  assert.equal((await buy(b.cookie, 'portrait_gato')).status, 200);
  assert.equal((await put(b.cookie, { portrait: 'portrait_gato' })).status, 200);

  const eq = await put(a.cookie, { frame: 'frame_filo', title: 'title_aprendiz' });
  assert.equal(eq.status, 200, eq.text);
  assert.deepEqual(eq.json.profileCosmetics, { frame: 'frame_filo', portrait: null, banner: null, title: 'title_aprendiz' });
  assert.deepEqual((await api('GET', '/api/me', { cookie: a.cookie })).json.user.cosmetics, eq.json.profileCosmetics);
  assert.deepEqual((await api('GET', '/api/collection', { cookie: a.cookie })).json.profileCosmetics, eq.json.profileCosmetics);

  // validaciones: nada cambia si algo falla
  assert.equal((await put(a.cookie, { portrait: 'portrait_gato' })).status, 403); // es de otro usuario
  assert.equal((await put(a.cookie, { banner: 'banner_tapiz' })).status, 403); // no lo tiene
  assert.equal((await put(a.cookie, { portrait: 'frame_filo' })).status, 400); // tipo equivocado
  assert.equal((await put(a.cookie, { frame: 'title_aprendiz' })).status, 400);
  assert.equal((await put(a.cookie, { frame: 'nope' })).status, 400);
  assert.equal((await put(a.cookie, { frame: 7 })).status, 400);
  assert.equal((await put(a.cookie, { frame: null, portrait: 'portrait_gato' })).status, 403); // atómico
  assert.deepEqual((await api('GET', '/api/me', { cookie: a.cookie })).json.user.cosmetics, eq.json.profileCosmetics);

  // perfil público, búsqueda y amigos
  const pub = (await api('GET', '/api/users/cosm_equipa', { cookie: b.cookie })).json.user;
  assert.deepEqual(pub.cosmetics, eq.json.profileCosmetics);
  const found = (await api('GET', '/api/users?q=cosm_equipa', { cookie: b.cookie })).json.users.find((u) => u.username === 'cosm_equipa');
  assert.deepEqual(found.cosmetics, eq.json.profileCosmetics);
  assert.equal((await api('POST', '/api/friends/request', { cookie: b.cookie, body: { username: 'cosm_equipa' } })).status, 200);
  assert.equal((await api('POST', '/api/friends/cosm_amigo/accept', { cookie: a.cookie })).status, 200);
  const fr = (await api('GET', '/api/friends', { cookie: b.cookie })).json.friends.find((u) => u.username === 'cosm_equipa');
  assert.deepEqual(fr.cosmetics, eq.json.profileCosmetics);
  assert.deepEqual((await api('GET', '/api/users/cosm_amigo', { cookie: a.cookie })).json.user.cosmetics,
    { frame: null, portrait: 'portrait_gato', banner: null, title: null });

  // quitar con null; las claves ausentes no cambian
  const clr = await put(a.cookie, { frame: null });
  assert.deepEqual(clr.json.profileCosmetics, { frame: null, portrait: null, banner: null, title: 'title_aprendiz' });
  assert.deepEqual((await put(a.cookie, {})).json.profileCosmetics, clr.json.profileCosmetics);
});

test('cosméticos: Sobre del Espejo cobra, da 3 objetos y el polvo por duplicado es forzable', async () => {
  const { COSMETICS_BY_ID, COSMETIC_PACK, COSMETIC_DUPE_DUST } = await import('../shared/cosmetics.js');
  const a = await register('cosm_sobre');
  const open = (cookie) => api('POST', '/api/shop/open', { cookie, body: { packId: 'mirror' } });
  const r = await open(a.cookie);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.balance, 1000 - COSMETIC_PACK.price);
  assert.equal(r.json.items.length, COSMETIC_PACK.slots);
  for (const it of r.json.items) {
    assert.equal(it.kind, 'cosmetic');
    assert.ok(COSMETICS_BY_ID[it.id]);
    assert.equal(typeof it.isNew, 'boolean');
    assert.equal(it.dust === undefined, it.isNew);
  }
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance, 400);
  const col = (await api('GET', '/api/collection', { cookie: a.cookie })).json;
  assert.deepEqual(col.cosmetics, [...new Set(r.json.items.map((i) => i.id))].sort());
  assert.equal((await open(a.cookie)).status, 402); // 400 < 600
  assert.equal((await api('GET', '/api/me', { cookie: a.cookie })).json.user.balance, 400);

  // duplicado forzado (mismo id en los 3 huecos): 1 nuevo + 2 repetidos con polvo
  const b = await register('cosm_dupe');
  process.env.TBC_TEST_COSMETIC = 'frame_eclipse';
  try {
    const d = await open(b.cookie);
    assert.equal(d.status, 200, d.text);
    assert.deepEqual(d.json.items, [
      { kind: 'cosmetic', id: 'frame_eclipse', isNew: true },
      { kind: 'cosmetic', id: 'frame_eclipse', isNew: false, dust: COSMETIC_DUPE_DUST.mitico },
      { kind: 'cosmetic', id: 'frame_eclipse', isNew: false, dust: COSMETIC_DUPE_DUST.mitico },
    ]);
    const c2 = (await api('GET', '/api/collection', { cookie: b.cookie })).json;
    assert.equal(c2.items.polvo, 2 * COSMETIC_DUPE_DUST.mitico);
    assert.deepEqual(c2.cosmetics, ['frame_eclipse']);
  } finally { delete process.env.TBC_TEST_COSMETIC; }
});

test('cosméticos: el sobre puede dar price:0 y míticos (RNG fijo, lógica con BD)', async () => {
  const a = await register('cosm_rng');
  const { openPack, rollCosmeticPack } = await import('../server/shop.js');
  const { q } = await import('../server/db.js');
  const { COSMETICS, cosmeticsOfKind } = await import('../shared/cosmetics.js');
  assert.deepEqual(rollCosmeticPack(() => 0, (min) => min), ['frame_filo', 'frame_filo', 'frame_filo']);
  assert.deepEqual(rollCosmeticPack(() => 0.999, (min, max) => max), ['title_ojo', 'title_ojo', 'title_ojo']);
  assert.equal(COSMETICS.find((c) => c.id === 'title_ojo').price, 0);
  const res = openPack(a.user.id, 'mirror', () => 0.999, (min, max) => max);
  assert.equal(res.items[0].isNew, true);
  assert.equal(res.items[1].dust, 300);
  assert.equal(q('SELECT COUNT(*) AS n FROM user_cosmetics WHERE user_id = ?').get(a.user.id).n, 1);
  // todos los cosméticos son alcanzables por tipo
  assert.ok(cosmeticsOfKind('banner').length > 0);
});

test('cosméticos: el catálogo de supabase/schema.sql coincide con shared/cosmetics.js', async () => {
  const { readFileSync } = await import('node:fs');
  const { COSMETICS, COSMETIC_PACK, COSMETIC_DUPE_DUST } = await import('../shared/cosmetics.js');
  const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  const body = (name) => new RegExp(`function public\\.${name}\\(\\)[^$]*\\$f\\$\\s*select '([\\s\\S]*?)'::jsonb`).exec(sql)[1];
  const cat = JSON.parse(body('_tbc_cosmetics'));
  const pick = ({ id, kind, name, desc, rarity, price, animated }) => ({ id, kind, name, desc, rarity, price, animated });
  assert.deepEqual(cat, COSMETICS.map(pick));
  const pack = JSON.parse(body('_tbc_cosmetic_pack'));
  const { id, name, price, slots, odds, desc } = COSMETIC_PACK;
  assert.deepEqual(pack, { id, name, price, slots, odds, desc });
  for (const [r, n] of Object.entries(COSMETIC_DUPE_DUST)) assert.match(sql, new RegExp(`when '${r}' then ${n}\\b`));
});

test('salas: «reveal» (cartas de los rivales) se valida, tiene valor por defecto y llega a la lista y al motor', async () => {
  let n = 0;
  const mk = async (mode, reveal) => {
    const u = await register('reveal_u' + ++n);
    const body = { name: 'R' + n, mode, private: false, maxPlayers: 3, stakes: 'low', bots: true };
    if (reveal !== undefined) body.reveal = reveal;
    const r = await api('POST', '/api/rooms', { cookie: u.cookie, body });
    return { u, r };
  };
  assert.equal((await mk('blackjack', 'casi')).r.status, 400);
  assert.equal((await mk('holdem', 5)).r.status, 400);
  const rooms = {};
  for (const [mode, reveal, want] of [['blackjack', undefined, 'all'], ['holdem', undefined, 'none'], ['blackjack', null, 'all'], ['blackjack', 'none', 'none'], ['blackjack', 'one', 'one'], ['holdem', 'all', 'all']]) {
    const { u, r } = await mk(mode, reveal);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.room.reveal, want, `${mode} ${reveal}`);
    rooms[`${mode}:${reveal}`] = { u, room: r.json.room };
  }
  const list = (await api('GET', '/api/rooms', { cookie: rooms['blackjack:one'].u.cookie })).json.rooms;
  assert.equal(list.find((r) => r.id === rooms['blackjack:one'].room.id).reveal, 'one');
  assert.equal(list.find((r) => r.id === rooms['holdem:undefined'].room.id).reveal, 'none');

  // El motor aplica la regla: en una sala de hold'em «one» ves la primera carta de los bots y no la segunda.
  const { u, room } = rooms['holdem:all'];
  const w = await wsConnect(u.cookie);
  w.send({ t: 'join', roomId: room.id });
  const st = await w.waitFor((m) => m.t === 'state' && m.view.players.some((p) => p.id !== String(u.user.id) && p.cards.length === 2));
  assert.equal(st.view.config.reveal, 'all');
  assert.ok(st.view.players.filter((p) => p.id !== String(u.user.id)).every((p) => p.cards.every((c) => c)));
  w.send({ t: 'leave' });
  w.close();
  const o = rooms['blackjack:none'];
  const w2 = await wsConnect(o.u.cookie);
  w2.send({ t: 'join', roomId: o.room.id });
  const st2 = await w2.waitFor((m) => m.t === 'state' && m.view.config?.reveal === 'none');
  assert.equal(st2.view.config.reveal, 'none');
  w2.send({ t: 'leave' });
  w2.close();
});

test('salas: baraja de la sala (deck): por defecto la equipada, se valida la propiedad y llega a la lista, al código y al mensaje room del WS', async () => {
  const a = await register('deckroom_a');
  const other = await register('deckroom_b');
  const mk = (u, deck, extra = {}) => api('POST', '/api/rooms', { cookie: u.cookie, body: { name: 'Baraja', mode: 'blackjack', private: false, maxPlayers: 3, stakes: 'low', bots: true, ...(deck !== undefined ? { deck } : {}), ...extra } });
  // por defecto: la equipada (grabado)
  let r = await mk(a);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.json.room.deck, { id: 'grabado', exotic: false });
  // validaciones
  assert.equal((await mk(a, { id: 'nope', exotic: false })).status, 400);
  assert.equal((await mk(a, 'talavera')).status, 400);
  assert.equal((await mk(a, { id: 'talavera', exotic: 'si' })).status, 400);
  assert.equal((await mk(a, { id: 'talavera', exotic: false })).status, 403); // no la posee
  assert.equal((await mk(a, { id: 'grabado', exotic: true })).status, 403);
  assert.deepEqual((await mk(other, { id: 'grabado', exotic: false })).json.room.deck, { id: 'grabado', exotic: false }); // la de la casa siempre
  // comprar: normal sí, exótica no
  assert.equal((await api('POST', '/api/shop/deck', { cookie: a.cookie, body: { deckId: 'talavera' } })).status, 200);
  assert.equal((await mk(a, { id: 'talavera', exotic: true })).status, 403);
  assert.equal((await mk(other, { id: 'talavera', exotic: false })).status, 403); // la de otro usuario no
  const t = await mk(a, { id: 'talavera', exotic: false, extra: 1 }, { name: 'Talavera' });
  assert.equal(t.status, 200, t.text);
  assert.deepEqual(t.json.room.deck, { id: 'talavera', exotic: false });
  // con una baraja equipada y sin indicar la de la sala, se usa la equipada (también la exótica)
  process.env.TBC_TEST_DECK_EXOTIC = '1';
  try { assert.equal((await api('POST', '/api/shop/deck', { cookie: a.cookie, body: { deckId: 'marselles' } })).json.deck.exotic, true); } finally { process.env.TBC_TEST_DECK_EXOTIC = '0'; }
  assert.equal((await api('PUT', '/api/deck', { cookie: a.cookie, body: { id: 'marselles', exotic: true } })).status, 200);
  const e = await mk(a, undefined, { name: 'Equipada' });
  assert.deepEqual(e.json.room.deck, { id: 'marselles', exotic: true });
  // lista pública, búsqueda por código y mensaje room del WS
  const list = (await api('GET', '/api/rooms', { cookie: other.cookie })).json.rooms;
  assert.deepEqual(list.find((x) => x.id === t.json.room.id).deck, { id: 'talavera', exotic: false });
  assert.deepEqual(list.find((x) => x.id === e.json.room.id).deck, { id: 'marselles', exotic: true });
  assert.equal((await api('POST', '/api/shop/deck', { cookie: other.cookie, body: { deckId: 'talavera' } })).status, 200);
  const pr = await mk(other, { id: 'talavera', exotic: false }, { name: 'Privada', private: true });
  assert.equal(pr.status, 200, pr.text);
  assert.deepEqual((await api('GET', '/api/rooms/code/' + pr.json.room.code, { cookie: other.cookie })).json.room.deck, { id: 'talavera', exotic: false });
  const w = await wsConnect(other.cookie);
  w.send({ t: 'join', roomId: t.json.room.id });
  const m = await w.waitFor((x) => x.t === 'room' || x.t === 'error');
  assert.equal(m.t, 'room', JSON.stringify(m));
  assert.deepEqual(m.room.deck, { id: 'talavera', exotic: false }, 'todos ven la baraja de la sala, no la suya');
  w.send({ t: 'leave' });
  w.close();
});

test('sala de espera: la mano espera 10 s (o a que todos estén listos) y quien entra con la partida en marcha juega desde la siguiente mano', async () => {
  process.env.TBC_LOBBY_MS = '2500';
  try {
    const a = await register('lobby_a');
    const b = await register('lobby_b');
    const c = await register('lobby_c');
    const r = await api('POST', '/api/rooms', { cookie: a.cookie, body: { name: 'Espera', mode: 'blackjack', private: false, maxPlayers: 4, stakes: 'low', bots: true } });
    assert.equal(r.status, 200, r.text);
    const roomId = r.json.room.id;
    const wa = await wsConnect(a.cookie);
    const wb = await wsConnect(b.cookie);
    const wc = await wsConnect(c.cookie);
    const handNo = (w) => Math.max(0, ...w.msgs.filter((m) => m.t === 'state').map((m) => m.view.handNo || 0));

    // 1) entra el primero: espera con plazo y sin mano; el segundo se une durante la espera
    wa.send({ t: 'join', roomId });
    const ra = await wa.waitFor((m) => m.t === 'room');
    assert.ok(ra.room.lobby, 'estado de espera en room');
    assert.ok(ra.room.lobby.until > Date.now() && ra.room.lobby.until - ra.room.lobby.serverNow <= 2500);
    assert.deepEqual(ra.room.lobby.ready, []);
    wb.send({ t: 'join', roomId });
    await wb.waitFor((m) => m.t === 'room' && m.room.lobby);
    await new Promise((res) => setTimeout(res, 2200)); // más que el arranque normal (1,5 s)
    assert.equal(handNo(wa), 0, 'la mano no empieza mientras dura la espera');

    // 2) A listo: se difunde, pero falta B
    wa.send({ t: 'ready' });
    const rd = await wb.waitFor((m) => m.t === 'room' && m.room.lobby?.ready.includes(String(a.user.id)));
    assert.ok(rd);
    assert.equal(handNo(wa), 0);
    // 3) B listo: todos listos, la espera acaba antes de tiempo y empieza la mano
    wb.send({ t: 'ready' });
    await wa.waitFor((m) => m.t === 'room' && m.room.lobby === null);
    await wa.waitFor((m) => m.t === 'state' && m.view.handNo >= 1, 5000);

    // 4) entra C con la partida en marcha: sin espera, se sienta y los demás no se paran
    const before = handNo(wa);
    wc.send({ t: 'join', roomId });
    const rc = await wc.waitFor((m) => m.t === 'room');
    assert.equal(rc.room.lobby, null);
    assert.ok(rc.room.players.some((p) => p.username === 'lobby_c'));
    await wc.waitFor((m) => m.t === 'state');
    wc.send({ t: 'ready' }); // sin espera: se ignora sin error
    await new Promise((res) => setTimeout(res, 300));
    assert.ok(!wc.msgs.some((m) => m.t === 'error'));
    assert.ok(handNo(wa) >= before);
    for (const w of [wa, wb, wc]) { w.send({ t: 'leave' }); w.close(); }

    // 5) sin nadie listo, la espera termina sola
    process.env.TBC_LOBBY_MS = '700';
    const d = await register('lobby_d');
    const r2 = await api('POST', '/api/rooms', { cookie: d.cookie, body: { name: 'Espera2', mode: 'blackjack', private: false, maxPlayers: 4, stakes: 'low', bots: true } });
    const wd = await wsConnect(d.cookie);
    wd.send({ t: 'join', roomId: r2.json.room.id });
    await wd.waitFor((m) => m.t === 'room' && m.room.lobby);
    await wd.waitFor((m) => m.t === 'room' && m.room.lobby === null, 3000);
    await wd.waitFor((m) => m.t === 'state' && m.view.handNo >= 1, 5000);
    wd.send({ t: 'leave' }); wd.close();
  } finally { process.env.TBC_LOBBY_MS = '0'; }
});

test('salas: Presagio opcional («omen»): apagado por defecto, se valida y llega a la lista y al motor', async () => {
  let n = 0;
  const mk = async (mode, omen) => {
    const u = await register('omen_u' + ++n);
    const body = { name: 'P' + n, mode, private: false, maxPlayers: 3, stakes: 'low', bots: true };
    if (omen !== undefined) body.omen = omen;
    return { u, r: await api('POST', '/api/rooms', { cookie: u.cookie, body }) };
  };
  assert.equal((await mk('blackjack', 'si')).r.status, 400);
  assert.equal((await mk('holdem', 1)).r.status, 400);
  const off = await mk('blackjack');
  const on = await mk('blackjack', true);
  assert.equal(off.r.status, 200, off.r.text);
  assert.equal(off.r.json.room.omen, false, 'por defecto sin Presagio');
  assert.equal(on.r.json.room.omen, true);
  const list = (await api('GET', '/api/rooms', { cookie: on.u.cookie })).json.rooms;
  assert.equal(list.find((r) => r.id === on.r.json.room.id).omen, true);
  assert.equal(list.find((r) => r.id === off.r.json.room.id).omen, false);
  // El motor aplica la regla: con Presagio la vista trae `omen`; sin él, null.
  for (const [o, want] of [[on, true], [off, false]]) {
    const w = await wsConnect(o.u.cookie);
    w.send({ t: 'join', roomId: o.r.json.room.id });
    const st = await w.waitFor((m) => m.t === 'state' && m.view.handNo >= 1 && m.view.config?.omen === want);
    assert.equal(!!st.view.omen, want);
    w.send({ t: 'leave' });
    w.close();
  }
});
