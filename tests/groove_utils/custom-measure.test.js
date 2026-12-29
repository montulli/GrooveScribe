import { describe, it, expect, beforeEach } from 'vitest';
import { newGrooveUtils, installMidiGlobal } from '../helpers/legacyLoader.js';
import {
  parseCustomBeats,
  customBeatsUrlValue,
  customPlaceInTime,
  customIndexAtTime,
  customPlaceIsUsed,
  customCount,
  customStepsPerBeat,
  spreadCustomMeasure,
  customPatternForDivision,
  resizeCustomPattern,
  customBeatName,
} from '../../js/customMeasure.js';
import { create_note_mapping_array_for_custom } from '../../js/abcNotation.js';

// The custom measure (Mike's design): every beat its own subdivision, stored on the 32nd-note grid (eight
// places a beat, the first n used), the pattern in links as &Div=Custom&SubDiv=4536 or &SubDiv=|4536|4448|.

// Minimal MIDI reader: every note-on in the file, as [absolute tick, note number].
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

function noteOns(midiUrl) {
  const bytes = Uint8Array.from(atob(midiUrl.split(',')[1]), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const notes = [];
  for (let p = 14; p < bytes.length; p += 8 + view.getUint32(p + 4)) {
    const pos = { at: p + 8 };
    const end = p + 8 + view.getUint32(p + 4);
    let abs = 0;
    let status = 0;
    while (pos.at < end) {
      abs += readVarLen(bytes, pos);
      if (bytes[pos.at] & 0x80) status = bytes[pos.at++];
      if (status === 0xff) {
        pos.at++;
        pos.at += readVarLen(bytes, pos);
        continue;
      }
      if ((status & 0xf0) === 0x90 && bytes[pos.at + 1] > 0) notes.push([abs, bytes[pos.at]]);
      pos.at += DATA_BYTES[status & 0xf0];
    }
  }
  return notes;
}

// Mike's example: beat 1 in 1/16 notes, beat 2 quintuplets, beat 3 1/8 triplets, beat 4 1/16 triplets; the
// snare on every note, accented on the beat, the kick on every beat
const LADDER =
  '?TimeSig=4/4&Div=Custom&SubDiv=4536&Tempo=80&Measures=1' +
  '&H=|--------------------------------|' +
  '&S=|Oooo----Ooooo---Ooo-----Oooooo--|' +
  '&K=|o-------o-------o-------o-------|';

describe('custom measure: patterns and places', () => {
  it('reads a link: one pattern for every measure, or one per measure', () => {
    expect(parseCustomBeats('4536', 4, 2)).toEqual({
      patterns: [
        [4, 5, 3, 6],
        [4, 5, 3, 6],
      ],
      same: true,
    });
    expect(parseCustomBeats('|4536|4448|', 4, 3)).toEqual({
      patterns: [
        [4, 5, 3, 6],
        [4, 4, 4, 8],
        [4, 4, 4, 8],
      ],
      same: false,
    });
    expect(parseCustomBeats('%7C4536%7C', 4, 1).patterns).toEqual([[4, 5, 3, 6]]);
  });

  it('mends a bad pattern: a missing or bad beat repeats the one before; extra beats are dropped', () => {
    expect(parseCustomBeats('49', 4, 1).patterns).toEqual([[4, 4, 4, 4]]);
    expect(parseCustomBeats('0', 3, 1).patterns).toEqual([[4, 4, 4]]);
    expect(parseCustomBeats('45362', 4, 1).patterns).toEqual([[4, 5, 3, 6]]);
    expect(parseCustomBeats('', 4, 1)).toBeNull();
    expect(parseCustomBeats(false, 4, 1)).toBeNull();
    expect(parseCustomBeats('ab', 4, 1)).toBeNull();
  });

  it('writes a link value back', () => {
    expect(customBeatsUrlValue([[4, 5, 3, 6]], true)).toBe('4536');
    expect(
      customBeatsUrlValue(
        [
          [4, 5, 3, 6],
          [4, 4, 4, 8],
        ],
        false
      )
    ).toBe('|4536|4448|');
  });

  it('places each beat`s notes evenly in time (840ths of a beat), the unused places nowhere', () => {
    const pattern = [4, 5, 3, 6];
    expect([0, 1, 2, 3].map((i) => customPlaceInTime(i, pattern))).toEqual([0, 210, 420, 630]);
    expect([8, 9, 12].map((i) => customPlaceInTime(i, pattern))).toEqual([840, 1008, 1512]);
    expect([16, 17, 18].map((i) => customPlaceInTime(i, pattern))).toEqual([1680, 1960, 2240]);
    expect(customPlaceInTime(4, pattern)).toBe(-1); // beat 1 has four places
    expect(customPlaceInTime(13, pattern)).toBe(-1);
    expect(customPlaceIsUsed(19, pattern)).toBe(false);
    expect(customPlaceIsUsed(29, pattern)).toBe(true); // beat 4, sixth place
    // and back
    expect(customIndexAtTime(1008, pattern)).toBe(9);
    expect(customIndexAtTime(2520 + 140 * 5, pattern)).toBe(29);
    expect(customIndexAtTime(105, pattern)).toBe(-1); // a 1/32 note: beat 1 has no place for it
  });

  it('counts each beat in its own subdivision (Mike`s counting)', () => {
    const count = (pattern) =>
      Array.from({ length: pattern.length * 8 }, (_, i) => customCount(i, pattern))
        .filter(Boolean)
        .join(' ');
    expect(count([4, 5, 3, 6])).toBe('1 e & a 2 e & a ga 3 & a 4 & a 4 & a');
    expect(count([1, 2, 7, 8])).toBe('1 2 & 3 & a 3 & a ga 4 e & a 4 e & a');
  });

  it('cuts a beat into enough even steps for every place and every 1/16 note', () => {
    expect(customStepsPerBeat([[4, 5, 3, 6]])).toBe(60);
    expect(customStepsPerBeat([[4, 4, 4, 8]])).toBe(8);
    expect(customStepsPerBeat([[1, 2]])).toBe(4);
    expect(customStepsPerBeat([[7], [5, 3, 8]])).toBe(840);
    const spread = spreadCustomMeasure(['a', 'b', 'c', false, false, false, false, false], [3], 12);
    expect(spread).toEqual([
      'a',
      false,
      false,
      false,
      'b',
      false,
      false,
      false,
      'c',
      false,
      false,
      false,
    ]);
  });

  it('starts from the subdivision it replaces, and grows or shrinks with the time signature', () => {
    expect(customPatternForDivision(16, 4)).toEqual([4, 4, 4, 4]);
    expect(customPatternForDivision(12, 3)).toEqual([3, 3, 3]);
    expect(customPatternForDivision(28, 2)).toEqual([7, 7]);
    expect(customPatternForDivision(48, 2)).toEqual([4, 4]); // Mixed Division: 1/16 notes
    expect(resizeCustomPattern([4, 5, 3, 6], 5)).toEqual([4, 5, 3, 6, 6]);
    expect(resizeCustomPattern([4, 5, 3, 6], 3)).toEqual([4, 5, 3]);
    expect(customBeatName(5)).toBe('Quints');
    expect(customBeatName(3, true)).toBe('1/8 triplets');
  });
});

describe('custom measure: links, sheet music and playback', () => {
  let gu;
  beforeEach(async () => {
    await installMidiGlobal();
    gu = await newGrooveUtils();
  });

  it('a link with SubDiv= is a custom measure on the 32nd grid, and writes the same SubDiv= back', () => {
    const gd = gu.getGrooveDataFromUrlString(LADDER);
    expect(gd.customBeats).toEqual([[4, 5, 3, 6]]);
    expect(gd.customBeatsSame).toBe(true);
    expect(gd.timeDivision).toBe(32);
    expect(gd.notesPerMeasure).toBe(32);
    const url = gu.getUrlStringFromGrooveData(gd);
    expect(url).toContain('&Div=Custom&SubDiv=4536');
    expect(url).toContain('S=|Oooo----Ooooo---Ooo-----Oooooo--|');
    // a pattern per measure
    const two = gu.getGrooveDataFromUrlString(
      LADDER.replace('SubDiv=4536', 'SubDiv=|4536|4448|').replace('Measures=1', 'Measures=2')
    );
    expect(two.customBeats).toEqual([
      [4, 5, 3, 6],
      [4, 4, 4, 8],
    ]);
    expect(gu.getUrlStringFromGrooveData(two)).toContain('&SubDiv=|4536|4448|');
  });

  it.each([
    ['Div=32&Beats=', 'the first ones'],
    ['Custom=32&SubDiv=', 'the next ones'],
    ['Div=custom&SubDiv=', 'in small letters'],
  ])('links from before release (%s, %s) still open, and are written the new way', (names) => {
    const early = LADDER.replace('Div=Custom&SubDiv=', names);
    expect(early).toContain(names + '4536');
    expect(gu.getGrooveDataFromUrlString(early)).toEqual(gu.getGrooveDataFromUrlString(LADDER));
    const url = gu.getUrlStringFromGrooveData(gu.getGrooveDataFromUrlString(early));
    expect(url).toContain('&Div=Custom&SubDiv=4536');
    expect(url).not.toMatch(/[?&](Custom|Beats)=/);
  });

  it('SubDiv= means nothing outside x/4 time, and a link without it is no custom measure', () => {
    expect(
      gu.getGrooveDataFromUrlString(LADDER.replace('TimeSig=4/4', 'TimeSig=6/8')).customBeats
    ).toBeNull();
    const plain = gu.getGrooveDataFromUrlString(LADDER.replace('&SubDiv=4536', ''));
    expect(plain.customBeats).toBeNull();
    expect(gu.getUrlStringFromGrooveData(plain)).not.toContain('SubDiv=');
  });

  it('writes each beat in its own subdivision, every beat one quarter note long', () => {
    const abc = gu.createABCFromGrooveData(gu.getGrooveDataFromUrlString(LADDER), 600);
    const hands = abc.slice(abc.indexOf('V:Hands'));
    const line = hands.split('\n').find((l) => l.includes('|'));
    expect(line).toBe(
      '!accent![c2F2]c2c2c2 (5:4:5!accent![c2F2]c2c2c2c2 (3:2:3!accent![c4F4]c4c4 (6:4:6!accent![c2F2]c2c2c2c2c2 ||'
    );
    // the stickings voice keeps the tuplets (to stay in time) but hides them
    const stickings = abc.slice(abc.indexOf('V:Stickings'), abc.indexOf('V:Hands'));
    expect(stickings).toContain('%%tuplets 1 0 2');
    expect(stickings).toContain('x8 x8 x8 x8 |');
  });

  it('writes beats as simply as they can be', () => {
    const write = (beats, H, S, K) =>
      gu
        .createABCFromGrooveData(
          gu.getGrooveDataFromUrlString(
            `?TimeSig=4/4&Div=Custom&SubDiv=${beats}&Tempo=80&Measures=1&H=|${H}|&S=|${S}|&K=|${K}|`
          ),
          600
        )
        .split('\n')
        .find(
          (l) => l.includes('|') && !l.startsWith('x') && !l.startsWith('%') && !l.startsWith('V:')
        );
    // 8th-note hi-hats in 1/16 beats are 8th notes; a beat with only its first note is a quarter note; an
    // empty beat a quarter note rest; 1/16 triplets on the 1 and the & only are two 8th notes, and on the 1/8
    // triplet places only are 1/8 triplets
    expect(
      write(
        '4166',
        'x-x-----x-------x--x----x-x-x---',
        '--------------------------------',
        'o-------------------------------'
      )
    ).toBe('[^g4F4]^g4 ^g8 ^g4^g4 (3:2:3^g4^g4^g4 ||');
    expect(
      write(
        '4444',
        '--------------------------------',
        '--o-------------o---------------',
        '--------------------------------'
      )
    ).toBe('z4c4 z8 c8 z8 ||');
  });

  it('plays every place in time: each beat`s notes evenly across it, every beat exactly 128 ticks', () => {
    const times = [
      ...new Set(
        noteOns(gu.create_MIDIURLFromGrooveData(gu.getGrooveDataFromUrlString(LADDER))).map(
          (n) => n[0]
        )
      ),
    ].sort((a, b) => a - b);
    const start = times[0];
    expect(times.map((t) => t - start)).toEqual([
      0,
      32,
      64,
      96, // 1/16 notes
      128,
      154,
      179,
      205,
      230, // quintuplets: 25.6 ticks each, rounded
      256,
      299,
      341, // 1/8 triplets
      384,
      405,
      427,
      448,
      469,
      491, // 1/16 triplets
    ]);
  });

  it('clicks 1/16 notes in time whatever the beat`s subdivision', () => {
    const gd = gu.getGrooveDataFromUrlString(LADDER);
    gd.metronomeFrequency = 16;
    const notes = noteOns(gu.create_MIDIURLFromGrooveData(gd));
    const start = Math.min(...notes.map((n) => n[0]));
    const clickTimes = notes
      .filter((n) => n[1] >= 76 && n[1] <= 77) // the metronome's two click notes
      .map((n) => n[0] - start);
    expect(clickTimes).toEqual(Array.from({ length: 16 }, (_, i) => i * 32));
  });

  it('maps the playing highlight in even steps of time', () => {
    const gd = gu.getGrooveDataFromUrlString(LADDER);
    const mapping = create_note_mapping_array_for_custom(
      [gd.hh_array, gd.snare_array, gd.kick_array],
      32,
      1,
      gd.customBeats
    );
    expect(mapping).toHaveLength(4 * 60);
    const onSteps = mapping.map((on, step) => (on ? step : -1)).filter((s) => s >= 0);
    expect(onSteps).toEqual([
      0, 15, 30, 45, 60, 72, 84, 96, 108, 120, 140, 160, 180, 190, 200, 210, 220, 230,
    ]);
  });
});
