// The full-screen count (editor): the beat being played as one giant number, a dot per beat
// under it, and the tempo controls (TAP, -, BPM, +, play / stop) along the bottom. It plays
// the groove with the click, as the editor does: opening it turns the metronome on at 1/4
// notes if it was off (and closing it turns it back off). The beat comes from the player's
// note events (GrooveWriter.countScreenNotePlaying), so it follows the time signature,
// permutation sections, Gap Click passes and the output latency the highlights already allow for.
// Markup is built here; styling is in modern.css ("Full-screen count").

import { constant_TEMPO_MAX, constant_TEMPO_MIN } from './constants.js';

// a pause this long starts a new tap tempo: the slowest beats are 6 seconds apart, so a little over that
const TAP_RESET_MS = (60000 / constant_TEMPO_MIN) * 1.1;
const TAP_NEW_TEMPO = 1.8; // and so does a tap this many times later, or sooner, than the taps before it were apart
const TAPS_AVERAGED = 4; // the last few taps set the tempo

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

/**
 * Chrome on an iPad breaks the browser's full-screen mode: a few seconds in, it puts its toolbar's room back though the
 * toolbar is hidden, so the count shrank under an empty band (Mike's report). There the count fills the page instead, as
 * on an iPhone, which has no such mode.
 * @param {string} userAgent
 * @returns {boolean}
 */
function fullScreenModeIsBroken(userAgent) {
  return /\bCriOS\//.test(userAgent);
}

// On trial (a link with ?CountFullScreen=3, for Mike's iPad): full screen in that Chrome too. Nothing can be drawn in the
// band it leaves (a fixed layer and the page's own content were both cut off there), but the band is exactly what its bars
// took before: so the count keeps the place on the screen it opened in, and only the bars go. The whole page goes full
// screen, with the count a part of it, as only the page can be moved about there. If that works it becomes the way it is
// done and the test link goes; if not, this goes. (Read as this file loads: the editor soon writes its own link instead.)
const tryingFullScreen = /[?&]CountFullScreen=3\b/.test(window.location.search);
const BAND_AT_LEAST = 90; // the status bar and the home bar (66px together) are no band
const TRIAL_SCROLL = 600;

function countScreenHTML() {
  return (
    '<div class="countTop">' +
    '<span class="countInfo" id="countScreenInfo"></span>' +
    '<div class="countRate" id="countScreenRate" role="group" aria-label="Metronome click">' +
    '<button type="button" data-rate="4" title="Click on every 1/4 note">1/4</button>' +
    '<button type="button" data-rate="8" title="Click on every 1/8 note">1/8</button>' +
    '<button type="button" data-rate="16" title="Click on every 1/16 note">1/16</button>' +
    '</div>' +
    '<button type="button" class="countRound countClose" id="countScreenClose" title="Close (Esc)" aria-label="Close the full-screen count"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M7 7 17 17M17 7 7 17"/></svg></button>' +
    '</div>' +
    '<div class="countMiddle">' +
    '<div class="countNumber"><div class="countBeat" id="countScreenBeat">1</div></div>' +
    '<div class="countDots" id="countScreenDots"></div>' +
    '</div>' +
    // the click's volume, apart from the drums (the metronome Options' Click volume slider follows it)
    '<div class="countVolume" title="Click volume, apart from the drums">' +
    '<span class="countVolumeName"><i class="fa fa-volume-up" aria-hidden="true"></i><span class="countVolumeLabel">CLICK</span></span>' +
    '<input type="range" id="countScreenVolume" min="5" max="200" step="5" aria-label="Click volume">' +
    '<output id="countScreenVolumeOutput" for="countScreenVolume"></output>' +
    '</div>' +
    '<div class="countControls">' +
    '<button type="button" class="countPill" id="countScreenTap" title="Tap the beat to set the tempo">TAP</button>' +
    '<button type="button" class="countRound" id="countScreenSlower" title="1 BPM slower (down arrow)" aria-label="Slower">&minus;</button>' +
    '<span class="countBpm"><b id="countScreenBpm"></b><span>BPM</span></span>' +
    '<button type="button" class="countRound" id="countScreenFaster" title="1 BPM faster (up arrow)" aria-label="Faster">+</button>' +
    '<button type="button" class="countPlay" id="countScreenPlay" title="Play / stop (space)" aria-label="Play or stop"><i></i></button>' +
    '</div>'
  );
}

/**
 * Builds the full-screen count and wires it to the editor. Call once, after the editor's
 * player has been built.
 * @param {any} writer the GrooveWriter
 */
export function initCountScreen(writer) {
  var gu = writer.myGrooveUtils;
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
  var playIcon = document.getElementById('midiPlayImage' + gu.grooveUtilsUniqueIndex);

  var isOpen = false;
  var turnedMetronomeOn = false;
  var beatsPerBar = 4;
  var currentBeat = 0;
  var tapTimes = [];
  var wakeLock = null;
  var placeTimer = 0;
  var scrollBefore = 0;
  var barsHeight = 0; // the browser's bars and the iPad's
  var middleEl = /** @type {HTMLElement} */ (screen.querySelector('.countMiddle'));

  function showTempo() {
    bpmEl.textContent = String(gu.getTempo());
  }
  function setTempo(tempo) {
    gu.setTempo(Math.min(constant_TEMPO_MAX, Math.max(constant_TEMPO_MIN, Math.round(tempo))));
    showTempo();
  }
  function showPlaying() {
    var playing = Boolean(playIcon) && /\bPlaying\b/.test(playIcon.className);
    playButton.classList.toggle('playing', playing);
  }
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
  writer.countScreenNotePlaying = function (noteType, percent) {
    if (!isOpen) return;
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
  };

  function screenHeight() {
    var sides = [window.screen.width, window.screen.height]; // an iPad gives its upright size, however it is held
    return window.innerWidth > window.innerHeight ? Math.min(...sides) : Math.max(...sides);
  }
  // the trial: the count stays at the bottom of the screen, as tall as the page was under the browser's bars
  function placeOnPage() {
    var tall = screenHeight();
    var lost = tall - window.innerHeight;
    var full = Boolean(document.fullscreenElement);
    var height = full ? tall - barsHeight : window.innerHeight;
    // before the band comes, the iPad's own bars are above and below the page, half of what is lost each
    var under = full && lost < BAND_AT_LEAST ? lost / 2 : 0;
    if (Math.abs(window.scrollY - TRIAL_SCROLL) > 1) window.scrollTo(0, TRIAL_SCROLL);
    screen.style.height = height + 'px';
    var off = window.innerHeight + under - height - screen.getBoundingClientRect().top;
    if (Math.abs(off) > 0.5) screen.style.top = (parseFloat(screen.style.top) || 0) + off + 'px';
    middleEl.style.setProperty('--count-gap', Math.min(40, 0.04 * tall) + 'px'); // (vh may change with the page)
    middleEl.style.setProperty('--count-most', (0.58 * tall) / 0.711 + 'px');
    infoEl.textContent = window.innerHeight + ' / ' + Math.round(barsHeight); // for the trial only
  }
  function startOnPage() {
    scrollBefore = window.scrollY;
    barsHeight = Math.max(0, screenHeight() - window.innerHeight);
    document.documentElement.classList.add('countOnPage');
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(function () {});
    }
    placeOnPage();
    placeTimer = window.setInterval(placeOnPage, 100);
    window.addEventListener('resize', placeOnPage);
  }
  function stopOnPage() {
    clearInterval(placeTimer);
    window.removeEventListener('resize', placeOnPage);
    document.documentElement.classList.remove('countOnPage');
    screen.style.removeProperty('height');
    screen.style.removeProperty('top');
    middleEl.style.removeProperty('--count-gap');
    middleEl.style.removeProperty('--count-most');
    window.scrollTo(0, scrollBefore);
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

  function open() {
    if (isOpen) return;
    isOpen = true;
    var state = writer.countScreenState();
    beatsPerBar = state.beatsPerBar;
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
    if (tryingFullScreen) {
      startOnPage();
    } else if (
      screen.requestFullscreen &&
      !document.fullscreenElement &&
      !fullScreenModeIsBroken(navigator.userAgent)
    ) {
      screen.requestFullscreen().catch(function () {});
    }
    requestWakeLock();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    screen.classList.remove('open');
    document.documentElement.classList.remove('countScreenOpen');
    if (tryingFullScreen) stopOnPage();
    if (
      (document.fullscreenElement === screen || tryingFullScreen) &&
      document.fullscreenElement &&
      document.exitFullscreen
    ) {
      document.exitFullscreen().catch(function () {});
    }
    if (turnedMetronomeOn) writer.setMetronomeFrequency(0); // it was off before the count opened
    turnedMetronomeOn = false;
    if (wakeLock) {
      wakeLock.release().catch(function () {});
      wakeLock = null;
    }
  }

  writer.openCountScreen = open;
  writer.closeCountScreen = close;

  document.getElementById('countScreenClose').addEventListener('click', close);
  // the click: 1/4, 1/8 or 1/16 notes (the top bar's 1/4 / 1/8 / 1/16 buttons follow it)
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
  // the player's own play icon says whether it is playing
  if (playIcon) {
    new MutationObserver(showPlaying).observe(playIcon, {
      attributes: true,
      attributeFilter: ['class'],
    });
  }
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
}
