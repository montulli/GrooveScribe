import { describe, it, expect } from 'vitest';
import { autoSpeedUpIncrease } from '../../js/embedMetronomeOptions.js';

describe('autoSpeedUpIncrease (embed Auto Speed Up)', () => {
  it('adds the full amount once each interval has played', () => {
    const state = { lastIncreaseMs: 0, remainder: 0 };
    expect(autoSpeedUpIncrease(state, 2 * 60 * 1000, 5, 2)).toBe(5);
    expect(autoSpeedUpIncrease(state, 4 * 60 * 1000, 5, 2)).toBe(5);
  });

  it('carries the fraction forward so short passes add up exactly', () => {
    // 5 BPM every 2 minutes, checked every 3 seconds: 0.125 BPM a pass
    const state = { lastIncreaseMs: 0, remainder: 0 };
    let total = 0;
    for (let ms = 3000; ms <= 2 * 60 * 1000; ms += 3000) {
      total += autoSpeedUpIncrease(state, ms, 5, 2);
    }
    expect(total).toBe(5);
  });

  it('adds nothing when no time has passed', () => {
    const state = { lastIncreaseMs: 1000, remainder: 0 };
    expect(autoSpeedUpIncrease(state, 1000, 5, 2)).toBe(0);
  });
});
