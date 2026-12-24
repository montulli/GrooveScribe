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
  exerciseToCopy,
  copiedExercise,
  withExerciseMoved,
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
});
