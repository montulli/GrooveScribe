import { describe, expect, it } from 'vitest';
import { shortcutSheetHTML } from '../js/shortcutSheet.js';

const rows = (mac) => {
  const sheet = document.createElement('div');
  sheet.innerHTML = shortcutSheetHTML(mac);
  return Object.fromEntries(
    [...sheet.querySelectorAll('dl > div')].map((row) => [
      row.querySelector('dt').textContent,
      [...row.querySelectorAll('kbd')].map((key) => key.textContent).join('+'),
    ])
  );
};

describe('shortcutSheetHTML', () => {
  it("shows the keys of the computer it's on", () => {
    expect(rows(false)).toMatchObject({
      Undo: 'Ctrl+Z',
      Redo: 'Ctrl+Y',
      'Copy a beat': 'Ctrl+C',
      'Sweep notes on': 'Ctrl',
      'Sweep notes off': 'Alt',
    });
    expect(rows(true)).toMatchObject({
      Undo: 'Cmd+Z',
      Redo: 'Cmd+Shift+Z',
      'Copy a beat': 'Cmd+C',
      'Sweep notes on': 'Control',
      'Sweep notes off': 'Option',
    });
  });

  it('has every note key, the same on both', () => {
    for (const mac of [false, true]) {
      const all = rows(mac);
      const names =
        'Hi-hat,Open hi-hat,Ride,Ride bell,Crash,Snare,Accent,Ghost note,Kick,Hi-hat foot';
      expect(
        names
          .split(',')
          .map((name) => all[name])
          .join('')
      ).toBe('HORBCSAGKF');
    }
  });
});
