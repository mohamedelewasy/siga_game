import assert from 'node:assert/strict';
import { once } from 'node:events';
import { afterEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { io as connectClient } from 'socket.io-client';
import * as constants from '../constants.js';
import { createSigaServer } from '../server/app.js';

const X_WINS = [[1, 4], [8, 1], [2, 8], [1, 2], [0, 1], [2, 3], [1, 0]];
const cleanups = [];

afterEach(async () => {
  while (cleanups.length) await cleanups.pop()();
});

async function startServer(overrides = {}, options = {}) {
  const { httpServer, io } = createSigaServer({
    limits: { ...constants, ...overrides },
    ...options,
  });
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  cleanups.push(() => io.close());
  const url = `http://127.0.0.1:${httpServer.address().port}`;

  async function connect({ fingerprint = 'test-browser', headers } = {}) {
    const socket = connectClient(url, {
      auth: { fingerprint },
      extraHeaders: headers,
      forceNew: true,
      reconnection: false,
    });
    cleanups.push(() => socket.disconnect());
    socket.on('room:state', (room) => (socket.room = room));
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    return socket;
  }

  async function join(key, { token, ...client } = {}) {
    const socket = await connect(client);
    const seat = await socket.emitWithAck('room:join', { key, token });
    return { socket, seat };
  }

  const get = async (path, headers) => {
    const response = await fetch(url + path, { headers });
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  const validate = async (key) => (await get(`/api/rooms/${key}/validate`)).body;

  return { url, connect, join, get, validate };
}

async function until(check, message) {
  for (let i = 0; i < 100; i += 1) {
    if (check()) return;
    await sleep(20);
  }
  assert.fail(message);
}

test('validate reports new, waiting and full rooms, and suggests free ones', async () => {
  const { join, validate } = await startServer();
  assert.deepEqual(await validate('ab'), { valid: true, key: 'AB', status: 'new' });

  await join('AB');
  assert.equal((await validate('AB')).status, 'waiting');

  await join('ab');
  const full = await validate('AB');
  assert.equal(full.valid, false);
  assert.equal(full.reason, 'full');
  assert.equal(full.suggestions.length, constants.ROOM_SUGGESTION_COUNT);
  for (const key of full.suggestions) assert.equal((await validate(key)).status, 'new');
});

test('room keys must be 2 to 5 letters or numbers', async () => {
  const { validate } = await startServer();
  for (const key of ['A', 'ABCDEF', 'A-B', '%20%20', 'A%2FB']) {
    assert.equal((await validate(key)).reason, 'format', key);
  }
  for (const key of ['A1', 'ABCDE']) assert.equal((await validate(key)).valid, true, key);
});

test('a third player is stopped and offered other rooms', async () => {
  const { join } = await startServer();
  assert.equal((await join('ROOM')).seat.player, 'X');
  assert.equal((await join('ROOM')).seat.player, 'O');
  const { seat } = await join('ROOM');
  assert.equal(seat.valid, false);
  assert.equal(seat.reason, 'full');
  assert.equal(seat.suggestions.length, constants.ROOM_SUGGESTION_COUNT);
});

test('only one of many simultaneous joins gets the last seat', async () => {
  const { join } = await startServer();
  await join('RACE');
  const results = await Promise.all(Array.from({ length: 8 }, () => join('RACE')));
  assert.equal(results.filter(({ seat }) => seat.valid).length, 1);
});

test('a full game is played, scored and restarted by the server', async () => {
  const { join } = await startServer();
  const x = await join('GAME');
  const o = await join('GAME');

  const early = await o.socket.emitWithAck('game:move', { from: 6, to: 3 });
  assert.equal(early.ok, false, "O can't move on X's turn");

  for (const [i, [from, to]] of X_WINS.entries()) {
    const { socket } = i % 2 === 0 ? x : o;
    assert.equal((await socket.emitWithAck('game:move', { from, to })).ok, true);
  }
  await until(() => o.socket.room.game.winner === 'X', 'O should see X win');
  assert.deepEqual(o.socket.room.score, { X: 1, O: 0 });

  assert.equal((await o.socket.emitWithAck('game:new-round', { round: 1 })).ok, true);
  await until(() => x.socket.room.round === 2, 'round 2 should start');
  assert.equal(x.socket.room.game.turn, 'O');

  const stale = await x.socket.emitWithAck('game:new-round', { round: 1 });
  assert.equal(stale.ok, false, 'a late click must not count for the next round');
});

test('a new round during play needs both players', async () => {
  const { join } = await startServer();
  const x = await join('VOTE');
  const o = await join('VOTE');
  await x.socket.emitWithAck('game:new-round', { round: 1 });
  await x.socket.emitWithAck('game:new-round', { round: 1 });
  await until(() => o.socket.room.newRoundVotes.length === 1, 'O should see the request');
  assert.equal(o.socket.room.round, 1);
  await o.socket.emitWithAck('game:new-round', { round: 1 });
  await until(() => x.socket.room.round === 2, 'round 2 should start');
});

test('moves are refused until a second player joins', async () => {
  const { join } = await startServer();
  const { socket } = await join('SOLO');
  assert.equal((await socket.emitWithAck('game:move', { from: 0, to: 3 })).ok, false);
});

test('names are cleaned, limited and shared with the other player', async () => {
  const { join } = await startServer();
  const x = await join('NAME');
  const o = await join('NAME');
  const rename = async (name) => (await x.socket.emitWithAck('player:rename', { name })).ok;

  assert.equal(await rename('  Mo\u200b   Ewasy '), true);
  await until(() => o.socket.room.players.X.name === 'Mo Ewasy', 'O should see the new name');
  for (const name of ['', '   ', 'a'.repeat(21), 42, null]) assert.equal(await rename(name), false);
});

test('seat tokens and socket ids are never sent to the other player', async () => {
  const { join } = await startServer();
  const x = await join('SAFE');
  const o = await join('SAFE');
  await until(() => o.socket.room, 'O should get the room');
  const sent = JSON.stringify([o.socket.room, o.seat.room]);
  assert.equal(sent.includes(x.seat.token), false);
  assert.equal(sent.includes(x.socket.id), false);
});

test('a player who reconnects in time keeps their seat and the game', async () => {
  const { join } = await startServer({ RECONNECT_GRACE_SECONDS: 0.3 });
  const x = await join('BACK');
  const o = await join('BACK');
  await x.socket.emitWithAck('game:move', { from: 0, to: 4 });

  x.socket.disconnect();
  await until(() => o.socket.room.players.X.connected === false, 'O should see X drop');
  const again = await join('BACK', { token: x.seat.token });
  assert.equal(again.seat.player, 'X');

  await sleep(500);
  assert.equal(o.socket.room.players.X.connected, true);
  assert.equal(o.socket.room.game.flags[0].cell, 4);
});

test('a seat is freed after the grace period, and an empty room is deleted', async () => {
  const { join, validate } = await startServer({ RECONNECT_GRACE_SECONDS: 0.1 });
  const x = await join('GONE');
  const o = await join('GONE');
  const left = once(o.socket, 'room:player-left');
  x.socket.disconnect();
  assert.deepEqual((await left)[0], { name: 'Player X' });
  assert.equal((await validate('GONE')).status, 'waiting');

  o.socket.disconnect();
  await sleep(300);
  assert.equal((await validate('GONE')).status, 'new');
});

test('opening the same seat twice closes the older connection', async () => {
  const { join } = await startServer();
  const first = await join('TABS');
  const replaced = once(first.socket, 'room:replaced');
  const second = await join('TABS', { token: first.seat.token });
  await replaced;
  assert.equal(second.seat.player, 'X');
  assert.equal(second.seat.room.players.O, null);
});

test('an inactive room expires', async () => {
  const { join, validate } = await startServer({ ROOM_TTL_SECONDS: 0.2 });
  const { socket } = await join('IDLE');
  const expired = once(socket, 'room:expired');
  await sleep(300);
  assert.equal((await validate('IDLE')).status, 'new');
  await expired;
});

test('the total number of rooms is capped', async () => {
  const { join, validate, get } = await startServer({ MAX_ROOMS: 2 });
  await join('R1');
  await join('R2');
  assert.deepEqual((await validate('R3')).reason, 'server_full');
  assert.deepEqual((await validate('R3')).suggestions, []);
  assert.equal((await join('R3')).seat.reason, 'server_full');
  assert.equal((await get('/api/rooms/suggestions')).body.reason, 'server_full');
  assert.equal((await join('R1')).seat.player, 'O', 'existing rooms still accept players');
});

test('room creation is capped per user, then per IP', async () => {
  const { join } = await startServer({ MAX_ROOMS_PER_USER: 2, MAX_ROOMS_PER_IP: 3 });
  assert.equal((await join('A1')).seat.valid, true);
  assert.equal((await join('A2')).seat.valid, true);
  assert.equal((await join('A3')).seat.reason, 'creation_limit');
  assert.equal((await join('A1')).seat.valid, true, 'joining does not count as creating');

  assert.equal((await join('B1', { fingerprint: 'other' })).seat.valid, true);
  assert.equal((await join('B2', { fingerprint: 'other' })).seat.reason, 'creation_limit');
});

test('socket connections are capped, and closing one frees its place', async () => {
  const { connect } = await startServer({ MAX_SOCKET_CONNECTIONS: 2 });
  const first = await connect();
  await connect();
  await assert.rejects(connect(), /server is full/);
  first.disconnect();
  await sleep(100);
  await connect();
});

test('connections are capped per IP', async () => {
  const { connect } = await startServer({ MAX_CONNECTIONS_PER_IP: 1 }, { trustedProxies: 1 });
  await connect({ headers: { 'x-forwarded-for': '1.1.1.1' } });
  await assert.rejects(connect({ headers: { 'x-forwarded-for': '1.1.1.1' } }), /your network/);
  await connect({ headers: { 'x-forwarded-for': '2.2.2.2' } });
});

test('other websites cannot connect', async () => {
  const { url, connect } = await startServer();
  await assert.rejects(connect({ headers: { origin: 'https://evil.example' } }));
  await assert.rejects(connect({ headers: { origin: 'null' } }));
  await connect({ headers: { origin: url } });
});

test('room requests are limited per IP, and a faked IP header does not help', async () => {
  const { get } = await startServer({ MAX_ROOM_REQUESTS_PER_IP: 2 });
  const ask = (ip) => get('/api/rooms/AB/validate', { 'x-forwarded-for': ip });
  assert.equal((await ask('1.1.1.1')).status, 200);
  assert.equal((await ask('2.2.2.2')).status, 200);
  assert.equal((await ask('3.3.3.3')).status, 429);
});

test('behind one proxy, only the address that proxy added is used', async () => {
  const { get } = await startServer({ MAX_ROOM_REQUESTS_PER_IP: 1 }, { trustedProxies: 1 });
  const ask = (chain) => get('/api/rooms/AB/validate', { 'x-forwarded-for': chain });
  assert.equal((await ask('9.9.9.9, 1.1.1.1')).status, 200);
  assert.equal((await ask('8.8.8.8, 1.1.1.1')).status, 429);
  assert.equal((await ask('2.2.2.2')).status, 200);
  assert.equal((await ask('2001:db8:1:2::1')).status, 200);
  assert.equal((await ask('2001:db8:1:2:3:4:5:6')).status, 429, 'same IPv6 network');
});

test('malformed messages do not crash the server', async () => {
  const { connect, validate } = await startServer();
  const socket = await connect();
  for (const event of ['room:join', 'game:move', 'game:new-round', 'player:rename']) {
    for (const payload of [null, undefined, 'x', 7, [], { key: {} }]) socket.emit(event, payload);
    socket.emit(event);
  }
  await sleep(100);
  assert.equal((await validate('OK')).valid, true);
});

test('only the pages and assets are public', async () => {
  const { get } = await startServer();
  for (const path of ['/', '/index.html', '/game.html', '/assets/rules.js', '/socket.io/socket.io.esm.min.js']) {
    assert.equal((await get(path)).status, 200, path);
  }
  for (const path of ['/server.js', '/constants.js', '/package.json', '/CLAUDE.md', '/.git/config', '/assets/..%2fserver.js']) {
    assert.notEqual((await get(path)).status, 200, path);
  }
});

test('pages, robots.txt and sitemap.xml use the public address', async () => {
  const siteUrl = 'https://siga.example';
  const { url } = await startServer({}, { siteUrl });
  const text = async (path) => (await fetch(url + path)).text();

  const home = await text('/');
  assert.ok(home.includes(`<link rel="canonical" href="${siteUrl}/">`));
  for (const page of [home, await text('/game.html')]) {
    assert.equal(page.includes('{{'), false, 'no placeholder should be left');
    assert.ok(page.includes(`content="${siteUrl}/assets/social-card.png"`));
  }

  const [, json] = home.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
  const author = JSON.parse(json)['@graph'].find((item) => item['@type'] === 'Person');
  assert.equal(author.name, 'Mohamed Ewasy');

  const robots = await text('/robots.txt');
  assert.match(robots, /User-agent: \*\nAllow: \//);
  assert.equal(robots.includes('Disallow'), false);
  assert.ok(robots.includes(`Sitemap: ${siteUrl}/sitemap.xml`));
  assert.ok((await text('/sitemap.xml')).includes(`<loc>${siteUrl}/</loc>`));
});

test('/index.html redirects to the homepage address', async () => {
  const { url } = await startServer();
  const response = await fetch(`${url}/index.html`, { redirect: 'manual' });
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), '/');
});

test('only room links are kept out of search results', async () => {
  const { url } = await startServer();
  const robotsTag = async (path) => (await fetch(url + path)).headers.get('x-robots-tag');
  assert.equal(await robotsTag('/'), null);
  assert.equal(await robotsTag('/game.html'), null);
  assert.equal(await robotsTag('/game.html?room=AB'), 'noindex');
});
