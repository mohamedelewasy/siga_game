import { createSigaServer } from './server/app.js';

const HOST = process.env.HOST || '127.0.0.1';
const PORT = process.env.PORT || 3000;
// How many proxies sit in front of the server. Leave at 0 when there are none.
const TRUST_PROXY = Number(process.env.TRUST_PROXY || 0);

if (!Number.isInteger(TRUST_PROXY) || TRUST_PROXY < 0) {
  throw new Error('TRUST_PROXY must be a whole number, such as 0 or 1.');
}

const { httpServer } = createSigaServer({ trustedProxies: TRUST_PROXY });

httpServer.listen(PORT, HOST, () => {
  console.log(`Siga is running at http://${HOST === '127.0.0.1' ? 'localhost' : HOST}:${PORT}`);
});
