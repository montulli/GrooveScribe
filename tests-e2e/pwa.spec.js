import { test, expect } from './fixtures.js';
import { grooveUrl } from './corpus.js';

// PWA layer: the service worker installs, precaches the app, and the app then
// starts, renders and loads its drum sounds with the network switched off.
// The rest of the suite blocks service workers (playwright.config.js); opt in here.
test.use({ serviceWorkers: 'allow' });

const GROOVE = '?TimeSig=4/4&Div=8&Tempo=80&Measures=1&H=|xxxxxxxx|&S=|--O---O-|&K=|o---o---|';

async function installServiceWorker(page) {
  await page.goto('/index.html');
  await page.waitForSelector('#svgTarget svg', { timeout: 15000 });
  // Resolves once install (precaching) has finished and the worker is active.
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The worker claims open pages on activate; wait until it controls this one.
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

// The soundfont is fetched by MIDI.js; make sure it has loaded the drum kit.
async function drumKitLoaded(page) {
  await page.evaluate(() => window.myGrooveWriter.myGrooveUtils.oneTimeInitializeMidi());
  await page.waitForFunction(() => Boolean(window.MIDI?.Soundfont?.gunshot), null, {
    timeout: 15000,
  });
}

test('the manifest and icons are served', async ({ page }) => {
  const res = await page.request.get('/manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  for (const icon of manifest.icons) {
    expect((await page.request.get(`/${icon.src}`)).ok(), icon.src).toBe(true);
  }
});

test('the service worker installs and controls the page', async ({ page }) => {
  await installServiceWorker(page);
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    const cache = await caches.open(keys.find((k) => k.startsWith('groove-studio-')));
    return (await cache.keys()).length;
  });
  expect(cached).toBeGreaterThan(50);
});

test('works offline after the first visit: a groove link renders and plays', async ({
  page,
  context,
}) => {
  await installServiceWorker(page);

  await context.setOffline(true);
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  // A groove URL never visited before: the query string must not defeat the cache.
  await page.goto(grooveUrl(GROOVE));
  await page.waitForSelector('#svgTarget svg', { timeout: 15000 });
  await drumKitLoaded(page);

  const grid = await page.evaluate(() => {
    const gd = window.myGrooveWriter.grooveDataFromClickableUI();
    return { tempo: gd.tempo, snare: gd.snare_array.filter(Boolean).length };
  });
  expect(grid).toEqual({ tempo: 80, snare: 2 });
  expect(errors).toEqual([]);
});
