import { DECKS } from '../decks.js';
import { deckBoxSVG } from './deckboxes.js';
const q = new URLSearchParams(location.search);
const only = q.get('only') ? q.get('only').split(',') : null;
if (q.get('w')) document.documentElement.style.setProperty('--w', q.get('w') + 'px');
const root = document.getElementById('root');
const fig = (svg, cap, cls = '') => { const f = document.createElement('figure'); f.className = cls; f.innerHTML = svg + (cap ? `<figcaption>${cap}</figcaption>` : ''); return f; };
for (const d of DECKS) {
  if (only && !only.includes(d.id)) continue;
  const sec = document.createElement('section'); sec.className = 'deck';
  sec.innerHTML = `<h2>${d.name} · ${d.exoticName}</h2>`;
  try {
    for (const exo of [false, true]) {
      if ((exo && q.get('norm')) || (!exo && q.get('exo'))) continue;
      const row = document.createElement('div'); row.className = 'row';
      row.append(fig(deckBoxSVG(d.id, { exotic: exo }), exo ? 'frente exótica' : 'frente', 'f'));
      row.append(fig(deckBoxSVG(d.id, { exotic: exo, face: 'side' }), 'lomo', 's'));
      row.append(fig(deckBoxSVG(d.id, { exotic: exo, face: 'top' }), 'tapa', 't'));
      if (q.get('more')) {
        row.append(fig(deckBoxSVG(d.id, { exotic: exo, face: 'back' }), 'trasera', 'b'));
        row.append(fig(deckBoxSVG(d.id, { exotic: exo, face: 'inner' }), 'interior', 'l'));
        row.append(fig(deckBoxSVG(d.id, { exotic: exo, face: 'top', open: true }), 'boca abierta', 't'));
        row.append(fig(deckBoxSVG(d.id, { exotic: exo, open: true }), 'sello roto', 'f'));
        row.append(fig(deckBoxSVG(d.id, { exotic: exo, face: 'seal' }), 'sello', 'z'));
      }
      sec.append(row);
    }
  } catch (e) { const p = document.createElement('pre'); p.className = 'err'; p.textContent = d.id + ': ' + (e.stack || e); sec.append(p); }
  root.append(sec);
}
