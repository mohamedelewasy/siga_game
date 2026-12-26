import { randomInt, randomUUID } from 'node:crypto';
import NodeCache from 'node-cache';
import { PLAYERS, applyMove, createGame, opponentOf } from '../assets/rules.js';
import { createLimiter } from './limiter.js';

// Leaves out characters that are easy to mix up: 0 and O, 1, I and L.
const SUGGESTION_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const MESSAGES = {
  format: (limits) =>
    `Room numbers are ${limits.ROOM_KEY_MIN_LENGTH} to ${limits.ROOM_KEY_MAX_LENGTH} letters or numbers.`,
  full: () => 'This room already has two players.',
  server_full: () => 'All rooms are in use right now. Try again in a few minutes.',
  creation_limit: () => "You've created too many rooms. Try again later, or join a friend's room.",
};

export function createRoomStore(limits) {
  const cache = new NodeCache({ stdTTL: limits.ROOM_TTL_SECONDS, checkperiod: 15 });
  const windowSeconds = limits.ROOM_LIMIT_WINDOW_SECONDS;
  const roomsPerUser = createLimiter({ max: limits.MAX_ROOMS_PER_USER, windowSeconds });
  const roomsPerIp = createLimiter({ max: limits.MAX_ROOMS_PER_IP, windowSeconds });
  const keyPattern = new RegExp(
    `^[A-Z0-9]{${limits.ROOM_KEY_MIN_LENGTH},${limits.ROOM_KEY_MAX_LENGTH}}$`
  );

  /** Every save also restarts the room's expiry countdown. */
  function save(room) {
    cache.set(room.key, room);
    return room;
  }

  // cache.has() drops expired rooms, which cache.keys() can still list.
  const isAtCapacity = () =>
    cache.keys().filter((key) => cache.has(key)).length >= limits.MAX_ROOMS;

  function normalizeKey(rawKey) {
    const key = typeof rawKey === 'string' ? rawKey.trim().toUpperCase() : '';
    return keyPattern.test(key) ? key : null;
  }

  function suggestKeys() {
    if (isAtCapacity()) return [];
    const keys = new Set();
    while (keys.size < limits.ROOM_SUGGESTION_COUNT) {
      const key = Array.from(
        { length: limits.ROOM_KEY_MAX_LENGTH },
        () => SUGGESTION_ALPHABET[randomInt(SUGGESTION_ALPHABET.length)]
      ).join('');
      if (!cache.has(key)) keys.add(key);
    }
    return [...keys];
  }

  const reject = (reason) => ({
    valid: false,
    reason,
    message: MESSAGES[reason](limits),
    suggestions: reason === 'creation_limit' ? [] : suggestKeys(),
  });

  const suggest = () =>
    isAtCapacity() ? reject('server_full') : { suggestions: suggestKeys() };

  function validate(rawKey) {
    const key = normalizeKey(rawKey);
    if (!key) return reject('format');
    const room = cache.get(key);
    if (!room) return isAtCapacity() ? reject('server_full') : { valid: true, key, status: 'new' };
    if (PLAYERS.every((player) => room.players[player])) return reject('full');
    return { valid: true, key, status: 'waiting' };
  }

  function createRoom(key) {
    return {
      key,
      players: { X: null, O: null },
      score: { X: 0, O: 0 },
      round: 1,
      starter: 'X',
      game: createGame('X'),
      newRoundVotes: [],
    };
  }

  function startRound(room, starter) {
    room.starter = starter;
    room.round += 1;
    room.game = createGame(starter);
    room.newRoundVotes = [];
  }

  function takeSeat(room, player, socketId) {
    const token = randomUUID();
    room.players[player] = { token, socketId, name: `Player ${player}`, connected: true };
    return { valid: true, player, token, room: save(room) };
  }

  function join({ key: rawKey, token, socketId, user }) {
    const key = normalizeKey(rawKey);
    const existing = key && cache.get(key);

    const ownSeat =
      existing && token && PLAYERS.find((player) => existing.players[player]?.token === token);
    if (ownSeat) {
      const seat = existing.players[ownSeat];
      const replacedSocketId = seat.connected ? seat.socketId : null;
      Object.assign(seat, { socketId, connected: true });
      return { valid: true, player: ownSeat, token, room: save(existing), replacedSocketId };
    }

    const check = validate(rawKey);
    if (!check.valid) return check;
    if (existing) {
      return takeSeat(existing, PLAYERS.find((player) => !existing.players[player]), socketId);
    }

    if (roomsPerUser.isFull(user.userId) || roomsPerIp.isFull(user.ipId)) {
      return reject('creation_limit');
    }
    roomsPerUser.add(user.userId);
    roomsPerIp.add(user.ipId);
    return takeSeat(createRoom(key), 'X', socketId);
  }

  function move(key, player, { from, to }) {
    const room = cache.get(key);
    if (!room?.players[opponentOf(player)]) return null;
    const game = applyMove(room.game, player, { from, to });
    if (!game) return null;
    room.game = game;
    room.newRoundVotes = [];
    if (game.winner) room.score[game.winner] += 1;
    return save(room);
  }

  /** After a win either player can start the next round. Before that, both have to agree. */
  function requestNewRound(key, player, round) {
    const room = cache.get(key);
    if (!room?.players[opponentOf(player)] || room.round !== round) return null;
    if (!room.newRoundVotes.includes(player)) room.newRoundVotes.push(player);
    if (room.game.winner || room.newRoundVotes.length === PLAYERS.length) {
      startRound(room, opponentOf(room.starter));
    }
    return save(room);
  }

  function rename(key, player, rawName) {
    const room = cache.get(key);
    if (!room || typeof rawName !== 'string') return null;
    // \p{C} covers control and invisible characters.
    const name = rawName.replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim();
    if (!name || name.length > limits.PLAYER_NAME_MAX_LENGTH) return null;
    room.players[player].name = name;
    return save(room);
  }

  /** Returns null if this socket no longer holds the seat, e.g. after reconnecting. */
  function disconnect(key, player, socketId) {
    const room = cache.get(key);
    const seat = room?.players[player];
    if (seat?.socketId !== socketId) return null;
    seat.connected = false;
    return save(room);
  }

  /** Frees a seat that is still disconnected. An empty room is deleted. */
  function releaseSeat(key, player, socketId) {
    const room = cache.get(key);
    const seat = room?.players[player];
    if (seat?.socketId !== socketId || seat.connected) return null;
    room.players[player] = null;
    if (!room.players[opponentOf(player)]) {
      cache.del(key);
      return null;
    }
    room.score = { X: 0, O: 0 };
    startRound(room, 'X');
    return save(room);
  }

  return {
    validate,
    suggest,
    join,
    move,
    requestNewRound,
    rename,
    disconnect,
    releaseSeat,
    onExpired: (listener) => cache.on('expired', listener),
  };
}
