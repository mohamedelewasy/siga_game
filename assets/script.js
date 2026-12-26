const CELL_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'Y'];
const START_CELLS = { X: [0, 1, 2], O: [6, 7, 8] };
const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];
const SHAPES = {
  X: '<path d="M10 10 90 90M90 10 10 90"/>',
  O: '<circle cx="50" cy="50" r="42"/>',
};

const score = { X: 0, O: 0 };
let starter = 'X';
let turn, flags, selected, winningLine;

const cellsEl = document.getElementById('cells');
const flagsEl = document.getElementById('flags');
const statusEl = document.getElementById('status');
const newRoundEl = document.getElementById('new-round');

const cellEls = CELL_NAMES.map((_, cell) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.addEventListener('click', () => onCellClick(cell));
  cellsEl.append(el);
  return el;
});

const opponentOf = (player) => (player === 'X' ? 'O' : 'X');
const flagAt = (cell) => flags.find((flag) => flag.cell === cell);

function createFlag(player, cell) {
  const el = document.createElement('div');
  el.innerHTML = `<svg viewBox="0 0 100 100">${SHAPES[player]}</svg>`;
  flagsEl.append(el);
  return { player, cell, active: false, el };
}

function startRound() {
  flagsEl.replaceChildren();
  flags = ['X', 'O'].flatMap((player) =>
    START_CELLS[player].map((cell) => createFlag(player, cell))
  );
  turn = starter;
  selected = null;
  winningLine = null;
  render();
}

function findWinningLine(player) {
  const own = flags.filter((flag) => flag.player === player);
  if (!own.every((flag) => flag.active)) return null;
  return LINES.find((line) => own.every((flag) => line.includes(flag.cell))) ?? null;
}

function onCellClick(cell) {
  if (winningLine) return;

  const flag = flagAt(cell);
  if (flag) {
    if (flag.player !== turn) return;
    selected = flag === selected ? null : flag;
  } else if (selected) {
    moveSelectedTo(cell);
  }
  render();
}

function moveSelectedTo(cell) {
  selected.cell = cell;
  selected.active = true;
  selected = null;

  winningLine = findWinningLine(turn);
  if (winningLine) {
    score[turn] += 1;
  } else {
    turn = opponentOf(turn);
  }
}

function describeCell(cell) {
  const flag = flagAt(cell);
  if (!flag) return `${CELL_NAMES[cell]}, empty`;
  const state = flag.active ? 'active' : 'idle';
  return `${CELL_NAMES[cell]}, ${flag.player}, ${state}${flag === selected ? ', selected' : ''}`;
}

function render() {
  const color = turn.toLowerCase();

  cellEls.forEach((el, cell) => {
    const flag = flagAt(cell);
    const isTarget = !flag && selected !== null;
    const isOwnFlag = !winningLine && flag?.player === turn;
    el.className = `cell ${color}`;
    el.classList.toggle('target', isTarget);
    el.classList.toggle('playable', isTarget || isOwnFlag);
    el.classList.toggle('win', winningLine?.includes(cell) ?? false);
    el.setAttribute('aria-label', describeCell(cell));
  });

  flags.forEach((flag) => {
    flag.el.className = `flag ${flag.player.toLowerCase()}`;
    flag.el.classList.toggle('idle', !flag.active);
    flag.el.classList.toggle('selected', flag === selected);
    flag.el.style.setProperty('--row', Math.floor(flag.cell / 3));
    flag.el.style.setProperty('--col', flag.cell % 3);
  });

  for (const player of ['X', 'O']) {
    document.getElementById(`score-${player}`).textContent = score[player];
    document.getElementById(`player-${player}`).classList.toggle('current', player === turn);
  }

  statusEl.className = color;
  statusEl.textContent = winningLine ? `${turn} wins!` : `${turn}'s turn`;
  newRoundEl.classList.toggle('ready', winningLine !== null);
}

newRoundEl.addEventListener('click', () => {
  starter = opponentOf(starter);
  startRound();
});

startRound();
