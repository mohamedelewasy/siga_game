import { applyMove, legalMoves, opponentOf } from './rules.js';

const SEARCH_DEPTH = 4;
// Perfect play never ends, so the bot sometimes misses a threat to stay beatable.
const SLIP_CHANCE = 0.15;
const WIN_SCORE = 100;

const countActive = (game, player) =>
  game.flags.filter((flag) => flag.player === player && flag.active).length;

/** How good the position is for the player whose turn it is. */
function evaluate(game, depth) {
  if (game.winner) return -(WIN_SCORE + depth);
  if (depth === 0) {
    return countActive(game, game.turn) - countActive(game, opponentOf(game.turn));
  }
  return Math.max(
    ...legalMoves(game).map((move) => -evaluate(applyMove(game, game.turn, move), depth - 1))
  );
}

export function chooseMove(game, random = Math.random) {
  const depth = random() < SLIP_CHANCE ? 1 : SEARCH_DEPTH;
  const scored = legalMoves(game).map((move) => ({
    move,
    score: -evaluate(applyMove(game, game.turn, move), depth - 1),
  }));
  const best = Math.max(...scored.map(({ score }) => score));
  const bestMoves = scored.filter(({ score }) => score === best);
  return bestMoves[Math.floor(random() * bestMoves.length)].move;
}
