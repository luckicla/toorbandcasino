// Tienda y colección: abrir sobres, mejorar, crear. Todo en transacciones atómicas.
import { randomInt } from 'node:crypto';
import { q, tx, addItem, getItems } from './db.js';
import { HttpError } from './http.js';
import { ARCANA, BY_ID } from '../shared/arcana.js';
import { PACKS, PACKS_BY_ID, ECONOMY, RARITY_ORDER, publicPack } from '../shared/packs.js';

const RNG_RANGE = 2 ** 32;
/** Float en [0,1) con CSPRNG. */
export const secureRandom = () => randomInt(0, RNG_RANGE) / RNG_RANGE;
export const secureInt = (min, max) => randomInt(min, max + 1); // inclusivo

function weighted(entries, rnd) {
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let x = rnd() * total;
  for (const [k, w] of entries) { if ((x -= w) < 0) return k; }
  return entries[entries.length - 1][0];
}

const byRarity = (r) => ARCANA.filter((a) => a.rarity === r);

function rollRarity(pack, rnd, minRarity = null) {
  const min = minRarity ? RARITY_ORDER.indexOf(minRarity) : 0;
  const entries = RARITY_ORDER.map((r, i) => [r, i >= min && byRarity(r).length ? pack.odds[r] : 0]);
  return weighted(entries, rnd);
}

function rollItem(pack, rnd, rint) {
  const kind = weighted([['polvo', 70], ['glifo_menor', 22], ['glifo_mayor', 8]], rnd);
  const qty = kind === 'polvo' ? rint(pack.dust[0], pack.dust[1]) : 1;
  return { kind: 'item', id: kind, qty };
}

/** Tirada pura (sin BD) de un sobre. Exportada para tests. */
export function rollPack(pack, rnd = secureRandom, rint = secureInt) {
  const slots = [];
  const guaranteedAt = pack.guarantee ? rint(0, pack.cards - 1) : -1;
  for (let i = 0; i < pack.cards; i++) {
    if (i === guaranteedAt) {
      const rarity = rollRarity(pack, rnd, pack.guarantee.minRarity);
      slots.push({ type: 'card', rarity });
    } else if (rnd() < pack.itemChance) {
      slots.push({ type: 'item', ...rollItem(pack, rnd, rint) });
    } else {
      slots.push({ type: 'card', rarity: rollRarity(pack, rnd) });
    }
  }
  return slots.map((s) => {
    if (s.type === 'item') return { kind: 'item', id: s.id, qty: s.qty };
    const list = byRarity(s.rarity);
    const card = list[rint(0, list.length - 1)];
    return { kind: 'arcana', id: card.id, foil: rnd() < ECONOMY.foilChance };
  });
}

export function cardRow(userId, id) {
  return q('SELECT card_id, level, copies, foil FROM user_cards WHERE user_id = ? AND card_id = ?').get(userId, id);
}
export const cardShape = (r) => ({ id: r.card_id, level: r.level, copies: r.copies, foil: !!r.foil });

export const listPacks = () => PACKS.map(publicPack);

/** Añade un arcano a la colección aplicando la regla de duplicados. */
export function grantCard(userId, id, foil) {
  const meta = BY_ID[id];
  const row = cardRow(userId, id);
  if (!row) {
    q('INSERT INTO user_cards (user_id, card_id, level, copies, foil) VALUES (?, ?, 1, 0, ?)').run(userId, id, foil ? 1 : 0);
    return { kind: 'arcana', id, foil: !!foil, isNew: true, dupe: false };
  }
  if (foil && !row.foil) q('UPDATE user_cards SET foil = 1 WHERE user_id = ? AND card_id = ?').run(userId, id);
  if (row.level >= ECONOMY.maxLevel) {
    const dust = ECONOMY.dupeDust[meta.rarity] || 0;
    addItem(userId, 'polvo', dust);
    return { kind: 'arcana', id, foil: !!foil, isNew: false, dupe: true, dust };
  }
  q('UPDATE user_cards SET copies = copies + 1 WHERE user_id = ? AND card_id = ?').run(userId, id);
  return { kind: 'arcana', id, foil: !!foil, isNew: false, dupe: true };
}

export function openPack(userId, packId, rnd = secureRandom, rint = secureInt) {
  const pack = PACKS_BY_ID[packId];
  if (!pack) throw new HttpError(404, 'Sobre desconocido');
  return tx(() => {
    const paid = q('UPDATE users SET balance = balance - ? WHERE id = ? AND balance >= ?').run(pack.price, userId, pack.price);
    if (paid.changes !== 1) throw new HttpError(402, 'No tienes suficientes Óbolos');
    const rolled = rollPack(pack, rnd, rint);
    const items = [];
    for (const r of rolled) {
      if (r.kind === 'item') { addItem(userId, r.id, r.qty); items.push(r); }
      else items.push(grantCard(userId, r.id, r.foil));
    }
    const balance = q('SELECT balance FROM users WHERE id = ?').get(userId).balance;
    return { items, balance };
  });
}

export function getCollection(userId) {
  const cards = q('SELECT card_id, level, copies, foil FROM user_cards WHERE user_id = ? ORDER BY card_id').all(userId).map(cardShape);
  return { cards, items: getItems(userId), loadout: getLoadout(userId) };
}

export function getLoadout(userId) {
  const r = q('SELECT cards FROM loadouts WHERE user_id = ?').get(userId);
  let ids = [];
  try { ids = JSON.parse(r?.cards || '[]'); } catch { ids = []; }
  const owned = new Set(q('SELECT card_id FROM user_cards WHERE user_id = ?').all(userId).map((x) => x.card_id));
  return ids.filter((id) => typeof id === 'string' && owned.has(id)).slice(0, 3);
}

export function setLoadout(userId, ids) {
  if (!Array.isArray(ids) || ids.length > 3) throw new HttpError(400, 'La Tirada admite hasta 3 arcanos');
  const seen = new Set();
  for (const id of ids) {
    if (typeof id !== 'string' || !BY_ID[id]) throw new HttpError(400, 'Arcano desconocido');
    if (seen.has(id)) throw new HttpError(400, 'No repitas arcanos en la Tirada');
    seen.add(id);
  }
  return tx(() => {
    for (const id of ids) if (!cardRow(userId, id)) throw new HttpError(400, 'No posees ese arcano');
    q(`INSERT INTO loadouts (user_id, cards) VALUES (?, ?)
       ON CONFLICT(user_id) DO UPDATE SET cards = excluded.cards`).run(userId, JSON.stringify(ids));
    return ids;
  });
}

/** Loadout con niveles, para sentarse en una mesa. */
export function loadoutWithLevels(userId) {
  return getLoadout(userId).map((id) => ({ id, level: cardRow(userId, id)?.level || 1 }));
}

export function upgradeCard(userId, id) {
  if (typeof id !== 'string' || !BY_ID[id]) throw new HttpError(400, 'Arcano desconocido');
  return tx(() => {
    const row = cardRow(userId, id);
    if (!row) throw new HttpError(404, 'No posees ese arcano');
    if (row.level >= ECONOMY.maxLevel) throw new HttpError(409, 'Ese arcano ya está al nivel máximo');
    const req = ECONOMY.upgrade[row.level];
    const items = getItems(userId);
    if (row.copies < req.copies) throw new HttpError(402, `Necesitas ${req.copies} copias extra`);
    if (items[req.item] < req.qty) throw new HttpError(402, `Necesitas ${req.qty} ${req.item.replace('_', ' ')}`);
    q('UPDATE user_cards SET level = level + 1, copies = copies - ? WHERE user_id = ? AND card_id = ?').run(req.copies, userId, id);
    q('UPDATE user_items SET qty = qty - ? WHERE user_id = ? AND item_id = ?').run(req.qty, userId, req.item);
    return { card: cardShape(cardRow(userId, id)), items: getItems(userId) };
  });
}

export function craftCard(userId, id) {
  if (typeof id !== 'string' || !BY_ID[id]) throw new HttpError(400, 'Arcano desconocido');
  const cost = ECONOMY.craftCost[BY_ID[id].rarity];
  if (!cost) throw new HttpError(400, 'Arcano no fabricable');
  return tx(() => {
    const row = cardRow(userId, id);
    if (row && row.level >= ECONOMY.maxLevel) throw new HttpError(409, 'Ese arcano ya está al nivel máximo');
    if (getItems(userId).polvo < cost) throw new HttpError(402, `Necesitas ${cost} de polvo`);
    q('UPDATE user_items SET qty = qty - ? WHERE user_id = ? AND item_id = ?').run(cost, userId, 'polvo');
    if (row) q('UPDATE user_cards SET copies = copies + 1 WHERE user_id = ? AND card_id = ?').run(userId, id);
    else q('INSERT INTO user_cards (user_id, card_id, level, copies, foil) VALUES (?, ?, 1, 0, 0)').run(userId, id);
    return { card: cardShape(cardRow(userId, id)), items: getItems(userId) };
  });
}

/** Regalo inicial: n arcanos comunes distintos al azar, ya en la Tirada. */
export function grantStarterCards(userId, n = ECONOMY.startCards) {
  const pool = byRarity('comun').map((a) => a.id);
  const chosen = [];
  while (chosen.length < n && pool.length) chosen.push(pool.splice(secureInt(0, pool.length - 1), 1)[0]);
  for (const id of chosen) q('INSERT INTO user_cards (user_id, card_id, level, copies, foil) VALUES (?, ?, 1, 0, 0)').run(userId, id);
  q('INSERT INTO loadouts (user_id, cards) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET cards = excluded.cards')
    .run(userId, JSON.stringify(chosen));
  return chosen;
}
