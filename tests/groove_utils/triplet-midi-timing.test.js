import { describe, it, expect, beforeEach } from 'vitest';
import { newGrooveUtils, installMidiGlobal } from '../helpers/legacyLoader.js';

// Triplet grooves used to play ~1.6% fast: each place on the 48-per-measure triplet grid was 10.666 MIDI
// ticks, and jsmidgen drops the fraction of every delay it writes, so a beat of 8th-note triplets came
// out 126 ticks long instead of 128. The places now take whole ticks from the rounded running total.
// These tests decode the generated MIDI and check where every note lands (128 ticks per quarter note).

// Minimal MIDI reader: the sorted, de-duplicated tick times of the note-ons in the file.
const DATA_BYTES = { 0x80: 2, 0x90: 2, 0xa0: 2, 0xb0: 2, 0xc0: 1, 0xd0: 1, 0xe0: 2 };

function readVarLen(bytes, pos) {
  let value = 0;
  let c;
  do {
    c = bytes[pos.at++];
    value = (value << 7) | (c & 0x7f);
  } while (c & 0x80);
  return value;
}

function readTrack(bytes, start, end, times) {
  const pos = { at: start };
  let abs = 0;
  let status = 0;
  while (pos.at < end) {
    abs += readVarLen(bytes, pos);
    if (bytes[pos.at] & 0x80) status = bytes[pos.at++];
    if (status === 0xff) {
      pos.at++; // meta type
      const length = readVarLen(bytes, pos);
      pos.at += length;
      continue;
    }
    if ((status & 0xf0) === 0x90 && bytes[pos.at + 1] > 0) times.push(abs);
    pos.at += DATA_BYTES[status & 0xf0];
  }
}

function noteOnTimes(midiUrl) {
  const bytes = Uint8Array.from(atob(midiUrl.split(',')[1]), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const times = [];
  for (let p = 14; p < bytes.length; p += 8 + view.getUint32(p + 4)) {
    readTrack(bytes, p + 8, p + 8 + view.getUint32(p + 4), times); // 14: past the MThd chunk
  }
  const unique = [...new Set(times)].sort((a, b) => a - b);
  return unique.map((t) => t - unique[0]); // relative to the first note
}

describe('triplet MIDI timing', () => {
  let gu;
  beforeEach(async () => {
    await installMidiGlobal();
    gu = await newGrooveUtils();
  });

  const times = (query) =>
    noteOnTimes(gu.create_MIDIURLFromGrooveData(gu.getGrooveDataFromUrlString(query)));

  it('8th-note triplets: three notes a beat at 0, 43, 85 and every beat exactly 128 ticks', () => {
    const t = times(
      '?TimeSig=4/4&Div=12&Measures=1&H=|xxxxxxxxxxxx|&S=|------------|&K=|------------|'
    );
    expect(t).toEqual([0, 43, 85, 128, 171, 213, 256, 299, 341, 384, 427, 469]);
  });

  it('16th-note triplets: every beat exactly 128 ticks', () => {
    const t = times(
      '?TimeSig=4/4&Div=24&Measures=1' +
        '&H=|xxxxxxxxxxxxxxxxxxxxxxxx|&S=|------------------------|&K=|------------------------|'
    );
    expect(t).toHaveLength(24);
    expect([t[0], t[6], t[12], t[18]]).toEqual([0, 128, 256, 384]);
  });

  it('32nd-note triplets: all 12 places of a beat, adding up to exactly 128 ticks', () => {
    const t = times(`?TimeSig=4/4&Div=48&Measures=1&H=|${'x'.repeat(48)}|`);
    expect(t).toHaveLength(48);
    expect(t.slice(0, 13)).toEqual([0, 11, 21, 32, 43, 53, 64, 75, 85, 96, 107, 117, 128]);
    expect([t[24], t[36]]).toEqual([256, 384]);
  });

  it('a triplet measure is now exactly as long as a straight one', () => {
    // (Every measure used to end with a spacer written one tick short, so the second measure started
    // at 511; now only the file's last spacer is, so measures are exactly 512 ticks: see below.)
    const two = (div, measure) =>
      times(
        `?TimeSig=4/4&Div=${div}&Measures=2&H=|${measure}|${measure}|` +
          `&S=|${'-'.repeat(measure.length)}|${'-'.repeat(measure.length)}|` +
          `&K=|${'-'.repeat(measure.length)}|${'-'.repeat(measure.length)}|`
      );
    const triplets = two(12, 'x-----------');
    const straight = two(16, 'x---------------');
    expect(triplets).toEqual(straight);
    expect(triplets).toEqual([0, 512]);
  });

  it('every measure of a multi-measure groove starts exactly 512 ticks after the last', () => {
    const bar = 'x-x-x-x-x-x-x-x-';
    for (const measures of [2, 3, 4]) {
      const t = times(
        `?TimeSig=4/4&Div=16&Measures=${measures}&H=|${(bar + '|').repeat(measures)}` +
          `&S=|${('-'.repeat(16) + '|').repeat(measures)}&K=|${('-'.repeat(16) + '|').repeat(measures)}`
      );
      const starts = t.filter((tick) => tick % 512 === 0);
      expect(starts, `${measures} measures`).toEqual(
        Array.from({ length: measures }, (_, i) => i * 512)
      );
      expect(t).toHaveLength(8 * measures);
    }
  });

  it('3/4 triplets: each of the three beats is 128 ticks', () => {
    const t = times('?TimeSig=3/4&Div=12&Measures=1&H=|xxxxxxxxx|&S=|---------|&K=|---------|');
    expect([t[0], t[3], t[6]]).toEqual([0, 128, 256]);
  });

  it('straight 16th notes are unchanged: 32 ticks apart', () => {
    const t = times(
      '?TimeSig=4/4&Div=16&Measures=1&H=|xxxxxxxxxxxxxxxx|&S=|----------------|&K=|----------------|'
    );
    expect(t).toEqual(Array.from({ length: 16 }, (_, i) => i * 32));
  });
});
