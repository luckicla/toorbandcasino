// Cliente de Supabase: la librería se descarga (esm.sh) solo cuando hay configuración.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

export const SUPABASE_LIB = 'https://esm.sh/@supabase/supabase-js@2';
export const isConfigured = () => !!(SUPABASE_URL && SUPABASE_ANON_KEY);

/** Error de Supabase con mensaje en español (los RPC hacen `raise exception '<mensaje>'`). */
export class SbError extends Error {
  constructor(message, { status = 400, code = null } = {}) { super(message); this.name = 'SbError'; this.status = status; this.code = code; }
}

let clientPromise = null;

export function getClient() {
  if (!clientPromise) {
    clientPromise = (async () => {
      if (!isConfigured()) throw new SbError('Falta configurar Supabase.', { status: 503 });
      const { createClient } = await import(SUPABASE_LIB);
      return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'tbc-auth' },
        realtime: { params: { eventsPerSecond: 40 } },
      });
    })();
    clientPromise.catch(() => { clientPromise = null; });
  }
  return clientPromise;
}

/** Solo pruebas: sustituye el cliente por uno falso. */
export function setClientForTests(client) { clientPromise = client ? Promise.resolve(client) : null; }

/** Traduce un error de PostgREST/Auth a SbError (con status HTTP aproximado). */
export function toSbError(err, fallback = 'Los espíritus fallan: error del servidor.') {
  if (err instanceof SbError) return err;
  const msg = String(err?.message || '');
  const code = err?.code || null;
  if (code === 'PGRST301' || code === 'PGRST303' || /jwt|not authenticated|no autenticad|iniciar sesi[oó]n/i.test(msg)) return new SbError(msg || 'Debes iniciar sesión', { status: 401, code });
  if (!msg || /failed to fetch|networkerror|load failed/i.test(msg)) return new SbError('No hay conexión con el servidor. Inténtalo de nuevo.', { status: 0, code });
  // Errores propios (raise exception) llegan con code P0001 y mensaje en español.
  const status = code === 'P0001' ? (/no existe|no se ha encontrado|no encontrad/i.test(msg) ? 404 : /ya (has|est[aá]|recibiste|cobr)/i.test(msg) ? 409 : 400) : (Number(err?.status) || 500);
  return new SbError(code === 'P0001' || status < 500 ? msg : fallback, { status, code });
}

/** Llama a un RPC y devuelve `data`; lanza SbError si falla. */
export async function rpc(name, args = {}, client) {
  const c = client || await getClient();
  let res;
  try { res = await c.rpc(name, args); } catch (e) { throw toSbError(e); }
  if (res?.error) throw toSbError(res.error);
  return res?.data ?? null;
}
