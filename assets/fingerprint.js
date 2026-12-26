/** A rough browser fingerprint. The server combines it with the IP to limit room creation. */
export function getFingerprint() {
  return [
    navigator.userAgent,
    navigator.languages.join(','),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    `${screen.width}x${screen.height}x${screen.colorDepth}`,
    devicePixelRatio,
    navigator.hardwareConcurrency,
    navigator.maxTouchPoints,
  ].join('|');
}
