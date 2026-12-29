import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';
import { grooveUrl } from './corpus.js';
import { loadGroove, pressPlay } from './helpers.js';

// The marks over the beams (accents, a closed hi-hat's +) show whole on every line of music, in every place it is
// shown. Each line is a drawing of its own, which hides whatever passes its edges, and evenBeamHeights raises the
// beams and their marks after abc2svg has sized it: the lines after the first used to cut their accents.

const bars = (row, n) => '|' + Array(n).fill(row).join('|') + '|';
const rock = (n, tempo = 80) =>
  `?TimeSig=4/4&Div=16&Tempo=${tempo}&Measures=${n}&H=${bars('x-x-x-x-x-x-x-x-', n)}` +
  `&S=${bars('----O-------O---', n)}&K=${bars('o--o----o-------', n)}`;
// a + over each accent, raised by the crash's beam, and the hi-hat foot under the staff: the most a line has to show
const FULLEST =
  `?TimeSig=4/4&Div=16&Tempo=80&Measures=4&H=${bars('+-x-+-x-c-x-+-x-', 4)}` +
  `&S=${bars('O---O---O---O---', 4)}&K=${bars('x---x---x---x---', 4)}`;

// How many accents the music has (on one line of it, or on all), and which of its notes and marks don't show whole:
// cut by their own drawing's edge, or by the edge of a box around it. An accent's own thickness takes half a pixel.
// (It runs in the page.)
function musicShown(line) {
  const lines = [...document.querySelectorAll('svg:has(.abcr)')];
  const shapes = (line ? [lines[line - 1]] : lines)
    .flatMap((svg) => [...svg.querySelectorAll('use')])
    .filter((shape) => !shape.closest('defs'));
  const name = (shape) => shape.getAttribute('xlink:href');
  const cut = shapes.filter((shape) => {
    const { top, bottom } = shape.getBoundingClientRect();
    for (let box = shape.parentElement; box !== document.body; box = box.parentElement) {
      if (box.tagName === 'g' || getComputedStyle(box).overflow === 'visible') continue;
      const edge = box.getBoundingClientRect();
      if (top < edge.top + 0.5 || bottom > edge.bottom) return true;
    }
    return false;
  });
  return {
    accents: shapes.filter((shape) => name(shape) === '#accent').length,
    cut: cut.map(name),
  };
}
const music = (page) => page.evaluate(musicShown);

test.describe('marks over the beams show whole', () => {
  // (a short window has the phone layout, which trims the blank over the first line and under the last)
  for (const [screen, width, height] of [
    ['a laptop', 1366, 768],
    ['a phone held sideways', 852, 393],
    ['a big phone held sideways', 956, 440],
    ['a wide, short window', 1920, 480],
  ]) {
    test(`in the editor, on ${screen}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await loadGroove(page, grooveUrl(rock(4)));
      expect(await music(page)).toEqual({ accents: 8, cut: [] });
      await loadGroove(page, grooveUrl(FULLEST));
      expect(await music(page)).toEqual({ accents: 16, cut: [] });
    });
  }

  test("in the embed player, which doesn't scroll any sooner for it", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 600 });
    await page.goto('/GrooveEmbed.html' + rock(2));
    await page.waitForSelector('.svgTarget svg');
    expect(await music(page)).toEqual({ accents: 4, cut: [] });
    // two lines that just fit the Share box's 240px frame still do
    await page.setViewportSize({ width: 500, height: 240 });
    const over = () =>
      page.evaluate(() => {
        const area = document.querySelector('.svgTarget');
        return area.scrollHeight - area.clientHeight;
      });
    await expect.poll(over).toBe(0);
    expect(await music(page)).toEqual({ accents: 4, cut: [] });
  });

  test("on the line being played, scrolled to the top of the Share box's frame", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 800, height: 240 });
    await page.goto('/GrooveEmbed.html' + rock(3, 240));
    await page.waitForSelector('.svgTarget svg');
    await page.evaluate(`window.musicShown = ${musicShown}`);
    await pressPlay(page);
    // the second line, the moment it is scrolled to
    const second = await page.waitForFunction(
      () => document.querySelector('.svgTarget').scrollTop > 0 && window.musicShown(2),
      undefined,
      { timeout: 15000 }
    );
    expect(await second.jsonValue()).toEqual({ accents: 2, cut: [] });
  });

  test('on paper, printed either way', async ({ page }) => {
    await loadGroove(page, grooveUrl(rock(16)));
    // Chrome on Windows prints from a window of its own
    await page.evaluate(() => {
      const open = window.open;
      window.open = (...args) => {
        const paper = open.apply(window, args);
        paper.print = () => {};
        return paper;
      };
      window.myGrooveWriter.browserInfo = { browser: 'Chrome', platform: 'windows' };
    });
    const [paper] = await Promise.all([
      page.waitForEvent('popup'),
      page.evaluate(() => window.myGrooveWriter.printMusic()),
    ]);
    await paper.waitForSelector('svg');
    expect(await music(paper)).toEqual({ accents: 32, cut: [] });
    // the others print the page itself
    await page.emulateMedia({ media: 'print' });
    expect(await music(page)).toEqual({ accents: 32, cut: [] });
  });

  test('in the downloaded SVG and PNG', async ({ page }) => {
    await loadGroove(page, grooveUrl(rock(4)));
    const download = async (type) => {
      const [file] = await Promise.all([
        page.waitForEvent('download'),
        page.evaluate((save) => window.myGrooveWriter[save](), `${type}SaveAs`),
      ]);
      return readFileSync(await file.path());
    };
    const svg = await download('SVG');
    const png = await download('PNG');
    // where the second line's drawing starts in the picture
    const edge = Number(svg.toString().match(/<svg [^>]*y="([1-9]\d*)"/)[1]);
    for (const [type, data] of [
      ['svg+xml', svg],
      ['png', png],
    ]) {
      // the dark dots on that edge (a mark cut there leaves some) and just under it (the marks)
      const dots = await page.evaluate(
        async ([src, edge]) => {
          const picture = new Image();
          picture.src = src;
          await picture.decode();
          const canvas = document.createElement('canvas');
          canvas.width = picture.naturalWidth;
          canvas.height = picture.naturalHeight;
          const pen = canvas.getContext('2d');
          pen.drawImage(picture, 0, 0);
          const dark = (y, rows) => {
            const { data } = pen.getImageData(0, y, canvas.width, rows);
            let n = 0;
            for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 99 && data[i] < 99) n++;
            return n;
          };
          return { onEdge: dark(edge, 1), under: dark(edge + 1, 16) };
        },
        [`data:image/${type};base64,${data.toString('base64')}`, edge]
      );
      expect(dots.onEdge, type).toBe(0);
      expect(dots.under, type).toBeGreaterThan(100);
    }
  });
});
