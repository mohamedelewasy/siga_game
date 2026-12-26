// The room key and name lengths are also set as input limits in index.html and game.html.
export const ROOM_KEY_MIN_LENGTH = 2;
export const ROOM_KEY_MAX_LENGTH = 5;
export const PLAYER_NAME_MAX_LENGTH = 20;

export const MAX_ROOMS = 100;
export const ROOM_TTL_SECONDS = 30 * 60;
export const ROOM_SUGGESTION_COUNT = 3;

export const MAX_SOCKET_CONNECTIONS = 250;
export const MAX_CONNECTIONS_PER_IP = 20;
/** How long a disconnected player keeps their seat. */
export const RECONNECT_GRACE_SECONDS = 60;

/** A user is an IP plus a browser fingerprint. The per-IP cap is looser because people share IPs. */
export const MAX_ROOMS_PER_USER = 5;
export const MAX_ROOMS_PER_IP = 20;
export const ROOM_LIMIT_WINDOW_SECONDS = 60 * 60;

/** Checking, suggesting and joining rooms, counted together. */
export const MAX_ROOM_REQUESTS_PER_IP = 60;
export const ROOM_REQUEST_WINDOW_SECONDS = 60;
