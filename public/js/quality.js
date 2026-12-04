// Calidad gráfica: tres niveles (Alta / Media / Baja) y modo «Automática» (por defecto).
//
//   import { quality } from './quality.js'      (también en window.tbcQuality)
//   quality.level            'high' | 'mid' | 'low'   nivel EFECTIVO ahora mismo (clase q-high / q-mid / q-low en <html>)
//   quality.mode             'auto' | 'high' | 'mid' | 'low'   lo que eligió el usuario (localStorage 'tbc.quality')
//   quality.set('auto'|'high'|'mid'|'low')
//   quality.fx               banderas del nivel: { tilt, float, bg, bgScale, bgFps, particles, ambient, flip3d, glow, ... }
//   quality.particles(n)     n multiplicado por el factor del nivel (0 en Baja)
//   quality.onChange(fn)     fn({ level, mode, prev, reason }) → off();  también el evento 'tbc:quality' en window
//
// Qué cambia en cada nivel (el CSS vive en css/quality.css; los JS consultan quality.fx):
//   Alta   todo como siempre: fondo WebGL, tilt 3D con el ratón, brillos y partículas.
//   Media  fondo WebGL a ~60 % de resolución y 30 fps, ambiente y partículas reducidos, sin tilt 3D continuo.
//   Baja   sin WebGL (gradiente estático), sin partículas ni ambiente animado, sin auras ni brillos animados,
//          sin 3D en sobres y cajas (imagen plana) y los giros de cartas pasan a fundidos.
//
// Automática: pista inicial (núcleos, memoria, prefers-reduced-motion) + último nivel medido (caduca a los 7 días) y, en uso,
// un medidor de fps reales (rAF) que BAJA de nivel si va mal (dos ventanas seguidas malas). Nunca sube dentro de la sesión.
const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';
export const LEVELS = ['high', 'mid', 'low'];
export const MODES = ['auto', ...LEVELS];
export const LABELS = { auto: 'Automática', high: 'Alta', mid: 'Media', low: 'Baja' };

export const FX = {
  high: { tilt: true, float: true, solids3d: true, bg: 'gl', bgScale: 0.7, bgFps: 30, particles: 1, coins: 1, ambient: 1, flip3d: true, glow: true, blend: true },
  mid:  { tilt: false, float: true, solids3d: true, bg: 'gl', bgScale: 0.6, bgFps: 30, particles: 0.4, coins: 0.5, ambient: 0.4, flip3d: true, glow: true, blend: false },
  low:  { tilt: false, float: false, solids3d: false, bg: 'static', bgScale: 0, bgFps: 0, particles: 0, coins: 0.2, ambient: 0, flip3d: false, glow: false, blend: false },
};

const KEY = 'tbc.quality', KEY_AUTO = 'tbc.quality.auto';
const WEEK = 7 * 24 * 3600 * 1000;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* sin storage */ } },
};
const rank = (l) => LEVELS.indexOf(l);

/** Pista según el hardware (no mide nada). */
export function hardwareHint(nav = hasDom ? navigator : {}, reduced = false) {
  const cores = Number(nav.hardwareConcurrency) || 4, mem = Number(nav.deviceMemory) || 8;
  let l = 'high';
  if (cores <= 2 || mem <= 1) l = 'low';
  else if (cores <= 4 || mem <= 4) l = 'mid';
  if (reduced && rank(l) < rank('mid')) l = 'mid';       // quien pide menos movimiento no necesita el tilt continuo
  return l;
}

/** Decide si una ventana de fps obliga a bajar. Pura (la usan los tests). */
export function nextLevel(level, fps) {
  if (level === 'high' && fps < 42) return 'mid';
  if (level === 'mid' && fps < 28) return 'low';
  return level;
}

function create() {
  const reducedMQ = hasDom && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const listeners = new Set();
  let mode = store.get(KEY);
  if (!MODES.includes(mode)) mode = 'auto';
  let auto = hardwareHint(hasDom ? navigator : {}, reducedMQ.matches);
  const saved = store.get(KEY_AUTO);
  if (saved) { const [l, t] = saved.split('@'); if (LEVELS.includes(l) && Date.now() - Number(t) < WEEK) auto = rank(l) > rank(auto) ? l : auto; }
  const eff = () => (mode === 'auto' ? auto : mode);
  let level = eff();
  const api = {
    get level() { return level; },
    get mode() { return mode; },
    get fx() { return FX[level]; },
    is(l) { return level === l; },
    atLeast(l) { return rank(level) <= rank(l); },        // atLeast('mid') → alta o media
    /** n × factor de partículas del nivel (entero; 0 en Baja). */
    particles(n) { return Math.round(n * FX[level].particles); },
    /** n × factor de monedas de celebración (feedback de premio: en Baja quedan unas pocas). */
    coins(n) { return n <= 0 ? 0 : Math.max(1, Math.round(n * FX[level].coins)); },
    set(m, reason = 'user') {
      if (!MODES.includes(m)) return level;
      mode = m; store.set(KEY, m);
      if (m === 'auto') { auto = hardwareHint(hasDom ? navigator : {}, reducedMQ.matches); store.set(KEY_AUTO, ''); monitor.restart(); }
      return commit(reason);
    },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    labels: LABELS, levels: LEVELS, modes: MODES,
    /** Medidor de fps (diagnóstico). */
    get fps() { return monitor.fps; },
    _degrade(to, reason = 'fps') { if (mode === 'auto' && rank(to) > rank(auto)) { auto = to; store.set(KEY_AUTO, to + '@' + Date.now()); commit(reason); } },
  };
  function paintClass() {
    if (!hasDom) return;
    const c = document.documentElement.classList;
    for (const l of LEVELS) c.toggle('q-' + l, l === level);
    document.documentElement.dataset.quality = level;
    document.documentElement.dataset.qualityMode = mode;
  }
  function commit(reason) {
    const next = eff();
    const changed = next !== level;
    const prev = level;
    level = next;
    paintClass();
    if (changed) {
      monitor.cool();
      const detail = { level, mode, prev, reason };
      for (const fn of [...listeners]) { try { fn(detail); } catch (e) { console.error('[quality]', e); } }
      if (hasDom) window.dispatchEvent(new CustomEvent('tbc:quality', { detail }));
    } else if (reason === 'user' && hasDom) window.dispatchEvent(new CustomEvent('tbc:quality', { detail: { level, mode, prev, reason } }));
    return level;
  }

  /* ───────── medidor de fps reales ───────── */
  const WIN = 2000, WARM = 1200, NEED = 2;
  const monitor = (() => {
    let raf = 0, t0 = 0, n = 0, bad = 0, fps = 0, warmUntil = 0, hidden = false, last = 0;
    const tick = (t) => {
      raf = requestAnimationFrame(tick);
      if (hidden) return;
      if (mode !== 'auto' || level === 'low') { cancelAnimationFrame(raf); raf = 0; last = 0; return; }     // nada que vigilar
      if (last && t - last > 1000) { t0 = 0; n = 0; }                  // pestaña dormida / congelada: no cuenta
      last = t;
      if (t < warmUntil) { t0 = 0; n = 0; return; }
      if (!t0) { t0 = t; n = 0; return; }
      n++;
      if (t - t0 >= WIN) {
        fps = (n * 1000) / (t - t0); t0 = t; n = 0;
        const to = nextLevel(level, fps);
        if (to !== level) { if (++bad >= NEED) { bad = 0; api._degrade(to, 'fps ' + fps.toFixed(0)); } } else bad = 0;
      }
    };
    return {
      start() { if (!hasDom || raf || mode !== 'auto' || level === 'low') return; warmUntil = performance.now() + 2500; raf = requestAnimationFrame(tick); },
      restart() { if (!hasDom) return; cancelAnimationFrame(raf); raf = 0; bad = 0; t0 = 0; this.start(); },
      cool() { warmUntil = performance.now() + WARM + 800; t0 = 0; n = 0; bad = 0; },
      visible(v) { hidden = !v; if (v) { t0 = 0; n = 0; warmUntil = performance.now() + WARM; } },
      get fps() { return +fps.toFixed(1); },
    };
  })();

  paintClass();
  if (hasDom) {
    document.addEventListener('visibilitychange', () => monitor.visible(!document.hidden));
    monitor.start();
    window.tbcQuality = api;
  }
  return api;
}

export const quality = create();
export default quality;

/* ───────── selector «Calidad gráfica» ───────── */
/** Control segmentado Automática / Alta / Media / Baja. Devuelve { el, dispose }. */
export function qualitySelector({ className = '' } = {}) {
  const root = document.createElement('div');
  root.className = 'qual-sec ' + className;
  const head = document.createElement('div'); head.className = 'qual-head';
  const lbl = document.createElement('span'); lbl.className = 'qual-lbl'; lbl.textContent = 'Calidad gráfica';
  const cur = document.createElement('span'); cur.className = 'qual-cur';
  head.append(lbl, cur);
  const seg = document.createElement('div'); seg.className = 'qual-seg'; seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Calidad gráfica');
  const btns = MODES.map((m) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'qual-opt'; b.dataset.q = m; b.setAttribute('role', 'radio'); b.textContent = LABELS[m];
    b.addEventListener('click', () => quality.set(m));
    seg.append(b); return b;
  });
  const hint = document.createElement('small'); hint.className = 'qual-hint';
  const HINTS = { auto: 'Se ajusta sola según lo fluido que vaya.', high: 'Todos los efectos.', mid: 'Fondo más ligero, sin inclinación 3D.', low: 'Sin fondo animado ni 3D: para equipos modestos.' };
  const sync = () => {
    for (const b of btns) { const on = b.dataset.q === quality.mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    cur.textContent = quality.mode === 'auto' ? 'Automática · ' + LABELS[quality.level] : LABELS[quality.level];
    hint.textContent = HINTS[quality.mode];
  };
  sync();
  root.append(head, seg, hint);
  const off = quality.onChange(sync);
  const onEvt = () => sync();
  window.addEventListener('tbc:quality', onEvt);
  return { el: root, dispose() { off(); window.removeEventListener('tbc:quality', onEvt); } };
}

/** Añade el selector al panel del botón de sonido (.music-panel) en cuanto exista (lo monta audio/ui.js de forma diferida). */
export function mountQualityInSoundPanel() {
  if (!hasDom) return;
  const add = () => {
    const panel = document.querySelector('.music-panel');
    if (!panel) return false;
    if (!panel.querySelector('.qual-sec')) panel.append(qualitySelector({ className: 'music-sec' }).el);
    return true;
  };
  if (add()) return;
  const mo = new MutationObserver(() => { if (add()) mo.disconnect(); });
  const go = () => mo.observe(document.body, { childList: true, subtree: true });
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go, { once: true });
  setTimeout(() => mo.disconnect(), 20000);
}
if (hasDom) mountQualityInSoundPanel();
// Si el navegador sirvió un index.html antiguo (caché), la hoja de calidad no está enlazada: se añade aquí.
if (hasDom && !document.querySelector('link[href*="quality.css"]')) {
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../css/quality.css', import.meta.url).href;
  document.head.append(l);
}
