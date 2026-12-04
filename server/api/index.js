import { routes as auth } from './auth.js';
import { routes as me } from './me.js';
import { routes as social } from './social.js';
import { routes as economy } from './economy.js';
import { routes as rooms } from './rooms.js';
import { routes as slots } from './slots.js';
import { routes as roulette } from './roulette.js';

export const allRoutes = [...auth, ...me, ...social, ...economy, ...rooms, ...slots, ...roulette];
