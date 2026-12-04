import { SYMBOLS } from '../../slots.js';
const SYMBOL_IDS = SYMBOLS.map((s) => s.id).concat(['world']);
import { slotSymbolSVG } from './symbols.js';
const q = new URLSearchParams(location.search); const W = q.get('w') || 180;
const root = document.getElementById('root');
const sec = (t) => { const h = document.createElement('h2'); h.textContent = t; const d = document.createElement('div'); d.className = 'row'; d.style.setProperty('--w', W + 'px'); root.append(h, d); return d; };
const only = q.get('only');
if (!only || only === 'symbols') { const d = sec('Símbolos'); for (const id of SYMBOL_IDS) { const f = document.createElement('figure'); f.innerHTML = slotSymbolSVG(id) + id; d.append(f); } }
if (only) { const m = await import(`./${only}.js`).catch(() => null); if (m?.gallery) m.gallery(sec); }
