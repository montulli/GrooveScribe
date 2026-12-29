import { describe, it, expect, beforeAll } from 'vitest';
import { newGrooveUtils } from './helpers/legacyLoader.js';
import {
  reader2021,
  whatItSays,
  linksOf2021,
  madeUpLinks,
  MIKES_LINK,
  DIVISIONS,
  LETTERS,
} from './helpers/oldLinks.js';

// Mike's rule: every link made with the old GrooveScribe works in the new one. Thousands of them are read here by both
// versions, which must agree on everything a link holds. tests-e2e/old-links.spec.js opens some in the real pages.
describe('links made with the old GrooveScribe', () => {
  let readThen;
  let gu;
  const then = (link) => whatItSays(readThen(link));
  const now = (link) => whatItSays(gu.getGrooveDataFromUrlString(link));
  const made = madeUpLinks(12);

  beforeAll(async () => {
    readThen = reader2021();
    gu = await newGrooveUtils();
  });

  // the first few that differ, with both readings (a list of thousands would hide them)
  function expectAllAlike(links, a, b) {
    const different = links.filter((link) => JSON.stringify(a(link)) !== JSON.stringify(b(link)));
    for (const link of different.slice(0, 3)) expect(b(link), link).toEqual(a(link));
    expect(different).toEqual([]);
  }

  it("reads Mike's own link as it did", () => {
    const groove = now(MIKES_LINK);
    expect(groove).toEqual(then(MIKES_LINK));
    expect([groove.time, groove.division, groove.tempo, groove.measures]).toEqual([
      '4/4',
      16,
      100,
      4,
    ]);
    expect(groove.snare.slice(0, 5)).toEqual(['!accent!c', 'c', 'c', 'c', '!accent!c']);
    expect(groove.stickings.slice(16, 20)).toEqual(['"R"x', '"R"x', '"L"x', '"L"x']);
  });

  it("reads every link in the old version's own pages and groove library as it did", () => {
    expect(linksOf2021().length).toBeGreaterThan(20);
    expectAllAlike(linksOf2021(), then, now);
  });

  it('is tried with links that are all different, with every subdivision and every letter', () => {
    expect(new Set(made).size).toBe(made.length);
    expect(made.length).toBeGreaterThan(2500);
    for (const division of DIVISIONS)
      expect(made.some((link) => link.includes(`&Div=${division}&`))).toBe(true);
    const rows = made.map((link) => link.replace(/%7C/g, '|'));
    for (const [key, letters] of Object.entries(LETTERS))
      for (const letter of letters)
        expect(
          rows.some((link) => (link.split(`&${key}=`)[1] || '').split('&')[0].includes(letter)),
          `${key}: ${letter}`
        ).toBe(true);
  });

  it('reads thousands of links, in every time signature and subdivision, as it did', () => {
    expectAllAlike(made, then, now);
  });

  it('keeps the groove when the editor writes its link again', () => {
    const rewritten = (link) =>
      now(new URL(gu.getUrlStringFromGrooveData(gu.getGrooveDataFromUrlString(link))).search);
    expectAllAlike(made, now, rewritten);
  });

  it('gives every one sheet music and playback', () => {
    // (one of each time signature and subdivision)
    for (const link of [MIKES_LINK, ...madeUpLinks(1, 7)]) {
      const groove = gu.getGrooveDataFromUrlString(link);
      expect(gu.createABCFromGrooveData(groove, 1000), link).toContain('V:Hands');
    }
  });
});
