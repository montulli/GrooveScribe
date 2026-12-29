import { describe, it, expect } from 'vitest';
import { typeTempo } from '../../js/tempoPad.js';

// The full-screen count's number pad: what the keys make of what has been typed.
const type = (...keys) => keys.reduce(typeTempo, null);

describe('typeTempo', () => {
  it('replaces the old tempo with the first digit, and takes up to three', () => {
    expect(type('1')).toBe('1');
    expect(type('1', '3', '7')).toBe('137');
    expect(type('1', '3', '7', '9')).toBe('137');
  });
  it('does not start with a 0', () => {
    expect(type('0')).toBeNull(); // nothing typed: the old tempo still shows
    expect(type('0', '9', '0')).toBe('90');
  });
  it('deletes the last digit, or the old tempo at once', () => {
    expect(type('1', '2', 'back')).toBe('1');
    expect(type('1', 'back')).toBe('');
    expect(type('back')).toBe('');
    expect(type('back', 'back', '6', '0')).toBe('60');
  });
});
