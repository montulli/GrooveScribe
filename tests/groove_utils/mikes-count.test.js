import { describe, it, expect, beforeEach } from 'vitest';
import { newGrooveUtils, installMidiGlobal } from '../helpers/legacyLoader.js';
import {
  constant_OUR_MIDI_METRONOME_1,
  constant_OUR_MIDI_METRONOME_NORMAL,
  constant_OUR_MIDI_VOICE_1,
} from '../../js/constants.js';

// Mike's count (js/mikesCount.js): Mike's voice says the beat number in place of the click on each beat, and the click
// fills in the 1/8 or 1/16 notes between (Mike's picks). These tests decode the MIDI and list the click notes in order.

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
  const out = [];
  for (let p = 14; p < bytes.length; p += 8 + view.getUint32(p + 4)) {
    const pos = { at: p + 8 };
    const end = p + 8 + view.getUint32(p + 4);
    let status = 0;
    while (pos.at < end) {
      readVarLen(bytes, pos);
      if (bytes[pos.at] & 0x80) status = bytes[pos.at++];
      if (status === 0xff) {
        pos.at++;
        pos.at += readVarLen(bytes, pos);
        continue;
      }
      if ((status & 0xf0) === 0x90 && bytes[pos.at + 1] > 0) out.push(bytes[pos.at]);
      pos.at += DATA_BYTES[status & 0xf0];
    }
  }
  return out;
}
const V = (n) => constant_OUR_MIDI_VOICE_1 + n - 1; // the voice note saying n
const C1 = constant_OUR_MIDI_METRONOME_1;
const C = constant_OUR_MIDI_METRONOME_NORMAL;
const clicks = (url) =>
  noteOns(url).filter((n) => n === C1 || n === C || (n >= V(1) && n <= V(15)));

describe("Mike's count", () => {
  let gu;
  let voice;
  beforeEach(async () => {
    await installMidiGlobal();
    gu = await newGrooveUtils();
    voice = true;
    gu.useMikesCount = () => voice;
  });
  const midi = (query, type = 'Custom') =>
    gu.create_MIDIURLFromGrooveData(gu.getGrooveDataFromUrlString(query), type);

  it('says the beat numbers in place of the click on the beats', () => {
    const url = midi('?TimeSig=4/4&Div=16&Measures=1&H=|x-x-x-x-x-x-x-x-|&MetronomeFreq=4');
    expect(clicks(url)).toEqual([V(1), V(2), V(3), V(4)]);
  });

  it('the click fills in the 1/16 notes between the numbers', () => {
    const url = midi('?TimeSig=4/4&Div=16&Measures=1&H=|x-x-x-x-x-x-x-x-|&MetronomeFreq=16');
    expect(clicks(url)).toEqual([V(1), C, C, C, V(2), C, C, C, V(3), C, C, C, V(4), C, C, C]);
  });

  it('counts as far as the time signature goes (7/4: 1 to 7)', () => {
    const url = midi('?TimeSig=7/4&Div=8&Measures=1&H=|x-x-x-x-x-x-x-|&MetronomeFreq=4');
    expect(clicks(url)).toEqual([1, 2, 3, 4, 5, 6, 7].map(V));
  });

  it('is the usual click when it is not chosen (or its numbers are not loaded yet)', () => {
    voice = false;
    const url = midi('?TimeSig=4/4&Div=16&Measures=1&H=|x-x-x-x-x-x-x-x-|&MetronomeFreq=4');
    expect(clicks(url)).toEqual([C1, C, C, C]);
  });

  it('a downloaded MIDI file keeps the usual click (notes 78 on are other drums elsewhere)', () => {
    const url = midi(
      '?TimeSig=4/4&Div=16&Measures=1&H=|x-x-x-x-x-x-x-x-|&MetronomeFreq=4',
      'general_MIDI'
    );
    expect(noteOns(url).some((n) => n >= V(1) && n <= V(15))).toBe(false);
  });

  it('the count in is always in his voice once his numbers are loaded, chosen or not (Mike)', () => {
    voice = false; // the click on the beats
    gu.mikesCountLoaded = () => true;
    expect(clicks(gu.MIDI_build_midi_url_count_in_track(4, 4))).toEqual([V(1), V(2), V(3), V(4)]);
    expect(clicks(gu.MIDI_build_midi_url_count_in_track(7, 8))).toEqual(
      [1, 2, 3, 4, 5, 6, 7].map(V)
    );
  });

  it('the count in clicks until his numbers are loaded', () => {
    gu.mikesCountLoaded = () => false;
    expect(clicks(gu.MIDI_build_midi_url_count_in_track(4, 4))).toEqual([C1, C, C, C]);
  });
});
