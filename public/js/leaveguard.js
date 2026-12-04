// Guarda de salida: una vista (p. ej. la mesa) puede pedir confirmación antes de que el router la abandone.
let guard = null;

/** fn: () => Promise<boolean> | boolean. null para quitarla. */
export function setLeaveGuard(fn) { guard = typeof fn === 'function' ? fn : null; }

/** true si se puede salir (no hay guarda o el usuario confirma). */
export async function checkLeave() {
  if (!guard) return true;
  try { return !!(await guard()); } catch { return true; }
}
