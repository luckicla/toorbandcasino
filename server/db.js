// Base de datos SQLite (node:sqlite). Migración idempotente al importar.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
export const DB_PATH = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.join(DATA_DIR, 'casino.db');
export const AVATAR_DIR = path.join(DATA_DIR, 'avatars');

mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
mkdirSync(AVATAR_DIR, { recursive: true, mode: 0o700 });
mkdirSync(path.dirname(DB_PATH), { recursive: true, mode: 0o700 });
try { chmodSync(DATA_DIR, 0o700); } catch { /* best effort */ }

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA synchronous = NORMAL');
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA busy_timeout = 5000');

const MIGRATIONS = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    pass_hash TEXT NOT NULL,
    display_name TEXT,
    bio TEXT NOT NULL DEFAULT '',
    avatar_file TEXT,
    balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
    level INTEGER NOT NULL DEFAULT 1,
    xp INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    prev_hash TEXT,
    prev_until INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    rotated_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_prev ON sessions(prev_hash);
  CREATE TABLE IF NOT EXISTS friendships (
    requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('pending','accepted')),
    created_at INTEGER NOT NULL,
    PRIMARY KEY (requester_id, addressee_id),
    CHECK (requester_id <> addressee_id)
  );
  CREATE INDEX IF NOT EXISTS idx_friend_addressee ON friendships(addressee_id);
  CREATE TABLE IF NOT EXISTS user_cards (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    card_id TEXT NOT NULL,
    level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 3),
    copies INTEGER NOT NULL DEFAULT 0 CHECK (copies >= 0),
    foil INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, card_id)
  );
  CREATE TABLE IF NOT EXISTS user_items (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
    PRIMARY KEY (user_id, item_id)
  );
  CREATE TABLE IF NOT EXISTS loadouts (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    cards TEXT NOT NULL DEFAULT '[]'
  );
  CREATE TABLE IF NOT EXISTS stats (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    hands INTEGER NOT NULL DEFAULT 0,
    wins INTEGER NOT NULL DEFAULT 0,
    biggest_pot INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS daily_claims (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    amount INTEGER NOT NULL,
    claimed_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, day)
  );
  CREATE TABLE IF NOT EXISTS seats (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    room_id TEXT NOT NULL,
    buyin INTEGER NOT NULL,
    chips INTEGER NOT NULL,
    joined_at INTEGER NOT NULL
  );
  `,
  // v2: barajas (skins)
  `
  CREATE TABLE IF NOT EXISTS user_decks (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    deck_id TEXT NOT NULL,
    exotic INTEGER NOT NULL DEFAULT 0 CHECK (exotic IN (0, 1)),
    PRIMARY KEY (user_id, deck_id, exotic)
  );
  `,
  // v3: cosméticos de perfil (marcos, retratos, fondos y títulos)
  `
  CREATE TABLE IF NOT EXISTS user_cosmetics (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cosmetic_id TEXT NOT NULL,
    acquired_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, cosmetic_id)
  );
  `,
  // v4: tragaperras «El Oráculo» (docs/diseno-tragaperras-ruleta.md §9.2) y límites de juego
  `
  CREATE TABLE IF NOT EXISTS slot_spins (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    machine TEXT NOT NULL DEFAULT 'oraculo',
    per_line INTEGER NOT NULL,
    lines INTEGER NOT NULL,
    bet INTEGER NOT NULL,
    stops TEXT NOT NULL,
    line_win INTEGER NOT NULL DEFAULT 0,
    bonus_win INTEGER NOT NULL DEFAULT 0,
    jackpot_win INTEGER NOT NULL DEFAULT 0,
    total_win INTEGER NOT NULL DEFAULT 0,
    bonus_id TEXT,
    nonce TEXT NOT NULL,
    result TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE (user_id, nonce)
  );
  CREATE INDEX IF NOT EXISTS idx_slot_spins_user ON slot_spins(user_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS slot_bonus (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    spin_id TEXT NOT NULL,
    cards TEXT NOT NULL,
    picks INTEGER NOT NULL,
    picked TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
    payout INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    resolved_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_slot_bonus_user ON slot_bonus(user_id, status);
  CREATE TABLE IF NOT EXISTS slot_jackpot (
    pool_id TEXT PRIMARY KEY,
    amount_milli INTEGER NOT NULL,
    seed INTEGER NOT NULL DEFAULT 1000,
    hits INTEGER NOT NULL DEFAULT 0,
    last_user INTEGER,
    last_amount INTEGER,
    last_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS slot_jackpot_wins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pool_id TEXT NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL,
    bet INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS user_slot_stats (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    spins INTEGER NOT NULL DEFAULT 0,
    wagered INTEGER NOT NULL DEFAULT 0,
    returned INTEGER NOT NULL DEFAULT 0,
    bonuses INTEGER NOT NULL DEFAULT 0,
    best_mult REAL NOT NULL DEFAULT 0,
    best_win INTEGER NOT NULL DEFAULT 0,
    biggest_line TEXT
  );
  CREATE TABLE IF NOT EXISTS slot_seen (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    key TEXT NOT NULL,
    first_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, key)
  );
  CREATE TABLE IF NOT EXISTS slot_daily (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    spins INTEGER NOT NULL DEFAULT 0,
    steps TEXT NOT NULL DEFAULT '[]',
    bonuses INTEGER NOT NULL DEFAULT 0,
    xp INTEGER NOT NULL DEFAULT 0,
    wagered INTEGER NOT NULL DEFAULT 0,
    claimed TEXT NOT NULL DEFAULT '[]',
    PRIMARY KEY (user_id, day)
  );
  CREATE TABLE IF NOT EXISTS user_limits (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    daily_wager INTEGER,
    break_minutes INTEGER NOT NULL DEFAULT 45,
    pending_daily_wager INTEGER,
    effective_at INTEGER
  );
  INSERT OR IGNORE INTO slot_jackpot (pool_id, amount_milli, seed) VALUES ('global', 1000000, 1000);
  `,
];

/** Añade una columna solo si no existe (migración idempotente). */
function addColumn(table, col, ddl) {
  const has = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col);
  if (!has) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`);
}

function migrate() {
  const cur = db.prepare('PRAGMA user_version').get().user_version;
  for (let v = cur; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(MIGRATIONS[v]);
      if (v === 1) {
        addColumn('users', 'equipped_deck', "TEXT NOT NULL DEFAULT 'grabado'");
        addColumn('users', 'equipped_exotic', 'INTEGER NOT NULL DEFAULT 0');
      }
      if (v === 2) {
        for (const k of ['frame', 'portrait', 'banner', 'title']) addColumn('users', `cosmetic_${k}`, 'TEXT');
      }
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
}
migrate();

// --- utilidades ---
const cache = new Map();
/** Statement preparado y cacheado. */
export function q(sql) {
  let s = cache.get(sql);
  if (!s) { s = db.prepare(sql); cache.set(sql, s); }
  return s;
}

let depth = 0;
/** Transacción síncrona (no anidable de verdad: las anidadas reutilizan la exterior). */
export function tx(fn) {
  if (depth > 0) return fn();
  db.exec('BEGIN IMMEDIATE');
  depth++;
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* ya revertida */ }
    throw e;
  } finally {
    depth--;
  }
}

export const xpToLevel = (xp) => 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 100));

export function addXp(userId, amount) {
  const row = q('SELECT xp FROM users WHERE id = ?').get(userId);
  if (!row) return;
  const xp = row.xp + Math.max(0, Math.floor(amount));
  q('UPDATE users SET xp = ?, level = ? WHERE id = ?').run(xp, xpToLevel(xp), userId);
}

export function getItems(userId) {
  const out = { glifo_menor: 0, glifo_mayor: 0, polvo: 0 };
  for (const r of q('SELECT item_id, qty FROM user_items WHERE user_id = ?').all(userId)) {
    if (r.item_id in out) out[r.item_id] = r.qty;
  }
  return out;
}

export function addItem(userId, itemId, qty) {
  q(`INSERT INTO user_items (user_id, item_id, qty) VALUES (?, ?, ?)
     ON CONFLICT(user_id, item_id) DO UPDATE SET qty = qty + excluded.qty`).run(userId, itemId, qty);
}

export function closeDb() {
  try { db.close(); } catch { /* ya cerrada */ }
}
