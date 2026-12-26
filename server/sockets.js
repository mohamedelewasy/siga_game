import { Server } from 'socket.io';
import { PLAYERS } from '../assets/rules.js';
import { identify } from './identity.js';

const UNJOINED_TIMEOUT_MS = 5000;
const MAX_MESSAGE_BYTES = 10_000;

/** Browsers always send Origin on cross-site requests, so a missing one is not another website. */
function isSameOrigin({ headers }) {
  if (!headers.origin) return true;
  return URL.parse(headers.origin)?.host === headers.host;
}

/** What players may see. Seat tokens and socket ids stay on the server. */
function toPublicRoom(room) {
  const players = Object.fromEntries(
    PLAYERS.map((player) => {
      const seat = room.players[player];
      return [player, seat && { name: seat.name, connected: seat.connected }];
    })
  );
  const { key, score, round, game, newRoundVotes } = room;
  return { key, players, score, round, game, newRoundVotes };
}

export function attachSockets(httpServer, { rooms, roomRequests, limits, trustedProxies }) {
  const io = new Server(httpServer, {
    connectTimeout: UNJOINED_TIMEOUT_MS,
    maxHttpBufferSize: MAX_MESSAGE_BYTES,
    allowRequest: (request, callback) => callback(null, isSameOrigin(request)),
  });

  let connectionCount = 0;
  const connectionsPerIp = new Map();

  const broadcast = (room) => io.to(room.key).emit('room:state', toPublicRoom(room));

  io.use((socket, next) => {
    const user = identify(socket.request, trustedProxies, socket.handshake.auth.fingerprint);
    const fromIp = connectionsPerIp.get(user.ipId) ?? 0;
    if (connectionCount >= limits.MAX_SOCKET_CONNECTIONS) {
      return next(new Error('The server is full right now. Try again in a few minutes.'));
    }
    if (fromIp >= limits.MAX_CONNECTIONS_PER_IP) {
      return next(new Error('Too many open games from your network. Close one and try again.'));
    }

    connectionCount += 1;
    connectionsPerIp.set(user.ipId, fromIp + 1);
    socket.conn.once('close', () => {
      connectionCount -= 1;
      const left = connectionsPerIp.get(user.ipId) - 1;
      if (left > 0) connectionsPerIp.set(user.ipId, left);
      else connectionsPerIp.delete(user.ipId);
    });

    socket.data.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const { user } = socket.data;

    function handle(event, handler) {
      socket.on(event, (payload, reply) => {
        const result = handler(payload ?? {});
        if (typeof reply === 'function') reply(result);
      });
    }

    /** For actions by a seated player. `action` returns the updated room, or null if refused. */
    function handleSeated(event, action) {
      handle(event, (payload) => {
        const { seat } = socket.data;
        const room = seat && action(seat, payload);
        if (room) broadcast(room);
        return { ok: Boolean(room) };
      });
    }

    handle('room:join', ({ key, token }) => {
      if (socket.data.seat) return { valid: false, message: "You're already in a room." };
      if (roomRequests.isFull(user.ipId)) {
        return { valid: false, message: 'Too many tries. Wait a minute and try again.' };
      }
      roomRequests.add(user.ipId);

      const result = rooms.join({ key, token, socketId: socket.id, user });
      if (!result.valid) return result;

      const { room, player, replacedSocketId } = result;
      if (replacedSocketId) {
        io.to(replacedSocketId).emit('room:replaced');
        io.in(replacedSocketId).disconnectSockets(true);
      }
      socket.data.seat = { key: room.key, player };
      socket.join(room.key);
      broadcast(room);
      return { valid: true, player, token: result.token, room: toPublicRoom(room) };
    });

    handleSeated('game:move', ({ key, player }, move) => rooms.move(key, player, move));
    handleSeated('game:new-round', ({ key, player }, { round }) =>
      rooms.requestNewRound(key, player, round)
    );
    handleSeated('player:rename', ({ key, player }, { name }) => rooms.rename(key, player, name));

    socket.on('disconnect', () => {
      const { seat } = socket.data;
      const room = seat && rooms.disconnect(seat.key, seat.player, socket.id);
      if (!room) return;
      broadcast(room);

      const { name } = room.players[seat.player];
      setTimeout(() => {
        const updated = rooms.releaseSeat(seat.key, seat.player, socket.id);
        if (!updated) return;
        io.to(updated.key).emit('room:player-left', { name });
        broadcast(updated);
      }, limits.RECONNECT_GRACE_SECONDS * 1000).unref();
    });
  });

  rooms.onExpired((key) => {
    io.to(key).emit('room:expired');
    io.in(key).disconnectSockets(true);
  });

  return io;
}
