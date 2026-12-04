// Efectos de sonido: fachada mínima para el resto de la app. Nunca lanza; si el audio no ha arrancado, no hace nada.
//   import { sfx } from '../audio/sfx.js';  sfx.play('deal', { delay: 0.2 })
// Nombres: deal · flip · chips · bet · call · win · lose · blackjack · arcano · presagio · rasgar · click · hover · menu ·
//          comun · rara · epica · mitica · exotica (revelado por rareza)
import { music } from './music.js';

export const sfx = {
  play(name, opts) { try { return music.sfx(name, opts || {}); } catch { return false; } },
  setVolume: (v) => music.setSfxVolume(v),
  getVolume: () => music.getSfxVolume(),
};
export const playSfx = (name, opts) => sfx.play(name, opts);
export default sfx;

/* ── sonidos de interfaz generales: clic en botones y un roce sutil al pasar el ratón ── */
const CLICKABLE = 'button, [role="button"], a[href], .btn, .tile, .mode-card, .tab, summary, [data-sfx]';
let bound = false;
export function bindUiSounds() {
  if (bound || typeof document === 'undefined') return;
  bound = true;
  let lastHover = null;
  document.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    const el = e.target?.closest?.(CLICKABLE);
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[data-sfx="off"]')) return;
    if (el.closest('.tbl-stage .fan, .opening, .op-overlay')) return;   // la mesa y la apertura tienen sus propios sonidos
    sfx.play(el.dataset?.sfx && el.dataset.sfx !== 'on' ? el.dataset.sfx : 'click');
  }, true);
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.target?.closest?.('button, .btn, .tile, .mode-card, .hud-nav a, .tab');
    if (!el || el === lastHover || el.disabled) return;
    lastHover = el;
    sfx.play('hover');
  }, true);
  document.addEventListener('pointerout', (e) => { if (lastHover && !lastHover.contains(e.relatedTarget)) lastHover = null; }, true);
}
