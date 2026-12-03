import * as rooms from '../rooms.js';
import { HttpError } from '../http.js';

export const routes = [
  ['GET', '/api/rooms', () => ({ rooms: rooms.listPublic() })],
  ['POST', '/api/rooms', async (ctx) => ({ room: await rooms.createRoom(ctx.user, ctx.body) })],
  ['GET', '/api/rooms/code/:code', (ctx) => {
    const room = rooms.summaryByCode(ctx.params.code);
    if (!room) throw new HttpError(404, 'No existe ninguna sala con ese código');
    return { room };
  }],
];
