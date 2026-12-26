import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Links made with the GrooveScribe that was live before this version (Mike: they must always work). The judge is that
// version's own link reader: tests/fixtures/old-links/groove_utils-2021.js.txt is its js/groove_utils.js, untouched
// (commit 0a6b897, May 2021). Never change that file to make a test pass: it stands for the links people already have.

const fixture = (name) =>
  fs.readFileSync(fileURLToPath(new URL('../fixtures/old-links/' + name, import.meta.url)), 'utf8');

/** What 2021's GrooveScribe reads from a link: (query: string) => grooveData */
export function reader2021() {
  // it only looks at the page while it starts up
  const page = { location: { search: '' }, navigator: { userAgent: '' }, document: {} };
  const quiet = { log() {} }; // (it reports each letter it doesn't know)
  const old = new Function(
    'window',
    'document',
    'navigator',
    'console',
    fixture('groove_utils-2021.js.txt') + '\n;return new GrooveUtils();'
  )(page, page.document, page.navigator, quiet);
  // the one thing it got wrong: a link whose / an app had written as %2F was 4/4 whatever it said. The new version
  // reads it as it was made, so it is judged by the link as it was made.
  return (query) => old.getGrooveDataFromUrlString(query.replace(/(TimeSig=\d+)%2F/i, '$1/'));
}

/** The part of a groove an old link can hold, to compare the two versions' */
export function whatItSays(groove) {
  return {
    time: groove.numBeats + '/' + groove.noteValue,
    division: groove.timeDivision,
    notesPerMeasure: groove.notesPerMeasure,
    measures: groove.numberOfMeasures,
    tempo: groove.tempo,
    swing: groove.swingPercent,
    click: groove.metronomeFrequency,
    title: groove.title,
    author: groove.author,
    comments: groove.comments,
    showToms: Boolean(groove.showToms),
    showStickings: Boolean(groove.showStickings),
    hiHat: groove.hh_array,
    snare: groove.snare_array,
    kick: groove.kick_array,
    toms: groove.toms_array,
    stickings: groove.sticking_array,
  };
}

// a real one of Mike's, from https://www.mikeslessons.com/groove/
export const MIKES_LINK =
  '?TimeSig=4/4&Div=16&Tempo=100&Measures=4' +
  '&H=|----------------|----------------|----------------|----------------|' +
  '&S=|OoooOoooOoooOooo|oooooooooooooooo|OoooOoooOoooOooo|OoooOoooOoooOooo|' +
  '&K=|x---x---x---x---|x---x---x---x---|x---x---x---x---|x---x---x---x---|' +
  '&Stickings=|RLRLRLRLRLRLRLRL|RRLLRRLLRRLLRRLL|RLRRLRLLRLRRLRLL|RLRRLRLLRLRRLRLL|';

/** Every link in the 2021 version's own pages and groove library */
export const linksOf2021 = () => JSON.parse(fixture('links-2021.json'));

// ---- links of every kind that version could write ------------------------------------------------------------------

export const DIVISIONS = [4, 8, 12, 16, 24, 32, 48];
// every letter it knew, for each row
export const LETTERS = {
  H: 'xXorbcsmnN+-',
  S: 'oOgxfdbB-',
  K: 'oxX-',
  T1: 'ox-',
  T4: 'ox-',
  Stickings: 'RrLlBbc-',
};
const TITLES = [
  'My%20Groove',
  'Rock%20%26%20Roll',
  'Caf%C3%A9+Beat',
  "Mike's%20%231",
  '100%25%20Funk',
];

// the same numbers every run, never going in circles (mulberry32)
function numbersFrom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One link in this time signature and subdivision, the rest of it picked by next() */
function madeUpLink(top, bottom, division, next) {
  const pick = (from) => from[Math.floor(next() * from.length)];
  const perMeasure = (division * top) / bottom;
  const measures = 1 + Math.floor(next() * 10);
  const row = (letters) => {
    const busy = next(); // from nearly empty to nearly full
    let text = '|';
    for (let m = 0; m < measures; m++) {
      for (let i = 0; i < perMeasure; i++) text += next() < busy ? pick(letters) : '-';
      text += '|';
    }
    return text;
  };
  const parts = [`TimeSig=${top}/${bottom}`, `Div=${division}`];
  if (next() < 0.5) parts.push('Title=' + pick(TITLES));
  if (next() < 0.3) parts.push('Author=' + pick(TITLES));
  if (next() < 0.3) parts.push('Comments=' + pick(TITLES));
  if (next() < 0.5) parts.push('Swing=' + Math.floor(next() * 61));
  if (next() < 0.9) parts.push('Tempo=' + (30 + Math.floor(next() * 271)));
  parts.push('Measures=' + measures);
  if (next() < 0.3) parts.push('MetronomeFreq=' + pick([4, 8, 16]));
  for (const key of ['H', 'S', 'K']) if (next() < 0.95) parts.push(key + '=' + row(LETTERS[key]));
  if (next() < 0.4) parts.push('T1=' + row(LETTERS.T1), 'T4=' + row(LETTERS.T4));
  if (next() < 0.5) parts.push('Stickings=' + row(LETTERS.Stickings));
  const link = '?' + parts.join('&');
  // as an address bar, an email or a chat app may have written it
  return next() < 0.3 ? link.replace(/\|/g, '%7C').replace('/', '%2F') : link;
}

/** Links in every subdivision and time signature of the 2021 menus, `each` of each */
export function madeUpLinks(each, seed = 2021) {
  const next = numbersFrom(seed);
  const links = [];
  for (const division of DIVISIONS)
    for (const bottom of [4, 8, 16])
      for (let top = 2; top <= 15; top++) {
        if (((division * top) / bottom) % 1) continue; // half a note: that version refused it too
        for (let i = 0; i < each; i++) links.push(madeUpLink(top, bottom, division, next));
      }
  return links;
}
