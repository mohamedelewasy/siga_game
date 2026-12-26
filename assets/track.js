const script = document.querySelector('script[data-website-id]');

/** The stats script loads on its own time and may be blocked, so the game never waits for it. */
export function track(event, data) {
  const send = () => window.umami?.track(event, data);
  if (window.umami) send();
  else script.addEventListener('load', send, { once: true });
}
