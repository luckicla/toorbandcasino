// Salas online: lista pública (con refresco), crear sala y unirse por código.
import { A } from '../api.js';
import { store } from '../store.js';
import { h, toast, toastError, openModal, loading, errorState, emptyState, fmt, copyText, busy } from '../ui.js';
import { icon, coin } from '../icons.js';
import { icoEl } from '../explain/dom.js';
import { ensureExplainCss } from '../tooltip.js';
import { revealPicker, revealChip, normReveal } from '../reveal.js';
import { deckPicker, deckChip, loadMyDecks, loadRoomDeckArt, roomDeckReady, sameDeck } from '../roomdeck.js';
import { equippedDeck } from '../decks.js';
import { omenSwitch, omenChip } from '../omenopt.js';

export const title = 'Salas';

export const STAKES = {
  low: { label: 'Bajas', bj: '10 – 100', holdem: '5 / 10', rl: '10', buyin: 1000 },
  mid: { label: 'Medias', bj: '50 – 500', holdem: '25 / 50', rl: '50', buyin: 5000 },
  high: { label: 'Altas', bj: '250 – 2.500', holdem: '125 / 250', rl: '250', buyin: 25000 },
};
const MODE_NAME = { blackjack: 'Blackjack', holdem: "Texas Hold'em", roulette: 'Ruleta' };
const stakeText = (mode, st) => (mode === 'roulette' ? `Ficha mínima ${st.rl}` : mode === 'holdem' ? st.holdem : st.bj);

export function mount(root, { query, navigate }) {
  ensureExplainCss();
  let filter = query.mode in MODE_NAME ? query.mode : 'all';
  let rooms = null, error = null, timer = 0, alive = true, updated = 0;

  const listBox = h('div.rooms-list');
  const stamp = h('small.faint');
  const seg = h('div.seg');
  const codeIn = h('input.input.code-in', { type: 'text', maxlength: '12', placeholder: 'CÓDIGO', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Código de sala' });
  const codeBtn = h('button.btn.sm', { type: 'button' }, 'Unirse');
  const refreshBtn = h('button.icon-btn', { type: 'button', title: 'Actualizar', 'aria-label': 'Actualizar', html: icon('refresh', 20), onClick: () => load(true) });

  const paintSeg = () => seg.replaceChildren(...[['all', 'Todas'], ['blackjack', 'Blackjack'], ['holdem', "Hold'em"], ['roulette', 'Ruleta']].map(([k, l]) =>
    h('button', { type: 'button', class: filter === k ? 'on' : '', onClick: () => { filter = k; paintSeg(); paintList(); history.replaceState(null, '', '#/rooms' + (k === 'all' ? '' : '?mode=' + k)); } }, l)));

  function sit(room) {
    const need = STAKES[room.stakes]?.buyin ?? 0;
    if ((store.user?.balance ?? 0) < need) { toast(`Necesitas ${fmt(need)} Óbolos para sentarte (entrada).`, 'warn'); return; }
    if (room.players >= room.maxPlayers) { toast('La sala está llena.', 'warn'); return; }
    navigate('/table/' + encodeURIComponent(room.id));
  }

  function roomRow(r) {
    const st = STAKES[r.stakes] || STAKES.low;
    const full = r.players >= r.maxPlayers;
    const seats = h('span.seats', ...Array.from({ length: r.maxPlayers }, (_, i) => h('i', { class: i < r.players ? 'on' : '' })));
    return h('article.room.noir', { class: full ? 'full' : '', 'data-room': r.id, 'data-code': r.code || null },
      h('div.room-main', h('div.room-name', h('h3', r.name), h('span.chip' + (r.mode === 'blackjack' || r.mode === 'roulette' ? '.crimson' : ''), MODE_NAME[r.mode] || r.mode)),
        h('div.room-meta', h('span', { title: 'Jugadores' }, h('span', { html: icon('user', 16) }), `${r.players}/${r.maxPlayers}`), seats,
          h('span', { title: 'Apuestas' }, `Apuestas ${st.label.toLowerCase()} · ${stakeText(r.mode, st)}`),
          h('span.obolos', { title: 'Entrada' }, h('span.coin-ico', { html: coin(16) }), fmt(st.buyin)), r.mode === 'roulette' ? null : revealChip(r.reveal, r.mode), r.mode !== 'roulette' && r.deck && roomDeckReady() ? deckChip(r.deck) : null, r.mode === 'roulette' ? null : omenChip(r.omen))),
      h('button.btn.sm' + (full ? '' : '.gold'), { type: 'button', disabled: full, onClick: () => sit(r) }, full ? 'Llena' : 'Sentarse'));
  }

  function paintList() {
    if (error && !rooms) { listBox.replaceChildren(errorState(error, () => load(true))); return; }
    if (!rooms) { listBox.replaceChildren(loading('Buscando mesas en la penumbra…')); return; }
    const shown = rooms.filter((r) => filter === 'all' || r.mode === filter);
    listBox.replaceChildren(...(shown.length ? shown.map(roomRow) : [emptyState('No hay mesas públicas abiertas.', 'Sé el primero: crea una sala e invita a tus amigos.', h('button.btn.gold.sm', { type: 'button', onClick: createRoom }, 'Crear sala'))]));
  }

  async function load(manual = false) {
    if (manual) refreshBtn.classList.add('spin');
    try { const r = await A.rooms(); rooms = r.rooms || []; error = null; updated = Date.now(); }
    catch (e) { error = e; if (manual || rooms) toastError(e); }
    refreshBtn.classList.remove('spin');
    if (alive) { paintList(); stamp.textContent = updated ? 'Actualizado ' + new Date(updated).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''; }
  }

  const joinCode = busy(codeBtn, async () => {
    const c = codeIn.value.trim().toUpperCase();
    if (!c) { codeIn.focus(); return; }
    try { const { room } = await A.roomByCode(c); navigate('/table/' + encodeURIComponent(room.id)); }
    catch (e) { toast(e.status === 404 ? 'Ese código no corresponde a ninguna sala.' : e.message, 'err'); }
  });
  codeBtn.addEventListener('click', joinCode);
  codeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') joinCode(); });
  codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });

  function createRoom() {
    const f = { name: '', mode: filter === 'holdem' || filter === 'roulette' ? filter : 'blackjack', private: false, maxPlayers: 5, stakes: 'low', bots: true, reveal: null, revealTouched: false, deck: equippedDeck(), omen: false };
    f.reveal = normReveal(f.mode, null);
    const nameIn = h('input.input', { type: 'text', maxlength: '32', placeholder: 'La Mesa del Cuervo', autofocus: true });
    nameIn.value = f.name;
    const mkSeg = (key, opts) => { const s = h('div.seg.fill'); const p = () => s.replaceChildren(...opts.map(([k, l]) => h('button', { type: 'button', class: f[key] === k ? 'on' : '', onClick: () => { f[key] = k; p(); upd(); } }, l))); p(); return s; };
    const modeSeg = mkSeg('mode', [['blackjack', 'Blackjack'], ['holdem', "Hold'em"], ['roulette', 'Ruleta']]);
    const stakeSeg = mkSeg('stakes', [['low', 'Bajas'], ['mid', 'Medias'], ['high', 'Altas']]);
    const revealSel = revealPicker(f.reveal, (v) => { f.reveal = v; f.revealTouched = true; });
    const deckSel = deckPicker({ value: f.deck, onChange: (d) => { f.deck = d; } });
    loadMyDecks().then(({ owned }) => { deckSel.setOwned(owned); f.deck = deckSel.value; }).catch(() => {});
    const maxSel = h('select.select', { onChange: () => { f.maxPlayers = +maxSel.value; } });
    const info = h('div.xhint.xstakes');
    const err = h('div');
    const cardOnly = [];
    let botsChk = h('span');
    const chk = (key, label, sub) => { const i = h('input', { type: 'checkbox', checked: f[key], onChange: () => { f[key] = i.checked; } }); return h('label.switch', i, h('span.track'), h('span', label, sub && h('small.faint', ' ' + sub))); };
    function upd() {
      if (!f.revealTouched) { f.reveal = normReveal(f.mode, null); revealSel.set(f.reveal); } // sin elegir: sigue el valor por defecto del juego
      const max = f.mode === 'holdem' ? 9 : f.mode === 'roulette' ? 8 : 6;
      const rl = f.mode === 'roulette'; // la ruleta no tiene cartas, barajas, presagio ni bots
      for (const n of cardOnly) n.hidden = rl;
      botsChk.hidden = rl;
      f.maxPlayers = Math.min(f.maxPlayers, max);
      maxSel.replaceChildren(...Array.from({ length: max - 1 }, (_, i) => h('option', { value: i + 2, selected: i + 2 === f.maxPlayers }, `${i + 2} jugadores`)));
      const st = STAKES[f.stakes];
      const c = (ic, t, cls = '') => h('span.xchip.xl-chip' + (cls ? '.' + cls : ''), icoEl(ic, 14), h('span.xchip-t', t));
      info.replaceChildren(c(f.mode === 'holdem' ? 'blind' : 'bet', `${f.mode === 'holdem' ? 'Ciegas' : f.mode === 'roulette' ? 'Ficha mínima' : 'Apuesta'} ${f.mode === 'roulette' ? st.rl : f.mode === 'holdem' ? st.holdem : st.bj}`), c('coin', `Entrada ${fmt(st.buyin)}`), c('refund', 'Se devuelve al salir', 'good'));
    }
    const co = (n) => { cardOnly.push(n); return n; };
    upd();
    const body = h('form', { onSubmit: (e) => e.preventDefault() }, err,
      h('div.field', h('label', 'Nombre de la sala'), nameIn),
      h('div.field', h('span.field-label', 'Juego'), modeSeg),
      h('div.grid-2', h('div.field', h('label', 'Máx. jugadores'), maxSel), h('div.field', h('span.field-label', 'Apuestas'), stakeSeg)),
      info,
      co(h('div.field', h('span.field-label', 'Cartas de los rivales'), revealSel)),
      co(h('div.field', h('span.field-label', 'Diseño de las cartas'), deckSel)),
      co(h('div.field', omenSwitch(f.omen, (v) => { f.omen = v; }))),
      h('div.row.between', { style: 'margin-top:1rem' }, chk('private', 'Sala privada', '(solo con código)'), (botsChk = chk('bots', 'Con bots', '(rellenan los asientos libres)'))));
    upd();
    const m = openModal({
      title: 'Crear sala', content: body,
      actions: [{ label: 'Cancelar', kind: 'ghost', close: true, value: false }, {
        label: 'Abrir sala', kind: 'gold', close: false,
        onClick: async () => {
          const name = nameIn.value.trim();
          err.replaceChildren();
          if (name.length < 2) { err.replaceChildren(h('div.form-error', 'Ponle un nombre a la sala (2 a 32 caracteres).')); nameIn.focus(); return false; }
          if ((store.user?.balance ?? 0) < STAKES[f.stakes].buyin) { err.replaceChildren(h('div.form-error', `Necesitas ${fmt(STAKES[f.stakes].buyin)} Óbolos para la entrada.`)); return false; }
          try {
            const { room } = await A.createRoom(f.mode === 'roulette' ? { name, mode: 'roulette', private: f.private, maxPlayers: f.maxPlayers, stakes: f.stakes } : { name, mode: f.mode, private: f.private, maxPlayers: f.maxPlayers, stakes: f.stakes, bots: f.bots, reveal: f.reveal, omen: f.omen, ...(sameDeck(f.deck, equippedDeck()) ? {} : { deck: f.deck }) });
            m.close(true);
            if (room.private && room.code) showCode(room); else navigate('/table/' + encodeURIComponent(room.id));
          } catch (e) { err.replaceChildren(h('div.form-error', e.message)); return false; }
          return false;
        },
      }],
    });
  }

  function showCode(room) {
    const m = openModal({
      title: 'Sala privada creada', dismissible: false,
      content: h('div.center', h('p.dim', 'Comparte este código con quien quieras a tu mesa:'), h('div.code-big', room.code),
        h('button.btn.sm', { type: 'button', onClick: async () => toast((await copyText(room.code)) ? 'Código copiado.' : 'No se pudo copiar.', 'ok') }, h('span', { html: icon('copy', 16) }), 'Copiar código')),
      actions: [{ label: 'Entrar a la sala', kind: 'gold', onClick: () => navigate('/table/' + encodeURIComponent(room.id)) }],
    });
  }

  root.append(h('div.page',
    h('div.page-title', h('h1', 'Salas'),
      h('ol.xs.compact', [['door', 'Elige una mesa'], ['coin', 'Entrada en Óbolos'], ['card', 'Juega con tu Tirada'], ['refund', 'Al salir recuperas la entrada']].map(([i, t]) => h('li', icoEl(i, 18), h('span', t))))),
    h('div.rooms-bar.noir', h('div.rooms-bar-l', seg, refreshBtn, stamp),
      h('div.rooms-bar-r', h('div.code-join', codeIn, codeBtn), h('button.btn.gold.sm', { type: 'button', onClick: createRoom }, h('span', { html: icon('plus', 16) }), 'Crear sala'))),
    listBox));
  paintSeg(); paintList(); load();
  loadRoomDeckArt().then(() => { if (alive) paintList(); }).catch(() => {}); // nombres y dorsos de las barajas de las salas
  timer = setInterval(() => { if (!document.hidden) load(); }, 5000);
  return () => { alive = false; clearInterval(timer); };
}
