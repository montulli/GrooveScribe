import { describe, it, expect, beforeEach } from 'vitest';
import { newGrooveUtils } from '../helpers/legacyLoader.js';
import { createGrooveData } from '../../js/grooveData.js';
import { encodePermutationOptions, decodePermutationOptions } from '../../js/permutations.js';
import { permutationOptionTypes } from '../../js/viewHtml.js';

// Permutation mode travels in links as &Perm=kick / &Perm=snare / &Perm=hhfoot, and the ticked options as
// &PermOpts= when they differ from the menu's defaults. Links without permutations are unchanged.
describe('permutations in links', () => {
  let gu;
  beforeEach(async () => {
    gu = await newGrooveUtils();
  });

  const GROOVE =
    '?TimeSig=4/4&Div=16&Measures=1&H=|xxxxxxxxxxxxxxxx|&S=|----O-------O---|&K=|o-------o-------|';
  const parse = (query) => gu.getGrooveDataFromUrlString(query);
  const write = (data, destination) => gu.getUrlStringFromGrooveData(data, destination);

  it('is off by default, and links without it are unchanged', () => {
    expect(createGrooveData().permutation).toBe('none');
    expect(createGrooveData().permutationOptions).toBe('');
    expect(parse(GROOVE).permutation).toBe('none');
    expect(write(parse(GROOVE))).not.toMatch(/Perm/);
  });

  it('reads Perm= and PermOpts=, ignoring unknown or malformed values', () => {
    expect(parse(GROOVE + '&Perm=kick').permutation).toBe('kick_16ths');
    expect(parse(GROOVE + '&Perm=hhfoot').permutation).toBe('hhfoot_16ths');
    expect(parse(GROOVE + '&perm=SNARE').permutation).toBe('snare_16ths');
    expect(parse(GROOVE + '&Perm=toString').permutation).toBe('none');
    expect(parse(GROOVE + '&Perm=kick&PermOpts=O.S134.Q').permutationOptions).toBe('O.S134.Q');
    expect(parse(GROOVE + '&Perm=kick&PermOpts=-').permutationOptions).toBe('-');
    expect(parse(GROOVE + '&Perm=kick&PermOpts=%3Cb%3E').permutationOptions).toBe('');
    expect(parse(GROOVE + '&PermOpts=O').permutationOptions).toBe(''); // only with Perm=
  });

  it('writes Perm= and PermOpts= and round-trips, but not for the embed viewer', () => {
    const data = parse(GROOVE + '&Perm=snare&PermOpts=A.S1.T24');
    const url = write(data);
    expect(url).toContain('&Perm=snare&PermOpts=A.S1.T24');
    const again = parse(url.slice(url.indexOf('?')));
    expect([again.permutation, again.permutationOptions]).toEqual(['snare_16ths', 'A.S1.T24']);
    expect(write(parse(GROOVE + '&Perm=kick'))).toContain('&Perm=kick&');
    expect(write(parse(GROOVE + '&Perm=hhfoot&PermOpts=K.S13'))).toContain(
      '&Perm=hhfoot&PermOpts=K.S13'
    );
    expect(write(data, 'display')).not.toMatch(/Perm/);
  });

  it('encodes the ticked options and decodes them back', () => {
    const options = [
      { id: 'PermuationOptionsOstinato', on: true, subs: [] },
      { id: 'PermuationOptionsSingles', on: true, subs: [true, false, true, true] },
      { id: 'PermuationOptionsDoubles', on: false, subs: [false, false, false, false] },
      { id: 'PermuationOptionsUpsDowns', on: true, subs: [false, true] },
      { id: 'PermuationOptionsQuads', on: false, subs: [] },
    ];
    expect(encodePermutationOptions(options)).toBe('O.S134.U2');
    const state = decodePermutationOptions('O.S134.U2');
    expect(state.PermuationOptionsOstinato).toEqual({ on: true, subs: [] });
    expect(state.PermuationOptionsSingles).toEqual({ on: true, subs: [1, 3, 4] });
    expect(state.PermuationOptionsDoubles).toEqual({ on: false, subs: [] });
    expect(state.PermuationOptionsUpsDowns).toEqual({ on: true, subs: [2] });
    expect(encodePermutationOptions(options.map((o) => ({ ...o, on: false })))).toBe('-');
    expect(decodePermutationOptions('-').PermuationOptionsSingles.on).toBe(false);
  });

  it('has a letter for every option the menu can show', () => {
    for (const type of ['kick_16ths', 'snare_16ths'])
      for (const triplets of [false, true])
        for (const option of permutationOptionTypes(type, triplets))
          expect(encodePermutationOptions([{ id: option.id, on: true, subs: [] }])).not.toBe('-');
    expect(permutationOptionTypes('none', false)).toEqual([]);
  });
});
