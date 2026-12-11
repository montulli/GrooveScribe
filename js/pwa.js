// Progressive Web App support: register the service worker (service-worker.js
// at the app root) so the app can be installed and used offline.
//
// The worker URL is resolved from this module's own location rather than the
// page URL, so it works however deep the app is hosted (e.g. GitHub Pages at
// /<repo>/). Registration is skipped where service workers are unavailable —
// e.g. file:// pages and Capacitor's iOS WebView — and failures are only
// logged: offline support is an enhancement, never a reason to break the app.

export function registerServiceWorker(nav = globalThis.navigator) {
  if (!nav || !('serviceWorker' in nav)) return Promise.resolve(null);
  const workerUrl = new URL('../service-worker.js', import.meta.url);
  return nav.serviceWorker
    .register(workerUrl.href, { scope: new URL('./', workerUrl).pathname })
    .catch((error) => {
      console.warn('Service worker registration failed:', error);
      return null;
    });
}
