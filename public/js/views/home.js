// Hub principal: menú de videojuego.
import { A } from '../api.js';
import { store } from '../store.js';
import { socket } from '../socket.js';
import { logoSVG, arcanaImg, arcanaOf } from '../assets.js';
import { h, fromHTML, countTo, toast, toastError, fmt, sleep, reducedMotion } from '../ui.js';
import { icon, coin } from '../icons.js';
import { avatarWithFrame, titleEl } from '../cosmeticsui.js';
import { tiradaLegend } from '../explain/legend.js';
import { ensureExplainCss } from '../tooltip.js';

export const title = '';

function greeting() {
  const hr = new Date().getHours();
  return hr < 6 ? 'La noche es larga' : hr < 13 ? 'Buenos días' : hr < 21 ? 'Buenas tardes' : 'Buenas noches';
}

export async function mount(root, { navigate }) {
  ensureExplainCss();
  const u = () => store.user;
  const disposers = [];

  /* ── Jugador ── */
  const balNum = h('b.big-num', '0');
  const dailyBtn = h('button.btn.crimson.block.daily', { type: 'button' });
  const player = h('section.noir.home-player');
  function paintPlayer() {
    const me = u(); if (!me) return;
    const claimed = store.dailyClaimedToday;
    dailyBtn.classList.toggle('ready', !claimed);
    dailyBtn.replaceChildren(...(claimed ? [] : [h('i.daily-glow', { 'aria-hidden': 'true' })]), h('span', { html: icon('candle', 20) }), claimed ? 'Ofrenda recibida hoy' : 'Ofrenda diaria · +250');
    player.replaceChildren(
      h('div.player-id', avatarWithFrame(me, 84, 'xl', { animate: true }),
        h('div.player-name', h('small.caps.dim', greeting()), h('h2', me.displayName || me.username), me.cosmetics?.title ? titleEl(me.cosmetics.title, { height: 24 }) : null, h('div.row', { style: 'gap:.5rem' }, h('span.chip', 'Nivel ' + (me.level ?? 1)), h('span.faint.small', '@' + me.username)))),
      h('div.player-bal', h('span.caps.small.dim', 'Tus Óbolos'), h('div.big-bal', h('span.coin-ico', { html: coin(34) }), balNum)),
      dailyBtn);
    countTo(balNum, me.balance ?? 0, 900);
  }
  dailyBtn.addEventListener('click', async () => {
    if (dailyBtn.disabled) return;
    dailyBtn.disabled = true;
    try {
      const r = await A.daily();
      store.setBalance(r.balance); store.markDaily();
      toast(`Los espíritus te dejan ${fmt(r.amount)} Óbolos.`, 'ok');
      coinBurst(dailyBtn);
    } catch (e) {
      if (e.status === 409) { store.markDaily(); toast('Ya recibiste la ofrenda de hoy. Vuelve mañana.', 'info'); } else toastError(e);
    } finally { dailyBtn.disabled = false; paintPlayer(); }
  });
  paintPlayer();
  disposers.push(store.subscribe((me) => { if (me) countTo(balNum, me.balance ?? 0, 700); }));

  /* ── Menú central ── */
  const tile = (href, ico, name, sub) => h('a.tile.noir', { href }, h('span.tile-ico', { html: icon(ico, 38) }), h('span.tile-name', name), h('small', sub));
  const center = h('section.home-center',
    fromHTML(logoSVG(), 'home-logo'),
    h('a.play-big', { href: '#/play' },
      h('span.play-rays'), h('span.play-glow'), h('span.play-plate', h('span.play-corners'), h('span.play-sub', '✦ Siéntate a la mesa ✦'), h('span.play-main', 'Jugar'), h('span.play-eye', { html: '<svg viewBox="0 0 48 20" aria-hidden="true"><path d="M2 10C10 2 38 2 46 10C38 18 10 18 2 10Z" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="24" cy="10" r="5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="24" cy="10" r="2" fill="currentColor"/></svg>' }), h('span.play-shine'))),
    h('div.tiles',
      tile('#/shop', 'pack', 'Tienda', 'Sobres de Arcanos'),
      tile('#/collection', 'cards', 'Colección', 'Tu Tirada y tus cartas'),
      tile('#/friends', 'friends', 'Amigos', 'Compañeros de mesa'),
      tile('#/profile', 'eye', 'Perfil', 'Tu retrato y tus gestas')));

  /* ── Tirada + amigos ── */
  const spread = h('div.spread');
  const friendsBox = h('div.friend-mini');
  const side = h('aside.home-side',
    h('section.noir', h('h3.panel-title', 'Tu Tirada'), spread, tiradaLegend(), h('a.btn.sm.ghost.block', { href: '#/collection', style: 'margin-top:1rem' }, 'Cambiar Tirada')),
    h('section.noir', h('h3.panel-title', 'Conectados'), friendsBox));

  root.append(h('div.page.home', h('div.home-grid', player, center, side)));

  const paintSpread = (ids) => {
    spread.replaceChildren(...[0, 1, 2].map((i) => {
      const id = ids[i];
      if (!id) return h('a.spread-slot.empty', { href: '#/collection', title: 'Hueco vacío' }, h('span', { html: icon('plus', 26) }));
      const a = arcanaOf(id);
      return h('a.spread-slot', { href: '#/collection', title: a.name }, h('div.spread-card', arcanaImg(id)), h('small', a.name));
    }));
  };
  paintSpread([]);

  let friends = [];
  const paintFriends = () => {
    const merged = friends.map((f) => { const p = socket.presence.get(f.username); return p ? { ...f, online: p.online, roomId: p.roomId } : f; });
    const on = merged.filter((f) => f.online);
    friendsBox.replaceChildren(...[
      !merged.length ? h('p.dim.center.small', 'Aún no tienes amigos. ', h('a', { href: '#/friends' }, 'Busca compañeros.'))
        : !on.length ? h('p.dim.center.small', 'Ningún amigo conectado ahora mismo.')
          : on.slice(0, 5).map((f) => h('a.fm-row', { href: '#/u/' + encodeURIComponent(f.username) }, avatarWithFrame(f, 36, '', { animate: false }), h('span.grow', h('b', f.displayName || f.username), h('small.dim', f.roomId ? 'En una mesa' : 'En el menú')), h('span.dot.on'))),
    ].flat());
  };
  disposers.push(socket.onPresence(paintFriends));
  paintFriends();

  // Datos asíncronos (sin bloquear el menú)
  A.collection().then((c) => paintSpread(c.loadout || [])).catch(() => {});
  A.friends().then((r) => { friends = r.friends || []; paintFriends(); }).catch(() => {});
  import('../tutorial/index.js').then((t) => t.hubHook(root, { navigate })).catch((e) => console.warn('[tutorial]', e)); // botón «Cómo se juega» + tutorial de la primera vez

  return () => disposers.forEach((d) => d());
}

async function coinBurst(from) {
  if (reducedMotion()) return;
  const r = from.getBoundingClientRect();
  for (let i = 0; i < 14; i++) {
    const c = h('span.coin-fly', { html: coin(22), style: { left: r.left + r.width / 2 + 'px', top: r.top + r.height / 2 + 'px' } });
    document.body.append(c);
    const dx = (Math.random() - 0.5) * 260, dy = -90 - Math.random() * 190;
    c.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 }, { transform: `translate(calc(-50% + ${dx * .6}px), calc(-50% + ${dy}px)) scale(1.1)`, opacity: 1, offset: .5 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 220}px)) scale(.8) rotate(540deg)`, opacity: 0 }], { duration: 1100 + Math.random() * 400, easing: 'cubic-bezier(.3,.6,.4,1)', delay: i * 30 }).finished.then(() => c.remove(), () => c.remove());
    await sleep(10);
  }
}
