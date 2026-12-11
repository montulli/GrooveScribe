// Guards the offline cache: the service worker's install step fails outright if
// any precached file is missing, and the app silently loses offline support if a
// file it loads is not precached. Check both directions against the source.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

function precacheUrls() {
  const src = read('service-worker.js');
  const match = src.match(/const PRECACHE_URLS = (\[[\s\S]*?\]);/);
  if (!match) throw new Error('PRECACHE_URLS not found in service-worker.js');
  return new Function(`return ${match[1]}`)();
}

// Local src/href references in index.html, ignoring HTML comments.
function indexHtmlAssets() {
  const html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
  const refs = [...html.matchAll(/\b(?:src|href)=["']([^"'#]+)["']/g)].map((m) => m[1]);
  return refs
    .filter((r) => !/^(?:[a-z]+:|\/\/)/i.test(r)) // drop http:, mailto:, javascript:, //host
    .map((r) => normalize(r).replace(/^\.\//, ''));
}

// Every module reachable from js/main.js through static relative imports
// (single- or multi-line `import … from`, and `export … from`).
function moduleGraph(entry) {
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const m of read(file).matchAll(/^(?:import|export)\b[^'";]*['"](\.[^'"]+)['"]/gm)) {
      walk(normalize(join(dirname(file), m[1])));
    }
  };
  walk(entry);
  return [...seen];
}

describe('service worker precache list', () => {
  const urls = precacheUrls();

  it('has no duplicates', () => {
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('lists only files that exist', () => {
    const missing = urls.filter((u) => !existsSync(join(root, u === './' ? 'index.html' : u)));
    expect(missing).toEqual([]);
  });

  it('covers every local asset referenced by index.html', () => {
    const missing = indexHtmlAssets().filter((a) => !urls.includes(a));
    expect(missing).toEqual([]);
  });

  it('covers the whole ES-module graph of js/main.js', () => {
    const missing = moduleGraph('js/main.js').filter((m) => !urls.includes(m));
    expect(missing).toEqual([]);
  });

  it('covers the manifest icons, which must exist', () => {
    const manifest = JSON.parse(read('manifest.webmanifest'));
    const icons = manifest.icons.map((i) => i.src);
    expect(icons.filter((i) => !urls.includes(i))).toEqual([]);
    expect(icons.filter((i) => !existsSync(join(root, i)))).toEqual([]);
  });

  it('only uses paths that the deploy bundle (scripts/build-www.mjs) ships', () => {
    const items = [...read('scripts/build-www.mjs').matchAll(/^ {2}'([^']+)',$/gm)].map(
      (m) => m[1]
    );
    const unshipped = urls
      .filter((u) => u !== './')
      .filter((u) => !items.includes(u.split('/')[0]));
    expect(unshipped).toEqual([]);
  });
});

describe('web app manifest', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));

  it('is installable as a standalone app with relative URLs', () => {
    expect(manifest.display).toBe('standalone');
    // Relative so the app works under a sub-path such as GitHub Pages /<repo>/.
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
  });

  it('provides 192px, 512px and maskable icons', () => {
    const sizes = manifest.icons.map((i) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  });

  it('is linked from index.html', () => {
    expect(read('index.html')).toMatch(/<link rel="manifest" href="manifest.webmanifest">/);
  });
});
