// Ayuda en la mesa: botón «?» (leyenda de La Tirada + reglas rápidas) e insignias «?» táctiles en el abanico.
// Se monta desde table/index.js sin tocar los renderizadores: solo inserta DOM en la barra superior.
import { h, ico } from './dom.js';
import { openHelp } from './legend.js';
import { explainBadge, findAnchor, ensureExplainCss } from '../tooltip.js';

const SEEN = 'tbc_help_seen';
const seen = () => { try { return !!localStorage.getItem(SEEN); } catch { return true; } };

/** root: el elemento .tbl (el que recibe tbl-blackjack / tbl-holdem). Devuelve { destroy() }. */
export function mountTableHelp(root, mode) {
  ensureExplainCss();
  const m = mode === 'holdem' ? 'holdem' : 'blackjack';
  const btn = h('button.xtopbtn' + (seen() ? '' : '.pulse'), { type: 'button', title: 'Ayuda: la Tirada, el Presagio y las reglas', 'aria-label': 'Ayuda: la Tirada, el Presagio y las reglas', html: ico('help', 20) });
  btn.addEventListener('click', () => {
    btn.classList.remove('pulse');
    try { localStorage.setItem(SEEN, '1'); } catch { /* sin almacenamiento */ }
    openHelp({ mode: m, tab: 'tirada' });
  });
  const place = () => {
    const top = root.querySelector('.tbl-top');
    if (!top || top.contains(btn)) return !!top;
    const side = top.querySelector('.side-toggle');
    side ? top.insertBefore(btn, side) : top.append(btn);
    return true;
  };
  let tries = 0;
  const iv = setInterval(() => { if (place() || ++tries > 40) clearInterval(iv); }, 150);
  place();

  // Insignias «?» en las cartas del abanico (solo se ven en pantallas táctiles)
  let mo = null;
  const badge = () => {
    for (const fc of root.querySelectorAll('.fan .fc')) {
      if (fc.querySelector('.tbc-q')) continue;
      const a = findAnchor(fc);
      if (a) fc.append(explainBadge(a.id));
    }
  };
  const fan = () => root.querySelector('.fan');
  const watch = () => {
    const f = fan();
    if (!f) return false;
    badge();
    mo = new MutationObserver(badge);
    mo.observe(f, { childList: true, subtree: true });
    return true;
  };
  let t2 = 0;
  const iv2 = setInterval(() => { if (watch() || ++t2 > 40) clearInterval(iv2); }, 200);

  return { destroy() { clearInterval(iv); clearInterval(iv2); mo?.disconnect(); btn.remove(); } };
}
