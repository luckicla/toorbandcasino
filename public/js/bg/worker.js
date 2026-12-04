// Worker del fondo: pinta el shader en un OffscreenCanvas con su propio requestAnimationFrame.
// Así el remolino sigue fluido aunque el hilo principal esté ocupado (montar SVG, apertura de sobres…), y cada
// frame del fondo ya no obliga al hilo principal a recalcular estilos, maquetar ni hacer commit de todas las capas.
import { createRenderer } from './renderer.js';
import { createSim, createLoop, canvasSize } from './sim.js';

let renderer = null, sim = null, loop = null, canvas = null;
let cfg = null, view = [1, 1], reduced = false, visible = true, readySent = false, drawMs = 0, statsAt = 0;
const raf = self.requestAnimationFrame ? (f) => self.requestAnimationFrame(f) : (f) => setTimeout(() => f(performance.now()), 16);
const caf = self.cancelAnimationFrame ? (i) => self.cancelAnimationFrame(i) : (i) => clearTimeout(i);

function resize(scale) {
  if (!renderer) return;
  const [w, h] = canvasSize(view[0], view[1], scale, cfg.maxPixels);
  renderer.resize(w, h);
}

function draw(dt) {
  const t0 = performance.now();
  renderer.draw(sim.step(dt, { reduced, pixel: cfg.pixel, crt: cfg.crt }));
  drawMs += (performance.now() - t0 - drawMs) * 0.05;
  if (!readySent) { readySent = true; postMessage({ type: 'ready' }); }
  if (t0 - statsAt > 500) { statsAt = t0; sendStats(); }
}

function sendStats() {
  postMessage({ type: 'stats', stats: { ...loop.stats(), width: renderer?.width || 0, height: renderer?.height || 0, drawMs: +drawMs.toFixed(3) }, params: sim.params() });
}

const run = () => { if (loop && visible) loop.start(); else loop?.stop(); };

self.onmessage = (e) => {
  const m = e.data || {};
  switch (m.type) {
    case 'init': {
      cfg = m.cfg; view = m.view; reduced = !!m.reduced; canvas = m.canvas;
      renderer = createRenderer(canvas, {
        strict: m.strict,
        onLost: () => { loop?.stop(); postMessage({ type: 'lost' }); },
        onRestored: () => { resize(loop.scale); run(); },
      });
      if (!renderer) { postMessage({ type: 'nogl' }); return; }
      sim = createSim(m.scene, m.seeds);
      if (m.target) sim.apply(m.target, { snap: true });
      loop = createLoop({ raf, caf, draw, resize, cfg });
      resize(cfg.scale);
      run();
      break;
    }
    case 'scene': sim?.apply(m.target, m.opts); break;
    case 'pulse': sim?.pulse(m.col, m.s, m.duration); break;
    case 'focus': sim?.focus(m.x, m.y); break;
    case 'view': view = m.view; if (loop) resize(loop.scale); break;
    case 'visible': visible = !!m.on; run(); break;
    case 'reduced': reduced = !!m.on; break;
    case 'pause': loop?.pause(); break;
    case 'resume': loop?.resume(); break;
    case 'cap': loop?.setCap(m.fps); break;
    case 'config':
      Object.assign(cfg, m.cfg);
      if (loop) { if (m.cfg.fps !== undefined) loop.setFps(cfg.fps); if (m.cfg.scale !== undefined) loop.setScale(cfg.scale); else resize(loop.scale); }
      break;
    case 'advance': if (renderer && sim) { draw(m.dt); sendStats(); } break;
    case 'destroy': loop?.stop(); renderer?.destroy(); renderer = null; close(); break;
    default: break;
  }
};
