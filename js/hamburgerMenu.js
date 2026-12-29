// Top-bar hamburger menu and its dialogs (Groove Setup, Auto Speed Up). All the markup lives in
// index.html and the layout in css/nav.css; this file only wires open/close
// behavior and mirrors GrooveWriter state into the Groove Setup dialog.
//
// groove_writer.js still tracks the current subdivision as a `buttonSelected` class on the
// <option id="subdivision_*"> elements, exactly as it used to on the old buttons, and keeps
// #timeSigLabel up to date. syncSubdivision() / syncTimeSignature() read those back into the
// selects; which subdivisions are greyed out is asked of GrooveWriter for the *staged* time signature.

import { cleanTextLine } from './grooveData.js';

function currentTimeSignature() {
  const label = document.getElementById('timeSigLabel');
  const top = label && label.querySelector('sup');
  const bottom = label && label.querySelector('sub');
  return { top: top ? top.textContent : null, bottom: bottom ? bottom.textContent : null };
}

// Choose a number in a time signature list. A link can have one the list doesn't (1/4, 16/4 to 32/4, x/2): it
// joins the list, in order, so the dialog shows it and Done doesn't take an empty choice for a change.
function chooseNumber(select, value) {
  if (!Array.from(select.options).some((option) => option.value === value)) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    const after = Array.from(select.options).find(
      (other) => parseInt(other.value, 10) > parseInt(value, 10)
    );
    select.insertBefore(option, after || null);
  }
  select.value = value;
}

// time signature comes from the label GrooveWriter keeps current: <sup>top</sup>/<sub>bottom</sub>
function syncTimeSignature() {
  const { top, bottom } = currentTimeSignature();
  if (top) chooseNumber(document.getElementById('timeSigPopupTimeSigTop'), top);
  if (bottom) chooseNumber(document.getElementById('timeSigPopupTimeSigBottom'), bottom);
}

// a subdivision's option value as changeDivision takes it: a number, or 'custom' (a custom measure)
const asDivision = (value) => (value === 'custom' ? 'custom' : parseInt(value, 10));

// Mixed Division is retired (the custom measure took its place): its option is in the list only while an old
// link's groove uses it; otherwise it waits in a hidden list (index.html), where the editor still finds it
function placeMixedDivisionOption(select) {
  const mixed = document.getElementById('subdivision_48ths');
  const holder = document.getElementById('retiredSubdivisions');
  if (!mixed || !holder) return;
  const inUse = mixed.classList.contains('buttonSelected');
  if (inUse && mixed.parentElement !== select) select.appendChild(mixed);
  else if (!inUse && mixed.parentElement === select) holder.appendChild(mixed);
}

// Mirror the current subdivision into the dropdown, and grey out the ones that do not fit the
// time signature *as staged in the dialog* (so a user can change both at once).
function syncSubdivision() {
  const select = document.getElementById('subdivisionSelect');
  placeMixedDivisionOption(select);
  for (const option of select.options) {
    if (option.classList.contains('buttonSelected')) select.value = option.value;
  }
  syncDisabledSubdivisions();
}

function syncDisabledSubdivisions() {
  const select = document.getElementById('subdivisionSelect');
  const top = document.getElementById('timeSigPopupTimeSigTop').value;
  const bottom = document.getElementById('timeSigPopupTimeSigBottom').value;
  for (const option of select.options) {
    option.disabled = !window.myGrooveWriter.divisionFitsTimeSignature(
      asDivision(option.value),
      top,
      bottom
    );
  }
  // the staged subdivision no longer fits: fall back to the one applyTimeSignature would use
  if (select.selectedOptions[0] && select.selectedOptions[0].disabled) select.value = '16';
}

// The Groove Setup dialog only stages changes: Done applies them and Cancel discards them.
// Changing the time signature re-lays-out the measure and drops notes that no longer fit (4/4 ->
// 3/4 loses a beat for good), so it must not commit on every dropdown change.
const TEXT_FIELD_IDS = ['tuneTitle', 'tuneAuthor', 'tuneComments', 'tuneExercise'];

// what the title / author / comment / exercise number fields held when the dialog opened
function readTextFields() {
  const values = {};
  TEXT_FIELD_IDS.forEach((id) => (values[id] = document.getElementById(id).value));
  return values;
}

function writeTextFields(values) {
  TEXT_FIELD_IDS.forEach((id) => (document.getElementById(id).value = values[id]));
}

function applyStagedChoices(valuesOnOpen) {
  const subdivisionSelect = document.getElementById('subdivisionSelect');
  const stagedDivision = asDivision(subdivisionSelect.value);
  const currentOption = subdivisionSelect.querySelector('.buttonSelected');
  const divisionChanged = !currentOption || stagedDivision !== asDivision(currentOption.value);

  const { top, bottom } = currentTimeSignature();
  const newTop = document.getElementById('timeSigPopupTimeSigTop').value;
  const newBottom = document.getElementById('timeSigPopupTimeSigBottom').value;
  const timeSignatureChanged = newTop !== top || newBottom !== bottom;

  // one relayout covers both, so the whole Done is a single Undo step
  let relaidOut = true;
  if (timeSignatureChanged) {
    window.myGrooveWriter.applyTimeSignature(divisionChanged ? stagedDivision : undefined);
  } else if (divisionChanged) {
    window.myGrooveWriter.changeDivision(stagedDivision);
  } else {
    relaidOut = false;
  }

  // the title, author, comment and exercise number are read from their fields whenever the sheet music is rebuilt, which a
  // relayout already did
  const now = readTextFields();
  if (!relaidOut && Object.keys(now).some((key) => now[key] !== valuesOnOpen[key])) {
    window.myGrooveWriter.refresh_ABC();
  }
}

// Items that open a submenu beside the panel; the panel stays open behind them. Every other
// item closes the panel when chosen.
const CASCADING_ITEM_IDS = [
  'templatesAnchor',
  'editAnchor',
  'displayAnchor',
  'drumKitAnchor',
  'permutationAnchor',
  'groovesAnchor',
  'shareExportAnchor',
];
// the submenus those items open (the permutation item opens the "disabled" one outside 4/4)
const SUBMENU_IDS = [
  'templatesContextMenu',
  'editContextMenu',
  'displayContextMenu',
  'drumKitContextMenu',
  'permutationContextMenu',
  'permutationDisabledContextMenu',
  'grooveListWrapper',
  'shareExportContextMenu',
];
const SUBMENU_HOVER_MS = 150;

// On a computer (a mouse), resting the pointer on a cascading item opens its submenu after a moment
// (so one passing over doesn't), resting on another item closes it, and moving into the open submenu
// keeps it up. Clicks and taps work as before.
function addSubmenuHover(menu) {
  const hoverOpens = () =>
    Boolean(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  const groove = () => window.myGrooveWriter && window.myGrooveWriter.myGrooveUtils;
  let timer = null;
  let opened = { item: null, submenu: null }; // what hover last opened
  const restedOn = (item) => {
    const gu = groove();
    if (!menu.classList.contains('open') || !gu) return;
    const shown = gu.visible_context_menu;
    if (CASCADING_ITEM_IDS.includes(item.id)) {
      if (opened.item === item.id && shown && shown === opened.submenu) return; // already up
      if (typeof item.onclick === 'function') item.onclick.call(item, new MouseEvent('click'));
      opened = { item: item.id, submenu: gu.visible_context_menu };
    } else if (shown && SUBMENU_IDS.includes(shown.id)) {
      gu.hideContextMenu(shown);
      opened = { item: null, submenu: null };
    }
  };
  // one listener on the panel, so items added later (View / Edit mode, from main.js) count too
  let lastItem = null;
  menu.addEventListener('mouseover', (e) => {
    const item = /** @type {HTMLElement} */ (e.target).closest('.menuItem');
    if (!item || item === lastItem || !hoverOpens()) return;
    lastItem = item;
    window.clearTimeout(timer);
    timer = window.setTimeout(restedOn, SUBMENU_HOVER_MS, item);
  });
  menu.addEventListener('mouseleave', () => {
    lastItem = null;
  });
  SUBMENU_IDS.forEach((id) => {
    const submenu = document.getElementById(id);
    if (submenu) submenu.addEventListener('mouseenter', () => window.clearTimeout(timer));
  });
}

export function initHamburgerMenu() {
  const menu = document.getElementById('hamburgerMenu');
  const button = document.getElementById('hamburgerButton');
  const setupModal = document.getElementById('grooveSetupModal');
  if (!menu || !button || !setupModal) return;

  const closeMenu = () => menu.classList.remove('open');

  // Open the panel with its right edge lined up with the hamburger icon's right edge.
  const openMenu = () => {
    const icon = button.querySelector('i') || button;
    menu.style.right =
      document.documentElement.clientWidth - icon.getBoundingClientRect().right + 'px';
    menu.classList.add('open');
  };
  button.addEventListener('click', () =>
    menu.classList.contains('open') ? closeMenu() : openMenu()
  );
  // Choosing an item dismisses the panel, except for the cascading ones whose submenu opens
  // beside it. The item's own inline onclick has already run by the time the event bubbles
  // here, so a submenu has been positioned against the still-open panel.
  menu.addEventListener('click', (e) => {
    const item = e.target.closest('.menuItem');
    if (!item || !CASCADING_ITEM_IDS.includes(item.id)) closeMenu();
  });
  addSubmenuHover(menu);
  document.addEventListener('click', (e) => {
    if (menu.classList.contains('open') && !menu.contains(e.target) && !button.contains(e.target)) {
      closeMenu();
    }
  });

  // Dialogs (.navModal): a menu item opens one; Done / Cancel close it, and so does a tap on the
  // backdrop unless the dialog is .navModalStrict (the user must then choose Done or Cancel).
  const closeModal = (modal) => modal.classList.remove('open');
  document.querySelectorAll('.navModal').forEach((modal) => {
    modal.addEventListener('click', (e) => {
      const onBackdrop = e.target === modal && !modal.classList.contains('navModalStrict');
      if (onBackdrop || e.target.closest('.navModalDone, .navModalCancel')) closeModal(modal);
    });
  });

  // Esc closes what is open, the top one first: a dialog (as its Cancel or close button would), the menu, or a
  // popup menu (a note's, a row's, the gear's)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const dialog = document.querySelector('.navModal.open');
    if (dialog) {
      const cancel = dialog.querySelector('.navModalCancel, [id$="CloseButton"]');
      if (cancel) cancel.click();
      else closeModal(dialog);
    } else if (menu.classList.contains('open')) {
      closeMenu();
    } else {
      const utils = window.myGrooveWriter && window.myGrooveWriter.myGrooveUtils;
      if (!utils || !utils.visible_context_menu) return;
      utils.hideContextMenu(utils.visible_context_menu);
    }
    e.preventDefault();
  });

  // Groove Setup
  let valuesOnOpen = null; // what the text fields held when the dialog was opened
  // Show each clear (x) button only while its input has text.
  const syncClearButtons = () =>
    setupModal.querySelectorAll('.navModalInputWrap').forEach((wrap) => {
      wrap.classList.toggle('empty', !wrap.querySelector('input, textarea').value);
    });
  setupModal.addEventListener('input', syncClearButtons);
  // the comment's box shows several lines, but the comment is one: Enter does nothing in it, as in the other boxes, and
  // the line breaks in pasted text become spaces
  const commentField = document.getElementById('tuneComments');
  if (commentField) {
    commentField.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') e.preventDefault();
    });
    commentField.addEventListener('input', () => {
      const caret = commentField.selectionEnd;
      const before = cleanTextLine(commentField.value.slice(0, caret));
      const clean = before + cleanTextLine(commentField.value.slice(caret));
      if (clean === commentField.value) return;
      commentField.value = clean;
      commentField.setSelectionRange(before.length, before.length);
    });
  }
  // the exercise number box keeps digits only, up to three
  const exerciseField = document.getElementById('tuneExercise');
  if (exerciseField) {
    exerciseField.addEventListener('input', () => {
      const clean = exerciseField.value.replace(/\D/g, '').slice(0, 3);
      if (clean !== exerciseField.value) exerciseField.value = clean;
    });
  }
  setupModal.addEventListener('click', (e) => {
    const clear = e.target.closest('.navModalClear');
    if (!clear) return;
    const input = clear.parentElement.querySelector('input, textarea');
    input.value = ''; // staged like any other edit: nothing re-renders until Done
    syncClearButtons();
    input.focus();
  });

  const openGrooveSetup = () => {
    valuesOnOpen = readTextFields(); // the fields may have been filled from the URL since last time
    syncTimeSignature();
    syncSubdivision();
    syncClearButtons();
    setupModal.classList.add('open');
  };
  document.getElementById('grooveSetupItem').addEventListener('click', openGrooveSetup);
  // the sidebar's time signature tile (wide screens) opens the same dialog
  const sideTimeSig = document.getElementById('sideTimeSig');
  if (sideTimeSig) sideTimeSig.addEventListener('click', openGrooveSetup);
  // Re-grey the subdivisions whenever the staged time signature changes.
  document
    .getElementById('timeSigPopupTimeSigTop')
    .addEventListener('change', syncDisabledSubdivisions);
  document
    .getElementById('timeSigPopupTimeSigBottom')
    .addEventListener('change', syncDisabledSubdivisions);
  // Done applies the staged choices. This runs before the generic handler above closes the
  // dialog (the button is the event target; the dialog sees it on the way up). The dropdowns are
  // re-synced from the app the next time the dialog opens.
  document.getElementById('grooveSetupModalDone').addEventListener('click', () => {
    applyStagedChoices(valuesOnOpen);
  });
  // Cancel: put the text fields back (the dropdowns are re-synced from the app on next open).
  document.getElementById('grooveSetupModalCancel').addEventListener('click', () => {
    writeTextFields(valuesOnOpen);
  });
}
