import { describe, it, expect, beforeEach } from 'vitest';
import { newGrooveUtils, installMidiGlobal } from '../helpers/legacyLoader.js';
import {
  isQuintupletDivision,
  isTripletDivision,
  fullGridDivision,
  getNoteScaler,
  noteGroupingSize,
  calc_notes_per_measure,
} from '../../js/musicMath.js';
import { figure_out_sticking_count_for_index } from '../../js/noteArrays.js';

// Quintuplets (Div=20): five 1/16 notes per quarter-note beat, x/4 time only. They are stored on
// their own full-size grid of 20 notes per 4/4 measure (not the 32nd-note or 48 triplet grids).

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
  it('only Div=20 is a quintuplet division', () => {
    expect(isQuintupletDivision(20)).toBe(true);
    for (const division of [4, 8, 12, 16, 24, 32, 48]) {
      expect(isQuintupletDivision(division)).toBe(false);
    }
    expect(isTripletDivision(20)).toBe(false);
  });

  it('each family has its own full-size grid', () => {
    expect(fullGridDivision(20)).toBe(20);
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
