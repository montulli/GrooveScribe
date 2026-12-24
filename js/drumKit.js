// Drum kit switching: which set of drum sounds the MIDI player uses (Standard, Jazz, Rock or Pad: Mike's
// practice pad in place of the snare, with the Standard kit's other sounds).
//
// Each kit is a MIDI.js soundfont file with the same note layout as soundfont/gunshot-*.js (see
// soundfont/kits/README.md): the "standard" kit is the one MIDI.js loads at start-up; the others are
// soundfont/kits/<kit>-ogg.js / -mp3.js, fetched the first time they are chosen and kept for reuse.
// The sounds are swapped in place with the "GrooveScribe patch" reloadInstrument in the vendored
// MIDI.js/js/MIDI/Plugin.js, so switching kits needs no reload and keeps the same audio context.
//
// The kit can be chosen before the player has started (from a link's &Kit=, or a click before the
// first Play): it is remembered and applied once MIDI.js is ready (applyDrumKit, from
// GrooveUtils.oneTimeInitializeMidi). Only the Web Audio player supports kits; with the old <audio>
// fallback the standard sounds keep playing.

import { constant_DRUM_KITS, constant_DEFAULT_DRUM_KIT } from './constants.js';
import { addMikesCountTo } from './mikesCount.js';

const INSTRUMENT = 'gunshot'; // the MIDI.js instrument name GrooveScribe's drum soundfont uses

let chosenKit = constant_DEFAULT_DRUM_KIT; // what the user asked for
let loadedKit = constant_DEFAULT_DRUM_KIT; // what the player is playing
let request = 0; // the latest switch wins if several are in flight
let swapping = false; // a kit is being decoded and put in; one chosen meanwhile goes in after it
const soundfonts = {}; // kit name -> its MIDI.Soundfont object, once loaded
const loading = {}; // kit name -> its download in flight, so two choices of one kit share it
let installed = null; // the soundfont MIDI.Soundfont.gunshot should hold: the kit the player is set to

export function getDrumKit() {
  return chosenKit;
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

// Run a kit's soundfont script; it assigns MIDI.Soundfont.gunshot, which we take and put back.
function loadSoundfont(kit) {
  if (soundfonts[kit]) return Promise.resolve(soundfonts[kit]);
  if (loading[kit]) return loading[kit];
  const MIDI = window.MIDI;
  const fileType = MIDI.supports && MIDI.supports['audio/ogg'] ? 'ogg' : 'mp3'; // as MIDI.js chooses
  const current = MIDI.Soundfont[INSTRUMENT];
  loading[kit] = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = MIDI.soundfontUrl + 'kits/' + kit + '-' + fileType + '.js';
    script.onload = () => {
      soundfonts[kit] = MIDI.Soundfont[INSTRUMENT];
      // put back the kit the player is set to now (another kit may have been put in while this one downloaded)
      MIDI.Soundfont[INSTRUMENT] = installed || current;
      delete loading[kit];
      script.remove();
      resolve(soundfonts[kit]);
    };
    script.onerror = () => {
      delete loading[kit];
      script.remove();
      reject(new Error('could not load the ' + kit + ' drum kit'));
    };
    document.head.appendChild(script);
  });
  return loading[kit];
}

// Make the player use the chosen kit (no-op until MIDI.js has loaded). Resolves to the kit now playing.
export async function applyDrumKit() {
  if (!playerReady()) return loadedKit;
  if (chosenKit === loadedKit) {
    request++; // back to the kit playing: a kit still downloading must not be put in when it arrives
    return loadedKit;
  }
  const MIDI = window.MIDI;
  const thisRequest = ++request;
  const kit = chosenKit;
  if (!soundfonts[constant_DEFAULT_DRUM_KIT])
    soundfonts[constant_DEFAULT_DRUM_KIT] = MIDI.Soundfont[INSTRUMENT];
  if (!installed) installed = MIDI.Soundfont[INSTRUMENT];
  try {
    const soundfont = await loadSoundfont(kit);
    if (thisRequest !== request || swapping) return loadedKit; // a newer choice took over, or waits its turn
    addMikesCountTo(soundfont); // Mike's count, if it is chosen, comes along to the new kit
    MIDI.Soundfont[INSTRUMENT] = soundfont;
    installed = soundfont;
    swapping = true;
    const ok = await new Promise((resolve) => MIDI.WebAudio.reloadInstrument(INSTRUMENT, resolve));
    swapping = false;
    if (ok) loadedKit = kit;
  } catch (error) {
    swapping = false;
    console.log(error.message);
  }
  // another kit was chosen while this one was put in (even the one that was playing before it)
  if (chosenKit !== kit && chosenKit !== loadedKit) return applyDrumKit();
  return loadedKit;
}

// Choose a kit (unknown names mean the standard kit). Returns the chosen kit name.
export function setDrumKit(kit) {
  chosenKit = constant_DRUM_KITS.includes(kit) ? kit : constant_DEFAULT_DRUM_KIT;
  applyDrumKit();
  return chosenKit;
}
