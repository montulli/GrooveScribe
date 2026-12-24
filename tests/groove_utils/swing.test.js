import { describe, it, expect, beforeEach } from 'vitest';
import { newGrooveUtils, installMidiGlobal } from '../helpers/legacyLoader.js';
import { notesAreAllEighths } from '../../js/midiFile.js';

// Swing moves the notes between the beat and the "&": at 1/16 notes, the "e" and the "a". A 1/16
// groove with only 8th notes (the editor's starter groove) had nothing to move, so the swing slider
// did nothing: such a groove now swings its 8th notes. Swung places also used to lose the fraction
// of a tick (jsmidgen writes whole ticks), so swing grooves played fast; each swing pair now keeps
// its exact length. These tests decode the MIDI (128 ticks per quarter note).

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

describe('swing', () => {
  let gu;
  beforeEach(async () => {
    await installMidiGlobal();
    gu = await newGrooveUtils();
  });

  const times = (query) =>
    noteOnTimes(gu.create_MIDIURLFromGrooveData(gu.getGrooveDataFromUrlString(query)));
  const EIGHTHS =
    '?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|x-x-x-x-x-x-x-x-|&S=|----O-------O---|&K=|o-------o-------|';
  const SIXTEENTHS =
    '?TimeSig=4/4&Div=16&Tempo=80&Measures=1&H=|xxxxxxxxxxxxxxxx|&S=|----O-------O---|&K=|o-------o-------|';

  it('swings the 8th notes of a 1/16 groove that has no 16th notes', () => {
    expect(times(EIGHTHS + '&Swing=0')).toEqual([0, 64, 128, 192, 256, 320, 384, 448]);
    // 30%: each "&" 30% of an 8th late (64 * 1.3 = 83.2 -> 83), every beat still on its tick
    expect(times(EIGHTHS + '&Swing=30')).toEqual([0, 83, 128, 211, 256, 339, 384, 467]);
  });

  it('swings the 16th notes when the groove has them, keeping every beat exact', () => {
    // 30%: each "e" and "a" late (32 * 1.3 = 41.6 -> 42), the "&"s and beats exactly in place
    expect(times(SIXTEENTHS + '&Swing=30').slice(0, 9)).toEqual([
      0, 42, 64, 106, 128, 170, 192, 234, 256,
    ]);
  });

  it('keeps 16th swing for a whole groove when any measure has 16th notes', () => {
    const t = times(
      '?TimeSig=4/4&Div=16&Tempo=80&Measures=2&Swing=30' +
        '&H=|x-x-x-x-x-x-x-x-|x-x-x-x-x-x-x-xx|&S=|----O-------O---|----O-------O---|&K=|o-------o-------|o-------o-------|'
    );
    // the 8th notes of measure 1 stay straight (the "&"s are not swung at 16th notes)
    expect(t.slice(0, 8)).toEqual([0, 64, 128, 192, 256, 320, 384, 448]);
    // measure 2 starts exactly a measure later, and its last "a" is swung
    expect(t).toContain(512);
    expect(t[t.length - 1]).toBe(512 + 448 + 42);
  });

  // the embed player's MIDI: it swung in other places than the editor outside 4/4, and at 1/32
  const SWUNG = [0, 42, 64, 106, 128, 170, 192, 234, 256, 298, 320, 362];
  for (const timeSig of ['3/4', '6/8']) {
    it(`swings the "e" and the "a" in ${timeSig} too`, () => {
      const query = `?TimeSig=${timeSig}&Div=16&Tempo=80&Measures=1&Swing=30&H=|xxxxxxxxxxxx|`;
      expect(times(query)).toEqual(SWUNG);
    });
  }

  it('swings the "&"s of 1/8 notes in 3/4', () => {
    expect(times('?TimeSig=3/4&Div=8&Tempo=80&Measures=1&Swing=30&H=|xxxxxx|')).toEqual([
      0, 83, 128, 211, 256, 339,
    ]);
  });

  it('swings the 16th notes at 1/32, not the 32nds', () => {
    const query =
      '?TimeSig=4/4&Div=32&Tempo=80&Measures=1&Swing=30&H=|x-x-x-x-x-x-x-x-x-x-x-x-x-x-x-x-|';
    expect(times(query).slice(0, 12)).toEqual(SWUNG);
  });

  // 3/8, 5/8, 7/8 ...: the bar's last 8th has no partner to be swung against. Stretched like the first of
  // a pair, it made every bar too long (3/8 at 30%: 211 ticks, not 192), so each repeat came late.
  const barStarts = (timeSig, div, bar) => {
    const swung = times(
      `?TimeSig=${timeSig}&Div=${div}&Tempo=80&Measures=3&Swing=30&H=|${bar}|${bar}|${bar}|`
    );
    const notes = swung.length / 3;
    return [0, 1, 2].map((measure) => swung[measure * notes]);
  };
  for (const eighths of [3, 5, 7, 9]) {
    const bar = eighths * 64;
    it(`keeps every bar of ${eighths}/8 its exact length`, () => {
      expect(barStarts(`${eighths}/8`, 8, 'x'.repeat(eighths))).toEqual([0, bar, 2 * bar]);
      // a 1/16 groove with only 8th notes swings its 8ths too
      expect(barStarts(`${eighths}/8`, 16, 'x-'.repeat(eighths))).toEqual([0, bar, 2 * bar]);
      expect(barStarts(`${eighths}/8`, 16, 'xx'.repeat(eighths))).toEqual([0, bar, 2 * bar]);
    });
  }

  it('keeps every bar of 5/16 its exact length', () => {
    expect(barStarts('5/16', 16, 'xxxxx')).toEqual([0, 160, 320]);
    expect(barStarts('5/16', 16, 'x-x-x')).toEqual([0, 160, 320]);
  });

  it('swings the pairs of an odd bar and plays its last 8th straight', () => {
    expect(times('?TimeSig=5/8&Div=8&Tempo=80&Measures=2&Swing=30&H=|xxxxx|xxxxx|')).toEqual([
      0, 83, 128, 211, 256, 320, 403, 448, 531, 576,
    ]);
  });

  it('no swing, no change', () => {
    expect(times(SIXTEENTHS + '&Swing=0').slice(0, 5)).toEqual([0, 32, 64, 96, 128]);
  });
});

describe('notesAreAllEighths', () => {
  const blank = (n) => Array(n).fill(false);
  it('is true when every note sits on an 8th-note place', () => {
    const a = blank(32);
    a[0] = a[4] = a[28] = 'x';
    expect(notesAreAllEighths([a, blank(32)], 32, 4, 4)).toBe(true);
  });
  it('is false with a note between the 8th notes, in any measure', () => {
    const a = blank(64);
    a[0] = 'x';
    a[32 + 30] = 'x'; // the last "a" of measure 2
    expect(notesAreAllEighths([a], 32, 4, 4)).toBe(false);
  });
  it('works in other time signatures', () => {
    const a = blank(24); // 3/4
    a[0] = a[4] = a[20] = 'x';
    expect(notesAreAllEighths([a], 24, 3, 4)).toBe(true);
    a[2] = 'x';
    expect(notesAreAllEighths([a], 24, 3, 4)).toBe(false);
  });
});
