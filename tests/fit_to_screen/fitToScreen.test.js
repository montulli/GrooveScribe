import { describe, it, expect } from 'vitest';
import { fittingZoom } from '../../js/fitToScreen.js';

// the zoom in hundredths (1.3 -> 130), so the checks compare whole numbers
const pct = (m) => Math.round(fittingZoom(m) * 100);

describe('fittingZoom', () => {
  it('grows the zoomed cards into the room left, in steps of 0.05', () => {
    // 400px of cards and 200px of the rest in 800px: the cards may take 600px, so 1.5x, kept to 1.3
    expect(pct({ zoom: 1, contentHeight: 600, zoomedHeight: 400, availableHeight: 800 })).toBe(130);
    // room for 1.12x: rounded down to 1.1
    expect(pct({ zoom: 1, contentHeight: 600, zoomedHeight: 400, availableHeight: 648 })).toBe(110);
  });
  it('never shrinks below the normal size', () => {
    expect(pct({ zoom: 1, contentHeight: 900, zoomedHeight: 600, availableHeight: 700 })).toBe(100);
  });
  it('works from a zoom already applied', () => {
    // at 1.2 the cards are 480px; the rest 200px; 700px available: the cards may take 500px, 1.25x
    expect(pct({ zoom: 1.2, contentHeight: 680, zoomedHeight: 480, availableHeight: 700 })).toBe(
      125
    );
    // the screen got shorter: back down
    expect(pct({ zoom: 1.3, contentHeight: 720, zoomedHeight: 520, availableHeight: 640 })).toBe(
      110
    );
  });
  it('with nothing to zoom, stays at 1', () => {
    expect(pct({ zoom: 1, contentHeight: 100, zoomedHeight: 0, availableHeight: 800 })).toBe(100);
  });
});
