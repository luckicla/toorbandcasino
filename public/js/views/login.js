// Entrada ritual: logo con rayos giratorios + formulario de acceso / registro.
import { A, BACKEND_NOTICE } from '../api.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { logoSVG } from '../assets.js';
import { h, fromHTML, toast } from '../ui.js';
import { icon, candle } from '../icons.js';

export const title = 'Entrar';

const USER_RE = /^[a-zA-Z0-9_]{3,20}$/;

export function mount(root) {
  let mode = 'login';

  const user = h('input.input', { id: 'lg-user', type: 'text', name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: '20', placeholder: 'tu nombre en el registro' });
  const pass = h('input.input', { id: 'lg-pass', type: 'password', name: 'password', autocomplete: 'current-password', placeholder: 'mínimo 8 caracteres' });
  const pass2 = h('input.input', { id: 'lg-pass2', type: 'password', name: 'password2', autocomplete: 'new-password', placeholder: 'repite la contraseña' });
  const eUser = h('div.err-msg'), ePass = h('div.err-msg'), ePass2 = h('div.err-msg');
  const eye = h('button.icon-btn.eye', { type: 'button', 'aria-label': 'Mostrar contraseña', html: icon('eye', 20), onClick: () => {
    const show = pass.type === 'password';
    pass.type = show ? 'text' : 'password'; pass2.type = pass.type;
    eye.style.color = show ? 'var(--gold-hi)' : '';
  } });
  const fPass2 = h('div.field', { hidden: true }, h('label', { for: 'lg-pass2' }, 'Repite la contraseña'), pass2, ePass2);
  const errBox = h('div');
  const submit = h('button.btn.gold.lg.block', { type: 'submit' }, 'Cruzar el umbral');
  const note = h('p.login-switch.dim.center');

  const tabLogin = h('button', { type: 'button', class: 'on', onClick: () => setMode('login') }, 'Entrar');
  const tabReg = h('button', { type: 'button', onClick: () => setMode('register') }, 'Inscribirse');

  const form = h('form.login-form', { novalidate: true, autocomplete: 'on' },
    h('div.field', h('label', { for: 'lg-user' }, 'Nombre de usuario'), user, eUser),
    h('div.field', h('label', { for: 'lg-pass' }, 'Contraseña'), h('div.pass-wrap', pass, eye), ePass),
    fPass2, errBox, submit, note);

  function setMode(m) {
    mode = m;
    tabLogin.classList.toggle('on', m === 'login'); tabReg.classList.toggle('on', m === 'register');
    fPass2.hidden = m === 'login';
    pass.autocomplete = m === 'login' ? 'current-password' : 'new-password';
    submit.textContent = m === 'login' ? 'Cruzar el umbral' : 'Sellar el pacto';
    note.textContent = m === 'login' ? 'Al inscribirte recibirás 1000 Óbolos y tres Arcanos de regalo.' : 'Nombre: 3–20 letras, números o guion bajo. Contraseña: mínimo 8.';
    errBox.replaceChildren(); eUser.textContent = ePass.textContent = ePass2.textContent = '';
    for (const i of [user, pass, pass2]) i.classList.remove('bad', 'good');
  }

  function validate(showAll = true) {
    let ok = true;
    const u = user.value.trim();
    const set = (inp, el, msg) => { el.textContent = msg; inp.classList.toggle('bad', !!msg); inp.classList.toggle('good', !msg && !!inp.value); if (msg) ok = false; };
    set(user, eUser, !u ? 'Escribe tu nombre de usuario.' : !USER_RE.test(u) ? 'Solo letras, números y _ (3 a 20 caracteres).' : '');
    set(pass, ePass, !pass.value ? 'Escribe tu contraseña.' : mode === 'register' && pass.value.length < 8 ? 'La contraseña necesita al menos 8 caracteres.' : '');
    if (mode === 'register') set(pass2, ePass2, pass2.value !== pass.value ? 'Las contraseñas no coinciden.' : '');
    return ok;
  }
  for (const i of [user, pass, pass2]) i.addEventListener('blur', () => { if (i.value) validate(); });
  for (const i of [user, pass, pass2]) i.addEventListener('input', () => { if (i.classList.contains('bad')) validate(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.replaceChildren();
    if (!validate()) return;
    submit.disabled = true; submit.classList.add('is-busy');
    try {
      const { user: u } = mode === 'login' ? await A.login(user.value.trim(), pass.value) : await A.register(user.value.trim(), pass.value);
      store.setUser(u);
      toast(mode === 'login' ? `Bienvenido de vuelta, ${u.displayName || u.username}.` : 'El pacto está sellado. Que los Arcanos te sean propicios.', 'ok');
      navigate('/');
    } catch (err) {
      errBox.replaceChildren(h('div.form-error', h('span', { html: icon('skull', 20) }), err.message));
      submit.disabled = false; submit.classList.remove('is-busy');
    }
  });

  setMode('login');
  if (BACKEND_NOTICE) {
    // Publicado sin configurar Supabase: avisamos y no dejamos enviar el formulario.
    errBox.replaceChildren(h('div.form-error', { role: 'alert' }, h('span', { html: icon('skull', 20) }), BACKEND_NOTICE));
    submit.disabled = true;
    tabReg.disabled = true;
  }

  const el = h('div.login',
    h('div.login-rays', h('i'), h('i'), h('i.halo')),
    h('div.login-candle.l', { html: candle(120) }), h('div.login-candle.r', { html: candle(120) }),
    h('div.login-center',
      h('h1.sr', 'Toorband Casino'),
      fromHTML(logoSVG(), 'login-logo'),
      h('div.divider', h('i')),
      h('div.login-card.noir', h('div.tabs', tabLogin, tabReg), form),
      h('p.login-foot', 'Juego de cartas con moneda ficticia. ', h('b', 'Sin dinero real, nunca.')),
    ));
  root.append(el);
  setTimeout(() => user.focus({ preventScroll: true }), 900);
}
