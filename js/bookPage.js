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
// how close to the logo a chapter's name at the foot of a page can come, as a share of the page's width; and the most
// letters a name can have (at that length it is set a little smaller, and still reads well)
const LOGO_GAP = 2;
const LONGEST_NAME = 40;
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
 * A page of exercises; or, with `chapter`, not a page but the start of a chapter (Day 1, Day 2 ...): its name is the
 * title.
 * @typedef {{title: string, subtitle: string, count: number, bars: number, current: number, active: boolean,
 *   exercises: Object<string, string>, chapter?: boolean}} BookPage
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
 * A chapter's name as it is kept: one line, no longer than the foot of a page has room for.
 * @param {any} name
 * @returns {string}
 */
export function cleanChapterName(name) {
  var letters = Array.from(
    String(name || '')
      .replace(/\s+/g, ' ')
      .trim()
  ); // (an emoji is one of them, never cut in half)
  return letters.slice(0, LONGEST_NAME).join('').trim();
}

/**
 * The start of a chapter (Mike's pick, option C: its name at the foot of its pages), kept among the book's pages: the
 * ones after it, up to the next chapter's start, are its own.
 * @param {string} name
 * @returns {BookPage}
 */
export function newChapter(name) {
  return Object.assign(newBookPage(cleanChapterName(name), '', 0), { chapter: true });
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
    if (page.chapter) return newChapter(page.title);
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
    var page = pageFromData(JSON.parse(new TextDecoder().decode(bytes)));
    return page && !page.chapter ? page : null;
  } catch (e) {
    console.debug('book page: not a page link', e);
    return null;
  }
}

/**
 * A page as plain data (title, subtitle, staffs, bars, every exercise's link), as page links and book files keep it; the
 * start of a chapter has `ch` too (a version from before chapters reads it as a page with nothing written yet).
 * @param {BookPage} page
 * @returns {{t: string, s: string, c: number, b: number, e: string[], ch?: number}}
 */
function pageData(page) {
  var exercises = [];
  if (page.chapter) return { t: page.title, s: '', c: page.count, b: page.bars, e: [], ch: 1 };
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
  if (data.ch) return newChapter(data.t);
  var page = newBookPage(data.t, data.s, data.c, data.b);
  data.e.slice(0, page.count).forEach(function (query, i) {
    if (typeof query === 'string' && query) page.exercises[i + 1] = query;
  });
  return page;
}

/**
 * @typedef {{title: string, current: number, pages: BookPage[]}} Book
 */

// the place of the page of exercises to work on nearest to `place`: that one, else the one before it (a page of the same
// chapter), else the next one after it, else the last one before it; -1 if there is none
function pageNear(pages, place) {
  var canBeWorkedOn = function (i) {
    return Boolean(pages[i]) && !pages[i].chapter;
  };
  if (canBeWorkedOn(place)) return place;
  if (canBeWorkedOn(place - 1)) return place - 1;
  for (var after = place + 1; after < pages.length; after++) if (canBeWorkedOn(after)) return after;
  for (var before = place - 2; before >= 0; before--) if (canBeWorkedOn(before)) return before;
  return -1;
}

/**
 * A book: its title and its pages in order (Mike's book project); current is the page being worked on (0 = the
 * first), never the start of a chapter.
 * @param {string} title
 * @param {BookPage[]} [pages]
 * @returns {Book}
 */
export function newBook(title, pages) {
  return {
    title: String(title || '').trim(),
    current: Math.max(0, pageNear(pages || [], 0)),
    pages: pages || [],
  };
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
      var last = Math.min(Math.max(parseInt(data.current, 10) || 0, 0), pages.length - 1);
      var current = pageNear(pages, last);
      return current < 0 ? null : Object.assign(newBook(data.title, pages), { current: current });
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
    return pageNear(pages, 0) < 0 ? null : newBook(data.title, pages);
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

// ---- chapters (Mike divides his camp books into Day 1, Day 2 ...). Where each starts is kept among the book's pages, so
// a page moves from one to the next like past any other page, and book files and links have them too.

/**
 * The chapters' starts, in order.
 * @param {Book} book
 * @returns {BookPage[]}
 */
export function chaptersOf(book) {
  return book.pages.filter(function (page) {
    return page.chapter;
  });
}

/**
 * Where the chapter of the page at `place` starts (its name's place), or -1 for a page in front of the first chapter.
 * @param {Book} book
 * @param {number} place
 * @returns {number}
 */
export function chapterStart(book, place) {
  var start = place;
  while (start >= 0 && !book.pages[start].chapter) start--;
  return start;
}

/**
 * Where that chapter ends: the place after its last page, where a page added to it goes (in a book without chapters, the
 * end of the book).
 * @param {Book} book
 * @param {number} place
 * @returns {number}
 */
export function chapterEnd(book, place) {
  var end = place + 1;
  while (end < book.pages.length && !book.pages[end].chapter) end++;
  return Math.min(end, book.pages.length);
}

/**
 * The number printed on the page at `place`: only pages count, not the chapters' names between them.
 * @param {Book} book
 * @param {number} place
 * @returns {number}
 */
export function numberOfPage(book, place) {
  return book.pages.slice(0, place + 1).filter(function (page) {
    return !page.chapter;
  }).length;
}

// a name with a number in it ("Day 2: Ghost Notes") as its parts, or null
function numberedName(name) {
  var parts = /^(\D+)(\d+)/.exec(name);
  return parts
    ? { word: parts[1], number: parseInt(parts[2], 10), rest: name.slice(parts[0].length) }
    : null;
}

/**
 * The name a new chapter starts with: "Day 1" (Mike's own way), then one on from the last chapter's.
 * @param {Book} book
 * @returns {string}
 */
export function nextChapterName(book) {
  var chapters = chaptersOf(book);
  if (!chapters.length) return 'Day 1';
  var last = numberedName(chapters[chapters.length - 1].title);
  return last ? last.word + (last.number + 1) : 'Chapter ' + (chapters.length + 1);
}

// the book with these pages, the page being worked on still that one
function withPages(book, pages) {
  var current = pages.indexOf(book.pages[book.current]);
  return Object.assign({}, book, { pages: pages, current: Math.max(0, current) });
}

// Chapters numbered in order (Day 1, Day 2 ...) before a change are in order after it too, as page and exercise numbers
// are; each keeps the rest of its name. Any other names are the writer's own, and stay.
function withChaptersNumbered(before, after) {
  var inOrder = chaptersOf(before).every(function (page, i) {
    var name = numberedName(page.title);
    return Boolean(name) && name.number === i + 1;
  });
  if (!inOrder) return after;
  var n = 0;
  var pages = after.pages.map(function (page) {
    if (!page.chapter) return page;
    var name = numberedName(page.title);
    n++;
    return Object.assign({}, page, { title: name.word + n + name.rest });
  });
  return Object.assign({}, after, { pages: pages });
}

/**
 * The book with a new chapter at its end; the first one goes in front of the pages already written, which are its own.
 * @param {Book} book
 * @returns {Book}
 */
export function withChapterAdded(book) {
  var chapter = newChapter(nextChapterName(book));
  return withPages(
    book,
    chaptersOf(book).length ? book.pages.concat(chapter) : [chapter].concat(book.pages)
  );
}

/**
 * The book with the chapter that starts at `start` moved up past the chapter before it (step -1) or down past the one
 * after it (1), its pages with it.
 * @param {Book} book
 * @param {number} start
 * @param {number} step
 * @returns {Book}
 */
export function withChapterMoved(book, start, step) {
  // the two that change places: the one that starts at `first`, and the one after it
  var first = step < 0 ? chapterStart(book, start - 1) : start;
  if (first < 0) return book;
  var second = chapterEnd(book, first);
  if (second === book.pages.length) return book;
  var end = chapterEnd(book, second);
  var pages = book.pages
    .slice(0, first)
    .concat(book.pages.slice(second, end), book.pages.slice(first, second), book.pages.slice(end));
  return withChaptersNumbered(book, withPages(book, pages));
}

/**
 * The book without the page at `place`, or null if it was the only one; a chapter's start goes by itself, its pages
 * staying in the chapter before it. If it is the page being worked on, the next one in its chapter is worked on
 * instead, else the one before it, else the nearest. A book with chapters keeps a page to write on, a blank one if
 * need be.
 * @param {Book} book
 * @param {number} place
 * @returns {Book|null}
 */
export function withPageDeleted(book, place) {
  var deleted = book.pages[place];
  var pages = book.pages.slice();
  pages.splice(place, 1);
  if (!pages.length) return null;
  if (pageNear(pages, place) < 0)
    pages.splice(place, 0, newBookPage('', '', deleted.count, deleted.bars));
  var left = withPages(book, pages);
  if (place === book.current) left.current = pageNear(pages, place);
  return deleted.chapter ? withChaptersNumbered(book, left) : left;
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

/**
 * Where the staffs' middles go down a page to be the same distance apart, as far from its ends as the closest two lines
 * are from each other.
 * @param {{over: number, under: number}[]} lines how far each line reaches over and under its staff's middle
 * @param {number} room the page's height for them
 * @param {number} least the least space between two lines
 * @returns {number[]|null} null if there isn't the room
 */
export function evenMiddles(lines, room, least) {
  var closest = 0; // the two neighbours that need the most between their staffs
  for (var i = 1; i < lines.length; i++)
    closest = Math.max(closest, lines[i - 1].under + lines[i].over);
  var ends = lines[0].over + lines[lines.length - 1].under;
  var gap = (room - ends - (lines.length - 1) * closest) / (lines.length + 1);
  if (gap < least) return null;
  return lines.map(function (_, n) {
    return gap + lines[0].over + n * (closest + gap);
  });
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

  // a page added to the book (a new book if there is none) and made the one being worked on: at `at`, else at the end of
  // the chapter being worked on (without chapters, the end of the book)
  function addPage(newPage, at) {
    if (!book) book = newBook('', []);
    var place = Math.min(at === null ? chapterEnd(book, book.current) : at, book.pages.length);
    book.pages.splice(place, 0, newPage);
    book.current = place;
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

  // where Start new page puts the page (the page list's + New page says), or null: at the end of the chapter
  /** @type {number|null} */
  var newPageAt = null;

  // fresh: for a new page (its title and subtitle start empty; the staffs and bars carry over), going in at `at`
  function openDialog(fresh, at) {
    newPageAt = fresh ? at : null;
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
  var linkButton = /** @type {HTMLElement} */ (preview.querySelector('#bookPreviewLink'));

  // in the page list: the chapter whose pages are out, or null (the others are one line each), and what is being done to
  // it: 'tools' (they are out), 'name' (it is being typed) or nothing
  /** @type {BookPage|null} */
  var openChapter = null;
  var chapterDoing = '';
  function openInList(chapter, doing) {
    openChapter = chapter;
    chapterDoing = doing || '';
  }

  function chapterOf(pg) {
    return (book && book.pages[chapterStart(book, book.pages.indexOf(pg))]) || null;
  }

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
        // each drawing takes its shape from its viewBox: its height in inches is rounded, and one rounded down was drawn
        // a little narrower than the others, so the staffs' ends didn't line up
        .replace(/<svg[^>]*>/g, function (tag) {
          return tag.replace(/\s(width|height)="[^"]*"/g, '');
        })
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

  // The staffs the same distance apart, whatever is over or under them: the notes sit in the gaps (Mike). Where the lines
  // as drawn haven't the room, the blank space in the drawings counts as room too. A page that still hasn't it (or has
  // exercises of more than one line of music among others of one) keeps its lines evenly spaced instead.
  function spaceStaffs() {
    var area = /** @type {HTMLElement} */ (sheet.querySelector('.bookSheetLines'));
    var lines = /** @type {HTMLElement[]} */ (Array.from(area.querySelectorAll('.bookLine')));
    var drawings = lines.map(function (line) {
      return Math.max(1, line.querySelectorAll('svg').length);
    });
    if (Math.max.apply(null, drawings) !== Math.min.apply(null, drawings)) return;
    var width = sheet.getBoundingClientRect().width;
    var areaBox = area.getBoundingClientRect();
    var room = areaBox.height - parseFloat(getComputedStyle(area).paddingBottom);
    var boxes = lines.map(function (line) {
      var r = line.getBoundingClientRect();
      var staff = staffIn(line);
      var s = staff ? staff.getBoundingClientRect() : r;
      var middle = s.top + s.height / 2;
      return { over: middle - r.top, under: r.bottom - middle };
    });
    var middles = evenMiddles(boxes, room, 0);
    if (!middles) {
      var shown = lines.map(function (line, i) {
        var svgs = line.querySelectorAll('svg');
        if (!svgs.length) return boxes[i];
        var noted = line.querySelector('.bookNote');
        return {
          over: boxes[i].over - blankIn(svgs[0]).over,
          under: boxes[i].under - (noted ? 0 : blankIn(svgs[svgs.length - 1]).under),
        };
      });
      middles = evenMiddles(shown, room, (width * LEAST_GAP) / 100);
    }
    if (!middles) return;
    area.style.justifyContent = 'flex-start';
    var end = 0; // where the line before ends
    lines.forEach(function (line, i) {
      line.style.marginTop = ((middles[i] - boxes[i].over - end) / width) * 100 + 'cqw';
      end = middles[i] + boxes[i].under;
    });
  }

  // the staff in a line of the page (its five lines are one path), if it has one
  function staffIn(line) {
    return Array.prototype.find.call(line.querySelectorAll('path'), function (path) {
      return /h\d{3}/.test(path.getAttribute('d') || '');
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
      var staff = staffIn(music);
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
    placeFoot(anyNum.getBoundingClientRect());
  }

  // the foot of the page. Its number: at the left, centred under the exercise numbers' circles (Mike); at the right, it
  // ends where the staffs end (their closing bar line). Its chapter's name, across from it: from where the circles
  // start, or to where the staffs end; a long one is set smaller, clear of the logo.
  function placeFoot(circle) {
    var box = sheet.getBoundingClientRect();
    var share = function (length) {
      return (length / box.width) * 100 + 'cqw';
    };
    var staffEnd = staffRight();
    var atStaffEnd = staffEnd ? share(box.right - staffEnd) : '';
    var number = /** @type {HTMLElement} */ (sheet.querySelector('.bookPageNum'));
    var left = number.classList.contains('left');
    var middle = circle.left + circle.width / 2 - box.left;
    number.style.left = left ? share(middle - number.getBoundingClientRect().width / 2) : '';
    number.style.right = left ? '' : atStaffEnd;
    var name = /** @type {HTMLElement|null} */ (sheet.querySelector('.bookPageChapter'));
    if (!name) return;
    name.style.left = left ? '' : share(circle.left - box.left);
    name.style.right = left ? atStaffEnd : '';
    var logo = sheet.querySelector('.bookMark').getBoundingClientRect();
    var r = name.getBoundingClientRect();
    var room = (left ? r.right - logo.right : logo.left - r.left) - (LOGO_GAP * box.width) / 100;
    if (r.width > room)
      name.style.fontSize = share((parseFloat(getComputedStyle(name).fontSize) * room) / r.width);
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
    sheet.innerHTML =
      exercisesHTML(pg) +
      markSVG('class="bookMark" aria-hidden="true"', 'currentColor') +
      footHTML(pg);
    fitSheet();
    spaceStaffs();
    placeNumbers();
  }

  function exercisesHTML(pg) {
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
    return (
      '<div class="bookSheetInner"><div class="bookSheetHead">' +
      headHTML('bookSheetTitle', 'title', pg.title) +
      headHTML('bookSheetSub', 'subtitle', pg.subtitle) +
      '</div><div class="bookSheetLines">' +
      rows +
      '</div></div>'
    );
  }

  // the title or the subtitle, typed over with a click; a page without one has a grey "Add a subtitle" in its place while
  // the mouse is there, which takes no room and never prints
  function headHTML(className, what, text) {
    return (
      '<div class="' +
      className +
      (text ? '' : ' blank') +
      '" data-head="' +
      what +
      '" data-blank="Add a ' +
      what +
      '" title="Click to change the ' +
      what +
      '" spellcheck="true">' +
      escapeHTML(text) +
      '</div>'
    );
  }

  function pageNumber(pg) {
    return Math.max(1, book ? numberOfPage(book, book.pages.indexOf(pg)) : 1);
  }

  // the foot of the page, level with the logo: its number in the book on the outside corner, as a book opens (odd pages at
  // the right, even at the left), and across from it the name of its chapter (Mike's pick, option C)
  function footHTML(pg) {
    var n = pageNumber(pg);
    var left = PAGE_NUMBER_SIDE === 'left' || (PAGE_NUMBER_SIDE === 'outside' && n % 2 === 0);
    var chapter = chapterOf(pg);
    return (
      '<div class="bookPageNum' +
      (left ? ' left' : '') +
      '">' +
      n +
      '</div>' +
      (chapter ? '<div class="bookPageChapter">' + escapeHTML(chapter.title) + '</div>' : '')
    );
  }

  // the pages at these places drawn as they print (pageSVG), kept until the page changes, for the thumbnails and the
  // book's PDF. Each is laid out on the sheet in turn (in one go, so nothing flickers), then the page shown goes back.
  /** @type {Object<string, string>} */
  var pictures = {};
  function pictureKey(i) {
    var pg = book.pages[i];
    var chapter = chapterOf(pg);
    return JSON.stringify([pageNumber(pg), chapter ? chapter.title : '', pageData(pg)]); // (the page's foot has them)
  }
  function pagePictures(places) {
    var drawn = false;
    var out = places.map(function (i) {
      var key = pictureKey(i);
      if (!pictures[key]) {
        renderSheet(book.pages[i]);
        pictures[key] = pageSVG();
        drawn = true;
      }
      return pictures[key];
    });
    if (drawn) renderSheet(page);
    return out;
  }

  // up and down arrows for a page or a chapter (`what`), grey where there is nowhere to go; `up` and `down` are what
  // marks each for the click
  function arrowsHTML(what, up, down, first, last) {
    var arrow = function (mark, name, sign, off) {
      var label = 'Move ' + what + ' ' + name;
      return (
        '<button type="button" ' +
        mark +
        ' title="' +
        label +
        '" aria-label="' +
        label +
        '"' +
        (off ? ' disabled' : '') +
        '>' +
        sign +
        '</button>'
      );
    };
    return (
      '<div class="bookThumbTools">' +
      arrow(up, 'up', '&uarr;', first) +
      arrow(down, 'down', '&darr;', last) +
      '</div>'
    );
  }

  // the tools of the page being worked on: move it up or down (past a chapter's name, into that chapter), duplicate it,
  // or delete it
  function thumbTools(i) {
    return (
      arrowsHTML('page', 'data-move="-1"', 'data-move="1"', i === 0, i === book.pages.length - 1) +
      '<div class="bookThumbTools">' +
      '<button type="button" data-duplicate aria-label="Duplicate page">Duplicate</button>' +
      '<button type="button" data-delete aria-label="Delete page">Delete</button></div>'
    );
  }

  function thumbHTML(i, svg) {
    var on = i === book.current;
    return (
      '<div class="bookThumb' +
      (on ? ' on' : '') +
      '" data-page="' +
      i +
      '"><img alt="" src="' +
      pictureURL(svg) +
      '"><div class="bookThumbName">' +
      escapeHTML(thumbName(i)) +
      '</div>' +
      (on ? thumbTools(i) : '') +
      '</div>'
    );
  }
  function pictureURL(svg) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function thumbName(i) {
    return pageNumber(book.pages[i]) + '. ' + (book.pages[i].title || 'Untitled');
  }

  // a chapter's line in the list: it opens the chapter's pages under it, or folds them away. The open one has three dots,
  // which bring out its tools (move it, rename it or delete it), so the list stays as short as can be without them.
  function chapterHTML(i) {
    var chapter = book.pages[i];
    var open = chapter === openChapter;
    var pages = chapterEnd(book, i) - i - 1;
    var name = escapeHTML(chapter.title);
    var quoted = name.replace(/"/g, '&quot;');
    var arrow =
      '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="' +
      (open ? 'M1 3l4 4 4-4' : 'M3 1l4 4-4 4') +
      '"/></svg>';
    if (open && chapterDoing === 'name')
      return (
        '<div class="bookChapter open">' +
        arrow +
        '<input class="bookChapterField" aria-label="Chapter name" autocomplete="off" spellcheck="true" maxlength="' +
        LONGEST_NAME +
        '" value="' +
        quoted +
        '"></div>'
      );
    return (
      '<div class="bookChapter' +
      (open ? ' open' : '') +
      '"><button type="button" class="bookChapterFold" data-chapter="' +
      i +
      '" aria-expanded="' +
      open +
      '" title="' +
      quoted +
      '">' +
      arrow +
      '<span class="bookChapterName">' +
      name +
      '</span><span class="bookChapterCount">' +
      (pages || 'no') +
      (pages === 1 ? ' page' : ' pages') +
      '</span></button>' +
      (open
        ? '<button type="button" class="bookChapterMore" data-chapter-do="tools" aria-expanded="' +
          (chapterDoing === 'tools') +
          '" title="Move, rename or delete" aria-label="Move, rename or delete ' +
          quoted +
          '"><svg viewBox="0 0 16 4" aria-hidden="true"><circle cx="2" cy="2" r="1.6"/><circle cx="8" cy="2" r="1.6"/><circle cx="14" cy="2" r="1.6"/></svg></button>'
        : '') +
      '</div>' +
      (open && chapterDoing === 'tools' ? chapterTools(i) : '')
    );
  }
  function chapterTools(i) {
    return (
      '<div class="bookChapterTools">' +
      arrowsHTML(
        'chapter',
        'data-chapter-do="up"',
        'data-chapter-do="down"',
        chapterStart(book, i - 1) < 0,
        chapterEnd(book, i) === book.pages.length
      ) +
      '<div class="bookThumbTools">' +
      '<button type="button" data-chapter-do="name" aria-label="Rename chapter">Rename</button>' +
      '<button type="button" data-chapter-do="delete" aria-label="Delete chapter">Delete</button></div></div>'
    );
  }

  // the column of pages beside the preview (Mike's pick, option B): each page small, the one being worked on outlined,
  // with its tools; a tap on another page opens it. In a book with chapters one has its pages out, the others are folded
  // to one line each, so a whole week of camp fits. + New page sits where the page will go: at the end of the open
  // chapter, or, with none open, of the book (or of the pages in front of the chapters, while one of them is worked on).
  function renderPages() {
    if (!book) return;
    var open = openChapter ? book.pages.indexOf(openChapter) : -1;
    var addAt = book.pages.length;
    if (open >= 0) addAt = chapterEnd(book, open);
    else if (chapterStart(book, book.current) < 0) addAt = chapterEnd(book, book.current);
    var add =
      '<button type="button" class="bookPagesAdd" id="bookPagesAdd" data-at="' +
      addAt +
      '">+ New page</button>';
    var listed = [];
    book.pages.forEach(function (_, i) {
      var start = chapterStart(book, i);
      if (start < 0 || (start === open && i !== open)) listed.push(i); // (those in front of the chapters always show)
    });
    var svgs = pagePictures(listed);
    var html = '';
    book.pages.forEach(function (pg, i) {
      if (i === addAt) html += add;
      if (pg.chapter) html += chapterHTML(i);
      if (listed.indexOf(i) >= 0) html += thumbHTML(i, svgs[listed.indexOf(i)]);
    });
    if (addAt === book.pages.length) html += add;
    pagesColumn.innerHTML =
      '<div class="bookPagesTitle">' +
      escapeHTML(book.title || 'My book') +
      '</div><div class="bookThumbs' +
      (chaptersOf(book).length ? ' chapters' : '') +
      '">' +
      html +
      '</div><button type="button" class="bookPagesAdd" id="bookChapterAdd">+ New chapter</button>' +
      '<div class="bookPagesFile">' +
      '<button type="button" id="bookFileSave">Save book file</button>' +
      '<button type="button" id="bookFileOpen">Open book file</button>' +
      '<button type="button" id="bookLinkCopy">Copy book link</button></div>';
    // the page being worked on in view, and over it, if there is room, its chapter's name
    pagesColumn.querySelectorAll('.bookChapter.open, .bookThumb.on').forEach(function (el) {
      el.scrollIntoView({ block: 'nearest' });
    });
  }

  function showPreview() {
    if (!page) return;
    typing = null; // (another tab's book, put in while a title was being typed)
    rememberCurrent();
    preview.hidden = false;
    renderSheet(page);
    renderPages();
    backButton.textContent = 'Back to exercise ' + page.current;
  }

  // the page at `i` is the one being worked on from now on: its exercise last worked on goes into the editor (and it is
  // saved from there again, even if the page had been put away with Done)
  function workOn(i) {
    book.current = i;
    page = book.pages[i];
    page.active = true;
    showExercise(page.current);
  }

  // open another page of the book
  function openPage(i) {
    if (!book || !book.pages[i]) return;
    rememberCurrent();
    workOn(i);
    openInList(chapterOf(page));
    showPreview();
  }

  // a copy of the page right after it, opened, to turn into a second page of variations (Mike's pick)
  function duplicateCurrentPage() {
    rememberCurrent();
    book = withPageDuplicated(book, book.current);
    workOn(book.current);
    showPreview();
  }

  // the page being worked on one place up or down; past a chapter's name, it is in the next chapter, or the one before
  function movePage(step) {
    book = withPageMoved(book, book.current, book.current + step);
    openInList(chapterOf(page));
    save();
    showPreview(); // its number or its chapter's name changed with its place
  }

  function deleteCurrentPage() {
    if (!book) return;
    if (
      !window.confirm('Delete page ' + pageNumber(page) + " from the book? This can't be undone.")
    )
      return;
    book = withPageDeleted(book, book.current);
    if (!book) {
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
    workOn(book.current); // (its chapter stays open in the list, even if that was its last page)
    showPreview();
  }

  // ---- the chapters in the page list
  // + New chapter: "Day 1" first, then one on from the last, its name ready to be typed over
  function addChapter() {
    book = withChapterAdded(book);
    openInList(chaptersOf(book).pop() || null, 'name');
    save();
    showPreview();
    typeName();
  }

  function typeName() {
    var field = /** @type {HTMLInputElement} */ (pagesColumn.querySelector('.bookChapterField'));
    field.focus();
    field.select();
  }

  // Enter or a click elsewhere keeps the name typed (an empty one isn't a name); Esc puts the old one back
  function keepName(typed) {
    if (!openChapter || chapterDoing !== 'name') return;
    chapterDoing = '';
    openChapter.title = cleanChapterName(typed) || openChapter.title;
    save();
    drawAfterClick(); // its pages have the name at their foot
  }
  pagesColumn.addEventListener('focusout', function (e) {
    var field = /** @type {HTMLInputElement} */ (e.target);
    if (field.classList.contains('bookChapterField')) keepName(field.value);
  });
  pagesColumn.addEventListener('keydown', function (e) {
    var field = /** @type {HTMLInputElement} */ (e.target);
    if (!field.classList.contains('bookChapterField') || e.isComposing) return;
    if (e.key === 'Enter') {
      keepName(field.value);
    } else if (e.key === 'Escape') {
      e.stopPropagation(); // (it doesn't close the preview)
      keepName('');
    }
  });

  // if the mouse button is down, `work` waits for the click to be over: drawn again in the middle of one, the list or the
  // page would lose what was clicked
  /** @type {Node|null} */
  var pressed = null;
  window.addEventListener(
    'pointerdown',
    function (e) {
      pressed = /** @type {Node} */ (e.target);
    },
    true
  );
  ['pointerup', 'pointercancel'].forEach(function (type) {
    window.addEventListener(
      type,
      function () {
        pressed = null;
      },
      true
    );
  });
  function afterClick(work) {
    // (the buttons over the page aren't drawn again, and Print needs the page as it is now)
    if (!pressed || preview.querySelector('.bookPreviewTools').contains(pressed)) work();
    else
      window.addEventListener(
        'pointerup',
        function () {
          setTimeout(work);
        },
        { once: true }
      );
  }

  // the page and the list drawn again after something typed in them is kept, unless that click opened another page (or
  // closed the preview), or the next name or title is being typed already: they are drawn after that one then
  function drawAfterClick() {
    afterClick(function () {
      if (!preview.hidden && chapterDoing !== 'name' && !typing) showPreview();
    });
  }

  // ---- the page's title and subtitle, typed over on the page itself (Mike), like a day's name in the list: a click
  // brings the old one up selected, a second click puts the cursor where it lands. Enter or a click elsewhere keeps what
  // was typed (nothing at all is fine: the page has no title then), Esc puts the old one back.
  /** @type {{pg: BookPage, what: string, el: HTMLElement}|null} */
  var typing = null;
  function typeHead(el) {
    if (typing && typing.el === el) return;
    typing = { pg: page, what: el.getAttribute('data-head'), el: el };
    el.contentEditable = 'plaintext-only';
    el.setAttribute('role', 'textbox');
    el.setAttribute('aria-label', 'Page ' + typing.what);
    el.removeAttribute('title');
    el.focus();
    window.getSelection().selectAllChildren(el);
  }
  function doneTyping(keep) {
    if (!typing) return;
    var done = typing;
    typing = null;
    if (keep) {
      done.pg[done.what] = done.el.textContent.replace(/\s+/g, ' ').trim();
      save();
      renderBar(); // (the strip over the editor has the title)
    }
    done.el.textContent = done.pg[done.what];
    done.el.contentEditable = 'false';
    drawAfterClick();
  }
  sheet.addEventListener('focusout', function () {
    doneTyping(true);
  });
  sheet.addEventListener('keydown', function (e) {
    if (!typing || e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      doneTyping(true);
    } else if (e.key === 'Escape') {
      e.stopPropagation(); // (it doesn't close the preview)
      doneTyping(false);
    }
  });

  function moveChapter(step) {
    var order = chaptersOf(book).indexOf(openChapter);
    book = withChapterMoved(book, book.pages.indexOf(openChapter), step);
    openInList(chaptersOf(book)[order + step], 'tools');
    save();
    showPreview();
  }

  // only the name goes: the chapter's pages stay, in the chapter before it
  function deleteChapter() {
    var order = chaptersOf(book).indexOf(openChapter);
    var before = chaptersOf(book)[order - 1];
    var place = book.pages.indexOf(openChapter);
    var pages = chapterEnd(book, place) - place - 1;
    var question = 'Delete the chapter "' + openChapter.title + '"?';
    if (pages) {
      question += pages === 1 ? ' Its page stays in the book' : ' Its pages stay in the book';
      question += before ? ', in "' + before.title + '".' : '.';
    }
    if (!window.confirm(question)) return;
    book = withPageDeleted(book, place);
    openInList(chaptersOf(book)[order - 1] || null);
    save();
    showPreview();
  }

  // a click on a chapter's line opens its pages in the list, or folds them (the page being worked on stays that one)
  function openOrFold(chapter) {
    openInList(chapter === openChapter ? null : chapter);
    renderPages();
  }

  function chapterDo(what) {
    if (what === 'up') moveChapter(-1);
    else if (what === 'down') moveChapter(1);
    else if (what === 'delete') deleteChapter();
    else {
      openInList(openChapter, chapterDoing === what ? '' : what); // its tools out, or away again; or its name
      renderPages();
      if (what === 'name') typeName();
    }
  }

  pagesColumn.addEventListener('click', function (e) {
    var target = /** @type {HTMLElement} */ (e.target);
    if (!book || !page) return;
    var move = target.closest('[data-move]');
    if (move) {
      movePage(parseInt(move.getAttribute('data-move') || '0', 10));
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
    var add = target.closest('#bookPagesAdd');
    if (add) {
      hidePreview();
      openDialog(true, parseInt(add.getAttribute('data-at') || '0', 10));
      return;
    }
    if (target.closest('#bookChapterAdd')) {
      addChapter();
      return;
    }
    var doing = target.closest('[data-chapter-do]');
    if (doing) {
      chapterDo(doing.getAttribute('data-chapter-do'));
      return;
    }
    var chapter = target.closest('[data-chapter]');
    if (chapter) {
      openOrFold(book.pages[parseInt(chapter.getAttribute('data-chapter') || '0', 10)]);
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
    var target = /** @type {HTMLElement} */ (e.target);
    if (!page) return;
    var head = /** @type {HTMLElement|null} */ (target.closest('[data-head]'));
    if (head) typeHead(head);
    var line = target.closest('[data-exercise]');
    if (!line) return;
    var n = parseInt(line.getAttribute('data-exercise') || '1', 10);
    hidePreview();
    if (n !== page.current) showExercise(n);
  });
  dragToMove(sheet, '.bookLine', true, function (from, to) {
    moveExercise(from + 1, to + 1);
    showPreview();
  });
  document.getElementById('bookBarPreview').addEventListener('click', function () {
    openInList(chapterOf(page));
    showPreview();
  });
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
      var italic = getComputedStyle(el).fontStyle === 'italic' ? ' font-style="italic"' : '';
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
            '"' +
            italic +
            ' font-weight="' +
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
    text(sheet.querySelector('.bookPageChapter'), 600, 'black');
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
    var title = (page && page.title) || 'Book page';
    return title.replace(/[\\/:*?"<>|]/g, '') + '.' + ext;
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
    if (!book) return;
    printPages(pagePictures([book.current]), fileName('pdf').replace(/\.pdf$/, ''));
  });
  // the whole book, every page in order, as one print (one PDF)
  document.getElementById('bookPreviewBook').addEventListener('click', function () {
    if (!book) return;
    var places = Array.from(book.pages.keys()).filter(function (i) {
      return !book.pages[i].chapter;
    });
    printPages(pagePictures(places), bookName());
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
    page = book.pages[book.current];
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
      if (!openBook(opened)) return;
      openInList(chapterOf(page));
      showPreview();
    });
  });

  function fileButton(target) {
    if (target.closest('#bookFileSave')) saveBookFile();
    else if (target.closest('#bookFileOpen')) fileInput.click();
    else if (target.closest('#bookLinkCopy')) copyBookLink();
  }

  function copyBookLink() {
    if (!book) return;
    rememberCurrent();
    squeeze(encodeBookFile(book)).then(function (code) {
      copyLink(location.origin + location.pathname + '?BookAll=' + code);
    });
  }

  // the book link to the clipboard (or shown to copy by hand), its button saying so for a moment
  function copyLink(link) {
    var say = function (text) {
      var button = document.getElementById('bookLinkCopy'); // (looked up each time: the list may be drawn again)
      if (button) button.textContent = text;
    };
    var done = function () {
      say('Link copied');
      setTimeout(function () {
        say('Copy book link');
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
    if (!Pablo || !book) return;
    Pablo(pagePictures([book.current])[0]).download('png', fileName('png'), function (result) {
      if (result && result.error) console.debug('book page: picture not made', result.error);
    });
  });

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
      addPage(linked, null);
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

  // Start new page: added to the book, at exercise 1, blank (Undo brings back the groove that was there)
  document.getElementById('bookPageStart').addEventListener('click', function () {
    rememberCurrent();
    addPage(newBookPage(titleField.value, subtitleField.value, stagedCount, stagedBars), newPageAt);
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
    openInList(chapterOf(page)); // (the one that was open may be gone)
    if (!preview.hidden) showPreview();
    renderBar();
  });

  // keep the exercise on screen in the page when the tab is closed or hidden
  window.addEventListener('pagehide', rememberCurrent);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') rememberCurrent();
  });

  renderBar();
}
