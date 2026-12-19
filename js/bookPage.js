// The Book page builder (Mike's design, option A): a page of 4, 6 or 8 staffs (numbered exercises, one a line) for his books, each written
// one at a time in the normal editor. Opened by a hidden keyboard shortcut, Shift+B (capital B, for book; Mike's
// choice), so students never meet it. The strip
// above the sheet music (#bookBar) picks the exercise: the one being left is saved (the editor's link holds all of
// it), the one picked is loaded, or started blank, keeping the time signature and subdivision, so the whole page
// shares them. Its number is put in the exercise number box, so it shows circled. The page is kept in this
// browser (localStorage), so it survives a reload.

const STORAGE_KEY = 'gsBookPage';
// the address the page opened with, read when this module loads, before the editor rewrites it with its groove:
// a page link's ?Book= part is in it
const OPENING_SEARCH = typeof location === 'undefined' ? '' : location.search;
// every exercise on the page is drawn this wide (in the music's own pixels), 1 or 2 bars alike: halfway between
// the two's natural widths, so 1-bar lines are a little looser and 2-bar lines a little tighter (Mike's pick)
const PAGE_RENDER_WIDTH = 600;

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

/**
 * The whole page in a link's ?Book= part (step 3): its title, subtitle, staffs, bars and every exercise's link, as
 * base64url of their JSON, so the link opens the page on any computer.
 * @param {BookPage} page
 * @returns {string}
 */
export function encodeBookPage(page) {
  var exercises = [];
  for (var n = 1; n <= page.count; n++) exercises.push(page.exercises[n] || '');
  var json = JSON.stringify({
    t: page.title,
    s: page.subtitle,
    c: page.count,
    b: page.bars,
    e: exercises,
  });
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
    var data = JSON.parse(new TextDecoder().decode(bytes));
    if (!data || !Array.isArray(data.e)) return null;
    var page = newBookPage(data.t, data.s, data.c, data.b);
    data.e.slice(0, page.count).forEach(function (query, i) {
      if (typeof query === 'string' && query) page.exercises[i + 1] = query;
    });
    return page;
  } catch (e) {
    console.debug('book page: not a page link', e);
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
    '<div class="bookPreviewTools">' +
    '<button type="button" class="bookBarButton" id="bookPreviewBack"></button>' +
    '<button type="button" class="bookBarButton" id="bookPreviewPrint">Print / PDF</button>' +
    '<button type="button" class="bookBarButton" id="bookPreviewPicture">Download picture</button>' +
    '<button type="button" class="bookBarButton bookBarBlue" id="bookPreviewLink">Copy page link</button>' +
    '</div>' +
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
      '</div></div>' +
      markSVG('class="bookMark" aria-hidden="true"', 'currentColor');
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

  // ---- step 3: the page out of GrooveScribe. The page on screen is drawn again as one letter-size picture (an SVG,
  // 8.5 x 11 at 300 dots an inch): its title and subtitle, each written exercise's music where it sits, and its
  // number. Printing prints that picture (so the printer, or Save as PDF, gets exactly the preview); Download
  // picture saves it as a PNG. Exercises not yet written are left out.
  var PAGE_W = 2550;
  var PAGE_H = 3300;
  var FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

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
      if (!el || !el.textContent) return;
      var r = at(el.getBoundingClientRect());
      var size = parseFloat(getComputedStyle(el).fontSize) * k;
      out.push(
        '<text x="' +
          r.x +
          '" y="' +
          (r.y + size * 0.98) +
          '" font-family="' +
          FONT +
          '" font-size="' +
          size +
          '" font-weight="' +
          weight +
          '" fill="' +
          fill +
          '">' +
          escapeHTML(el.textContent) +
          '</text>'
      );
    };
    text(sheet.querySelector('.bookSheetTitle'), 700, 'black');
    text(sheet.querySelector('.bookSheetSub'), 400, '#6e6e73');
    sheet.querySelectorAll('.bookLineMusic:not(.empty)').forEach(function (music) {
      var svg = music.querySelector('svg');
      var num = music.querySelector('.bookNum');
      if (!svg || !num) return;
      var r = at(svg.getBoundingClientRect());
      var tag = svg.outerHTML.match(/^<svg[^>]*>/)[0];
      var placed = tag
        .replace(/ (width|height|x|y)="[^"]*"/g, '')
        .replace(
          '<svg',
          '<svg x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '"'
        );
      out.push(placed + svg.outerHTML.slice(tag.length));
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

  // print the page from a hidden frame holding just the picture, one letter page with no margins of its own
  document.getElementById('bookPreviewPrint').addEventListener('click', function () {
    var frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    frame.srcdoc =
      '<!DOCTYPE html><html><head><title>' +
      escapeHTML(fileName('pdf').replace(/\.pdf$/, '')) +
      '</title><style>@page{size:letter;margin:0}html,body{margin:0}svg{display:block;width:8.5in;height:11in}' +
      '</style></head><body>' +
      pageSVG() +
      '</body></html>';
    frame.onload = function () {
      frame.contentWindow.focus();
      frame.contentWindow.print();
      setTimeout(function () {
        frame.remove();
      }, 60000);
    };
    document.body.appendChild(frame);
  });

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

  // a page link (?Book=...): open that page, at exercise 1 (asking first if it would replace another page)
  var linked = decodeBookPage(new URLSearchParams(OPENING_SEARCH).get('Book'));
  if (linked) {
    var replacing =
      page &&
      Object.keys(page.exercises).length > 0 &&
      encodeBookPage(page) !== encodeBookPage(linked) &&
      !window.confirm(
        'Open this book page? It replaces the book page you were working on in this browser.'
      );
    if (!replacing) {
      page = linked;
      showExercise(1);
    }
  }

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
