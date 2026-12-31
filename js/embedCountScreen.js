// The lesson player's full-screen count: a button in the corner of its bar, after the g logo (Mike's pick: where a
// video's is), gives a student the editor's count (countScreen.js) with the lesson's groove. It fills the screen over
// the lesson page, and closing it gives the page back, the groove still playing.

import { createCountScreen } from './countScreen.js';
import { isChromeOnIOS } from './countOnPage.js';
import { isTripletDivision } from './musicMath.js';

/** @type {ReturnType<typeof createCountScreen> | null} */
var countScreen = null; // one for the page, made when it is first opened

// four corners: thin lines, like the gear and the metronome
var ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/></svg>';

// On the page itself, always: an iPhone, which has no full-screen mode, lets the count fill the page. In a frame only
// with the page's permission (<iframe allow="fullscreen">): without it the count would fill no more than the frame.
function canFillTheScreen() {
  if (window.self === window.top) return true;
  return Boolean(document.fullscreenEnabled) && !isChromeOnIOS();
}

/**
 * Adds the button to a player's bar.
 * @param {any} myGrooveUtils the player's GrooveUtils
 * @param {any} GrooveData the groove being played (its metronomeFrequency is changed here)
 */
export function addCountScreenButton(myGrooveUtils, GrooveData) {
  var idx = myGrooveUtils.grooveUtilsUniqueIndex;
  var logo = document.getElementById('midiGSLogo' + idx);
  if (!logo || !canFillTheScreen()) return;

  /** @type {import('./countScreen.js').CountPlayer} */
  var player = {
    myGrooveUtils,
    get class_metronome_frequency() {
      return GrooveData.metronomeFrequency;
    },
    setMetronomeFrequency: function (frequency) {
      if (frequency > 0) myGrooveUtils.metronomeFrequencyWhenOn = frequency;
      GrooveData.metronomeFrequency = frequency;
      myGrooveUtils.setMetronomeFrequencyDisplay(frequency);
      myGrooveUtils.midiNoteHasChanged();
    },
    // through the gear menu's own slider, so the two agree
    setMetronomeVolume: function (percent) {
      var slider = /** @type {HTMLInputElement} */ (
        document.getElementById(`metronomeVolume${idx}`)
      );
      slider.value = String(percent);
      slider.dispatchEvent(new Event('input'));
    },
    countScreenState: function () {
      return {
        beatsPerBar: Number(GrooveData.numBeats),
        noteValue: Number(GrooveData.noteValue),
        barsInPass: Math.max(1, Number(GrooveData.numberOfMeasures)),
        inTriplets: isTripletDivision(GrooveData.timeDivision),
      };
    },
  };

  var button = document.createElement('span');
  button.className = 'midiCountScreen';
  button.id = 'midiCountScreen' + idx;
  button.title = 'Full-screen count';
  button.setAttribute('role', 'button');
  button.setAttribute('aria-label', 'Full-screen count');
  button.innerHTML = ICON;
  button.addEventListener('click', function () {
    countScreen = countScreen || createCountScreen();
    countScreen.open(player);
  });
  logo.insertAdjacentElement('afterend', button);

  var callbacks = myGrooveUtils.midiEventCallbacks;
  var notePlaying = callbacks.notePlaying;
  callbacks.notePlaying = function (root, noteType, percent) {
    if (countScreen) countScreen.notePlaying(player, noteType, percent);
    notePlaying(root, noteType, percent);
  };
}
