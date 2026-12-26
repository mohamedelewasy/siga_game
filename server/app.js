import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import * as defaultLimits from '../constants.js';
import { identify } from './identity.js';
import { createLimiter } from './limiter.js';
import { createRoomStore } from './rooms.js';
import { buildRobotsTxt, buildSitemap } from './seo.js';
import { attachSockets } from './sockets.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** `siteUrl` is the public address, such as https://example.com, with no slash at the end. */
export function createSigaServer({
  limits = defaultLimits,
  trustedProxies = 0,
  siteUrl = 'http://localhost:3000',
} = {}) {
  const rooms = createRoomStore(limits);
  const roomRequests = createLimiter({
    max: limits.MAX_ROOM_REQUESTS_PER_IP,
    windowSeconds: limits.ROOM_REQUEST_WINDOW_SECONDS,
  });

  function limitRoomRequests(req, res, next) {
    const { ipId } = identify(req, trustedProxies);
    if (roomRequests.isFull(ipId)) {
      return res.status(429).json({
        valid: false,
        reason: 'too_many_requests',
        message: 'Too many tries. Wait a minute and try again.',
        suggestions: [],
      });
    }
    roomRequests.add(ipId);
    next();
  }

  const app = express();
  app.disable('x-powered-by');

  /** Search engines and link previews need full addresses, so pages carry a placeholder. */
  async function sendPage(res, file) {
    const html = await readFile(`${ROOT}${file}`, 'utf8');
    res.type('html').send(html.replaceAll('{{SITE_URL}}', siteUrl));
  }

  // Only these pages and the assets folder are public, never the project root.
  app.get('/', (req, res) => sendPage(res, 'index.html'));
  // One address per page, so search engines don't see the homepage twice.
  app.get('/index.html', (req, res) => res.redirect(301, '/'));
  app.get('/game.html', (req, res) => {
    // Rooms are private and short-lived, so they stay out of search results.
    if (req.query.room !== undefined) res.set('X-Robots-Tag', 'noindex');
    return sendPage(res, 'game.html');
  });
  app.get('/robots.txt', (req, res) => res.type('text').send(buildRobotsTxt(siteUrl)));
  app.get('/sitemap.xml', (req, res) => res.type('xml').send(buildSitemap(siteUrl)));
  app.use('/assets', express.static(`${ROOT}assets`));

  app.use('/api/rooms', limitRoomRequests, (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.get('/api/rooms/suggestions', (req, res) => res.json(rooms.suggest()));
  app.get('/api/rooms/:key/validate', (req, res) => res.json(rooms.validate(req.params.key)));

  const httpServer = createServer(app);
  const io = attachSockets(httpServer, { rooms, roomRequests, limits, trustedProxies });
  return { httpServer, io };
}
