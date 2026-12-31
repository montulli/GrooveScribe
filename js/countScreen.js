// The full-screen count (the editor's, and a lesson page's players'): the beat being played as one giant number, a dot per beat
// under it, and the tempo controls (TAP, -, BPM, +, play / stop) along the bottom. It plays
// the groove with the click, as the editor does: opening it turns the metronome on at 1/4
// notes if it was off (and closing it turns it back off). The beat comes from the player's
// note events (GrooveWriter.countScreenNotePlaying), so it follows the time signature,
// permutation sections, Gap Click passes and the output latency the highlights already allow for.
// A page has one, for whichever of its players opens it. Markup is built here; styling is in count.css.

import { constant_TEMPO_MAX, constant_TEMPO_MIN, constant_TRIPLET_CLICK } from './constants.js';
import { createCountOnPage, isChromeOnIOS } from './countOnPage.js';
import { createTempoPad, tempoPadHTML } from './tempoPad.js';

// a pause this long starts a new tap tempo: the slowest beats are 6 seconds apart, so a little over that
const TAP_RESET_MS = (60000 / constant_TEMPO_MIN) * 1.1;
const TAP_NEW_TEMPO = 1.8; // and so does a tap this many times later, or sooner, than the taps before it were apart
const TAPS_AVERAGED = 4; // the last few taps set the tempo
const PAGE_BACK_MS = 1000; // leaving full screen gives the window its size back within this
const OPENING_MS = 400; // the second tap of a double tap on the button that opens the count is not for the count

/**
 * The beat (1, 2, ...) being played, from the place within one pass of the groove.
 * @param {number} percent 0 to 1 through one pass of the groove
 * @param {number} barsInPass bars in one pass (measures, or permutation sections)
 * @param {number} beatsPerBar the time signature's top number
 * @returns {number}
 */
export function beatAtPercent(percent, barsInPass, beatsPerBar) {
  var bars = Math.max(1, barsInPass) * Math.max(0, percent);
  var inBar = bars - Math.floor(bars + 1e-9);
  var beat = Math.floor(inBar * beatsPerBar + 1e-6) + 1;
  return Math.min(Math.max(beat, 1), beatsPerBar);
}

/**
 * The taps that count, with a new one. After a long pause they start again; so they do when the new tap is far later than
 * the ones before it were apart (a pause, then a new tempo), or far sooner (a faster tempo, from the last tap on).
 * @param {number[]} tapTimes times of the taps in ms, oldest first
 * @param {number} now
 * @returns {number[]}
 */
export function addTap(tapTimes, now) {
  if (!tapTimes.length) return [now];
  var last = tapTimes[tapTimes.length - 1];
  var gap = now - last;
  if (gap > TAP_RESET_MS) return [now];
  if (tapTimes.length > 1) {
    var before = last - tapTimes[tapTimes.length - 2];
    if (gap > before * TAP_NEW_TEMPO) return [now];
    if (gap * TAP_NEW_TEMPO < before) return [last, now];
  }
  return tapTimes.concat(now);
}

/**
 * The tempo the taps give: the average of the last few gaps between them, kept to the
 * BPM slider's range. 0 until there are two taps.
 * @param {number[]} tapTimes times of the taps in ms, oldest first
 * @returns {number}
 */
export function tapTempo(tapTimes) {
  var taps = tapTimes.slice(-(TAPS_AVERAGED + 1));
  if (taps.length < 2) return 0;
  var average = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
  if (average <= 0 || Number.isNaN(average)) return 0;
  return Math.min(constant_TEMPO_MAX, Math.max(constant_TEMPO_MIN, Math.round(60000 / average)));
}

function countScreenHTML() {
  return (
    '<div class="countTop">' +
    '<span class="countInfo" id="countScreenInfo"></span>' +
    '<div class="countRate" id="countScreenRate" role="group" aria-label="Metronome click">' +
    '<button type="button" data-rate="4" title="Click on every 1/4 note">1/4</button>' +
    '<button type="button" data-rate="8" title="Click on every 1/8 note">1/8</button>' +
    '<button type="button" data-rate="' +
    constant_TRIPLET_CLICK +
    '" title="Click on every 1/8-note triplet" hidden>Trip</button>' +
    '<button type="button" data-rate="16" title="Click on every 1/16 note">1/16</button>' +
    '</div>' +
    '<button type="button" class="countRound countClose" id="countScreenClose" title="Close (Esc)" aria-label="Close the full-screen count"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M7 7 17 17M17 7 7 17"/></svg></button>' +
    '</div>' +
    '<div class="countMiddle">' +
    '<div class="countTap" id="countScreenTapToPlay"></div>' + // a tap in the middle starts and stops
    '<div class="countNumber"><div class="countBeat" id="countScreenBeat">1</div></div>' +
    '<div class="countDots" id="countScreenDots"></div>' +
    '</div>' +
    // the click's volume, apart from the drums (the metronome Options' Click volume slider follows it)
    '<div class="countVolume" title="Click volume, apart from the drums">' +
    '<span class="countVolumeName"><i class="fa fa-volume-up" aria-hidden="true"></i><span class="countVolumeLabel">CLICK</span></span>' +
    '<input type="range" id="countScreenVolume" min="5" max="200" step="5" aria-label="Click volume">' +
    '<output id="countScreenVolumeOutput" for="countScreenVolume"></output>' +
    '</div>' +
    '<div class="countBehindPad"></div>' + // under the tempo's number pad, for a tap beside it
    '<div class="countControls">' +
    '<button type="button" class="countPill" id="countScreenTap" title="Tap the beat to set the tempo">TAP</button>' +
    '<button type="button" class="countRound" id="countScreenSlower" title="1 BPM slower (down arrow)" aria-label="Slower">&minus;</button>' +
    '<button type="button" class="countBpm" id="countScreenTempo" title="Type the tempo"><b id="countScreenBpm"></b><span>BPM</span></button>' +
    '<button type="button" class="countRound" id="countScreenFaster" title="1 BPM faster (up arrow)" aria-label="Faster">+</button>' +
    '<button type="button" class="countPlay" id="countScreenPlay" title="Play / stop (space)" aria-label="Play or stop"><i></i></button>' +
    tempoPadHTML() +
    '</div>'
  );
}

/**
 * A player the count can play: the editor (GrooveWriter), or one on a lesson page (embedCountScreen.js).
 * @typedef {object} CountPlayer
 * @property {any} myGrooveUtils
 * @property {number} class_metronome_frequency the click: 0 (off), 4, 8 or 16 (12: 1/8-note triplets)
 * @property {(frequency: number) => void} setMetronomeFrequency
 * @property {(percent: any) => void} setMetronomeVolume
 * @property {() => {beatsPerBar: number, noteValue: number, barsInPass: number, inTriplets: boolean}} countScreenState
 */

/**
 * Builds the editor's full-screen count. Call once, after the editor's player has been built.
 * @param {any} writer the GrooveWriter
 */
export function initCountScreen(writer) {
  var count = createCountScreen();
  writer.openCountScreen = function () {
    count.open(writer);
  };
  writer.closeCountScreen = count.close;
  writer.countScreenNotePlaying = function (noteType, percent) {
    count.notePlaying(writer, noteType, percent);
  };
}

/**
 * Builds the full-screen count, to be opened for a player.
 */
export function createCountScreen() {
  /** @type {CountPlayer} */
  var writer = null; // the player it was last opened for
  var gu = null; // and its GrooveUtils
  var screen = document.createElement('div');
  screen.id = 'countScreen';
  screen.className = 'countScreen';
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-label', 'Full-screen count');
  screen.innerHTML = countScreenHTML();
  document.body.appendChild(screen);

  var beatEl = document.getElementById('countScreenBeat');
  var dotsEl = document.getElementById('countScreenDots');
  var bpmEl = document.getElementById('countScreenBpm');
  var infoEl = document.getElementById('countScreenInfo');
  var playButton = document.getElementById('countScreenPlay');
  var playIcon = null; // the player's own, which says whether it is playing

  var isOpen = false;
  var openedAt = 0;
  var scrollBefore = 0; // the page's place, which it goes back to
  var turnedMetronomeOn = false;
  var beatsPerBar = 4;
  var currentBeat = 0;
  var tapTimes = [];
  var wakeLock = null;
  var onPage = createCountOnPage(screen); // Chrome on an iPad's own way into full screen

  function showTempo() {
    bpmEl.textContent = tempoPad.text(); // the tempo, or the one being typed
  }
  function setTempo(tempo) {
    gu.setTempo(Math.min(constant_TEMPO_MAX, Math.max(constant_TEMPO_MIN, Math.round(tempo))));
    showTempo();
  }
  var tempoPad = createTempoPad(screen, {
    getTempo: function () {
      return gu.getTempo();
    },
    setTempo,
    showTempo,
  });
  function showPlaying() {
    var playing = Boolean(playIcon) && /\bPlaying\b/.test(playIcon.className);
    playButton.classList.toggle('playing', playing);
  }
  var playIconObserver = new MutationObserver(showPlaying);
  function buildDots() {
    var html = '';
    for (var i = 1; i <= beatsPerBar; i++) html += '<i data-beat="' + i + '"></i>';
    dotsEl.innerHTML = html;
    dotsEl.style.setProperty('--beats', String(beatsPerBar));
  }
  function showBeat(beat) {
    currentBeat = beat;
    beatEl.textContent = String(beat || 1);
    beatEl.classList.toggle('idle', !beat);
    beatEl.classList.toggle('twoDigits', beatsPerBar > 9);
    dotsEl.querySelectorAll('i').forEach(function (dot) {
      var dotBeat = Number(dot.getAttribute('data-beat'));
      dot.classList.toggle('on', dotBeat === beat);
      dot.classList.toggle('one', dotBeat === 1);
    });
    if (beat) {
      // restart the pulse
      beatEl.classList.remove('pulse');
      beatEl.getBoundingClientRect(); // a reflow, so the animation starts over
      beatEl.classList.add('pulse');
    }
  }
  function showRate() {
    document.querySelectorAll('#countScreenRate button').forEach(function (button) {
      var on = Number(button.getAttribute('data-rate')) === writer.class_metronome_frequency;
      button.classList.toggle('selected', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  var volumeInput = /** @type {HTMLInputElement} */ (document.getElementById('countScreenVolume'));
  var volumeOutput = document.getElementById('countScreenVolumeOutput');
  function showVolume() {
    var volume = gu.getMetronomeVolume();
    volumeInput.value = String(volume);
    volumeOutput.textContent = volume + '%';
  }
  function showInfo() {
    var state = writer.countScreenState();
    infoEl.textContent = state.beatsPerBar + '/' + state.noteValue;
    if (gu.getMetronomeGapClick && gu.getMetronomeGapClick()) {
      var gap = document.createElement('span'); // its own element: a phone held upright has no room for it
      gap.className = 'countGap';
      gap.textContent = ' \u00b7 gap click ' + gu.getMetronomeGapClickPattern().replace('+', ' + ');
      infoEl.appendChild(gap);
    }
  }

  // a note the player has just played (after the output latency, as the highlights are)
  function notePlaying(player, noteType, percent) {
    if (!isOpen || player !== writer) return;
    if (noteType === 'clear' || percent < 0) {
      showBeat(0);
      return;
    }
    if (noteType === 'complete') return;
    var state = writer.countScreenState();
    var beat = beatAtPercent(percent, state.barsInPass, state.beatsPerBar);
    if (beat !== currentBeat) {
      showBeat(beat);
      showTempo(); // Auto Speed Up can change it
    }
  }

  function requestWakeLock() {
    var nav = /** @type {any} */ (navigator);
    if (!nav.wakeLock) return;
    nav.wakeLock.request('screen').then(
      function (lock) {
        wakeLock = lock;
        // the browser lets go of it when the page is hidden (another app, the lock screen): ask again on return
        lock.addEventListener('release', function () {
          if (wakeLock === lock) wakeLock = null;
        });
      },
      function () {}
    );
  }

  /** @param {CountPlayer} player */
  function open(player) {
    if (isOpen) return;
    isOpen = true;
    writer = player;
    gu = player.myGrooveUtils;
    playIcon = document.getElementById('midiPlayImage' + gu.grooveUtilsUniqueIndex);
    if (playIcon) {
      playIconObserver.observe(playIcon, { attributes: true, attributeFilter: ['class'] });
    }
    openedAt = performance.now();
    scrollBefore = window.scrollY;
    var state = writer.countScreenState();
    beatsPerBar = state.beatsPerBar;
    // the click on triplets, in a triplet groove: a fourth choice, all of them a little slimmer where room is short
    var rate = document.getElementById('countScreenRate');
    rate.classList.toggle('withTriplets', state.inTriplets);
    /** @type {HTMLElement} */ (
      rate.querySelector('[data-rate="' + constant_TRIPLET_CLICK + '"]')
    ).hidden = !state.inTriplets;
    turnedMetronomeOn = false;
    if (writer.class_metronome_frequency <= 0 || !writer.class_metronome_frequency) {
      writer.setMetronomeFrequency(4);
      turnedMetronomeOn = true;
    }
    buildDots();
    showBeat(0);
    showTempo();
    showInfo();
    showRate();
    showVolume();
    showPlaying();
    tapTimes = [];
    screen.classList.add('open');
    document.documentElement.classList.add('countScreenOpen');
    if (isChromeOnIOS()) {
      if (onPage.canOpen()) onPage.open();
    } else if (screen.requestFullscreen && !document.fullscreenElement) {
      screen.requestFullscreen().catch(function () {});
    }
    requestWakeLock();
  }

  function putPageBack() {
    if (window.scrollY !== scrollBefore) window.scrollTo(0, scrollBefore);
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    playIconObserver.disconnect();
    tempoPad.close();
    screen.classList.remove('open');
    document.documentElement.classList.remove('countScreenOpen');
    if (onPage.isOpen()) {
      onPage.close();
    } else {
      // now, and once the window has its own size back: near its end, a page slides up as the window grows
      putPageBack();
      window.addEventListener('resize', putPageBack);
      setTimeout(function () {
        window.removeEventListener('resize', putPageBack);
      }, PAGE_BACK_MS);
      if (document.fullscreenElement === screen && document.exitFullscreen) {
        document.exitFullscreen().catch(function () {});
      }
    }
    if (turnedMetronomeOn) writer.setMetronomeFrequency(0); // it was off before the count opened
    turnedMetronomeOn = false;
    if (wakeLock) {
      wakeLock.release().catch(function () {});
      wakeLock = null;
    }
  }

  document.getElementById('countScreenClose').addEventListener('click', close);
  // the click: 1/4, 1/8 or 1/16 notes, or 1/8-note triplets (the top bar's buttons follow it)
  document.getElementById('countScreenRate').addEventListener('click', function (event) {
    var button = /** @type {HTMLElement} */ (event.target).closest('button');
    if (!button) return;
    writer.setMetronomeFrequency(Number(button.getAttribute('data-rate')));
    showRate();
  });
  volumeInput.addEventListener('input', function () {
    writer.setMetronomeVolume(volumeInput.value);
    var optionsSlider = /** @type {HTMLInputElement} */ (
      document.getElementById('metronomeVolumeSlider')
    );
    if (optionsSlider) optionsSlider.value = String(gu.getMetronomeVolume());
    showVolume();
  });
  document.getElementById('countScreenSlower').addEventListener('click', function () {
    setTempo(gu.getTempo() - 1);
  });
  document.getElementById('countScreenFaster').addEventListener('click', function () {
    setTempo(gu.getTempo() + 1);
  });
  document.getElementById('countScreenTap').addEventListener('click', function () {
    var now = performance.now();
    tapTimes = addTap(tapTimes, now);
    var tempo = tapTempo(tapTimes);
    if (tempo) setTempo(tempo);
  });
  playButton.addEventListener('click', function () {
    gu.startOrStopMIDI_playback();
  });
  // a tap in the middle of the screen, on the number or beside it, does the same: easy to hit from behind the kit
  document.getElementById('countScreenTapToPlay').addEventListener('click', function () {
    if (performance.now() - openedAt > OPENING_MS) gu.startOrStopMIDI_playback();
  });
  // leaving full screen (Esc there, or the browser's own control) closes the count too
  document.addEventListener('fullscreenchange', function () {
    if (isOpen && !document.fullscreenElement) close();
  });
  document.addEventListener('visibilitychange', function () {
    if (isOpen && document.visibilityState === 'visible' && !wakeLock) requestWakeLock();
  });
  document.addEventListener(
    'keydown',
    function (event) {
      if (!isOpen) return;
      if (tempoPad.answerKey(event)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.target === volumeInput && event.key !== 'Escape') return; // the arrows move the slider
      if (event.key === 'Escape') {
        close();
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
        setTempo(gu.getTempo() + 1);
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
        setTempo(gu.getTempo() - 1);
      } else {
        return; // space and the rest work as usual (space plays / stops)
      }
      event.preventDefault();
      event.stopPropagation();
    },
    true
  );

  return { open, close, notePlaying };
}
