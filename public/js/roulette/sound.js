// Fachada de sonido de la ruleta: nunca lanza y, si el audio no ha arrancado, no hace nada.
import { music } from '../audio/music.js';
import '../audio/roulette-sfx.js';

const S = (name, o) => { try { return music.sfx(name, o || {}); } catch { return false; } };
export const rl = {
  chip: (o) => S('rl_chip', o), chipOff: () => S('rl_chipoff'), pick: () => S('rl_pick'), error: () => S('rl_err'),
  tick: (last) => S('rl_tick', { last }), nomore: () => S('rl_nomore'), launch: () => S('rl_launch'),
  clack: (power, kind) => S('rl_clack', { power, kind }), roll: (speed) => S('rl_roll', { speed }), stopRoll: () => S('rl_roll', { stop: true }),
  land: () => S('rl_land'), win: (level = 1) => S('rl_win' + Math.max(1, Math.min(3, level))), lose: () => S('rl_lose'),
  react: () => S('rl_react'), msg: () => S('rl_msg'),
  scene() { try { return music.setScene('roulette') || music.setScene('blackjack'); } catch { return false; } },
};
export default rl;
