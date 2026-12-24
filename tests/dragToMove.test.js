import { describe, it, expect } from 'vitest';
import { placeAfterDrag, movesAside } from '../js/dragToMove.js';

// Dragging an item of a list to another place (a book page's exercises, Mike's pick): where it lands, and how the
// others make room. The dragging itself is in the browser tests (ui.spec.js, "Book page").
describe('drag to move', () => {
  // four items of 30, 10 apart: 0-30, 40-70, 80-110, 120-150
  const even = [0, 40, 80, 120].map((start) => ({ start, size: 30 }));

  it('goes past a neighbour once its front edge crosses that one’s middle', () => {
    expect(placeAfterDrag(even, 1, 0)).toBe(1);
    expect(placeAfterDrag(even, 1, 25)).toBe(1); // its end is on the next one's middle, 95: not yet
    expect(placeAfterDrag(even, 1, 26)).toBe(2);
    expect(placeAfterDrag(even, 1, 66)).toBe(3);
    expect(placeAfterDrag(even, 1, 500)).toBe(3); // no further than the last place
    expect(placeAfterDrag(even, 1, -25)).toBe(1); // its start is on the first one's middle, 15: not yet
    expect(placeAfterDrag(even, 1, -26)).toBe(0);
    expect(placeAfterDrag(even, 3, -500)).toBe(0);
  });

  it('works with items of different sizes (a line with stickings and a note is taller)', () => {
    const lines = [
      { start: 0, size: 100 },
      { start: 110, size: 20 },
      { start: 140, size: 60 },
    ];
    expect(placeAfterDrag(lines, 0, 20)).toBe(0); // its end is on the short one's middle, 120
    expect(placeAfterDrag(lines, 0, 21)).toBe(1);
    expect(placeAfterDrag(lines, 0, 71)).toBe(2);
    expect(placeAfterDrag(lines, 2, -21)).toBe(1);
    expect(placeAfterDrag(lines, 2, -91)).toBe(0);
  });

  it('moves the ones between aside by the room it leaves, and no others', () => {
    expect(movesAside(even, 0, 2)).toEqual([0, -40, -40, 0]);
    expect(movesAside(even, 3, 1)).toEqual([0, 40, 40, 0]);
    expect(movesAside(even, 2, 2)).toEqual([0, 0, 0, 0]);
  });
});
