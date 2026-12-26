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
| `SITE_URL` | `http://localhost:PORT` | Public address, used for search engines and link previews |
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

Siga needs an always-on server that runs as a single process, because rooms live in its memory. Serverless hosting such as Vercel doesn't fit.

These steps are for an Ubuntu or Debian VPS with Node.js 22.1 or newer, Git, nginx, Certbot and [PM2](https://pm2.keymetrics.io). The domain must already point to the server. Run them as root.

1. Install the game:

   ```bash
   cd /home
   git clone https://github.com/mohamedelewasy/siga_game.git
   cd siga_game
   npm ci --omit=dev
   ```

2. Create a limited user for the game, then start it with PM2. PM2 runs as root, but the game runs as `siga`, which can't log in or change the code. The settings, including the user, port and domain, are in [ecosystem.config.cjs](ecosystem.config.cjs):

   ```bash
   useradd --system --user-group --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin siga
   pm2 start ecosystem.config.cjs
   pm2 save
   ```

   Run `pm2 startup` once and follow what it prints, so the game comes back after a reboot.

3. Add the nginx site from [deploy/nginx.conf](deploy/nginx.conf), then turn on HTTPS:

   ```bash
   cp deploy/nginx.conf /etc/nginx/sites-available/siga
   ln -s /etc/nginx/sites-available/siga /etc/nginx/sites-enabled/siga
   nginx -t && systemctl reload nginx
   certbot --nginx -d siga-xo.duckdns.org
   ```

### Automatic deploys

Every push to `main` runs the tests, then puts that commit live with [deploy.yml](.github/workflows/deploy.yml). Pull requests only run the tests, and changes to Markdown files alone don't deploy. A deploy restarts the server, which closes open rooms.

GitHub signs in with a key that can only run [deploy/deploy.sh](deploy/deploy.sh). To set it up:

1. On the server, install the script:

   ```bash
   install -m 755 /home/siga_game/deploy/deploy.sh /usr/local/bin/deploy-siga
   ```

2. Create a key pair just for this. Add its public half to `/root/.ssh/authorized_keys` on one line, starting with `restrict,command="/usr/local/bin/deploy-siga"`.
3. Save the private half as the `DEPLOY_SSH_KEY` secret of the GitHub repository.

The server's address and public host key are in `deploy.yml`. Update them if the server changes.

Deploys never run code from the repo as root, so two files need a manual step after they change:

- `deploy/deploy.sh`: run the install command above again.
- `ecosystem.config.cjs`: run `pm2 delete siga && pm2 start ecosystem.config.cjs && pm2 save` in `/home/siga_game`.

`TRUST_PROXY` is the number of proxies in front of the server, which is 1 for nginx alone. If it's too low, all players share one IP and hit the limits together. If it's too high, players can fake their IP.

## Visitor stats

Visits are counted by [Umami](https://umami.is), without cookies, at https://stats-siga-xo.duckdns.org. It only counts the live site, and room numbers are never sent. The script tag is in `index.html` and `game.html`, and [assets/track.js](assets/track.js) sends these events:

| Event | Sent when |
| --- | --- |
| `play-clicked` | Someone presses Play on the landing page |
| `bot-game-started` | A player makes their first move against the bot |
| `bot-round-finished` | A bot round ends, with `winner` set to `player` or `bot` |
| `friend-room-opened` | The first player enters a friend room |
| `friend-game-started` | The second player joins |
| `friend-round-finished` | A friend round ends |

Umami runs on the same VPS from `/opt/umami`, with its own database. To update it, change the version in `docker-compose.yml` there, then run `docker compose up -d`.

## Author

Created by **Mohamed Ewasy**. Find me on [LinkedIn](https://www.linkedin.com/in/mohamed-mostafa-el-ewasy/).
