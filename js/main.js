// ES-module entry point for the Groove Scribe authoring app (index.html).
//
// Historically index.html loaded groove_writer/groove_utils/grooves as classic
// <script> tags and built its dynamic DOM at parse time with document.write()
// against the synchronous globals. Under native ES modules (which are deferred),
// that no longer works, so this module owns the bootstrap: it imports the app,
// re-exposes the public API on window for the inline HTML onclick handlers, and
// builds the same dynamic DOM into placeholder containers after parse.

import { GrooveWriter } from './groove_writer.js';
import { GrooveUtils } from './groove_utils.js';
import { grooves } from './grooves.js';
import { buildNoteMenusHTML } from './viewHtml.js';
import { initHamburgerMenu } from './hamburgerMenu.js';
import { initScreenOrientation } from './screenOrientation.js';
import { initSidebarNav } from './sidebarNav.js';
import { initEmbedFrame } from './embedFrame.js';
import { initCountScreen } from './countScreen.js';
import { initGridHelp } from './gridHelp.js';
import { initShortcutSheet } from './shortcutSheet.js';
import { getBrowserInfo } from './browserInfo.js';
import { initPlayerAlign } from './playerAlign.js';

// Inline HTML handlers (onclick="myGrooveWriter.…") and other consumers still
// reference these as globals, so expose them on window.
window.GrooveWriter = GrooveWriter;
window.GrooveUtils = GrooveUtils;
window.grooves = grooves;

const myGrooveWriter = new GrooveWriter();
window.myGrooveWriter = myGrooveWriter;
const utils = myGrooveWriter.myGrooveUtils;

// Conditional stylesheets (previously injected via document.write in <head>).
function addStylesheet(href) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.type = 'text/css';
  link.href = href;
  document.head.appendChild(link);
}
if (utils.grooveDBAuthoring) {
  addStylesheet('css/grooveDB_authoring.css');
}
if (utils.debugMode) {
  addStylesheet('css/groove_debug.css');
}

// Replace a placeholder element with real markup (exact replacement, no wrapper).
function replaceSlot(id, html) {
  const el = document.getElementById(id);
  if (el) el.outerHTML = html;
}
// Fill a container element's contents (matches document.write into that element).
function fillContainer(id, html) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

// Conditional left-nav buttons.
if (!utils.grooveDBAuthoring) {
  replaceSlot(
    'viewEditSwitchSlot',
    '<span class="menuItem" id="viewEditButton" onclick="myGrooveWriter.swapViewEditMode();">' +
      '<span class="menuIcon"><i class="fa fa-book"></i></span>' +
      '<span class="menuLabel" id="view-edit-switch">Edit mode</span></span>'
  );
}

// Dynamic content regions previously built with document.write.
fillContainer('noteMenusSlot', buildNoteMenusHTML());
fillContainer('PermutationOptions', myGrooveWriter.HTMLforPermutationOptions());

// The "g" logo starts GrooveScribe afresh: this page with nothing in the link, as on a first visit
// (a blank grid, default settings). Back returns to the groove the user was on.
document.getElementById('logoIconUpperLeft').href = window.location.pathname;

let gridHTML = '';
for (let m = 1; m <= myGrooveWriter.numberOfMeasures(); m++) {
  gridHTML += myGrooveWriter.HTMLforStaffContainer(m, (m - 1) * myGrooveWriter.notesPerMeasure());
}
fillContainer('measureContainer', gridHTML);

fillContainer('grooveListWrapper', grooves.getGroovesAsHTML());

// Initialize the notes/player once the page has fully loaded (matches the
// original window.onload handler).
initHamburgerMenu();
initScreenOrientation();
initSidebarNav();
initEmbedFrame();

// Bottom action row: its Download and Clear buttons open a small menu just above the button (the hamburger's
// menus open beside their menu item instead). Shown through GrooveUtils' context-menu machinery, so click-away
// closing works like every other menu.
function openMenuAbove(event, menuId, buttonId) {
  if (event) event.stopPropagation();
  const menu = document.getElementById(menuId);
  const button = document.getElementById(buttonId);
  if (!menu || !button) return;
  if (utils.visible_context_menu === menu) {
    utils.hideContextMenu(menu);
    return;
  }
  utils.showContextMenu(menu);
  const rect = button.getBoundingClientRect();
  menu.style.left =
    Math.max(8, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = Math.max(8, rect.top - menu.offsetHeight - 8) + 'px';
}
window.gsBottomRow = {
  openDownloadMenu(event) {
    openMenuAbove(event, 'downloadContextMenu', 'bottomDownload');
  },
  // Clear asks whether the text goes too; with no text there is nothing to ask, so it clears at once
  clear(event) {
    if (myGrooveWriter.hasText()) openMenuAbove(event, 'clearContextMenu', 'bottomClear');
    else myGrooveWriter.clearNotes();
  },
};

// each start-up step on its own, so one that fails (a link something can't read) leaves the rest working
function startUpStep(name, step) {
  try {
    step();
  } catch (error) {
    console.error('GrooveScribe start-up: ' + name, error);
  }
}

window.addEventListener('load', function () {
  startUpStep('editor', () => myGrooveWriter.runsOnPageLoad());
  startUpStep('count screen', () => initCountScreen(myGrooveWriter)); // after the player is built
  startUpStep('volume', () => myGrooveWriter.showPlayerVolume()); // the gear menu's Volume, as kept from last time
  startUpStep('click sound', () => myGrooveWriter.showClickSound()); // and Mike's count, ticked if chosen here
  startUpStep('grid help', () => initGridHelp(myGrooveWriter));
  startUpStep('shortcut sheet', () => initShortcutSheet(getBrowserInfo().platform));
  startUpStep('player alignment', () => initPlayerAlign()); // after the player is built
});
