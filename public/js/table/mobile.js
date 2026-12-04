// Toorband Casino · mesa · capa táctil / móvil (Android vertical y horizontal).
//
// mountMobile(table) se llama desde TableBase.build(). No toca el motor ni la lógica de la mesa:
//   · clasifica la ventana → clases `mob`, `mob-port` | `mob-land` en .tbl y `table.mobVariant` (layout.js + base.js.relayout);
//   · La Tirada: abanico compacto que se despliega al tocar;
//   · «Subir» como bandeja (slider táctil con − / +, ½ bote / bote / all-in);
//   · crónica/chat y hoja de invocación como bottom sheets con asa (arrastrar o tocar fuera para cerrar);
//   · elegir objetivo tocando un asiento (aviso en texto táctil + botón Cancelar);
//   · vibración corta en tu turno y al ganar; pantalla encendida con la Wake Lock API.
// Los estilos viven en css/mobile-table.css (todo bajo .tbl.mob / .tbl.mob-port / .tbl.mob-land).
import { h } from './kit.js';

const vib = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch { /* sin permiso o sin motor */ } };

export function classify(w, hh) {
  if (w <= 820 && hh >= w * 0.9) return 'port';   // móvil / tablet pequeña en vertical
  if (hh <= 560 && w > hh) return 'land';         // móvil en horizontal
  return '';
}

/** Arrastrar un asa hacia abajo cierra la hoja. */
function swipeClose(grab, sheet, close) {
  let y0 = null, dy = 0;
  grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; dy = 0; grab.setPointerCapture?.(e.pointerId); sheet.style.transition = 'none'; });
  grab.addEventListener('pointermove', (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); sheet.style.transform = `translateY(${dy}px)`; });
  const end = () => {
    if (y0 == null) return;
    y0 = null; sheet.style.transition = ''; sheet.style.transform = '';
    if (dy > 70) close();
  };
  grab.addEventListener('pointerup', end);
  grab.addEventListener('pointercancel', end);
  grab.addEventListener('click', () => { if (dy < 6) close(); });
}

export function mountMobile(t) {
  const root = t.root;
  let destroyed = false;

  /* ---------------------------------------------- variante de pantalla */
  const apply = () => {
    if (destroyed) return;
    const v = classify(innerWidth, innerHeight);
    if (v === (t.mobVariant || '')) return;
    t.mobVariant = v;
    root.classList.toggle('mob', !!v);
    root.classList.toggle('mob-port', v === 'port');
    root.classList.toggle('mob-land', v === 'land');
    if (!v) { setTirada(false); setRaise(false); }
    t.relayout();
  };
  const touch = matchMedia('(hover: none)').matches || matchMedia('(pointer: coarse)').matches;
  root.classList.toggle('touch', touch);
  t.listen(window, 'resize', apply);
  t.listen(window, 'orientationchange', () => setTimeout(apply, 120));
  document.body.classList.add('in-table');

  /* ------------------------------------------------------- La Tirada */
  const tirada = t.tirada.el;
  const scrim = h('div', { class: 'm-scrim', hidden: true });
  const setTirada = (on) => {
    on = !!on && !!t.mobVariant && !tirada.classList.contains('empty');
    root.classList.toggle('fan-open', on);
    scrim.hidden = !on;
    tirada.setAttribute('aria-expanded', String(on));
  };
  tirada.setAttribute('aria-expanded', 'false');
  // el primer toque despliega el abanico; con el abanico abierto el toque llega a la carta (invocar)
  tirada.addEventListener('click', (e) => {
    if (!t.mobVariant) return;
    if (!root.classList.contains('fan-open')) { e.stopPropagation(); e.preventDefault(); if (!tirada.classList.contains('empty')) { setRaise(false); setTirada(true); vib(8); } }
    else if (!e.target.closest('.fc')) setTirada(false);
  }, true);
  const label = t.tirada.label;
  label.addEventListener('click', (e) => { if (t.mobVariant && root.classList.contains('fan-open')) { e.stopPropagation(); setTirada(false); } }, true);
  const chev = h('i', { class: 'tir-chev', 'aria-hidden': 'true' });
  label.append(chev);

  const tu = t.tirada.update.bind(t.tirada);
  t.tirada.update = (you) => { tu(you); tirada.style.setProperty('--n3', String(Math.max(3, (you?.arcana || []).length))); if (!(you?.arcana || []).length) setTirada(false); };

  /* ---------------------------------------------- Subir: bandeja */
  let trig = null;
  const setRaise = (on) => {
    on = !!on && !!t.mobVariant && !!t.raiseGrp;
    root.classList.toggle('raise-open', on);
    trig?.setAttribute('aria-expanded', String(on));
    syncTrig();
  };
  const stepper = (get, set, step) => {
    const mk = (txt, dir, lbl) => h('button', { class: 'm-step', type: 'button', 'aria-label': lbl, onclick: () => set(get() + dir * step()) }, txt);
    return [mk('−', -1, 'Menos'), mk('+', 1, 'Más')];
  };
  const syncTrig = () => {
    if (!trig) return;
    trig.disabled = t.bRaise.disabled;
    const open = root.classList.contains('raise-open');
    trigTxt.textContent = open ? String(t.bRaise.firstChild?.textContent || 'Subir').trim() : 'Subir';
  };
  let trigTxt = null;
  if (t.raiseGrp && t.mode === 'holdem') {
    trigTxt = h('span', {}, 'Subir');
    trig = h('button', { class: 'btn big primary m-raise-trig', type: 'button', 'aria-expanded': 'false' }, trigTxt, h('i', { class: 'm-caret' }));
    // cerrado: abre la bandeja; abierto: confirma la subida
    trig.onclick = () => {
      if (trig.disabled) return;
      if (root.classList.contains('raise-open')) { t.submitRaise(); setRaise(false); }
      else { setTirada(false); setRaise(true); }
    };
    t.row.append(trig);
    const sl = t.raiseGrp.querySelector('.tbl-sl');
    const [mi, pl] = stepper(() => t.raise, (v) => t.setRaise(v), () => t.step());
    sl.insertBefore(mi, t.slider); sl.append(pl);
    t.bAll.addEventListener('click', () => setRaise(false));
    const sr = t.setRaise.bind(t);
    t.setRaise = (v) => { sr(v); syncTrig(); };
    const rc = t.renderControls.bind(t);
    t.renderControls = (v) => { rc(v); if (t.bRaise.disabled) setRaise(false); syncTrig(); };
  } else if (t.betGrp && t.mode === 'blackjack') {
    const sl = t.betGrp.querySelector('.tbl-sl');
    const [mi, pl] = stepper(() => t.bet, (v) => t.setBet(v), () => Math.max(1, Math.round(t.rng.min / 2)));
    sl.insertBefore(mi, t.slider); sl.append(pl);
  }

  /* ------------------------------------------- bottom sheets + asas */
  const sideEl = t.sideHost;
  const sideGrab = h('div', { class: 'm-grab', role: 'button', 'aria-label': 'Cerrar' }, h('i'));
  sideEl.insertBefore(sideGrab, sideEl.firstChild);
  swipeClose(sideGrab, sideEl, () => t.toggleSide(false));
  const sideBack = h('div', { class: 'm-side-back', hidden: true });
  sideBack.addEventListener('click', () => t.toggleSide(false));
  root.append(sideBack);
  const ts = t.toggleSide.bind(t);
  t.toggleSide = (force) => { ts(force); sideBack.hidden = !(t.mobVariant && root.classList.contains('side-open')); };

  const invBox = t.modal.back.querySelector('.invoke');
  const invGrab = h('div', { class: 'm-grab', role: 'button', 'aria-label': 'Cerrar' }, h('i'));
  invBox.insertBefore(invGrab, invBox.firstChild);
  swipeClose(invGrab, invBox, () => t.modal.close());
  const show = t.modal.show.bind(t.modal);
  t.modal.show = (i) => { setTirada(false); setRaise(false); show(i); };
  t.modal.back.addEventListener('touchstart', (e) => { if (e.target === t.modal.back) t.modal.close(); }, { passive: true });

  /* ------------------------------ objetivo: tocar un asiento resaltado */
  const bt = t.beginTarget.bind(t);
  t.beginTarget = (tg) => {
    setTirada(false); setRaise(false);
    bt(tg);
    if (!t.mobVariant && !touch) return;
    const def = t.art.BY_ID[tg.id];
    const dealer = t.mode === 'blackjack' && tg.ids.includes('dealer');
    const cancel = h('button', { class: 'btn sm m-hint-x', type: 'button' }, 'Cancelar');
    cancel.onclick = () => t.cancelTarget();
    t.hint.textContent = '';
    t.hint.append(h('b', {}, `${def?.name || tg.id} · ${tg.ori === 'reversed' ? 'Invertido' : 'Derecho'}`), h('span', {}, 'Toca un asiento resaltado' + (dealer ? ' o a la banca' : '')), cancel);
    root.classList.add('target-pick');
    vib(12);
  };
  const ct = t.cancelTarget.bind(t);
  t.cancelTarget = () => { ct(); root.classList.remove('target-pick'); };

  /* ------------- asientos: lado del avatar para su apuesta (CSS) */
  const ps = t.placeSeats.bind(t);
  t.placeSeats = (order) => {
    ps(order);
    root.dataset.rows = order.length - 1 > 3 ? '2' : '1';
    for (const s of t.seats.values()) {
      const x = parseFloat(s.el.style.left);
      s.el.dataset.hx = x > 58 ? 'r' : x < 42 ? 'l' : 'c';
    }
  };

  /* ---------------------------------------------- háptica y turno */
  let wasTurn = false;
  const rd = t.render.bind(t);
  t.render = (view) => {
    rd(view);
    const my = root.classList.contains('my-turn');
    if (my && !wasTurn && !t.firstRender) vib(35);
    wasTurn = my;
  };
  const bshow = t.banner.show.bind(t.banner);
  t.banner.show = (o, ms) => { bshow(o, ms); if (o && o.kind === 'win') vib([40, 60, 40, 60, 110]); };

  /* --------------------------------------------- pantalla encendida */
  let lock = null;
  const keepAwake = async () => {
    try {
      if (destroyed || lock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
      if (destroyed) { lock.release(); lock = null; }
    } catch { lock = null; }
  };
  t.listen(document, 'visibilitychange', keepAwake);
  keepAwake();

  /* ---------------------------------------------- cierres comunes */
  root.append(scrim);
  scrim.addEventListener('click', () => { setTirada(false); setRaise(false); });
  t.listen(document, 'keydown', (e) => { if (e.key === 'Escape') { setTirada(false); setRaise(false); } });
  // tocar fuera del abanico / bandeja los repliega
  t.stage.addEventListener('pointerdown', () => { if (root.classList.contains('fan-open')) setTirada(false); }, true);

  apply();
  t._mobile = {
    destroy() {
      destroyed = true;
      document.body.classList.remove('in-table');
      try { lock?.release(); } catch { /* ya liberado */ }
      lock = null;
    },
    setTirada, setRaise,
  };
  const d = t.destroy.bind(t);
  t.destroy = () => { t._mobile?.destroy(); d(); };
}
