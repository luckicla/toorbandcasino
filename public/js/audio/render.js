// Render offline (OfflineAudioContext) del motor completo, para medir y generar muestras sin oír.
//   renderOffline({ bars, script: [{ bar, scene } | { bar, beat?, stinger } | { bar, beat?, sfx, opts? } | { bar, drown: bool }],
//                   sampleRate, tail, startBar, solo: ['bass', …], raw })
// → { sampleRate, left, right, log }
// Se genera por trozos de compases (suspend/resume) para que el grafo de nodos se mantenga pequeño.
import { BAR, BEAT } from './theory.js';
import { Engine } from './engine.js';
import { Director } from './director.js';
import { STINGERS, SFX, STINGER_ALIAS } from './stingers.js';
import { deckSfx, GLASS_SFX } from './sfx.js';

export async function renderOffline({ bars = 16, script = [{ bar: 0, scene: 'menu' }], sampleRate = 48000, tail = 3, volume = 1, sfxVolume = 1, solo = null, startBar = 0, raw = false, chunk = 2, music = true } = {}) {
  const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  const quantum = 128 / sampleRate;
  const length = Math.ceil(((bars * BAR + tail) * sampleRate) / 128) * 128;
  const ctx = new OAC(2, length, sampleRate);
  const E = new Engine(ctx, { offline: true });
  for (const b of ['drums', 'bass', 'foley', 'harp']) E.need(b);
  E.setMusicVolume(volume * volume, 0, 0.001);
  E.setSfxVolume(sfxVolume * sfxVolume, 0, 0.001);
  if (raw) E.bypassMaster();
  const D = new Director(E, { offline: true });
  if (solo) D.solo = new Set(solo);
  D.silent = !music;
  D.bar = startBar;
  const first = script.find((s) => s.scene);
  D.setScene(first ? first.scene : 'menu');
  D.start(0);
  const sorted = [...script].sort((a, b) => a.bar - b.bar);
  const gen = (from, to) => {
    for (let k = from; k < Math.min(to, bars); k++) {
      const items = sorted.filter((x) => x.bar === k);
      for (const s of items) {
        if (s.scene && !(k === 0 && s === first)) D.setScene(s.scene);
        if (s.drown !== undefined) E.drown(!!s.drown, D.barTime(startBar + k) + (s.beat || 0) * BEAT);
      }
      D.generateBar();
      for (const s of items) {
        const at = D.barTime(startBar + k) + (s.beat || 0) * BEAT;
        const st = s.stinger && STINGERS[STINGER_ALIAS[s.stinger] || s.stinger];
        if (st) { if (st.drown) E.drown(true, at); st.build(E, at, s.opts || {}); }
        if (s.sfx && s.opts?.deck && deckSfx(s.opts.deck, s.sfx)) deckSfx(s.opts.deck, s.sfx)(E, at, s.opts);   // sonidos por baraja
        else if (s.sfx && GLASS_SFX[s.sfx]) GLASS_SFX[s.sfx](E, at, s.opts || {});
        else if (s.sfx && SFX[s.sfx]) SFX[s.sfx](E, at, s.opts || {});
      }
    }
  };
  gen(0, chunk);
  for (let c = chunk; c < bars; c += chunk) {
    const at = Math.max(quantum * 2, Math.floor(((c * BAR - 1.2) / quantum)) * quantum);
    ctx.suspend(at).then(() => { gen(c, c + chunk); ctx.resume(); });
  }
  const buf = await ctx.startRendering();
  return { sampleRate, left: buf.getChannelData(0), right: buf.getChannelData(1), log: D.log };
}
