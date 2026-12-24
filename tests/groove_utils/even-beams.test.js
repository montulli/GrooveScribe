import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { newGrooveUtils } from '../helpers/legacyLoader.js';
import { evenBeamHeights } from '../../js/abcNotation.js';

// Mike's rule: every beam on a line of music sits at the height of its tallest one. abc2svg places
// each beat's beam by that beat's highest note, so evenBeamHeights raises the others afterwards.
const beam = (x, y, w) => `<path class="fill" d="m${x} ${y}\nl${w} 0.00v3.20l-${w} 0.00"/>`;
const stem = (x, base, len) => `<path class="stroke" d="m${x} ${base}v-${len}"/>`;

function line(body) {
  return `<svg viewBox="0 0 100 100"><g transform="scale(0.75)">${body}</g></svg>`;
}

// GrooveUtils drawing with the real abc2svg (one global function), as tests/groove_writer/url-export.test.js loads it
async function drawnFor(query, width) {
  const gu = await newGrooveUtils();
  const here = path.dirname(fileURLToPath(import.meta.url));
  const src = fs.readFileSync(path.resolve(here, '../../js/abc2svg-1.js'), 'utf8');
  globalThis.Abc = new Function(`${src}\n;return Abc;`)();
  return gu.renderABCtoSVG(gu.createABCFromGrooveData(gu.getGrooveDataFromUrlString(query), width))
    .svg;
}

const beamTops = (svg) =>
  [...svg.matchAll(/class="fill" d="m[\d.]+ ([\d.]+)\n/g)].map((m) => Number(m[1]));

describe('even beam heights', () => {
  it('raises a lower beam group to the tallest one, with its stems and accents', () => {
    const svg = line(
      beam('50.00', '31.84', '40.00') +
        stem('50.00', '76.04', '43.20') +
        stem('90.00', '76.04', '43.20') +
        '<use x="46.50" y="27.34" xlink:href="#accent"/>' +
        beam('150.00', '35.84', '40.00') +
        beam('150.00', '40.84', '40.00') +
        stem('150.00', '76.04', '39.20') +
        stem('190.00', '64.04', '27.20') +
        '<use x="146.50" y="31.34" xlink:href="#accent"/>'
    );
    const out = evenBeamHeights(svg);
    expect(beamTops(out)).toEqual([31.84, 31.84, 36.84]);
    expect(out).toContain('d="m150.00 76.04v-43.20"');
    expect(out).toContain('d="m190.00 64.04v-31.20"');
    expect(out).toContain('<use x="146.50" y="27.34" xlink:href="#accent"/>');
    // the tallest group is untouched
    expect(out).toContain('d="m50.00 76.04v-43.20"');
    expect(out).toContain('<use x="46.50" y="27.34" xlink:href="#accent"/>');
  });

  it('moves a triplet number drawn inside a moved group', () => {
    const svg = line(
      beam('50.00', '30.84', '40.00') +
        beam('150.00', '33.84', '40.00') +
        '<g transform="translate(0,61.20)">\n<text style="font:italic 12px serif"\n\tx="170.00" y="-36.86" text-anchor="middle">3</text>\n</g>'
    );
    expect(evenBeamHeights(svg)).toContain('x="170.00" y="-39.86"');
  });

  it('lines up each line of music on its own tallest beam', () => {
    const svg =
      line(beam('50.00', '30.84', '40.00') + beam('150.00', '35.84', '40.00')) +
      line(beam('50.00', '33.84', '40.00') + beam('150.00', '35.84', '40.00'));
    expect(beamTops(evenBeamHeights(svg))).toEqual([30.84, 30.84, 33.84, 33.84]);
  });

  it('leaves music that is already even, or has one beam, as it is', () => {
    const even = line(beam('50.00', '31.84', '40.00') + beam('150.00', '31.84', '40.00'));
    const one = line(beam('50.00', '31.84', '40.00'));
    expect(evenBeamHeights(even)).toBe(even);
    expect(evenBeamHeights(one)).toBe(one);
  });

  it('is used for every drawing of the sheet music', async () => {
    const svg = await drawnFor(
      '?TimeSig=4/4&Div=16&Measures=1&H=|r-r-r-r-r-r-c-r-|&S=|----O-------O---|&K=|o-------o-------|',
      1000
    );
    // the crash on beat 4 lifts that beat's beam; the other three beats' beams rise to it
    const tops = beamTops(svg);
    expect(tops).toHaveLength(4);
    expect(new Set(tops).size).toBe(1);
  });
});

// A drawing hides what passes its top edge, and abc2svg sizes it before the marks move up: a line whose raised marks
// would be cut is shown from higher up, at the same size (so nothing around it moves).
describe('marks raised past the top of their line', () => {
  // two beams, the second raised by 4, with a mark over it
  const raised = (top, mark) =>
    line(beam('50.00', `${top}.00`, '40.00') + beam('150.00', `${top + 4}.00`, '40.00') + mark);
  const windowOf = (svg) => svg.match(/viewBox="([^"]*)"/)[1];

  it.each([
    // [the mark, how it is written, where its line is shown from once it has moved up]
    ['an accent', '<use x="146.50" y="7.50" xlink:href="#accent"/>', -2],
    ["a closed hi-hat's +", '<use x="146.50" y="7.50" xlink:href="#dplus"/>', -3],
    ["an open hi-hat's circle", '<use x="146.50" y="7.50" xlink:href="#opend"/>', -3],
    ['a sticking', '<text class="f2_1" x="146.50" y="7.50">R</text>', -8],
    [
      'a tuplet number, drawn inside a moved group',
      '<g transform="translate(0,61.20)">\n<text style="font:italic 12px serif"\n\tx="170.00" y="-53.70" text-anchor="middle">3</text>\n</g>',
      -5,
    ],
  ])('%s', (what, mark, from) => {
    const out = evenBeamHeights(raised(8, mark));
    expect(beamTops(out)).toEqual([8, 8]);
    expect(out).not.toContain(mark); // it moved up
    expect(windowOf(out)).toBe(`0 ${from} 100 100`);
  });

  it('leaves a line with room for them as it is', () => {
    const accent = '<use x="146.50" y="17.50" xlink:href="#accent"/>';
    const out = evenBeamHeights(raised(18, accent));
    expect(out).not.toContain(accent);
    expect(windowOf(out)).toBe('0 0 100 100');
  });

  it('shows every accent whole in real sheet music, at the size abc2svg gave each line', async () => {
    const rows = (row) => '|' + Array(4).fill(row).join('|') + '|';
    const svg = await drawnFor(
      `?TimeSig=4/4&Div=16&Measures=4&H=${rows('x-x-x-x-x-x-x-x-')}&S=${rows('----O-------O---')}&K=${rows('o--o----o-------')}`,
      600
    );
    const lines = svg.match(/<svg[\s\S]*?<\/svg>/g);
    expect(lines.map(windowOf)).toEqual([
      '0 0 450 74',
      '0 -2 450 58',
      '0 -2 450 58',
      '0 -2 450 58',
    ]);
    lines.forEach((one) => {
      const top = Number(windowOf(one).split(' ')[1]);
      const accents = [...one.matchAll(/ y="([-\d.]+)" xlink:href="#accent"/g)];
      expect(accents).toHaveLength(2);
      // an accent is 4.6 units tall, and the music is drawn at 0.75 of its size
      accents.forEach(([, y]) => expect((y - 4.6) * 0.75).toBeGreaterThan(top));
    });
  });
});
