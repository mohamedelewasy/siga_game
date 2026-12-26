import { startBotGame } from './bot-game.js';

const roomKey = new URLSearchParams(location.search).get('room');

if (roomKey === null) {
  startBotGame();
} else {
  // Loaded only for rooms, so playing the bot never opens a connection.
  const { startOnlineGame } = await import('./online-game.js');
  startOnlineGame(roomKey);
}
