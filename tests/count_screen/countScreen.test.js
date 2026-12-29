import { describe, it, expect } from 'vitest';
import { beatAtPercent, addTap, tapTempo } from '../../js/countScreen.js';

describe('beatAtPercent', () => {
  it('counts the beats of one bar', () => {
    expect([0, 0.24, 0.25, 0.5, 0.74, 0.75, 0.99].map((p) => beatAtPercent(p, 1, 4))).toEqual([
      1, 1, 2, 3, 3, 4, 4,
    ]);
  });
  it('starts again each bar of a longer pass', () => {
    // two bars of 3/4: six beats in the pass
    expect([0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6].map((p) => beatAtPercent(p, 2, 3))).toEqual([
      1, 2, 3, 1, 2, 3,
    ]);
  });
  it('allows for a note landing a hair before its beat', () => {
    expect(beatAtPercent(0.25 - 1e-9, 1, 4)).toBe(2);
    expect(beatAtPercent(0.5 - 1e-10, 2, 4)).toBe(1); // the second bar's downbeat
  });
  it('stays in range', () => {
    expect(beatAtPercent(1, 1, 4)).toBe(1);
    expect(beatAtPercent(-0.1, 1, 4)).toBe(1);
    expect(beatAtPercent(0.5, 0, 7)).toBe(4);
  });
});

describe('tapTempo', () => {
  it('needs two taps', () => {
    expect(tapTempo([])).toBe(0);
    expect(tapTempo([1000])).toBe(0);
  });
  it('averages the gaps between the last taps', () => {
    expect(tapTempo([0, 500, 1000, 1500])).toBe(120);
    expect(tapTempo([0, 600, 1100, 1700, 2200])).toBe(109); // 550ms on average
    // only the last five taps count
    expect(tapTempo([0, 5000, 5500, 6000, 6500, 7000])).toBe(120);
  });
  it('keeps to the BPM slider range', () => {
    expect(tapTempo([0, 100])).toBe(300);
    expect(tapTempo([0, 5000])).toBe(12);
    expect(tapTempo([0, 6500])).toBe(10);
  });
});

describe('addTap', () => {
  const tap = (...times) => times.reduce(addTap, []);
  it('keeps taps as slow as 10 BPM', () => {
    expect(tap(0, 6000, 12000, 18000)).toEqual([0, 6000, 12000, 18000]);
    expect(tapTempo(tap(0, 6000, 12000))).toBe(10);
    expect(tap(0, 7000)).toEqual([7000]); // slower than any tempo: a new start
  });
  it('allows for a hand that is not quite even', () => {
    expect(tap(0, 480, 1010, 1490)).toHaveLength(4);
  });
  it('starts a new tempo after a pause, without the old taps in it', () => {
    expect(tap(0, 500, 1000, 4000)).toEqual([4000]);
    expect(tapTempo(tap(0, 500, 1000, 4000, 5000, 6000))).toBe(60);
  });
  it('goes over to a much faster tempo at once', () => {
    expect(tapTempo(tap(0, 6000, 12000, 12500))).toBe(120);
  });
});
