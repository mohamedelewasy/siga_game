import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseMove } from '../assets/bot.js';
import { applyMove, createGame, legalMoves } from '../assets/rules.js';

function play(moves) {
  return moves.reduce((game, [from, to]) => {
    const next = applyMove(game, game.turn, { from, to });
    assert.ok(next, `move ${from} to ${to} should be legal`);
    return next;
  }, createGame('X'));
}

test('a line with an idle flag does not win', () => {
  // X holds 0, 4 and 8, but the flag on 0 has never moved.
  const game = play([[1, 4], [8, 1], [2, 8]]);
  assert.equal(game.winner, null);
  assert.equal(game.turn, 'O');
});

test('a flag stays active after returning to its starting cell', () => {
  const game = play([[1, 4], [8, 1], [2, 8], [1, 2], [0, 1], [2, 3], [1, 0]]);
  assert.equal(game.winner, 'X');
  assert.deepEqual(game.winningLine, [0, 4, 8]);
  assert.deepEqual(legalMoves(game), []);
});

test('illegal moves are refused', () => {
  const game = createGame('X');
  const illegal = [
    ['O', { from: 6, to: 3 }], // not O's turn
    ['X', { from: 6, to: 3 }], // not X's flag
    ['X', { from: 0, to: 1 }], // taken cell
    ['X', { from: 3, to: 4 }], // no flag there
    ['X', { from: 0, to: 9 }], // off the board
    ['X', { from: '0', to: 4 }],
    ['X', {}],
  ];
  for (const [player, move] of illegal) assert.equal(applyMove(game, player, move), null);
});

test('the bot takes a winning move even when it slips', () => {
  // O needs 8 to 5 to complete the middle row.
  const game = play([[2, 5], [6, 3], [5, 2], [7, 4], [2, 6]]);
  const alwaysSlip = () => 0;
  assert.deepEqual(chooseMove(game, alwaysSlip), { from: 8, to: 5 });
});
