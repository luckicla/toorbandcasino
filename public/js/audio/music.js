// API pública de la banda sonora y los efectos de Toorband Casino.
//
//   music.init()                 escucha el primer gesto (los navegadores no dejan sonar antes) y monta el botón de la vela
//   music.setScene('menu')       login · menu · tienda · coleccion · blackjack · holdem → entra en el siguiente compás, fundiendo capas
//   music.stinger('epica')       sobre · comun · rara · epica · mitica · exotica · cajaexotica · ganar · perder · arcano
//   music.drown(false)           devuelve la música tras «ahogarla» (el stinger 'sobre' la ahoga)
//   music.sfx('deal', opts)      efectos: deal · flip · chips · bet · call · win · lose · blackjack · arcano · presagio · rasgar · click · hover · menu
//   music.setVolume(0..1) · music.setSfxVolume(0..1) · music.setMuted(bool) · music.toggleMute() · music.isMuted()
//
// Importar este módulo no toca window ni Web Audio: es seguro en Node (pruebas). Todo falla en silencio.
import { Engine } from './engine.js';
import { Director } from './director.js';
import { SCENES, sceneForRoute } from './scenes.js';
import { STINGERS, STINGER_ALIAS, COOLDOWN, SFX, SFX_COOLDOWN } from './stingers.js';

const KEY = 'tbc_audio2';
const DEFAULTS = { vol: 0.7, sfx: 0.8, muted: false };

let state = null;
let ctx = null, engine = null, director = null, timer = null;
const last = {};
let started = false, wantScene = 'menu', unlockBound = false, drownTimer = null;
const listeners = new Set();

const hasWindow = () => typeof window !== 'undefined' && typeof document !== 'undefined';
const clamp01 = (x) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
const curve = (v) => v * v;          // volumen perceptual

function load() {
  if (state) return state;
  state = { ...DEFAULTS };
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) {
      const o = JSON.parse(raw);
      state.vol = clamp01(o.vol ?? DEFAULTS.vol);
      state.sfx = clamp01(o.sfx ?? DEFAULTS.sfx);
      state.muted = !!o.muted;
    }
  } catch { /* almacenamiento no disponible */ }
  return state;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } }
function emit() { for (const f of [...listeners]) { try { f({ ...state, started }); } catch (e) { console.error(e); } } }

function ensureCtx() {
  if (ctx) return true;
  if (!hasWindow()) return false;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try {
    ctx = new AC({ latencyHint: 'playback' });
    engine = new Engine(ctx);
    director = new Director(engine);
    for (const b of ['drums', 'bass', 'foley']) engine.need(b);
    return true;
  } catch (e) { console.warn('[audio] no disponible', e); ctx = null; return false; }
}

function startTimer() {
  if (timer) return;
  timer = setInterval(() => { try { director.tick(); } catch (e) { console.warn('[audio]', e); } }, 25);
}
function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
function applyVolumes(t) {
  engine.setMusicVolume(curve(state.vol), t);
  engine.setSfxVolume(curve(state.sfx), t);
  director.silent = state.vol <= 0.001;
}

async function begin() {
  if (started || !ensureCtx()) return;
  try { await ctx.resume(); } catch { /* el navegador lo bloqueó: se reintenta en el siguiente gesto */ }
  if (ctx.state !== 'running') { bindUnlock(); return; }
  started = true;
  engine.setMaster(0, ctx.currentTime, 0.001);
  applyVolumes(ctx.currentTime);
  director.setScene(wantScene);
  // los bancos esenciales se generan por trozos: la música arranca cuando están (máx. ~1,5 s)
  const t0 = performance.now();
  const go = () => {
    if (!(engine.ready('drums') && engine.ready('bass')) && performance.now() - t0 < 1500) { setTimeout(go, 60); return; }
    director.start(ctx.currentTime + 0.15);
    engine.setMaster(1, ctx.currentTime + 0.1, 0.3);
    startTimer();
  };
  go();
  emit();
}

function bindUnlock() {
  if (unlockBound || !hasWindow()) return;
  unlockBound = true;
  const evs = ['pointerdown', 'keydown', 'touchend', 'click'];
  const h = () => {
    if (load().muted) return;           // en silencio no se arranca nada
    ensureCtx();
    try { ctx?.resume?.(); } catch { /* ignore */ }
    begin().then(() => {
      if (started) { for (const e of evs) window.removeEventListener(e, h, true); unlockBound = false; }
    });
  };
  for (const e of evs) window.addEventListener(e, h, true);
}

function pauseAudio() {
  if (!started) return;
  stopTimer();
  try { engine.setMaster(0, ctx.currentTime, 0.04); } catch { /* ignore */ }
  setTimeout(() => { if (ctx && (state.muted || document.hidden)) ctx.suspend?.().catch(() => {}); }, 220);
}
async function resumeAudio() {
  if (!started || state.muted) return;
  try { await ctx.resume(); } catch { return; }
  director.resync(ctx.currentTime + 0.1);
  engine.setMaster(1, ctx.currentTime, 0.1);
  startTimer();
}
const live = () => started && !state.muted && ctx && ctx.state === 'running';

export const music = {
  init() {
    load();
    if (!hasWindow() || this._inited) return;
    this._inited = true;
    bindUnlock();
    document.addEventListener('visibilitychange', () => { if (document.hidden) pauseAudio(); else resumeAudio(); });
    import('./ui.js').then((m) => m.mountMusicUI(music)).catch((e) => console.warn('[audio] ui', e));
    import('./sfx.js').then((m) => m.bindUiSounds?.()).catch(() => { /* sin efectos de interfaz */ });
  },

  setScene(name) {
    if (!SCENES[name]) return false;
    wantScene = name;
    if (started) director.setScene(name);
    return true;
  },
  get scene() { return started && director?.sceneName ? (director.pending || director.sceneName) : wantScene; },
  sceneForRoute,

  /** opts: { delay: s } para sincronizar con una animación. Devuelve true si se programó. */
  stinger(name, opts = {}) {
    name = STINGER_ALIAS[name] || name;
    if (!STINGERS[name] || !live()) return false;
    const now = ctx.currentTime;
    if (now - (last['s:' + name] ?? -9) < (COOLDOWN[name] ?? 0.5)) return false;
    last['s:' + name] = now;
    try {
      const t = now + 0.02 + (opts.delay > 0 ? opts.delay : 0);
      if (STINGERS[name].drown) {
        engine.drown(true, t, 0.35);
        clearTimeout(drownTimer);
        drownTimer = setTimeout(() => music.drown(false), 60000); // red de seguridad
      }
      STINGERS[name].build(engine, t, opts);
      return true;
    } catch (e) { console.warn('[audio] stinger', e); return false; }
  },

  /** Efecto de sonido. opts: { delay: s, n, gain, pan, land }. No hace nada si el audio no ha arrancado. */
  sfx(name, opts = {}) {
    name = STINGER_ALIAS[name] && !SFX[name] ? STINGER_ALIAS[name] : name;
    const fn = SFX[name];
    if (!fn || !live() || state.sfx <= 0.001) return false;
    const now = ctx.currentTime;
    const delay = opts.delay > 0 ? opts.delay : 0;
    const key = 'f:' + name + ':' + Math.round(delay * 20);
    if (now - (last[key] ?? -9) < (SFX_COOLDOWN[name] ?? 0.03)) return false;
    last[key] = now;
    try { fn(engine, now + 0.01 + delay, opts); return true; } catch (e) { console.warn('[audio] sfx', name, e); return false; }
  },

  /** Efecto con síntesis propia (p. ej. los sonidos por baraja de sfx.js): fn(engine, t, opts) → duración. Mismo control que sfx(): audio vivo, volumen de efectos, retardo y enfriamiento. */
  sfxFn(key, fn, opts = {}, cooldown = 0.03) {
    if (typeof fn !== 'function' || !live() || state.sfx <= 0.001) return false;
    const now = ctx.currentTime;
    const delay = opts.delay > 0 ? opts.delay : 0;
    const k = 'f:' + key + ':' + Math.round(delay * 20);
    if (now - (last[k] ?? -9) < cooldown) return false;
    last[k] = now;
    try { fn(engine, now + 0.01 + delay, opts); return true; } catch (e) { console.warn('[audio] sfx', key, e); return false; }
  },

  /** on=false devuelve la música tras la apertura de sobres. */
  drown(on = true) {
    if (!started) return;
    clearTimeout(drownTimer);
    try { engine.drown(!!on, ctx.currentTime + 0.02, on ? 0.35 : 0.9); } catch { /* ignore */ }
  },

  setVolume(v) {
    load();
    state.vol = clamp01(v); save();
    if (started) applyVolumes(ctx.currentTime);
    emit();
  },
  getVolume() { return load().vol; },
  setSfxVolume(v) {
    load();
    state.sfx = clamp01(v); save();
    if (started) applyVolumes(ctx.currentTime);
    emit();
  },
  getSfxVolume() { return load().sfx; },

  setMuted(m) {
    load();
    const was = state.muted;
    state.muted = !!m; save();
    if (state.muted && !was) pauseAudio();
    else if (!state.muted && was) { if (started) resumeAudio(); else begin(); }
    emit();
  },
  isMuted() { return load().muted; },
  toggleMute() { music.setMuted(!load().muted); return state.muted; },

  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  status() { return { started, muted: !!state?.muted, vol: state?.vol, sfx: state?.sfx, scene: music.scene, ctx: ctx?.state || null, bar: director?.bar ?? 0 }; },
};

export { sceneForRoute };
export default music;
