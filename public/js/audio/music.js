// API pública de la banda sonora adaptativa de Toorband Casino.
//
//   music.init()                 arranca la escucha del primer gesto y crea el botón flotante
//   music.setScene('menu')       login · menu · tienda · coleccion · blackjack · holdem (cambia en el siguiente compás)
//   music.stinger('epica')       sobre · comun · rara · epica · mitica · exotica · ganar · perder · arcano
//   music.drown(false)           devuelve la música tras «ahogarla» (la apertura de sobres la ahoga con el stinger 'sobre')
//   music.setVolume(0..1) · music.setMuted(bool) · music.toggleMute()
//
// Importar este módulo no toca window ni Web Audio: es seguro en Node (pruebas). Todo falla en silencio: la música nunca rompe la app.
import { Engine } from './engine.js';
import { Director } from './director.js';
import { SCENES, sceneForRoute } from './scenes.js';
import { STINGERS, STINGER_ALIAS, COOLDOWN } from './stingers.js';

const KEY = 'tbc_music.v0';
const DEFAULTS = { vol: 0.7, muted: true }; // silenciada por defecto hasta que llegue la banda sonora nueva

let state = null;
let ctx = null, engine = null, director = null, timer = null;
const lastStinger = {};
let started = false, wantScene = 'menu', unlockBound = false, drownTimer = null, ui = null;
const listeners = new Set();

const hasWindow = () => typeof window !== 'undefined' && typeof document !== 'undefined';
const clamp01 = (x) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));

function load() {
  if (state) return state;
  state = { ...DEFAULTS };
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) { const o = JSON.parse(raw); state.vol = clamp01(o.vol ?? DEFAULTS.vol); state.muted = !!o.muted; }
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
    return true;
  } catch (e) { console.warn('[audio] no disponible', e); ctx = null; return false; }
}

function startTimer() {
  if (timer) return;
  timer = setInterval(() => { try { director.tick(); } catch (e) { console.warn('[audio]', e); } }, 25);
}
function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

async function begin() {
  if (started || !ensureCtx()) return;
  try { await ctx.resume(); } catch { /* el navegador lo bloqueó: se reintenta en el siguiente gesto */ }
  if (ctx.state !== 'running') { bindUnlock(); return; }
  started = true;
  engine.setVolume(0);
  director.setScene(wantScene);
  director.start(ctx.currentTime + 0.12);
  engine.master.gain.setTargetAtTime(state.vol * state.vol, ctx.currentTime + 0.12, 0.35);
  startTimer();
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
  try { engine.master.gain.setTargetAtTime(0, ctx.currentTime, 0.04); } catch { /* ignore */ }
  setTimeout(() => { if (ctx && (state.muted || document.hidden)) ctx.suspend?.().catch(() => {}); }, 220);
}
async function resumeAudio() {
  if (!started || state.muted) return;
  try { await ctx.resume(); } catch { return; }
  director.resync(ctx.currentTime + 0.1);
  engine.master.gain.setTargetAtTime(state.vol * state.vol, ctx.currentTime, 0.08);
  startTimer();
}

export const music = {
  init() {
    load();
    if (!hasWindow() || this._inited) return;
    this._inited = true;
    bindUnlock();
    document.addEventListener('visibilitychange', () => { if (document.hidden) pauseAudio(); else resumeAudio(); });
    import('./ui.js').then((m) => { ui = m.mountMusicUI(music); }).catch((e) => console.warn('[audio] ui', e));
  },

  setScene(name) {
    if (!SCENES[name]) return false;
    wantScene = name;
    if (started) director.setScene(name);
    return true;
  },
  get scene() { return started ? director.sceneName : wantScene; },
  sceneForRoute,

  /** opts: { delay: segundos } para sincronizar con una animación. Devuelve true si se programó. */
  stinger(name, opts = {}) {
    name = STINGER_ALIAS[name] || name;
    if (!started || state.muted || !STINGERS[name] || ctx.state !== 'running') return false;
    const now = ctx.currentTime;
    if (now - (lastStinger[name] ?? -9) < (COOLDOWN[name] ?? 0.5)) return false;
    lastStinger[name] = now;
    try {
      const t = director.stinger(name, opts.delay ? { at: now + 0.03 + opts.delay } : {});
      if (STINGERS[name].drown) {
        clearTimeout(drownTimer);
        drownTimer = setTimeout(() => music.drown(false), 120000); // red de seguridad
      }
      return t != null;
    } catch (e) { console.warn('[audio] stinger', e); return false; }
  },

  /** on=false devuelve la música tras la apertura de sobres (filtro y volumen vuelven en ~1,5 s). */
  drown(on = true) {
    if (!started) return;
    clearTimeout(drownTimer);
    try { engine.drown(!!on, ctx.currentTime + 0.02, on ? 0.6 : 1.5); } catch { /* ignore */ }
  },

  setVolume(v) {
    load();
    state.vol = clamp01(v); save();
    if (started && !state.muted) engine.setVolume(state.vol);
    emit();
  },
  getVolume() { return load().vol; },

  setMuted(m) {
    load();
    const was = state.muted;
    state.muted = !!m; save();
    if (state.muted && !was) pauseAudio();
    else if (!state.muted && was) {
      if (started) resumeAudio(); else begin();
    }
    emit();
  },
  isMuted() { return load().muted; },
  toggleMute() { music.setMuted(!load().muted); return state.muted; },

  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  status() { return { started, muted: !!state?.muted, vol: state?.vol, scene: music.scene, ctx: ctx?.state || null, bar: director?.bar ?? 0 }; },
};

export { sceneForRoute };
export default music;
