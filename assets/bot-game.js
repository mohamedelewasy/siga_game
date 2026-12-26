import { chooseMove } from './bot.js';
import { applyMove, createGame, opponentOf } from './rules.js';
import { track } from './track.js';
import { createView } from './view.js';

const YOU = 'X';
const BOT = 'O';
const NAMES = { [YOU]: 'You', [BOT]: 'Bot' };
const BOT_DELAY_MS = 650;

export function startBotGame() {
  const score = { X: 0, O: 0 };
  let starter = YOU;
  let game = createGame(starter);
  let botTimer = null;
  let hasStarted = false;

  const view = createView({ onMove: (move) => play(YOU, move), onNewRound: startNewRound });

  function play(player, move) {
    if (player === YOU && !hasStarted) {
      hasStarted = true;
      track('bot-game-started');
    }
    game = applyMove(game, player, move);
    if (game.winner) {
      score[game.winner] += 1;
      track('bot-round-finished', { winner: game.winner === YOU ? 'player' : 'bot' });
    }
    update();
  }

  function startNewRound() {
    clearTimeout(botTimer);
    starter = opponentOf(starter);
    game = createGame(starter);
    update();
  }

  function describeStatus() {
    if (game.winner) return game.winner === YOU ? 'You win!' : 'Bot wins!';
    return game.turn === YOU ? 'Your turn' : 'Bot is thinking';
  }

  function update() {
    const isBotTurn = !game.winner && game.turn === BOT;
    view.render({
      game,
      score,
      names: NAMES,
      bottomPlayer: YOU,
      playableBy: !game.winner && !isBotTurn ? YOU : null,
      status: describeStatus(),
      newRound: { label: 'New round', ready: game.winner !== null },
    });
    if (isBotTurn) botTimer = setTimeout(() => play(BOT, chooseMove(game)), BOT_DELAY_MS);
  }

  update();
}
