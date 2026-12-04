// Presagio opcional: una regla global distinta cada mano. Apagado por defecto.
// Interruptor para «Crear sala» y la práctica offline y chip para la lista de salas. No se recuerda: siempre empieza apagado.
import { h } from './ui.js';

export const OMEN_LABEL = 'Presagios';
export const OMEN_HINT = 'Cada mano se revela una regla global al azar que afecta a toda la mesa.';

/** Interruptor «Presagios» con su explicación en una línea. onChange(bool). */
export function omenSwitch(value, onChange) {
  const input = h('input', { type: 'checkbox', checked: !!value, onChange: () => onChange(input.checked) });
  return h('div.omen-opt', h('label.switch', input, h('span.track'), h('span', OMEN_LABEL, h('small.faint', ' (apagados por defecto)'))), h('p.reveal-hint', OMEN_HINT));
}

/** Chip pequeño para la lista de salas (solo si la sala tiene Presagios). */
export const omenChip = (omen) => (omen ? h('span.chip', { title: OMEN_HINT }, OMEN_LABEL) : null);
