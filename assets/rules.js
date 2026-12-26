export const PLAYERS = ['X', 'O'];
export const CELL_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'Y'];

const START_CELLS = { X: [0, 1, 2], O: [6, 7, 8] };
const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export const opponentOf = (player) => (player === 'X' ? 'O' : 'X');

// Flags always keep the same order, so the UI can match each one to its element by index.
export function createGame(starter) {
  return {
    flags: PLAYERS.flatMap((player) =>
      START_CELLS[player].map((cell) => ({ player, cell, active: false }))
    ),
    turn: starter,
    winner: null,
    winningLine: null,
  };
}

function findWinningLine(flags, player) {
  const own = flags.filter((flag) => flag.player === player);
  if (!own.every((flag) => flag.active)) return null;
  return LINES.find((line) => own.every((flag) => line.includes(flag.cell))) ?? null;
}

export function legalMoves({ flags, turn, winner }) {
  if (winner) return [];
  const taken = new Set(flags.map((flag) => flag.cell));
  const empty = CELL_NAMES.map((_, cell) => cell).filter((cell) => !taken.has(cell));
  return flags
    .filter((flag) => flag.player === turn)
    .flatMap((flag) => empty.map((to) => ({ from: flag.cell, to })));
}

/** Returns the game after the move, or null if the move is illegal. */
export function applyMove(game, player, { from, to }) {
  const isLegal =
    player === game.turn &&
    legalMoves(game).some((move) => move.from === from && move.to === to);
  if (!isLegal) return null;

  const flags = game.flags.map((flag) =>
    flag.cell === from ? { ...flag, cell: to, active: true } : flag
  );
  const winningLine = findWinningLine(flags, player);
  return {
    flags,
    turn: winningLine ? player : opponentOf(player),
    winner: winningLine ? player : null,
    winningLine,
  };
}
