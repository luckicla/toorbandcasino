// Render offline (OfflineAudioContext) del motor completo, para medir y generar muestras sin oír.
//   renderOffline({ bars, script: [{ bar, scene } | { bar, beat?, stinger } | { bar, drown: bool }], sampleRate, tail })
// → { sampleRate, left: Float32Array, right: Float32Array, log }
// El render se hace por trozos de `chunk` compases (suspend/resume) para que el grafo de nodos se mantenga pequeño.
import { BAR, BEAT } from './theory.js';
import { Engine } from './engine.js';
import { Director } from './director.js';

export async function renderOffline({ bars = 16, script = [{ bar: 0, scene: 'menu' }], sampleRate = 48000, tail = 4, volume = 1, solo = null, startBar = 0, raw = false, chunk = 2 } = {}) {
  const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  const quantum = 128 / sampleRate;
  const length = Math.ceil(((bars * BAR + tail) * sampleRate) / 128) * 128;
  const ctx = new OAC(2, length, sampleRate);
  const E = new Engine(ctx, { offline: true });
  E.master.gain.value = volume * volume;
  const D = new Director(E, { offline: true });
  if (solo) D.solo = new Set(solo);
  if (raw) E.bypassMaster();
  D.bar = startBar;
  D.start(0);
  const sorted = [...script].sort((a, b) => a.bar - b.bar);
  const gen = (from, to) => {
    for (let k = from; k < Math.min(to, bars); k++) {
      for (const s of sorted.filter((x) => x.bar === k)) {
        if (s.scene) D.setScene(s.scene);
        if (s.drown !== undefined) E.drown(!!s.drown, k * BAR + (s.beat || 0) * BEAT, s.drown ? 0.6 : 1.5);
      }
      D.generateBar(0);
      for (const s of sorted.filter((x) => x.bar === k && x.stinger)) D.stinger(s.stinger, { at: k * BAR + (s.beat || 0) * BEAT });
    }
    D.flushAll();
  };
  gen(0, chunk);
  for (let c = chunk; c < bars; c += chunk) {
    const at = Math.max(quantum * 2, Math.floor(((c * BAR - 2.2) / quantum)) * quantum);
    ctx.suspend(at).then(() => { gen(c, c + chunk); ctx.resume(); });
  }
  const buf = await ctx.startRendering();
  return { sampleRate, left: buf.getChannelData(0), right: buf.getChannelData(1), log: D.log };
}
