// Mapeo de filas de usuario a las formas públicas del contrato.
import { q } from './db.js';

export const avatarUrl = (file) => (file ? `/avatars/${file}` : null);

/** Cosméticos equipados (ids o null). */
export const equippedCosmetics = (r) => ({
  frame: r.cosmetic_frame || null,
  portrait: r.cosmetic_portrait || null,
  banner: r.cosmetic_banner || null,
  title: r.cosmetic_title || null,
});

export function toUser(r) {
  return {
    id: r.id,
    username: r.username,
    displayName: r.display_name || r.username,
    bio: r.bio || '',
    avatarUrl: avatarUrl(r.avatar_file),
    balance: r.balance,
    level: r.level,
    xp: r.xp,
    createdAt: r.created_at,
    equippedDeck: { id: r.equipped_deck || 'grabado', exotic: !!r.equipped_exotic },
    cosmetics: equippedCosmetics(r),
  };
}

export function toPublic(r) {
  return {
    username: r.username,
    displayName: r.display_name || r.username,
    bio: r.bio || '',
    avatarUrl: avatarUrl(r.avatar_file),
    level: r.level,
    cosmetics: equippedCosmetics(r),
  };
}

export const userById = (id) => q('SELECT * FROM users WHERE id = ?').get(id);
export const userByName = (name) => q('SELECT * FROM users WHERE username = ?').get(name);

/** Quita caracteres de control (conserva \n si multiline). */
export function cleanText(s, { multiline = false } = {}) {
  let t = String(s).normalize('NFC');
  t = multiline
    ? t.replace(/[\u0000-\u0009\u000b-\u001f\u007f‎‏‪-‮⁦-⁩]/g, '')
    : t.replace(/[\u0000-\u001f\u007f‎‏‪-‮⁦-⁩]/g, ' ');
  return t.trim();
}
