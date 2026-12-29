import { test, expect } from './fixtures.js';
import {
  reader2021,
  madeUpLinks,
  linksOf2021,
  MIKES_LINK,
  DIVISIONS,
} from '../tests/helpers/oldLinks.js';

// Mike's rule: every link made with the old GrooveScribe works in the new one. tests/old-links.test.js compares how
// thousands of them are read; here some are opened in the real pages, and the grid must hold the notes that version
// read from them (tests/helpers/oldLinks.js).
const readThen = reader2021();

const notesOf = (groove) => ({
  time: groove.numBeats + '/' + groove.noteValue,
  division: groove.timeDivision,
  measures: groove.numberOfMeasures,
  tempo: groove.tempo,
  title: groove.title,
  author: groove.author,
  comments: groove.comments,
  hiHat: groove.hh_array,
  snare: groove.snare_array,
  kick: groove.kick_array,
  tom1: groove.toms_array[0],
  tom4: groove.toms_array[3],
  // (the grid gives a place without a sticking as an empty one, a link as false)
  stickings: groove.showStickings
    ? groove.sticking_array.map((sticking) => (sticking === '""x' ? false : sticking))
    : 'hidden',
});

async function expectOpensAsItDid(page, link) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/index.html' + link);
  await page.waitForSelector('#svgTarget svg');
  const now = await page.evaluate(() => window.myGrooveWriter.grooveDataFromClickableUI());
  expect(notesOf(now), link).toEqual(notesOf(readThen(link)));
  expect(errors).toEqual([]);
}

test.describe('links made with the old GrooveScribe', () => {
  test("Mike's own link opens in the editor with its notes", async ({ page }) => {
    await expectOpensAsItDid(page, MIKES_LINK);
  });

  // three time signatures of each subdivision
  const links = madeUpLinks(1, 2015);
  for (const division of DIVISIONS)
    test(`open in the editor with their notes: Div=${division}`, async ({ page }) => {
      const ofIt = links.filter((link) => link.includes(`Div=${division}&`));
      for (const at of [0, 0.4, 0.8])
        await expectOpensAsItDid(page, ofIt[Math.floor(at * ofIt.length)]);
    });

  test('play in the embed page the lesson pages use', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const titled = linksOf2021().filter((link) => /Title=\w/.test(link) && /[?&]K=/.test(link));
    for (const link of [MIKES_LINK, titled[0], titled[titled.length - 1]]) {
      await page.goto('/GrooveEmbed.html' + link);
      await page.waitForSelector('.svgTarget svg');
      const then = readThen(link);
      // a highlight box for every spot of the music that has a note
      const spots = then.hh_array.filter(
        (hiHat, i) => hiHat || then.snare_array[i] || then.kick_array[i]
      ).length;
      expect(spots).toBeGreaterThan(0);
      await expect(page.locator('.svgTarget rect.abcr'), link).toHaveCount(spots);
      if (then.title) await expect(page.locator('.svgTarget')).toContainText(then.title);
    }
    expect(errors).toEqual([]);
  });
});
