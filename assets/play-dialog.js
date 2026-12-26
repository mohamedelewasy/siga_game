import { copyWithFeedback } from './clipboard.js';
import { getSeatToken } from './seats.js';

const byId = (id) => document.getElementById(id);
const dialog = byId('play-dialog');
const errorEl = byId('room-error');
const suggestionsEl = byId('room-suggestions');
const roomInput = byId('room-input');

const roomPath = (key) => `game.html?room=${encodeURIComponent(key)}`;

async function fetchJson(url) {
  const response = await fetch(url);
  return response.json();
}

function showError(message, suggestions = []) {
  errorEl.textContent = message;
  suggestionsEl.replaceChildren(
    ...suggestions.map((key) => {
      const link = document.createElement('a');
      link.className = 'button';
      link.href = roomPath(key);
      link.textContent = key;
      return link;
    })
  );
}

function showStep(id) {
  for (const step of dialog.querySelectorAll('.step')) step.hidden = step.id !== id;
}

async function showFriendStep() {
  showStep('step-friend');
  showError('');
  byId('invite').hidden = true;
  try {
    const { suggestions, message } = await fetchJson('/api/rooms/suggestions');
    if (!suggestions?.length) return showError(message);
    const path = roomPath(suggestions[0]);
    byId('invite-link').value = new URL(path, location.href).href;
    byId('open-room').href = path;
    byId('invite').hidden = false;
  } catch {
    showError("Couldn't reach the server. Check your connection and try again.");
  }
}

async function enterRoom(event) {
  event.preventDefault();
  const key = roomInput.value.trim().toUpperCase();
  if (!key) return showError('Enter a room number first.');
  // A returning player's own room can look full, so let the server check their seat instead.
  if (getSeatToken(key)) return location.assign(roomPath(key));

  showError('');
  try {
    const result = await fetchJson(`/api/rooms/${encodeURIComponent(key)}/validate`);
    if (result.valid) location.assign(roomPath(key));
    else showError(result.message, result.suggestions);
  } catch {
    showError("Couldn't reach the server. Check your connection and try again.");
  }
}

byId('play').addEventListener('click', () => {
  showStep('step-players');
  dialog.showModal();
});
byId('choose-friend').addEventListener('click', showFriendStep);
byId('back').addEventListener('click', () => showStep('step-players'));
byId('copy-link').addEventListener('click', (event) =>
  copyWithFeedback(event.currentTarget, byId('invite-link').value)
);
byId('room-form').addEventListener('submit', enterRoom);
dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
