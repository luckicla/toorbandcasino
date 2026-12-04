// Pinta el texto de un arcano (con marcado ligero, ver shared/arcana-markup.js) dentro de un elemento.
// Todo se carga bajo demanda (imports dinámicos): así lo pueden importar la mesa y las vistas sin pesar en el arranque.
// El texto entra primero como texto plano y, en cuanto carga explain/rich.js, se resalta (números, objetivos, verbos).

export function richInto(el, text) {
  const t = String(text ?? '');
  import('./explain/rich.js').then((rich) => {
    if (el.__rt !== t) return;
    el.replaceChildren(...rich.richNodes(t));
  }).catch(() => {});
  el.__rt = t;
  el.textContent = t.replace(/[*\[\]{}]/g, '');   // vale mientras carga el resaltado
  return el;
}

/** Texto del efecto de un arcano (modo 'bj'|'holdem', orientación, nivel) ya rellenado y resaltado. */
export function arcanaTextInto(el, id, mode, orient, level = 1, fallback = 'Sin descripción.') {
  el.textContent = '';
  import('../shared/arcana.js').then((m) => { richInto(el, m.arcanaText(id, mode, orient, level) || fallback); }).catch(() => { el.textContent = fallback; });
  return el;
}
