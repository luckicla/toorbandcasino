// Cliente REST: cookies de sesión + cabecera X-TBC en todo lo que modifica.
// Con Supabase configurado (js/config.js) la misma interfaz se resuelve con backend/supabase-api.js.
import { SUPABASE_URL, SUPABASE_ANON_KEY, REQUIRE_SUPABASE } from './config.js';

export const USE_SUPABASE = !!(SUPABASE_URL && SUPABASE_ANON_KEY);
/** Aviso para el login cuando la web está publicada sin Supabase configurado (null = todo bien). */
export const BACKEND_NOTICE = !USE_SUPABASE && REQUIRE_SUPABASE
  ? 'Falta configurar Supabase: el sitio se ha publicado sin SUPABASE_URL y SUPABASE_ANON_KEY.' : null;

// Las rutas son lógicas ('api/me'); se resuelven respecto a la carpeta del sitio, sea / o /toorbandcasino/.
const BASE = new URL('../', import.meta.url);

export class ApiError extends Error {
  constructor(message, status = 0, data = null) { super(message); this.name = 'ApiError'; this.status = status; this.data = data; }
}

let unauthorizedHandler = null;
export const onUnauthorized = (fn) => { unauthorizedHandler = fn; };

export async function api(method, path, body, { quiet401 = false } = {}) {
  path = String(path).replace(/^\/+/, '');
  if (BACKEND_NOTICE) throw new ApiError(BACKEND_NOTICE, 503);
  if (USE_SUPABASE) {
    try {
      const { request } = await import('./backend/supabase-api.js');
      return await request(method, path, body);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401 && !quiet401 && !path.startsWith('api/auth/')) unauthorizedHandler?.();
      throw e;
    }
  }
  const headers = { Accept: 'application/json', 'X-TBC': '1' };
  const init = { method, credentials: 'include', headers };
  if (body !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  let res;
  try {
    res = await fetch(new URL(path, BASE), init);
  } catch {
    throw new ApiError('No hay conexión con el servidor. Inténtalo de nuevo.', 0);
  }
  let data = null;
  const text = await res.text();
  if (text) { try { data = JSON.parse(text); } catch { data = null; } }
  if (!res.ok) {
    if (res.status === 401 && !quiet401 && !path.startsWith('api/auth/')) unauthorizedHandler?.();
    const msg = data?.error || (res.status >= 500 ? 'Los espíritus fallan: error del servidor.' : res.status === 404 ? 'No se ha encontrado lo que buscas.' : `Error ${res.status}`);
    throw new ApiError(msg, res.status, data);
  }
  return data ?? {};
}

export const get = (p, o) => api('GET', p, undefined, o);
export const post = (p, b = {}, o) => api('POST', p, b, o);
export const patch = (p, b = {}, o) => api('PATCH', p, b, o);
export const put = (p, b = {}, o) => api('PUT', p, b, o);
export const del = (p, o) => api('DELETE', p, undefined, o);

const enc = encodeURIComponent;
export const A = {
  register: (username, password) => post('api/auth/register', { username, password }),
  login: (username, password) => post('api/auth/login', { username, password }),
  logout: () => post('api/auth/logout'),
  me: () => get('api/me', { quiet401: true }),
  patchMe: (b) => patch('api/me', b),
  avatar: (dataUrl) => post('api/me/avatar', { dataUrl }),
  password: (oldPassword, newPassword) => post('api/me/password', { oldPassword, newPassword }),
  daily: () => post('api/daily'),
  users: (q) => get('api/users?q=' + enc(q)),
  user: (u) => get('api/users/' + enc(u)),
  friends: () => get('api/friends'),
  friendRequest: (username) => post('api/friends/request', { username }),
  friendAccept: (u) => post(`api/friends/${enc(u)}/accept`),
  friendDecline: (u) => post(`api/friends/${enc(u)}/decline`),
  friendRemove: (u) => del('api/friends/' + enc(u)),
  shop: () => get('api/shop'),
  open: (packId) => post('api/shop/open', { packId }),
  buyDeck: (deckId) => post('api/shop/deck', { deckId }),
  setDeck: (id, exotic = false) => put('api/deck', { id, exotic: !!exotic }),
  buyCosmetic: (id) => post('api/shop/cosmetic', { id }),
  openMirror: () => post('api/shop/open', { packId: 'mirror' }),
  /** c = {frame,portrait,banner,title} (ids o null). Devuelve {profileCosmetics}. */
  setCosmetics: (c) => put('api/profile/cosmetics', { frame: c?.frame ?? null, portrait: c?.portrait ?? null, banner: c?.banner ?? null, title: c?.title ?? null }),
  collection: () => get('api/collection'),
  upgrade: (id) => post('api/collection/upgrade', { id }),
  craft: (id) => post('api/collection/craft', { id }),
  loadout: (arcana) => put('api/loadout', { arcana }),
  rooms: () => get('api/rooms'),
  createRoom: (r) => post('api/rooms', r),
  roomByCode: (c) => get('api/rooms/code/' + enc(c)),
  // Tragaperras «El Oráculo»: el servidor sortea y paga; el cliente solo anima.
  slots: () => get('api/slots'),
  slotSpin: (perLine, lines, nonce, machine = 'oraculo') => post('api/slots/spin', { machine, perLine, lines, nonce }),
  slotBonusPick: (bonusId, index) => post('api/slots/bonus/pick', { bonusId, index }),
  slotHistory: (limit = 50) => get('api/slots/history?limit=' + limit),
  slotStats: () => get('api/slots/stats'),
  slotJackpot: () => get('api/slots/jackpot'),
  slotClaim: (id) => post('api/slots/mission/claim', { id }),
  bestiary: () => get('api/bestiary'),
  playLimits: () => get('api/play-limits'),
  setPlayLimits: (b) => put('api/play-limits', b),
};
