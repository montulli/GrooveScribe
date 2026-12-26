import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CSS =
  "@font-face { font-family: 'Dynalight'; src: url(https://fonts.gstatic.com/a.woff2) format('woff2'); }\n" +
  "@font-face { font-family: 'Dynalight'; src: url(https://fonts.gstatic.com/b.woff2) format('woff2'); }";

describe("authorFontCSS (the author's font, for a downloaded picture to carry)", () => {
  let authorFontCSS;
  beforeEach(async () => {
    vi.resetModules();
    ({ authorFontCSS } = await import('../js/authorFont.js'));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('has the font files inside, fetched once', async () => {
    const fetched = vi.fn(async (address) => ({
      ok: true,
      text: async () => CSS,
      blob: async () => new Blob([address.slice(-7)], { type: 'font/woff2' }),
    }));
    vi.stubGlobal('fetch', fetched);
    const css = await authorFontCSS();
    expect(css).not.toContain('https:');
    expect(css).toContain(`url(data:font/woff2;base64,${btoa('a.woff2')})`);
    expect(css).toContain(`url(data:font/woff2;base64,${btoa('b.woff2')})`);
    expect(await authorFontCSS()).toBe(css);
    expect(fetched).toHaveBeenCalledTimes(3); // (the styles and the two files; no name is ever sent)
  });

  it('is empty without a network, and tries again the next time', async () => {
    const fetched = vi.fn(async () => {
      throw new TypeError('offline');
    });
    vi.stubGlobal('fetch', fetched);
    expect(await authorFontCSS()).toBe('');
    expect(await authorFontCSS()).toBe('');
    expect(fetched).toHaveBeenCalledTimes(2);
  });
});
