// Mike's count: a second click sound, Mike's own voice saying the beat numbers ("1, 2, 3, 4"), with the usual
// click filling in the 1/8 or 1/16 notes between (Mike's picks). Chosen in the gear menu (Click sound), kept on the
// device (localStorage gsClickSound: 'voice' or 'click'), shared by the editor and the embed player.
//
// The numbers are a MIDI.js soundfont of their own, soundfont/count/mike-ogg.js / -mp3.js (built by
// soundfont/NewDrumSamples/build_count.py), loaded only when Mike's count is chosen. It sets MIDI.MikesCount, notes
// 78 to 92 (constant_OUR_MIDI_VOICE_1 on), which are added to the drum kit playing (and to each kit loaded later,
// drumKit.js) and decoded with the "GrooveScribe patch" reloadInstrument. Until they are ready the click plays as
// before: midiFile.js asks useMikesCount() before writing a number.

import { constant_OUR_MIDI_VOICE_1 } from './constants.js';

const KEY = 'gsClickSound';
const INSTRUMENT = 'gunshot';
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const FIRST_NAME =
  NAMES[constant_OUR_MIDI_VOICE_1 % 12] + (Math.floor(constant_OUR_MIDI_VOICE_1 / 12) - 1);

/** @type {Object<string, string>|null} */
let samples = null; // MIDI.MikesCount, once loaded
/** @type {Promise<Object<string, string>|null>|null} */
let loading = null;
let ready = false; // the numbers are in the playing kit and decoded

/** @returns {string} 'voice' (Mike's count) or 'click' */
export function getClickSound() {
  try {
    return window.localStorage.getItem(KEY) === 'voice' ? 'voice' : 'click';
  } catch {
    return 'click';
  }
}

/** Mike's count is chosen and its numbers can be heard (so the MIDI file may use them). */
export function useMikesCount() {
  return ready && getClickSound() === 'voice';
}

/** Mike's numbers can be heard, chosen or not: the count-in always uses them once they are (Mike's choice). */
export function mikesCountLoaded() {
  return ready;
}

/** Put the numbers into a kit's soundfont (drumKit.js, before a kit is swapped in). */
export function addMikesCountTo(soundfont) {
  if (samples && soundfont) Object.assign(soundfont, samples);
}

function playerReady() {
  const MIDI = window.MIDI;
  return Boolean(
    MIDI &&
    MIDI.lang === 'webaudio' &&
    MIDI.WebAudio &&
    MIDI.WebAudio.reloadInstrument &&
    MIDI.Soundfont &&
    MIDI.Soundfont[INSTRUMENT]
  );
}

function loadSamples() {
  if (samples) return Promise.resolve(samples);
  if (loading) return loading;
  const MIDI = window.MIDI;
  const fileType = MIDI.supports && MIDI.supports['audio/ogg'] ? 'ogg' : 'mp3'; // as MIDI.js chooses
  loading = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = MIDI.soundfontUrl + 'count/mike-' + fileType + '.js';
    script.onload = () => {
      samples = MIDI.MikesCount || null;
      script.remove();
      resolve(samples);
    };
    script.onerror = () => {
      script.remove();
      loading = null;
      console.log("could not load Mike's count");
      resolve(null);
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Make the player able to say the numbers, if Mike's count is chosen, or always (anyway: for the count-in, which
 * is always in Mike's voice). No-op until MIDI.js has loaded; called again once it has. Resolves true when the
 * numbers are ready.
 * @param {boolean} [anyway]
 * @returns {Promise<boolean>}
 */
export async function applyMikesCount(anyway) {
  if ((!anyway && getClickSound() !== 'voice') || !playerReady()) return false;
  const MIDI = window.MIDI;
  if (!(await loadSamples())) return false;
  const soundfont = MIDI.Soundfont[INSTRUMENT];
  if (soundfont[FIRST_NAME] !== samples[FIRST_NAME] || !ready) {
    addMikesCountTo(soundfont);
    ready = await new Promise((resolve) => MIDI.WebAudio.reloadInstrument(INSTRUMENT, resolve));
  }
  return ready;
}

/**
 * Choose the click sound ('voice' or 'click'), kept on this device. Resolves when the choice can be heard.
 * @param {string} sound
 * @returns {Promise<boolean>}
 */
export function setClickSound(sound) {
  try {
    window.localStorage.setItem(KEY, sound === 'voice' ? 'voice' : 'click');
  } catch (e) {
    console.debug('click sound: not kept', e);
  }
  return sound === 'voice' ? applyMikesCount() : Promise.resolve(true);
}
