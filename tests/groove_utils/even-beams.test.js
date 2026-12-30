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

// Mike's rule: music without a hi-hat has its beams as high as music with one
describe('beams without a hi-hat', () => {
  it.each([8, 12, 16, 20, 24, 28, 32])('sit where a hi-hat puts them: Div=%i', async (div) => {
    const row = (first, rest) => '|' + first + rest.repeat(div - 1) + '|';
    // over the staff's top line
    const height = async (hihat, snare, kick) => {
      const svg = await drawnFor(
        `?TimeSig=4/4&Div=${div}&Measures=1&H=${hihat}&S=${snare}&K=${kick}`,
        1000
      );
      const staff = Number(svg.match(/m0\.00 ([\d.]+)\s*\nh/)[1]) - 24;
      return staff - Math.min(...beamTops(svg));
    };
    const none = row('-', '-');
    const withHiHat = await height(row('x', '-'), row('-', 'o'), none);
    expect(await height(none, row('o', 'o'), none)).toBeCloseTo(withHiHat, 1);
    expect(await height(none, none, row('o', 'o'))).toBeCloseTo(withHiHat, 1);
    expect(await height(row('x', 'x'), row('o', 'o'), none)).toBeCloseTo(withHiHat, 1);
  });
});

// Mike's buzz stroke: three slanted lines across the stem, on beamed notes as on a note by itself
describe('buzz strokes', () => {
  const flatBar = /l10\.00 0\.00v/;
  const lines = (svg) =>
    [
      ...svg.matchAll(
        /d="m([\d.]+) ([\d.]+)\s+l9 -3v3l-9 3zm0 5\.4l9 -3v3l-9 3zm0 5\.4l9 -3v3l-9 3z"/g
      ),
    ].map((m) => [Number(m[1]), Number(m[2])]);
  const empty = (places) => '|' + '-'.repeat(places) + '|';

  it.each([
    ['1/16 notes', 16, 'obobbbbbb-b--bb-', 10],
    ['1/8 triplets', 12, 'bbbb-bobobbb', 9],
    ['1/32 notes, a whole beat of them too', 32, 'bbbbbbbbobobobobb-b-b-b-b---b---', 18],
  ])('are three slanted lines in %s', async (what, div, snare, count) => {
    const svg = await drawnFor(
      `?TimeSig=4/4&Div=${div}&Measures=1&H=${empty(div)}&S=|${snare}|&K=${empty(div)}`,
      1000
    );
    expect(svg).not.toMatch(flatBar);
    expect(lines(svg)).toHaveLength(count);
    // every stem goes up from its note (eight buzzed 1/32 notes in a beat had theirs turned over)
    expect(svg).not.toMatch(/class="stroke" d="m[\d.]+ [\d.]+v[\d.]+"/);
  });

  it('fit between the beams and the note, touching neither', async () => {
    const svg = await drawnFor(
      `?TimeSig=4/4&Div=16&Measures=1&H=${empty(16)}&S=|b-b-bbbb--------|&K=${empty(16)}`,
      1000
    );
    const head = Number(svg.match(/y="([\d.]+)" xlink:href="#hd"/)[1]);
    const lowestBeam = Math.max(...beamTops(svg).filter((y) => y < head - 23)) + 3.2;
    expect(lines(svg)).toHaveLength(6);
    // (a note head reaches 3 above its middle)
    for (const [, y] of lines(svg)) expect(y + 13.8).toBeLessThan(head - 3);
    // the four 1/16 notes, under two beams
    for (const [, y] of lines(svg).slice(2)) expect(y - 3).toBeGreaterThan(lowestBeam);
  });

  it('raises a short beam to the right of its stem with its group', () => {
    const svg = line(
      beam('50.00', '25.84', '40.00') +
        beam('150.00', '31.84', '40.00') +
        '<path class="fill" d="m156.34 36.84\nl-6.00 0.00v3.20l6.00 0.00"/>'
    );
    expect(evenBeamHeights(svg)).toContain('m156.34 30.84');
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

  // abc2svg has a line's stickings all at one height, over everything else on it
  describe('stickings stay level', () => {
    const letter = (x, y) => `<text class="f2_1" x="${x}" y="${y}">R</text>`;
    const heights = (svg) =>
      [...svg.matchAll(/<text class="f2_1" x="[\d.]+" y="([-\d.]+)"/g)].map((m) => +m[1]);

    it('where they are, over raised beams', () => {
      const svg = raised(18, letter('46.50', '10.00') + letter('146.50', '10.00'));
      expect(heights(evenBeamHeights(svg))).toEqual([10, 10]);
    });

    it('going up together, as far as a raised accent needs', () => {
      const accent = '<use x="146.50" y="15.50" xlink:href="#accent"/>'; // reaches 10.5, and 6.5 once raised
      const single = letter('240.00', '6.00'); // over a note with no beam
      const svg = raised(18, letter('46.50', '6.00') + accent + letter('146.50', '6.00') + single);
      expect(heights(evenBeamHeights(svg))).toEqual([2, 2, 2]);
    });

    it('counting only the marks under one of them', () => {
      // the tallest beam's own accent reaches 8.5, with no sticking over it
      const high = '<use x="80.00" y="13.50" xlink:href="#accent"/>';
      const accent = '<use x="146.50" y="15.50" xlink:href="#accent"/>'; // 10.5, then 6.5
      const svg = raised(18, letter('46.50', '6.00') + high + accent + letter('146.50', '6.00'));
      expect(heights(evenBeamHeights(svg))).toEqual([2, 2]);
    });

    it('in real sheet music, in every subdivision', async () => {
      for (const [div, snare] of [
        [16, 'ooooo-o-ooooO-o-'],
        [16, 'O-o-oooog---oo--'],
        [32, 'oooooooo--o-o---o---O---ooooO-o-'],
        [12, 'ooo-O-oooO-o'],
      ]) {
        const hands = snare.replace(/[^-]/g, 'R');
        const svg = await drawnFor(
          `?TimeSig=4/4&Div=${div}&Measures=1&H=|${'-'.repeat(div)}|&S=|${snare}|&K=|${'-'.repeat(div)}|&Stickings=|${hands}|`,
          1000
        );
        const ys = [
          ...svg.matchAll(/<text class="f\d+_\d+" x="[\d.]+" y="([-\d.]+)"[^>]*>R<\/text>/g),
        ].map((m) => m[1]);
        expect(ys.length, snare).toBe(hands.replace(/-/g, '').length);
        expect(new Set(ys).size, `${snare}: ${ys}`).toBe(1);
      }
    });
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
