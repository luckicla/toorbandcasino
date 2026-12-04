// Perfil propio: foto (recorte 256px), datos, estadísticas, contraseña y salir.
import { A } from '../api.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { statsBlock } from '../statsview.js';
import { h, toast, toastError, openModal, busy, loading, confirmDialog, fmt } from '../ui.js';
import { avatarWithFrame, bannerEl, titleEl, normCos } from '../cosmeticsui.js';
import { createCustomizer } from '../profilecustomizer.js';
import { icon } from '../icons.js';
import { icoEl } from '../explain/dom.js';
import { ensureExplainCss } from '../tooltip.js';
import { qualitySelector } from '../quality.js';

export const title = 'Tu perfil';

export function mount(root) {
  ensureExplainCss();
  const me = () => store.user;
  const page = h('div.page.page-narrow');
  root.append(page);

  const head = h('section.parch.profile-head');
  const statsBox = h('section.noir', h('h3.panel-title', 'Tus gestas'), loading('Contando tus manos…'));

  /* ── Cabecera ── */
  const fileIn = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: true });
  fileIn.addEventListener('change', () => { const f = fileIn.files[0]; fileIn.value = ''; if (f) pickImage(f); });
  const custom = createCustomizer({ onSaved: () => paintHead() });
  const customBtn = h('button.btn.sm.pf-custom', { type: 'button', 'aria-expanded': 'false', onClick: () => { custom.toggle(); customBtn.setAttribute('aria-expanded', String(custom.opened)); } }, h('span', { html: icon('sparkle', 16) }), 'Personalizar');
  function paintHead() {
    const u = me(), cos = normCos(u.cosmetics);
    head.classList.toggle('has-banner', !!cos.banner);
    head.replaceChildren(...[
      bannerEl(cos.banner),
      customBtn,
      h('div.profile-id',
        h('button.avatar-edit', { type: 'button', title: 'Cambiar foto', 'aria-label': 'Cambiar foto', onClick: () => fileIn.click() }, avatarWithFrame(u, 120, 'xl', { animate: true }), h('span.avatar-cam', { html: icon('camera', 22) })),
        h('div.pf-name', h('h2', u.displayName || u.username), titleEl(cos.title, { height: 30 }), h('p.dim', { style: 'margin:0' }, '@' + u.username),
          h('div.row', { style: 'gap:.5rem;margin-top:.6rem' }, h('span.chip', 'Nivel ' + (u.level ?? 1)), h('span.chip', fmt(u.xp ?? 0) + ' XP'), u.createdAt && h('span.faint.small', 'Desde ' + new Date(u.createdAt).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })))),
        fileIn)].filter(Boolean));   // sin banner bannerEl() es null y replaceChildren pintaría «null»
  }

  /* ── Recorte de foto ── */
  function pickImage(file) {
    if (!/^image\//.test(file.type)) { toast('Ese archivo no es una imagen.', 'err'); return; }
    if (file.size > 12 * 1024 * 1024) { toast('La imagen es demasiado grande (máx. 12 MB).', 'err'); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => openCropper(img, url);
    img.onerror = () => { toast('No se pudo leer la imagen.', 'err'); URL.revokeObjectURL(url); };
    img.src = url;
  }

  function openCropper(img, objUrl) {
    const V = Math.min(280, window.innerWidth - 80);
    const base = V / Math.min(img.naturalWidth, img.naturalHeight);
    let zoom = 1, ox = (V - img.naturalWidth * base) / 2, oy = (V - img.naturalHeight * base) / 2;
    const imgEl = h('img.crop-img', { src: img.src, alt: '', draggable: 'false' });
    const view = h('div.crop-view', { style: { width: V + 'px', height: V + 'px' } }, imgEl, h('div.crop-mask'));
    const slider = h('input', { type: 'range', min: '1', max: '3.5', step: '0.01', value: '1', 'aria-label': 'Zoom' });
    const sc = () => base * zoom;
    function clampPos() {
      const w = img.naturalWidth * sc(), hh = img.naturalHeight * sc();
      ox = Math.min(0, Math.max(V - w, ox)); oy = Math.min(0, Math.max(V - hh, oy));
    }
    function draw() { clampPos(); imgEl.style.cssText = `width:${img.naturalWidth * sc()}px;height:${img.naturalHeight * sc()}px;transform:translate(${ox}px,${oy}px)`; }
    function setZoom(z, cx = V / 2, cy = V / 2) {
      const old = sc(); zoom = Math.min(3.5, Math.max(1, z));
      const k = sc() / old; ox = cx - (cx - ox) * k; oy = cy - (cy - oy) * k; slider.value = zoom; draw();
    }
    slider.addEventListener('input', () => setZoom(+slider.value));
    view.addEventListener('wheel', (e) => { e.preventDefault(); const r = view.getBoundingClientRect(); setZoom(zoom * (e.deltaY < 0 ? 1.08 : 0.92), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    let drag = null;
    view.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, ox, oy }; view.setPointerCapture(e.pointerId); view.classList.add('grab'); });
    view.addEventListener('pointermove', (e) => { if (!drag) return; ox = drag.ox + e.clientX - drag.x; oy = drag.oy + e.clientY - drag.y; draw(); });
    const end = () => { drag = null; view.classList.remove('grab'); };
    view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
    draw();

    openModal({
      title: 'Recorta tu retrato', onClose: () => URL.revokeObjectURL(objUrl),
      content: h('div.center', view, h('div.crop-zoom', h('span', { html: icon('minus', 16) }), slider, h('span', { html: icon('plus', 16) })), h('div.xhint', { style: 'justify-content:center' }, h('span.xchip.xl-chip', icoEl('hand', 14), h('span.xchip-t', 'Arrastra para encuadrar')), h('span.xchip.xl-chip', icoEl('plus', 14), h('span.xchip-t', 'Zoom')), h('span.xchip.xl-chip', icoEl('card', 14), h('span.xchip-t', 'Cuadrada · 256 px')))),
      actions: [{ label: 'Cancelar', kind: 'ghost', value: false }, {
        label: 'Usar esta foto', kind: 'gold', close: false,
        onClick: async (m) => {
          const s = sc();
          const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingQuality = 'high';
          ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 256, 256);
          ctx.drawImage(img, -ox / s, -oy / s, V / s, V / s, 0, 0, 256, 256);
          let dataUrl = canvas.toDataURL('image/webp', 0.86);
          if (!dataUrl.startsWith('data:image/webp')) dataUrl = canvas.toDataURL('image/jpeg', 0.88);
          try { const r = await A.avatar(dataUrl); store.setUser(r.user); paintHead(); toast('Tu nuevo retrato brilla a la luz de las velas.', 'ok'); m.close(true); }
          catch (e) { toastError(e); }
          return false;
        },
      }],
    });
  }

  /* ── Datos ── */
  const dn = h('input.input', { type: 'text', maxlength: '32', id: 'pf-dn', placeholder: 'Cómo te llaman en las mesas' });
  const bio = h('textarea.textarea', { maxlength: '280', id: 'pf-bio', placeholder: 'Unas líneas sobre ti, tu estilo de juego, tu Arcano favorito…' });
  const bioCount = h('small.faint');
  const saveBtn = h('button.btn.gold', { type: 'submit' }, 'Guardar cambios');
  const errData = h('div');
  function fillForm() { dn.value = me().displayName || ''; bio.value = me().bio || ''; bioCount.textContent = `${bio.value.length}/280`; }
  bio.addEventListener('input', () => { bioCount.textContent = `${bio.value.length}/280`; });
  const dataForm = h('form.noir', { novalidate: true }, h('h3.panel-title', 'Tus datos'), errData,
    h('div.field', h('label', { for: 'pf-dn' }, 'Nombre visible'), dn),
    h('div.field', h('label', { for: 'pf-bio' }, 'Biografía'), bio, h('div', { style: 'text-align:right' }, bioCount)),
    h('div.row', { style: 'justify-content:flex-end' }, saveBtn));
  dataForm.addEventListener('submit', busy(saveBtn, async (e) => {
    e.preventDefault(); errData.replaceChildren();
    const displayName = dn.value.trim();
    if (displayName.length > 32) { errData.replaceChildren(h('div.form-error', 'El nombre visible admite hasta 32 caracteres.')); return; }
    try { const r = await A.patchMe({ displayName, bio: bio.value.trim() }); store.setUser(r.user); paintHead(); fillForm(); toast('Cambios guardados.', 'ok'); }
    catch (err) { errData.replaceChildren(h('div.form-error', err.message)); }
  }));

  /* ── Contraseña ── */
  const op = h('input.input', { type: 'password', autocomplete: 'current-password', id: 'pw-old' });
  const np = h('input.input', { type: 'password', autocomplete: 'new-password', id: 'pw-new', placeholder: 'mínimo 8 caracteres' });
  const np2 = h('input.input', { type: 'password', autocomplete: 'new-password', id: 'pw-new2' });
  const errPw = h('div');
  const pwBtn = h('button.btn', { type: 'submit' }, 'Cambiar contraseña');
  const pwForm = h('form.noir', { novalidate: true }, h('h3.panel-title', 'Contraseña'), errPw,
    h('div.field', h('label', { for: 'pw-old' }, 'Contraseña actual'), op),
    h('div.grid-2', h('div.field', h('label', { for: 'pw-new' }, 'Nueva contraseña'), np), h('div.field', h('label', { for: 'pw-new2' }, 'Repite la nueva'), np2)),
    h('div.row', { style: 'justify-content:flex-end' }, pwBtn));
  pwForm.addEventListener('submit', busy(pwBtn, async (e) => {
    e.preventDefault(); errPw.replaceChildren();
    const bad = (m) => errPw.replaceChildren(h('div.form-error', m));
    if (!op.value) return bad('Escribe tu contraseña actual.');
    if (np.value.length < 8) return bad('La nueva contraseña necesita al menos 8 caracteres.');
    if (np.value !== np2.value) return bad('Las contraseñas nuevas no coinciden.');
    try { await A.password(op.value, np.value); op.value = np.value = np2.value = ''; toast('Contraseña actualizada.', 'ok'); }
    catch (err) { bad(err.message); }
  }));

  /* ── Salir ── */
  const outBtn = h('button.btn.crimson', { type: 'button' }, h('span', { html: icon('logout', 18) }), 'Cerrar sesión');
  outBtn.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Cerrar sesión', text: '¿Quieres abandonar la mesa por hoy?', confirmLabel: 'Cerrar sesión', danger: true }))) return;
    try { await A.logout(); } catch {}
    store.setUser(null);
    toast('Hasta la próxima, viajero.', 'info');
    navigate('/login');
  });

  paintHead(); fillForm();
  const qsel = qualitySelector();   // «Calidad gráfica»: Automática / Alta / Media / Baja
  page.append(h('div.page-title', h('h1', 'Tu perfil')), head, custom.el, statsBox, h('section.noir.pf-quality', h('h3.panel-title', 'Calidad gráfica'), qsel.el), dataForm, pwForm, h('div.row.center', { style: 'margin-top:1rem' }, outBtn));
  page.classList.add('stack');

  A.user(me().username).then((r) => { statsBox.replaceChildren(h('h3.panel-title', 'Tus gestas'), statsBlock(r.user?.stats)); })
    .catch((e) => { statsBox.replaceChildren(h('h3.panel-title', 'Tus gestas'), h('p.dim.center', e.message)); });
  return () => qsel.dispose();
}
