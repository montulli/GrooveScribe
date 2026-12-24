import { describe, it, expect } from 'vitest';
import {
  newBookPage,
  withExerciseSaved,
  parseBookPage,
  cleanBars,
  cleanCount,
  encodeBookPage,
  decodeBookPage,
  newBook,
  parseBook,
  encodeBookFile,
  decodeBookFile,
  withPageMoved,
  withPageDuplicated,
  withPageDeleted,
  newChapter,
  cleanChapterName,
  chaptersOf,
  chapterStart,
  chapterEnd,
  numberOfPage,
  nextChapterName,
  withChapterAdded,
  withChapterMoved,
  exerciseToCopy,
  copiedExercise,
  withExerciseMoved,
  evenMiddles,
} from '../js/bookPage.js';

// The Book page builder (Mike's design): a page of 4, 6 or 8 staffs, one numbered exercise each, each kept as its editor link.
describe('book page', () => {
  it('starts a page of 4, 6 or 8 exercises at exercise 1, trimming its title and subtitle', () => {
    expect(newBookPage('  Grooves ', ' Page 12 ', 6)).toEqual({
      title: 'Grooves',
      subtitle: 'Page 12',
      count: 6,
      bars: 1,
      current: 1,
      active: true,
      exercises: {},
    });
    expect(newBookPage('', '', 4).count).toBe(4);
    expect(newBookPage('', '', 7).count).toBe(6); // anything but 4 or 8 is 6 (Mike's default)
    expect(newBookPage('', '', 8).count).toBe(8);
    expect(cleanCount('6')).toBe(6);
  });

  it("starts new exercises at 1 or 2 bars a line (1 unless asked: Mike's default)", () => {
    expect(newBookPage('', '', 8, 4).bars).toBe(1); // no 4-bar lines
    expect(newBookPage('', '', 8, 2).bars).toBe(2);
    expect(newBookPage('', '', 8).bars).toBe(1);
    expect(cleanBars('3')).toBe(1);
  });

  it('saves an exercise without changing the page it came from', () => {
    const page = newBookPage('A', '', 8);
    const saved = withExerciseSaved(page, 3, '?TimeSig=4/4&Exercise=3');
    expect(saved.exercises).toEqual({ 3: '?TimeSig=4/4&Exercise=3' });
    expect(page.exercises).toEqual({});
  });

  it('reads a saved page back, and nothing else', () => {
    const page = withExerciseSaved(newBookPage('A', 'B', 6), 2, '?K=x');
    expect(parseBookPage(JSON.stringify(page))).toEqual(page);
    expect(parseBookPage(JSON.stringify({ ...page, current: 9 })).current).toBe(6); // kept on the page
    expect(parseBookPage(null)).toBeNull();
    expect(parseBookPage('not json')).toBeNull();
    expect(parseBookPage('{"title":"no exercises"}')).toBeNull();
  });

  it('carries a whole page in a link and back, at exercise 1', () => {
    let page = newBookPage('Sixteenth-Note Grooves', 'Page 12 · Bass drum', 6, 1);
    page = withExerciseSaved(page, 1, '?TimeSig=4/4&Div=16&K=|o-------o-------|');
    page = withExerciseSaved(page, 4, '?TimeSig=4/4&Div=16&Exercise=4');
    page.current = 4;
    const code = encodeBookPage(page);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/); // safe in a link as it is
    expect(decodeBookPage(code)).toEqual({ ...page, current: 1 });
    expect(decodeBookPage('not a page')).toBeNull();
    expect(decodeBookPage(null)).toBeNull();
  });

  describe('starting a blank exercise from another (Copy exercise 5)', () => {
    const isWritten = (query) => Boolean(query) && query.includes('o');
    const pageOf = (exercises, current) => ({ ...newBookPage('', '', 6), exercises, current });

    it('offers the last written exercise before it, else the next one after it, else none', () => {
      expect(exerciseToCopy(pageOf({ 1: '?K=o', 2: '?K=o', 3: '?K=o' }, 4), isWritten)).toBe(3);
      expect(exerciseToCopy(pageOf({ 1: '?K=o', 2: '?K=-' }, 4), isWritten)).toBe(1); // 2 is blank
      expect(exerciseToCopy(pageOf({ 3: '?K=o', 5: '?K=o' }, 1), isWritten)).toBe(3);
      expect(exerciseToCopy(pageOf({ 2: '?K=o' }, 2), isWritten)).toBe(0); // not itself
      expect(exerciseToCopy(pageOf({ 8: '?K=o' }, 1), isWritten)).toBe(0); // past the end of the page
      expect(exerciseToCopy(pageOf({}, 1), isWritten)).toBe(0);
    });

    it('takes everything but its title and its note, under the new number', () => {
      expect(
        copiedExercise(
          '?TimeSig=3/4&Div=12&Title=A%26B&Author=Mike&Comments=Watch%20the%20a&Exercise=5&Tempo=90&K=|o-----|',
          6
        )
      ).toBe('?TimeSig=3/4&Div=12&Author=Mike&Exercise=6&Tempo=90&K=|o-----|');
      expect(copiedExercise('?Title=First&Div=16&K=|o|', 2)).toBe('?Div=16&K=|o|');
    });
  });

  describe('moving an exercise (it is dragged there)', () => {
    const page = {
      ...newBookPage('A', '', 4),
      exercises: { 1: '?K=a&Exercise=1', 2: '?K=b&Exercise=2', 4: '?K=d&Exercise=4' },
    };

    it('makes room for it and gives every exercise its new number, the blank ones too', () => {
      expect(withExerciseMoved(page, 4, 1).exercises).toEqual({
        1: '?K=d&Exercise=1',
        2: '?K=a&Exercise=2',
        3: '?K=b&Exercise=3', // and 3, not written, is 4 now
      });
      expect(withExerciseMoved(page, 1, 3).exercises).toEqual({
        1: '?K=b&Exercise=1',
        3: '?K=a&Exercise=3',
        4: '?K=d&Exercise=4',
      });
      expect(page.exercises[1]).toBe('?K=a&Exercise=1'); // the page it came from is as it was
    });

    it('follows the exercise being worked on', () => {
      const at = (current, from, to) => withExerciseMoved({ ...page, current }, from, to).current;
      expect(at(4, 4, 1)).toBe(1);
      expect(at(2, 4, 1)).toBe(3);
      expect(at(2, 1, 3)).toBe(1);
      expect(at(4, 1, 3)).toBe(4);
    });

    it('goes nowhere off the page, and leaves the exercises past the end of a shorter page alone', () => {
      expect(withExerciseMoved(page, 2, 2)).toBe(page);
      expect(withExerciseMoved(page, 2, 0)).toBe(page);
      expect(withExerciseMoved(page, 2, 5)).toBe(page);
      const shorter = { ...page, exercises: { ...page.exercises, 6: '?K=f&Exercise=6' } };
      expect(withExerciseMoved(shorter, 1, 4).exercises[6]).toBe('?K=f&Exercise=6');
    });
  });
});

// A book (Mike's pick, option B): its pages in order, kept in the browser, in a book file and in a book link.
describe('book', () => {
  const page = (title) => withExerciseSaved(newBookPage(title, '', 6, 2), 1, '?TimeSig=4/4&Div=16');

  it('keeps the pages in order, at the first', () => {
    const book = newBook(' Groove Essentials ', [page('One'), page('Two')]);
    expect(book.title).toBe('Groove Essentials');
    expect(book.current).toBe(0);
    expect(book.pages.map((p) => p.title)).toEqual(['One', 'Two']);
  });

  it('reads a saved book back, and turns a page saved before there were books into a book of one page', () => {
    const book = { ...newBook('B', [page('One'), page('Two')]), current: 1 };
    expect(parseBook(JSON.stringify(book))).toEqual(book);
    const old = parseBook(null, JSON.stringify(page('Old')));
    expect(old.pages.map((p) => p.title)).toEqual(['Old']);
    expect(parseBook(null, null)).toBeNull();
    expect(parseBook('{"pages": []}', null)).toBeNull();
  });

  it('writes a book file and reads it back, at the first page', () => {
    const book = { ...newBook('Volume 1', [page('One'), page('Two')]), current: 1 };
    const text = encodeBookFile(book);
    const back = decodeBookFile(text);
    expect(back.title).toBe('Volume 1');
    expect(back.current).toBe(0);
    expect(back.pages.map((p) => [p.title, p.exercises[1]])).toEqual([
      ['One', '?TimeSig=4/4&Div=16'],
      ['Two', '?TimeSig=4/4&Div=16'],
    ]);
    expect(decodeBookFile('not a book')).toBeNull();
    expect(decodeBookFile('{"pages": []}')).toBeNull();
  });

  it('moves a page up or down, the page being worked on following it', () => {
    const book = { ...newBook('B', [page('A'), page('B'), page('C')]), current: 0 };
    const moved = withPageMoved(book, 0, 1);
    expect(moved.pages.map((p) => p.title)).toEqual(['B', 'A', 'C']);
    expect(moved.current).toBe(1);
    expect(withPageMoved(book, 0, -1)).toBe(book); // nowhere to go
    const other = withPageMoved({ ...book, current: 2 }, 0, 2);
    expect(other.pages.map((p) => p.title)).toEqual(['B', 'C', 'A']);
    expect(other.current).toBe(1); // C, still
  });

  it('duplicates a page right after itself, the copy being the one worked on', () => {
    const book = { ...newBook('B', [page('A'), page('B')]), current: 0 };
    const doubled = withPageDuplicated(book, 0);
    expect(doubled.pages.map((p) => p.title)).toEqual(['A', 'A', 'B']);
    expect(doubled.current).toBe(1);
    expect(doubled.pages[1]).toEqual(book.pages[0]);
    // the two are apart: a change to the copy leaves the original
    doubled.pages[1].exercises[1] = '?changed';
    expect(doubled.pages[0].exercises[1]).toBe('?TimeSig=4/4&Div=16');
    expect(book.pages).toHaveLength(2);
  });

  it('deletes a page, the next one being worked on, and has nothing left without its last', () => {
    const book = { ...newBook('B', [page('A'), page('B'), page('C')]), current: 1 };
    const titles = (b) => [b.pages.map((p) => p.title).join(''), b.pages[b.current].title];
    expect(titles(withPageDeleted(book, 1))).toEqual(['AC', 'C']);
    expect(titles(withPageDeleted(book, 0))).toEqual(['BC', 'B']); // still the one worked on
    expect(titles(withPageDeleted({ ...book, current: 2 }, 2))).toEqual(['AB', 'B']);
    expect(withPageDeleted(newBook('B', [page('A')]), 0)).toBeNull();
  });
});

// Chapters (Mike divides his camp books into Day 1, Day 2 ...; his pick, option C): where each starts is kept among the
// book's pages. The pages after it, up to the next one's start, are its own, with its name at their foot.
describe('chapters', () => {
  // a book from its pages' titles, a chapter's with a # in front, `at` being the page worked on
  const bookOf = (titles, at) => {
    const pages = titles
      .split(', ')
      .map((t) => (t[0] === '#' ? newChapter(t.slice(1)) : newBookPage(t, '', 4, 2)));
    const book = newBook('Camp', pages);
    return at ? { ...book, current: pages.findIndex((p) => p.title === at) } : book;
  };
  const titlesOf = (book) => book.pages.map((p) => (p.chapter ? '#' : '') + p.title).join(', ');
  const at = (book) => book.pages[book.current].title;

  it('puts the first in front of the pages already written, the next ones at the end', () => {
    const one = withChapterAdded(bookOf('A, B', 'B'));
    expect(titlesOf(one)).toBe('#Day 1, A, B');
    expect(at(one)).toBe('B'); // the page being worked on is still that one
    const two = withChapterAdded(one);
    expect(titlesOf(two)).toBe('#Day 1, A, B, #Day 2');
    expect(at(two)).toBe('B');
  });

  it("names a new one one on from the last, in the writer's own words", () => {
    expect(nextChapterName(bookOf('A'))).toBe('Day 1');
    expect(nextChapterName(bookOf('#Day 1, A, #Day 2: Ghost Notes, B'))).toBe('Day 3');
    expect(nextChapterName(bookOf('#Week 9, A'))).toBe('Week 10');
    expect(nextChapterName(bookOf('#Warm-Ups, A, #Fills, B'))).toBe('Chapter 3');
  });

  it('knows where each starts and ends', () => {
    const book = bookOf('Welcome, #Day 1, A, B, #Day 2, C');
    expect(chaptersOf(book).map((p) => p.title)).toEqual(['Day 1', 'Day 2']);
    expect([0, 1, 2, 3, 4, 5].map((i) => chapterStart(book, i))).toEqual([-1, 1, 1, 1, 4, 4]);
    expect([0, 1, 2, 3, 4, 5].map((i) => chapterEnd(book, i))).toEqual([1, 4, 4, 4, 6, 6]);
    expect(chapterEnd(bookOf('A, B, C'), 0)).toBe(3); // no chapters: a new page goes at the end
  });

  it("counts the pages only, not the chapters' names between them", () => {
    const book = bookOf('Welcome, #Day 1, A, B, #Day 2, #Day 3, C');
    const numbers = book.pages.map((p, i) => (p.chapter ? '#' : numberOfPage(book, i)));
    expect(numbers).toEqual([1, '#', 2, 3, '#', '#', 4]);
    expect(numberOfPage(bookOf('A, B'), 1)).toBe(2);
  });

  it('keeps a name to one line of 40 letters, with no emoji cut in half', () => {
    expect(newChapter('  Day 1:\n Time  and Feel ').title).toBe('Day 1: Time and Feel');
    expect(cleanChapterName('x'.repeat(39) + '🥁🥁')).toBe('x'.repeat(39) + '🥁');
    expect(cleanChapterName(undefined)).toBe('');
    const long = JSON.stringify(bookOf('#' + 'Day '.repeat(20) + ', A')); // (one kept by an older version)
    expect(parseBook(long).pages[0].title).toHaveLength(39);
  });

  it('moves one with its pages past the next or the one before, the days staying in order', () => {
    const book = bookOf('Welcome, #Day 1: Time, A, B, #Day 2: Ghosts, C, #Day 3, D', 'A');
    const down = withChapterMoved(book, 1, 1);
    expect(titlesOf(down)).toBe('Welcome, #Day 1: Ghosts, C, #Day 2: Time, A, B, #Day 3, D');
    expect(at(down)).toBe('A');
    expect(titlesOf(withChapterMoved(book, 6, -1))).toBe(
      'Welcome, #Day 1: Time, A, B, #Day 2, D, #Day 3: Ghosts, C'
    );
    expect(withChapterMoved(book, 1, -1)).toBe(book); // nowhere to go
    expect(withChapterMoved(book, 6, 1)).toBe(book);
    expect(book.pages[1].title).toBe('Day 1: Time'); // the book it came from is as it was
  });

  it("leaves names that aren't numbered in order alone", () => {
    expect(titlesOf(withChapterMoved(bookOf('#Fills, A, #Day 2, B'), 0, 1))).toBe(
      '#Day 2, B, #Fills, A'
    );
    expect(titlesOf(withPageDeleted(bookOf('#Day 2, A, #Day 4, B'), 0))).toBe('A, #Day 4, B');
  });

  it("deletes one by itself: its pages stay, in the one before it, and the days' numbers close up", () => {
    const book = bookOf('#Day 1, A, #Day 2: Ghosts, B, #Day 3, C', 'B');
    const left = withPageDeleted(book, 2);
    expect(titlesOf(left)).toBe('#Day 1, A, B, #Day 2, C');
    expect(at(left)).toBe('B');
  });

  it('always has a page to work on, never the start of a chapter', () => {
    expect(at(newBook('', [newChapter('Day 1'), newBookPage('A', '', 6)]))).toBe('A');
    const saved = { ...bookOf('#Day 1, A, #Day 2, B'), current: 2 };
    expect(at(parseBook(JSON.stringify(saved)))).toBe('A'); // (the nearest)
    expect(parseBook(JSON.stringify(bookOf('#Day 1')))).toBeNull(); // (nothing to work on: not a book)
    // a page deleted: the next in its day, else the one before in its day, else the nearest
    expect(at(withPageDeleted(bookOf('#Day 1, A, B, #Day 2, C', 'A'), 1))).toBe('B');
    expect(at(withPageDeleted(bookOf('#Day 1, A, B, #Day 2, C', 'B'), 2))).toBe('A');
    expect(at(withPageDeleted(bookOf('#Day 1, A, #Day 2, C', 'A'), 1))).toBe('C');
    // the last page of all: a blank one like it takes its place
    const last = withPageDeleted(bookOf('#Day 1, A, #Day 2', 'A'), 1);
    expect(titlesOf(last)).toBe('#Day 1, , #Day 2');
    expect(last.pages[last.current]).toMatchObject({ count: 4, bars: 2, exercises: {} });
  });

  it('travels in the book file; a page link is for a page of exercises', () => {
    const back = decodeBookFile(encodeBookFile(bookOf('#Day 1, A, #Day 2: Ghosts, B', 'B')));
    expect(titlesOf(back)).toBe('#Day 1, A, #Day 2: Ghosts, B');
    expect(at(back)).toBe('A');
    expect(decodeBookPage(encodeBookPage(newChapter('Day 1')))).toBeNull();
  });

  it('puts the staffs the same distance apart, whatever is under them, as far from the ends as the closest lines', () => {
    const plain = { over: 10, under: 10 };
    expect(evenMiddles([plain, plain, plain], 100, 0)).toEqual([20, 50, 80]);
    // the second has a long note under it: the staffs stay 35 apart, 5 between the note and the line after it
    const noted = { over: 10, under: 20 };
    expect(evenMiddles([plain, noted, plain], 100, 0)).toEqual([15, 50, 85]);
    expect(evenMiddles([plain, noted, plain], 100, 6)).toBeNull(); // not the room
    expect(evenMiddles([noted], 50, 0)).toEqual([20]);
  });
});
