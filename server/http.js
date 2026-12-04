// Utilidades HTTP: errores, JSON, cookies, cabeceras de seguridad, router y estáticos.
import { createReadStream } from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzip, brotliCompress, constants as zc } from 'node:zlib';
import { promisify } from 'node:util';
import path from 'node:path';

const gzipAsync = promisify(gzip);
const brotliAsync = promisify(brotliCompress);

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const MAX_BODY = 600 * 1024;

export function securityHeaders(req) {
  const host = String(req.headers.host || '');
  const hostOk = /^[a-z0-9.\-:[\]]{1,255}$/i.test(host) ? host : null;
  const connect = hostOk ? `'self' ws://${hostOk} wss://${hostOk}` : "'self'";
  const h = {
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self'",
      // 'unsafe-inline' solo en estilos: el SVG generado por código usa atributos style.
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob:",
      `connect-src ${connect}`,
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
  };
  if (process.env.COOKIE_SECURE === '1') h['Strict-Transport-Security'] = 'max-age=31536000';
  return h;
}

export function sendJson(res, status, obj, extra = {}) {
  const body = Buffer.from(JSON.stringify(obj));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...extra,
  });
  res.end(body);
}

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k || k in out) continue;
    out[k] = part.slice(i + 1).trim();
  }
  return out;
}

export function clientIp(req) {
  if (process.env.TRUST_PROXY === '1') {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (xff.length) return xff[xff.length - 1];
  }
  return req.socket.remoteAddress || 'unknown';
}

/** Lee el cuerpo con límite estricto. Lanza HttpError(413) si se excede. */
export function readBody(req, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > limit) {
      reject(new HttpError(413, 'Cuerpo demasiado grande'));
      return;
    }
    const chunks = [];
    let size = 0;
    let done = false;
    req.on('data', (c) => {
      if (done) return;
      size += c.length;
      if (size > limit) {
        done = true;
        reject(new HttpError(413, 'Cuerpo demasiado grande'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks)); } });
    req.on('error', (e) => { if (!done) { done = true; reject(e); } });
  });
}

export async function readJson(req, limit) {
  const buf = await readBody(req, limit);
  if (buf.length === 0) return {};
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (!ct.startsWith('application/json')) throw new HttpError(415, 'Tipo de contenido no soportado');
  let v;
  try { v = JSON.parse(buf.toString('utf8')); } catch { throw new HttpError(400, 'JSON no válido'); }
  if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new HttpError(400, 'Se esperaba un objeto JSON');
  return v;
}

// --- Router ---
export function createRouter() {
  const routes = [];
  return {
    add(method, pattern, handler, opts = {}) {
      const keys = [];
      const re = new RegExp('^' + pattern.replace(/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
      routes.push({ method, re, keys, handler, auth: opts.auth || 'required', maxBody: opts.maxBody || MAX_BODY, rl: opts.rl || null });
    },
    addAll(list) { for (const [m, p, h, o] of list) this.add(m, p, h, o); },
    match(method, pathname) {
      let pathMatched = false;
      for (const r of routes) {
        const m = r.re.exec(pathname);
        if (!m) continue;
        pathMatched = true;
        if (r.method !== method) continue;
        const params = {};
        try { r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); } catch { return { notFound: true }; }
        return { route: r, params };
      }
      return pathMatched ? { methodNotAllowed: true } : { notFound: true };
    },
  };
}

// --- Estáticos ---
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.map': 'application/json; charset=utf-8',
};

/** Resuelve una ruta relativa dentro de root sin salirse (anti path traversal). */
export function safeResolve(root, rel) {
  if (rel.includes('\0') || rel.includes('\\')) return null;
  const norm = path.posix.normalize('/' + rel);
  const segs = norm.split('/').filter(Boolean);
  if (segs.some((s) => s === '..' || s.startsWith('.'))) return null;
  const full = path.resolve(root, ...segs);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return full;
}

// Tipos que se comprimen (texto). Imágenes, fuentes woff2, etc. ya vienen comprimidos: se envían tal cual.
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.webmanifest', '.map']);
const MIN_COMPRESS = 1024;            // por debajo no compensa
const MAX_CACHED_FILE = 4 * 1024 * 1024;
const MAX_CACHE_BYTES = Number(process.env.STATIC_CACHE_MB || 48) * 1024 * 1024;

// Caché en memoria: ruta -> { size, mtimeMs, raw, etag, enc: { br, gzip } (promesas de Buffer) }.
// Se revalida con stat() en cada petición (barato): si el archivo cambia en disco se descarta.
const fileCache = new Map();
let cacheBytes = 0;
const entryBytes = (e) => e.raw.length + (e.brBytes || 0) + (e.gzBytes || 0);

function cacheDrop(full) {
  const e = fileCache.get(full);
  if (e) { cacheBytes -= entryBytes(e); fileCache.delete(full); }
}
function cacheTrim() {
  for (const k of fileCache.keys()) { // orden de inserción = el más antiguo primero
    if (cacheBytes <= MAX_CACHE_BYTES) break;
    cacheDrop(k);
  }
}
/** Solo para tests/diagnóstico. */
export const staticCacheStats = () => ({ files: fileCache.size, bytes: cacheBytes });
export function clearStaticCache() { fileCache.clear(); cacheBytes = 0; }

/** Elige br > gzip según Accept-Encoding (respeta q=0). */
export function pickEncoding(header) {
  const h = String(header || '');
  if (!h) return null;
  const q = (name) => {
    const m = new RegExp('(?:^|[\\s,])' + name + '(?:;\\s*q=([0-9.]+))?(?=\\s*(?:,|$))', 'i').exec(h);
    return m ? (m[1] === undefined ? 1 : Number(m[1])) : 0;
  };
  if (q('br') > 0) return 'br';
  if (q('gzip') > 0 || q('x-gzip') > 0) return 'gzip';
  return null;
}

/** ¿If-None-Match coincide? Acepta listas, «*» y comparación débil (W/). */
export function etagMatches(inm, etag) {
  if (!inm) return false;
  if (inm.trim() === '*') return true;
  const strip = (t) => t.trim().replace(/^W\//, '');
  const want = strip(etag);
  return inm.split(',').some((t) => strip(t) === want);
}

async function loadCached(full, st) {
  const hit = fileCache.get(full);
  if (hit && hit.size === st.size && hit.mtimeMs === st.mtimeMs) return hit;
  cacheDrop(full);
  const raw = await readFile(full);
  const etag = '"' + createHash('sha1').update(raw).digest('base64url').slice(0, 22) + '"';
  const e = { k: full, size: st.size, mtimeMs: st.mtimeMs, raw, etag, enc: {}, brBytes: 0, gzBytes: 0 };
  fileCache.set(full, e); cacheBytes += raw.length; cacheTrim();
  return e;
}
function variant(e, enc) {
  if (!e.enc[enc]) {
    e.enc[enc] = (enc === 'br'
      ? brotliAsync(e.raw, { params: { [zc.BROTLI_PARAM_QUALITY]: 6, [zc.BROTLI_PARAM_SIZE_HINT]: e.raw.length } })
      : gzipAsync(e.raw, { level: 9 })
    ).then((b) => { if (enc === 'br') e.brBytes = b.length; else e.gzBytes = b.length; if (fileCache.get(e.k) === e) { cacheBytes += b.length; cacheTrim(); } return b; });
  }
  return e.enc[enc];
}

export async function serveFile(req, res, full, { cache = 'no-cache', headers = {} } = {}) {
  let st;
  try { st = await stat(full); } catch { return false; }
  if (!st.isFile()) return false;
  const ext = path.extname(full).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';

  // Texto: lectura única + compresión br/gzip cacheadas en memoria + ETag fuerte por contenido.
  if (COMPRESSIBLE.has(ext) && st.size >= MIN_COMPRESS && st.size <= MAX_CACHED_FILE) {
    let e;
    try { e = await loadCached(full, st); } catch { return false; }
    const enc = pickEncoding(req.headers['accept-encoding']);
    const etag = enc ? e.etag.slice(0, -1) + (enc === 'br' ? '-br' : '-gz') + '"' : e.etag;
    const base = { 'Content-Type': type, 'Cache-Control': cache, ETag: etag, Vary: 'Accept-Encoding', ...headers };
    if (etagMatches(req.headers['if-none-match'], etag)) { res.writeHead(304, base); res.end(); return true; }
    let body = e.raw;
    if (enc) {
      try { body = await variant(e, enc); base['Content-Encoding'] = enc; } catch { body = e.raw; delete base['Content-Encoding']; base.ETag = e.etag; }
    }
    res.writeHead(200, { ...base, 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  }

  // Resto (imágenes, ficheros grandes): en streaming, sin comprimir.
  const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const base = { 'Content-Type': type, 'Cache-Control': cache, ETag: etag, ...headers };
  if (etagMatches(req.headers['if-none-match'], etag)) {
    res.writeHead(304, base);
    res.end();
    return true;
  }
  res.writeHead(200, { ...base, 'Content-Length': st.size });
  if (req.method === 'HEAD') { res.end(); return true; }
  const stream = createReadStream(full);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
  return true;
}
