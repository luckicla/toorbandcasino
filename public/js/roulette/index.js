// «La Rueda del Destino» · mesa de ruleta europea multijugador (online y offline).
//
//   mountRoulette(el, { online, roomId, onExit, confirmExit, socket?, stakes? }) -> { destroy() }
//
// Misma interfaz de mensajes que la mesa de cartas (state, events, chat, room, error) para Node y Supabase; offline usa el motor
// compartido en el navegador. La rueda y la bola siguen shared/roulette-physics.js (determinista: todos ven lo mismo).
import { h, toast, fmt, avatar, openModal, countTo, loading } from '../ui.js';
import { music } from '../audio/music.js';
import { createWheelView } from './wheelview.js';
import { createFelt } from './felt.js';
import { createFx } from './fx.js';
import { chipEl, fmtChip } from './chips.js';
import { rl } from './sound.js';
import { openHelp, openStats } from './panels.js';
import { colorOf, COLOR_ES, parseSpot, validateBets, betName, expandSeries, SERIES_INFO, KIND_NAME, tableConfig, STAKE_UNITS, PAYS, NOMORE_MS } from '../../shared/roulette.js';

const CSS_HREF = new URL('../../css/roulette.css', import.meta.url).href;
const COLORS = ['#e8c56d', '#e0586a', '#5ab0e6', '#7fd896', '#b87ae8', '#f0953f', '#ec7ab0', '#5fd8cc'];
const REACTIONS = [['r1', 'Bien'], ['r2', 'Ouch'], ['r3', 'Vamos'], ['r4', 'GG'], ['r5', 'Suerte']];
const REACT_GLYPH = { r1: '✦', r2: '☠', r3: '♛', r4: '☽', r5: '♣' };

function ensureCss() {
  if ([...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => /\/css\/roulette\.css(\?|$)/.test(l.getAttribute('href') || ''))) return Promise.resolve();
  return new Promise((res) => { const l = h('link', { rel: 'stylesheet', href: CSS_HREF }); l.onload = l.onerror = () => res(); document.head.append(l); setTimeout(res, 2000); });
}

export function mountRoulette(el, opts = {}) {
  const online = !!opts.online;
  let destroyed = false, left = false;
  const cleanups = [];
  const on = (target, ev, fn, o) => { target.addEventListener(ev, fn, o); cleanups.push(() => target.removeEventListener(ev, fn, o)); };

  const root = h('div.rl-root', { dataset: { phase: 'boot', orient: 'land' } }, h('div.rl-boot', loading('Preparando la rueda…')));
  el.textContent = '';
  el.append(root);
  if (!el.style.minHeight && el.clientHeight < 320) el.style.minHeight = 'min(100dvh, 780px)';

  let api = { destroy() { destroyed = true; root.remove(); } };
  ensureCss().then(() => { if (!destroyed) boot(); });
  return { destroy: () => api.destroy() };

  function boot() {
    // ─────────────────────────── estado ───────────────────────────
    let view = null, roomInfo = null, offset = 0, offsets = [];
    let bets = new Map(), undoStack = [], dirtyUntil = 0, sendTimer = 0;
    let selTier = 1, landedHand = -1, lastHand = -1, celebratedHand = -1, shownChips = null, youId = null;
    let lastTickSec = -1, nomoreHand = -1, lastBalance = null, unread = 0, chatOpen = true, ctrl = null, socket = null;
    const meta = new Map();                   // id → { name, avatarUrl, color }
    const colorOfId = (id) => { if (!meta.has(id)) meta.set(id, { color: COLORS[meta.size % COLORS.length] }); return meta.get(id).color; };
    const cfg = () => ({ ...tableConfig(STAKE_UNITS.low), ...(view?.config || {}) });
    const denoms = () => cfg().chips;
    const me = () => view?.players?.find((p) => p.id === (view.you?.id ?? youId)) || null;
    const serverNow = () => Date.now() + offset;

    music.setScene && rl.scene();

    // ─────────────────────────── DOM ───────────────────────────
    const exitBtn = h('button.btn.sm.ghost.rl-exit', { type: 'button', title: 'Levantarte de la mesa', onClick: () => exit() }, '‹ Salir');
    const title = h('div.rl-title', h('b', 'La Rueda del Destino'), h('span.rl-round', online ? 'En línea' : 'Mesa de práctica'));
    const balNum = h('b.rl-bal-n', '—');
    const balance = h('div.rl-balance', { title: 'Tus fichas en la mesa (Óbolos, moneda ficticia)' }, h('span.rl-coin'), balNum, h('small', 'Óbolos'));
    const btnStats = h('button.btn.sm.ghost.rl-btn-nums', { type: 'button', onClick: () => openStats(view?.history || [], cfg()) }, 'Números');
    const btnHelp = h('button.btn.sm.ghost', { type: 'button', 'aria-label': 'Cómo se juega', onClick: () => openHelp(cfg()) }, '?');
    const topTimer = h('span.rl-toptimer', { hidden: true, title: 'Tiempo para apostar' }); // cuenta atrás siempre a la vista en pantallas estrechas
    const top = h('header.rl-top', exitBtn, title, h('div.rl-top-r', topTimer, balance, btnStats, btnHelp)); // el botón de sonido (vela) se acopla aquí por sí solo: audio/ui.js

    const wheelHost = h('div.rl-wheel');
    const banner = h('div.rl-banner', { role: 'status', 'aria-live': 'polite' });
    const timerNum = h('b.rl-timer-n', '');
    const timerBar = h('i.rl-timer-bar');
    const timer = h('div.rl-timer', h('div.rl-timer-t', timerNum, h('small', 's')), h('div.rl-timer-track', timerBar));
    const medal = h('div.rl-medal', { 'aria-live': 'polite' });
    const feed = h('div.rl-feed', { 'aria-live': 'polite' });
    const emotes = h('div.rl-emotes');
    const wheelWrap = h('div.rl-wheelwrap', wheelHost, banner, timer, medal, emotes);
    const historyBar = h('div.rl-history', { 'aria-label': 'Últimos números' });
    const stage = h('section.rl-stage', wheelWrap, historyBar, h('div.rl-feedanchor', feed)); // los premios de la mesa salen BAJO la rueda: no tapan la bola

    const feltHost = h('div.rl-felt-host');
    const hint = h('div.rl-hint', 'Arrastra una ficha al tapete o toca una casilla.');
    const tray = h('div.rl-tray', { role: 'radiogroup', 'aria-label': 'Fichas' });
    const stakeInfo = h('div.rl-stake', h('span', 'Apuesta'), h('b.rl-stake-n', '0'), h('small.rl-stake-max', ''));
    const btn = (label, fn, cls = '', title = '') => h('button.btn.sm' + (cls ? '.' + cls.split(' ').join('.') : ''), { type: 'button', title, onClick: fn }, label);
    const bUndo = btn('Deshacer', () => undo(), 'ghost', 'Z');
    const bClear = btn('Borrar', () => clearBets(), 'ghost', 'C');
    const bRepeat = btn('Repetir', () => repeat(), 'ghost', 'R');
    const bDouble = btn('Doblar', () => doubleBets(), 'ghost', 'D');
    const bSeries = btn('Series', (e) => openSeries(e.currentTarget), 'ghost', 'Vecinos del cero, huérfanos, tercio…');
    const bReady = btn('Listo', () => ready(), 'gold rl-ready', 'Enter');
    const actions = h('div.rl-actions', bUndo, bClear, bRepeat, bDouble, bSeries);
    const controls = h('div.rl-controls', h('div.rl-chiprow', tray, stakeInfo), actions, bReady);
    const tableSec = h('section.rl-table', feltHost, hint, controls);

    const playersBox = h('div.rl-players');
    const chatLog = h('div.rl-chatlog', { role: 'log', 'aria-live': 'polite' });
    const chatInput = h('input.input', { type: 'text', maxlength: '200', placeholder: online ? 'Escribe a la mesa…' : 'Chat de la mesa (solo online)', autocomplete: 'off', disabled: !online });
    const chatForm = h('form.rl-chatform', chatInput, h('button.btn.sm', { type: 'submit', disabled: !online }, 'Enviar'));
    const reactRow = h('div.rl-reacts', REACTIONS.map(([id, name]) => h('button.rl-react', { type: 'button', title: name, 'aria-label': name, onClick: () => sendReact(id) }, REACT_GLYPH[id])));
    const side = h('aside.rl-side', h('div.rl-panel', h('h3.rl-ph', 'En la mesa'), playersBox), h('div.rl-panel.rl-chat', h('h3.rl-ph', 'Chat'), chatLog, reactRow, chatForm));
    const note = h('footer.rl-note', 'Moneda ficticia: los Óbolos no tienen valor real. Cada giro es independiente; la rueda no tiene memoria.');

    root.replaceChildren(top, h('div.rl-main', stage, tableSec, side), note);
    const fxHost = h('div.rl-fxhost'); root.append(fxHost);
    const fx = createFx(fxHost);

    // ─────────────────────────── rueda y tapete ───────────────────────────
    let rollOn = false;
    const wheel = createWheelView(wheelHost, {
      onLaunch: ({ late }) => { if (!late) { rl.launch(); } },
      onClack: (c) => rl.clack(c.power, c.kind),
      onLand: ({ number, late }) => landed(number, late),
      onFrame: (ball) => { const active = !!ball && ball.phase !== 'rest'; if (active) rl.roll(Math.abs(ball.speed)); else if (rollOn) rl.stopRoll(); rollOn = active; },
    });
    const felt = createFelt(feltHost, { denoms: denoms() });
    on(window, 'beforeunload', () => rl.stopRoll());

    // Tres formas: ancha (≥ 960), «corta» (móvil apaisado: rueda y tapete lado a lado sin scroll) y vertical (rueda arriba, tapete girado).
    const ro = new ResizeObserver(() => {
      const w = root.clientWidth, hh = root.clientHeight, short = w >= 600 && w < 960 && hh <= 560, port = w < 760 && !short;
      felt.setOrient(port ? 'port' : 'land'); root.dataset.orient = port ? 'port' : 'land';
      root.classList.toggle('rl-wide', w >= 960); root.classList.toggle('rl-short', short);
    });
    ro.observe(root); cleanups.push(() => ro.disconnect());

    // ─────────────────────────── transporte ───────────────────────────
    const T = {
      bets(list, rdy) { if (online) socket.send(rdy ? { t: 'bets', bets: list, ready: true } : { t: 'bets', bets: list }); else ctrl.act({ type: 'bets', bets: list, ready: rdy === true }); },
      confirm() { if (online) socket.send({ t: 'ready', ready: true }); else ctrl.act({ type: 'confirm' }); },
      chat(text) { if (online) socket.send({ t: 'chat', text }); },
    };

    // ─────────────────────────── apuestas ───────────────────────────
    const betList = (m = bets) => [...m].map(([k, amount]) => ({ ...parseSpot(k), amount }));
    const total = (m = bets) => [...m.values()].reduce((a, b) => a + b, 0);
    const canBet = () => view?.phase === 'betting' && !view.you?.ready;
    const chipValue = () => denoms()[selTier] ?? denoms()[0];
    function check(m) {
      const c = cfg();
      const v = validateBets(betList(m), { ...c, chips: view?.you?.chips ?? Infinity });
      return v.ok ? null : v.error;
    }
    function pushUndo() { undoStack.push(new Map(bets)); if (undoStack.length > 40) undoStack.shift(); }
    function changed({ flush = false } = {}) {
      felt.setMine(bets); paintControls();
      dirtyUntil = Date.now() + 1600;
      clearTimeout(sendTimer);
      sendTimer = setTimeout(() => sendBets(), flush ? 0 : 220);
    }
    function sendBets(rdy = false) {
      clearTimeout(sendTimer);
      if (!view || (!canBet() && !rdy)) return;
      try { T.bets(betList(), rdy); } catch (e) { console.warn(e); }
    }
    function place(spot, value = chipValue(), { sound = true } = {}) {
      if (!canBet()) { toast(view?.you?.ready ? 'Ya has confirmado tus apuestas.' : 'Las apuestas están cerradas.', 'info', 1800); return false; }
      const next = new Map(bets); next.set(spot.key, (next.get(spot.key) || 0) + value);
      const err = check(next);
      if (err) { toast(err, 'err', 2600); rl.error(); shake(spot); return false; }
      pushUndo(); bets = next; changed();
      if (sound) rl.chip({ n: 1 });
      return true;
    }
    function removeOne(spot) {
      if (!canBet() || !bets.has(spot.key)) return;
      const amt = bets.get(spot.key);
      const ds = denoms().filter((d) => d <= Math.min(amt, chipValue())).sort((a, b) => b - a);
      const step = ds[0] ?? denoms()[0];
      pushUndo();
      const next = new Map(bets);
      if (amt - step <= 0) next.delete(spot.key); else next.set(spot.key, amt - step);
      bets = next; changed(); rl.chipOff();
    }
    function undo() { if (!canBet() || !undoStack.length) return; bets = undoStack.pop(); changed(); rl.chipOff(); }
    function clearBets() { if (!canBet() || !bets.size) return; pushUndo(); bets = new Map(); changed({ flush: true }); rl.chipOff(); }
    function repeat() {
      if (!canBet()) return;
      const last = view?.you?.last || [];
      if (!last.length) { toast('Aún no tienes una apuesta anterior que repetir.', 'info', 2000); return; }
      const next = new Map();
      for (const b of last) { const k = keyOf(b); next.set(k, (next.get(k) || 0) + b.amount); }
      const err = check(next);
      if (err) { toast(err, 'err', 2600); rl.error(); return; }
      pushUndo(); bets = next; changed({ flush: true }); rl.chip({ n: 4 });
    }
    function doubleBets() {
      if (!canBet() || !bets.size) return;
      const next = new Map([...bets].map(([k, v]) => [k, v * 2]));
      const err = check(next);
      if (err) { toast(err, 'err', 2600); rl.error(); return; }
      pushUndo(); bets = next; changed({ flush: true }); rl.chip({ n: 3 });
    }
    const keyOf = (b) => { const s = felt.spots.all.find((x) => x.kind === b.kind && sameNums(x.nums, b.nums)); return s ? s.key : b.kind + (b.nums?.length ? ':' + b.nums.join('-') : ''); };
    const sameNums = (a, b) => a.length === b.length && a.every((v, i) => v === [...b].sort((x, y) => x - y)[i]);
    function applySeries(name, extra) {
      if (!canBet()) return;
      const u = chipValue();
      const list = expandSeries(name, u, extra);
      const next = new Map(bets);
      for (const b of list) { const k = keyOf(b); next.set(k, (next.get(k) || 0) + b.amount); }
      const err = check(next);
      if (err) { toast(err, 'err', 2800); rl.error(); return; }
      pushUndo(); bets = next; changed({ flush: true }); rl.chip({ n: 5 });
    }
    function openSeries(anchor) {
      const last = view?.history?.[0];
      const n = Number.isInteger(last) && landedHand === view.handNo - 0 ? last : (view?.history?.[view.phase === 'betting' ? 0 : 1] ?? 0);
      const mk = (name, extra) => h('button.rl-series-i', { type: 'button', onClick: () => { applySeries(name, extra); pop.remove(); } }, h('b', name === 'neighbors' ? `Vecinos del ${extra.n}` : SERIES_INFO[name].name), h('small', `${SERIES_INFO[name].chips} fichas · ${SERIES_INFO[name].desc}`));
      const pop = h('div.rl-pop', { role: 'menu' }, mk('voisins'), mk('orphans'), mk('tiers'), mk('neighbors', { n }), h('small.rl-pop-note', `Cada ficha vale ${fmt(chipValue())} Óbolos. Cada apuesta paga con la misma ventaja de la casa.`));
      document.body.append(pop);
      const r = anchor.getBoundingClientRect();
      pop.style.left = Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.left)) + 'px';
      pop.style.top = Math.max(8, r.top - pop.offsetHeight - 8) + 'px';
      const off = (e) => { if (!pop.contains(e.target)) { pop.remove(); window.removeEventListener('pointerdown', off, true); } };
      setTimeout(() => window.addEventListener('pointerdown', off, true), 0);
      cleanups.push(() => pop.remove());
    }
    function ready() {
      if (!view || !canBet()) return;
      clearTimeout(sendTimer);
      if (bets.size) sendBets(true); else T.confirm();
      rl.pick();
    }
    function shake(spot) { const e = felt.markEl(spot.key) || feltHost; e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); }

    // ─────────────────────────── fichas y arrastre ───────────────────────────
    function paintTray() {
      const ds = denoms();
      tray.replaceChildren(...ds.map((v, tier) => {
        const b = h('button.rl-tray-chip', { type: 'button', role: 'radio', 'aria-checked': String(tier === selTier), 'aria-label': `Ficha de ${v}`, dataset: { tier } }, chipEl(v, tier));
        b.addEventListener('pointerdown', (e) => startDrag(e, tier, b));
        b.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); select(tier); } });
        return b;
      }));
      paintSel();
    }
    function select(tier) { selTier = tier; paintSel(); rl.pick(); }
    function paintSel() { [...tray.children].forEach((b, i) => { b.classList.toggle('sel', i === selTier); b.setAttribute('aria-checked', String(i === selTier)); }); }
    function startDrag(ev, tier, srcEl) {
      if (ev.button > 0) return;
      ev.preventDefault();
      selTier = tier; paintSel();
      const sx = ev.clientX, sy = ev.clientY, touch = ev.pointerType === 'touch', lift = touch ? 52 : 0;
      let ghost = null, dragging = false;
      const value = denoms()[tier];
      const move = (e) => {
        if (!dragging && Math.hypot(e.clientX - sx, e.clientY - sy) > 6) {
          if (!canBet()) return;
          dragging = true; ghost = chipEl(value, tier, { cls: 'ghost' }); document.body.append(ghost); srcEl.classList.add('lifted'); rl.pick();
        }
        if (!dragging) return;
        ghost.style.transform = `translate3d(${e.clientX}px, ${e.clientY - lift}px, 0) translate(-50%, -50%) scale(1.12) rotate(${Math.max(-12, Math.min(12, (e.clientX - sx) / 18))}deg)`;
        const sp = felt.spotAtClient(e.clientX, e.clientY - lift);
        felt.hover(sp); setHint(sp);
      };
      const up = (e) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        srcEl.classList.remove('lifted');
        if (dragging) {
          const sp = e.type === 'pointercancel' ? null : felt.spotAtClient(e.clientX, e.clientY - lift);
          felt.hover(null); setHint(null);
          if (sp && place(sp, value)) ghost.remove();
          else if (ghost) { ghost.classList.add('back'); ghost.style.transform = `translate3d(${srcEl.getBoundingClientRect().left + 24}px, ${srcEl.getBoundingClientRect().top + 24}px, 0) translate(-50%, -50%)`; setTimeout(() => ghost.remove(), 260); }
        } else rl.pick();
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    }
    function setHint(s) { hint.textContent = s ? felt.describe(s) : (canBet() ? 'Arrastra una ficha al tapete o toca una casilla.' : ''); }

    // toque / clic en el tapete
    let press = null;
    on(feltHost, 'pointerdown', (e) => {
      if (e.target.closest('.rl-tray-chip')) return;
      const sp = felt.spotAtClient(e.clientX, e.clientY);
      if (!sp) return;
      if (e.button === 2) return;
      press = { sp, x: e.clientX, y: e.clientY, t: Date.now(), touch: e.pointerType === 'touch', long: false, id: e.pointerId };
      felt.hover(sp); setHint(sp);
      if (press.touch) press.timer = setTimeout(() => { if (press) { press.long = true; removeOne(press.sp); navigator.vibrate?.(12); } }, 520);
    });
    on(feltHost, 'pointermove', (e) => {
      const sp = felt.spotAtClient(e.clientX, e.clientY);
      if (press && press.touch) { press.sp = sp || press.sp; if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 14) clearTimeout(press.timer); }
      felt.hover(sp); setHint(sp);
    });
    on(feltHost, 'pointerleave', () => { if (!press) { felt.hover(null); setHint(null); } });
    on(window, 'pointerup', (e) => {
      if (!press) return;
      const p = press; press = null; clearTimeout(p.timer);
      if (p.long) { felt.hover(null); return; }
      const sp = felt.spotAtClient(e.clientX, e.clientY) || p.sp;
      if (sp && e.button === 0) fly(sp);
      if (p.touch) setTimeout(() => felt.hover(null), 350);
    });
    on(window, 'pointercancel', () => { if (press) { clearTimeout(press.timer); press = null; felt.hover(null); } });
    on(feltHost, 'contextmenu', (e) => { e.preventDefault(); const sp = felt.spotAtClient(e.clientX, e.clientY); if (sp) removeOne(sp); });
    /** La ficha seleccionada vuela de la bandeja a la casilla y se apuesta al llegar. */
    function fly(spot) {
      if (!canBet()) { place(spot); return; }
      const src = tray.children[selTier]; const to = felt.centerClient(spot);
      if (!src || matchMedia('(prefers-reduced-motion: reduce)').matches) { place(spot); return; }
      const r = src.getBoundingClientRect();
      const g = chipEl(chipValue(), selTier, { cls: 'ghost flying' });
      document.body.append(g);
      const a = g.animate([
        { transform: `translate3d(${r.left + r.width / 2}px, ${r.top + r.height / 2}px, 0) translate(-50%, -50%) scale(1)` },
        { transform: `translate3d(${(r.left + to.x) / 2 + r.width / 2 * 0.2}px, ${Math.min(r.top, to.y) - 60}px, 0) translate(-50%, -50%) scale(1.18)`, offset: 0.55 },
        { transform: `translate3d(${to.x}px, ${to.y}px, 0) translate(-50%, -50%) scale(.92)` },
      ], { duration: 240, easing: 'cubic-bezier(.3,.7,.3,1)' });
      a.onfinish = () => { g.remove(); place(spot); };
      a.oncancel = () => g.remove();
    }

    // teclado
    on(document, 'keydown', (e) => {
      if (e.target.closest?.('input, textarea, [contenteditable]') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[1-4]$/.test(e.key)) { select(Number(e.key) - 1); return; }
      const k = e.key.toLowerCase();
      if (k === 'z') undo(); else if (k === 'c') clearBets(); else if (k === 'r') repeat(); else if (k === 'd') doubleBets();
      else if (k === 'enter') { if (!e.target.closest?.('button')) ready(); }
    });

    // ─────────────────────────── vista ───────────────────────────
    function noteOffset(v) {
      if (!Number.isFinite(v.serverNow)) return;
      offsets.push(v.serverNow - Date.now()); if (offsets.length > 12) offsets.shift();
      offset = Math.max(...offsets);       // la menor latencia observada
      wheel.setOffset(offset);
    }
    function onView(v) {
      if (destroyed || !v || v.mode !== 'roulette') return;
      const prev = view; view = v; youId = v.you?.id ?? youId;
      noteOffset(v);
      for (const p of v.players) { colorOfId(p.id); const m = meta.get(p.id); m.name = p.name; if (p.avatarUrl) m.avatarUrl = p.avatarUrl; }
      const first = !prev;
      if (first || prev.config?.chips?.join() !== v.config?.chips?.join()) { paintTray(); felt.setDenoms(denoms()); }
      const newRound = v.handNo !== lastHand;
      if (newRound) {
        lastHand = v.handNo; lastTickSec = -1;
        if (v.phase === 'betting') { bets = new Map(); undoStack = []; felt.setResult(null); medal.className = 'rl-medal'; medal.replaceChildren(); felt.setMine(bets); }
      }
      // sincronizar con lo que dice el servidor cuando yo no he tocado nada recientemente (reconexión, otra pestaña)
      if (v.you && (v.phase !== 'betting' || Date.now() > dirtyUntil)) {
        const srv = new Map(v.you.bets.map((b) => [keyOf(b), b.amount]));
        if (!sameMap(srv, bets)) { bets = srv; felt.setMine(bets); }
      }
      if (v.phase === 'spin' || v.phase === 'payout') {
        if (v.spin) { wheel.setSpin(v.spin, offset); wheel.setParked(null); }
      } else if (v.phase === 'betting') { /* la bola descansa donde cayó */ }
      if (v.history?.length && (!wheel.plan)) wheel.setParked(v.history[v.phase === 'spin' && landedHand !== v.handNo ? 1 : 0] ?? null);
      // si llegamos con el giro ya terminado (otra pestaña, reconexión) el resultado se muestra sin celebraciones
      if (first && v.phase === 'payout' && v.spin && Number.isInteger(v.number)) { landedHand = v.handNo; celebratedHand = v.handNo; }
      paintAll();
    }
    const sameMap = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);

    function shownChipsOf(p) {
      if (landedHand !== view.handNo && p.result && (view.phase === 'spin' || view.phase === 'payout')) return p.chips - p.result.payout + p.result.stake;   // la bola aún no ha caído
      return p.chips;
    }
    const resultVisible = () => view && landedHand === view.handNo && (view.phase === 'spin' || view.phase === 'payout');

    function paintAll() {
      if (!view) return;
      root.dataset.phase = view.phase;
      root.classList.toggle('rl-locked', !canBet());
      paintBalance(); paintPlayers(); paintHistory(); paintControls(); paintFelt(); paintBanner();
    }
    function paintBalance() {
      const m = me(); if (!m) return;
      const v = Math.max(0, shownChipsOf(m));
      if (lastBalance !== v) { if (lastBalance == null) balNum.textContent = fmt(v); else countTo(balNum, v, 900); lastBalance = v; }
    }
    function paintControls() {
      const c = cfg(), t = total(), can = canBet();
      root.classList.toggle('rl-closed', !can);
      bUndo.disabled = !can || !undoStack.length; bClear.disabled = !can || !bets.size;
      bRepeat.disabled = !can || !(view?.you?.last?.length); bDouble.disabled = !can || !bets.size; bSeries.disabled = !can;
      bReady.disabled = !can;
      bReady.textContent = view?.you?.ready ? 'Esperando…' : (bets.size ? 'Listo' : 'Pasar');
      bReady.title = bets.size ? 'Confirmar apuestas (Enter)' : 'Pasar esta ronda sin apostar (Enter)';
      stakeInfo.querySelector('.rl-stake-n').textContent = fmt(t);
      stakeInfo.querySelector('.rl-stake-max').textContent = `/ ${fmt(c.maxTotal)}`;
      tray.classList.toggle('off', !can);
      setHint(null);
    }
    function paintFelt() {
      // mis apuestas: las locales mientras apuesto; las del servidor después
      const others = [];
      for (const p of view.players) {
        if (p.id === view.you?.id) continue;
        if (!p.bets?.length) continue;
        others.push({ id: p.id, name: p.name, color: colorOfId(p.id), bets: new Map(p.bets.map((b) => [keyOf(b), b.amount])) });
      }
      felt.setOthers(others);
      if (resultVisible() && Number.isInteger(view.number)) {
        const won = new Set((me()?.result?.wins || []).map((w) => keyOf(w)));
        felt.setResult(view.number, won);
      }
      felt.setMine(bets);
    }
    function paintPlayers() {
      const rows = view.players.map((p) => {
        const isMe = p.id === view.you?.id;
        const mt = meta.get(p.id) || {};
        const res = resultVisible() && p.result ? p.result : null;
        const chips = shownChipsOf(p);
        const stake = isMe ? total() || p.bet : p.bet;
        return h('div.rl-prow' + (isMe ? '.me' : '') + (res && res.net > 0 ? '.won' : ''), { style: { '--pc': colorOfId(p.id) }, dataset: { id: p.id } },
          avatar({ displayName: p.name, avatarUrl: p.avatarUrl || mt.avatarUrl }, 30),
          h('div.rl-pname', h('b', p.name + (isMe ? ' (tú)' : '')), h('small', stake > 0 ? `Apuesta ${fmt(stake)}` : (p.ready ? 'Pasa' : 'Sin apuesta'))),
          h('div.rl-pchips', h('b', fmt(Math.max(0, chips))), res && res.stake > 0 ? h('small.' + (res.net > 0 ? 'up' : res.net < 0 ? 'down' : ''), (res.net > 0 ? '+' : '') + fmt(res.net)) : (p.ready && view.phase === 'betting' ? h('small.ok', '✓ Listo') : null)));
      });
      playersBox.replaceChildren(...rows);
      root.dataset.players = String(view.players.length);
    }
    function paintHistory() {
      const hist = (view.phase === 'spin' && landedHand !== view.handNo) ? (view.history || []).slice(1) : (view.history || []);
      const sig = hist.slice(0, 20).join(',');
      if (historyBar.dataset.sig === sig) return;
      historyBar.dataset.sig = sig;
      historyBar.replaceChildren(h('span.rl-hist-l', 'Últimos'), ...hist.slice(0, 18).map((n, i) => h('span.rl-hn.' + colorOf(n) + (i === 0 ? '.first' : ''), { title: `${n} · ${COLOR_ES[colorOf(n)]}` }, String(n))));
      if (!hist.length) historyBar.append(h('span.rl-hist-e', 'Aún no ha girado la rueda.'));
    }

    // ─────────────────────────── banner, cuenta atrás y resultado ───────────────────────────
    let lastBanner = '';
    function setBanner(text, kind) {
      const sig = kind + '|' + text;
      if (sig === lastBanner) return;
      lastBanner = sig; banner.dataset.kind = kind; banner.textContent = text;
      banner.classList.remove('pop'); void banner.offsetWidth; banner.classList.add('pop');
    }
    function paintBanner() {
      if (!view) return;
      const now = serverNow();
      if (view.phase === 'betting') {
        const rem = Math.max(0, (view.until ?? now) - now);
        if (rem <= 0) setBanner('NO VA MÁS', 'nomore'); else setBanner(view.you?.ready ? 'Apuestas confirmadas · esperando a la mesa' : 'Hagan sus apuestas', 'betting');
        const sec = Math.ceil(rem / 1000);
        timerNum.textContent = String(sec);
        timerBar.style.transform = `scaleX(${Math.max(0, Math.min(1, rem / (cfg().bettingMs || 25000)))})`;
        timer.classList.toggle('low', sec <= 5 && rem > 0);
        timer.hidden = false;
        topTimer.hidden = rem <= 0; topTimer.textContent = sec + ' s'; topTimer.classList.toggle('low', sec <= 5 && rem > 0);
        if (sec !== lastTickSec) { if (sec <= 5 && sec > 0 && canBet()) rl.tick(sec <= 1); lastTickSec = sec; }
      } else if (view.phase === 'spin') {
        timer.hidden = true; topTimer.hidden = true;
        const t = now - (view.spin?.startedAt ?? now);
        if (landedHand === view.handNo) setBanner('Ronda ' + view.handNo, 'result');
        else if (t < NOMORE_MS) { setBanner('NO VA MÁS', 'nomore'); if (nomoreHand !== view.handNo && t >= 0) { nomoreHand = view.handNo; rl.nomore(); } }
        else setBanner('La bola gira…', 'spin');
      } else if (view.phase === 'payout') {
        timer.hidden = true; topTimer.hidden = true;
        if (view.skipped) setBanner('Nadie ha apostado: se salta la ronda', 'idle');
        else setBanner('Pagos de la ronda ' + view.handNo, 'result');
      } else { timer.hidden = true; topTimer.hidden = true; setBanner('Esperando jugadores…', 'idle'); }
    }
    const bannerTimer = setInterval(() => { if (!destroyed) paintBanner(); }, 200);
    cleanups.push(() => clearInterval(bannerTimer));

    // ─────────────────────────── caída de la bola ───────────────────────────
    function landed(number, late) {
      if (destroyed || !view) return;
      rl.stopRoll(); rollOn = false;
      landedHand = view.handNo;
      if (!late) rl.land();
      // medalla del resultado
      const col = colorOf(number);
      const props = number === 0 ? ['Cero'] : [COLOR_ES[col][0].toUpperCase() + COLOR_ES[col].slice(1), number % 2 ? 'impar' : 'par', number <= 18 ? 'falta' : 'pasa'];
      medal.className = `rl-medal show ${col}`;
      medal.replaceChildren(h('b', String(number)), h('small', props.join(' · ')));
      felt.setResult(number, new Set((me()?.result?.wins || []).map((w) => keyOf(w))));
      paintAll();
      setTimeout(() => felt.sweepLosers(), 1400);
      if (late || celebratedHand === view.handNo) return;
      celebratedHand = view.handNo;
      celebrate();
    }
    function celebrate() {
      const base = cfg().base || 10;
      const winners = view.players.filter((p) => p.result && p.result.net > 0).sort((a, b) => b.result.net - a.result.net);
      const mine = me()?.result;
      const wr = wheelWrap.getBoundingClientRect();
      const ox = wr.left + wr.width / 2, oy = wr.top + wr.height * 0.42;
      for (const p of winners.slice(0, 4)) {
        const isMe = p.id === view.you?.id;
        const straight = p.result.wins.some((w) => w.kind === 'straight');
        const level = straight || p.result.net >= 20 * base ? 3 : p.result.net >= 6 * base ? 2 : 1;
        const line = h('div.rl-feed-i.win' + (isMe ? '.me' : '') + '.l' + level, { style: { '--pc': colorOfId(p.id) } }, h('b', isMe ? 'Ganas' : p.name + ' gana'), h('span', '+' + fmt(p.result.net)), h('small', 'Óbolos'));
        feed.append(line); setTimeout(() => line.classList.add('out'), 4200); setTimeout(() => line.remove(), 4800);
        // celebraciones visibles para toda la mesa: cada ganador lanza su lluvia; la tuya es la mayor
        setTimeout(() => fx.celebrate(isMe ? level : Math.min(level, 2), ox + (Math.random() - 0.5) * wr.width * 0.4, oy), 120 * winners.indexOf(p));
        if (isMe) { rl.win(level); if (level >= 3) { root.classList.add('rl-flash'); setTimeout(() => root.classList.remove('rl-flash'), 1600); medal.classList.add('big'); } }
        else if (!mine || mine.net <= 0) rl.win(1);
      }
      if (mine && mine.stake > 0 && mine.net <= 0) {
        if (mine.payout > 0) toast(`Recuperas ${fmt(mine.payout)} de ${fmt(mine.stake)} Óbolos.`, 'info', 2600);
        rl.lose();
      }
    }

    // ─────────────────────────── chat y reacciones ───────────────────────────
    function addChat(m) {
      const text = String(m.text ?? '');
      const rx = /^:(r[1-5]):$/.exec(text);
      if (rx) { floatEmote(m.from, rx[1]); return; }
      const mine = m.from && m.from === me()?.name;
      chatLog.append(h('div.rl-msg' + (mine ? '.me' : ''), h('b', (m.from || 'Mesa') + ' '), h('span', text)));
      while (chatLog.children.length > 80) chatLog.firstChild.remove();
      chatLog.scrollTop = chatLog.scrollHeight;
      if (!mine) rl.msg();
    }
    function sysChat(text) { chatLog.append(h('div.rl-msg.sys', text)); chatLog.scrollTop = chatLog.scrollHeight; }
    function floatEmote(from, id) {
      const e = h('div.rl-emote', { style: { left: 12 + Math.random() * 76 + '%' } }, h('i', REACT_GLYPH[id]), h('small', from || ''));
      emotes.append(e); rl.react(); setTimeout(() => e.remove(), 2400);
    }
    function sendReact(id) {
      if (online) { T.chat(`:${id}:`); } else floatEmote('Tú', id);
    }
    on(chatForm, 'submit', (e) => { e.preventDefault(); const t = chatInput.value.trim(); if (!t) return; T.chat(t); chatInput.value = ''; });

    // ─────────────────────────── salir ───────────────────────────
    async function exit() {
      if (left) return;
      if (opts.confirmExit) { let ok = false; try { ok = await opts.confirmExit(); } catch { ok = false; } if (!ok || destroyed) return; }
      leave(); try { opts.onExit?.(); } catch { /* */ }
    }
    function leave() { if (left) return; left = true; if (online && socket) { try { socket.send({ t: 'leave' }); } catch { /* */ } } }
    on(document, 'visibilitychange', () => { if (document.hidden) rl.stopRoll(); });

    // ─────────────────────────── arranque ───────────────────────────
    (async () => {
      paintTray(); setBanner('Preparando la rueda…', 'idle');
      try {
        if (online) {
          socket = opts.socket || (await import('../socket.js')).socket;
          if (destroyed) return;
          const off = (t, fn) => { const o = socket.on(t, fn); if (typeof o === 'function') cleanups.push(o); };
          off('state', (m) => onView(m && m.view ? m.view : m));
          off('events', (m) => { for (const e of (m && m.events) || []) if (e.type === 'info' && e.text) sysChat(e.text); });
          off('chat', (m) => addChat(m));
          off('room', (m) => { roomInfo = m.room || m; for (const p of roomInfo?.players || []) { const x = meta.get(String(p.id)) || {}; meta.set(String(p.id), { ...x, color: x.color || COLORS[meta.size % COLORS.length], name: p.displayName || p.username, avatarUrl: p.avatarUrl || x.avatarUrl }); } if (view) paintPlayers(); });
          off('error', (m) => { toast((m && (m.error || m.message)) || 'Error de la mesa', 'err', 3000); rl.error(); if (view) { dirtyUntil = 0; } });
          socket.send({ t: 'join', roomId: opts.roomId });
        } else {
          const engine = await import('../../shared/engine/roulette.js');
          if (destroyed) return;
          let user = null;
          try { user = (await import('../store.js')).store.user; } catch { /* */ }
          const { createRouletteOffline } = await import('./offline.js');
          ctrl = createRouletteOffline({ engine, stakes: opts.stakes || 'low', youName: user?.displayName || user?.username || 'Tú', youAvatar: user?.avatarUrl || null,
            onView: onView, onEvents: (evs) => { for (const e of evs) if (e.type === 'info' && e.text) sysChat(e.text); } });
          sysChat('Mesa de práctica con fichas de mentira. Tu saldo no cambia.');
          ctrl.start();
        }
      } catch (e) { console.error(e); toast(String(e?.message || e), 'err', 4000); }
    })();

    api = {
      destroy() {
        if (destroyed) return;
        destroyed = true; leave(); rl.stopRoll();
        clearTimeout(sendTimer);
        for (const c of cleanups.splice(0)) { try { c(); } catch { /* */ } }
        ctrl?.destroy(); wheel.destroy(); felt.destroy(); fx.destroy();
        document.querySelectorAll('.rl-pop, .chip.ghost').forEach((n) => n.remove());
        root.remove();
      },
    };
  }
}
export default mountRoulette;
