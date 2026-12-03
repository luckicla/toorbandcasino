// Configuración del backend. Vacío = servidor Node propio (REST + /ws).
// Para GitHub Pages el workflow reescribe este archivo con los secrets SUPABASE_URL y SUPABASE_ANON_KEY
// (la anon key es pública por diseño). REQUIRE_SUPABASE=true solo lo escribe el workflow: si faltan
// los secrets, el login muestra «Falta configurar Supabase» en vez de intentar hablar con un servidor que no existe.
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';
export const REQUIRE_SUPABASE = false;
