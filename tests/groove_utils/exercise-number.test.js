import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { newGrooveUtils } from '../helpers/legacyLoader.js';
import { createGrooveData, cleanExerciseNumber } from '../../js/grooveData.js';
import { drawExerciseNumber } from '../../js/abcNotation.js';
import { withExerciseNumber } from '../../js/urlSerialization.js';

// The exercise number (Mike's design): typed in Groove Setup, carried in links as &Exercise=3, written
// into the ABC header as A: (a row of its own under the comment) and drawn as a white number on a
// solid black circle (a pill for three digits).
describe('exercise number', () => {
  let gu;
  beforeEach(async () => {
    gu = await newGrooveUtils();
  });

  const GROOVE =
    '?TimeSig=4/4&Div=16&Measures=1&H=|xxxxxxxxxxxxxxxx|&S=|----O-------O---|&K=|o-------o-------|';

  it('keeps digits only, at most three; none by default', () => {
    expect(createGrooveData().exerciseNumber).toBe('');
    expect(cleanExerciseNumber('3')).toBe('3');
    expect(cleanExerciseNumber(' 12 ')).toBe('12');
    expect(cleanExerciseNumber('4x5')).toBe('45');
    expect(cleanExerciseNumber('12345')).toBe('123');
    expect(cleanExerciseNumber('abc')).toBe('');
    expect(cleanExerciseNumber(undefined)).toBe('');
  });

  it('reads &Exercise= from a link and writes it back only when set', () => {
    expect(gu.getGrooveDataFromUrlString(GROOVE).exerciseNumber).toBe('');
    const data = gu.getGrooveDataFromUrlString(GROOVE + '&Exercise=12');
    expect(data.exerciseNumber).toBe('12');
    const url = gu.getUrlStringFromGrooveData(data, 'fullGrooveScribe');
    expect(url).toContain('&Exercise=12');
    expect(
      gu.getUrlStringFromGrooveData(gu.getGrooveDataFromUrlString(GROOVE), 'fullGrooveScribe')
    ).not.toContain('Exercise');
    // anything but digits in a link is dropped
    expect(gu.getGrooveDataFromUrlString(GROOVE + '&Exercise=%3Cb%3E7').exerciseNumber).toBe('7');
  });

  it('is changed in a link when its exercise moves on a book page, nothing else in the link', () => {
    const link = '?TimeSig=4/4&Title=Exercise%3D5&Exercise=5&Tempo=80&K=|o---|';
    expect(withExerciseNumber(link, 12)).toBe(
      '?TimeSig=4/4&Title=Exercise%3D5&Exercise=12&Tempo=80&K=|o---|'
    );
    expect(withExerciseNumber('?TimeSig=4/4&K=|o---|', 3)).toBe('?TimeSig=4/4&K=|o---|'); // it has none
  });

  it('puts the number in the ABC header, on a row of its own under the comment', () => {
    const header = (number) =>
      gu.get_top_ABC_BoilerPlate(
        false,
        'Title',
        'Mike',
        'A comment',
        false,
        false,
        false,
        4,
        4,
        1162,
        number
      );
    expect(header('3')).toContain('\nA: 3\n');
    expect(header('3')).toContain('%%titleformat T-1 C1, P-1, A-1\n');
    expect(header('')).not.toContain('\nA:');
  });

  it('draws the number white on a black circle, or a pill for three digits', () => {
    const svg = (number) =>
      '<style>\n.f1_1 {font:30px sans-serif;font-size:15px;--gs-exercise:1}\n</style>' +
      '<text class="f1_1" x="0.00" y="100.00">' +
      number +
      '</text>';
    const circle = drawExerciseNumber(svg('3'));
    expect(circle).not.toContain('<text class="f1_1"');
    expect(circle).toContain('<rect class="fill" x="0.00" y="82" width="26" height="26" rx="13">');
    expect(circle).toContain('<text x="13" y="100.00" text-anchor="middle"');
    expect(circle).toContain('fill:white">3</text>');
    const pill = drawExerciseNumber(svg('125'));
    expect(pill).toContain('width="41" height="26" rx="13"'); // 3 * 9 + 14
    // music without a number is left alone
    const plain = '<svg><text class="f2_1" x="0" y="10">Title</text></svg>';
    expect(drawExerciseNumber(plain)).toBe(plain);
  });

  it('draws it in the rendered sheet music', () => {
    // the real abc2svg (one global function), as tests/groove_writer/url-export.test.js loads it
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = fs.readFileSync(path.resolve(here, '../../js/abc2svg-1.js'), 'utf8');
    globalThis.Abc = new Function(`${src}\n;return Abc;`)();
    const abc = gu.createABCFromGrooveData(
      gu.getGrooveDataFromUrlString(GROOVE + '&Exercise=5'),
      800
    );
    const { svg } = gu.renderABCtoSVG(abc);
    expect(svg).toContain('fill:white">5</text>');
    expect(svg).toMatch(/<rect class="fill" [^>]*rx="13">/);
  });
});
