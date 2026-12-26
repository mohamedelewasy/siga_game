# Siga

![Siga, the smarter XO game, created by Mohamed Ewasy](assets/social-card.png)

Siga is a more advanced version of XO (tic-tac-toe) that you play in the browser, against a bot or live with a friend. You don't add new marks to the board. Each player has 3 flags and wins by moving them into a line.

## How to play

X starts on the A, B, C row and O starts on the G, H, Y row:

```
X X X      A B C
. . .      D E F
O O O      G H Y
```

1. Players take turns moving one of their own flags to any empty cell, near or far.
2. A flag is idle, and looks faded, until its first move. After that it stays active, even if it goes back to where it started.
3. The first player with all 3 flags active and in a line wins. Rows, columns and diagonals all count.

The board never fills up, so there are no draws. Each player sees their own flags at the bottom, and **Flip board** turns the board around.

## Game modes

- **Myself:** play against a bot that runs entirely in the browser. It looks 4 moves ahead but slips now and then, so you can beat it.
- **Friend:** send an invite link, or both enter the same room number. A room number is 2 to 5 letters or numbers, and a room that doesn't exist yet is created for you. If a room is full, you get other free ones to choose from.

In a room, players can change their names, keep score across rounds, and refresh the page without losing their seat.

## Run it locally

You need Node.js 22.1 or newer.

```bash
git clone https://github.com/mohamedelewasy/siga_game.git
cd siga_game
npm install
npm start
```

Then open http://localhost:3000. The pages need the server, so opening the HTML files directly doesn't work.

| Command | What it does |
|---|---|
| `npm start` | Runs the server |
| `npm run dev` | Runs the server and restarts it when server code changes |
| `npm test` | Runs the automated tests |

## Configuration

Set these as environment variables:

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `3000` | Port to listen on |
| `HOST` | `127.0.0.1` | Address to listen on. Use `0.0.0.0` to accept connections from other devices |
| `SITE_URL` | `RENDER_EXTERNAL_URL` if set, otherwise `http://localhost:PORT` | Public address, used for search engines and link previews |
| `TRUST_PROXY` | `0` | Number of proxies in front of the server, used to find each player's real IP |

The game's limits are in [constants.js](constants.js):

| Limit | Value |
|---|---|
| Rooms open at once | 100 |
| Socket connections | 250 in total, 20 per IP |
| Rooms created per hour | 5 per user (IP and browser fingerprint), 20 per IP |
| Room requests per minute | 60 per IP |
| Room closes after no activity | 30 minutes |
| Seat kept after a player disconnects | 60 seconds |

## How it works

The front end is plain HTML, CSS and JavaScript modules with no build step. The server uses Express, Socket.IO and `node-cache`.

- [assets/rules.js](assets/rules.js) holds the game rules. The browser and the server share it, and in rooms the server checks every move.
- Rooms and rate limits live in memory. A restart clears them, and the game has to run as a single server process.
- IPs and fingerprints are only kept as hashes, in memory.

```
index.html, game.html   Landing page and game page
assets/                 Styles, images and browser code
server/                 Pages, API, rooms, live play, rate limits and SEO
constants.js            Limits
server.js               Starts the server
test/                   Automated tests
```

### Room API

`GET /api/rooms/:key/validate` tells you if a room can be joined:

```json
{ "valid": true, "key": "AB", "status": "new" }
```

`status` is `new` if joining would create the room, or `waiting` if one player is already in it. When the answer is no, you get a reason and other free rooms:

```json
{
  "valid": false,
  "reason": "full",
  "message": "This room already has two players.",
  "suggestions": ["C8Q6W", "C3NYS", "EVV2D"]
}
```

`reason` is `format`, `full`, `server_full` or `too_many_requests`. The last one comes with status 429. `suggestions` is empty when no new rooms can be created or you've sent too many requests.

`GET /api/rooms/suggestions` returns free room numbers on their own.

## Deploying

Siga needs an always-on server that runs as a single process. Serverless hosting such as Vercel doesn't fit, because rooms live in one server's memory.

### Render

[render.yaml](render.yaml) has all the settings. In Render, create a new Blueprint and pick this repository. Set `SITE_URL` too if you use your own domain.

The free plan sleeps after 15 minutes without traffic and can restart at any time, which closes open rooms. A new deploy closes them too.

### Another host

1. Set `HOST=0.0.0.0`, `NODE_ENV=production` and `SITE_URL`.
2. Set `TRUST_PROXY` to the number of proxies in front of the server.
3. If you run your own reverse proxy, let WebSockets through and pass on the original `Host` header. The server refuses connections from other websites, and uses that header to tell.

### Check `TRUST_PROXY`

If it's too low, all players share one IP and hit the limits together. If it's too high, players can fake their IP. To check it after deploying, replace the address below and send 70 requests with fake IPs:

```bash
for i in $(seq 70); do curl -s -o /dev/null -w '%{http_code}\n' -H "X-Forwarded-For: 10.0.0.$i" https://YOUR-SITE/api/rooms/suggestions; done | sort | uniq -c
```

1. Some answers should be `429`. If they are all `200`, the limit isn't tracking your real IP.
2. Within the same minute, open `https://YOUR-SITE/api/rooms/suggestions` on a phone using mobile data. It should still show room numbers. If it says "Too many tries", the value is too low.

## Author

Created by **Mohamed Ewasy**. Find me on [LinkedIn](https://www.linkedin.com/in/mohamed-mostafa-el-ewasy/).
