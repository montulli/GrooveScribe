import { describe, it, expect, beforeEach } from 'vitest';
import { newGrooveUtils, installMidiGlobal } from '../helpers/legacyLoader.js';
import { constant_OUR_MIDI_KICK_NORMAL } from '../../js/constants.js';

// Each bar of a multi-bar groove used to start one MIDI tick early. The MIDI is written one bar per call
// of MIDI_from_HH_Snare_Kick_Arrays, and every call ended its bar one tick short (the tick that pays for
// the blank note at the very start of the track), so bar lines drifted a tick (~2 ms at 240 BPM) per bar.
// These tests decode the generated MIDI and check every bar line: 128 ticks per quarter note, 512 per
// 4/4 bar.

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

// the single track's note-ons ({ tick, note }) and the tick of its end-of-track event
function readMidi(midiUrl) {
  const bytes = Uint8Array.from(atob(midiUrl.split(',')[1]), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const start = 14 + 8; // after MThd and the MTrk header
  const end = start + view.getUint32(14 + 4);
  const pos = { at: start };
  const notes = [];
  let abs = 0;
  let status = 0;
  let endTick = -1;
  while (pos.at < end) {
    abs += readVarLen(bytes, pos);
    if (bytes[pos.at] & 0x80) status = bytes[pos.at++];
    if (status === 0xff) {
      const type = bytes[pos.at++];
      const length = readVarLen(bytes, pos); // read before adding: += would use the old pos.at
      pos.at += length;
      if (type === 0x2f) endTick = abs;
      continue;
    }
    if ((status & 0xf0) === 0x90 && bytes[pos.at + 1] > 0)
      notes.push({ tick: abs, note: bytes[pos.at] });
    pos.at += DATA_BYTES[status & 0xf0];
  }
  return { notes, endTick };
}

// a groove with a kick on beat 1 of every bar only, and no metronome
function kickOnOneGroove(div, measures) {
  const bar = 'o' + '-'.repeat(div - 1);
  const rest = '-'.repeat(div);
  return (
    `?TimeSig=4/4&Div=${div}&Tempo=240&Measures=${measures}` +
    `&H=|${(rest + '|').repeat(measures)}&S=|${(rest + '|').repeat(measures)}` +
    `&K=|${(bar + '|').repeat(measures)}`
  );
}

describe('MIDI bar lines', () => {
  let gu;

  beforeEach(async () => {
    await installMidiGlobal();
    gu = await newGrooveUtils();
  });

  function midiFor(qs) {
    return gu.create_MIDIURLFromGrooveData(gu.getGrooveDataFromUrlString(qs), 0);
  }

  const DIVISIONS = [
    [16, 'straight 1/16'],
    [12, 'triplet 1/8'],
    [24, 'triplet 1/16'],
    [20, 'quintuplet'],
    [28, 'septuplet'],
  ];

  for (const [div, name] of DIVISIONS) {
    it(`${name} (Div=${div}): every bar of a 4-bar groove starts exactly 512 ticks after the last`, () => {
      const { notes, endTick } = readMidi(midiFor(kickOnOneGroove(div, 4)));
      const barLines = notes
        .filter((n) => n.note === constant_OUR_MIDI_KICK_NORMAL)
        .map((n) => n.tick);
      expect(barLines).toHaveLength(4);
      expect(barLines.slice(1).map((t, i) => t - barLines[i])).toEqual([512, 512, 512]);
      // and across the loop: the file ends one tick short of the last bar's 512, which the blank note
      // at the start of the next pass makes up
      expect(endTick + barLines[0] - barLines[3]).toBe(512);
    });
  }

  it('a 1-bar groove is unchanged: its note one tick in, the file 512 ticks long', () => {
    const { notes, endTick } = readMidi(midiFor(kickOnOneGroove(16, 1)));
    expect(notes.map((n) => n.tick)).toEqual([1]);
    expect(endTick).toBe(512);
  });
});
