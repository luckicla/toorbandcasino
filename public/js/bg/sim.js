// Simulación del fondo (sin DOM): transición entre escenas, giro, flujo, foco y destellos, más el bucle con calidad
// adaptativa. La usan igual el hilo principal (index.js) y el worker (worker.js), así que el aspecto es idéntico.
import { SCENES, DEFAULT_SCENE, cloneParams, lerpParams, smootherstep, resolveScene, parseColor } from './scenes.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const DUR = 2000;   // transición entre escenas (ms)

/** seeds: [spinT, flowT, clock] iniciales (aleatorios en el cliente, fijos en capturas). */
export function createSim(scene = DEFAULT_SCENE, seeds = [Math.random() * 6.28, Math.random() * 40, Math.random() * 100]) {
  let cur = cloneParams(SCENES[scene] || SCENES[DEFAULT_SCENE]);
  let from = cloneParams(cur), to = cloneParams(cur);
  let tw = 1, twDur = DUR;
  let [spinT, flowT, clock] = seeds;
  const focus = [0.5, 0.5], focusTo = [0.5, 0.5];
  let pulse = 0, pulseR = 1.5, pulseRate = 1.7; const pulseC = [1, 0.8, 0.4];
  const state = { time: 0, spinT: 0, flowT: 0, pix: 1, crt: 1, p: cur, focus, pulse: 0, pulseR: 0, pulseC };

  return {
    /** target: parámetros ya resueltos (resolveScene). */
    apply(target, { snap = false, duration } = {}) {
      from = cloneParams(cur); to = cloneParams(target);
      twDur = snap ? 0 : (duration ?? DUR);
      tw = twDur <= 0 ? 1 : 0;
      if (tw === 1) cur = cloneParams(to);
    },
    pulse(col, s, duration) {
      const tot = pulse + s;
      for (let i = 0; i < 3; i++) pulseC[i] = (pulseC[i] * pulse + col[i] * s) / tot;
      pulse = Math.min(1.4, tot); pulseR = 0;
      pulseRate = 3 / clamp(Number.isFinite(duration) ? duration : 1.8, 0.4, 6);
    },
    focus(x, y) { focusTo[0] = x; focusTo[1] = y; },
    get target() { return to; },
    params: () => cloneParams(cur),
    /** Avanza dt segundos y devuelve el estado para renderer.draw(). */
    step(dt, { reduced = false, pixel = 1, crt = 1 } = {}) {
      const m = reduced ? 0.12 : 1;
      if (tw < 1) {
        tw = twDur <= 0 ? 1 : Math.min(1, tw + (dt * 1000) / twDur);
        lerpParams(from, to, smootherstep(tw), cur);
      }
      spinT = (spinT + dt * cur.spin * m) % (Math.PI * 2 * 64);
      flowT += dt * cur.flow * m;
      clock += dt * (reduced ? 0.35 : 1);
      const k = 1 - Math.exp(-dt * 2.6);
      focus[0] += (focusTo[0] - focus[0]) * k; focus[1] += (focusTo[1] - focus[1]) * k;
      if (pulse > 0.002) { pulse *= Math.exp(-dt * pulseRate); pulseR += dt * 0.6; } else pulse = 0;
      state.time = clock; state.spinT = spinT; state.flowT = flowT; state.pix = pixel; state.crt = crt * (reduced ? 0.6 : 1);
      state.p = cur; state.pulse = pulse; state.pulseR = pulseR;
      return state;
    },
  };
}

/**
 * Bucle de pintado con limitador de fps y calidad adaptativa (solo baja: escala interna y, como último recurso, 30 fps).
 * raf/caf: requestAnimationFrame del entorno (ventana o worker). draw(dt) pinta; resize(scale) cambia la escala interna.
 * La adaptación mide el tiempo entre frames: en el worker eso refleja la GPU, no los tirones del hilo principal.
 */
export function createLoop({ raf, caf, now = () => performance.now(), draw, resize, cfg }) {
  let id = 0, last = 0, lastDraw = 0, paused = false, running = false;
  let interval = 1000 / clamp(cfg.fps || 60, 10, 120), cap = 0;     // cap: tope externo de ms/frame (overlays)
  let scale = cfg.scale, slow = 0, frames = 0, cooldown = 40, fpsEma = 60;
  function tick(t) {
    id = raf(tick);
    if (paused) return;
    const el = t - lastDraw;
    const iv = Math.max(interval, cap);
    if (el < iv - 2) return;
    const dt = clamp((t - (last || t)) / 1000, 0, 0.1);
    last = t; lastDraw = t;
    draw(dt);
    if (el > 0 && el < 500) fpsEma += (1000 / el - fpsEma) * 0.06;
    if (cfg.adaptive && ++frames > cooldown) {
      slow = el > iv * 1.5 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 30) {
        slow = 0; frames = 0; cooldown = 60;
        if (scale > cfg.minScale + 0.01) { scale = Math.max(cfg.minScale, scale * 0.8); resize(scale); }
        else if (interval < 30) interval = 1000 / 30;
      }
    }
  }
  return {
    start() { if (running) return; running = true; last = 0; lastDraw = 0; frames = 0; id = raf(tick); },
    stop() { if (!running) return; running = false; caf(id); id = 0; },
    get running() { return running; },
    pause() { paused = true; },
    resume() { paused = false; last = 0; },
    get paused() { return paused; },
    /** Tope de fps impuesto desde fuera (0 = sin tope). */
    setCap(fps) { cap = fps > 0 ? 1000 / fps : 0; },
    setFps(fps) { interval = 1000 / clamp(fps, 10, 120); },
    setScale(s) { scale = s; resize(scale); },
    get scale() { return scale; },
    stats: () => ({ fps: +fpsEma.toFixed(1), scale: +scale.toFixed(3), interval: +Math.max(interval, cap).toFixed(1) }),
  };
}

/** Tamaño interno del canvas para una ventana w×h y una escala, con tope de píxeles. */
export function canvasSize(w, h, scale, maxPixels) {
  let s = scale;
  const px = w * h * s * s;
  if (px > maxPixels) s *= Math.sqrt(maxPixels / px);
  return [Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s))];
}

export { resolveScene, parseColor };
