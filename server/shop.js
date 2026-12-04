// Tienda y colección: abrir sobres, mejorar, crear. Todo en transacciones atómicas.
import { randomInt } from 'node:crypto';
import { q, tx, addItem, getItems } from './db.js';
import { HttpError } from './http.js';
import { equippedCosmetics, userById } from './users.js';
import { ARCANA, BY_ID } from '../shared/arcana.js';
import { PACKS, PACKS_BY_ID, ECONOMY, RARITY_ORDER, publicPack } from '../shared/packs.js';
import { DECKS, DEFAULT_DECK, EXOTIC_ODDS, DECK_BOX_EXOTIC_ODDS } from '../shared/decks.js';
import { COSMETICS, COSMETICS_BY_ID, COSMETIC_KINDS, COSMETIC_RARITIES, COSMETIC_PACK, COSMETIC_DUPE_DUST } from '../shared/cosmetics.js';

const DECKS_BY_ID = Object.fromEntries(DECKS.map((d) => [d.id, d]));
const PAID_DECKS = DECKS.filter((d) => d.price > 0);
export const EXOTIC_DUPE_DUST = 500;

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
  if (packId === COSMETIC_PACK.id) return openMirrorPack(userId, rnd, rint);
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
    const exotic = rollExoticDeck(packId, rnd, rint);
    if (exotic) items.push(grantExoticDeck(userId, exotic));
    const balance = q('SELECT balance FROM users WHERE id = ?').get(userId).balance;
    return { items, balance };
  });
}

// --- barajas (skins) ---
/** ¿Cae una baraja exótica en este sobre? TBC_TEST_EXOTIC=1 la fuerza y =0 la anula (solo tests). */
function rollExoticDeck(packId, rnd, rint) {
  const forced = process.env.TBC_TEST_EXOTIC;
  if (forced === '0') return null;
  if (forced !== '1' && !(rnd() < (EXOTIC_ODDS[packId] || 0))) return null;
  return PAID_DECKS[rint(0, PAID_DECKS.length - 1)].id;
}

function grantExoticDeck(userId, id) {
  const ins = q('INSERT OR IGNORE INTO user_decks (user_id, deck_id, exotic) VALUES (?, ?, 1)').run(userId, id);
  if (ins.changes === 1) return { kind: 'deck', id, exotic: true, isNew: true };
  addItem(userId, 'polvo', EXOTIC_DUPE_DUST);
  return { kind: 'deck', id, exotic: true, isNew: false, dust: EXOTIC_DUPE_DUST };
}

const ownedDecks = (userId) => q('SELECT deck_id, exotic FROM user_decks WHERE user_id = ?').all(userId);

/** Barajas poseídas: la gratuita siempre (normal) + las de user_decks. */
export function listOwnedDecks(userId) {
  const out = [{ id: DEFAULT_DECK, exotic: false }];
  for (const r of ownedDecks(userId)) {
    if (r.deck_id === DEFAULT_DECK && !r.exotic) continue;
    out.push({ id: r.deck_id, exotic: !!r.exotic });
  }
  return out;
}

export function listDecks(userId) {
  const rows = ownedDecks(userId);
  return DECKS.map((d) => ({
    ...d,
    owned: d.price === 0 || rows.some((r) => r.deck_id === d.id && !r.exotic),
    exoticOwned: rows.some((r) => r.deck_id === d.id && r.exotic),
  }));
}

export function getEquippedDeck(userId) {
  const r = q('SELECT equipped_deck, equipped_exotic FROM users WHERE id = ?').get(userId);
  return { id: r?.equipped_deck || DEFAULT_DECK, exotic: !!r?.equipped_exotic };
}

export function buyDeck(userId, deckId) {
  const deck = typeof deckId === 'string' ? DECKS_BY_ID[deckId] : null;
  if (!deck) throw new HttpError(400, 'Baraja desconocida');
  if (deck.price <= 0) throw new HttpError(400, 'Esa baraja es gratuita');
  return tx(() => {
    if (q('SELECT 1 FROM user_decks WHERE user_id = ? AND deck_id = ? AND exotic = 0').get(userId, deck.id)) {
      throw new HttpError(409, 'Ya tienes esa baraja');
    }
    const paid = q('UPDATE users SET balance = balance - ? WHERE id = ? AND balance >= ?').run(deck.price, userId, deck.price);
    if (paid.changes !== 1) throw new HttpError(402, 'No tienes suficientes Óbolos');
    q('INSERT INTO user_decks (user_id, deck_id, exotic) VALUES (?, ?, 0)').run(userId, deck.id);
    // Abrir la caja: 2 % de que venga también la exótica (si aún no la tienes).
    const force = process.env.TBC_TEST_DECK_EXOTIC;
    const roll = force === '1' ? true : force === '0' ? false : secureRandom() < DECK_BOX_EXOTIC_ODDS;
    const hasExotic = !!q('SELECT 1 FROM user_decks WHERE user_id = ? AND deck_id = ? AND exotic = 1').get(userId, deck.id);
    const exotic = roll && !hasExotic;
    if (exotic) q('INSERT INTO user_decks (user_id, deck_id, exotic) VALUES (?, ?, 1)').run(userId, deck.id);
    const balance = q('SELECT balance FROM users WHERE id = ?').get(userId).balance;
    return { balance, decks: listDecks(userId), deck: { id: deck.id, exotic } };
  });
}

export function setDeck(userId, deckId, exotic) {
  if (typeof deckId !== 'string' || !DECKS_BY_ID[deckId]) throw new HttpError(400, 'Baraja desconocida');
  if (exotic !== undefined && typeof exotic !== 'boolean') throw new HttpError(400, 'Dato exotic no válido');
  const ex = exotic === true;
  return tx(() => {
    const own = ex || deckId !== DEFAULT_DECK
      ? q('SELECT 1 FROM user_decks WHERE user_id = ? AND deck_id = ? AND exotic = ?').get(userId, deckId, ex ? 1 : 0)
      : true;
    if (!own) throw new HttpError(403, ex ? 'No posees esa baraja exótica' : 'No posees esa baraja');
    q('UPDATE users SET equipped_deck = ?, equipped_exotic = ? WHERE id = ?').run(deckId, ex ? 1 : 0, userId);
    return { equippedDeck: { id: deckId, exotic: ex } };
  });
}

export function getCollection(userId) {
  const cards = q('SELECT card_id, level, copies, foil FROM user_cards WHERE user_id = ? ORDER BY card_id').all(userId).map(cardShape);
  return {
    cards, items: getItems(userId), loadout: getLoadout(userId), decks: listOwnedDecks(userId), equippedDeck: getEquippedDeck(userId),
    cosmetics: ownedCosmeticIds(userId), profileCosmetics: getProfileCosmetics(userId),
  };
}

// --- cosméticos de perfil ---
const COSMETICS_OF_RARITY = Object.fromEntries(COSMETIC_RARITIES.map((r) => [r, COSMETICS.filter((c) => c.rarity === r)]));

export const ownedCosmeticIds = (userId) =>
  q('SELECT cosmetic_id FROM user_cosmetics WHERE user_id = ? ORDER BY cosmetic_id').all(userId).map((r) => r.cosmetic_id);

export function listCosmetics(userId) {
  const owned = new Set(ownedCosmeticIds(userId));
  return COSMETICS.map((c) => ({ ...c, owned: owned.has(c.id) }));
}

export function getProfileCosmetics(userId) {
  return equippedCosmetics(userById(userId) || {});
}

/** Concede un cosmético; si ya lo tenías, polvo según rareza. */
function grantCosmetic(userId, id) {
  const ins = q('INSERT OR IGNORE INTO user_cosmetics (user_id, cosmetic_id, acquired_at) VALUES (?, ?, ?)').run(userId, id, Date.now());
  if (ins.changes === 1) return { kind: 'cosmetic', id, isNew: true };
  const dust = COSMETIC_DUPE_DUST[COSMETICS_BY_ID[id].rarity] || 0;
  addItem(userId, 'polvo', dust);
  return { kind: 'cosmetic', id, isNew: false, dust };
}

/** Tirada pura del Sobre del Espejo: ids de cosmético. TBC_TEST_COSMETIC=<id> fuerza ese id en todos los huecos (solo tests). */
export function rollCosmeticPack(rnd = secureRandom, rint = secureInt) {
  const forced = process.env.TBC_TEST_COSMETIC;
  const ids = [];
  for (let i = 0; i < COSMETIC_PACK.slots; i++) {
    if (forced && COSMETICS_BY_ID[forced]) { ids.push(forced); continue; }
    const rarity = weighted(COSMETIC_RARITIES.map((r) => [r, COSMETICS_OF_RARITY[r].length ? COSMETIC_PACK.odds[r] : 0]), rnd);
    const list = COSMETICS_OF_RARITY[rarity];
    ids.push(list[rint(0, list.length - 1)].id);
  }
  return ids;
}

function openMirrorPack(userId, rnd, rint) {
  return tx(() => {
    const paid = q('UPDATE users SET balance = balance - ? WHERE id = ? AND balance >= ?').run(COSMETIC_PACK.price, userId, COSMETIC_PACK.price);
    if (paid.changes !== 1) throw new HttpError(402, 'No tienes suficientes Óbolos');
    const items = rollCosmeticPack(rnd, rint).map((id) => grantCosmetic(userId, id));
    const balance = q('SELECT balance FROM users WHERE id = ?').get(userId).balance;
    return { items, balance };
  });
}

export function buyCosmetic(userId, id) {
  const c = typeof id === 'string' ? COSMETICS_BY_ID[id] : null;
  if (!c) throw new HttpError(400, 'Cosmético desconocido');
  if (!(c.price > 0)) throw new HttpError(400, 'Ese cosmético solo sale del Sobre del Espejo');
  return tx(() => {
    if (q('SELECT 1 FROM user_cosmetics WHERE user_id = ? AND cosmetic_id = ?').get(userId, c.id)) throw new HttpError(409, 'Ya tienes ese cosmético');
    const paid = q('UPDATE users SET balance = balance - ? WHERE id = ? AND balance >= ?').run(c.price, userId, c.price);
    if (paid.changes !== 1) throw new HttpError(402, 'No tienes suficientes Óbolos');
    q('INSERT INTO user_cosmetics (user_id, cosmetic_id, acquired_at) VALUES (?, ?, ?)').run(userId, c.id, Date.now());
    const balance = q('SELECT balance FROM users WHERE id = ?').get(userId).balance;
    return { balance, cosmetics: listCosmetics(userId), item: { kind: 'cosmetic', id: c.id, isNew: true } };
  });
}

/** Equipa/quita cosméticos. Solo cambian las claves presentes; cada valor es un id poseído del tipo correcto o null. */
export function setProfileCosmetics(userId, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Datos no válidos');
  const changes = [];
  for (const kind of COSMETIC_KINDS) {
    if (!(kind in body)) continue;
    const id = body[kind];
    if (id !== null) {
      if (typeof id !== 'string' || !COSMETICS_BY_ID[id]) throw new HttpError(400, 'Cosmético desconocido');
      if (COSMETICS_BY_ID[id].kind !== kind) throw new HttpError(400, `Ese cosmético no es de tipo ${kind}`);
    }
    changes.push([kind, id]);
  }
  return tx(() => {
    for (const [, id] of changes) {
      if (id !== null && !q('SELECT 1 FROM user_cosmetics WHERE user_id = ? AND cosmetic_id = ?').get(userId, id)) {
        throw new HttpError(403, 'No posees ese cosmético');
      }
    }
    for (const [kind, id] of changes) q(`UPDATE users SET cosmetic_${kind} = ? WHERE id = ?`).run(id, userId);
    return { profileCosmetics: getProfileCosmetics(userId) };
  });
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
