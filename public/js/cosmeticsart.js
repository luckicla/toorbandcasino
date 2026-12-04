// Puente (sin dependencias de UI) con los cosméticos de perfil: catálogo (shared/cosmetics.js) y arte (shared/art/cosmetics.js).
// Se carga bajo demanda (solo cuando alguien lleva un cosmético o se abre la tienda de Perfil) y siempre degrada con elegancia.
// Marcos, retratos y fondos se pintan como <img> con el SVG animado (1 nodo en vez de cientos; la animación sigue viva).
// Con IntersectionObserver solo se anima lo que se ve: fuera de pantalla se queda la versión estática.
// (sin imports estáticos de ../shared: la mesa importa este módulo también desde Node, donde esa ruta no existe)

/** Avatar = lado del marco · FRAME_RATIO (se sobrescribe con el valor real del arte al cargar). */
export let FRAME_RATIO = 0.6875;
export let COSMETICS = [];
export let COSMETIC_PACK = { id: 'mirror', name: 'Sobre del Espejo', price: 600, slots: 3, odds: { comun: 0.6, raro: 0.29, epico: 0.09, mitico: 0.02 }, desc: '' };
export let COSMETIC_DUPE_DUST = { comun: 20, raro: 50, epico: 120, mitico: 300 };
export const KINDS = ['frame', 'portrait', 'banner', 'title'];
export const KIND_NAMES = { frame: 'Marco', portrait: 'Retrato', banner: 'Fondo', title: 'Título' };
export const KIND_PLURAL = { frame: 'Marcos', portrait: 'Retratos', banner: 'Fondos', title: 'Títulos' };
export const RARITY_NAMES = { comun: 'Común', raro: 'Raro', epico: 'Épico', mitico: 'Mítico' };
export const RARITIES = ['comun', 'raro', 'epico', 'mitico'];

let art = null, loading = null, byId = {}, cache = null;
const svgImageUrl = (...a) => (cache ? cache.svgImageUrl(...a) : '');
export const svgUrl = svgImageUrl;
const memo = {};

export const cosmeticsArtReady = () => !!art;
export const cosmeticById = (id) => byId[id] || null;
export const cosmeticsOfKind = (kind) => COSMETICS.filter((c) => c.kind === kind);

export function loadCosmeticsArt() {
  if (!loading) {
    loading = (async () => {
      const [c0, d, a] = await Promise.all([
        import('../shared/art/cache.js').catch((e) => { console.warn('[cosméticos] caché no disponible', e?.message); return null; }),
        import('../shared/cosmetics.js').catch((e) => { console.warn('[cosméticos] catálogo no disponible', e?.message); return null; }),
        import('../shared/art/cosmetics.js').catch((e) => { console.warn('[cosméticos] arte no disponible', e?.message); return null; }),
      ]);
      if (d) {
        COSMETICS = d.COSMETICS || []; byId = d.COSMETICS_BY_ID || Object.fromEntries(COSMETICS.map((c) => [c.id, c]));
        COSMETIC_PACK = d.COSMETIC_PACK || COSMETIC_PACK; COSMETIC_DUPE_DUST = d.COSMETIC_DUPE_DUST || COSMETIC_DUPE_DUST;
      }
      if (a && d && c0) {
        cache = c0; const memoArt = c0.memoArt;
        if (typeof a.FRAME_AVATAR_RATIO === 'number') FRAME_RATIO = a.FRAME_AVATAR_RATIO;
        memo.frame = memoArt((id, an) => a.frameSVG(id, { size: 256, animate: an }));
        memo.portrait = memoArt((id, an) => a.portraitSVG(id, { size: 256, animate: an }));
        memo.banner = memoArt((id, an) => a.bannerSVG(id, { w: 800, h: 200, animate: an }));
        memo.title = memoArt((id, text, maxW) => a.titleBadge(id, text, { maxW }));
        memo.pack = memoArt((an) => a.mirrorPackSVG({ animate: an }));
        memo.sample = memoArt(() => a.sampleAvatarSVG(256));
        art = a;
      }
    })();
  }
  return loading;
}

/** Normaliza {frame,portrait,banner,title} (ids o null); descarta ids de otro tipo o desconocidos si el catálogo ya está. */
export function normCos(c) {
  const out = { frame: null, portrait: null, banner: null, title: null };
  if (!c || typeof c !== 'object') return out;
  for (const k of KINDS) {
    const id = typeof c[k] === 'string' ? c[k] : null;
    if (!id) continue;
    if (COSMETICS.length) { const it = byId[id]; out[k] = it && it.kind === k ? id : null; } else out[k] = id;
  }
  return out;
}
export const hasAnyCos = (c) => !!c && KINDS.some((k) => !!c[k]);

const urlOf = (kind, id, animate) => {
  try { return memo[kind] ? svgImageUrl(memo[kind].raw(id, animate)) : ''; } catch (e) { console.warn('[cosméticos]', kind, id, e?.message); return ''; }
};

// ───────── <img> con animación solo a la vista ─────────
const io = typeof IntersectionObserver !== 'undefined'
  ? new IntersectionObserver((entries) => {
    for (const e of entries) {
      const img = e.target;
      if (!img.isConnected && !e.isIntersecting) { io.unobserve(img); continue; }
      if (e.isIntersecting) { img._live ||= urlOf(img._kind, img._id, true); if (img._live && img.src !== img._live) img.src = img._live; }
      else if (img._still && img.src !== img._still) img.src = img._still;
    }
  }, { rootMargin: '60px' }) : null;

/**
 * <img> del arte de un cosmético (frame | portrait | banner). null si el arte aún no está cargado.
 * animate: true = animado cuando está en pantalla (y el catálogo lo marca animated); false = siempre estático.
 */
export function artImg(kind, id, { animate = true, cls = '', alt = '' } = {}) {
  const it = byId[id];
  if (!art || !it || it.kind !== kind) return null;
  const still = urlOf(kind, id, false);
  if (!still) return null;
  const img = document.createElement('img');
  img.className = 'cos-art ' + cls; img.alt = alt; img.draggable = false; img.decoding = 'async';
  img.src = still; img._kind = kind; img._id = id; img._still = still;
  if (animate && it.animated) {
    if (io) io.observe(img);
    else { img._live = urlOf(kind, id, true); if (img._live) img.src = img._live; }
  }
  return img;
}

/** Cambia un <img> creado con artImg a otro cosmético del mismo tipo. */
export function swapArtImg(img, id, animate = true) {
  const it = byId[id];
  if (!img || !it) return;
  img._id = id; img._live = null; img._still = urlOf(img._kind, id, false);
  if (img._still) img.src = img._still;
  if (animate && it.animated && io) { io.unobserve(img); io.observe(img); }
  else if (animate && it.animated) { img._live = urlOf(img._kind, id, true); if (img._live) img.src = img._live; }
}

/** SVG en línea (con ids únicos) de la insignia de título. '' si no se puede. */
export function titleSVG(id, { text, maxW = 320 } = {}) {
  try { return memo.title && byId[id]?.kind === 'title' ? memo.title(id, text, maxW) : ''; } catch (e) { console.warn('[cosméticos] título', id, e?.message); return ''; }
}
export function packSVG(animate = true) { try { return memo.pack ? memo.pack(animate) : ''; } catch { return ''; } }
export function packRawSVG() { try { return memo.pack ? memo.pack.raw(false) : ''; } catch { return ''; } }
export function sampleAvatarURL() { try { return memo.sample ? svgImageUrl(memo.sample.raw()) : ''; } catch { return ''; } }

/**
 * Mesa: pinta retrato y marco en el contenedor `.av` de un asiento (el disco `.av-img` ya existe).
 * El marco es un <img> absoluto centrado cuyo hueco coincide con el disco (CSS en cosmetics.css); el anillo del temporizador queda por fuera.
 */
export function decorateSeat(avBox, cosRaw, { animate = true } = {}) {
  const cos = normCos(cosRaw);
  avBox.classList.toggle('framed', !!cos.frame);
  avBox.classList.toggle('portrait', !!cos.portrait);
  if (!cos.frame && !cos.portrait) return;
  const paint = () => {
    if (cos.portrait) {
      const disc = avBox.querySelector('.av-img'), p = artImg('portrait', cos.portrait, { animate, cls: 'seat-portrait' });
      if (disc && p) disc.replaceChildren(p);
    }
    if (cos.frame) {
      const f = artImg('frame', cos.frame, { animate, cls: 'seat-frame' });
      if (f) { avBox.querySelector('.seat-frame')?.remove(); const d = avBox.querySelector('.av-img'); d ? d.after(f) : avBox.append(f); }
    }
  };
  if (art) paint(); else loadCosmeticsArt().then(paint);
}
