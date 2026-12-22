// Time signature + subdivision sidebar (index.html #divisionSidebar; styling in css/modern.css).
//
// The sidebar keeps no state of its own. groove_writer.js already tracks the current subdivision as a
// `buttonSelected` class, and the ones that do not fit the time signature as a `disabled` class, on the
// <option id="subdivision_*"> elements of the Groove Setup dialog, and keeps #timeSigLabel current. This
// module mirrors those into the sidebar whenever they change (from the sidebar, the dialog, Undo or a
// loaded groove). The time signature tile opens Groove Setup; that is wired in js/hamburgerMenu.js.

const optionFor = (division) => document.getElementById('subdivision_' + division + 'ths');

function syncDivisionButtons(buttons) {
  for (const button of buttons) {
    const option = optionFor(button.dataset.division);
    const selected = Boolean(option && option.classList.contains('buttonSelected'));
    const disabled = Boolean(option && option.classList.contains('disabled'));
    button.classList.toggle('selected', selected);
    button.classList.toggle('disabled', disabled);
    button.setAttribute('aria-pressed', String(selected));
    button.setAttribute('aria-disabled', String(disabled));
  }
}

function syncTimeSignature() {
  const label = document.getElementById('timeSigLabel');
  const value = document.getElementById('sideTimeSigValue');
  if (label && value) value.innerHTML = label.innerHTML;
}

// "More" shows the less common subdivisions (quints, septs, 1/32, Custom; Mix only while in use); 1/8 and 1/16 are
// always there, and so is the selected one. Whether "More" was left open is remembered on this device.
const MORE_OPEN_KEY = 'gsSideMoreOpen';

function setMoreOpen(open) {
  const group = document.getElementById('sideMoreGroup');
  const more = document.getElementById('sideMore');
  if (!group || !more) return;
  group.classList.toggle('open', open);
  more.setAttribute('aria-expanded', String(open));
  try {
    window.localStorage.setItem(MORE_OPEN_KEY, open ? '1' : '0');
  } catch {
    // private browsing: just not remembered
  }
}

function moreWasOpen() {
  try {
    return window.localStorage.getItem(MORE_OPEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function initSidebarNav() {
  const sidebar = document.getElementById('divisionSidebar');
  if (!sidebar) return;
  const buttons = [...sidebar.querySelectorAll('.sideDivision')];

  const more = document.getElementById('sideMore');
  if (more) {
    more.addEventListener('click', () =>
      setMoreOpen(more.getAttribute('aria-expanded') !== 'true')
    );
    setMoreOpen(moreWasOpen());
  }

  // changeDivision alerts and bails out on a subdivision that does not fit; skip those quietly instead
  sidebar.addEventListener('click', (e) => {
    const button = e.target.closest('.sideDivision');
    if (!button || button.classList.contains('disabled')) return;
    const division = button.dataset.division; // a number, or 'custom' (a custom measure)
    window.myGrooveWriter.changeDivision(division === 'custom' ? 'custom' : parseInt(division, 10));
  });

  const observer = new MutationObserver(() => {
    syncDivisionButtons(buttons);
    syncTimeSignature();
  });
  for (const button of buttons) {
    const option = optionFor(button.dataset.division);
    if (option) observer.observe(option, { attributes: true, attributeFilter: ['class'] });
  }
  const label = document.getElementById('timeSigLabel');
  if (label) observer.observe(label, { childList: true, subtree: true, characterData: true });

  syncDivisionButtons(buttons);
  syncTimeSignature();
}
