import { describe, it, expect, beforeEach } from 'vitest';
import { newGrooveUtils, installMidiGlobal } from '../helpers/legacyLoader.js';
import {
  constant_OUR_MIDI_METRONOME_1,
  constant_OUR_MIDI_METRONOME_NORMAL,
  constant_OUR_MIDI_METRONOME_SILENT,
} from '../../js/constants.js';

// Gap Click: the metronome clicks for one bar, then is silent for one bar, on and on -- across loop
// passes too, so a 1-bar groove clicks on pass 1, 3, 5... A groove with an odd number of bars is written
// into the MIDI file twice, so the file holds both halves and loops as it is. These tests decode the
// generated MIDI and count the clicks (and the drum notes) in each bar: 128 ticks per quarter note,
// 512 per 4/4 bar.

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

// every note-on in the file: { tick, note }
function noteOns(midiUrl) {
  const bytes = Uint8Array.from(atob(midiUrl.split(',')[1]), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const out = [];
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
      if ((status & 0xf0) === 0x90 && bytes[pos.at + 1] > 0)
        out.push({ tick: abs, note: bytes[pos.at] });
      pos.at += DATA_BYTES[status & 0xf0];
    }
  }
  return out;
}

const isClick = (n) =>
  n.note === constant_OUR_MIDI_METRONOME_1 || n.note === constant_OUR_MIDI_METRONOME_NORMAL;
// a silent bar's clicks: a note no kit has a sound for, so the beats still light up
const isSilentClick = (n) => n.note === constant_OUR_MIDI_METRONOME_SILENT;

// clicks and drum notes per bar, counted from the first note of the file (the file's first note comes
// a tick late, after the blank note the player needs, so allow a few ticks at each bar line)
function perBar(midiUrl, bars) {
  const notes = noteOns(midiUrl);
  const start = Math.min(...notes.map((n) => n.tick));
  const counts = Array.from({ length: bars }, () => ({ clicks: 0, silent: 0, drums: 0 }));
  for (const n of notes) {
    const bar = Math.floor((n.tick - start + 16) / 512);
    let kind = 'drums';
    if (isClick(n)) kind = 'clicks';
    else if (isSilentClick(n)) kind = 'silent';
    counts[bar][kind]++;
  }
  return counts;
}

const BAR = { H: 'x-x-x-x-x-x-x-x-', S: '----O-------O---', K: 'o-------o-o-----' };
const groove = (measures) =>
  `?TimeSig=4/4&Div=16&Tempo=80&MetronomeFreq=4&Measures=${measures}` +
  `&H=|${(BAR.H + '|').repeat(measures)}&S=|${(BAR.S + '|').repeat(measures)}` +
  `&K=|${(BAR.K + '|').repeat(measures)}`;

describe('Gap Click', () => {
  let gu;
  beforeEach(async () => {
    await installMidiGlobal();
    gu = await newGrooveUtils();
  });
  const build = (measures, type) =>
    gu.create_MIDIURLFromGrooveData(gu.getGrooveDataFromUrlString(groove(measures)), type);
  it('is off by default: every bar clicks, one pass in the file', () => {
    expect(gu.getMetronomeGapClick()).toBe(false);
    expect(perBar(build(2), 2)).toEqual([
      { clicks: 4, silent: 0, drums: 13 },
      { clicks: 4, silent: 0, drums: 13 },
    ]);
    expect(perBar(build(1), 1)).toEqual([{ clicks: 4, silent: 0, drums: 13 }]);
  });

  it('a downloaded MIDI file leaves the silent clicks out (another player would sound them)', () => {
    gu.setMetronomeGapClick(true);
    expect(perBar(build(2, 'general_MIDI'), 2)).toEqual([
      { clicks: 4, silent: 0, drums: 13 },
      { clicks: 0, silent: 0, drums: 13 },
    ]);
  });

  it('on, a 2-bar groove: bar 1 clicks, bar 2 is silent (the beats still marked), drums unchanged', () => {
    gu.setMetronomeGapClick(true);
    expect(perBar(build(2), 2)).toEqual([
      { clicks: 4, silent: 0, drums: 13 },
      { clicks: 0, silent: 4, drums: 13 },
    ]);
  });

  it('on, a 1-bar groove: the file holds two passes, clicking then silent, so it loops as it is', () => {
    gu.setMetronomeGapClick(true);
    expect(perBar(build(1), 2)).toEqual([
      { clicks: 4, silent: 0, drums: 13 },
      { clicks: 0, silent: 4, drums: 13 },
    ]);
  });

  it('on, a 3-bar groove: two passes, click / silent all the way through', () => {
    gu.setMetronomeGapClick(true);
    expect(perBar(build(3), 6).map((b) => b.clicks)).toEqual([4, 0, 4, 0, 4, 0]);
    expect(perBar(build(3), 6).map((b) => b.drums)).toEqual([13, 13, 13, 13, 13, 13]);
  });

  it('3+1: three bars of click, one silent; a 1-bar groove fills the file with four passes', () => {
    gu.setMetronomeGapClick(true);
    gu.setMetronomeGapClickPattern('3+1');
    expect(perBar(build(1), 4).map((b) => [b.clicks, b.silent])).toEqual([
      [4, 0],
      [4, 0],
      [4, 0],
      [0, 4],
    ]);
    expect(gu.metronomeGapClickPasses(1)).toBe(4);
    expect(gu.metronomeGapClickPasses(2)).toBe(2); // a 2-bar groove: twice through
    expect(gu.metronomeGapClickPasses(4)).toBe(1); // a 4-bar groove: once
  });

  it('2+2: two bars of click, two silent; a 3-bar groove is written four times', () => {
    gu.setMetronomeGapClick(true);
    gu.setMetronomeGapClickPattern('2+2');
    expect(gu.metronomeGapClickPasses(3)).toBe(4);
    expect(perBar(build(3), 12).map((b) => b.clicks)).toEqual([4, 4, 0, 0, 4, 4, 0, 0, 4, 4, 0, 0]);
    expect(perBar(build(3), 12).map((b) => b.drums)).toEqual(Array(12).fill(13));
  });

  it("a pattern that is not one of the menu's is ignored", () => {
    gu.setMetronomeGapClickPattern('3+1');
    gu.setMetronomeGapClickPattern('oops');
    expect(gu.getMetronomeGapClickPattern()).toBe('3+1');
  });

  it('the player knows how many passes the file it plays holds', () => {
    const load = (url) => {
      try {
        gu.loadMIDIFromURL(url);
      } catch {
        // no MIDI.Player in the unit tests: the passes are set before it is needed
      }
      return gu.midiFilePasses;
    };
    gu.setMetronomeGapClick(true);
    expect(load(build(1))).toBe(2);
    expect(load(build(2))).toBe(1);
    expect(load('data:audio/midi;base64,AAAA')).toBe(1); // any other file, e.g. the count-in
    gu.setMetronomeGapClick(false);
    expect(load(build(1))).toBe(1);
  });
});
