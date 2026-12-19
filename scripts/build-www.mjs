// Assemble the app's runtime files into one folder: www/ for Capacitor (the default), or the folder named on the
// command line, e.g. dist/ for the website (`npm run build`). Same files either way.
//
// Capacitor copies `webDir` into the native iOS/Android projects, so www/ must
// contain exactly what the app needs at runtime — and NOT node_modules, the
// test suites, dev config, or the example/test HTML pages. We deliberately list
// the runtime assets rather than copying the repo root.
//
// Run via `npm run build:www` (invoked by the CI workflow before `cap sync`).

import { rmSync, mkdirSync, cpSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_NAME = process.argv[2] || 'www';
if (!/^[\w.-]+$/.test(OUT_NAME)) {
  console.error(`build-www: the output folder must be a plain folder name, not "${OUT_NAME}"`);
  process.exit(1);
}
const OUT = join(repoRoot, OUT_NAME);

// The app entry + app-wired pages, plus every asset dir they load.
const ITEMS = [
  'index.html',
  'GrooveEmbed.html',
  'gscribe_help.html',
  'gscribe_about.html',
  'js',
  'css',
  'MIDI.js',
  'soundfont',
  'images',
  'font-awesome',
];

// The website also keeps its example pages (the README links them on the live site); the phone app doesn't need them.
if (OUT_NAME !== 'www') ITEMS.push('html_examples_and_tests');

// Every listed item is a required runtime asset. Fail loudly if any is missing
// rather than shipping a silently incomplete www/ (which would build a broken
// mobile app that still "succeeds" in CI). Validate before touching www/.
const missing = ITEMS.filter((item) => !existsSync(join(repoRoot, item)));
if (missing.length > 0) {
  console.error(`build-www: missing required runtime asset(s): ${missing.join(', ')}`);
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// soundfont/NewDrumSamples holds the source WAV/MP3/OGG recordings (~8 MB) the
// soundfont was built from; the app only loads the generated gunshot-*.js files.
const EXCLUDE = [join(repoRoot, 'soundfont', 'NewDrumSamples')];

for (const item of ITEMS) {
  cpSync(join(repoRoot, item), join(OUT, item), {
    recursive: true,
    filter: (src) => !EXCLUDE.includes(src),
  });
}

console.log(`Assembled ${OUT_NAME}/ with ${ITEMS.length} runtime items.`);
