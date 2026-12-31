// The embed player's metronome Options button (GrooveDisplay): a small menu beside the metronome
// icon to pick what the click plays (1/4, 1/8 or 1/16 notes; 1/8-note triplets too in a triplet groove), its volume apart from the drums, to turn on Gap Click (a bar of click,
// then a bar without, as in the editor), and to turn on Auto Speed Up, which raises the tempo by an
// amount every few minutes while the groove loops (as in the editor).
// The metronome icon itself stays the on/off switch; it turns back on at the note value picked here.

import { constant_TRIPLET_CLICK } from './constants.js';
import { getClickSound, setClickSound } from './mikesCount.js';
import { isTripletDivision } from './musicMath.js';

var FREQUENCIES = [
  { frequency: 4, label: '1/4' },
  { frequency: 8, label: '1/8' },
  { frequency: constant_TRIPLET_CLICK, label: 'Trip' },
  { frequency: 16, label: '1/16' },
];

// the editor's Auto Speed Up defaults: 5 BPM every 2 minutes, and it keeps going
var DEFAULT_SPEED_UP_BPM = 5;
var DEFAULT_SPEED_UP_MINUTES = 2;

function optionsIconSVG() {
  // the gear, as in the editor's top bar (Mike's pick): thin lines, like the metronome beside it
  return (
    '<svg class="optionsGear" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M10.61 5.14 L10.81 2.88 L13.19 2.88 L13.39 5.14 L15.87 6.17 L17.61 4.71 L19.29 6.39 L17.83 8.13 L18.86 10.61 L21.12 10.81 L21.12 13.19 L18.86 13.39 L17.83 15.87 L19.29 17.61 L17.61 19.29 L15.87 17.83 L13.39 18.86 L13.19 21.12 L10.81 21.12 L10.61 18.86 L8.13 17.83 L6.39 19.29 L4.71 17.61 L6.17 15.87 L5.14 13.39 L2.88 13.19 L2.88 10.81 L5.14 10.61 L6.17 8.13 L4.71 6.39 L6.39 4.71 L8.13 6.17 Z"/><circle cx="12" cy="12" r="3"/></svg>'
  );
}

function menuHTML(idx, inTriplets) {
  var html = '<div class="metronomeOptionsHeading">Metronome rate</div>';
  html += '<div class="metronomeFrequencyRow">';
  FREQUENCIES.forEach(function (item) {
    if (item.frequency === constant_TRIPLET_CLICK && !inTriplets) return;
    html +=
      '<span class="metronomeFrequency" role="menuitemradio" data-frequency="' +
      item.frequency +
      '">' +
      item.label +
      '</span>';
  });
  html += '</div>';
  html +=
    '<div class="metronomeOptionsDivider"></div>' +
    '<div class="metronomeOptionsToggles">' +
    '<div class="metronomeOptionsItem" role="menuitemcheckbox" data-gap-click="1">Gap Click</div>' +
    '<div class="metronomeOptionsItem" role="menuitemcheckbox" data-speed-up="1">Auto Speed Up</div>' +
    '</div>' +
    '<div class="metronomeOptionsItem" role="menuitemcheckbox" data-mikes-count="1">Mike\'s Count</div>' +
    '<div class="metronomeVolumeRow"><label for="playerVolume' +
    idx +
    '">Volume</label>' +
    '<input type="range" min="0" max="100" step="5" value="100" class="playerVolume" id="playerVolume' +
    idx +
    '"><output class="playerVolumeOutput">100%</output></div>' +
    '<div class="metronomeVolumeRow"><label for="metronomeVolume' +
    idx +
    '">Click</label>' +
    '<input type="range" min="5" max="200" step="5" value="100" class="metronomeVolume" id="metronomeVolume' +
    idx +
    '"><output class="metronomeVolumeOutput">100%</output></div>' +
    '<div class="metronomeSpeedUpSettings">' +
    '<label for="speedUpBpm' +
    idx +
    '">Add <b class="speedUpBpmOutput">' +
    DEFAULT_SPEED_UP_BPM +
    '</b> BPM</label>' +
    '<input type="range" min="1" max="20" value="' +
    DEFAULT_SPEED_UP_BPM +
    '" class="speedUpBpm" id="speedUpBpm' +
    idx +
    '">' +
    '<label for="speedUpMinutes' +
    idx +
    '">every <b class="speedUpMinutesOutput">' +
    DEFAULT_SPEED_UP_MINUTES +
    '</b> min</label>' +
    '<input type="range" min="1" max="10" value="' +
    DEFAULT_SPEED_UP_MINUTES +
    '" class="speedUpMinutes" id="speedUpMinutes' +
    idx +
    '">' +
    '</div>';
  return html;
}

/**
 * How many BPM Auto Speed Up adds at the end of a pass: `bpm` for every `minutes` played since the
 * last increase, rounded down with the fraction carried to the next pass (so it does not drift).
 * Same arithmetic as the editor's metronomeAutoSpeedUpTempoUpdate, keep-going-forever mode.
 * @param {{lastIncreaseMs: number, remainder: number}} state  updated in place
 * @param {number} playTimeMs  total time played since Play was pressed
 * @param {number} bpm
 * @param {number} minutes
 * @returns {number} whole BPM to add now (0 or more)
 */
export function autoSpeedUpIncrease(state, playTimeMs, bpm, minutes) {
  var increase = bpm * ((playTimeMs - state.lastIncreaseMs) / (minutes * 60 * 1000));
  increase += state.remainder;
  var whole = Math.floor(increase);
  state.remainder = increase - whole;
  state.lastIncreaseMs = playTimeMs;
  return whole;
}

/**
 * Add the Options button and its menu after the player's metronome icon, and wire them up.
 * @param {any} myGrooveUtils  the player's GrooveUtils
 * @param {any} GrooveData  the groove being played (its metronomeFrequency is changed here)
 */
export function addMetronomeOptionsMenu(myGrooveUtils, GrooveData) {
  var idx = myGrooveUtils.grooveUtilsUniqueIndex;
  var metronome = document.getElementById('midiMetronomeMenu' + idx);
  if (!metronome) return;

  var button = document.createElement('span');
  button.className = 'midiMetronomeOptions';
  button.id = 'midiMetronomeOptions' + idx;
  button.title = 'Metronome options';
  button.setAttribute('role', 'button');
  button.setAttribute('aria-haspopup', 'menu');
  button.innerHTML = optionsIconSVG();

  var menu = document.createElement('div');
  menu.className = 'metronomeOptionsMenu';
  menu.id = 'metronomeOptionsMenu' + idx;
  menu.setAttribute('role', 'menu');
  menu.innerHTML = menuHTML(idx, isTripletDivision(GrooveData.timeDivision));
  button.appendChild(menu);
  metronome.insertAdjacentElement('afterend', button);

  var speedUpOn = false;
  var speedUpState = { startTime: null, lastIncreaseMs: 0, remainder: 0 };
  var bpmInput = /** @type {HTMLInputElement} */ (menu.querySelector('.speedUpBpm'));
  var minutesInput = /** @type {HTMLInputElement} */ (menu.querySelector('.speedUpMinutes'));

  // a groove linked with &MetronomeFreq=8, 12 or 16 turns the metronome back on at that value
  if (GrooveData.metronomeFrequency > 0)
    myGrooveUtils.metronomeFrequencyWhenOn = GrooveData.metronomeFrequency;

  function refresh() {
    var current = GrooveData.metronomeFrequency;
    var chosen = myGrooveUtils.metronomeFrequencyWhenOn;
    menu.querySelectorAll('[data-frequency]').forEach(function (item) {
      var isChosen = Number(item.getAttribute('data-frequency')) === chosen;
      item.classList.toggle('checked', isChosen);
      item.setAttribute('aria-checked', String(isChosen && current > 0));
    });
    var speedUpItem = menu.querySelector('[data-speed-up]');
    speedUpItem.classList.toggle('checked', speedUpOn);
    speedUpItem.setAttribute('aria-checked', String(speedUpOn));
    menu.classList.toggle('speedUpOn', speedUpOn);
    var mikesCountOn = getClickSound() === 'voice';
    var mikesCountItem = menu.querySelector('[data-mikes-count]');
    mikesCountItem.classList.toggle('checked', mikesCountOn);
    mikesCountItem.setAttribute('aria-checked', String(mikesCountOn));
    var gapClickOn = myGrooveUtils.getMetronomeGapClick();
    var gapClickItem = menu.querySelector('[data-gap-click]');
    gapClickItem.classList.toggle('checked', gapClickOn);
    gapClickItem.setAttribute('aria-checked', String(gapClickOn));
    // lit like the editor's Options button while something in it is on
    button.classList.toggle(
      'selected',
      speedUpOn || gapClickOn || myGrooveUtils.getMetronomeVolume() != 100
    );
  }

  // open upward over the music if it fits, else downward; if neither fits (a short embed), use
  // the taller side and let the menu scroll
  function placeMenu() {
    menu.classList.remove('below');
    menu.style.maxHeight = '';
    menu.style.left = '';
    // keep it on screen sideways (a narrow phone): slide it left by whatever would stick out
    var overflow = menu.getBoundingClientRect().right - (document.documentElement.clientWidth - 6);
    if (overflow > 0) menu.style.left = menu.offsetLeft - overflow + 'px';
    var gap = 10;
    var rect = button.getBoundingClientRect();
    var above = rect.top - gap;
    var below = window.innerHeight - rect.bottom - gap;
    var height = menu.scrollHeight + 2;
    if (height <= above) return;
    if (height <= below || below > above) menu.classList.add('below');
    if (height > Math.max(above, below)) menu.style.maxHeight = Math.max(above, below) + 'px';
  }

  function closeMenu() {
    button.classList.remove('open');
    document.removeEventListener('click', closeOnOutsideClick, true);
    document.removeEventListener('keydown', closeOnEscape);
  }
  function closeOnOutsideClick(event) {
    if (!button.contains(event.target)) closeMenu();
  }
  function closeOnEscape(event) {
    if (event.key === 'Escape') closeMenu();
  }

  button.addEventListener('click', function (event) {
    if (menu.contains(/** @type {Node} */ (event.target))) return; // a click inside the menu
    if (button.classList.contains('open')) {
      closeMenu();
      return;
    }
    refresh();
    button.classList.add('open');
    placeMenu();
    document.addEventListener('click', closeOnOutsideClick, true);
    document.addEventListener('keydown', closeOnEscape);
  });

  menu.addEventListener('click', function (event) {
    var item = /** @type {HTMLElement} */ (event.target).closest(
      '[data-frequency], [data-gap-click], [data-speed-up], [data-mikes-count]'
    );
    if (!item) return;
    if (item.hasAttribute('data-frequency')) {
      // picking a note value also turns the metronome on
      var frequency = Number(item.getAttribute('data-frequency'));
      myGrooveUtils.metronomeFrequencyWhenOn = frequency;
      GrooveData.metronomeFrequency = frequency;
      myGrooveUtils.setMetronomeFrequencyDisplay(frequency);
      myGrooveUtils.midiNoteHasChanged();
      refresh();
      closeMenu();
    } else if (item.hasAttribute('data-mikes-count')) {
      // Mike's voice on the beats in place of the click (kept on this device, as in the editor)
      setClickSound(getClickSound() === 'voice' ? 'click' : 'voice').then(function () {
        myGrooveUtils.midiNoteHasChanged();
      });
      refresh();
    } else if (item.hasAttribute('data-gap-click')) {
      // a bar of click, then a bar without; turning it on also turns the metronome on
      var gapClickOn = !myGrooveUtils.getMetronomeGapClick();
      myGrooveUtils.setMetronomeGapClick(gapClickOn);
      if (gapClickOn && !GrooveData.metronomeFrequency) {
        GrooveData.metronomeFrequency = myGrooveUtils.metronomeFrequencyWhenOn || 4;
        myGrooveUtils.setMetronomeFrequencyDisplay(GrooveData.metronomeFrequency);
      }
      myGrooveUtils.midiNoteHasChanged();
      refresh();
    } else {
      speedUpOn = !speedUpOn;
      // count from the next press of Play (or from now, if it is playing)
      speedUpState.startTime = null;
      refresh();
      placeMenu(); // the settings below it change the menu's height
    }
  });

  function syncOutputs() {
    menu.querySelector('.speedUpBpmOutput').textContent = bpmInput.value;
    menu.querySelector('.speedUpMinutesOutput').textContent = minutesInput.value;
  }
  bpmInput.addEventListener('input', syncOutputs);
  // Volume: the whole player, drums and click together, kept on this device (shared with the editor)
  var playerVolumeInput = /** @type {HTMLInputElement} */ (menu.querySelector('.playerVolume'));
  var playerVolumeOutput = menu.querySelector('.playerVolumeOutput');
  playerVolumeInput.value = String(myGrooveUtils.getPlayerVolume());
  playerVolumeOutput.textContent = playerVolumeInput.value + '%';
  playerVolumeInput.addEventListener('input', function () {
    playerVolumeOutput.textContent = myGrooveUtils.setPlayerVolume(playerVolumeInput.value) + '%';
  });
  // Click volume: the click louder or softer than the drums, at once
  var volumeInput = /** @type {HTMLInputElement} */ (menu.querySelector('.metronomeVolume'));
  volumeInput.addEventListener('input', function () {
    myGrooveUtils.setMetronomeVolume(volumeInput.value);
    menu.querySelector('.metronomeVolumeOutput').textContent =
      myGrooveUtils.getMetronomeVolume() + '%';
    refresh();
  });
  minutesInput.addEventListener('input', syncOutputs);

  // the metronome icon's on/off click keeps the menu's ticks in step
  metronome.addEventListener('click', refresh);

  // Auto Speed Up: at the end of each pass, add the tempo due and rebuild the MIDI for the next one
  var callbacks = myGrooveUtils.midiEventCallbacks;
  var loopWillReload = callbacks.loopWillReload;
  callbacks.loopWillReload = function (root) {
    return speedUpOn || loopWillReload(root);
  };
  var notePlaying = callbacks.notePlaying;
  callbacks.notePlaying = function (root, noteType, notePosition) {
    if (noteType === 'complete' && speedUpOn) {
      var startTime = myGrooveUtils.getMidiStartTime();
      if (speedUpState.startTime !== startTime) {
        // a new play: start counting the interval from here
        speedUpState.startTime = startTime;
        speedUpState.lastIncreaseMs = 0;
        speedUpState.remainder = 0;
      }
      var add = autoSpeedUpIncrease(
        speedUpState,
        myGrooveUtils.getMidiPlayTime().getTime(),
        Number(bpmInput.value),
        Number(minutesInput.value)
      );
      if (add > 0) {
        myGrooveUtils.setTempo(Math.min(myGrooveUtils.getTempo() + add, 300));
      }
      myGrooveUtils.midiNoteHasChanged();
    }
    notePlaying(root, noteType, notePosition);
  };

  refresh();
}
