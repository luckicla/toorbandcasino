// Sobres y economía. Módulo isomórfico: lo importan el servidor y el navegador.
// Sin imports de Node. Moneda ficticia (Óbolos); nunca dinero real.

export const RARITY_ORDER = ['comun', 'raro', 'epico', 'mitico'];

export const ECONOMY = {
  startBalance: 1000,
  startCards: 3,
  dailyAmount: 250,
  maxLevel: 3,
  // Mejora: nivel actual -> { copies (copias extra que se gastan), item, qty }
  upgrade: {
    1: { copies: 2, item: 'glifo_menor', qty: 3 },
    2: { copies: 3, item: 'glifo_mayor', qty: 2 },
  },
  dupeDust: { comun: 10, raro: 25, epico: 60, mitico: 150 },
  craftCost: { comun: 40, raro: 100, epico: 250, mitico: 600 },
  foilChance: 0.04,
};

export const PACKS = [
  {
    id: 'moon', name: 'Sobre de La Luna', arcana: 'moon', price: 150, cards: 3,
    odds: { comun: 0.76, raro: 0.2, epico: 0.035, mitico: 0.005 },
    guarantee: null,
    itemChance: 0.18, dust: [8, 20],
    desc: 'Tres presagios bajo la luna. Lo común abunda; lo raro acecha.',
  },
  {
    id: 'star', name: 'La Estrella', arcana: 'star', price: 400, cards: 4,
    odds: { comun: 0.58, raro: 0.3, epico: 0.1, mitico: 0.02 },
    guarantee: null,
    itemChance: 0.2, dust: [15, 40],
    desc: 'Cuatro luces en la noche. Mejores augurios para el buscador paciente.',
  },
  {
    id: 'sun', name: 'El Sol', arcana: 'sun', price: 900, cards: 5,
    odds: { comun: 0.42, raro: 0.38, epico: 0.16, mitico: 0.04 },
    guarantee: { minRarity: 'raro' },
    itemChance: 0.22, dust: [30, 80],
    desc: 'Cinco cartas a pleno día. Un arcano raro o superior garantizado.',
  },
  {
    id: 'world', name: 'El Mundo', arcana: 'world', price: 2000, cards: 5,
    odds: { comun: 0.22, raro: 0.42, epico: 0.28, mitico: 0.08 },
    guarantee: { minRarity: 'epico' },
    itemChance: 0.25, dust: [60, 150],
    desc: 'Cinco cartas del orbe entero. Un arcano épico o superior garantizado.',
  },
];

export const PACKS_BY_ID = Object.fromEntries(PACKS.map((p) => [p.id, p]));

// Forma pública (contrato): {id,name,arcana,price,cards,odds,desc} (+guarantee informativo)
export function publicPack(p) {
  return {
    id: p.id, name: p.name, arcana: p.arcana, price: p.price, cards: p.cards,
    odds: { ...p.odds }, desc: p.desc, guarantee: p.guarantee ? { ...p.guarantee } : null,
  };
}
