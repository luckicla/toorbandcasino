// Cosméticos de perfil en la interfaz: avatar con marco/retrato, fondo de cabecera, título, tarjeta de perfil en vivo y miniaturas.
// Todo es síncrono de cara al llamador: si el arte aún no está cargado se pinta lo básico y se mejora solo al llegar.
import { h, fromHTML, avatar, fmt } from './ui.js';
import { icon } from './icons.js';
import {
  loadCosmeticsArt, cosmeticsArtReady, cosmeticById, normCos, hasAnyCos, artImg, swapArtImg, titleSVG, sampleAvatarURL,
  FRAME_RATIO, RARITY_NAMES, KIND_NAMES,
} from './cosmeticsart.js';

export { loadCosmeticsArt, cosmeticById, normCos, hasAnyCos, RARITY_NAMES, KIND_NAMES };

const cosOf = (user, opts) => normCos(opts?.cosmetics ?? user?.cosmetics);

/**
 * Avatar con los cosméticos del usuario: retrato exclusivo en lugar de la foto y/o marco alrededor.
 * `size` = diámetro del disco del avatar (igual que avatar()). Con marco, la caja ocupa size / FRAME_AVATAR_RATIO.
 * opts: { cosmetics } fuerza otros cosméticos (vista previa), { animate:false } marco estático (listas largas).
 */
export function avatarWithFrame(user, size = 48, extra = '', opts = {}) {
  const cos = cosOf(user, opts);
  const animate = opts.animate ?? size >= 56;
  if (!cos.frame && !cos.portrait) return avatar(user, size, extra);
  const framed = !!cos.frame;
  const base = avatar(user, size, framed ? 'fr' : extra);
  if (!framed) base.classList.add('por');
  const root = framed
    ? h('span.avatar-f', { style: { '--av': size + 'px', '--outer': Math.round(size / FRAME_RATIO) + 'px' } }, base)
    : base;
  if (framed && extra) for (const c of String(extra).split(/\s+/)) if (c && c !== 'xl') root.classList.add(c);
  if (framed && /\bxl\b/.test(extra)) root.classList.add('xl');
  const paint = () => {
    if (cos.portrait) {
      const p = artImg('portrait', cos.portrait, { animate, cls: 'av-portrait', alt: '' });
      if (p) { base.replaceChildren(p); base.classList.add('has-portrait'); }
    }
    if (framed) {
      const f = artImg('frame', cos.frame, { animate, cls: 'af-frame', alt: '' });
      if (f) { root.querySelector('.af-frame')?.remove(); root.append(f); }
    }
  };
  if (cosmeticsArtReady()) paint(); else loadCosmeticsArt().then(paint);
  return root;
}

/** Fondo de cabecera. Sin id → null. Devuelve un div.pf-banner (la imagen llega en cuanto carga el arte). */
export function bannerEl(id, { animate = true } = {}) {
  if (!id) return null;
  const el = h('div.pf-banner', { dataset: { banner: id } }, h('i.pf-banner-shade'));
  const paint = () => { const img = artImg('banner', id, { animate, cls: 'pf-banner-img' }); if (img) el.prepend(img); };
  if (cosmeticsArtReady()) paint(); else loadCosmeticsArt().then(paint);
  return el;
}

/** Insignia de título (SVG en línea). height en px. */
export function titleEl(id, { height = 26, text } = {}) {
  if (!id) return null;
  const el = h('span.cos-title', { style: { '--th': height + 'px' }, dataset: { title: id } });
  const paint = () => { const s = titleSVG(id, { text }); if (s) el.innerHTML = s; else el.remove(); };
  if (cosmeticsArtReady()) paint(); else loadCosmeticsArt().then(paint);
  return el;
}

/** Título bajo el nombre, en pequeño (listas). null si no hay. */
export const titleUnder = (user, height = 18) => (user?.cosmetics?.title ? titleEl(normCos(user.cosmetics).title, { height }) : null);

/**
 * Tarjeta de perfil en vivo (fondo + avatar/retrato con marco + nombre + título). Se actualiza con el.update(cosmetics).
 * Sirve de vista previa en el editor y en el visor de la tienda.
 */
export function profileCard(user, cosmetics, { size = 92 } = {}) {
  const wrap = h('div.pcard');
  const name = h('b.pcard-name', user?.displayName || user?.username || 'Tú');
  const at = h('small.pcard-at', '@' + (user?.username || 'tú'));
  const bannerBox = h('div.pcard-bg'), av = h('div.pcard-av'), ttl = h('div.pcard-title');
  wrap.append(bannerBox, h('div.pcard-body', av, h('div.pcard-id', name, at, ttl)));
  let cur = null;
  wrap.update = (c) => {
    const n = normCos(c);
    const prev = cur || {};
    cur = n;
    if (n.banner !== prev.banner) { bannerBox.replaceChildren(...[bannerEl(n.banner) || h('div.pf-banner.none', h('i.pf-banner-shade'))]); }
    if (n.frame !== prev.frame || n.portrait !== prev.portrait) av.replaceChildren(avatarWithFrame(user, size, '', { cosmetics: n, animate: true }));
    if (n.title !== prev.title) ttl.replaceChildren(...[titleEl(n.title, { height: 24 })].filter(Boolean));
    wrap.dataset.rich = hasAnyCos(n) ? '1' : '';
  };
  wrap.update(cosmetics);
  return wrap;
}

/* ───────── Miniaturas para la tienda y el editor ───────── */

/** Miniatura grande de un cosmético: marco sobre avatar de muestra, retrato en medallón, fondo o título. */
export function cosmeticThumb(c, { animate = true, small = false } = {}) {
  const box = h('div.cthumb.k-' + c.kind + (small ? '.sm' : ''), { dataset: { id: c.id } });
  const paint = () => {
    if (c.kind === 'frame') {
      const s = sampleAvatarURL();
      box.append(h('div.cthumb-av', s ? h('img.cos-art', { src: s, alt: '', draggable: 'false' }) : null), artImg('frame', c.id, { animate, cls: 'cthumb-frame' }));
    } else if (c.kind === 'portrait') {
      box.append(h('div.cthumb-por', artImg('portrait', c.id, { animate })), h('i.cthumb-ring'));
    } else if (c.kind === 'banner') {
      box.append(artImg('banner', c.id, { animate, cls: 'cthumb-banner' }), h('i.pf-banner-shade'));
    } else {
      const s = titleSVG(c.id, { maxW: 300 });
      if (s) box.append(fromHTML(s, 'cthumb-title'));
    }
  };
  if (cosmeticsArtReady()) paint(); else loadCosmeticsArt().then(paint);
  return box;
}

/** Chip de rareza («Raro», «Mítico»…) con el color del catálogo. */
export const rarityChip = (r) => h('span.chip.r-' + r, RARITY_NAMES[r] || r);

/** Texto de rareza en probabilidades del sobre (para la tienda). */
export const oddsPct = (odds = {}) => {
  const keys = ['comun', 'raro', 'epico', 'mitico'];
  const vals = keys.map((k) => Math.max(0, Number(odds[k]) || 0)), sum = vals.reduce((a, b) => a + b, 0) || 1;
  return keys.map((k, i) => ({ k, label: RARITY_NAMES[k], pct: (vals[i] / sum) * 100 }));
};

export { fmt, icon, swapArtImg };
