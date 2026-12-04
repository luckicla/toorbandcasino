// #/slots — «El Oráculo»: tragaperras 2.5D de un jugador. El SERVIDOR sortea, cobra y paga (A.slotSpin); aquí solo se anima.
// Rodillos cilíndricos en un canvas, palanca arrastrable, anticipación visible (opcional), celebraciones por niveles, Tirada del
// Destino (bonus con elección real), Bote de los Amigos, historial, estadísticas, misiones y límites voluntarios.
import { h, fmt, toast, toastError, sleep, clamp, reducedMotion } from '../ui.js';
import { A } from '../api.js';
import { store } from '../store.js';
import { socket } from '../socket.js';
import { music } from '../audio/music.js';
import { sfx } from '../audio/sfx.js';
import { registerSlotsSfx } from '../audio/slots-sfx.js';
import { showModeIntro, showModeOutro } from '../modeintro.js';
import { setLeaveGuard } from '../leaveguard.js';
import * as S from '../../shared/slots.js';
import { slotSymbolSVG } from '../../shared/art/slots/symbols.js';
import { buttonSVG, glyph } from '../../shared/art/slots/cabinet.js';
import { coin } from '../icons.js';
import { buildMachine, LAYOUTS, mobileLayout, img, url } from '../slots/machine.js';
import { createReels, loadImg } from '../slots/reels.js';
import { createFx } from '../slots/fx.js';
import { overlayFx } from '../slots/bonus.js';

export const title = 'Tragaperras';
export const fullscreen = true;

function ensureCss() {
  const have = document.querySelector('link[data-slots]');
  if (have) return have.sheet ? Promise.resolve() : new Promise((r) => { have.addEventListener('load', r, { once: true }); have.addEventListener('error', r, { once: true }); setTimeout(r, 3000); });
  return new Promise((res) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.slots = '1'; l.href = new URL('../../css/slots.css', import.meta.url).href;
    l.addEventListener('load', res, { once: true }); l.addEventListener('error', res, { once: true }); setTimeout(res, 3000);
    document.head.append(l);
  });
}
let symImgs = null;
async function loadSymbols() {
  if (symImgs) return symImgs;
  const out = {};
  await Promise.all(S.SYMBOLS.map(async (s) => { out[s.id] = await loadImg(url(slotSymbolSVG.raw(s.id))); }));
  return (symImgs = out);
}
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'n-' + Math.random().toString(36).slice(2) + Date.now().toString(36));
const LS = 'tbc_slots_';
const lsGet = (k, d) => { try { const v = localStorage.getItem(LS + k); return v === null ? d : JSON.parse(v); } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
const NAME = Object.fromEntries(S.SYMBOLS.map((s) => [s.code, s.name]));

export async function mount(root) {
  const cssReady = ensureCss();
  registerSlotsSfx();
  document.body.classList.add('slots-on');
  await cssReady;
  const done = showModeIntro('slots', { label: 'Tragaperras' });
  let dead = false;
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (!dead) fn(); }, ms); timers.add(id); return id; };
  const offs = [];

  /* ───────── carga ───────── */
  let state, syms;
  try {
    [state, syms] = await Promise.all([A.slots(), loadSymbols()]);
  } catch (e) {
    done({ now: true });
    root.append(h('div.state.state-error', h('p', e?.message || 'No se pudo abrir la máquina.'), h('a.btn', { href: '#/play' }, 'Volver')));
    return () => {};
  }
  const cfg = state.config;
  const ST = {
    balance: state.balance, shownBal: state.balance, pool: state.jackpot.pool, poolShown: state.jackpot.pool, limits: state.limits, missions: state.missions,
    stats: state.stats, busy: false, level: state.level, spins: 0, wagered: 0, returned: 0, startedAt: Date.now(), restDue: (state.limits?.breakMinutes || 45) * 60000,
    anticipation: lsGet('anticipation', true), skip: null, modal: 0, bonusOpen: false,
  };
  let bet = { per: cfg.betSteps.includes(lsGet('per', 1)) ? lsGet('per', 1) : 1, lines: clamp(lsGet('lines', 10), 1, cfg.maxLines) };
  const total = () => bet.per * bet.lines;
  const fitBet = () => { while (total() > ST.shownBal && (bet.per > cfg.betSteps[0] || bet.lines > 1)) { const i = cfg.betSteps.indexOf(bet.per); if (i > 0) bet.per = cfg.betSteps[i - 1]; else bet.lines--; } };
  fitBet();

  /* ───────── escena ───────── */
  let L = null, M = null, reels = null, fx = null, scale = 1, lastGrid = null, ratio = 1;
  const view = h('div.sl');
  const roomEl = h('div.sl-room');
  const viewport = h('div.sl-viewport');
  const feed = h('div.sl-feed');
  const live = h('div', { class: 'sr-only', role: 'status', 'aria-live': 'polite', style: 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)' });
  const balNum = h('b', fmt(ST.shownBal));
  const muteBtn = h('button.sl-iconbtn', { type: 'button', 'aria-label': 'Sonido', onClick: () => { music.toggleMute?.(); paintMute(); } });
  const paintMute = () => { let m = false; try { m = music.isMuted?.(); } catch { /* */ } muteBtn.innerHTML = M ? M.glyph(m ? 'mute' : 'sound', 20) : ''; };
  const backBtn = h('button.sl-iconbtn', { type: 'button', 'aria-label': 'Volver a Jugar', title: 'Volver', html: glyph('back', 22), onClick: () => { showModeOutro(() => { location.hash = '#/play'; }, { mode: 'slots' }); } });
  const top = h('div.sl-top', backBtn, h('div.sl-title', 'El Oráculo · Tragaperras'), h('div.sl-bal', h('span.coin-ico', { html: coin(22) }), balNum), muteBtn);
  view.append(roomEl, viewport, top, feed, live);
  root.append(view);

  const pickLayout = () => {
    const vw = view.clientWidth, vh = Math.max(1, view.clientHeight - 44);
    if (vw <= 820 || Math.min(vw, vh) <= 460) return mobileLayout(vw, vh);   // diseño propio de móvil: sin escalar la máquina de escritorio
    return vw / vh < 0.95 ? LAYOUTS.tall : LAYOUTS.wide;
  };

  // elementos creados por layout (se rehacen si cambia la orientación)
  let ui = {};
  function build() {
    const wasBusy = ST.busy;
    reels?.destroy(); fx?.destroy();
    viewport.replaceChildren();
    L = pickLayout();
    M = buildMachine(L);
    roomEl.style.backgroundImage = `url("${M.room}")`;
    viewport.append(M.stage);
    // canvas de partículas por encima de todo en el escenario
    const fxEl = h('canvas.sl-fx'); M.stage.append(fxEl); fx = createFx(fxEl, { W: L.W, H: L.H });
    fx.setFloor(L.H - 26);
    M.over2 = h('div.sl-over'); M.stage.append(M.over2);
    M.rays = h('div.sl-rays'); M.stage.insertBefore(M.rays, fxEl);
    M.flash = h('div.sl-flash'); M.stage.append(M.flash);
    M.banner = h('div.sl-banner'); M.stage.append(M.banner);
    controls();
    fitStage();
    reels = createReels({ canvas: M.canvas, over: M.over, cellW: L.cell.w, cellH: L.cell.h, gap: L.cell.gap, symSize: L.cell.sym, imgs: syms, onStop: onReelStop });
    reels.resize(ratio);
    if (lastGrid) reels.setStops(lastStops || [0, 0, 0, 0, 0]); else reels.setStops([3, 11, 19, 7, 25]);
    paintBet(); paintJackpot(); paintMute();
    if (wasBusy) setBusy(true);
    M.lever.addEventListener('pointerdown', leverDown);
    M.lever.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); autoPull(); } });
  }
  let lastStops = null;

  function fitStage() {
    const vw = view.clientWidth, vh = view.clientHeight - 44;
    scale = Math.min(vw / L.W, vh / L.H);
    scale = clamp(scale, 0.2, L.mob ? 1 : 1.7);
    M.stage.style.left = (vw - L.W) / 2 + 'px'; M.stage.style.top = 44 + (vh - L.H) / 2 + 'px';
    M.stage.style.transform = `scale(${scale})`;
    M.stage.style.setProperty('--sc', scale.toFixed(3));   // para ampliar la zona táctil de los botones a 44 px reales (css/slots.css)
    ratio = clamp(scale * (window.devicePixelRatio || 1), 0.6, 2.4);
  }

  /* ───────── controles de la bandeja ───────── */
  function stepper(label, onMinus, onPlus, w = 150) {
    const val = h('b.val', { style: 'font-size:22px;min-width:44px;text-align:center' });
    const minus = h('button.sl-step', { type: 'button', 'aria-label': 'Menos ' + label, onClick: onMinus }, '−');
    const plus = h('button.sl-step', { type: 'button', 'aria-label': 'Más ' + label, onClick: onPlus }, '+');
    const box = h('div.sl-lcd', { style: { position: 'absolute', width: w + 'px' } }, h('span.lab', label), h('div.sl-stepper', { style: 'justify-content:center' }, minus, val, plus));
    return { box, val, minus, plus };
  }
  function controls() {
    const c = L.ctl, tray = M.tray;
    const lines = stepper('Líneas', () => setBet({ lines: bet.lines - 1 }), () => setBet({ lines: bet.lines + 1 }), L.mob ? c.lines.w : L.tall ? 230 : 150);
    const per = stepper('Por línea', () => stepPer(-1), () => stepPer(1), L.mob ? c.per.w : L.tall ? 230 : 150);
    Object.assign(lines.box.style, { left: c.lines.x + 'px', top: c.lines.y + 'px' }); Object.assign(per.box.style, { left: c.per.x + 'px', top: c.per.y + 'px' });
    const tot = h('div.sl-lcd', { style: { position: 'absolute', left: c.total.x + 'px', top: c.total.y + 'px', width: L.mob ? c.total.w + 'px' : L.tall ? '170px' : '100px' } }, h('span.lab', 'Apuesta'), h('b.val'));
    const win = h('div.sl-lcd.win', { style: { position: 'absolute', left: c.win.x + 'px', top: c.win.y + 'px', width: c.win.w + 'px', height: c.win.h + 'px', display: 'flex', flexDirection: 'column', justifyContent: 'center' } }, h('span.lab', { style: 'font-size:11px;letter-spacing:.18em;text-transform:none;font-family:var(--font-body);font-style:italic;min-height:16px' }, 'Haz girar el destino'), h('div.sl-valrow', h('b.val', '0'), h('span.sl-unit', h('span', { html: coin(14) }), 'Óbolos')));
    const bal = c.bal && L.tall ? h('div.sl-lcd', { style: { position: 'absolute', left: c.bal.x + 'px', top: c.bal.y + 'px', width: '230px' } }, h('span.lab', 'Óbolos'), h('b.val', fmt(ST.shownBal))) : null;
    const spin = h('button.sl-spin.ready', { type: 'button', style: { left: c.spin.x + 'px', top: c.spin.y + 'px', ...(L.mob ? { width: c.spin.w + 'px', height: c.spin.h + 'px' } : L.tall ? { width: '180px', height: '186px' } : {}) }, 'aria-label': 'Girar', onClick: () => onSpinPress() },
      h('img', { src: url(buttonSVG('red')), alt: '', draggable: 'false' }), h('span.cap', { style: L.mob ? { top: Math.round(c.spin.h * 0.36) + 'px', fontSize: Math.round(c.spin.w * 0.145) + 'px' } : L.tall ? { top: '56px', fontSize: '22px' } : {} }, 'GIRAR', h('small', 'espacio')));
    tray.append(lines.box, per.box, tot, win, spin);
    if (bal) tray.append(bal);
    // utilidades
    const u = L.util, names = [['pay', 'Pagos', 'pay', 'Tabla de pagos'], ['odds', 'Cifras', 'odds', 'Probabilidades'], ['history', 'Historial', 'history', 'Historial y bestiario'], ['quests', 'Misiones', 'quests', 'Misiones diarias'], ['shield', 'Juego sano', 'shield', 'Juego sano: límites y descansos']];
    const util = h('div.sl-util' + (u.dir === 'col' ? '.col' : ''), { style: { left: u.x + 'px', top: u.y + 'px', ...(u.dir === 'row' ? { width: (u.w || L.cab.w - 20) + 'px', justifyContent: 'space-between' } : {}) } },
      names.map(([g, label, key, ttl]) => h('button.sl-btn', { type: 'button', title: ttl, 'aria-label': ttl, onClick: () => openPanel(key), style: u.dir === 'col' ? 'width:120px;justify-content:flex-start' : u.icons ? 'flex:1;padding:0' : 'flex:1;padding:0 4px;font-size:10px' }, h('span', { html: M.glyph(g, u.icons ? 24 : 18) }), u.icons ? null : label)));
    M.stage.append(util);
    ui = { lines, per, tot, win, bal, spin, util, winVal: win.querySelector('.val'), winLab: win.querySelector('.lab'), totVal: tot.querySelector('.val') };
  }

  function setBet(p) {
    if (ST.busy) return;
    const nb = { ...bet, ...p };
    nb.lines = clamp(nb.lines, 1, cfg.maxLines);
    if (nb.lines * nb.per > ST.shownBal && (p.lines !== undefined && p.lines > bet.lines)) { sfxSafe('slotBet', { k: 0 }); return nudge(ui.lines.plus); }
    bet = nb; lsSet('lines', bet.lines); lsSet('per', bet.per);
    sfxSafe('slotBet', { k: bet.lines }); paintBet();
  }
  function stepPer(d) {
    if (ST.busy) return;
    const i = cfg.betSteps.indexOf(bet.per), ni = clamp(i + d, 0, cfg.betSteps.length - 1);
    if (ni === i) return;
    if (cfg.betSteps[ni] * bet.lines > ST.shownBal && d > 0) { sfxSafe('slotBet', { k: 0 }); return nudge(ui.per.plus); }
    bet.per = cfg.betSteps[ni]; lsSet('per', bet.per); sfxSafe('slotBet', { k: ni }); paintBet();
  }
  const nudge = (el) => { el?.animate?.([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 220 }); };
  function paintBet() {
    if (!ui.lines) return;
    ui.lines.val.textContent = bet.lines; ui.per.val.textContent = bet.per; ui.totVal.textContent = fmt(total());
    ui.lines.minus.disabled = ST.busy || bet.lines <= 1; ui.lines.plus.disabled = ST.busy || bet.lines >= cfg.maxLines;
    const i = cfg.betSteps.indexOf(bet.per);
    ui.per.minus.disabled = ST.busy || i <= 0; ui.per.plus.disabled = ST.busy || i >= cfg.betSteps.length - 1;
    M.tabs.forEach((t, k) => t.classList.toggle('off', k >= bet.lines));
    if (ui.bal) ui.bal.querySelector('.val').textContent = fmt(ST.shownBal);
    balNum.textContent = fmt(ST.shownBal);
  }
  function setBusy(b) {
    ST.busy = b;
    ui.spin.disabled = false;
    ui.spin.classList.toggle('ready', !b);
    M.lever.style.pointerEvents = b ? 'none' : '';
    paintBet();
  }
  const sfxSafe = (n, o) => { try { sfx.play(n, o); } catch { /* sin audio */ } };

  /* ───────── bote ───────── */
  function paintJackpot() { if (M) M.jpNum.textContent = fmt(Math.round(ST.poolShown)); }
  let jpTimer = setInterval(() => {
    if (Math.abs(ST.pool - ST.poolShown) > 0.4) { ST.poolShown += (ST.pool - ST.poolShown) * 0.12 + Math.sign(ST.pool - ST.poolShown) * 0.2; paintJackpot(); }
  }, 70);
  const lastWin = state.jackpot.lastWin;
  const paintWho = (w) => { if (M && w) M.jpWho.textContent = `Último: ${w.username} · ${fmt(w.amount)}`; };
  paintWho(lastWin);
  async function pollJackpot() { try { const j = await A.slotJackpot(); ST.pool = j.pool; if (j.wins?.[0]) paintWho(j.wins[0]); } catch { /* sin red */ } }
  const jpPoll = setInterval(pollJackpot, 25000);
  const addFeed = (html) => { const it = h('div.it', { html }); feed.append(it); while (feed.children.length > 3) feed.firstChild.remove(); later(() => it.remove(), 5600); };
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  offs.push(socket.on?.('jackpot', (m) => { addFeed(`<b>${esc(m.name || m.username)}</b> se ha llevado el Bote de los Amigos: <b>${fmt(m.amount)}</b>`); pollJackpot(); }));
  offs.push(socket.on?.('bigwin', (m) => { addFeed(`<b>${esc(m.name || m.username)}</b> ha ganado <b>${fmt(m.amount)}</b> (${m.mult}×)`); }));

  /* ───────── palanca ───────── */
  let drag = null;
  function leverDown(e) {
    if (ST.busy) return;
    e.preventDefault();
    drag = { y: e.clientY, id: e.pointerId, moved: 0 };
    M.lever.classList.add('drag');
    M.lever.setPointerCapture?.(e.pointerId);
    const mv = (ev) => { if (!drag) return; const d = clamp((ev.clientY - drag.y) / scale, 0, 120); drag.moved = d; setPull(d / 120); };
    const up = () => {
      M.lever.removeEventListener('pointermove', mv); M.lever.removeEventListener('pointerup', up); M.lever.removeEventListener('pointercancel', up);
      const d = drag?.moved || 0; drag = null; M.lever.classList.remove('drag');
      if (d > 56) { setPull(1); later(() => setPull(0), 120); onSpinPress(true); }
      else if (d < 6) autoPull();
      else setPull(0);
    };
    M.lever.addEventListener('pointermove', mv); M.lever.addEventListener('pointerup', up); M.lever.addEventListener('pointercancel', up);
  }
  const setPull = (k) => { M.lever.style.setProperty('--pull', (k * -64).toFixed(1) + 'deg'); M.lever.style.setProperty('--pull-k', k.toFixed(2)); };
  function autoPull() { if (ST.busy) return; M.lever.classList.add('snap'); setPull(1); later(() => { M.lever.classList.remove('snap'); setPull(0); }, 170); onSpinPress(true); }

  /* ───────── tirada ───────── */
  const pt = (n) => `${fmt(n)}`;
  function setMsg(t, dull) { ui.winLab.textContent = t; ui.win.classList.toggle('dull', !!dull); }
  function setWin(n, dull) { ui.winVal.textContent = fmt(n); ui.win.classList.toggle('dull', !!dull); }
  let skipFn = null;
  async function onSpinPress(fromLever) {
    if (ST.busy) { skipFn?.(); return; }
    if (ST.modal > 0 || ST.bonusOpen) return;
    void fromLever;
    await doSpin();
  }

  async function doSpin() {
    const tot = total();
    if (ST.shownBal < tot) { setMsg('No te alcanzan los Óbolos para esa apuesta', true); nudge(ui.spin); fitBet(); paintBet(); return; }
    setBusy(true);
    reels.clearHighlight(); hideBanner(); stopWinFx(); setBulbs('spin');
    setWin(0); setMsg('Girando…');
    ST.shownBal -= tot; ST.wagered += tot; paintBet();
    M.tabs.forEach((t) => t.classList.remove('on'));
    sfxSafe('slotLever'); sfxSafe('slotSpin', { stops: cfg.stopTimes });
    const t0 = reels.now();
    reels.start();
    const nonce = uuid();
    let res;
    try {
      res = await A.slotSpin(bet.per, bet.lines, nonce);
    } catch (e) {
      // el servidor puede haber guardado la tirada (red caída): se reintenta una vez con el mismo nonce (idempotente)
      if (!e.status || e.status >= 500) {
        try { await sleep(700); res = await A.slotSpin(bet.per, bet.lines, nonce); } catch (e2) { e = e2; }
      }
      if (!res) { await abortSpin(e, tot); return; }
    }
    if (dead) return;
    ST.balance = res.balance; ST.pool = res.pool ?? ST.pool;
    lastGrid = res.grid; lastStops = res.stops;
    scheduleStops(res, t0);
  }

  async function abortSpin(e, tot) {
    reels.schedule(lastStops || [0, 0, 0, 0, 0], reels.reels.map((_, i) => reels.now() + 0.9 + i * 0.25));
    ST.shownBal += tot; ST.wagered -= tot;
    if (e?.status === 409 && e.data?.pendingBonus) {
      await sleep(1500);
      return resumeBonus(e.data.pendingBonus);
    }
    const msg = e?.status === 403 ? 'Has llegado a tu límite diario de juego.' : e?.status === 402 ? 'No tienes Óbolos suficientes.' : e?.status === 429 ? 'Despacio: una tirada cada segundo y medio.' : e?.message || 'No se pudo girar.';
    await sleep(1400);
    if (dead) return;
    setMsg(msg, true); setBulbs('idle'); setBusy(false);
    if (e?.status === 403) openPanel('limits');
    if (e?.status === 402) { try { const st = await A.slots(); ST.balance = st.balance; ST.shownBal = st.balance; fitBet(); paintBet(); } catch { /* */ } }
  }

  let resState = null;
  function scheduleStops(res, t0) {
    const now = reels.now();
    const T = cfg.stopTimes;
    const shift = Math.max(0, now + 0.5 - (t0 + T[0]));
    const times = T.map((t) => t0 + t + shift);
    const teaseAts = [0, 0, 0, 0, 0];
    const wheelsIn = (k) => res.wheelCells.filter(([r]) => r < k).length;
    resState = { res, tease: [] };
    if (ST.anticipation && !reducedMotion()) {
      // Anticipación basada SOLO en lo ya visible (las Ruedas de los rodillos anteriores): si hay 2 o más, los siguientes giran
      // despacio con halo y se detienen 1 s después del anterior. Los tiempos no dependen de lo que caiga en ese rodillo.
      for (let k = 3; k < 5; k++) {
        if (wheelsIn(k) >= 2) {
          times[k] = Math.max(times[k], times[k - 1] + 1.0);
          teaseAts[k] = Math.max(reels.now(), times[k - 1] - 0.4);
          resState.tease.push(k);
        }
      }
    }
    resState.times = times;
    reels.schedule(res.stops, times, teaseAts);
    for (const k of resState.tease) {
      later(() => { M.tease[k].classList.add('on'); setBulbs('tease'); sfxSafe('slotAnticipate', { dur: 1.1 }); }, Math.max(0, (teaseAts[k] - reels.now()) * 1000));
    }
  }

  function onReelStop(i) {
    if (!resState || dead) return;
    const res = resState.res;
    const ws = res.wheelCells.filter(([r]) => r === i).length;
    sfxSafe('slotStop', { i, high: ws > 0 });
    M.tease[i]?.classList.remove('on');
    if (!M.tease.some((t) => t.classList.contains('on')) && resState.tease.length) setBulbs('spin');
    const so = res.wheelCells.filter(([r]) => r <= i).length;
    if (ws > 0) { sfxSafe('slotWheel', { n: so }); sparkAtReel(i, 'teal'); shake('s'); }
    else shake('xs');
    if (i === 4) later(() => present(res), 260);
  }
  const reelCenter = (i, k = 1) => {
    const wn = L.win, rb = M.reelsBox;
    return [L.cab.x + wn.x + wn.pad + (wn.w - 2 * wn.pad - rb.w) / 2 + i * (L.cell.w + L.cell.gap) + L.cell.w / 2, L.cab.y + wn.y + wn.pad + (wn.h - 2 * wn.pad - rb.h) / 2 + (k + 0.5) * L.cell.h];
  };
  function sparkAtReel(i, color) { const [x, y] = reelCenter(i); fx.burst(x, y, 16, { color, speed: 260 }); }
  function shake(sz) {
    if (reducedMotion()) return;
    const sc = M.stage.querySelector('.sl-scene'); if (!sc) return;
    const a = { xs: 1.5, s: 3, m: 6, l: 10 }[sz] || 2, n = { xs: 3, s: 5, m: 8, l: 12 }[sz] || 4;
    const kf = Array.from({ length: n + 1 }, (_, k) => ({ transform: `translate(${k === n ? 0 : (Math.random() - 0.5) * 2 * a * (1 - k / n)}px, ${k === n ? 0 : (Math.random() - 0.5) * 2 * a * (1 - k / n)}px)` }));
    sc.animate(kf, { duration: 120 + n * 30, easing: 'linear' });
  }
  function setBulbs(mode) { for (const b of [M.bulbsM, M.bulbsW]) b.className = 'sl-bulbs m-' + mode; }

  /* ───────── presentación del resultado ───────── */
  const LEVEL_TXT = { good: '¡Buen premio!', big: '¡Gran premio!', epic: '¡Premio del Destino!', jackpot: '¡Bote de los Amigos!' };
  function hideBanner() { M.banner.classList.remove('on'); M.banner.className = 'sl-banner'; }
  function stopWinFx() { M.rays.classList.remove('on'); M.jp.classList.remove('hit'); }
  function countTo(el, from, to, ms, onTick) {
    return new Promise((res) => {
      const t0 = performance.now(); let n = 0, raf = 0, finished = false;
      const fin = () => { if (finished) return; finished = true; cancelAnimationFrame(raf); el.textContent = fmt(to); res(); };
      skipFn = fin;
      const f = (t) => {
        if (finished || dead) return res();
        const u = clamp((t - t0) / ms, 0, 1), e = 1 - Math.pow(1 - u, 3);
        const v = Math.round(from + (to - from) * e);
        if (el.textContent !== fmt(v)) { el.textContent = fmt(v); if ((n++ % 3) === 0) onTick?.(n); }
        if (u < 1) raf = requestAnimationFrame(f); else fin();
      };
      raf = requestAnimationFrame(f);
    });
  }

  async function present(res) {
    const lvl = res.celebration, tot = res.bet.total;
    let cx = L.cab.x + L.cab.w / 2, cy = L.cab.y + L.win.y + L.win.h / 2;
    ST.spins++; ST.returned += res.totalWin;
    updateMissions(res.missions);
    if (res.xp?.gained) store.patchUser?.({ xp: undefined }); // la barra de XP se actualiza al refrescar el perfil
    // resalta las líneas ganadoras
    if (res.wins.length || res.wheelCells.length >= 3) {
      reels.highlight({ wins: res.wins, wheelCells: res.wheelCells.length >= 3 ? res.wheelCells : [], grid: res.grid, mode: res.wins.length > 1 ? 'all' : 'cycle', period: 0.95 });
      later(() => { if (res.wins.length > 1 && !dead) reels.highlight({ wins: res.wins, wheelCells: res.wheelCells.length >= 3 ? res.wheelCells : [], grid: res.grid, mode: 'cycle', period: 1.0 }); }, 1400);
      for (const w of res.wins) M.tabs[w.line - 1]?.classList.add('on');
    }
    const jackpot = res.jackpot;
    const lineWin = res.lineWin;
    const dull = lvl === 'none';
    // ── premio de línea (el bote y el bonus tienen su propia ceremonia)
    if (lineWin > 0) {
      const names = res.wins.length === 1 ? `Línea ${res.wins[0].line} · ${res.wins[0].count} × ${NAME[res.wins[0].sym]}` : `${res.wins.length} líneas ganadoras`;
      setMsg(names, dull);
      if (dull) { setWin(lineWin, true); ST.shownBal += lineWin; paintBet(); }
      else await celebrate(lvl === 'jackpot' ? levelOf(lineWin, tot) : lvl, lineWin, cx, cy);
    } else if (!jackpot && res.wheelCells.length < 3) {
      setMsg(S.ORACLE_PHRASES[ST.spins % S.ORACLE_PHRASES.length], true); setWin(0, true);
    }
    // ── bote
    if (jackpot) await jackpotCeremony(jackpot.amount);
    // ── bonus
    if (res.bonus) { await sleep(450); if (dead) return; await runBonus(res.bonus, res.bet); }
    finishSpin();
  }
  const levelOf = (win, tot) => S.celebration(win, tot);

  async function celebrate(lvl, amount, cx, cy) {
    const T = { small: [0.9, 6], good: [1.8, 26], big: [2.8, 90], epic: [4.2, 230] }[lvl] || [1, 6];
    setBulbs(lvl === 'small' || lvl === 'good' ? 'win' : 'big');
    sfxSafe('slotWin', { level: lvl });
    ui.win.classList.add('on');
    const from = ST.shownBal;
    const shownFrom = 0;
    const floorY = L.cab.y + L.cab.h - 30;
    fx.setFloor(floorY);
    const [fxx, fyy] = [L.cab.x + L.cab.w / 2, L.cab.y + L.win.y + L.win.h - 20];
    if (lvl === 'small') fx.fountain(fxx, fyy, T[1], { span: 0.5, power: 0.6, spread: 300 });
    if (lvl === 'good') { fx.fountain(fxx, fyy, T[1], { span: 1.0, power: 0.85 }); fx.burst(cx, cy, 30, { speed: 420 }); }
    if (lvl === 'big' || lvl === 'epic') {
      M.flash.classList.remove('go'); void M.flash.offsetWidth; M.flash.classList.add('go');
      M.rays.classList.add('on'); shake(lvl === 'epic' ? 'l' : 'm');
      fx.fountain(L.cab.x + 160, fyy, T[1] * 0.4, { span: 1.4, power: 1.0, spread: 380 }); fx.fountain(L.cab.x + L.cab.w - 160, fyy, T[1] * 0.4, { span: 1.4, power: 1.0, spread: 380 });
      fx.fountain(fxx, fyy, T[1] * 0.2, { span: 1.2, power: 1.15 });
      fx.stars(lvl === 'epic' ? 70 : 34);
    }
    if (lvl === 'epic') { fx.rain(120, { span: 3.2 }); }
    if (lvl === 'good' || lvl === 'big' || lvl === 'epic') showBanner(lvl, amount, T[0]);
    live.textContent = `Has ganado ${amount} Óbolos`;
    await countTo(ui.winVal, shownFrom, amount, T[0] * 1000, (k) => { sfxSafe('slotTick', { k }); });
    ui.win.classList.remove('on');
    ST.shownBal = from + amount; paintBet();
    await sleep(lvl === 'epic' ? 1400 : lvl === 'big' ? 1000 : 500);
    hideBanner(); M.rays.classList.remove('on');
    setBulbs('idle');
  }
  function showBanner(lvl, amount, dur) {
    const b = M.banner;
    b.className = 'sl-banner lv-' + lvl;
    b.style.setProperty('--dur', (dur + 1.6) + 's');
    b.innerHTML = '';
    b.append(h('span.t', LEVEL_TXT[lvl] || ''), h('span.a', fmt(amount)), h('span.s', `${(amount / total()).toFixed(amount / total() >= 10 ? 0 : 1)}× tu apuesta`));
    void b.offsetWidth; b.classList.add('on');
  }

  async function jackpotCeremony(amount) {
    setBulbs('jackpot'); M.jp.classList.add('hit');
    music.stinger?.('mitica'); sfxSafe('slotWin', { level: 'jackpot' });
    const ov = h('div.sl-bonus.jackpot', { style: { zIndex: 58 } });
    const stg = h('div.bx-stage');
    const jfx = overlayFx(stg, 1000, 760);
    const crest = h('div.bx-wheel', { style: { margin: '-300px 0 0 -300px', width: '600px', height: '600px', opacity: 0, transform: 'scale(.2)', transition: 'transform 1.4s cubic-bezier(.2,.9,.3,1.2), opacity .6s' } }, h('img', { src: url(slotSymbolSVG.raw('world')), alt: '' }));
    const tot = h('div.bx-total', { style: { top: '80%' } },
      h('span.t', { style: 'display:block;font:900 54px var(--font-title);letter-spacing:.12em;color:#fff;text-shadow:0 0 30px #ffd36a,0 4px 0 #5a3a08' }, 'BOTE DE LOS AMIGOS'),
      h('span.a', { style: 'display:block;margin-top:8px;font:900 96px var(--font-title);color:#fff3c4;text-shadow:0 0 40px #ffd36a,0 5px 0 #5a3a08' }, '0'));
    stg.append(crest, tot);
    ov.append(stg);
    document.body.append(ov);
    fitOverlay(ov, stg, 1000, 760);
    requestAnimationFrame(() => ov.classList.add('on'));
    await sleep(60);
    crest.style.opacity = 1; crest.style.transform = 'scale(1)';
    tot.classList.add('on');
    jfx.fountain(200, 700, 90, { span: 3.4, power: 1.2 }); jfx.fountain(800, 700, 90, { span: 3.4, power: 1.2 }); jfx.fountain(500, 720, 140, { span: 4.4, power: 1.3 });
    jfx.rain(220, { span: 5, x0: 20, x1: 980 }); jfx.stars(120);
    M.flash.classList.add('go'); shake('l');
    await sleep(900);
    await countTo(tot.querySelector('.a'), 0, amount, 5200, (k) => sfxSafe('slotTick', { k }));
    const btn = h('button.bx-btn.bx-end', { type: 'button', style: 'bottom:-30px;z-index:7' }, 'Continuar');
    stg.append(btn);
    await new Promise((r) => { btn.addEventListener('click', r); skipFn = r; later(r, 14000); });
    ov.classList.remove('on'); await sleep(500); jfx.destroy(); ov.remove();
    ST.shownBal += amount; paintBet(); M.jp.classList.remove('hit'); setBulbs('idle');
    ST.pool = Math.max(ST.pool - amount, cfg.jackpot.seed); pollJackpot();
  }
  function fitOverlay(ov, stg, w, hgt) {
    const f = () => { const sc = Math.min(window.innerWidth / w, window.innerHeight / hgt, 1.5); stg.style.transform = `scale(${sc})`; };
    f(); window.addEventListener('resize', f);
    const mo = new MutationObserver(() => { if (!ov.isConnected) { window.removeEventListener('resize', f); mo.disconnect(); } });
    mo.observe(document.body, { childList: true });
  }

  /* ───────── Tirada del Destino ───────── */
  async function runBonus(bonus, betInfo) {
    ST.bonusOpen = true;
    const { runBonusScreen } = await import('../slots/bonus.js');
    const r = await runBonusScreen({ bonus, bet: betInfo, symImgs: syms, sfx: sfxSafe, music, onTick: () => {}, api: A, fitOverlay, balanceBefore: ST.shownBal, countTo, fx, jackpotUi: null });
    ST.bonusOpen = false;
    ST.shownBal = r?.balance ?? ST.shownBal; ST.balance = ST.shownBal; ST.returned += r?.total || 0;
    paintBet();
    setBulbs('idle');
  }
  async function resumeBonus(pending) {
    ST.bonusOpen = true;
    try {
      const { runBonusScreen } = await import('../slots/bonus.js');
      const r = await runBonusScreen({ bonus: { bonusId: pending.bonusId, picks: pending.picks, cards: 9 }, bet: { total: pending.total }, revealed: pending.revealed, symImgs: syms, sfx: sfxSafe, music, api: A, fitOverlay, balanceBefore: ST.shownBal, countTo, fx });
      ST.shownBal = r?.balance ?? ST.shownBal; ST.balance = ST.shownBal;
    } finally { ST.bonusOpen = false; }
    finishSpin();
  }

  function finishSpin() {
    store.setBalance?.(ST.balance);
    ST.shownBal = ST.balance;
    skipFn = null;
    fitBet(); paintBet();
    M.tabs.forEach((t) => t.classList.remove('on'));
    setBulbs('idle'); setBusy(false);
    if (!ui.winLab.textContent || ui.winLab.textContent === 'Girando…') setMsg('Haz girar el destino');
    checkRest();
  }
  function updateMissions(ms) { if (ms) ST.missions = ms; }

  /* ───────── descanso ───────── */
  let restShown = false;
  function checkRest() {
    if (restShown || ST.busy || ST.bonusOpen) return;
    if (Date.now() - ST.startedAt < ST.restDue) return;
    restShown = true;
    const mins = Math.round((Date.now() - ST.startedAt) / 60000);
    sfxSafe('slotRest');
    ST.modal++;
    const bx = h('div.sl-rest', { role: 'dialog', 'aria-modal': 'true' }, h('div.box', h('h3', 'Un momento de descanso'), h('p', `Llevas ${mins} minutos en la tragaperras. Es un buen momento para estirarte y beber agua. Los Óbolos son ficticios, pero tu tiempo es real.`),
      h('div.acts', h('button.btn.gold', { type: 'button', onClick: () => { bx.remove(); ST.modal--; ST.startedAt = Date.now(); ST.restDue = 30 * 60000; restShown = false; } }, 'Seguir 30 minutos más'),
        h('button.btn.ghost', { type: 'button', onClick: () => { bx.remove(); ST.modal--; showModeOutro(() => { location.hash = '#/play'; }, { mode: 'slots' }); } }, 'Salir de la máquina'))));
    document.body.append(bx);
  }
  const restTimer = setInterval(checkRest, 20000);

  /* ───────── paneles ───────── */
  async function openPanel(kind) {
    const P = await import('../slots/panels.js');
    ST.modal++;
    ST.bet = bet;
    const ctx = {
      cfg, A, M, syms, state: () => ST, onClose: () => { ST.modal = Math.max(0, ST.modal - 1); },
      onAnticipation: (v) => { ST.anticipation = v; lsSet('anticipation', v); },
      refresh: async () => { try { const s = await A.slots(); ST.missions = s.missions; ST.limits = s.limits; ST.stats = s.stats; } catch { /* sin red */ } },
      claim: async (id) => { const r = await A.slotClaim(id); ST.balance = r.balance; ST.shownBal = r.balance; store.setBalance?.(r.balance); fitBet(); paintBet(); sfxSafe('slotWin', { level: 'small' }); return r; },
    };
    try { await P.openPanel(kind, ctx); } catch (e) { ST.modal = Math.max(0, ST.modal - 1); toastError(e); }
  }

  /* ───────── teclado y paralaje ───────── */
  const onKey = (e) => {
    if (e.target?.closest?.('input, textarea, select')) return;
    if (document.body.classList.contains('modal-open') || ST.modal > 0 || ST.bonusOpen) return;
    if (e.code === 'Space' || e.key === 'Enter') { if (e.target?.closest?.('button, a, [role="button"]')) return; e.preventDefault(); onSpinPress(); }
    else if (e.key === 'ArrowUp') setBet({ lines: bet.lines + 1 });
    else if (e.key === 'ArrowDown') setBet({ lines: bet.lines - 1 });
    else if (e.key === 'ArrowRight') stepPer(1);
    else if (e.key === 'ArrowLeft') stepPer(-1);
  };
  document.addEventListener('keydown', onKey);
  let par = 0;
  const onMove = (e) => {
    if (reducedMotion() || e.pointerType === 'touch' || par) return;
    par = requestAnimationFrame(() => { par = 0; if (!M) return; const x = e.clientX / window.innerWidth - 0.5, y = e.clientY / window.innerHeight - 0.5; M.rig.style.setProperty('--ry', (x * 5).toFixed(2) + 'deg'); M.rig.style.setProperty('--rx', (-y * 2.6).toFixed(2) + 'deg'); });
  };
  view.addEventListener('pointermove', onMove);
  view.addEventListener('pointerdown', (e) => { if (ST.busy && skipFn && !e.target.closest('button, .sl-lever')) skipFn(); });

  /* ───────── arranque ───────── */
  build();
  let rsz = 0, lastKey = L.key;
  const onResize = () => { cancelAnimationFrame(rsz); rsz = requestAnimationFrame(() => { const nl = pickLayout(); if (nl.key !== lastKey && !ST.busy && !ST.bonusOpen) { lastKey = nl.key; build(); } else { fitStage(); reels.resize(ratio); fx.resize(ratio); } }); };
  window.addEventListener('resize', onResize);
  const ro = new ResizeObserver(onResize); ro.observe(view);
  fx.resize(ratio);
  setLeaveGuard(null);
  setBulbs('idle');
  if (state.pendingBonus) later(() => resumeBonus(state.pendingBonus), 1200);
  // la entrada tarda lo justo para que se vea; la música ya ha cambiado a la escena «slots» (sceneForRoute)
  requestAnimationFrame(() => requestAnimationFrame(() => done()));

  return async () => {
    dead = true;
    document.body.classList.remove('slots-on');
    clearInterval(jpTimer); clearInterval(jpPoll); clearInterval(restTimer);
    for (const t of timers) clearTimeout(t);
    offs.forEach((f) => { try { f?.(); } catch { /* */ } });
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize); ro.disconnect();
    reels?.destroy(); fx?.destroy();
    document.querySelectorAll('.sl-bonus, .sl-rest').forEach((n) => n.remove());
    store.setBalance?.(ST.balance);
  };
}
