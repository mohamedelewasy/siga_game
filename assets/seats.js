// Remembers this tab's seat in a room, so a refresh doesn't lose it.
const storageKey = (roomKey) => `siga-seat-${roomKey}`;

export const getSeatToken = (roomKey) => sessionStorage.getItem(storageKey(roomKey));
export const saveSeatToken = (roomKey, token) => sessionStorage.setItem(storageKey(roomKey), token);
