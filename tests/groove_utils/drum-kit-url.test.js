import { describe, it, expect, beforeEach } from 'vitest';
import { newGrooveUtils } from '../helpers/legacyLoader.js';
import { createGrooveData } from '../../js/grooveData.js';
import { constant_DRUM_KITS, constant_DEFAULT_DRUM_KIT } from '../../js/constants.js';

// The drum kit (Standard / Jazz / Rock) travels in shared links as &Kit=jazz / &Kit=rock. The standard
// kit is left out, so links to standard-kit grooves are exactly what they were before kits existed.
describe('drum kit in grooveData and links', () => {
  let gu;
  beforeEach(async () => {
    gu = await newGrooveUtils();
  });

  const GROOVE =
    '?TimeSig=4/4&Div=16&Measures=1&H=|xxxxxxxxxxxxxxxx|&S=|----O-------O---|&K=|o-------o-------|';

  it('knows the four kits, standard by default', () => {
    expect(constant_DRUM_KITS).toEqual(['standard', 'jazz', 'rock', 'pad']);
    expect(constant_DEFAULT_DRUM_KIT).toBe('standard');
    expect(createGrooveData().drumKit).toBe('standard');
  });

  it('reads Kit= from a link, case-insensitively, and falls back to standard', () => {
    expect(gu.getGrooveDataFromUrlString(GROOVE).drumKit).toBe('standard');
    expect(gu.getGrooveDataFromUrlString(GROOVE + '&Kit=jazz').drumKit).toBe('jazz');
    expect(gu.getGrooveDataFromUrlString(GROOVE + '&kit=ROCK').drumKit).toBe('rock');
    expect(gu.getGrooveDataFromUrlString(GROOVE + '&Kit=marching').drumKit).toBe('standard');
    // the pad's second side was dropped: old links to it play the pad
    expect(gu.getGrooveDataFromUrlString(GROOVE + '&Kit=pad2').drumKit).toBe('pad');
  });

  it('writes Kit= for every kit but standard, and round-trips', () => {
    for (const kit of ['jazz', 'rock', 'pad']) {
      const url = gu.getUrlStringFromGrooveData(
        gu.getGrooveDataFromUrlString(GROOVE + '&Kit=' + kit),
        'fullGrooveScribe'
      );
      expect(url).toContain('&Kit=' + kit);
      expect(gu.getGrooveDataFromUrlString(url.slice(url.indexOf('?'))).drumKit).toBe(kit);
    }
    const standard = gu.getUrlStringFromGrooveData(
      gu.getGrooveDataFromUrlString(GROOVE),
      'fullGrooveScribe'
    );
    expect(standard).not.toMatch(/Kit=/i);
  });
});
