const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = process.env.PORT || 3000;
const INDEX = { file: 'index.html', type: 'text/html' };
const ROUTES = {
  '/': INDEX,
  '/index.html': INDEX,
  '/game.html': { file: 'game.html', type: 'text/html' },
  '/assets/shared.css': { file: 'assets/shared.css', type: 'text/css' },
  '/assets/landing.css': { file: 'assets/landing.css', type: 'text/css' },
  '/assets/landing.js': { file: 'assets/landing.js', type: 'text/javascript' },
  '/assets/main.css': { file: 'assets/main.css', type: 'text/css' },
  '/assets/script.js': { file: 'assets/script.js', type: 'text/javascript' },
};

http
  .createServer((req, res) => {
    const [pathname] = req.url.split('?');
    if (!Object.hasOwn(ROUTES, pathname)) {
      res.writeHead(404).end('Not found');
      return;
    }
    const { file, type } = ROUTES[pathname];
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
    fs.createReadStream(path.join(__dirname, file)).pipe(res);
  })
  .listen(PORT, '127.0.0.1', () => {
    console.log(`Siga is running at http://localhost:${PORT}`);
  });
