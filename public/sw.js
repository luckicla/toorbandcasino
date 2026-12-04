/* Toorband Casino · service worker de la carcasa.
   - Alcance = carpeta donde vive este archivo (/ en local, /toorbandcasino/ en GitHub Pages): todo es relativo.
   - Red primero (con tiempo límite) y caché de reserva para HTML/JS/CSS: nunca mezcla versiones viejas con nuevas
     y aun así arranca si la red va lenta o no hay.
   - Caché primero para fuentes y para los iconos. Nunca toca /api, /ws, POST ni otros orígenes (Supabase, etc.). */
const VERSION = 'tbc-shell-v3';
const SHELL = VERSION + '-shell';
const ASSETS = VERSION + '-assets';
const ROOT = new URL('./', self.location).href;
const NET_TIMEOUT = 2800;

const PRECACHE = [
  './', 'index.html', 'manifest.webmanifest', 'favicon.svg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'css/base.css', 'css/mobile-shell.css', 'css/table.css', 'css/audio.css', 'css/contextmenu.css', 'css/opening.css', 'css/cosmetics.css', 'css/bg.css', 'css/quality.css', 'css/quickopen.css',
  'js/app.js', 'js/router.js', 'js/ui.js', 'js/api.js', 'js/store.js', 'js/icons.js', 'js/assets.js', 'js/config.js', 'js/socket.js',
  'js/leaveguard.js', 'js/quality.js', 'js/quickopen.js', 'js/tooltip.js', 'js/contextmenu.js', 'js/cosmeticsui.js', 'js/mobileshell.js', 'js/bg/index.js', 'js/audio/music.js',
  'js/views/login.js', 'js/views/home.js', 'js/views/play.js', 'js/views/rooms.js', 'js/views/shop.js', 'js/views/collection.js',
  'js/views/friends.js', 'js/views/profile.js', 'js/views/user.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    // Uno a uno y tolerante: si otro archivo cambia de nombre, la instalación no se cae.
    await Promise.all(PRECACHE.map((u) => c.add(new Request(new URL(u, self.location), { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('tbc-') && !k.startsWith(VERSION)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const withTimeout = (p, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms); p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); }); });

async function networkFirst(req, { fallbackUrl } = {}) {
  const cache = await caches.open(SHELL);
  try {
    // cache:'no-cache' → siempre revalida con el servidor (ETag/304): nada de versiones viejas tras publicar.
    const res = await withTimeout(fetch(req.mode === 'navigate' ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(req, { cache: 'no-cache' })), NET_TIMEOUT);
    if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch {
    const hit = (await cache.match(req, { ignoreSearch: true })) || (fallbackUrl && (await cache.match(fallbackUrl)));
    if (hit) return hit;
    // Último intento sin límite de tiempo (la red puede estar lenta pero viva).
    try { return await fetch(req); } catch { /* sin red */ }
    return new Response('Sin conexión. Vuelve a intentarlo cuando tengas red.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch { return hit || Response.error(); }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (!url.href.startsWith(ROOT)) return;
    const rel = url.pathname.slice(new URL(ROOT).pathname.length);
    if (rel.startsWith('api/') || rel === 'api' || rel.startsWith('ws') || rel.startsWith('avatars/') || rel === 'healthz' || rel.startsWith('supabase')) return;
    if (req.headers.has('range')) return;
    if (req.mode === 'navigate') { e.respondWith(networkFirst(req, { fallbackUrl: new URL('index.html', ROOT).href })); return; }
    if (rel.startsWith('icons/')) { e.respondWith(cacheFirst(req)); return; }
    e.respondWith(networkFirst(req));
    return;
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') e.respondWith(cacheFirst(req));
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });
