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
    const gu = await newGrooveUtils();
    // the real abc2svg (one global function), as tests/groove_writer/url-export.test.js loads it
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.resolve(here, '../../js/abc2svg-1.js'), 'utf8');
    globalThis.Abc = new Function(`${src}\n;return Abc;`)();
    const abc = gu.createABCFromGrooveData(
      gu.getGrooveDataFromUrlString(
        '?TimeSig=4/4&Div=16&Measures=1&H=|r-r-r-r-r-r-c-r-|&S=|----O-------O---|&K=|o-------o-------|'
      ),
      1000
    );
    // the crash on beat 4 lifts that beat's beam; the other three beats' beams rise to it
    const tops = beamTops(gu.renderABCtoSVG(abc).svg);
    expect(tops).toHaveLength(4);
    expect(new Set(tops).size).toBe(1);
  });
});
