// Estáticos: compresión br/gzip con caché en memoria, ETag por contenido y 304.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const tmp = mkdtempSync(path.join(tmpdir(), 'tbc-static-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'test.db');

let server, port, mod, httpMod;
before(async () => {
  mod = await import('../server/index.js');
  httpMod = await import('../server/http.js');
  server = await mod.start(0, '127.0.0.1');
  port = server.address().port;
});
after(async () => {
  await server.stop();
  (await import('../server/db.js')).closeDb();
  rmSync(tmp, { recursive: true, force: true });
});

// Cliente a mano: fetch() descomprime solo y ocultaría Content-Encoding.
const get = (p, headers = {}, method = 'GET') => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path: p, method, headers }, (res) => {
    const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
  });
  req.on('error', reject); req.end();
});

test('texto grande: br > gzip > identidad, mismo contenido y Vary', async () => {
  const id = await get('/css/base.css', { 'accept-encoding': 'identity' });
  assert.equal(id.status, 200);
  assert.equal(id.headers['content-encoding'], undefined);
  assert.match(id.headers.vary, /Accept-Encoding/i);
  const br = await get('/css/base.css', { 'accept-encoding': 'gzip, br' });
  assert.equal(br.headers['content-encoding'], 'br');
  assert.deepEqual(zlib.brotliDecompressSync(br.body), id.body);
  assert.ok(br.body.length < id.body.length / 3, 'br debería reducir >3x un CSS');
  assert.equal(Number(br.headers['content-length']), br.body.length);
  const gz = await get('/css/base.css', { 'accept-encoding': 'gzip' });
  assert.equal(gz.headers['content-encoding'], 'gzip');
  assert.deepEqual(zlib.gunzipSync(gz.body), id.body);
  const no = await get('/css/base.css', { 'accept-encoding': 'br;q=0, gzip;q=0' });
  assert.equal(no.headers['content-encoding'], undefined);
  assert.notEqual(br.headers.etag, gz.headers.etag, 'cada representación lleva su ETag');
  assert.notEqual(br.headers.etag, id.headers.etag);
});

test('ETag/304: lista, débil (W/) y comodín; HEAD sin cuerpo; Cache-Control revalida', async () => {
  const r = await get('/js/app.js', { 'accept-encoding': 'br' });
  const et = r.headers.etag;
  assert.match(r.headers['cache-control'], /no-cache/);
  for (const inm of [et, 'W/' + et, '"zzz", ' + et, '*']) assert.equal((await get('/js/app.js', { 'accept-encoding': 'br', 'if-none-match': inm })).status, 304, inm);
  assert.equal((await get('/js/app.js', { 'accept-encoding': 'br', 'if-none-match': '"otro"' })).status, 200);
  // el ETag de br no sirve para gzip (otra representación)
  assert.equal((await get('/js/app.js', { 'accept-encoding': 'gzip', 'if-none-match': et })).status, 200);
  const h = await get('/js/app.js', { 'accept-encoding': 'gzip' }, 'HEAD');
  assert.equal(h.status, 200); assert.equal(h.body.length, 0); assert.ok(Number(h.headers['content-length']) > 0);
});

test('helpers: pickEncoding y etagMatches; SPA fallback y path traversal siguen igual', async () => {
  const { pickEncoding, etagMatches, staticCacheStats } = httpMod;
  assert.equal(pickEncoding('gzip, deflate, br'), 'br');
  assert.equal(pickEncoding('gzip'), 'gzip');
  assert.equal(pickEncoding('br;q=0, gzip;q=0.5'), 'gzip');
  assert.equal(pickEncoding(''), null);
  assert.equal(pickEncoding('identity'), null);
  assert.ok(etagMatches('W/"a", "b"', '"b"'));
  assert.ok(!etagMatches('"a"', '"b"'));
  assert.ok(staticCacheStats().files > 0);
  const spa = await get('/sala/xyz', { 'accept-encoding': 'br' });
  assert.equal(spa.status, 200); assert.match(spa.headers['content-type'], /html/);
  assert.notEqual((await get('/shared/%2e%2e/server/db.js')).status, 200);
});
