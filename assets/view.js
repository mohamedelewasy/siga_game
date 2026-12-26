import { createBoard } from './board.js';
import { PLAYERS } from './rules.js';

const byId = (id) => document.getElementById(id);

export function createView({ onMove, onNewRound }) {
  const statusEl = byId('status');
  const hintEl = byId('hint');
  const newRoundEl = byId('new-round');
  const defaultHint = hintEl.textContent;
  const board = createBoard({ cellsEl: byId('cells'), flagsEl: byId('flags'), onMove });

  newRoundEl.addEventListener('click', onNewRound);

  return {
    render({ game, score, names, you = null, away = null, playableBy, status, hint = defaultHint, newRound }) {
      board.show(game, playableBy);

      for (const player of PLAYERS) {
        byId(`name-${player}`).textContent = names[player];
        byId(`score-${player}`).textContent = score[player];
        const card = byId(`player-${player}`);
        card.classList.toggle('current', player === game.turn);
        card.classList.toggle('away', player === away);
        card.classList.toggle('you', player === you);
      }

      statusEl.className = game.turn.toLowerCase();
      statusEl.textContent = status;
      hintEl.textContent = hint;

      newRoundEl.textContent = newRound.label;
      newRoundEl.disabled = newRound.disabled ?? false;
      newRoundEl.classList.toggle('ready', newRound.ready ?? false);
    },

    /** Replaces the game with a message, plus links to other rooms if there are any. */
    showNotice(message, rooms = []) {
      byId('game').hidden = true;
      byId('notice').hidden = false;
      byId('notice-message').textContent = message;
      byId('notice-rooms').replaceChildren(
        ...rooms.map((key) => {
          const link = document.createElement('a');
          link.className = 'button';
          link.href = `game.html?room=${encodeURIComponent(key)}`;
          link.textContent = key;
          return link;
        })
      );
      byId('notice-rooms-label').hidden = rooms.length === 0;
    },
  };
}
