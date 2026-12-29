// Help with the note grid that stays out of the way (Mike's option C):
//  - on computers, hovering an empty note shows a faint preview of it, and resting there a moment shows
//    a small tip ("Click to add · Right-click: accents, ghost notes, flams"). The tip stops appearing once
//    the user has opened a note's menu with a right-click (remembered on this device); the preview stays.
//  - a "?" in the grid's corner opens a short legend of what the grid does (mouse or touch wording), whose last line,
//    on computers, opens the keyboard shortcuts (shortcutSheet.js).
// The preview is a class on the note cell; the grid's state is read from the parts' inline colours
// (gridState.js), which CSS never changes, so it can't be mistaken for a real note.
// Styling in modern.css ("Note grid help").

import { openShortcutSheet } from './shortcutSheet.js';
import { constant_note_on_color_rgb, constant_snare_accent_on_color_rgb } from './constants.js';

const CELL_SELECTOR = '.hi-hat, .snare, .kick, .tom';
const TIP_DELAY_MS = 700;
const KNOWS_MENU_KEY = 'gsKnowsNoteMenu'; // set once the user has right-clicked a note

const MORE_SOUNDS = {
  'hi-hat': 'accents, open hi-hat, cymbals',
  snare: 'accents, ghost notes, flams',
  kick: 'hi-hat foot',
};

const LEGEND_MOUSE = [
  ['Click a note', 'add or remove it'],
  ['Right-click a note', 'accents, ghost notes, flams, cymbals and more'],
  ['Click a row name', 'fill, clear or mute the whole row'],
  ['Hold Ctrl and sweep', 'add many notes at once (Alt removes them)'],
  ['<i class="fa fa-plus-circle"></i>', 'add a measure'],
];
const LEGEND_TOUCH = [
  ['Tap a note', 'add or remove it'],
  ['Double-tap a note', 'accents, ghost notes, flams, cymbals and more'],
  ['Tap a row name', 'fill, clear or mute the whole row'],
  ['<i class="fa fa-plus-circle"></i>', 'add a measure'],
];

function rememberKnowsMenu() {
  try {
    window.localStorage.setItem(KNOWS_MENU_KEY, '1');
  } catch {
    // private browsing: the tip just keeps showing
  }
}
function knowsMenu() {
  try {
    return window.localStorage.getItem(KNOWS_MENU_KEY) === '1';
  } catch {
    return false;
  }
}

// true when none of the cell's parts is painted as a note
function isEmptyCell(cell) {
  return ![...cell.querySelectorAll('.note_part')].some(function (part) {
    var colours = [part.style.color, part.style.backgroundColor];
    return (
      colours.includes(constant_note_on_color_rgb) ||
      colours.includes(constant_snare_accent_on_color_rgb)
    );
  });
}

function rowOf(cell) {
  return ['hi-hat', 'snare', 'kick', 'tom'].find((row) => cell.classList.contains(row));
}

// (Mike: an arrow, as it leads somewhere, pointing left as the main menu's do)
const SHORTCUTS_LINE =
  '<button type="button" class="gridHelpShortcuts">' +
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14h8"/></svg>' +
  '<span>Keyboard shortcuts</span>' +
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M15 5l-7 7 7 7"/></svg></button>';

function legendHTML(touch, computer) {
  var rows = (touch ? LEGEND_TOUCH : LEGEND_MOUSE)
    .map((r) => '<li><b>' + r[0] + '</b><span>' + r[1] + '</span></li>')
    .join('');
  return '<h3>Using the note grid</h3><ul>' + rows + '</ul>' + (computer ? SHORTCUTS_LINE : '');
}

/**
 * Wires the hover preview, the tip and the "?" legend to the editor's note grid.
 * @param {{myGrooveUtils: any}} writer the GrooveWriter
 */
export function initGridHelp(writer) {
  var grid = document.getElementById('musicalInput');
  if (!grid) return;
  var touch = writer.myGrooveUtils.is_touch_device();
  var computer = Boolean(
    window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches
  );

  // ---- the "?" button and its legend
  var button = document.createElement('button');
  button.type = 'button';
  button.id = 'gridHelpButton';
  button.className = 'gridHelpButton';
  button.title = 'How to use the note grid';
  button.setAttribute('aria-label', 'How to use the note grid');
  button.setAttribute('aria-expanded', 'false');
  button.textContent = '?';
  grid.appendChild(button);

  var legend = document.createElement('div');
  legend.id = 'gridHelp';
  legend.className = 'gridHelp';
  legend.setAttribute('role', 'dialog');
  legend.setAttribute('aria-label', 'Using the note grid');
  legend.innerHTML = legendHTML(touch, computer);
  document.body.appendChild(legend);

  function closeLegend() {
    legend.classList.remove('open');
    button.setAttribute('aria-expanded', 'false');
  }
  function openLegend() {
    legend.classList.add('open');
    button.setAttribute('aria-expanded', 'true');
    var r = button.getBoundingClientRect();
    var width = legend.offsetWidth;
    legend.style.left =
      Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8)) + 'px';
    legend.style.top = r.bottom + 8 + window.scrollY + 'px';
  }
  button.addEventListener('click', function (event) {
    event.stopPropagation();
    if (legend.classList.contains('open')) closeLegend();
    else openLegend();
  });
  document.addEventListener('click', function (event) {
    if (!legend.contains(/** @type {Node} */ (event.target))) closeLegend();
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeLegend();
  });
  window.addEventListener('resize', closeLegend);
  var shortcuts = legend.querySelector('.gridHelpShortcuts');
  if (shortcuts)
    shortcuts.addEventListener('click', function () {
      closeLegend();
      openShortcutSheet();
    });

  // ---- the hover preview and tip: computers only
  if (!computer) return;

  var tip = document.createElement('div');
  tip.id = 'gridTip';
  tip.className = 'gridTip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);

  var current = null;
  var tipTimer = 0;

  function hideTip() {
    window.clearTimeout(tipTimer);
    tip.classList.remove('open');
  }
  function leave() {
    if (current) current.classList.remove('previewNote');
    current = null;
    hideTip();
  }
  function showTip(cell) {
    var more = MORE_SOUNDS[rowOf(cell)];
    tip.innerHTML =
      '<b>Click</b> to ' +
      (isEmptyCell(cell) ? 'add' : 'remove') +
      (more ? ' &nbsp;·&nbsp; <b>Right-click</b>: ' + more : '');
    tip.classList.add('open');
    var r = cell.getBoundingClientRect();
    var width = tip.offsetWidth;
    tip.style.left =
      Math.max(8, Math.min(r.left + r.width / 2 - width / 2, window.innerWidth - width - 8)) +
      window.scrollX +
      'px';
    tip.style.top = r.top - tip.offsetHeight - 8 + window.scrollY + 'px';
  }

  grid.addEventListener('mouseover', function (event) {
    var cell = /** @type {HTMLElement} */ (event.target).closest(CELL_SELECTOR);
    if (cell === current) return;
    leave();
    if (!cell) return;
    current = cell;
    if (isEmptyCell(cell)) cell.classList.add('previewNote');
    if (!knowsMenu()) {
      tipTimer = window.setTimeout(function () {
        if (current === cell) showTip(cell);
      }, TIP_DELAY_MS);
    }
  });
  grid.addEventListener('mouseleave', leave);
  grid.addEventListener('click', function (event) {
    var cell = /** @type {HTMLElement} */ (event.target).closest(CELL_SELECTOR);
    if (cell) cell.classList.remove('previewNote'); // it is a real note now (or was just removed)
    hideTip();
  });
  grid.addEventListener('contextmenu', function (event) {
    if (/** @type {HTMLElement} */ (event.target).closest(CELL_SELECTOR)) rememberKnowsMenu();
    leave();
  });
}
