// Service worker: makes the app installable and usable offline.
//
// Strategy
// - On install, precache everything the editor needs to start and play with
//   no network (PRECACHE_URLS). If any file is missing the install fails, so
//   the list is checked against index.html by tests/pwa/precache.test.js.
// - App code (HTML, JS, CSS, manifest) is served network-first with a short
//   timeout. When online you always get the latest deploy, so there is no stale
//   code to "bump" out; when offline (or the network is slow) the cached copy
//   is used.
// - Heavy static assets (soundfont, fonts, images) are served cache-first.
// - Only same-origin GET requests are handled. Cross-origin requests (Google
//   Fonts, share/short-link services) go straight to the network, so offline
//   the app falls back to system fonts.
//
// Bump CACHE_VERSION whenever PRECACHE_URLS changes; old caches are deleted on
// activate.

const CACHE_VERSION = 'v1';
const CACHE_NAME = `groove-studio-${CACHE_VERSION}`;
const NETWORK_TIMEOUT_MS = 3000;

const PRECACHE_URLS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'gscribe_help.html',
  'gscribe_about.html',

  // Styles + icon font
  'css/share-button.min.css',
  'css/groove_writer_orange.css',
  'css/groove_display_orange.css',
  'font-awesome/4.7.0/css/font-awesome.min.css',
  'font-awesome/4.7.0/fonts/fontawesome-webfont.woff2',
  'font-awesome/4.7.0/fonts/fontawesome-webfont.woff',

  // Vendored libraries (classic scripts in index.html)
  'MIDI.js/js/MIDI/AudioDetect.js',
  'MIDI.js/js/MIDI/LoadPlugin.js',
  'MIDI.js/js/MIDI/Plugin.js',
  'MIDI.js/js/MIDI/Player.js',
  'MIDI.js/inc/DOMLoader.XMLHttp.js',
  'MIDI.js/inc/jasmid/stream.js',
  'MIDI.js/inc/jasmid/midifile.js',
  'MIDI.js/inc/jasmid/replayer.js',
  'MIDI.js/inc/Base64.js',
  'MIDI.js/inc/base64binary.js',
  'js/abc2svg-1.js',
  'js/pablo.min.js',
  'js/share-button.min.js',
  'js/jsmidgen.js',
  'js/unmute.js',

  // App ES modules (the import graph of js/main.js)
  'js/main.js',
  'js/pwa.js',
  'js/groove_writer.js',
  'js/groove_utils.js',
  'js/grooves.js',
  'js/constants.js',
  'js/musicMath.js',
  'js/noteArrays.js',
  'js/browserInfo.js',
  'js/grooveData.js',
  'js/permutations.js',
  'js/viewHtml.js',
  'js/gridState.js',
  'js/urlSerialization.js',
  'js/midiFile.js',
  'js/abcNotation.js',

  // Drum sounds. MIDI.js picks ogg or mp3 depending on the browser (Safari: mp3).
  'soundfont/gunshot-ogg.js',
  'soundfont/gunshot-mp3.js',

  // Images used by the editor UI
  'images/GScribe_Logo_lone_g.svg',
  'images/GScribe_Logo_word_stack.svg',
  'images/metronome.svg',
  'images/FlamImage.svg',
  'images/NotationKey.svg',
  'images/NotationKeySmall.svg',
  'images/gscribe-icon-96.png',
  'images/gscribe-icon-192.png',
  'images/apple-touch-icon.png',
  'images/icons/icon-192.png',
  'images/icons/icon-512.png',
  'images/icons/icon-maskable-512.png',
  'images/icons/apple-touch-icon-180.png',
];

const NETWORK_FIRST = /\.(?:html|js|mjs|css|webmanifest)$/;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('groove-studio-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, { fallbackToApp: true }));
  } else if (NETWORK_FIRST.test(url.pathname)) {
    event.respondWith(networkFirst(request));
  } else {
    event.respondWith(cacheFirst(request));
  }
});

// Fetch from the network, giving up after NETWORK_TIMEOUT_MS; refresh the cache
// on success. On failure/timeout serve the cached copy. Grooves are encoded in
// the query string (index.html?TimeSig=...), so cache lookups ignore it.
async function networkFirst(request, { fallbackToApp = false } = {}) {
  const cache = await caches.open(CACHE_NAME);
  const network = fetch(request).then((response) => {
    if (response.ok) cache.put(stripSearch(request), response.clone());
    return response;
  });
  try {
    return await withTimeout(network, NETWORK_TIMEOUT_MS);
  } catch {
    const cached =
      (await cache.match(request, { ignoreSearch: true })) ||
      (fallbackToApp && (await cache.match('index.html')));
    if (cached) return cached;
    return network; // nothing cached: wait for the network after all
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(stripSearch(request), response.clone());
  return response;
}

function stripSearch(request) {
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  return url.href;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}
