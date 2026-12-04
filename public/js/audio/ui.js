// Botón flotante de música (vela dorada grabada): volumen y silencio. Estado guardado por music.js en localStorage.
const CANDLE_ON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<path class="mu-flame" d="M12 1.8c2.1 2.6 2.7 4.4 0 6.5-2.7-2.1-2.1-3.9 0-6.5z" fill="currentColor" fill-opacity=".38"/>'
  + '<rect x="9" y="9.6" width="6" height="11.2" rx="1"/><path d="M12 8.6v1.1M9 14h6" opacity=".6"/><path d="M6.5 21.4h11"/></svg>';
const CANDLE_OFF = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<path class="mu-smoke" d="M12 8.2c-1.6-1.5 1.5-2.4 0-4.2s1.4-2 .2-3" opacity=".55"/>'
  + '<rect x="9" y="9.6" width="6" height="11.2" rx="1"/><path d="M12 8.6v1.1M9 14h6" opacity=".6"/><path d="M6.5 21.4h11"/><path d="M4.5 4.5l15 15" opacity=".8"/></svg>';

const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids);
  return n;
};

export function mountMusicUI(music) {
  if (document.getElementById('music-ui')) return null;
  const btn = el('button', { class: 'music-btn', type: 'button', 'aria-label': 'Música', 'aria-haspopup': 'true', 'aria-expanded': 'false', title: 'Música' });
  const slider = el('input', { class: 'music-vol', type: 'range', min: '0', max: '100', step: '1', 'aria-label': 'Volumen de la música' });
  const toggle = el('button', { class: 'music-toggle', type: 'button' });
  const val = el('span', { class: 'music-val', 'aria-hidden': 'true' });
  const panel = el('div', { class: 'music-panel', role: 'group', 'aria-label': 'Música', hidden: true },
    el('div', { class: 'music-row' }, el('span', { class: 'music-lbl' }, 'Música'), val),
    slider, toggle);
  const root = el('div', { id: 'music-ui', class: 'music-ui' }, panel, btn);
  document.body.append(root);

  const sync = () => {
    const muted = music.isMuted();
    const vol = Math.round(music.getVolume() * 100);
    root.classList.toggle('is-muted', muted);
    btn.innerHTML = muted ? CANDLE_OFF : CANDLE_ON;
    btn.setAttribute('aria-pressed', String(!muted));
    btn.title = muted ? 'Música apagada' : 'Música';
    slider.value = String(vol);
    slider.style.setProperty('--p', vol + '%');
    val.textContent = muted ? 'apagada' : vol + ' %';
    toggle.textContent = muted ? 'Encender la vela' : 'Apagar la vela';
  };
  sync();

  const setOpen = (open) => {
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    root.classList.toggle('open', open);
  };
  btn.addEventListener('click', () => setOpen(panel.hidden));
  slider.addEventListener('input', () => { if (music.isMuted() && Number(slider.value) > 0) music.setMuted(false); music.setVolume(Number(slider.value) / 100); });
  toggle.addEventListener('click', () => music.toggleMute());
  document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !root.contains(e.target)) setOpen(false); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { setOpen(false); btn.focus(); } });
  const off = music.onChange(sync);
  return { root, destroy() { off(); root.remove(); } };
}
