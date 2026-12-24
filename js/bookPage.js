// The Book page builder (Mike's design, option A): a page of 4, 6 or 8 staffs (numbered exercises, one a line) for his books, each written
// one at a time in the normal editor. Opened by a hidden keyboard shortcut, Ctrl+Alt+B (Control+Option+B on a Mac; B for book; Mike's
// choice), so students never meet it. The strip
// above the sheet music (#bookBar) picks the exercise: the one being left is saved (the editor's link holds all of
// it), the one picked is loaded, or started blank, keeping the time signature and subdivision, so the whole page
// shares them. Its number is put in the exercise number box, so it shows circled. The page is kept in this
// browser (localStorage), so it survives a reload.

import { withExerciseNumber } from './urlSerialization.js';
import { dragToMove } from './dragToMove.js';

const STORAGE_KEY = 'gsBookPage'; // a single page, from before books: read once, then kept in the book
const BOOK_KEY = 'gsBook';
// the address the page opened with, read when this module loads, before the editor rewrites it with its groove:
// a page link's ?Book= part is in it
const OPENING_SEARCH = typeof location === 'undefined' ? '' : location.search;
// every exercise on the page is drawn this wide (in the music's own pixels), 1 or 2 bars alike: halfway between
// the two's natural widths, so 1-bar lines are a little looser and 2-bar lines a little tighter (Mike's pick)
const PAGE_RENDER_WIDTH = 600;
// how wide a line of music is, as a share of the page inside its margins (modern.css, .bookLineMusic); and on a page too
// full for that, the least space between two lines, as a share of the page's width (0.1in on paper)
const LINE_WIDTH = 79.4;
const LEAST_GAP = 1.2;
// where a page's number goes, level with the logo: 'right' (under the staffs' end), 'left' (under the exercise
// numbers) or 'outside' (odd pages right, even pages left, as a book opens)
const PAGE_NUMBER_SIDE = 'outside';

// Mike's MikesLessons.com logo mark (the dotted "M" from the site's icon), drawn again as dots so it prints sharp;
// at the bottom of every book page, in black (Mike's pick)
const MARK_DOTS = [
  [4.9, 4.9],
  [43.1, 4.9],
  [4.9, 17.6],
  [24, 17.6],
  [43.1, 17.6],
  [4.9, 30.4],
  [24, 30.4],
  [43.1, 30.4],
  [4.9, 43.1],
  [24, 43.1],
  [43.1, 43.1],
];
function markSVG(attrs, fill) {
  return (
    '<svg ' +
    attrs +
    ' viewBox="0 0 48 48">' +
    MARK_DOTS.map(function (d) {
      return '<circle cx="' + d[0] + '" cy="' + d[1] + '" r="4.9" fill="' + fill + '"/>';
    }).join('') +
    '</svg>'
  );
}

/**
 * @typedef {{title: string, subtitle: string, count: number, bars: number, current: number, active: boolean,
 *   exercises: Object<string, string>}} BookPage
 */

/**
 * Staffs on a page: 4, 6 or 8 (Mike's choice), one exercise each; 6 unless asked (Mike's default).
 * @param {any} count
 * @returns {number}
 */
export function cleanCount(count) {
  var n = parseInt(count, 10);
  return n === 4 || n === 8 ? n : 6;
}

/**
 * Bars on a line: a new exercise starts with 1 or 2 (Mike's choice; an exercise can still gain or lose measures);
 * 1 unless asked (Mike's default).
 * @param {any} bars
 * @returns {number}
 */
export function cleanBars(bars) {
  var n = parseInt(bars, 10);
  return n === 2 ? 2 : 1;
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
 * The exercise a blank one can start from: the last one written before it on the page, else the next one after it, or
 * 0 if there is none.
 * @param {BookPage} page
 * @param {(query: string|undefined) => boolean} isWritten whether an exercise's link has notes in it
 * @returns {number}
 */
export function exerciseToCopy(page, isWritten) {
  for (var before = page.current - 1; before >= 1; before--)
    if (isWritten(page.exercises[before])) return before;
  for (var after = page.current + 1; after <= page.count; after++)
    if (isWritten(page.exercises[after])) return after;
  return 0;
}

/**
 * An exercise's link for another exercise to start from: all of it but its title and its comment, which are about
 * that exercise (a note left on by mistake would be printed).
 * @param {string} query
 * @param {number} number the number of the exercise it goes into
 * @returns {string}
 */
export function copiedExercise(query, number) {
  var parts = query
    .replace(/^\?/, '')
    .split('&')
    .filter(function (part) {
      return !/^(Title|Comments)=/i.test(part);
    });
  return withExerciseNumber('?' + parts.join('&'), number);
}

// where the one at `place` is once the one at `from` has moved to `to`, those between making room
function placeAfterMove(place, from, to) {
  if (place === from) return to;
  if (from < place && to >= place) return place - 1;
  if (from > place && to <= place) return place + 1;
  return place;
}

/**
 * The page with one exercise moved to another place, those between making room (Mike's pick: it is dragged there).
 * Every exercise takes its new number, and the one being worked on is still that one.
 * @param {BookPage} page
 * @param {number} from
 * @param {number} to
 * @returns {BookPage}
 */
export function withExerciseMoved(page, from, to) {
  if (from === to || Math.min(from, to) < 1 || Math.max(from, to) > page.count) return page;
  var queries = [];
  for (var n = 1; n <= page.count; n++) queries.push(page.exercises[n]);
  queries.splice(to - 1, 0, queries.splice(from - 1, 1)[0]);
  var exercises = Object.assign({}, page.exercises); // (with those past the end of a page made shorter)
  queries.forEach(function (query, i) {
    if (query) exercises[i + 1] = withExerciseNumber(query, i + 1);
    else delete exercises[i + 1];
  });
  return Object.assign({}, page, {
    exercises: exercises,
    current: placeAfterMove(page.current, from, to),
  });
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

/**
 * The whole page in a link's ?Book= part (step 3): its title, subtitle, staffs, bars and every exercise's link, as
 * base64url of their JSON, so the link opens the page on any computer.
 * @param {BookPage} page
 * @returns {string}
 */
export function encodeBookPage(page) {
  var json = JSON.stringify(pageData(page));
  var bytes = new TextEncoder().encode(json);
  var binary = '';
  bytes.forEach(function (b) {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

/**
 * A page from a link's ?Book= part, open at exercise 1, or null if it is not one.
 * @param {string|null} code
 * @returns {BookPage|null}
 */
export function decodeBookPage(code) {
  try {
    var binary = atob(
      String(code || '')
        .replace(/-/g, '+')
        .replace(/_/g, '/')
    );
    var bytes = Uint8Array.from(binary, function (c) {
      return c.charCodeAt(0);
    });
    return pageFromData(JSON.parse(new TextDecoder().decode(bytes)));
  } catch (e) {
    console.debug('book page: not a page link', e);
    return null;
  }
}

/**
 * A page as plain data (title, subtitle, staffs, bars, every exercise's link), as page links and book files keep it.
 * @param {BookPage} page
 * @returns {{t: string, s: string, c: number, b: number, e: string[]}}
 */
function pageData(page) {
  var exercises = [];
  for (var n = 1; n <= page.count; n++) exercises.push(page.exercises[n] || '');
  return { t: page.title, s: page.subtitle, c: page.count, b: page.bars, e: exercises };
}

/**
 * A page from its plain data, open at exercise 1, or null if it is not one.
 * @param {any} data
 * @returns {BookPage|null}
 */
function pageFromData(data) {
  if (!data || !Array.isArray(data.e)) return null;
  var page = newBookPage(data.t, data.s, data.c, data.b);
  data.e.slice(0, page.count).forEach(function (query, i) {
    if (typeof query === 'string' && query) page.exercises[i + 1] = query;
  });
  return page;
}

/**
 * @typedef {{title: string, current: number, pages: BookPage[]}} Book
 */

/**
 * A book: its title and its pages in order (Mike's book project); current is the page being worked on (0 = the
 * first).
 * @param {string} title
 * @param {BookPage[]} [pages]
 * @returns {Book}
 */
export function newBook(title, pages) {
  return { title: String(title || '').trim(), current: 0, pages: pages || [] };
}

/**
 * A book read back from storage, or null. A single page saved before there were books becomes a book of one page.
 * @param {string|null} bookText
 * @param {string|null} [pageText]
 * @returns {Book|null}
 */
export function parseBook(bookText, pageText) {
  try {
    var data = JSON.parse(bookText || 'null');
    if (data && Array.isArray(data.pages)) {
      var pages = data.pages
        .map(function (text) {
          return parseBookPage(JSON.stringify(text));
        })
        .filter(Boolean);
      if (!pages.length) return null;
      var book = newBook(data.title, pages);
      book.current = Math.min(Math.max(parseInt(data.current, 10) || 0, 0), pages.length - 1);
      return book;
    }
  } catch (e) {
    console.debug('book: not a book', e);
  }
  var page = parseBookPage(pageText || null);
  return page ? newBook('', [page]) : null;
}

/**
 * The book as a file's text (a book file, .gsbook: JSON), to keep, back up or open on another computer.
 * @param {Book} book
 * @returns {string}
 */
export function encodeBookFile(book) {
  return JSON.stringify({
    groovescribeBook: 1,
    title: book.title,
    pages: book.pages.map(pageData),
  });
}

/**
 * A book from a book file's text, at its first page, or null if the text is not one.
 * @param {string} text
 * @returns {Book|null}
 */
export function decodeBookFile(text) {
  try {
    var data = JSON.parse(text);
    if (!data || !Array.isArray(data.pages)) return null;
    var pages = data.pages.map(pageFromData).filter(Boolean);
    return pages.length ? newBook(data.title, pages) : null;
  } catch (e) {
    console.debug('book: not a book file', e);
    return null;
  }
}

/**
 * The book with one page moved (up or down a place), the page being worked on following it.
 * @param {Book} book
 * @param {number} from
 * @param {number} to
 * @returns {Book}
 */
export function withPageMoved(book, from, to) {
  if (to < 0 || to >= book.pages.length || from === to) return book;
  var pages = book.pages.slice();
  var moved = pages.splice(from, 1)[0];
  pages.splice(to, 0, moved);
  return Object.assign({}, book, {
    pages: pages,
    current: placeAfterMove(book.current, from, to),
  });
}

/**
 * The book with a copy of one of its pages right after it, the copy being the page worked on (Mike: a second page of
 * variations starts from a finished one).
 * @param {Book} book
 * @param {number} place
 * @returns {Book}
 */
export function withPageDuplicated(book, place) {
  var original = book.pages[place];
  var copy = Object.assign({}, original, { exercises: Object.assign({}, original.exercises) });
  var pages = book.pages.slice();
  pages.splice(place + 1, 0, copy);
  return Object.assign({}, book, { pages: pages, current: place + 1 });
}

/**
 * Text squeezed (deflate) into base64url, for a book link short enough to bookmark.
 * @param {string} text
 * @returns {Promise<string>}
 */
function squeeze(text) {
  var stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Response(stream).arrayBuffer().then(function (buffer) {
    var binary = '';
    new Uint8Array(buffer).forEach(function (b) {
      binary += String.fromCharCode(b);
    });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  });
}

/**
 * The text back from a squeezed link code.
 * @param {string} code
 * @returns {Promise<string>}
 */
function unsqueeze(code) {
  try {
    var binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    var bytes = Uint8Array.from(binary, function (c) {
      return c.charCodeAt(0);
    });
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  } catch (e) {
    return Promise.reject(e); // (a link cut short: not a book; the page carries on)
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
  var stagedBars = cleanBars(null);
  var continueButton = document.getElementById('bookPageContinue');
  var chips = document.getElementById('bookChips');
  var copyButton = document.getElementById('bookBarCopy');
  var barTitle = document.getElementById('bookBarTitle');
  var stagedCount = cleanCount(null);

  var bookTitleField = /** @type {HTMLInputElement} */ (document.getElementById('bookTitle'));

  // the book (its pages in order) and the page being worked on, which is always the book's current page
  /** @type {Book|null} */
  var book = null;
  try {
    book = parseBook(
      window.localStorage.getItem(BOOK_KEY),
      window.localStorage.getItem(STORAGE_KEY)
    );
  } catch (e) {
    console.debug('book page: storage unavailable', e);
    book = null;
  }
  /** @type {BookPage|null} */
  var page = book ? book.pages[book.current] : null;

  function save() {
    if (!page) return;
    if (!book) book = newBook('', [page]);
    book.pages[book.current] = page;
    try {
      window.localStorage.setItem(BOOK_KEY, JSON.stringify(book));
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      // private browsing: the book lasts until the tab closes
      console.debug('book page: not saved', e);
    }
  }

  // a page added at the end of the book (a new book if there is none) and made the one being worked on
  function addPage(newPage) {
    if (!book) book = newBook('', []);
    book.pages.push(newPage);
    book.current = book.pages.length - 1;
    page = newPage;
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
        ' (drag to move it)">' +
        n +
        '</button>';
    }
    chips.innerHTML = html;
    showCopyButton();
    window.dispatchEvent(new Event('resize')); // the sheet music sits lower: let the layout re-measure
  }

  // Copy exercise 5, beside the numbers (Mike's pick): only while the exercise on screen is blank, so a variation
  // starts from the exercise before it and just what differs needs writing. It goes once there are notes.
  function showCopyButton() {
    var from =
      page && page.active && !isWritten(window.location.search)
        ? exerciseToCopy(page, isWritten)
        : 0;
    copyButton.hidden = !from;
    copyButton.textContent = from ? 'Copy exercise ' + from : '';
  }
  writer.bookPageGrooveChanged = showCopyButton;

  copyButton.addEventListener('click', function () {
    var from = page ? exerciseToCopy(page, isWritten) : 0;
    if (!from) return;
    // one undo step: Undo makes the exercise blank again
    writer.loadNewGroove(copiedExercise(page.exercises[from], page.current), true);
    setExerciseNumber(page.current); // (if the one copied had lost its number)
    rememberCurrent();
  });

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

  // keepUndo: Undo may still bring back the groove that was on screen (Start new page); otherwise Undo starts at
  // the exercise shown, so it can't bring another exercise's groove into this one (it would be saved over it)
  function showExercise(n, keepUndo) {
    if (!page) return;
    var query = page.exercises[n];
    if (query) {
      writer.loadNewGroove(query, true); // with its permutation, if it was written in one
    } else {
      writer.startBlankGroove(page.bars); // keeps the time signature and subdivision: the page shares them
    }
    setExerciseNumber(n);
    if (!keepUndo && writer.startUndoHistoryHere) writer.startUndoHistoryHere();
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

  // An exercise dragged to another place on the page, by its number here or its line in the preview (Mike's pick):
  // every exercise takes its new number, the one on screen too (Undo goes on taking back its notes, not the move)
  function moveExercise(from, to) {
    if (!page || !page.active) return;
    rememberCurrent();
    var number = page.current;
    page = withExerciseMoved(page, from, to);
    if (page.current !== number) writer.renumberExercise(page.current);
    rememberCurrent();
    renderBar();
  }
  dragToMove(chips, '.bookChip', false, function (from, to) {
    moveExercise(from + 1, to + 1);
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

  // fresh: for a new page (its title and subtitle start empty; the staffs and bars carry over)
  function openDialog(fresh) {
    bookTitleField.value = book ? book.title : '';
    titleField.value = page && !fresh ? page.title : '';
    subtitleField.value = page && !fresh ? page.subtitle : '';
    stagedCount = page ? page.count : cleanCount(null);
    stagedBars = page ? page.bars : cleanBars(null);
    syncCount();
    syncBars();
    continueButton.hidden = !page || Boolean(fresh);
    // the main (blue) button: Continue when there is a page to go back to, else Start
    document.getElementById('bookPageStart').className =
      page && !fresh ? 'navModalCancel' : 'navModalDone';
    modal.classList.add('open');
  }

  // ---- the page preview (step 2): the whole page as it will print, laid out as Mike picked from a sample PDF:
  // every line one width (1 or 2 bars alike, drawn at one width so the notes are one size), centred, its number
  // circled at its left, as tall as on screen and level with the staff's middle. A tap on a line edits it, and it
  // can be dragged to another place on the page.
  var preview = document.createElement('div');
  preview.id = 'bookPreview';
  preview.className = 'bookPreview';
  preview.hidden = true;
  preview.innerHTML =
    '<div class="bookPreviewTools">' +
    '<button type="button" class="bookBarButton" id="bookPreviewBack"></button>' +
    '<button type="button" class="bookBarButton" id="bookPreviewPrint">Print / PDF</button>' +
    '<button type="button" class="bookBarButton" id="bookPreviewPicture">Download picture</button>' +
    '<button type="button" class="bookBarButton bookBarBlue" id="bookPreviewLink">Copy page link</button>' +
    '<button type="button" class="bookBarButton bookBarBlue" id="bookPreviewBook">Export book PDF</button>' +
    '</div>' +
    '<div class="bookPages" id="bookPages"></div>' +
    '<div class="bookSheet" id="bookSheet"></div>' +
    '<input type="file" id="bookFileInput" accept=".gsbook,.json,application/json" hidden>';
  document.body.appendChild(preview);
  var sheet = /** @type {HTMLElement} */ (preview.querySelector('#bookSheet'));
  var backButton = /** @type {HTMLElement} */ (preview.querySelector('#bookPreviewBack'));
  var pagesColumn = /** @type {HTMLElement} */ (preview.querySelector('#bookPages'));

  function escapeHTML(text) {
    var div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // an exercise with a note in it (one only visited is still blank: "Not written yet", like one never opened)
  function isWritten(query) {
    if (!query) return false;
    var groove = writer.myGrooveUtils.getGrooveDataFromUrlString(query);
    var rows = [
      groove.hh_array,
      groove.snare_array,
      groove.kick_array,
      groove.sticking_array,
    ].concat(groove.toms_array || []);
    return rows.some(function (row) {
      return (row || []).some(Boolean);
    });
  }

  // one exercise as the page shows it: its sheet music, two bars a line, without its title or number (the page has its
  // own), and its comment as a note under the staff (Mike's pick)
  function exerciseHTML(query, fontPrefix) {
    var gu = writer.myGrooveUtils;
    var groove = gu.getGrooveDataFromUrlString(query);
    var note = groove.comments.trim();
    groove.title = '';
    groove.author = '';
    groove.comments = '';
    groove.exerciseNumber = '';
    groove.showLegend = false;
    var svg = gu.renderABCtoSVG(gu.createABCFromGrooveData(groove, PAGE_RENDER_WIDTH, 2)).svg;
    return (
      svg
        .replace(/ id="abcNoteNum_[^"]*"/g, '') // its notes keep no ids, so playing the editor never lights them up
        // each drawing calls its fonts .f1_1, .f2_1 ... in styles that reach the whole document (the editor, or every
        // page of the book's PDF), where the last one wins: names of its own keep its letters as they are
        .replace(/\bf(\d+_\d+)\b/g, fontPrefix + 'f$1') +
      (note ? '<div class="bookNote">' + escapeHTML(note) + '</div>' : '')
    );
  }

  // A page too full for the paper (8 staffs with stickings over them and notes under them) is drawn closer, so it still
  // prints whole: the blank space inside the drawings goes, which leaves the lines evenly spaced, and if that isn't
  // enough the music gets a little smaller, every line alike, so the notes stay one size. A page with room is as it was.
  function fitSheet() {
    var area = /** @type {HTMLElement} */ (sheet.querySelector('.bookSheetLines'));
    var heights = function (selector) {
      var sum = 0;
      area.querySelectorAll(selector).forEach(function (el) {
        sum += el.getBoundingClientRect().height;
      });
      return sum;
    };
    var room = function () {
      return area.getBoundingClientRect().height - parseFloat(getComputedStyle(area).paddingBottom);
    };
    if (area.querySelector('.bookNote')) area.classList.add('noted');
    if (heights('.bookLineMusic') <= room()) return;
    area.classList.add('full');
    /** @type {NodeListOf<HTMLElement>} */
    var lines = area.querySelectorAll('.bookLineMusic');
    lines.forEach(trimBlank);
    var gaps = ((lines.length + 1) * LEAST_GAP * sheet.getBoundingClientRect().width) / 100;
    var scale =
      (room() - gaps - heights('.bookLineMusic.empty')) / heights('.bookLineMusic:not(.empty)');
    if (scale >= 1) return;
    lines.forEach(function (music) {
      music.style.width = LINE_WIDTH * scale + '%';
    });
  }

  // how much of a drawing is blank over and under what it shows
  function blankIn(svg) {
    var box = svg.getBoundingClientRect();
    var top = box.bottom;
    var bottom = box.top;
    svg.querySelectorAll('path, use, text').forEach(function (shape) {
      var r = shape.getBoundingClientRect();
      if (!r.width && !r.height) return; // (a shape only defined there)
      top = Math.min(top, r.top);
      bottom = Math.max(bottom, r.bottom);
    });
    return { over: top - box.top, under: box.bottom - bottom };
  }

  // take that in on one line of the page, as shares of its width, so any size keeps it; an exercise of more than two
  // bars has a drawing for every two, which keep a little space between them
  function trimBlank(music) {
    var width = music.getBoundingClientRect().width;
    var drawings = Array.from(music.querySelectorAll('svg'));
    var blanks = drawings.map(blankIn);
    drawings.forEach(function (svg, i) {
      var under = blanks[i].under;
      if (blanks[i + 1])
        under = Math.max(0, under + blanks[i + 1].over - (width * LEAST_GAP) / 100);
      svg.style.marginTop = i ? '' : (-blanks[i].over / width) * 100 + '%';
      svg.style.marginBottom = (-under / width) * 100 + '%';
    });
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
    // the title and subtitle start where the numbers do (Mike), measured on screen and kept as a share of the page's
    // width, so print and the picture follow
    var anyNum = sheet.querySelector('.bookNum');
    var heads = sheet.querySelectorAll('.bookSheetTitle, .bookSheetSub');
    if (!anyNum || !heads.length) return;
    heads.forEach(function (el) {
      /** @type {HTMLElement} */ (el).style.marginLeft = '0';
    });
    var shift =
      ((anyNum.getBoundingClientRect().left - heads[0].getBoundingClientRect().left) /
        sheet.getBoundingClientRect().width) *
      100;
    heads.forEach(function (el) {
      /** @type {HTMLElement} */ (el).style.marginLeft = Math.max(0, shift) + 'cqw';
    });
    // the page number: at the left, centred under the exercise numbers; at the right, it ends where the staffs end
    // (their closing bar line)
    var pageNum = /** @type {HTMLElement|null} */ (sheet.querySelector('.bookPageNum'));
    if (!pageNum) return;
    var sheetBox = sheet.getBoundingClientRect();
    // at the left it is centred under the exercise numbers' circles (Mike)
    var circle = anyNum.getBoundingClientRect();
    pageNum.style.left = pageNum.classList.contains('left')
      ? ((circle.left +
          circle.width / 2 -
          pageNum.getBoundingClientRect().width / 2 -
          sheetBox.left) /
          sheetBox.width) *
          100 +
        'cqw'
      : '';
    var staffEnd = staffRight();
    pageNum.style.right =
      staffEnd && !pageNum.classList.contains('left')
        ? ((sheetBox.right - staffEnd) / sheetBox.width) * 100 + 'cqw'
        : '';
  }

  // where the staffs end on the sheet (their right edge), or 0 if none is written
  function staffRight() {
    var right = 0;
    sheet.querySelectorAll('.bookLineMusic:not(.empty) path').forEach(function (path) {
      if (/h\d{3}/.test(path.getAttribute('d') || ''))
        right = Math.max(right, path.getBoundingClientRect().right);
    });
    return right;
  }

  // one page laid out on the sheet, as it prints
  function renderSheet(pg) {
    var rows = '';
    for (var n = 1; n <= pg.count; n++) {
      var query = pg.exercises[n];
      var written = isWritten(query);
      rows +=
        '<div class="bookLine" data-exercise="' +
        n +
        '" title="Click to edit exercise ' +
        n +
        ', or drag it to move it"><div class="bookLineMusic' +
        (written ? '' : ' empty') +
        '"><span class="bookNum">' +
        n +
        '</span>' +
        (written
          ? exerciseHTML(query, 'p' + pageNumber(pg) + 'ex' + n)
          : '<span class="bookEmpty">Not written yet</span>') +
        '</div></div>';
    }
    sheet.innerHTML =
      '<div class="bookSheetInner"><div class="bookSheetTitle">' +
      escapeHTML(pg.title) +
      '</div>' +
      (pg.subtitle ? '<div class="bookSheetSub">' + escapeHTML(pg.subtitle) + '</div>' : '') +
      '<div class="bookSheetLines">' +
      rows +
      '</div></div>' +
      markSVG('class="bookMark" aria-hidden="true"', 'currentColor') +
      pageNumberHTML(pg);
    fitSheet();
    placeNumbers();
  }

  function pageNumber(pg) {
    return Math.max(1, book ? book.pages.indexOf(pg) + 1 : 1);
  }

  // the page's number in the book, at the bottom, level with the logo: on the outside corner, as a book opens
  // (odd pages at the right, even at the left)
  function pageNumberHTML(pg) {
    var n = pageNumber(pg);
    var left = PAGE_NUMBER_SIDE === 'left' || (PAGE_NUMBER_SIDE === 'outside' && n % 2 === 0);
    return '<div class="bookPageNum' + (left ? ' left' : '') + '">' + n + '</div>';
  }

  // every page drawn as it prints (pageSVG), kept until the page changes, for the thumbnails and the book's PDF.
  // Each is laid out on the sheet in turn (in one go, so nothing flickers), then the page being worked on goes back.
  /** @type {Object<string, string>} */
  var pictures = {};
  function pagePictures() {
    if (!book) return [];
    var drawn = false;
    var out = book.pages.map(function (pg, i) {
      var key = i + ':' + JSON.stringify(pageData(pg)); // its place too: the page number is drawn on it
      if (!pictures[key]) {
        renderSheet(pg);
        pictures[key] = pageSVG();
        drawn = true;
      }
      return pictures[key];
    });
    if (drawn && page) renderSheet(page);
    return out;
  }

  // the column of pages beside the preview (Mike's pick, option B): each page small, the one being worked on
  // outlined, with its tools; a tap on another page opens it; + New page adds one
  // the page being worked on: move it up or down, duplicate it, or delete it
  function thumbTools(i) {
    var first = i === 0 ? ' disabled' : '';
    var last = i === book.pages.length - 1 ? ' disabled' : '';
    return (
      '<div class="bookThumbTools">' +
      '<button type="button" data-move="-1" aria-label="Move page up"' +
      first +
      '>&uarr;</button>' +
      '<button type="button" data-move="1" aria-label="Move page down"' +
      last +
      '>&darr;</button></div>' +
      '<div class="bookThumbTools">' +
      '<button type="button" data-duplicate aria-label="Duplicate page">Duplicate</button>' +
      '<button type="button" data-delete aria-label="Delete page">Delete</button></div>'
    );
  }

  function renderPages() {
    if (!book) return;
    var svgs = pagePictures();
    var html =
      '<div class="bookPagesTitle">' +
      escapeHTML(book.title || 'My book') +
      '</div><div class="bookThumbs">';
    book.pages.forEach(function (pg, i) {
      var on = i === book.current;
      html +=
        '<div class="bookThumb' +
        (on ? ' on' : '') +
        '" data-page="' +
        i +
        '"><img alt="" src="data:image/svg+xml;charset=utf-8,' +
        encodeURIComponent(svgs[i]) +
        '"><div class="bookThumbName">' +
        (i + 1) +
        '. ' +
        escapeHTML(pg.title || 'Untitled') +
        '</div>' +
        (on ? thumbTools(i) : '') +
        '</div>';
    });
    html +=
      '</div><button type="button" class="bookPagesAdd" id="bookPagesAdd">+ New page</button>' +
      '<div class="bookPagesFile">' +
      '<button type="button" id="bookFileSave">Save book file</button>' +
      '<button type="button" id="bookFileOpen">Open book file</button>' +
      '<button type="button" id="bookLinkCopy">Copy book link</button></div>';
    pagesColumn.innerHTML = html;
    var current = pagesColumn.querySelector('.bookThumb.on');
    if (current) current.scrollIntoView({ block: 'nearest' });
  }

  function showPreview() {
    if (!page) return;
    rememberCurrent();
    preview.hidden = false;
    renderSheet(page);
    renderPages();
    backButton.textContent = 'Back to exercise ' + page.current;
  }

  // open another page of the book: its exercise last worked on goes into the editor
  function openPage(i) {
    if (!book || !book.pages[i]) return;
    rememberCurrent();
    book.current = i;
    page = book.pages[i];
    showExercise(page.current);
    showPreview();
  }

  // a copy of the page right after it, opened, to turn into a second page of variations (Mike's pick)
  function duplicateCurrentPage() {
    rememberCurrent();
    book = withPageDuplicated(book, book.current);
    page = book.pages[book.current];
    showExercise(page.current);
    showPreview();
  }

  function deleteCurrentPage() {
    if (!book) return;
    if (
      !window.confirm('Delete page ' + (book.current + 1) + " from the book? This can't be undone.")
    )
      return;
    book.pages.splice(book.current, 1);
    if (!book.pages.length) {
      book = null;
      page = null;
      try {
        window.localStorage.removeItem(BOOK_KEY);
      } catch (err) {
        console.debug('book page: storage unavailable', err);
      }
      hidePreview();
      renderBar();
      return;
    }
    book.current = Math.min(book.current, book.pages.length - 1);
    page = book.pages[book.current];
    showExercise(page.current);
    showPreview();
  }

  pagesColumn.addEventListener('click', function (e) {
    var target = /** @type {HTMLElement} */ (e.target);
    if (!book || !page) return;
    var move = target.closest('[data-move]');
    if (move) {
      book = withPageMoved(
        book,
        book.current,
        book.current + parseInt(move.getAttribute('data-move') || '0', 10)
      );
      save();
      showPreview(); // the page's number changed with its place
      return;
    }
    if (target.closest('[data-duplicate]')) {
      duplicateCurrentPage();
      return;
    }
    if (target.closest('[data-delete]')) {
      deleteCurrentPage();
      return;
    }
    if (target.closest('#bookPagesAdd')) {
      hidePreview();
      openDialog(true);
      return;
    }
    if (target.closest('.bookPagesFile')) {
      fileButton(target);
      return;
    }
    var thumb = target.closest('[data-page]');
    if (thumb) {
      var i = parseInt(thumb.getAttribute('data-page') || '0', 10);
      if (i !== book.current) openPage(i);
    }
  });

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
  dragToMove(sheet, '.bookLine', true, function (from, to) {
    moveExercise(from + 1, to + 1);
    showPreview();
  });
  document.getElementById('bookBarPreview').addEventListener('click', showPreview);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !preview.hidden) hidePreview();
  });

  // ---- step 3: the page out of GrooveScribe. The page on screen is drawn again as one letter-size picture (an SVG,
  // 8.5 x 11 at 300 dots an inch): its title and subtitle, and each written exercise's music, note and number where
  // they sit. Printing prints that picture (so the printer, or Save as PDF, gets exactly the preview); Download
  // picture saves it as a PNG. Exercises not yet written are left out.
  var PAGE_W = 2550;
  var PAGE_H = 3300;
  var FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

  // a text on the sheet, line by line as it wrapped, and how far down each line is from the first
  function textLines(el) {
    var node = /** @type {Text|null} */ (el.firstChild);
    /** @type {{text: string, down: number}[]} */
    var lines = [];
    if (!node) return lines;
    var range = document.createRange();
    var top = 0;
    var place = 0;
    Array.from(node.data).forEach(function (letter) {
      range.setStart(node, place);
      place += letter.length;
      range.setEnd(node, place);
      var r = range.getClientRects()[0];
      if (!r) return; // a space that doesn't show
      if (!lines.length) top = r.top;
      var last = lines[lines.length - 1];
      if (!last || r.top - top > last.down + r.height / 2)
        lines.push({ text: letter, down: r.top - top });
      else last.text += letter;
    });
    return lines;
  }

  function pageSVG() {
    var box = sheet.getBoundingClientRect();
    var k = PAGE_W / box.width;
    var out = [
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' +
        PAGE_W +
        '" height="' +
        PAGE_H +
        '" viewBox="0 0 ' +
        PAGE_W +
        ' ' +
        PAGE_H +
        '">',
      '<rect width="100%" height="100%" fill="white"/>',
    ];
    var at = function (r) {
      return {
        x: (r.left - box.left) * k,
        y: (r.top - box.top) * k,
        w: r.width * k,
        h: r.height * k,
      };
    };
    var text = function (el, weight, fill) {
      if (!el) return;
      var r = at(el.getBoundingClientRect());
      var size = parseFloat(getComputedStyle(el).fontSize) * k;
      textLines(el).forEach(function (line) {
        out.push(
          '<text x="' +
            r.x +
            '" y="' +
            (r.y + line.down * k + size * 0.98) +
            '" font-family="' +
            FONT +
            '" font-size="' +
            size +
            '" font-weight="' +
            weight +
            '" fill="' +
            fill +
            '">' +
            escapeHTML(line.text) +
            '</text>'
        );
      });
    };
    text(sheet.querySelector('.bookSheetTitle'), 700, 'black');
    text(sheet.querySelector('.bookSheetSub'), 400, '#6e6e73');
    sheet.querySelectorAll('.bookLineMusic:not(.empty)').forEach(function (music) {
      var num = music.querySelector('.bookNum');
      if (!num) return;
      music.querySelectorAll('svg').forEach(function (svg) {
        var r = at(svg.getBoundingClientRect()); // (an exercise of 3 bars or more has two lines or more)
        var tag = svg.outerHTML.match(/^<svg[^>]*>/)[0];
        var placed = tag
          .replace(/ (width|height|x|y|style)="[^"]*"/g, '')
          .replace(
            '<svg',
            '<svg overflow="visible" x="' +
              r.x +
              '" y="' +
              r.y +
              '" width="' +
              r.w +
              '" height="' +
              r.h +
              '"'
          );
        out.push(placed + svg.outerHTML.slice(tag.length));
      });
      text(music.querySelector('.bookNote'), 400, '#6e6e73');
      var n = at(num.getBoundingClientRect());
      var size = parseFloat(getComputedStyle(num).fontSize) * k;
      out.push(
        '<circle cx="' +
          (n.x + n.w / 2) +
          '" cy="' +
          (n.y + n.h / 2) +
          '" r="' +
          n.w / 2 +
          '" fill="black"/>' +
          '<text x="' +
          (n.x + n.w / 2) +
          '" y="' +
          (n.y + n.h / 2 + size * 0.36) +
          '" text-anchor="middle" font-family="' +
          FONT +
          '" font-size="' +
          size +
          '" font-weight="700" fill="white">' +
          escapeHTML(num.textContent) +
          '</text>'
      );
    });
    text(sheet.querySelector('.bookPageNum'), 600, 'black');
    var mark = sheet.querySelector('.bookMark');
    if (mark) {
      var m = at(mark.getBoundingClientRect());
      out.push(
        markSVG('x="' + m.x + '" y="' + m.y + '" width="' + m.w + '" height="' + m.h + '"', 'black')
      );
    }
    out.push('</svg>');
    return out.join('\n');
  }

  function fileName(ext) {
    return (page && page.title ? page.title : 'Book page').replace(/[\\/:*?"<>|]/g, '') + '.' + ext;
  }

  // print pages from a hidden frame holding just their pictures, each one letter page with no margins of its own
  // (Save as PDF then makes one PDF of them all, in order)
  function printPages(svgs, title) {
    var frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    frame.srcdoc =
      '<!DOCTYPE html><html><head><title>' +
      escapeHTML(title) +
      '</title><style>@page{size:letter;margin:0}html,body{margin:0}' +
      'svg{display:block;width:8.5in;height:11in;break-after:page}svg:last-child{break-after:auto}' +
      '</style></head><body>' +
      svgs.join('\n') +
      '</body></html>';
    frame.onload = function () {
      frame.contentWindow.focus();
      frame.contentWindow.print();
      setTimeout(function () {
        frame.remove();
      }, 60000);
    };
    document.body.appendChild(frame);
    return frame;
  }
  document.getElementById('bookPreviewPrint').addEventListener('click', function () {
    printPages([pageSVG()], fileName('pdf').replace(/\.pdf$/, ''));
  });
  // the whole book, every page in order, as one print (one PDF)
  document.getElementById('bookPreviewBook').addEventListener('click', function () {
    if (!book) return;
    printPages(pagePictures(), bookName());
  });

  function bookName() {
    return ((book && book.title) || 'My book').replace(/[\\/:*?"<>|]/g, '');
  }

  // ---- the book kept outside the browser: a book file (to keep, back up or open on another computer) and a book
  // link (to bookmark: the whole book, squeezed, in the link; it holds the book as it was when copied)
  var fileInput = /** @type {HTMLInputElement} */ (preview.querySelector('#bookFileInput'));
  function saveBookFile() {
    if (!book) return;
    rememberCurrent();
    var url = URL.createObjectURL(new Blob([encodeBookFile(book)], { type: 'application/json' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = bookName() + '.gsbook';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 10000);
  }

  // a book opened from a file or a link takes the place of the one in this browser (asking first if it differs)
  function openBook(opened) {
    if (!opened) return false;
    if (
      book &&
      encodeBookFile(book) !== encodeBookFile(opened) &&
      book.pages.some(function (pg) {
        return Object.keys(pg.exercises).length > 0;
      }) &&
      !window.confirm('Open this book? It replaces the book you were working on in this browser.')
    )
      return false;
    book = opened;
    page = book.pages[0];
    showExercise(1);
    return true;
  }

  fileInput.addEventListener('change', function () {
    var file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    file.text().then(function (text) {
      var opened = decodeBookFile(text);
      if (!opened) {
        window.alert("That file isn't a GrooveScribe book.");
        return;
      }
      if (openBook(opened)) showPreview();
    });
  });

  function fileButton(target) {
    if (target.closest('#bookFileSave')) saveBookFile();
    else if (target.closest('#bookFileOpen')) fileInput.click();
    else if (target.closest('#bookLinkCopy')) copyBookLink(target);
  }

  function copyBookLink(button) {
    if (!book) return;
    rememberCurrent();
    squeeze(encodeBookFile(book)).then(function (code) {
      copyLink(location.origin + location.pathname + '?BookAll=' + code, button, 'Copy book link');
    });
  }

  // a link to the clipboard (or shown to copy by hand), the button saying so for a moment
  function copyLink(link, button, label) {
    var done = function () {
      button.textContent = 'Link copied';
      setTimeout(function () {
        button.textContent = label;
      }, 2000);
    };
    var byHand = function () {
      window.prompt('Copy this link:', link);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(done, byHand);
    } else {
      byHand();
    }
  }

  document.getElementById('bookPreviewPicture').addEventListener('click', function () {
    var Pablo = /** @type {any} */ (window).Pablo;
    if (!Pablo) return;
    Pablo(pageSVG()).download('png', fileName('png'), function (result) {
      if (result && result.error) console.debug('book page: picture not made', result.error);
    });
  });

  var linkButton = /** @type {HTMLElement} */ (preview.querySelector('#bookPreviewLink'));
  linkButton.addEventListener('click', function () {
    if (!page) return;
    var link = location.origin + location.pathname + '?Book=' + encodeBookPage(page);
    var copied = function () {
      linkButton.textContent = 'Link copied';
      setTimeout(function () {
        linkButton.textContent = 'Copy page link';
      }, 2000);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(copied, function () {
        window.prompt('Copy this link to reopen the page:', link);
      });
    } else {
      window.prompt('Copy this link to reopen the page:', link);
    }
  });

  // the browser tests read the page's link this way (the clipboard isn't theirs to read)
  /** @type {any} */ (window).bookPageLinkForTests = function () {
    return page ? encodeBookPage(page) : '';
  };
  /** @type {any} */ (window).bookLinkForTests = function () {
    return book ? squeeze(encodeBookFile(book)) : Promise.resolve('');
  };

  // The editor shows the groove its address names, which is the current exercise only when the page reloads.
  // Opened any other way (the bare editor, a lesson link, a page or book link), the page waits: its strip hides
  // and nothing is saved over the exercise; Ctrl+Alt+B and Continue page bring it back.
  // (an exercise not saved yet matches nothing: the bare editor's empty address is not it)
  if (
    page &&
    page.active &&
    (!page.exercises[page.current] || OPENING_SEARCH !== page.exercises[page.current])
  ) {
    page.active = false;
    save();
  }

  // a page link (?Book=...): that page, at exercise 1, added to the book (or opened, if the book has it already)
  var opening = new URLSearchParams(OPENING_SEARCH);
  var linked = decodeBookPage(opening.get('Book'));
  if (linked) {
    var code = encodeBookPage(linked);
    var have = book
      ? book.pages.findIndex(function (pg) {
          return encodeBookPage(pg) === code;
        })
      : -1;
    rememberCurrent();
    if (book && have >= 0) {
      book.current = have;
      page = book.pages[have];
      page.active = true;
    } else {
      addPage(linked);
    }
    showExercise(1);
  }
  // a book link (?BookAll=...): the whole book
  if (opening.get('BookAll')) {
    unsqueeze(opening.get('BookAll') || '').then(
      function (text) {
        openBook(decodeBookFile(text));
      },
      function (e) {
        console.debug('book: not a book link', e);
      }
    );
  }

  // Ctrl+Alt+B (Control+Option+B on a Mac; Mike's choice, so no one comes across it by accident) opens the
  // dialog, unless a box is being typed in or another dialog is open. By the key's place (code), as Option changes
  // the letter a Mac reports.
  document.addEventListener('keydown', function (e) {
    if (e.code !== 'KeyB' || !e.ctrlKey || !e.altKey || e.shiftKey || e.metaKey) return;
    var target = /** @type {HTMLElement} */ (e.target);
    var tag = (target.tagName || '').toUpperCase();
    if (target.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT')
      return;
    if (document.querySelector('.navModal.open') || !preview.hidden) return;
    if (document.documentElement.classList.contains('countScreenOpen')) return; // (behind the full-screen count)
    e.preventDefault();
    openDialog();
  });

  // Start a new page: exercise 1, blank (Undo brings back the groove that was there)
  // Start new page: added to the end of the book, at exercise 1, blank (Undo brings back the groove that was there)
  document.getElementById('bookPageStart').addEventListener('click', function () {
    rememberCurrent();
    addPage(newBookPage(titleField.value, subtitleField.value, stagedCount, stagedBars));
    if (book) book.title = bookTitleField.value.trim();
    showExercise(1, true);
  });

  // Carry on with the saved page, at the exercise last worked on (its title and length may be changed here)
  continueButton.addEventListener('click', function () {
    if (!page) return;
    if (book) book.title = bookTitleField.value.trim();
    page.title = titleField.value.trim();
    page.subtitle = subtitleField.value.trim();
    page.count = stagedCount;
    page.bars = stagedBars; // for exercises not yet started; the written ones keep their length
    page.active = true;
    if (page.current > page.count) page.current = page.count;
    showExercise(page.current);
  });

  // Another tab saved the book (a second editor tab): this one takes that book, and its own page waits (Ctrl+Alt+B,
  // Continue page), so the two never save over each other's pages or exercises (a page added in one was lost)
  window.addEventListener('storage', function (e) {
    if (e.key !== BOOK_KEY || !e.newValue) return;
    var fresh = parseBook(e.newValue, null);
    if (!fresh) return;
    book = fresh;
    page = book.pages[book.current] || null;
    if (page) page.active = false;
    renderBar();
  });

  // keep the exercise on screen in the page when the tab is closed or hidden
  window.addEventListener('pagehide', rememberCurrent);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') rememberCurrent();
  });

  renderBar();
}
