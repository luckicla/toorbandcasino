// Estado global mínimo: usuario actual y suscriptores.
const subs = new Set();

export const store = {
  user: null,
  /** ¿qué día cobró la ofrenda? (pista local; el servidor manda) */
  get dailyClaimedToday() {
    return !!this.user && localStorage.getItem('tbc_daily_' + this.user.id) === new Date().toDateString();
  },
  markDaily() { if (this.user) localStorage.setItem('tbc_daily_' + this.user.id, new Date().toDateString()); emit(); },
  // equippedDeck lo devuelve /api/me; otras rutas (perfil, avatar…) no: se conserva la baraja ya conocida.
  setUser(u) { this.user = u ? (u.equippedDeck || !this.user?.equippedDeck || this.user.id !== u.id ? u : { ...u, equippedDeck: this.user.equippedDeck }) : null; emit(); },
  patchUser(p) { if (this.user) { this.user = { ...this.user, ...p }; emit(); } },
  setBalance(n) { if (this.user && typeof n === 'number') { this.user = { ...this.user, balance: n }; emit(); } },
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
};

function emit() { for (const f of [...subs]) try { f(store.user); } catch (e) { console.error(e); } }
