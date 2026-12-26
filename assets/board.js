import { CELL_NAMES } from './rules.js';

const SHAPES = {
  X: '<path d="M10 10 90 90M90 10 10 90"/>',
  O: '<circle cx="50" cy="50" r="42"/>',
};

export function createBoard({ cellsEl, flagsEl, onMove }) {
  let game = null;
  let playableBy = null;
  let selected = null;

  const cellEls = CELL_NAMES.map((_, cell) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.addEventListener('click', () => onCellClick(cell));
    cellsEl.append(el);
    return el;
  });
  const flagEls = [];

  function createFlagEl({ player }) {
    const el = document.createElement('div');
    el.innerHTML = `<svg viewBox="0 0 100 100">${SHAPES[player]}</svg>`;
    flagsEl.append(el);
    return el;
  }

  function onCellClick(cell) {
    if (!playableBy) return;

    const index = game.flags.findIndex((flag) => flag.cell === cell);
    if (index !== -1) {
      if (game.flags[index].player !== playableBy) return;
      selected = index === selected ? null : index;
      render();
    } else if (selected !== null) {
      const from = game.flags[selected].cell;
      selected = null;
      render();
      onMove({ from, to: cell });
    }
  }

  function describeCell(cell) {
    const index = game.flags.findIndex((flag) => flag.cell === cell);
    if (index === -1) return `${CELL_NAMES[cell]}, empty`;
    const { player, active } = game.flags[index];
    const state = active ? 'active' : 'idle';
    return `${CELL_NAMES[cell]}, ${player}, ${state}${index === selected ? ', selected' : ''}`;
  }

  function render() {
    const color = game.turn.toLowerCase();

    cellEls.forEach((el, cell) => {
      const flag = game.flags.find((candidate) => candidate.cell === cell);
      const isTarget = !flag && selected !== null;
      const isOwnFlag = playableBy !== null && flag?.player === playableBy;
      el.className = `cell ${color}`;
      el.classList.toggle('target', isTarget);
      el.classList.toggle('playable', isTarget || isOwnFlag);
      el.classList.toggle('win', game.winningLine?.includes(cell) ?? false);
      el.setAttribute('aria-label', describeCell(cell));
    });

    game.flags.forEach((flag, index) => {
      flagEls[index] ??= createFlagEl(flag);
      const el = flagEls[index];
      el.className = `flag ${flag.player.toLowerCase()}`;
      el.classList.toggle('idle', !flag.active);
      el.classList.toggle('selected', index === selected);
      el.style.setProperty('--row', Math.floor(flag.cell / 3));
      el.style.setProperty('--col', flag.cell % 3);
    });
  }

  return {
    /** `player` is who may move right now, or null to lock the board. */
    show(nextGame, player) {
      const selectedMoved =
        selected !== null && nextGame.flags[selected].cell !== game.flags[selected].cell;
      if (!player || selectedMoved) selected = null;
      game = nextGame;
      playableBy = player;
      render();
    },
  };
}
