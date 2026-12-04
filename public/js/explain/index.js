// Explicaciones visuales de Toorband Casino (punto de entrada).
//   renderArcanaExplainer(el, id, { level, mode, compact })  → carta + descanso + Derecho/Invertido + Presagio opcional dentro de `el`
//   arcanaExplainer(id, opts)                                  → lo mismo, devolviendo un elemento nuevo
//   openHelp({ mode, tab })                                    → modal «Cómo se juega» (La Tirada | Reglas)
//   legendTirada() / rulesBlackjack() / rulesHoldem() / handRankings() / modeIllustration(mode) / tiradaLegend()
//   explainBadge(id) / showArcanaTip(el, id, { pinned }) / hideArcanaTip()   (de ../tooltip.js)
// Los tooltips de las cartas son globales: no hace falta llamar a nada (ui.js importa tooltip.js).
export { renderArcanaExplainer, arcanaExplainer, arcanaImg } from './arcana.js';
export { openHelp, legendTirada, rulesBlackjack, rulesHoldem, handRankings, modeIllustration, repChips, tiradaLegend } from './legend.js';
export { explainBadge, showArcanaTip, hideArcanaTip, ensureExplainCss } from '../tooltip.js';
export { mountTableHelp } from './table.js';
