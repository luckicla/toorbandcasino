// Editor «Personalizar» del perfil propio: vista previa en vivo de la tarjeta + un selector por tipo con lo que posees.
import { A } from './api.js';
import { store } from './store.js';
import { h, avatar, toast, toastError, loading, busy } from './ui.js';
import { icon } from './icons.js';
import { loadCosmeticsArt, cosmeticsOfKind, KINDS, KIND_PLURAL, KIND_NAMES, normCos } from './cosmeticsart.js';
import { profileCard, cosmeticThumb, rarityChip } from './cosmeticsui.js';

const idsOf = (x) => (Array.isArray(x) ? x.map((e) => (typeof e === 'string' ? e : e?.id)) : []).filter(Boolean);
const NONE = { frame: 'Sin marco', portrait: 'Mi foto', banner: 'Sin fondo', title: 'Sin título' };
const HELP = {
  frame: 'Rodea tu retrato en todas partes: mesas, amigos y perfil.',
  portrait: 'Sustituye a tu foto subida. Elige «Mi foto» para volver a ella.',
  banner: 'La cabecera animada de tu perfil.',
  title: 'Aparece bajo tu nombre.',
};

/** @returns {{el: HTMLElement, open(): void, close(): void, toggle(): void}} */
export function createCustomizer({ onSaved = () => {} } = {}) {
  const el = h('section.noir.cust', { hidden: true, 'aria-label': 'Personalizar perfil' });
  let owned = new Set(), saved = normCos(null), sel = normCos(null), card = null, loaded = false, opened = false;
  const rows = new Map();

  const dirty = () => KINDS.some((k) => (sel[k] || null) !== (saved[k] || null));
  const saveBtn = h('button.btn.gold', { type: 'button' }, 'Guardar');
  const resetBtn = h('button.btn.ghost', { type: 'button', onClick: () => { sel = { ...saved }; refresh(); } }, 'Deshacer');
  saveBtn.addEventListener('click', busy(saveBtn, async () => {
    try {
      const r = await A.setCosmetics(sel);
      const cos = normCos(r.profileCosmetics || sel);
      store.patchUser({ cosmetics: cos });
      saved = cos; sel = { ...cos };
      refresh(); onSaved(cos);
      toast('Tu perfil luce como lo has dispuesto.', 'ok');
    } catch (e) { toastError(e); }
  }));

  function option(kind, c) {
    const on = (sel[kind] || null) === (c?.id || null);
    const b = h('button.cz-opt' + (on ? '.on' : '') + '.r-' + (c?.rarity || 'none'), { type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', title: c ? `${c.name} · ${c.rarity}` : NONE[kind],
      onClick: () => { sel = { ...sel, [kind]: c?.id || null }; refresh(); } });
    if (c) b.append(cosmeticThumb(c, { animate: false, small: true }), h('span.cz-name', c.name));
    else if (kind === 'portrait') b.append(h('div.cz-photo', avatar(store.user, 56)), h('span.cz-name', NONE[kind]));
    else b.append(h('div.cz-none', { html: icon('close', 22) }), h('span.cz-name', NONE[kind]));
    return b;
  }

  function row(kind) {
    const list = cosmeticsOfKind(kind).filter((c) => owned.has(c.id) || sel[kind] === c.id || saved[kind] === c.id);
    const have = cosmeticsOfKind(kind).filter((c) => owned.has(c.id)).length;
    const strip = h('div.cz-strip', { role: 'radiogroup', 'aria-label': KIND_PLURAL[kind] }, option(kind, null), list.map((c) => option(kind, c)),
      !list.length && h('a.cz-empty', { href: '#/shop?tab=perfil' }, `Aún no tienes ${KIND_PLURAL[kind].toLowerCase()}. Consíguelos en la tienda.`));
    return h('div.cz-row.k-' + kind, h('div.cz-row-head', h('h4', KIND_PLURAL[kind]), h('small.faint', `${have}/${cosmeticsOfKind(kind).length}`), h('small.dim.cz-help', HELP[kind])), strip);
  }

  function refresh() {
    card?.update(sel);
    for (const k of KINDS) { const old = rows.get(k); const keep = old?.querySelector('.cz-strip')?.scrollLeft || 0; const nw = row(k); if (old) old.replaceWith(nw); rows.set(k, nw); const st = nw.querySelector('.cz-strip'); if (st) st.scrollLeft = keep; }
    saveBtn.disabled = !dirty(); resetBtn.disabled = !dirty();
  }

  async function build() {
    el.replaceChildren(loading('Abriendo el joyero…'));
    try {
      await loadCosmeticsArt();
      const col = await A.collection().catch(() => null);
      owned = new Set(idsOf(col?.cosmetics));
      saved = normCos(col?.profileCosmetics || store.user?.cosmetics);
      if (col?.profileCosmetics) store.patchUser({ cosmetics: saved });
      sel = { ...saved };
      loaded = true;
      card = profileCard(store.user, sel, { size: 104 });
      const tray = h('div.cz-rows');
      for (const k of KINDS) { const r = row(k); rows.set(k, r); tray.append(r); }
      el.replaceChildren(
        h('div.cust-head', h('h3.panel-title', 'Personalizar'), h('a.btn.sm.ghost', { href: '#/shop?tab=perfil' }, h('span', { html: icon('pack', 16) }), 'Tienda de Perfil')),
        h('div.cust-grid', h('div.cust-preview', h('small.caps.dim', 'Así te verán'), card), tray),
        h('div.row.cust-actions', resetBtn, saveBtn));
      saveBtn.disabled = resetBtn.disabled = true;
    } catch (e) { el.replaceChildren(h('p.dim.center', e.message || 'No se pudo abrir el editor.'), h('div.row.center', h('button.btn.sm', { type: 'button', onClick: build }, 'Reintentar'))); }
  }

  function open() { opened = true; el.hidden = false; if (!loaded) build(); else { saved = normCos(store.user?.cosmetics); sel = { ...saved }; refresh(); } el.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }); }
  function close() { opened = false; el.hidden = true; }
  return { el, open, close, toggle: () => (opened ? close() : open()), get opened() { return opened; } };
}
