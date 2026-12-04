// Fondo místico animado de Toorband Casino: humo de incienso / tinta en agua en remolino (WebGL) con fallback CSS.
//
//   import { bg } from './bg/index.js'      (también en window.tbcBg)
//   bg.setScene('shop')                     escena por nombre o {base, c0.., spin..}; vuelve sola a la de la ruta al navegar
//   const release = bg.hold('opening')      fija una escena hasta release() (ignora cambios de ruta mientras tanto)
//   bg.restore()                            vuelve a la escena de la ruta actual
//   bg.pulse({ color: 'mitico', strength: .8 })   destello (color '#hex' | rareza | [r,g,b])
//   bg.setFocus(x, y) | setFocus(element) | setFocus(null)   centro del remolino (0..1 o px)
//   bg.configure({ scale, pixel, crt, fps, adaptive })        calidad
//
// Calidad gráfica (js/quality.js): Alta = como siempre · Media = ~60 % de resolución y 30 fps · Baja = sin WebGL, gradiente estático
// con los colores de la escena (mode 'static'). Cambia en caliente al cambiar el nivel.
//
// Se monta solo al importarse. Ajustes: localStorage 'tbc.bg' = 'gl' | 'css' | 'off', o window.__TBC_BG = { mode, scale, pixel, crt, fps, adaptive }.
import { SCENES, DEFAULT_SCENE, NUMERIC, cloneParams, lerpParams, smootherstep, sceneForHash, resolveScene, parseColor } from './scenes.js';
import { createRenderer } from './renderer.js';
import { quality } from '../quality.js';

const DUR = 2000;                       // transición entre escenas (ms)
const hasDom = typeof document !== 'undefined' && typeof window !== 'undefined';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rgb = (c) => `rgb(${c.map((x) => Math.round(x * 255)).join(',')})`;

function readPrefs() {
  const p = { mode: 'auto', scale: 0.5, pixel: 1, crt: 1, fps: 60, adaptive: true, maxPixels: 640000, minScale: 0.3 };
  // Móvil / pantalla táctil: menos píxeles y 30 fps (el remolino es difuso, no se nota) → la mitad de trabajo de GPU y batería.
  try { if (window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 700) Object.assign(p, { scale: 0.35, fps: 30, maxPixels: 360000, minScale: 0.25 }); } catch { /* sin matchMedia */ }
  try { const m = localStorage.getItem('tbc.bg'); if (m === 'gl' || m === 'css' || m === 'off') p.mode = m; } catch { /* sin storage */ }
  Object.assign(p, window.__TBC_BG || {});
  return p;
}

function createBg() {
  const cfg = hasDom ? readPrefs() : { mode: 'off' };
  const base = { scale: cfg.scale, fps: cfg.fps, maxPixels: cfg.maxPixels, minScale: cfg.minScale };   // valores de la pantalla (antes de aplicar el nivel de calidad)
  const listeners = { frame: new Set() };
  const reduced = hasDom && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  let host = null, canvas = null, veil = null, fb = null, renderer = null, mode = 'off';
  let sceneName = DEFAULT_SCENE, routeScene = DEFAULT_SCENE, manual = null;
  const holds = [];
  let cur = cloneParams(SCENES[DEFAULT_SCENE]);       // parámetros mostrados ahora
  let from = cloneParams(cur), to = cloneParams(cur);
  let tw = 1, twDur = DUR;
  let spinT = Math.random() * 6.28, flowT = Math.random() * 40, clock = Math.random() * 100;
  const focus = [0.5, 0.5], focusTo = [0.5, 0.5];
  let pulse = 0, pulseR = 1.5, pulseRate = 1.7; const pulseC = [1, 0.8, 0.4];
  let raf = 0, last = 0, lastDraw = 0, interval = 1000 / cfg.fps, paused = false, born = 0, tableTimer = 0;
  let stat = null;     // .tbc-static (Baja): degradado estático
  let scale = cfg.scale, slow = 0, frames = 0, cooldown = 40, fpsEma = 60, drawMs = 0;
  let lost = 0, ready = false;
  let low = false;     // con un modal / apertura encima el fondo apenas se ve: menos resolución y 30 fps (se restaura al cerrar)

  /* ───────── escenas ───────── */
  function applyScene(spec, { snap = false, duration } = {}) {
    const target = resolveScene(spec);
    if (!target) { console.warn('[bg] escena desconocida:', spec); return false; }
    sceneName = typeof spec === 'string' ? spec : 'custom';
    from = cloneParams(cur); to = target;
    twDur = snap ? 0 : (duration ?? DUR);
    tw = twDur <= 0 ? 1 : 0;
    if (tw === 1) { cur = cloneParams(to); }
    if (mode === 'css' || mode === 'static') paintFallback();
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

  /* ───────── bucle ───────── */
  const motion = () => (reduced.matches ? 0.12 : 1);

  /** Avanza dt segundos y pinta un frame (también lo usan las capturas deterministas con el bucle en pausa). */
  function frame(dt) {
    const m = motion();

    if (tw < 1) {
      tw = twDur <= 0 ? 1 : Math.min(1, tw + (dt * 1000) / twDur);
      lerpParams(from, to, smootherstep(tw), cur);
    }
    spinT = (spinT + dt * cur.spin * m) % (Math.PI * 2 * 64);
    flowT += dt * cur.flow * m;
    clock += dt * (reduced.matches ? 0.35 : 1);
    const k = 1 - Math.exp(-dt * 2.6);
    focus[0] += (focusTo[0] - focus[0]) * k; focus[1] += (focusTo[1] - focus[1]) * k;
    if (pulse > 0.002) { pulse *= Math.exp(-dt * pulseRate); pulseR += dt * 0.6; } else pulse = 0;

    const t0 = performance.now();
    renderer.draw({ time: clock, spinT, flowT, pix: cfg.pixel, crt: cfg.crt * (reduced.matches ? 0.6 : 1), p: cur, focus, pulse, pulseR, pulseC });
    drawMs += (performance.now() - t0 - drawMs) * 0.05;

    if (!ready) { ready = true; document.body.classList.add('tbc-bg-on'); }
  }

  function step(now) {
    raf = requestAnimationFrame(step);
    if (paused) return;
    const el = now - lastDraw;
    // con un modal u overlay encima (backdrop-filter sobre el canvas, apertura de sobres…) basta con 30 fps y menos resolución
    const wantLow = document.body.classList.contains('modal-open') || holds.length > 0;
    if (wantLow !== low) { low = wantLow; resize(); }
    const iv = low ? Math.max(interval, 33) : interval;
    if (el < iv - 2) return;
    const dt = clamp((now - (last || now)) / 1000, 0, 0.1);
    last = now; lastDraw = now;
    frame(dt);

    // fps medidos y calidad adaptativa (solo baja: escala interna, y como último recurso 30 fps)
    const frameMs = el;
    if (frameMs > 0 && frameMs < 500) fpsEma += (1000 / frameMs - fpsEma) * 0.06;
    if (cfg.adaptive && ++frames > cooldown) {
      slow = frameMs > iv * 1.5 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 30) {
        slow = 0; frames = 0; cooldown = 60;
        if (scale > cfg.minScale + 0.01) { scale = Math.max(cfg.minScale, scale * 0.8); resize(); }
        else if (interval < 30) interval = 1000 / 30;
      }
    }
  }

  function start() { if (!raf && mode === 'webgl' && !document.hidden) { last = 0; lastDraw = 0; frames = 0; raf = requestAnimationFrame(step); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  function resize() {
    if (!renderer || !canvas) return;
    const w = window.innerWidth || 1, h = window.innerHeight || 1;
    let s = low ? Math.max(0.25, scale * 0.75) : scale;
    const px = w * h * s * s;
    if (px > cfg.maxPixels) s *= Math.sqrt(cfg.maxPixels / px);
    renderer.resize(w * s, h * s);
  }

  /* ───────── fallback CSS ───────── */
  function paintFallback() {
    const el = fb || stat;
    if (!el) return;
    const p = to;
    const st = el.style;
    st.setProperty('--fb-c0', rgb(p.c0)); st.setProperty('--fb-c1', rgb(p.c1)); st.setProperty('--fb-c2', rgb(p.c2)); st.setProperty('--fb-gold', rgb(p.gold));
    st.setProperty('--fb-gold-a', (0.1 + 0.32 * p.goldAmt).toFixed(2));
    st.setProperty('--fb-int', p.intensity.toFixed(2));
    st.setProperty('--fb-spin', clamp(6.283 / Math.max(p.spin, 0.02) / (reduced.matches ? 0.12 : 1), 30, 900).toFixed(0) + 's');
    st.setProperty('--fb-flow', clamp(28 / Math.max(p.flow, 0.1) / (reduced.matches ? 0.12 : 1), 12, 600).toFixed(0) + 's');
    st.setProperty('--fb-center', p.center.toFixed(2));
  }

  function dropGL() { stop(); canvas?.remove(); renderer?.destroy(); renderer = null; canvas = null; }
  function dropLayers() { fb?.remove(); fb = null; stat?.remove(); stat = null; document.body.classList.remove('tbc-bg-css', 'tbc-bg-static'); }

  /** Baja: gradiente estático con los colores de la escena (sin WebGL, sin animaciones, sin transiciones). */
  function mountStatic() {
    dropGL(); dropLayers();
    mode = 'static';
    stat = document.createElement('div');
    stat.className = 'tbc-static';
    host.prepend(stat);
    host.prepend(veil);
    paintFallback();
    ready = true;
    document.body.classList.add('tbc-bg-on', 'tbc-bg-static');
  }

  /** Alta/Media: WebGL (o, si no hay GL y la calidad es Alta, el fondo CSS animado de siempre). */
  function mountGL() {
    dropGL(); dropLayers();
    mode = 'off'; ready = false;
    if (cfg.mode !== 'css') {
      canvas = document.createElement('canvas');
      canvas.className = 'tbc-bg';
      host.prepend(canvas);
      renderer = createRenderer(canvas, {
        strict: cfg.mode !== 'gl', preserve: !!cfg.preserve,
        onLost: () => { stop(); if (++lost > 3) fallbackNow(); },
        onRestored: () => { resize(); start(); },
      });
      if (renderer) { mode = 'webgl'; resize(); }
      else { canvas.remove(); canvas = null; }
    }
    if (mode !== 'webgl') fallbackNow(); else { document.body.classList.remove('tbc-bg-css'); start(); }
    host.prepend(veil);
  }
  const fallbackNow = () => (quality.fx.bg === 'static' || !quality.is('high') ? mountStatic() : mountFallback());

  /** Aplica los parámetros del nivel de calidad (resolución y fps del WebGL). */
  function tune() {
    const fx = quality.fx;
    const k = Math.min(1, fx.bgScale || 1);
    cfg.scale = scale = base.scale * k;
    cfg.minScale = Math.min(base.minScale, scale * 0.8);
    cfg.maxPixels = k < 1 ? Math.min(base.maxPixels, 360000) : base.maxPixels;
    cfg.fps = Math.min(base.fps, fx.bgFps || base.fps);
    interval = 1000 / cfg.fps; slow = 0; frames = 0;
  }
  function applyQuality() {
    if (!host || cfg.mode === 'off') return;
    tune();
    if (quality.fx.bg === 'static') { if (mode !== 'static') mountStatic(); return; }
    if (mode === 'static') { mountGL(); return; }
    if (mode === 'css' && quality.fx.bg === 'gl' && !quality.is('high')) { mountStatic(); return; }
    resize();
  }

  function mountFallback() {
    mode = 'css';
    stop();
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
      const tot = pulse + s;
      for (let i = 0; i < 3; i++) pulseC[i] = (pulseC[i] * pulse + col[i] * s) / tot;
      pulse = Math.min(1.4, tot); pulseR = 0;
      pulseRate = 3 / clamp(Number.isFinite(o.duration) ? o.duration : 1.8, 0.4, 6);
      if (mode === 'css' && fb) {
        const f = document.createElement('i'); f.className = 'tbc-flash';
        f.style.background = `radial-gradient(circle at 50% 50%, ${rgb(col)}, transparent 62%)`;
        host.append(f);
        f.animate([{ opacity: 0 }, { opacity: Math.min(0.7, s * 0.7), offset: 0.15 }, { opacity: 0 }], { duration: (o.duration || 1.8) * 1000, easing: 'ease-out' }).finished.finally(() => f.remove());
      }
    },
    /** Centro del remolino: (x, y) en 0..1 o en px; un Element (centro); null/sin args = centro de la pantalla. */
    setFocus(x, y) {
      if (x == null) { focusTo[0] = 0.5; focusTo[1] = 0.5; return; }
      if (x && x.getBoundingClientRect) { const r = x.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const W = window.innerWidth || 1, H = window.innerHeight || 1;
      focusTo[0] = clamp(x > 1.5 ? x / W : x, -0.2, 1.2); focusTo[1] = clamp(y > 1.5 ? y / H : y, -0.2, 1.2);
      if (mode === 'css' && fb) { fb.style.setProperty('--fb-x', (focusTo[0] * 100).toFixed(1) + '%'); fb.style.setProperty('--fb-y', (focusTo[1] * 100).toFixed(1) + '%'); }
      else if (mode === 'static' && stat) stat.style.setProperty('--fb-x', (focusTo[0] * 100).toFixed(1) + '%');
    },
    configure(o = {}) {
      for (const k of ['scale', 'pixel', 'crt', 'fps', 'adaptive', 'minScale', 'maxPixels']) if (o[k] !== undefined) cfg[k] = o[k];
      if (o.scale !== undefined) scale = cfg.scale;
      if (o.fps !== undefined) interval = 1000 / clamp(cfg.fps, 10, 120);
      resize();
      return { ...cfg };
    },
    pause() { paused = true; },
    /** Avanza la animación dt segundos y pinta (para capturas deterministas con pause()). */
    advance(dt = 1 / 60) { if (renderer) frame(clamp(dt, 0, 0.5)); },
    resume() { paused = false; last = 0; },
    get scene() { return sceneName; },
    get scenes() { return Object.keys(SCENES); },
    get mode() { return mode; },
    get ready() { return ready || mode === 'css' || mode === 'static'; },
    /** Diagnóstico: fps medios, escala interna, tamaño del canvas y ms de CPU por frame. */
    stats() { return { mode, quality: quality.level, scene: sceneName, fps: +fpsEma.toFixed(1), scale: +scale.toFixed(3), width: renderer?.width || 0, height: renderer?.height || 0, drawMs: +drawMs.toFixed(3), interval: +interval.toFixed(1), reduced: reduced.matches }; },
    params: () => cloneParams(cur),
    destroy() { stop(); clearInterval(tableTimer); renderer?.destroy(); host?.querySelectorAll('.tbc-fb, .tbc-static, canvas.tbc-bg, .tbc-veil').forEach((e) => e.remove()); document.body.classList.remove('tbc-bg-on', 'tbc-bg-css', 'tbc-bg-static'); mode = 'off'; },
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
    sceneName = routeScene; cur = cloneParams(SCENES[routeScene]); from = cloneParams(cur); to = cloneParams(cur); tw = 1;

    tune();
    if (quality.fx.bg === 'static') mountStatic(); else mountGL();

    // navegar descarta la escena puesta a mano con setScene(); las fijadas con hold() esperan a su release()
    window.addEventListener('hashchange', () => { manual = null; routeNow(false); });
    window.addEventListener('resize', () => { cancelAnimationFrame(resize.r); resize.r = requestAnimationFrame(resize); }, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
    reduced.addEventListener?.('change', () => { if (mode === 'css' || mode === 'static') paintFallback(); });
    watchTable();
    quality.onChange(applyQuality);
  }
  api.whenReady = init().catch((e) => { console.warn('[bg] fallo al iniciar, uso fondo CSS:', e); try { if (host) mountFallback(); } catch { /* sin fondo */ } });
  return api;
}

export const bg = hasDom ? createBg() : null;
if (hasDom) window.tbcBg = bg;
export default bg;
export { SCENES, NUMERIC };
