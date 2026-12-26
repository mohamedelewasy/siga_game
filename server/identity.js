import { createHmac, randomBytes } from 'node:crypto';
import { isIPv6 } from 'node:net';

const FINGERPRINT_MAX_LENGTH = 500;
const SECRET = randomBytes(32);

const hash = (value) => createHmac('sha256', SECRET).update(value).digest('hex');

/** One IPv6 user usually owns a whole /64 network, so count that as a single address. */
function normalizeIp(ip) {
  const address = ip.replace(/^::ffff:(?=\d+\.)/i, '');
  if (!isIPv6(address)) return address;
  const [head, tail] = address.split('::');
  const headGroups = head ? head.split(':') : [];
  const tailGroups = tail ? tail.split(':') : [];
  const zeros = tail === undefined ? 0 : 8 - headGroups.length - tailGroups.length;
  return [...headGroups, ...Array(zeros).fill('0'), ...tailGroups]
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(':');
}

/**
 * `trustedProxies` is how many proxies sit in front of the server. Each one appends the address
 * it saw to X-Forwarded-For, so anything further left can be faked and is ignored.
 */
export function getClientIp(request, trustedProxies) {
  const forwarded = (request.headers['x-forwarded-for'] ?? '')
    .split(',')
    .map((ip) => ip.trim())
    .filter(Boolean);
  const chain = [...forwarded, request.socket.remoteAddress ?? ''];
  return normalizeIp(chain[Math.max(0, chain.length - 1 - trustedProxies)]);
}

/** Only hashes are kept, never the raw IP or fingerprint. */
export function identify(request, trustedProxies, fingerprint) {
  const ip = getClientIp(request, trustedProxies);
  const print = typeof fingerprint === 'string' ? fingerprint.slice(0, FINGERPRINT_MAX_LENGTH) : '';
  return { ipId: hash(ip), userId: hash(`${ip}|${print}`) };
}
