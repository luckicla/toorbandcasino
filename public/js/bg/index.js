// Fondo místico animado de Toorband Casino: humo de incienso / tinta en agua en remolino (WebGL) con fallback CSS.
//
//   import { bg } from './bg/index.js'      (también en window.tbcBg)
//   bg.setScene('shop')                     escena por nombre o {base, c0.., spin..}; vuelve sola a la de la ruta al navegar
//   const release = bg.hold('opening')      fija una escena hasta release() (ignora cambios de ruta mientras tanto)
//   bg.restore()                            vuelve a la escena de la ruta actual
//   bg.pulse({ color: 'mitico', strength: .8 })   destello (color '#hex' | rareza | [r,g,b])
//   bg.setFocus(x, y) | setFocus(element) | setFocus(null)   centro del remolino (0..1 o px)
//   bg.configure({ scale, pixel, crt, fps, adaptive })        calidad
//   const done = bg.throttle('mi-overlay', { fps: 30 })       un overlay pesado encima: el fondo baja a 30 fps hasta done()
//   const done = bg.throttle('vista-opaca', { pause: true })  algo opaco lo tapa entero: se pausa (no se ve) hasta done()
//
// Rendimiento: si el navegador lo permite, el shader se pinta en un Worker con OffscreenCanvas (su propio
// requestAnimationFrame): el remolino no da tirones aunque el hilo principal esté ocupado, y cada frame del fondo ya no
// fuerza estilo + maquetación + commit de todas las capas de la página. Si no, el mismo bucle corre en el hilo principal.
// Solo: se pausa con la pestaña oculta; con un modal abierto (sin apertura de sobre) va a 30 fps.
//
// Se monta solo al importarse. Ajustes: localStorage 'tbc.bg' = 'gl' | 'css' | 'off', o window.__TBC_BG = { mode, scale, pixel, crt, fps, adaptive, worker }.
import { SCENES, DEFAULT_SCENE, NUMERIC, cloneParams, sceneForHash, resolveScene, parseColor } from './scenes.js';
import { createRenderer } from './renderer.js';
import { createSim, createLoop, canvasSize, DUR } from './sim.js';

const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rgb = (c) => `rgb(${c.map((x) => Math.round(x * 255)).join(',')})`;

function readPrefs() {
  const p = { mode: 'auto', scale: 0.5, pixel: 1, crt: 1, fps: 60, adaptive: true, maxPixels: 640000, minScale: 0.3, worker: true };
  try { const m = localStorage.getItem('tbc.bg'); if (m === 'gl' || m === 'css' || m === 'off') p.mode = m; } catch { /* sin storage */ }
  Object.assign(p, window.__TBC_BG || {});
  return p;
}

const canOffscreen = () => hasDom && typeof Worker === 'function' && typeof OffscreenCanvas === 'function'
  && typeof HTMLCanvasElement !== 'undefined' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype;

function createBg() {
  const cfg = hasDom ? readPrefs() : { mode: 'off' };
  const reduced = hasDom && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  let host = null, canvas = null, veil = null, fb = null, mode = 'off';
  // hilo principal: renderer + sim + loop; worker: solo el proxy
  let renderer = null, sim = null, loop = null, worker = null;
  let wStats = null, wParams = null;
  let sceneName = DEFAULT_SCENE, routeScene = DEFAULT_SCENE, manual = null, target = cloneParams(SCENES[DEFAULT_SCENE]);
  const holds = [];
  const throttles = new Map();
  let born = 0, tableTimer = 0, lost = 0, ready = false, drawMs = 0, paused = false;
  const seeds = [Math.random() * 6.28, Math.random() * 40, Math.random() * 100];
  const post = (m, tr) => { try { worker?.postMessage(m, tr || []); } catch { /* worker caído */ } };

  /* ───────── escenas ───────── */
  function applyScene(spec, { snap = false, duration } = {}) {
    const t = resolveScene(spec);
    if (!t) { console.warn('[bg] escena desconocida:', spec); return false; }
    sceneName = typeof spec === 'string' ? spec : 'custom';
    target = t;
    const opts = { snap, duration: snap ? 0 : (duration ?? DUR) };
    if (sim) sim.apply(t, opts);
    if (worker) post({ type: 'scene', target: t, opts });
    if (mode === 'css') paintFallback();
    return true;
  }

  const tableMode = () => (document.querySelector('.tbl-holdem') ? 'holdem' : document.querySelector('.tbl-blackjack') ? 'blackjack' : null);

  function routeNow(snap) {
    const next = sceneForHash(location.hash, tableMode());
    routeScene = next;
    if (holds.length || manual) { watchTable(); return; }
    // al cargar, el router puede redirigir (/ → /login): esos cambios no deben animarse
    const young = performance.now() - born < 1400;
    if (next !== sceneName) applyScene(next, { snap: snap || young, duration: young ? 0 : DUR });
    watchTable();
  }

  // En /table/:id el modo (blackjack/holdem) solo se sabe cuando la mesa monta su DOM.
  function watchTable() {
    clearInterval(tableTimer);
    if (!/^#?\/table\//.test(location.hash)) return;
    let n = 0;
    tableTimer = setInterval(() => {
      if (++n > 40) return clearInterval(tableTimer);
      if (!document.querySelector('.tbl-holdem, .tbl-blackjack')) return;
      clearInterval(tableTimer);
      const s = sceneForHash(location.hash, document.querySelector('.tbl-holdem') ? 'holdem' : 'blackjack');
      routeScene = s;
      if (!holds.length && !manual && s !== sceneName) applyScene(s);
    }, 250);
  }

  /* ───────── adaptación a lo que hay encima ───────── */
  // Tope de fps y pausa según overlays: throttle() explícitos + modal abierto (salvo la apertura de sobre, donde el
  // remolino es el protagonista y debe ir fluido) + pestaña oculta.
  function adapt() {
    if (mode !== 'webgl') return;
    let cap = 0, cover = false;
    for (const o of throttles.values()) { if (o.pause) cover = true; if (o.fps > 0) cap = cap ? Math.min(cap, o.fps) : o.fps; }
    const b = document.body.classList;
    if (b.contains('modal-open') && !b.contains('pk-bg')) cap = cap ? Math.min(cap, 30) : 30;
    const visible = !document.hidden && !cover;
    if (worker) { post({ type: 'cap', fps: cap }); post({ type: 'visible', on: visible }); }
    else if (loop) { loop.setCap(cap); if (visible) loop.start(); else loop.stop(); }
  }

  /* ───────── hilo principal ───────── */
  function mainDraw(dt) {
    const t0 = performance.now();
    renderer.draw(sim.step(dt, { reduced: reduced.matches, pixel: cfg.pixel, crt: cfg.crt }));
    drawMs += (performance.now() - t0 - drawMs) * 0.05;
    markReady();
  }
  function mainResize(s) {
    if (!renderer) return;
    const [w, h] = canvasSize(window.innerWidth || 1, window.innerHeight || 1, s, cfg.maxPixels);
    renderer.resize(w, h);
  }
  function startMain() {
    renderer = createRenderer(canvas, {
      strict: cfg.mode !== 'gl', preserve: !!cfg.preserve,
      onLost: () => { loop?.stop(); if (++lost > 3) mountFallback(); },
      onRestored: () => { mainResize(loop.scale); adapt(); },
    });
    if (!renderer) return false;
    sim = sim || createSim(sceneName, seeds);
    sim.apply(target, { snap: true });
    loop = createLoop({ raf: (f) => requestAnimationFrame(f), caf: (i) => cancelAnimationFrame(i), draw: mainDraw, resize: mainResize, cfg });
    if (paused) loop.pause();
    mode = 'webgl';
    mainResize(cfg.scale);
    return true;
  }

  function markReady() { if (!ready) { ready = true; document.body.classList.add('tbc-bg-on'); } }

  /* ───────── worker ───────── */
  function startWorker() {
    let off;
    try { off = canvas.transferControlToOffscreen(); } catch { return false; }
    try { worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); } catch { worker = null; }
    if (!worker) { freshCanvas(); return false; }
    mode = 'webgl';
    let ok = false;
    const toMain = () => {          // el worker no arrancó (módulos en workers no soportados, CSP…): mismo fondo en el hilo principal
      worker?.terminate(); worker = null; mode = 'off';
      freshCanvas();
      if (!startMain()) mountFallback(); else adapt();
    };
    worker.onerror = (e) => { if (!ok) { e.preventDefault?.(); toMain(); } };
    worker.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === 'ready') { ok = true; markReady(); }
      else if (m.type === 'stats') { wStats = m.stats; wParams = m.params; }
      else if (m.type === 'nogl') { worker.terminate(); worker = null; mode = 'off'; canvas.remove(); canvas = null; mountFallback(); }
      else if (m.type === 'lost') { if (++lost > 3) { worker.terminate(); worker = null; canvas?.remove(); canvas = null; mountFallback(); } }
    };
    post({ type: 'init', canvas: off, cfg: { ...cfg }, view: [window.innerWidth || 1, window.innerHeight || 1], reduced: reduced.matches,
      strict: cfg.mode !== 'gl', scene: sceneName, target, seeds }, [off]);
    if (paused) post({ type: 'pause' });
    return true;
  }
  function freshCanvas() {
    const c = document.createElement('canvas'); c.className = 'tbc-bg';
    if (canvas) canvas.replaceWith(c); else host.prepend(c);
    canvas = c;
  }

  /* ───────── fallback CSS ───────── */
  function paintFallback() {
    if (!fb) return;
    const p = target;
    const st = fb.style;
    st.setProperty('--fb-c0', rgb(p.c0)); st.setProperty('--fb-c1', rgb(p.c1)); st.setProperty('--fb-c2', rgb(p.c2)); st.setProperty('--fb-gold', rgb(p.gold));
    st.setProperty('--fb-gold-a', (0.1 + 0.32 * p.goldAmt).toFixed(2));
    st.setProperty('--fb-int', p.intensity.toFixed(2));
    st.setProperty('--fb-spin', clamp(6.283 / Math.max(p.spin, 0.02) / (reduced.matches ? 0.12 : 1), 30, 900).toFixed(0) + 's');
    st.setProperty('--fb-flow', clamp(28 / Math.max(p.flow, 0.1) / (reduced.matches ? 0.12 : 1), 12, 600).toFixed(0) + 's');
    st.setProperty('--fb-center', p.center.toFixed(2));
  }

  function mountFallback() {
    mode = 'css';
    loop?.stop(); loop = null;
    canvas?.remove(); renderer?.destroy(); renderer = null; canvas = null;
    fb = document.createElement('div');
    fb.className = 'tbc-fb';
    fb.innerHTML = '<i class="a"></i><i class="b"></i><i class="c"></i><i class="g"></i>';
    host.prepend(fb);
    paintFallback();
    document.body.classList.add('tbc-bg-on', 'tbc-bg-css');
  }

  /* ───────── API ───────── */
  const api = {
    /** Cambia de escena con transición suave (2 s). Se mantiene hasta el siguiente cambio de ruta. */
    setScene(spec, opts = {}) {
      if (spec === 'auto' || spec == null) return api.restore();
      manual = spec;
      return applyScene(spec, opts);
    },
    /** Fija una escena mientras dure una vista temporal (apertura de sobre…). Devuelve release(). */
    hold(spec, opts = {}) {
      const tok = { spec };
      holds.push(tok);
      applyScene(spec, opts);
      return () => {
        const i = holds.indexOf(tok);
        if (i < 0) return;
        holds.splice(i, 1);
        if (holds.length) applyScene(holds[holds.length - 1].spec, opts);
        else if (manual) applyScene(manual, opts);
        else applyScene(routeScene, opts);
      };
    },
    /** Descarta escenas manuales y vuelve a la de la ruta. */
    restore(opts = {}) { holds.length = 0; manual = null; routeScene = sceneForHash(location.hash, tableMode()); watchTable(); return applyScene(routeScene, opts); },
    /** Destello de color: bg.pulse({ color: 'mitico' | '#a45be0' | [r,g,b], strength: 0..1.5, duration: s }) */
    pulse(o = {}) {
      if (typeof o === 'string' || Array.isArray(o)) o = { color: o };
      const col = parseColor(o.color);
      const s = clamp(Number.isFinite(o.strength) ? o.strength : 0.6, 0, 1.5) * (reduced.matches ? 0.5 : 1);
      if (s <= 0) return;
      sim?.pulse(col, s, o.duration);
      post({ type: 'pulse', col, s, duration: o.duration });
      if (mode === 'css' && fb) {
        const f = document.createElement('i'); f.className = 'tbc-flash';
        f.style.background = `radial-gradient(circle at 50% 50%, ${rgb(col)}, transparent 62%)`;
        host.append(f);
        f.animate([{ opacity: 0 }, { opacity: Math.min(0.7, s * 0.7), offset: 0.15 }, { opacity: 0 }], { duration: (o.duration || 1.8) * 1000, easing: 'ease-out' }).finished.finally(() => f.remove());
      }
    },
    /** Centro del remolino: (x, y) en 0..1 o en px; un Element (centro); null/sin args = centro de la pantalla. */
    setFocus(x, y) {
      let fx = 0.5, fy = 0.5;
      if (x != null) {
        if (x && x.getBoundingClientRect) { const r = x.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const W = window.innerWidth || 1, H = window.innerHeight || 1;
        fx = clamp(x > 1.5 ? x / W : x, -0.2, 1.2); fy = clamp(y > 1.5 ? y / H : y, -0.2, 1.2);
      }
      sim?.focus(fx, fy);
      post({ type: 'focus', x: fx, y: fy });
      if (mode === 'css' && fb) { fb.style.setProperty('--fb-x', (fx * 100).toFixed(1) + '%'); fb.style.setProperty('--fb-y', (fy * 100).toFixed(1) + '%'); }
    },
    configure(o = {}) {
      const ch = {};
      for (const k of ['scale', 'pixel', 'crt', 'fps', 'adaptive', 'minScale', 'maxPixels']) if (o[k] !== undefined) { cfg[k] = o[k]; ch[k] = o[k]; }
      if (loop) { if (o.fps !== undefined) loop.setFps(cfg.fps); if (o.scale !== undefined) loop.setScale(cfg.scale); else mainResize(loop.scale); }
      post({ type: 'config', cfg: ch });
      return { ...cfg };
    },
    /**
     * Un overlay pide aligerar el fondo mientras está abierto: { fps: 30 } limita los fps, { pause: true } lo detiene
     * (solo si lo tapa entero: no se ve). Devuelve release(). Varias peticiones se combinan (el tope más bajo gana).
     */
    throttle(tag = 'overlay', o = { fps: 30 }) {
      const tok = Symbol(String(tag));
      throttles.set(tok, { fps: Number(o.fps) || 0, pause: !!o.pause });
      adapt();
      return () => { if (throttles.delete(tok)) adapt(); };
    },
    pause() { paused = true; loop?.pause(); post({ type: 'pause' }); },
    /** Avanza la animación dt segundos y pinta (para capturas deterministas con pause()). */
    advance(dt = 1 / 60) { dt = clamp(dt, 0, 0.5); if (renderer && sim) mainDraw(dt); else post({ type: 'advance', dt }); },
    resume() { paused = false; loop?.resume(); post({ type: 'resume' }); },
    get scene() { return sceneName; },
    get scenes() { return Object.keys(SCENES); },
    get mode() { return mode; },
    get ready() { return ready || mode === 'css'; },
    /** Diagnóstico: fps medios, escala interna, tamaño del canvas y ms de CPU por frame (del hilo que pinta). */
    stats() {
      const base = { mode, scene: sceneName, worker: !!worker, reduced: reduced.matches, throttles: throttles.size };
      if (worker) return { ...base, fps: 0, scale: cfg.scale, width: 0, height: 0, drawMs: 0, interval: 0, ...(wStats || {}) };
      const s = loop ? loop.stats() : { fps: 0, scale: cfg.scale, interval: 0 };
      return { ...base, ...s, width: renderer?.width || 0, height: renderer?.height || 0, drawMs: +drawMs.toFixed(3) };
    },
    params: () => (sim ? sim.params() : wParams ? cloneParams(wParams) : cloneParams(target)),
    destroy() {
      loop?.stop(); clearInterval(tableTimer); renderer?.destroy(); post({ type: 'destroy' }); worker = null;
      host?.querySelectorAll('.tbc-fb, canvas.tbc-bg, .tbc-veil').forEach((e) => e.remove());
      document.body.classList.remove('tbc-bg-on', 'tbc-bg-css'); mode = 'off';
    },
  };

  /* ───────── arranque ───────── */
  async function init() {
    born = performance.now();
    if (cfg.mode === 'off') return;
    host = document.getElementById('ambient');
    if (!host) { host = document.createElement('div'); host.id = 'ambient'; host.setAttribute('aria-hidden', 'true'); document.body.prepend(host); }

    // hoja de estilos propia (así index.html solo necesita una línea)
    await new Promise((res) => {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../css/bg.css', import.meta.url).href;
      l.onload = l.onerror = () => res(); document.head.append(l);
      setTimeout(res, 2500);
    });

    veil = document.createElement('div'); veil.className = 'tbc-veil';
    host.prepend(veil);

    // escena inicial según el hash (sin animar)
    routeScene = sceneForHash(location.hash);
    sceneName = routeScene; target = cloneParams(SCENES[routeScene]);

    if (cfg.mode !== 'css') {
      freshCanvas();
      const viaWorker = cfg.worker !== false && !cfg.preserve && canOffscreen();
      if (!(viaWorker && startWorker()) && !startMain()) { canvas?.remove(); canvas = null; }
    }
    if (mode !== 'webgl') mountFallback();
    host.prepend(veil);
    adapt();

    // navegar descarta la escena puesta a mano con setScene(); las fijadas con hold() esperan a su release()
    window.addEventListener('hashchange', () => { manual = null; routeNow(false); });
    window.addEventListener('resize', () => {
      cancelAnimationFrame(init.r);
      init.r = requestAnimationFrame(() => { if (loop) mainResize(loop.scale); post({ type: 'view', view: [window.innerWidth || 1, window.innerHeight || 1] }); });
    }, { passive: true });
    document.addEventListener('visibilitychange', adapt);
    // overlays: la clase del body cambia al abrir/cerrar modales y la apertura de sobres
    new MutationObserver(adapt).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    reduced.addEventListener?.('change', () => { post({ type: 'reduced', on: reduced.matches }); if (mode === 'css') paintFallback(); });
    watchTable();
  }
  api.whenReady = init().catch((e) => { console.warn('[bg] fallo al iniciar, uso fondo CSS:', e); try { if (host) mountFallback(); } catch { /* sin fondo */ } });
  return api;
}

export const bg = hasDom ? createBg() : null;
if (hasDom) window.tbcBg = bg;
export default bg;
export { SCENES, NUMERIC };
