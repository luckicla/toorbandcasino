// Mini-diagrama «antes → después» con cartas en miniatura.
import { h, icoEl, miniCard, tagChip, parseCard } from './dom.js';

const WHO = {
  you: { label: 'Tú', ico: 't_self' },
  rival: { label: 'Rival', ico: 't_rival' },
  dealer: { label: 'Banca', ico: 't_dealer' },
  board: { label: 'Mesa', ico: 't_board' },
  deck: { label: 'Mazo', ico: 'deck' },
};
const base = (c) => c.replace(/[*!~]$/, '');

function bjTotal(cards) {
  let t = 0, aces = 0;
  for (const s of cards) {
    const c = parseCard(s);
    if (c.hidden) return null;
    if (c.r === 'A') { aces++; t += 11; } else t += 'JQK'.includes(c.r) ? 10 : Number(c.r);
  }
  while (t > 21 && aces) { t -= 10; aces--; }
  return t;
}

function hand(cards, other, kind, tot, showTot) {
  const wrap = h('span.dg-hand');
  const row = h('span.dg-cards');
  const otherBase = new Set(other.map(base));
  for (const c of cards) {
    const mark = kind === 'before' ? (otherBase.has(base(c)) ? '' : 'gone') : (otherBase.has(base(c)) ? '' : 'new');
    row.append(miniCard(c, mark));
  }
  wrap.append(row);
  if (showTot) {
    const t = tot ?? bjTotal(cards);
    if (t != null) wrap.append(h('span.dg-tot' + (t > 21 ? '.bust' : t === 21 ? '.max' : ''), t > 21 ? `${t} ✗` : String(t)));
  }
  return wrap;
}

/** lanes: salida de arcanaVisual().demo. mode: 'bj' | 'holdem'. */
export function renderDemo(lanes, { mode = 'bj', skip = null } = {}) {
  const root = h('div.dg', { 'aria-hidden': 'true' });
  for (const l of lanes) {
    const who = WHO[l.who] || WHO.you;
    const hasCards = l.before.length || l.after.length;
    const same = l.before.join(' ') === l.after.join(' ');
    const row = h('div.dg-lane.w-' + l.who);
    row.append(h('span.dg-who', { title: who.label }, icoEl(who.ico, 13), h('span.dg-wl', who.label)));
    const body = h('span.dg-body');
    if (hasCards) {
      const totalsOn = mode === 'bj' && ['you', 'rival', 'dealer'].includes(l.who);
      const tb = l.opts?.tot?.[0], ta = l.opts?.tot?.[1];
      if (same) body.append(hand(l.after, l.before, 'after', ta, totalsOn));
      else {
        body.append(hand(l.before, l.after, 'before', tb, totalsOn));
        body.append(h('span.dg-arrow', { html: '<svg viewBox="0 0 24 12" width="22" height="11" aria-hidden="true"><path d="M1 6h19M15 1.500L21 6l-6 4.500" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/></svg>' }));
        body.append(hand(l.after.length ? l.after : [], l.before, 'after', ta, totalsOn));
        if (!l.after.length) body.append(h('span.dg-empty', '∅'));
      }
    }
    const fx = hasCards && skip ? l.fx.filter((t) => !skip.has(t.label)) : l.fx; // sin repetir lo que ya dicen las etiquetas
    if (fx.length) body.append(h('span.dg-fx', fx.map((t) => tagChip(t, { size: 12, cls: 'mini' }))));
    row.append(body);
    root.append(row);
  }
  return root;
}
