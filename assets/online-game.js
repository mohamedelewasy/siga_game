import { io } from '/socket.io/socket.io.esm.min.js';
import { copyWithFeedback } from './clipboard.js';
import { getFingerprint } from './fingerprint.js';
import { opponentOf } from './rules.js';
import { getSeatToken, saveSeatToken } from './seats.js';
import { track } from './track.js';
import { createView } from './view.js';

const byId = (id) => document.getElementById(id);

export function startOnlineGame(rawKey) {
  const roomKey = rawKey.trim().toUpperCase();
  const socket = io({ auth: { fingerprint: getFingerprint() } });
  const view = createView({
    onMove: (move) => socket.emit('game:move', move),
    onNewRound: () => socket.emit('game:new-round', { round: room.round }),
  });

  let you = null;
  let room = null;
  let isConnected = false;
  let leftName = null;

  function describeStatus(opponent) {
    if (!isConnected) return 'Connection lost. Reconnecting…';
    if (!opponent) {
      return leftName ? `${leftName} left. Waiting for a player` : 'Waiting for your friend to join';
    }
    const { winner, turn } = room.game;
    if (winner) return winner === you ? 'You win!' : `${opponent.name} wins!`;
    if (!opponent.connected) return `${opponent.name} lost connection`;
    return turn === you ? 'Your turn' : `${opponent.name}'s turn`;
  }

  function describeHint(opponent) {
    if (!opponent) return `Check that your friend is using room ${room.key}, or send them the invite link.`;
    if (!opponent.connected) return "We're holding their seat for a minute.";
    if (room.newRoundVotes.includes(opponentOf(you))) return `${opponent.name} wants to start a new round.`;
    return undefined;
  }

  function describeNewRound(opponent) {
    if (!opponent || !isConnected) return { label: 'New round', disabled: true };
    if (room.game.winner) return { label: 'New round', ready: true };
    if (room.newRoundVotes.includes(you)) return { label: `Waiting for ${opponent.name}`, disabled: true };
    if (room.newRoundVotes.length > 0) return { label: 'Accept new round', ready: true };
    return { label: 'Ask for a new round' };
  }

  function update() {
    const opponentSeat = opponentOf(you);
    const opponent = room.players[opponentSeat];
    const canMove = isConnected && opponent && !room.game.winner && room.game.turn === you;
    view.render({
      game: room.game,
      score: room.score,
      names: {
        [you]: room.players[you].name,
        [opponentSeat]: opponent?.name ?? 'Waiting',
      },
      bottomPlayer: you,
      you,
      away: opponent?.connected ? null : opponentSeat,
      playableBy: canMove ? you : null,
      status: describeStatus(opponent),
      hint: describeHint(opponent),
      newRound: describeNewRound(opponent),
    });
  }

  function endWith(message, suggestions) {
    socket.disconnect();
    byId('name-dialog').close();
    view.showNotice(message, suggestions);
  }

  socket.on('connect', async () => {
    const request = { key: roomKey, token: getSeatToken(roomKey) };
    // Rejects if the connection drops first. Reconnecting runs this handler again.
    const result = await socket.emitWithAck('room:join', request).catch(() => null);
    if (!result) return;
    if (!result.valid) return endWith(result.message, result.suggestions);

    saveSeatToken(roomKey, result.token);
    you = result.player;
    room = result.room;
    isConnected = true;
    // A token means this player is coming back, which was already counted.
    if (!request.token) track(room.players[opponentOf(you)] ? 'friend-game-started' : 'friend-room-opened');
    byId('room-key').textContent = room.key;
    byId('room-bar').hidden = false;
    update();
  });

  socket.on('room:state', (nextRoom) => {
    // The server broadcasts to a joining player just before it confirms their seat.
    if (!you) return;
    // Only the winner reports the round, so it is counted once.
    if (nextRoom.game.winner === you && !room.game.winner) track('friend-round-finished');
    room = nextRoom;
    if (room.players[opponentOf(you)]) leftName = null;
    update();
  });

  socket.on('room:player-left', ({ name }) => (leftName = name));
  socket.on('room:replaced', () => endWith('You opened this room in another tab. Keep playing there.'));
  socket.on('room:expired', () => endWith('This room closed because nobody played for a while.'));

  socket.on('disconnect', () => {
    isConnected = false;
    if (room) update();
  });

  socket.on('connect_error', (error) => {
    // An inactive socket was refused by the server and won't retry by itself.
    if (!socket.active) endWith(error.message);
    else if (!room) byId('status').textContent = 'Connecting…';
  });

  byId('copy-invite').addEventListener('click', (event) =>
    copyWithFeedback(event.currentTarget, new URL(`game.html?room=${roomKey}`, location.href).href)
  );

  const nameDialog = byId('name-dialog');
  const nameInput = byId('name-input');
  const nameError = byId('name-error');

  byId('edit-name').addEventListener('click', () => {
    nameInput.value = room.players[you].name;
    nameError.textContent = '';
    nameDialog.showModal();
    nameInput.select();
  });
  byId('name-cancel').addEventListener('click', () => nameDialog.close());
  byId('name-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!isConnected) {
      nameError.textContent = 'You are offline. Try again once you reconnect.';
      return;
    }
    const { ok } = await socket.emitWithAck('player:rename', { name: nameInput.value });
    if (ok) nameDialog.close();
    else nameError.textContent = 'Use 1 to 20 characters for your name.';
  });
}
