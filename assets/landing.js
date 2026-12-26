// Cells are numbered 0 to 8, left to right, top to bottom.
// The winner's single idle flag makes the winning move to the `to` cell.
const DEMOS = [
  { winner: 'x', to: 8, active: { x: [0, 4], o: [3] }, idle: { x: [2], o: [6, 7] } },
  { winner: 'o', to: 5, active: { x: [6], o: [3, 4] }, idle: { x: [0, 1], o: [8] } },
  { winner: 'x', to: 2, active: { x: [5, 8], o: [4] }, idle: { x: [0], o: [6, 7] } },
];

const boardEl = document.querySelector('.demo');
const cellEls = [...boardEl.querySelectorAll('.cell')];
const flagEls = {
  x: [...boardEl.querySelectorAll('.flag.x')],
  o: [...boardEl.querySelectorAll('.flag.o')],
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function placeFlag(el, cell, isIdle) {
  el.style.setProperty('--row', Math.floor(cell / 3));
  el.style.setProperty('--col', cell % 3);
  el.classList.toggle('idle', isIdle);
}

function setUpDemo({ active, idle }) {
  cellEls.forEach((el) => (el.className = 'cell'));
  for (const player of ['x', 'o']) {
    const cells = [...active[player], ...idle[player]];
    cells.forEach((cell, i) =>
      placeFlag(flagEls[player][i], cell, idle[player].includes(cell))
    );
  }
}

async function playDemo(demo) {
  const { winner, to, active } = demo;

  boardEl.classList.add('hidden');
  setUpDemo(demo);
  // Apply the new positions while hidden, so flags don't slide in from the last demo.
  boardEl.getBoundingClientRect();
  boardEl.classList.remove('hidden');
  await wait(1500);

  placeFlag(flagEls[winner].at(-1), to, false);
  await wait(350);

  [...active[winner], to].forEach((cell) => cellEls[cell].classList.add(winner, 'win'));
  await wait(2500);

  boardEl.classList.add('hidden');
  await wait(300);
}

async function playDemos() {
  while (true) {
    for (const demo of DEMOS) await playDemo(demo);
  }
}

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) playDemos();
