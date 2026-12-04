// Botón de la vela: volumen de música y de efectos (por separado) y silencio. El estado lo guarda music.js en localStorage.
// Se acopla donde no tape nada: en la mesa, en su barra superior junto al «?»; en el resto, en la parte derecha del HUD.
// Solo flota (abajo a la izquierda) si no hay ninguna de las dos barras (p. ej. en el login).
const CANDLE_ON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<path class="mu-flame" d="M12 1.8c2.1 2.6 2.7 4.4 0 6.5-2.7-2.1-2.1-3.9 0-6.5z" fill="currentColor" fill-opacity=".38"/>'
  + '<rect x="9" y="9.6" width="6" height="11.2" rx="1"/><path d="M12 8.6v1.1M9 14h6" opacity=".6"/><path d="M6.5 21.4h11"/></svg>';
const CANDLE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<path class="mu-smoke" d="M12 8.2c-1.6-1.5 1.5-2.4 0-4.2s1.4-2 .2-3" opacity=".55"/>'
  + '<rect x="9" y="9.6" width="6" height="11.2" rx="1"/><path d="M12 8.6v1.1M9 14h6" opacity=".6"/><path d="M6.5 21.4h11"/><path d="M4.5 4.5l15 15" opacity=".8"/></svg>';

const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids);
  return n;
};
const visible = (n) => !!n && n.isConnected && !n.closest('[hidden]') && n.getClientRects().length > 0;

export function mountMusicUI(music) {
  if (document.getElementById('music-ui')) return null;
  const btn = el('button', { class: 'music-btn', type: 'button', 'aria-label': 'Sonido', 'aria-haspopup': 'true', 'aria-expanded': 'false', title: 'Sonido', 'data-sfx': 'off' });
  const row = (label, aria) => {
    const val = el('span', { class: 'music-val', 'aria-hidden': 'true' });
    const slider = el('input', { class: 'music-vol', type: 'range', min: '0', max: '100', step: '1', 'aria-label': aria });
    return { val, slider, node: el('div', { class: 'music-sec' }, el('div', { class: 'music-row' }, el('span', { class: 'music-lbl' }, label), val), slider) };
  };
  const mus = row('Música', 'Volumen de la música');
  const fx = row('Efectos', 'Volumen de los efectos');
  const toggle = el('button', { class: 'music-toggle', type: 'button', 'data-sfx': 'off' });
  const panel = el('div', { class: 'music-panel', role: 'group', 'aria-label': 'Sonido', hidden: true }, mus.node, fx.node, toggle);
  const root = el('div', { id: 'music-ui', class: 'music-ui', 'data-sfx': 'off' }, panel, btn);
  document.body.append(root);

  const sync = () => {
    const muted = music.isMuted();
    root.classList.toggle('is-muted', muted);
    btn.innerHTML = muted ? CANDLE_OFF : CANDLE_ON;
    btn.setAttribute('aria-pressed', String(!muted));
    btn.title = muted ? 'Sonido apagado' : 'Sonido';
    for (const [r, v] of [[mus, music.getVolume()], [fx, music.getSfxVolume()]]) {
      const p = Math.round(v * 100);
      if (document.activeElement !== r.slider) r.slider.value = String(p);
      r.slider.style.setProperty('--p', p + '%');
      r.val.textContent = muted ? 'apagado' : p + ' %';
    }
    toggle.textContent = muted ? 'Encender la vela' : 'Apagar la vela';
  };
  sync();

  const setOpen = (open) => {
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    root.classList.toggle('open', open);
  };
  btn.addEventListener('click', () => setOpen(panel.hidden));
  mus.slider.addEventListener('input', () => { if (music.isMuted() && Number(mus.slider.value) > 0) music.setMuted(false); music.setVolume(Number(mus.slider.value) / 100); });
  fx.slider.addEventListener('input', () => { if (music.isMuted() && Number(fx.slider.value) > 0) music.setMuted(false); music.setSfxVolume(Number(fx.slider.value) / 100); });
  fx.slider.addEventListener('change', () => music.sfx('chips', { n: 3 }));   // muestra del volumen elegido
  toggle.addEventListener('click', () => music.toggleMute());
  document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !root.contains(e.target)) setOpen(false); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { setOpen(false); btn.focus(); } });
  const off = music.onChange(sync);

  /* ── acoplamiento ── */
  const place = () => {
    const top = [...document.querySelectorAll('.tbl-top, .rl-top')].find(visible); // .rl-top = barra de la ruleta
    const hud = document.querySelector('#hud:not([hidden]) .hud-right');
    let host = null, before = null, mode = 'float';
    if (top) { host = top; before = top.querySelector('.xtopbtn') || top.querySelector('.side-toggle'); mode = 'table'; }
    else if (hud && visible(hud)) { host = hud; before = hud.firstChild; mode = 'hud'; }
    if (host) {
      if (root.parentNode !== host || (before && root.nextSibling !== before && before !== root)) host.insertBefore(root, before && before.parentNode === host ? before : null);
    } else if (root.parentNode !== document.body) document.body.append(root);
    root.classList.toggle('docked', mode !== 'float');
    root.dataset.dock = mode;
  };
  let pend = null;
  const schedule = () => { if (!pend) pend = setTimeout(() => { pend = null; try { place(); } catch { /* ignore */ } }, 120); };
  const mo = new MutationObserver(schedule);
  mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('resize', schedule);
  place();
  return { root, destroy() { off(); mo.disconnect(); root.remove(); } };
}
