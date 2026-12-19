// The Book page builder (Mike's design, option A): a page of 4, 6 or 8 staffs (numbered exercises, one a line) for his books, each written
// one at a time in the normal editor. Opened by a hidden keyboard shortcut, Shift+B (capital B, for book; Mike's
// choice), so students never meet it. The strip
// above the sheet music (#bookBar) picks the exercise: the one being left is saved (the editor's link holds all of
// it), the one picked is loaded, or started blank, keeping the time signature and subdivision, so the whole page
// shares them. Its number is put in the exercise number box, so it shows circled. The page is kept in this
// browser (localStorage), so it survives a reload.

const STORAGE_KEY = 'gsBookPage';
// every exercise on the page is drawn this wide (in the music's own pixels), 1 or 2 bars alike: halfway between
// the two's natural widths, so 1-bar lines are a little looser and 2-bar lines a little tighter (Mike's pick)
const PAGE_RENDER_WIDTH = 600;

/**
 * @typedef {{title: string, subtitle: string, count: number, bars: number, current: number, active: boolean,
 *   exercises: Object<string, string>}} BookPage
 */

/**
 * Staffs on a page: 4, 6 or 8 (Mike's choice), one exercise each.
 * @param {any} count
 * @returns {number}
 */
export function cleanCount(count) {
  var n = parseInt(count, 10);
  return n === 4 || n === 6 ? n : 8;
}

/**
 * Bars on a line: a new exercise starts with 1 or 2 (Mike's choice; an exercise can still gain or lose measures).
 * @param {any} bars
 * @returns {number}
 */
export function cleanBars(bars) {
  var n = parseInt(bars, 10);
  return n === 1 ? 1 : 2;
}

/**
 * A new, empty page.
 * @param {string} title
 * @param {string} subtitle
 * @param {number} count 4, 6 or 8 exercises (staffs)
 * @param {number} [bars] 1 or 2 bars a new exercise starts with
 * @returns {BookPage}
 */
export function newBookPage(title, subtitle, count, bars) {
  return {
    title: String(title || '').trim(),
    subtitle: String(subtitle || '').trim(),
    count: cleanCount(count),
    bars: cleanBars(bars),
    current: 1,
    active: true,
    exercises: {},
  };
}

/**
 * The page with one exercise's link (its query string) saved.
 * @param {BookPage} page
 * @param {number} number
 * @param {string} query
 * @returns {BookPage}
 */
export function withExerciseSaved(page, number, query) {
  var exercises = Object.assign({}, page.exercises);
  exercises[number] = query;
  return Object.assign({}, page, { exercises: exercises });
}

/**
 * A page read back from storage, or null if there is none or it is not a page.
 * @param {string|null} text
 * @returns {BookPage|null}
 */
export function parseBookPage(text) {
  try {
    var page = JSON.parse(text || 'null');
    if (!page || typeof page !== 'object' || !page.exercises) return null;
    page.count = cleanCount(page.count);
    page.bars = cleanBars(page.bars);
    page.current = Math.min(Math.max(parseInt(page.current, 10) || 1, 1), page.count);
    return page;
  } catch (e) {
    console.debug('book page: not a page', e);
    return null;
  }
}

/** @param {any} writer the page's GrooveWriter */
export function initBookPage(writer) {
  var modal = document.getElementById('bookPageModal');
  var bar = document.getElementById('bookBar');
  if (!modal || !bar || !writer) return;

  var titleField = /** @type {HTMLInputElement} */ (document.getElementById('bookPageTitle'));
  var subtitleField = /** @type {HTMLInputElement} */ (document.getElementById('bookPageSubtitle'));
  var countButtons = modal.querySelectorAll('[data-count]');
  var barButtons = modal.querySelectorAll('[data-bars]');
  var stagedBars = 2;
  var continueButton = document.getElementById('bookPageContinue');
  var chips = document.getElementById('bookChips');
  var barTitle = document.getElementById('bookBarTitle');
  var stagedCount = 8;

  /** @type {BookPage|null} */
  var page = null;
  try {
    page = parseBookPage(window.localStorage.getItem(STORAGE_KEY));
  } catch (e) {
    console.debug('book page: storage unavailable', e);
    page = null;
  }

  function save() {
    try {
      if (page) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(page));
    } catch (e) {
      // private browsing: the page lasts until the tab closes
      console.debug('book page: not saved', e);
    }
  }

  function renderBar() {
    if (!page || !page.active) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    barTitle.textContent = page.title || 'Book page';
    var html = '';
    for (var n = 1; n <= page.count; n++) {
      html +=
        '<button type="button" class="bookChip' +
        (n === page.current ? ' on' : '') +
        '" data-exercise="' +
        n +
        '" aria-pressed="' +
        (n === page.current) +
        '" title="Exercise ' +
        n +
        '">' +
        n +
        '</button>';
    }
    chips.innerHTML = html;
    window.dispatchEvent(new Event('resize')); // the sheet music sits lower: let the layout re-measure
  }

  // the exercise on screen goes back into the page (the editor keeps its whole groove in the link)
  function rememberCurrent() {
    if (!page || !page.active) return;
    page = withExerciseSaved(page, page.current, window.location.search);
    save();
  }

  function setExerciseNumber(n) {
    var field = /** @type {HTMLInputElement|null} */ (document.getElementById('tuneExercise'));
    if (field) field.value = String(n);
    writer.refresh_ABC();
  }

  function showExercise(n) {
    if (!page) return;
    var query = page.exercises[n];
    if (query) {
      writer.loadNewGroove(query);
    } else {
      writer.startBlankGroove(page.bars); // keeps the time signature and subdivision: the page shares them
    }
    setExerciseNumber(n);
    page.current = n;
    save();
    renderBar();
  }

  chips.addEventListener('click', function (e) {
    var chip = /** @type {HTMLElement|null} */ (
      /** @type {HTMLElement} */ (e.target).closest('[data-exercise]')
    );
    if (!chip || !page) return;
    var n = parseInt(chip.getAttribute('data-exercise') || '1', 10);
    if (n === page.current) return;
    rememberCurrent();
    showExercise(n);
  });

  document.getElementById('bookBarDone').addEventListener('click', function () {
    rememberCurrent();
    if (page) page.active = false;
    save();
    renderBar();
  });

  function syncCount() {
    countButtons.forEach(function (b) {
      var on = cleanCount(b.getAttribute('data-count')) === stagedCount;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  countButtons.forEach(function (b) {
    b.addEventListener('click', function () {
      stagedCount = cleanCount(b.getAttribute('data-count'));
      syncCount();
    });
  });
  function syncBars() {
    barButtons.forEach(function (b) {
      var on = cleanBars(b.getAttribute('data-bars')) === stagedBars;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  barButtons.forEach(function (b) {
    b.addEventListener('click', function () {
      stagedBars = cleanBars(b.getAttribute('data-bars'));
      syncBars();
    });
  });

  function openDialog() {
    titleField.value = page ? page.title : '';
    subtitleField.value = page ? page.subtitle : '';
    stagedCount = page ? page.count : 8;
    stagedBars = page ? page.bars : 2;
    syncCount();
    syncBars();
    continueButton.hidden = !page;
    // the main (blue) button: Continue when there is a page to go back to, else Start
    document.getElementById('bookPageStart').className = page ? 'navModalCancel' : 'navModalDone';
    modal.classList.add('open');
  }

  // ---- the page preview (step 2): the whole page as it will print, laid out as Mike picked from a sample PDF:
  // every line one width (1 or 2 bars alike, drawn at one width so the notes are one size), centred, its number
  // circled at its left, as tall as on screen and level with the staff's middle. A tap on a line edits it.
  var preview = document.createElement('div');
  preview.id = 'bookPreview';
  preview.className = 'bookPreview';
  preview.hidden = true;
  preview.innerHTML =
    '<div class="bookPreviewTools"><button type="button" class="bookBarButton" id="bookPreviewBack"></button></div>' +
    '<div class="bookSheet" id="bookSheet"></div>';
  document.body.appendChild(preview);
  var sheet = /** @type {HTMLElement} */ (preview.querySelector('#bookSheet'));
  var backButton = /** @type {HTMLElement} */ (preview.querySelector('#bookPreviewBack'));

  function escapeHTML(text) {
    var div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // one exercise's sheet music, without its title, comment or number (the page has its own), two bars a line
  function exerciseSVG(query) {
    var gu = writer.myGrooveUtils;
    var groove = gu.getGrooveDataFromUrlString(query);
    groove.title = '';
    groove.author = '';
    groove.comments = '';
    groove.exerciseNumber = '';
    groove.showLegend = false;
    var svg = gu.renderABCtoSVG(gu.createABCFromGrooveData(groove, PAGE_RENDER_WIDTH, 2)).svg;
    // its notes keep no ids, so playing the editor never lights them up
    return svg.replace(/ id="abcNoteNum_[^"]*"/g, '');
  }

  // each number circle sized and placed against its own staff, in shares of the line, so any size keeps it
  function placeNumbers() {
    var lines = sheet.querySelectorAll('.bookLineMusic');
    lines.forEach(function (music) {
      var num = /** @type {HTMLElement} */ (music.querySelector('.bookNum'));
      var staff = Array.prototype.find.call(music.querySelectorAll('path'), function (path) {
        return /h\d{3}/.test(path.getAttribute('d') || '');
      });
      if (!num || !staff) return;
      var box = music.getBoundingClientRect();
      var r = staff.getBoundingClientRect();
      var size = (r.height * 26) / 24; // as on screen: a little taller than the staff
      var w = (size / box.width) * 100;
      num.style.width = w + '%';
      num.style.fontSize = ((size * 0.58) / box.width) * 100 + 'cqw';
      num.style.top = ((r.top + r.height / 2 - size / 2 - box.top) / box.height) * 100 + '%';
      num.style.left = -w * 1.6 + '%';
    });
    // an unwritten exercise's number: the same size and place across as the written ones'
    var first = /** @type {HTMLElement|null} */ (
      sheet.querySelector('.bookLineMusic:not(.empty) .bookNum')
    );
    sheet.querySelectorAll('.bookLineMusic.empty .bookNum').forEach(function (el) {
      var num = /** @type {HTMLElement} */ (el);
      if (!first) return;
      num.style.width = first.style.width;
      num.style.fontSize = first.style.fontSize;
      num.style.left = first.style.left;
    });
  }

  function showPreview() {
    if (!page) return;
    rememberCurrent();
    var rows = '';
    for (var n = 1; n <= page.count; n++) {
      var query = page.exercises[n];
      rows +=
        '<div class="bookLine" data-exercise="' +
        n +
        '" title="Edit exercise ' +
        n +
        '"><div class="bookLineMusic' +
        (query ? '' : ' empty') +
        '"><span class="bookNum">' +
        n +
        '</span>' +
        (query ? exerciseSVG(query) : '<span class="bookEmpty">Not written yet</span>') +
        '</div></div>';
    }
    sheet.innerHTML =
      '<div class="bookSheetInner"><div class="bookSheetTitle">' +
      escapeHTML(page.title) +
      '</div>' +
      (page.subtitle ? '<div class="bookSheetSub">' + escapeHTML(page.subtitle) + '</div>' : '') +
      '<div class="bookSheetLines">' +
      rows +
      '</div></div>';
    backButton.textContent = 'Back to exercise ' + page.current;
    preview.hidden = false;
    placeNumbers();
  }

  function hidePreview() {
    preview.hidden = true;
    sheet.innerHTML = '';
    writer.refresh_ABC(); // the editor's own sheet music drawn again, last
  }

  backButton.addEventListener('click', hidePreview);
  sheet.addEventListener('click', function (e) {
    var line = /** @type {HTMLElement|null} */ (
      /** @type {HTMLElement} */ (e.target).closest('[data-exercise]')
    );
    if (!line || !page) return;
    var n = parseInt(line.getAttribute('data-exercise') || '1', 10);
    hidePreview();
    if (n !== page.current) showExercise(n);
  });
  document.getElementById('bookBarPreview').addEventListener('click', showPreview);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !preview.hidden) hidePreview();
  });

  // Shift+B (a capital B) opens the dialog, unless a box is being typed in or another dialog is open
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'B' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    var target = /** @type {HTMLElement} */ (e.target);
    var tag = (target.tagName || '').toUpperCase();
    if (target.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT')
      return;
    if (document.querySelector('.navModal.open') || !preview.hidden) return;
    e.preventDefault();
    openDialog();
  });

  // Start a new page: exercise 1, blank (Undo brings back the groove that was there)
  document.getElementById('bookPageStart').addEventListener('click', function () {
    page = newBookPage(titleField.value, subtitleField.value, stagedCount, stagedBars);
    showExercise(1);
  });

  // Carry on with the saved page, at the exercise last worked on (its title and length may be changed here)
  continueButton.addEventListener('click', function () {
    if (!page) return;
    page.title = titleField.value.trim();
    page.subtitle = subtitleField.value.trim();
    page.count = stagedCount;
    page.bars = stagedBars; // for exercises not yet started; the written ones keep their length
    page.active = true;
    if (page.current > page.count) page.current = page.count;
    showExercise(page.current);
  });

  // keep the exercise on screen in the page when the tab is closed or hidden
  window.addEventListener('pagehide', rememberCurrent);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') rememberCurrent();
  });

  renderBar();
}
