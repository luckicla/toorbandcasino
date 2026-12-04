// Misma interfaz que api.js (request(method, path, body)), pero contra Supabase:
// cada ruta REST de CONTRACT.md se traduce a Auth, RPC (security definer) o Storage.
import { ApiError } from '../api.js';
import { getClient, rpc, toSbError } from './supabase-client.js';
import { socket as sbSocket, reapSeats } from './supabase-socket.js';

const USER_RE = /^[a-zA-Z0-9_]{3,20}$/;
const MAX_AVATAR = 512 * 1024;
const EMAIL_DOMAIN = 'users.toorband.app';
const emailOf = (username) => `${String(username).toLowerCase()}@${EMAIL_DOMAIN}`;
const dec = decodeURIComponent;

const toApiError = (e) => {
  const x = toSbError(e);
  return new ApiError(x.message, x.status, null);
};

function authError(e, fallback) {
  const msg = String(e?.message || '');
  if (/invalid login credentials/i.test(msg)) return new ApiError('Usuario o contraseña incorrectos.', 401);
  if (/already registered|already been registered|user_already_exists/i.test(msg) || e?.code === 'user_already_exists') return new ApiError('Ese nombre de usuario ya existe.', 409);
  if (/password/i.test(msg) && /(least|short|weak)/i.test(msg)) return new ApiError('La contraseña necesita al menos 8 caracteres.', 400);
  if (/rate limit|too many/i.test(msg) || e?.status === 429) return new ApiError('Demasiados intentos. Espera un momento.', 429);
  if (/email.*not confirmed/i.test(msg)) return new ApiError('Supabase tiene activada la confirmación de email: desactívala en Auth → Providers → Email.', 400);
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return new ApiError('No hay conexión con el servidor. Inténtalo de nuevo.', 0);
  return new ApiError(fallback || msg || 'No se pudo completar la operación.', e?.status && e.status >= 400 && e.status < 500 ? e.status : 400);
}

async function session(client) {
  const { data } = await client.auth.getSession();
  return data?.session || null;
}
async function needSession(client) {
  const s = await session(client);
  if (!s) throw new ApiError('Debes iniciar sesión', 401);
  return s;
}

/**
 * Comprobación ligera al cargar `me` / iniciar sesión: si la pestaña de una partida anterior murió sin salir, su asiento
 * sigue en la base de datos con las fichas sin cobrar. room_leave (idempotente) las devuelve.
 * Solo actúa sobre asientos que este navegador dejó colgados (marca de asiento caducada): no toca nada si esta pestaña está
 * sentada/entrando en una mesa, si la URL es una mesa (F5 en curso: la mesa se reengancha sola), si otra pestaña viva tiene el
 * asiento ni si el asiento es de otro dispositivo. Nunca falla.
 */
async function reapDanglingSeat(client) {
  try {
    if (sbSocket.busy) return;
    if (/^#\/?table\//.test(globalThis.location?.hash || '')) return;
    const s = await session(client);
    if (s?.user?.id) await reapSeats(client, s.user.id);
  } catch { /* la comprobación nunca debe romper el arranque */ }
}

/** data:image/...;base64,... → Blob */
export function dataUrlToBlob(dataUrl) {
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataUrl || ''));
  if (!m) throw new ApiError('La imagen debe ser PNG, JPEG o WebP.', 400);
  const bin = atob(m[2].replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1].toLowerCase() });
}
const randomName = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); };

// ---- auth ----
async function register({ username, password } = {}) {
  const c = await getClient();
  username = String(username ?? '').trim();
  if (!USER_RE.test(username)) throw new ApiError('Nombre de usuario no válido (3–20 letras, números o _).', 400);
  if (typeof password !== 'string' || password.length < 8) throw new ApiError('La contraseña necesita al menos 8 caracteres.', 400);
  const { data, error } = await c.auth.signUp({ email: emailOf(username), password, options: { data: { username } } });
  if (error) throw authError(error, 'No se pudo crear la cuenta.');
  // Con «Confirm email» desactivado signUp ya devuelve sesión; si no, entramos a mano.
  if (!data?.session) {
    const r = await c.auth.signInWithPassword({ email: emailOf(username), password });
    if (r.error) throw authError(r.error);
  }
  return { user: withDeck(await rpc('me', {}, c)) };
}
async function login({ username, password } = {}) {
  const c = await getClient();
  username = String(username ?? '').trim();
  if (!username || !password) throw new ApiError('Escribe tu nombre de usuario y contraseña.', 400);
  const { error } = await c.auth.signInWithPassword({ email: emailOf(username), password });
  if (error) throw authError(error);
  await reapDanglingSeat(c);
  return { user: withDeck(await rpc('me', {}, c)) };
}
async function logout() {
  const c = await getClient();
  try { await sbSocket.leaveAll(); } catch { /* sin sala */ }
  try { await c.auth.signOut(); } catch { /* sesión ya caducada */ }
  return { ok: true };
}
// Barajas: el contrato siempre entrega equippedDeck:{id,exotic}; aquí se normaliza por si la RPC devuelve texto o null.
const DEFAULT_DECK = 'grabado';
const normDeck = (d) => (typeof d === 'string' ? { id: d, exotic: false } : { id: d?.id || DEFAULT_DECK, exotic: !!d?.exotic });
const withDeck = (u) => (u && typeof u === 'object' ? { ...u, equippedDeck: normDeck(u.equippedDeck), cosmetics: normCos(u.cosmetics) } : u);
// Cosméticos de perfil: el contrato siempre entrega {frame,portrait,banner,title} (ids o null).
const normCos = (c) => ({ frame: c?.frame || null, portrait: c?.portrait || null, banner: c?.banner || null, title: c?.title || null });

async function me() {
  const c = await getClient();
  await needSession(c);
  await reapDanglingSeat(c);
  return { user: withDeck(await rpc('me', {}, c)) };
}
async function changePassword({ oldPassword, newPassword } = {}) {
  const c = await getClient();
  const s = await needSession(c);
  if (typeof newPassword !== 'string' || newPassword.length < 8) throw new ApiError('La contraseña nueva necesita al menos 8 caracteres.', 400);
  const chk = await c.auth.signInWithPassword({ email: s.user.email, password: String(oldPassword ?? '') });
  if (chk.error) throw new ApiError('La contraseña actual no es correcta.', 400);
  const { error } = await c.auth.updateUser({ password: newPassword });
  if (error) throw authError(error, 'No se pudo cambiar la contraseña.');
  return { ok: true };
}
async function setAvatar({ dataUrl } = {}) {
  const c = await getClient();
  const s = await needSession(c);
  const blob = dataUrlToBlob(dataUrl);
  if (blob.size > MAX_AVATAR) throw new ApiError('La imagen supera los 512 KB.', 413);
  const file = `${s.user.id}/${randomName()}.webp`;
  const up = await c.storage.from('avatars').upload(file, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
  if (up.error) throw new ApiError('No se pudo subir la imagen: ' + (up.error.message || 'error de almacenamiento'), 400);
  const { data } = c.storage.from('avatars').getPublicUrl(file);
  return { user: await rpc('set_avatar', { p_url: data.publicUrl }, c) };
}

// ---- amigos: online/roomId viene de la presencia del canal lobby ----
async function friends() {
  const f = await rpc('get_friends');
  const out = { friends: [], incoming: [], outgoing: [], ...(f || {}) };
  try { sbSocket.setFriends(out.friends.map((x) => x.username)); } catch { /* sin socket */ }
  out.friends = out.friends.map((x) => {
    const p = sbSocket.presence.get(x.username);
    return { ...x, online: !!p?.online, roomId: p?.roomId ?? null };
  });
  return out;
}

// ---- tabla de rutas: [método, patrón, manejador] ----
const R = (method, re, fn) => ({ method, re, fn });
const ROUTES = [
  R('POST', /^api\/auth\/register$/, (_m, b) => register(b)),
  R('POST', /^api\/auth\/login$/, (_m, b) => login(b)),
  R('POST', /^api\/auth\/logout$/, () => logout()),
  R('GET', /^api\/me$/, () => me()),
  R('PATCH', /^api\/me$/, async (_m, b = {}) => ({ user: await rpc('update_profile', { p_display_name: b.displayName ?? null, p_bio: b.bio ?? null }) })),
  R('POST', /^api\/me\/avatar$/, (_m, b) => setAvatar(b)),
  R('POST', /^api\/me\/password$/, (_m, b) => changePassword(b)),
  R('POST', /^api\/daily$/, async () => {
    try { return await rpc('claim_daily'); } catch (e) { const x = toApiError(e); if (x.status === 400 && /\bya\b/i.test(x.message)) x.status = 409; throw x; }
  }),
  R('GET', /^api\/users$/, (_m, _b, q) => rpc('search_users', { p_q: q.get('q') || '' })),
  R('GET', /^api\/users\/([^/]+)$/, async (m) => {
    try { return await rpc('get_profile', { p_username: dec(m[1]) }); } catch (e) { const x = toApiError(e); if (x.status === 400) x.status = 404; throw x; }
  }),
  R('GET', /^api\/friends$/, () => friends()),
  R('POST', /^api\/friends\/request$/, (_m, b = {}) => rpc('friend_request', { p_username: b.username })),
  R('POST', /^api\/friends\/([^/]+)\/accept$/, (m) => rpc('friend_accept', { p_username: dec(m[1]) })),
  R('POST', /^api\/friends\/([^/]+)\/decline$/, (m) => rpc('friend_decline', { p_username: dec(m[1]) })),
  R('DELETE', /^api\/friends\/([^/]+)$/, (m) => rpc('friend_remove', { p_username: dec(m[1]) })),
  R('GET', /^api\/shop$/, async () => { const r = (await rpc('get_shop')) || {}; return { ...r, decks: Array.isArray(r.decks) ? r.decks : [], cosmetics: Array.isArray(r.cosmetics) ? r.cosmetics : [] }; }),
  R('POST', /^api\/shop\/open$/, (_m, b = {}) => rpc('open_pack', { p_pack: b.packId })),
  // buy_deck devuelve además deck:{id,exotic} (comprar = abrir la caja; exotic=true si tocó la exótica): se normaliza sin perderlo.
  R('POST', /^api\/shop\/deck$/, async (_m, b = {}) => {
    const r = (await rpc('buy_deck', { p_deck: b.deckId })) || {};
    return { ...r, deck: { id: r.deck?.id || b.deckId, exotic: r.deck?.exotic === true } };
  }),
  R('POST', /^api\/shop\/cosmetic$/, (_m, b = {}) => rpc('buy_cosmetic', { p_id: b.id })),
  // Claves presentes: id poseído o null (quitar); ausentes = sin cambios ('' en la RPC).
  R('PUT', /^api\/profile\/cosmetics$/, async (_m, b = {}) => {
    const p = (k) => (b[k] === undefined ? '' : b[k]);
    const r = (await rpc('set_profile_cosmetics', { p_frame: p('frame'), p_portrait: p('portrait'), p_banner: p('banner'), p_title: p('title') })) || {};
    return { ...r, profileCosmetics: normCos(r.profileCosmetics ?? b) };
  }),
  R('PUT', /^api\/deck$/, async (_m, b = {}) => {
    const r = (await rpc('set_deck', { p_deck: b.id, p_exotic: b.exotic === true })) || {};
    return { ...r, equippedDeck: normDeck(r.equippedDeck ?? { id: b.id, exotic: b.exotic === true }) };
  }),
  R('GET', /^api\/collection$/, async () => {
    const r = (await rpc('get_collection')) || {};
    return { ...r, decks: Array.isArray(r.decks) ? r.decks : [], equippedDeck: normDeck(r.equippedDeck), cosmetics: Array.isArray(r.cosmetics) ? r.cosmetics : [], profileCosmetics: normCos(r.profileCosmetics) };
  }),
  R('POST', /^api\/collection\/upgrade$/, (_m, b = {}) => rpc('upgrade_card', { p_id: b.id })),
  R('POST', /^api\/collection\/craft$/, (_m, b = {}) => rpc('craft_card', { p_id: b.id })),
  R('PUT', /^api\/loadout$/, (_m, b = {}) => rpc('set_loadout', { p_ids: Array.isArray(b.arcana) ? b.arcana : [] })),
  R('GET', /^api\/rooms$/, () => rpc('list_rooms')),
  R('POST', /^api\/rooms$/, (_m, b = {}) => rpc('create_room', {
    p_name: b.name ?? '', p_mode: b.mode, p_private: !!b.private, p_max: b.maxPlayers, p_stakes: b.stakes, p_bots: b.bots === true,
    ...(b.reveal ? { p_reveal: b.reveal } : {}), // solo si se elige: así un esquema sin actualizar sigue aceptando la llamada
    ...(b.deck?.id ? { p_deck: b.deck.id, p_deck_exotic: b.deck.exotic === true } : {}), // baraja de la sala (si no, la equipada del creador)
    ...(b.omen === true ? { p_omen: true } : {}), // Presagio opcional (apagado por defecto)
  })),
  R('GET', /^api\/rooms\/code\/([^/]+)$/, async (m) => {
    try { return await rpc('room_by_code', { p_code: dec(m[1]).toUpperCase() }); } catch (e) { const x = toApiError(e); if (x.status === 400) x.status = 404; throw x; }
  }),
  // Tragaperras «El Oráculo» (agente F): la base de datos sortea, cobra y paga (RPC security definer con CSPRNG).
  R('GET', /^api\/slots$/, () => rpc('slots_state')),
  R('POST', /^api\/slots\/spin$/, async (_m, b = {}) => {
    try { return await rpc('slots_spin', { p_machine: b.machine ?? 'oraculo', p_per_line: b.perLine, p_lines: b.lines, p_nonce: b.nonce }); }
    catch (e) {
      const x = toApiError(e);
      if (/Despacio/.test(x.message)) x.status = 429; else if (/l[ií]mite de hoy/.test(x.message)) x.status = 403; else if (/suficientes/.test(x.message)) x.status = 402;
      else if (/Tirada del Destino sin abrir/.test(x.message)) { x.status = 409; x.data = { pendingBonus: (await rpc('slots_state').catch(() => null))?.pendingBonus || null }; }
      throw x;
    }
  }),
  R('POST', /^api\/slots\/bonus\/pick$/, (_m, b = {}) => rpc('slots_bonus_pick', { p_bonus: b.bonusId, p_index: Number(b.index) })),
  // Ruleta «La Rueda del Destino» (agente G): historial de una sala y estadísticas propias.
  R('GET', /^api\/roulette\/history$/, (_m, _b, q) => rpc('roulette_history', { p_room: q.get('room'), p_limit: Number(q.get('limit')) || 20 })),
  R('GET', /^api\/roulette\/stats$/, () => rpc('roulette_stats')),
  R('GET', /^api\/slots\/history$/, (_m, _b, q) => rpc('slots_history', { p_limit: Number(q.get('limit')) || 50 })),
  R('GET', /^api\/slots\/stats$/, () => rpc('slots_stats')),
  R('GET', /^api\/slots\/jackpot$/, () => rpc('jackpot_state', { p_pool: 'global' })),
  R('POST', /^api\/slots\/mission\/claim$/, (_m, b = {}) => rpc('slots_claim_mission', { p_id: String(b.id || '') })),
  R('GET', /^api\/bestiary$/, () => rpc('get_bestiary')),
  R('GET', /^api\/play-limits$/, () => rpc('get_play_limits')),
  R('PUT', /^api\/play-limits$/, async (_m, b = {}) => {
    // la RPC trata null como «sin tope»: si el cliente solo cambia el descanso, se conserva el tope actual
    const dw = b.dailyWager === undefined ? ((await rpc('get_play_limits'))?.limits?.dailyWager ?? null) : (b.dailyWager === '' ? null : b.dailyWager);
    return rpc('set_play_limits', { p_daily_wager: dw, p_break_minutes: b.breakMinutes ?? null });
  }),
];

/** Equivalente a api(method, path, body) de api.js. `path` es lógico: 'api/me', 'api/users?q=x'… */
export async function request(method, path, body) {
  const [pathname, qs = ''] = String(path).replace(/^\/+/, '').split('?');
  const query = new URLSearchParams(qs);
  for (const r of ROUTES) {
    if (r.method !== method) continue;
    const m = r.re.exec(pathname);
    if (!m) continue;
    try { return (await r.fn(m, body, query)) ?? {}; }
    catch (e) { throw e instanceof ApiError ? e : toApiError(e); }
  }
  throw new ApiError('No se ha encontrado lo que buscas.', 404);
}

