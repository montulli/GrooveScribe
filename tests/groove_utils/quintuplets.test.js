import { describe, it, expect, beforeEach } from 'vitest';
import { newGrooveUtils, installMidiGlobal } from '../helpers/legacyLoader.js';
import {
  oddTupletSize,
  isTripletDivision,
  fullGridDivision,
  getNoteScaler,
  noteGroupingSize,
  calc_notes_per_measure,
} from '../../js/musicMath.js';
import { figure_out_sticking_count_for_index } from '../../js/noteArrays.js';

// Quintuplets (Div=20) and septuplets (Div=28): five / seven 1/16 notes per quarter-note beat, x/4
// time only. Each is stored on its own full-size grid of 20 / 28 notes per 4/4 measure (not the
// 32nd-note or 48 triplet grids).

// Minimal MIDI reader: the absolute tick time of every note-on in the file.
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
  return times;
}

describe('quintuplet division math', () => {
  it('only Div=20 is a quintuplet division, and only Div=28 a septuplet one', () => {
    expect(oddTupletSize(20)).toBe(5);
    expect(oddTupletSize(28)).toBe(7);
    for (const division of [4, 8, 12, 16, 24, 32, 48]) {
      expect(oddTupletSize(division)).toBe(0);
    }
    expect(isTripletDivision(20)).toBe(false);
    expect(isTripletDivision(28)).toBe(false);
  });

  it('each family has its own full-size grid', () => {
    expect(fullGridDivision(20)).toBe(20);
    expect(fullGridDivision(28)).toBe(28);
    for (const division of [4, 8, 16, 32]) expect(fullGridDivision(division)).toBe(32);
    for (const division of [12, 24, 48]) expect(fullGridDivision(division)).toBe(48);
  });

  it('quintuplet notes are already full size, grouped five to a beat', () => {
    expect(calc_notes_per_measure(20, 4, 4)).toBe(20);
    expect(calc_notes_per_measure(20, 3, 4)).toBe(15);
    expect(getNoteScaler(20, 4, 4)).toBe(1);
    expect(getNoteScaler(15, 3, 4)).toBe(1);
    expect(noteGroupingSize(20, 4, 4)).toBe(5);
    expect(noteGroupingSize(15, 3, 4)).toBe(5);
  });

  it('counts each beat as "1 e & a ga"', () => {
    const counts = [];
    for (let i = 0; i < 10; i++) counts.push(figure_out_sticking_count_for_index(i, 20, 20, 4));
    expect(counts).toEqual([1, 'e', '&', 'a', 'ga', 2, 'e', '&', 'a', 'ga']);
  });
});

describe('quintuplet grooves through GrooveUtils', () => {
  let gu;
  beforeEach(async () => {
    await installMidiGlobal();
    gu = await newGrooveUtils();
  });

  const QUINTS =
    '?TimeSig=4/4&Div=20&Tempo=90&Measures=1' +
    '&H=|xxxxxxxxxxxxxxxxxxxx|&S=|-----O---------O----|&K=|o---------o---------|';

  it('parses Div=20 into 20 notes a measure and round-trips through the URL', () => {
    const gd = gu.getGrooveDataFromUrlString(QUINTS);
    expect(gd.timeDivision).toBe(20);
    expect(gd.notesPerMeasure).toBe(20);
    expect(gd.hh_array).toHaveLength(20);
    const url = gu.getUrlStringFromGrooveData(gd, 'fullGrooveScribe');
    expect(url).toContain('Div=20');
    expect(url).toContain('H=|xxxxxxxxxxxxxxxxxxxx|');
    expect(url).toContain('S=|-----O---------O----|');
  });

  it('has no swing', () => {
    expect(gu.doesDivisionSupportSwing(20)).toBe(false);
    expect(gu.doesDivisionSupportSwing(16)).toBe(true);
  });

  it('writes the sheet music as one "(5:4:5" group per beat, brackets hidden on the stickings', () => {
    const abc = gu.createABCFromGrooveData(gu.getGrooveDataFromUrlString(QUINTS), 600);
    expect(abc.match(/\(5:4:5/g)).toHaveLength(4);
    expect(abc).toContain('V:Stickings\n%%tuplets 1 0 2\n');
    expect(abc).toContain('%%voicemap drum\n%%tuplets 0 0 0\n');
  });

  it('writes an empty beat as a plain quarter-note rest', () => {
    const gd = gu.getGrooveDataFromUrlString(
      '?TimeSig=4/4&Div=20&Measures=1&H=|xxxxx---------------|&S=|--------------------|&K=|o-------------------|'
    );
    const abc = gu.createABCFromGrooveData(gd, 600);
    expect(abc.match(/\(5:4:5/g)).toHaveLength(1);
    expect(abc).toMatch(/z8 z8 z8/);
  });

  it('writes a beat whose only note is on the beat as a plain quarter note', () => {
    const gd = gu.getGrooveDataFromUrlString(
      '?TimeSig=4/4&Div=20&Measures=1&H=|--------------------|&S=|-----O---------O--g-|&K=|o---------o---------|'
    );
    const abc = gu.createABCFromGrooveData(gd, 600);
    // beats 1-3: kick, snare, kick as quarter notes; beat 4 has a ghost note off the beat
    expect(abc).toContain('F8 !accent!c8 F8 (5:4:5');
    expect(abc.match(/\(5:4:5/g)).toHaveLength(1);
  });

  it('plays every beat exactly 128 ticks long (25.6 ticks a note, rounded without drift)', () => {
    const times = noteOnTimes(
      gu.create_MIDIURLFromGrooveData(gu.getGrooveDataFromUrlString(QUINTS))
    );
    const unique = [...new Set(times)].sort((a, b) => a - b);
    expect(unique).toHaveLength(20);
    const start = unique[0];
    const offsets = unique.map((t) => t - start);
    expect([offsets[5], offsets[10], offsets[15]]).toEqual([128, 256, 384]);
    expect(offsets.slice(0, 6)).toEqual([0, 26, 51, 77, 102, 128]);
  });
});

describe('septuplets', () => {
  let gu;
  beforeEach(async () => {
    await installMidiGlobal();
    gu = await newGrooveUtils();
  });

  const SEPTS =
    '?TimeSig=4/4&Div=28&Tempo=90&Measures=1' +
    `&H=|${'x'.repeat(28)}|&S=|-------O-------------O------|&K=|o-------------o-------------|`;

  it('notes are already full size, grouped seven to a beat', () => {
    expect(calc_notes_per_measure(28, 4, 4)).toBe(28);
    expect(calc_notes_per_measure(28, 3, 4)).toBe(21);
    expect(getNoteScaler(28, 4, 4)).toBe(1);
    expect(getNoteScaler(21, 3, 4)).toBe(1);
    expect(noteGroupingSize(28, 4, 4)).toBe(7);
    expect(noteGroupingSize(21, 3, 4)).toBe(7);
  });

  it('counts each beat as "1 & a 1 & a ga", with the beat number', () => {
    const counts = [];
    for (let i = 0; i < 14; i++) counts.push(figure_out_sticking_count_for_index(i, 28, 28, 4));
    expect(counts).toEqual([1, '&', 'a', 1, '&', 'a', 'ga', 2, '&', 'a', 2, '&', 'a', 'ga']);
  });

  it('parses Div=28 into 28 notes a measure and round-trips through the URL', () => {
    const gd = gu.getGrooveDataFromUrlString(SEPTS);
    expect([gd.timeDivision, gd.notesPerMeasure, gd.hh_array.length]).toEqual([28, 28, 28]);
    const url = gu.getUrlStringFromGrooveData(gd, 'fullGrooveScribe');
    expect(url).toContain('Div=28');
    expect(url).toContain('S=|-------O-------------O------|');
  });

  it('has no swing', () => {
    expect(gu.doesDivisionSupportSwing(28)).toBe(false);
  });

  it('writes the sheet music as one "(7:4:7" group per beat, one measure per line', () => {
    const two = SEPTS.replace('Measures=1', 'Measures=2')
      .replace(/H=\|(x+)\|/, 'H=|$1|$1|')
      .replace(/S=\|([^|]+)\|/, 'S=|$1|$1|')
      .replace(/K=\|([^|]+)\|/, 'K=|$1|$1|');
    const abc = gu.createABCFromGrooveData(gu.getGrooveDataFromUrlString(two), 600);
    expect(abc.match(/\(7:4:7/g)).toHaveLength(8);
    expect(abc).toContain('V:Stickings\n%%tuplets 1 0 2\n');
    expect(abc).not.toMatch(/\(5:4:5/);
    // a line break between the two measures (the embed player's layout; the editor puts two on a line)
    expect(abc).toMatch(/\|\n\(7:4:7/);
  });

  it('writes a beat whose only note is on the beat as a plain quarter note', () => {
    const gd = gu.getGrooveDataFromUrlString(
      `?TimeSig=4/4&Div=28&Measures=1&H=|${'-'.repeat(28)}|` +
        '&S=|-------O-------------O------|&K=|o-------------o--o----------|'
    );
    const abc = gu.createABCFromGrooveData(gd, 600);
    expect(abc).toContain('F8 !accent!c8 (7:4:7F2z2z2F2z2z2z2 !accent!c8');
  });

  it('plays every beat exactly 128 ticks long (18.29 ticks a note, rounded without drift)', () => {
    const times = noteOnTimes(
      gu.create_MIDIURLFromGrooveData(gu.getGrooveDataFromUrlString(SEPTS))
    );
    const unique = [...new Set(times)].sort((a, b) => a - b);
    expect(unique).toHaveLength(28);
    const offsets = unique.map((t) => t - unique[0]);
    expect([offsets[7], offsets[14], offsets[21]]).toEqual([128, 256, 384]);
    expect(offsets.slice(0, 8)).toEqual([0, 18, 37, 55, 73, 91, 110, 128]);
  });
});
