// Tienda, colección y Tirada (loadout).
import { HttpError } from '../http.js';
import { listPacks, openPack, getCollection, setLoadout, upgradeCard, craftCard, listDecks, buyDeck, setDeck, listCosmetics, buyCosmetic, setProfileCosmetics } from '../shop.js';
import { userById } from '../users.js';
import { COSMETIC_PACK } from '../../shared/cosmetics.js';

const balanceOf = (id) => userById(id).balance;

const idOf = (ctx) => {
  const id = ctx.body.id;
  if (typeof id !== 'string' || id.length > 40) throw new HttpError(400, 'Arcano no válido');
  return id;
};

export const routes = [
  ['GET', '/api/shop', (ctx) => ({ packs: listPacks(), decks: listDecks(ctx.user.id), cosmetics: listCosmetics(ctx.user.id), cosmeticPack: COSMETIC_PACK, balance: balanceOf(ctx.user.id) })],
  ['POST', '/api/shop/open', (ctx) => {
    if (typeof ctx.body.packId !== 'string') throw new HttpError(400, 'Sobre no válido');
    return openPack(ctx.user.id, ctx.body.packId);
  }],
  ['POST', '/api/shop/deck', (ctx) => buyDeck(ctx.user.id, ctx.body.deckId)],
  ['POST', '/api/shop/cosmetic', (ctx) => buyCosmetic(ctx.user.id, ctx.body.id)],
  ['GET', '/api/collection', (ctx) => getCollection(ctx.user.id)],
  ['POST', '/api/collection/upgrade', (ctx) => upgradeCard(ctx.user.id, idOf(ctx))],
  ['POST', '/api/collection/craft', (ctx) => craftCard(ctx.user.id, idOf(ctx))],
  ['PUT', '/api/deck', (ctx) => setDeck(ctx.user.id, ctx.body.id, ctx.body.exotic)],
  ['PUT', '/api/profile/cosmetics', (ctx) => setProfileCosmetics(ctx.user.id, ctx.body)],
  ['PUT', '/api/loadout', (ctx) => ({ loadout: setLoadout(ctx.user.id, ctx.body.arcana) })],
];
