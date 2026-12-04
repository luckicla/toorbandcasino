// Servidor HTTP de Toorband Casino: API, estáticos, WebSocket. Cero dependencias.
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AVATAR_DIR, closeDb } from './db.js';
import {
  HttpError, createRouter, sendJson, readJson, securityHeaders, clientIp, safeResolve, serveFile,
} from './http.js';
import { authenticate, apiLimiter, purgeExpiredSessions, authLimiter } from './auth.js';
import { allRoutes } from './api/index.js';
import * as ws from './ws.js';
import * as rooms from './rooms.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const SHARED = path.join(ROOT, 'shared');

const router = createRouter();
router.addAll(allRoutes);

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

async function handleApi(req, res, url) {
  const ip = clientIp(req);
  if (!apiLimiter.take(ip)) throw new HttpError(429, 'Demasiadas peticiones');
  if (req.method === 'OPTIONS') throw new HttpError(405, 'Método no permitido');
  // Anti-CSRF: toda petición que modifica exige la cabecera personalizada.
  if (!SAFE_METHODS.has(req.method) && req.headers['x-tbc'] !== '1') throw new HttpError(403, 'Petición no válida');
  const m = router.match(req.method === 'HEAD' ? 'GET' : req.method, url.pathname);
  if (m.notFound) throw new HttpError(404, 'No encontrado');
  if (m.methodNotAllowed) throw new HttpError(405, 'Método no permitido');
  const { route, params } = m;

  const session = authenticate(req);
  const headers = [];
  const ctx = {
    req, res, params, ip, user: session?.user || null, session,
    query: Object.fromEntries(url.searchParams),
    body: {},
    setCookie: (c) => headers.push(c),
  };
  if (session?.setCookie) headers.push(session.setCookie);
  if (route.auth === 'required' && !session) throw new HttpError(401, 'Debes iniciar sesión');

  if (!SAFE_METHODS.has(req.method)) ctx.body = await readJson(req, route.maxBody);
  const out = await route.handler(ctx);
  sendJson(res, 200, out ?? { ok: true }, headers.length ? { 'Set-Cookie': headers } : {});
}

async function handleStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Método no permitido');
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { throw new HttpError(400, 'Ruta no válida'); }

  if (rel.startsWith('/avatars/')) {
    const file = rel.slice('/avatars/'.length);
    if (!/^[a-f0-9]{32}\.(png|jpg|webp)$/.test(file)) throw new HttpError(404, 'No encontrado');
    if (await serveFile(req, res, path.join(AVATAR_DIR, file), { cache: 'public, max-age=31536000, immutable' })) return;
    throw new HttpError(404, 'No encontrado');
  }
  if (rel.startsWith('/shared/')) {
    const full = safeResolve(SHARED, rel.slice('/shared/'.length));
    if (full && (await serveFile(req, res, full))) return;
    throw new HttpError(404, 'No encontrado');
  }
  const full = safeResolve(PUBLIC, rel === '/' ? 'index.html' : rel.slice(1));
  if (full && (await serveFile(req, res, full))) return;
  // Fallback SPA: rutas sin extensión.
  const last = rel.split('/').pop();
  if (!last.includes('.') && !rel.startsWith('/ws')) {
    if (await serveFile(req, res, path.join(PUBLIC, 'index.html'))) return;
  }
  throw new HttpError(404, 'No encontrado');
}

async function onRequest(req, res) {
  for (const [k, v] of Object.entries(securityHeaders(req))) res.setHeader(k, v);
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); res.end('ok'); return; }
    if (url.pathname.startsWith('/api/') || url.pathname === '/api') await handleApi(req, res, url);
    else await handleStatic(req, res, url.pathname);
  } catch (e) {
    if (res.headersSent) { res.destroy(); return; }
    if (e instanceof HttpError) {
      const extra = e.status === 413 ? { Connection: 'close' } : {};
      const wantsJson = String(req.url).startsWith('/api/');
      if (wantsJson) sendJson(res, e.status, { error: e.message, ...(e.extra || {}) }, extra);
      else {
        res.writeHead(e.status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
        res.end(e.message);
      }
      return;
    }
    console.error('Error no controlado:', e);
    sendJson(res, 500, { error: 'Error interno del servidor' });
  }
}

/** Crea y arranca el servidor. port=0 para puerto aleatorio. */
export function start(port = Number(process.env.PORT) || 3000, host = process.env.HOST || '0.0.0.0') {
  const recovered = rooms.recoverSeats();
  if (recovered) console.log(`Recuperados ${recovered} asientos huérfanos.`);
  purgeExpiredSessions();
  const gc = setInterval(purgeExpiredSessions, 3600_000);
  gc.unref();

  const server = http.createServer(onRequest);
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 5_000;
  server.maxHeadersCount = 64;
  server.on('upgrade', (req, socket) => ws.handleUpgrade(req, socket));
  server.on('clientError', (_e, socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); });
  server.stop = () => new Promise((resolve) => {
    clearInterval(gc);
    rooms.shutdown();
    ws.closeAll();
    authLimiter.stop();
    apiLimiter.stop();
    server.close(() => resolve());
    server.closeAllConnections?.();
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const server = await start();
  const addr = server.address();
  console.log(`Toorband Casino escuchando en http://localhost:${addr.port}`);
  const bye = async () => { await server.stop(); closeDb(); process.exit(0); };
  process.on('SIGINT', bye);
  process.on('SIGTERM', bye);
}
