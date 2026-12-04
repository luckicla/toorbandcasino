// Escenas del fondo místico: paletas, velocidades e intensidades. Módulo puro (sin DOM) para poder probarlo en Node.

const hex = (s) => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(s).trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
};
const c = (s) => hex(s);

/** Colores con nombre que pueden pasar otras vistas a bg.pulse(): rarezas y metales. */
export const NAMED = {
  comun: '#9aa0a6', raro: '#4a90d9', epico: '#a45be0', mitico: '#f0bd45',
  gold: '#e8c56d', oro: '#e8c56d', crimson: '#c42b38', carmesi: '#c42b38', plata: '#c9d3e6', silver: '#c9d3e6',
};

/** Acepta '#rrggbb', nombre ('mitico'), [r,g,b] en 0..1 o 0..255. Devuelve [r,g,b] 0..1. */
export function parseColor(v, fallback = [0.91, 0.77, 0.43]) {
  if (Array.isArray(v) && v.length >= 3) {
    const a = v.slice(0, 3).map(Number);
    if (a.some((x) => !Number.isFinite(x))) return fallback.slice();
    const big = a.some((x) => x > 1);
    return a.map((x) => Math.min(1, Math.max(0, big ? x / 255 : x)));
  }
  if (typeof v === 'string') return hex(NAMED[v.toLowerCase()] || v) || fallback.slice();
  return fallback.slice();
}

/**
 * Parámetros de escena:
 *  c0 vacío · c1 cuerpo · c2 luz alta · gold vetas · goldAmt vetas 0..1
 *  spin rad/s del remolino · flow velocidad del fluido · swirl torsión · zoom escala de la pintura
 *  contrast bandas de color · intensity brillo global · sigil · stars · center luz central
 */
export const SCENES = {
  // humo lento casi negro con hilos de oro
  login: { c0: c('#020104'), c1: c('#120d1f'), c2: c('#33204f'), gold: c('#d3ab50'), goldAmt: 0.8, spin: 0.0032, flow: 0.04, swirl: 1.35, zoom: 0.85, contrast: 1.7, intensity: 1.0, sigil: 0.34, stars: 0.75, center: 0.10 },
  // remolino púrpura y oro
  hub: { c0: c('#04020a'), c1: c('#1f0a3d'), c2: c('#6d2a8f'), gold: c('#d4ab55'), goldAmt: 0.62, spin: 0.0059, flow: 0.068, swirl: 1.55, zoom: 1.0, contrast: 2.0, intensity: 0.88, sigil: 0.27, stars: 0.6, center: 0.10 },
  // más vivo, carmesí y oro, giro algo más rápido
  shop: { c0: c('#060105'), c1: c('#3e0a1a'), c2: c('#972438'), gold: c('#f0c867'), goldAmt: 0.95, spin: 0.0105, flow: 0.11, swirl: 1.7, zoom: 1.08, contrast: 2.25, intensity: 0.92, sigil: 0.22, stars: 0.5, center: 0.14 },
  // azul noche y plata
  collection: { c0: c('#010309'), c1: c('#0e2250'), c2: c('#4a74b4'), gold: c('#c7d2e8'), goldAmt: 0.55, spin: 0.0042, flow: 0.052, swirl: 1.4, zoom: 0.95, contrast: 1.9, intensity: 1.0, sigil: 0.25, stars: 0.85, center: 0.08 },
  // mesas: más calma y menos luz para no pelear con el fieltro
  blackjack: { c0: c('#050103'), c1: c('#35060f'), c2: c('#7a1730'), gold: c('#c9a24b'), goldAmt: 0.40, spin: 0.0035, flow: 0.048, swirl: 1.35, zoom: 1.0, contrast: 1.8, intensity: 0.6, sigil: 0.18, stars: 0.4, center: 0.04 },
  holdem: { c0: c('#010505'), c1: c('#0a4a43'), c2: c('#22897a'), gold: c('#c4a54f'), goldAmt: 0.4, spin: 0.0035, flow: 0.048, swirl: 1.35, zoom: 1.0, contrast: 1.8, intensity: 0.86, sigil: 0.18, stars: 0.4, center: 0.04 },
  // apertura de sobre: gira rápido, más contraste, se aclara en el centro
  opening: { c0: c('#030108'), c1: c('#2c0b55'), c2: c('#a53ad0'), gold: c('#ffd873'), goldAmt: 1.0, spin: 0.0434, flow: 0.2, swirl: 2.05, zoom: 1.12, contrast: 2.9, intensity: 1.0, sigil: 0.30, stars: 0.7, center: 0.62 },
};
SCENES.table = SCENES.blackjack;
SCENES.offline = SCENES.blackjack;

export const NUMERIC = ['goldAmt', 'spin', 'flow', 'swirl', 'zoom', 'contrast', 'intensity', 'sigil', 'stars', 'center'];
export const COLORS = ['c0', 'c1', 'c2', 'gold'];
export const DEFAULT_SCENE = 'hub';

export const cloneParams = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Array.isArray(v) ? v.slice() : v]));

export function lerpParams(a, b, t, out = {}) {
  for (const k of NUMERIC) out[k] = a[k] + (b[k] - a[k]) * t;
  for (const k of COLORS) { const o = out[k] || (out[k] = [0, 0, 0]); for (let i = 0; i < 3; i++) o[i] = a[k][i] + (b[k][i] - a[k][i]) * t; }
  return out;
}

export const smootherstep = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (t * 6 - 15) + 10); };

/** Escena que corresponde a una ruta del hash. `tableMode` ('blackjack'|'holdem') solo para /table/:id. */
export function sceneForHash(hash, tableMode) {
  const path = String(hash || '').replace(/^#/, '').split('?')[0] || '/';
  if (/^\/login\/?$/.test(path)) return 'login';
  if (/^\/shop\/?$/.test(path)) return 'shop';
  if (/^\/collection\/?$/.test(path)) return 'collection';
  const off = /^\/offline\/([^/]+)\/?$/.exec(path);
  if (off) return off[1] === 'holdem' ? 'holdem' : 'blackjack';
  if (/^\/table\/[^/]+\/?$/.test(path)) return tableMode === 'holdem' ? 'holdem' : 'blackjack';
  return 'hub';
}

/** Resuelve un nombre (o parámetros sueltos) a un objeto de parámetros completo. */
export function resolveScene(spec) {
  if (typeof spec === 'string') return SCENES[spec] ? cloneParams(SCENES[spec]) : null;
  if (spec && typeof spec === 'object') {
    const base = cloneParams(SCENES[spec.base] || SCENES[DEFAULT_SCENE]);
    for (const k of NUMERIC) if (Number.isFinite(spec[k])) base[k] = spec[k];
    for (const k of COLORS) if (spec[k] != null) base[k] = parseColor(spec[k], base[k]);
    return base;
  }
  return null;
}
