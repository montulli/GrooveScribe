import { describe, it, expect } from 'vitest';
import {
  newBookPage,
  withExerciseSaved,
  parseBookPage,
  cleanBars,
  cleanCount,
  encodeBookPage,
  decodeBookPage,
} from '../js/bookPage.js';

// The Book page builder (Mike's design): a page of 4, 6 or 8 staffs, one numbered exercise each, each kept as its editor link.
describe('book page', () => {
  it('starts a page of 4, 6 or 8 exercises at exercise 1, trimming its title and subtitle', () => {
    expect(newBookPage('  Grooves ', ' Page 12 ', 6)).toEqual({
      title: 'Grooves',
      subtitle: 'Page 12',
      count: 6,
      bars: 2,
      current: 1,
      active: true,
      exercises: {},
    });
    expect(newBookPage('', '', 4).count).toBe(4);
    expect(newBookPage('', '', 7).count).toBe(8); // anything but 4 or 6 is 8
    expect(cleanCount('6')).toBe(6);
  });

  it('starts new exercises at 1 or 2 bars a line (2 unless asked)', () => {
    expect(newBookPage('', '', 8, 4).bars).toBe(2); // no 4-bar lines
    expect(newBookPage('', '', 8, 1).bars).toBe(1);
    expect(newBookPage('', '', 8).bars).toBe(2);
    expect(cleanBars('3')).toBe(2);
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
});
