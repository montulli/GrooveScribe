// The keyboard shortcuts in a dialog over the groove (Mike's pick, option A): opened by the "?" panel's Keyboard
// shortcuts line (gridHelp.js) or the ? key, and showing the keys of the computer it is on. The help page has the full
// sheet (gscribe_help.html): a new shortcut goes in both. The dialog closes as the others do (hamburgerMenu.js).
// Styling in modern.css ("Shortcut sheet").

import { isTypingIn } from './groove_utils.js';

// [what it does, its keys]; 'Cmd/Ctrl' is Cmd on a Mac and Ctrl elsewhere
const NOTE_ROWS = [
  [
    'Hi-hat row',
    [
      ['Hi-hat', 'H'],
      ['Open hi-hat', 'O'],
      ['Ride', 'R'],
      ['Ride bell', 'B'],
      ['Crash', 'C'],
    ],
  ],
  [
    'Snare row',
    [
      ['Snare', 'S'],
      ['Accent', 'A'],
      ['Ghost note', 'G'],
    ],
  ],
  [
    'Kick row',
    [
      ['Kick', 'K'],
      ['Hi-hat foot', 'F'],
    ],
  ],
];
const playAndEdit = (mac) => [
  [
    'Play',
    [
      ['Play / stop', ['Space']],
      ['Tempo down / up', ['←', '→']],
    ],
  ],
  [
    'Edit',
    [
      ['Skip a spot', ['Shift'], '+ letter'],
      ['Undo', [mac ? 'Cmd' : 'Ctrl', 'Z']],
      ['Redo', mac ? ['Cmd', 'Shift', 'Z'] : ['Ctrl', 'Y']],
      ['Copy a beat', [mac ? 'Cmd' : 'Ctrl', 'C']],
      ['Paste on the next beat', [mac ? 'Cmd' : 'Ctrl', 'V']],
      ['Sweep notes on', [mac ? 'Control' : 'Ctrl'], '+ move'],
      ['Sweep notes off', [mac ? 'Option' : 'Alt'], '+ move'],
      ['Close', ['Esc']],
      ['Show this list', ['?']],
    ],
  ],
];

const groupHTML = ([title, rows], rowHTML) =>
  '<h3>' + title + '</h3><dl>' + rows.map(rowHTML).join('') + '</dl>';
const rowHTML = (what, keys, after) =>
  '<div><dt>' +
  what +
  '</dt><dd>' +
  keys +
  (after ? '<span>' + after + '</span>' : '') +
  '</dd></div>';

/**
 * The sheet's two columns: the note keys, then playing and editing.
 * @param {boolean} mac whether to show a Mac's keys
 * @returns {string}
 */
export function shortcutSheetHTML(mac) {
  const notes = NOTE_ROWS.map((group) =>
    groupHTML(group, ([what, key]) => rowHTML(what, '<kbd class="noteKey">' + key + '</kbd>'))
  );
  const others = playAndEdit(mac).map((group) =>
    groupHTML(group, ([what, keys, after]) =>
      rowHTML(what, keys.map((key) => '<kbd>' + key + '</kbd>').join(''), after)
    )
  );
  return '<div>' + notes.join('') + '</div><div>' + others.join('') + '</div>';
}

export function openShortcutSheet() {
  const dialog = document.getElementById('shortcutSheet');
  if (dialog) dialog.classList.add('open');
}

/** Fills the dialog in, and opens it on the ? key (not while typing, or over another dialog or the full-screen count). */
export function initShortcutSheet(platform) {
  const columns = document.getElementById('shortcutSheetColumns');
  if (!columns) return;
  columns.innerHTML = shortcutSheetHTML(platform === 'mac' || platform === 'iOS');
  document.getElementById('shortcutSheetCloseButton').addEventListener('click', () => {
    document.getElementById('shortcutSheet').classList.remove('open');
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey) return;
    const covered =
      document.querySelector('.navModal.open') ||
      document.documentElement.classList.contains('countScreenOpen');
    if (covered || isTypingIn(event.target)) return;
    openShortcutSheet();
    event.preventDefault();
  });
}
