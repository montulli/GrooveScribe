import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { newGrooveUtils } from '../helpers/legacyLoader.js';

// Click volume (metronome Options): scales only the metronome's two sounds, through MIDI.noteVolume, which
// the patched MIDI.js WebAudio noteOn reads (MIDI.js/js/MIDI/Plugin.js). 5 to 200%, 100% as recorded.
describe('Click volume', () => {
  let gu;
  beforeEach(async () => {
    globalThis.MIDI = {};
    gu = await newGrooveUtils();
  });
  afterEach(() => {
    delete globalThis.MIDI;
  });

  it('starts at 100% and leaves every note as recorded', () => {
    expect(gu.getMetronomeVolume()).toBe(100);
    expect(globalThis.MIDI.noteVolume).toBeUndefined();
  });

  it("scales the two metronome sounds, and Mike's count's numbers (notes 78 to 92), only", () => {
    gu.setMetronomeVolume(40);
    expect(gu.getMetronomeVolume()).toBe(40);
    const expected = { 76: 0.4, 77: 0.4 };
    for (let n = 78; n <= 92; n++) expected[n] = 0.4;
    expect(globalThis.MIDI.noteVolume).toEqual(expected);
  });

  it('keeps to 5 - 200% (never quite silent)', () => {
    gu.setMetronomeVolume(350);
    expect(gu.getMetronomeVolume()).toBe(200);
    gu.setMetronomeVolume(0);
    expect(gu.getMetronomeVolume()).toBe(5);
    gu.setMetronomeVolume('not a number');
    expect(gu.getMetronomeVolume()).toBe(5);
  });
});
