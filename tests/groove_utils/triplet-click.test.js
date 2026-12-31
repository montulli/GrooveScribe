import { describe, it, expect, beforeEach } from 'vitest';
import { newGrooveUtils, installMidiGlobal } from '../helpers/legacyLoader.js';
import {
  constant_OUR_MIDI_METRONOME_1,
  constant_OUR_MIDI_METRONOME_NORMAL,
  constant_OUR_MIDI_VOICE_1,
} from '../../js/constants.js';

// The click on 1/8-note triplets ("Trip", MetronomeFreq=12; Mike's request): three clicks a beat, the two between the
// beats quieter, in triplet grooves only. In one, the 1/8 click falls on the "&", between the second triplet and the
// third, and the 1/16 click is on every 1/16-note triplet. These tests decode the MIDI (128 ticks per quarter note).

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
// every note-on in the file, from its first: { tick, note, velocity }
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
        out.push({ tick: abs, note: bytes[pos.at], velocity: bytes[pos.at + 1] });
      pos.at += DATA_BYTES[status & 0xf0];
    }
  }
  return out.map((n) => ({ ...n, tick: n.tick - out[0].tick }));
}

const ONE = constant_OUR_MIDI_METRONOME_1;
const CLICK = constant_OUR_MIDI_METRONOME_NORMAL;
const TRIPLETS = [0, 43, 85]; // a beat's three places, as the notes themselves have them

describe('the click on 1/8-note triplets (Trip)', () => {
  let gu;
  beforeEach(async () => {
    await installMidiGlobal();
    gu = await newGrooveUtils();
  });
  const read = (query) => gu.getGrooveDataFromUrlString(query);
  const clicks = (query) =>
    noteOns(gu.create_MIDIURLFromGrooveData(read(query), 'Custom')).filter(
      (n) => n.note === ONE || n.note === CLICK || n.note >= constant_OUR_MIDI_VOICE_1
    );
  const triplets = (freq, more = '') =>
    `?TimeSig=4/4&Div=12&Measures=1&H=|xxxxxxxxxxxx|&S=|---O-----O--|&K=|o-----o-----|&MetronomeFreq=${freq}${more}`;
  const beats = (count, places) =>
    Array.from({ length: count }, (_, beat) => places.map((t) => beat * 128 + t)).flat();

  it('clicks three times a beat, exactly on the triplets', () => {
    expect(clicks(triplets(12)).map((n) => n.tick)).toEqual(beats(4, TRIPLETS));
  });

  it('has its own sound on the 1, and the two between the beats are quieter', () => {
    const all = clicks(triplets(12));
    expect(all.map((n) => n.note)).toEqual([ONE, ...Array(11).fill(CLICK)]);
    const loud = all.filter((n, i) => i % 3 === 0).map((n) => n.velocity);
    const quiet = all.filter((n, i) => i % 3 !== 0).map((n) => n.velocity);
    expect(new Set(loud).size).toBe(1);
    expect(Math.max(...quiet)).toBeLessThan(loud[0] / 2);
  });

  it('leaves the 1/8 and 1/16 clicks as they were', () => {
    expect(clicks(triplets(8)).map((n) => n.tick)).toEqual(beats(4, [0, 64]));
    expect(clicks(triplets(16)).map((n) => n.tick)).toEqual(beats(4, [0, 21, 43, 64, 85, 107]));
  });

  it('is on the same places in 1/16-note triplets, and in every time signature with triplets', () => {
    const notes = (n) => `&H=|${'x'.repeat(n)}|`;
    expect(
      clicks('?TimeSig=4/4&Div=24&Measures=1&MetronomeFreq=12' + notes(24)).map((n) => n.tick)
    ).toEqual(beats(4, TRIPLETS));
    for (const top of [2, 3, 5, 7])
      expect(
        clicks(`?TimeSig=${top}/4&Div=12&Measures=1&MetronomeFreq=12` + notes(top * 3)).map(
          (n) => n.tick
        )
      ).toEqual(beats(top, TRIPLETS));
  });

  it("goes with Mike's count: his number on the beat, the click on the other two", () => {
    gu.useMikesCount = () => true;
    const V = (n) => constant_OUR_MIDI_VOICE_1 + n - 1;
    expect(clicks(triplets(12)).map((n) => n.note)).toEqual(
      [1, 2, 3, 4].flatMap((n) => [V(n), CLICK, CLICK])
    );
  });

  it('is kept in the link of a triplet groove', () => {
    const data = read(triplets(12));
    expect(data.metronomeFrequency).toBe(12);
    expect(gu.getUrlStringFromGrooveData(data)).toContain('&MetronomeFreq=12');
  });

  it('is the 1/8 click in a link to a groove that is not in triplets', () => {
    const freq = (query) => read(query + '&MetronomeFreq=12').metronomeFrequency;
    expect(freq('?TimeSig=4/4&Div=16&Measures=1&H=|x-x-x-x-x-x-x-x-|')).toBe(8);
    expect(freq('?TimeSig=4/4&Div=20&Measures=1&H=|xxxxxxxxxxxxxxxxxxxx|')).toBe(8);
    expect(freq('?TimeSig=4/4&Div=Custom&SubDiv=3333&Measures=1')).toBe(8);
  });
});
