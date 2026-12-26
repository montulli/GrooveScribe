import { describe, expect, it } from 'vitest';
import { centredStaffs } from '../js/staffLayout.js';

// a line as abc2svg writes it: four notes from `first` on, `after` steps of room after the last
const line = (width, first, after, name = '') => {
  const step = (width - first) / (3 + after);
  const notes = [0, 1, 2, 3].map(
    (i) =>
      `<use x="${(first + i * step).toFixed(2)}" y="52.04" xlink:href="#${i % 2 ? 'r4' : 'Xhead'}"/>`
  );
  const w = width.toFixed(2);
  return (
    `<svg color="black"\n\twidth="${width}in" height="1in" viewBox="0 -2 ${width * 0.75} 77">\n<g transform="scale(0.75)">` +
    `<path class="stroke" d="m${w} 79.04v-24.00"/>\n<path class="stroke" d="m${(width - 3).toFixed(2)} 79.04v-24.00"/>` +
    `<path class="stroke" d="m0.00 79.04\nh${w}m-${w} -6h${w}m-${w} -6h${w}"/><use x="12.00" y="67.04" xlink:href="#pclef"/>` +
    `<text x="${w}" y="9" text-anchor="end">${name}</text>${notes.join('')}</g>\n</svg>`
  );
};
const abc = (signature = '4/4') => `X:6\nM:${signature}\n%%pagewidth 600px\nK:C`;
const widthOf = (source) => Number(/pagewidth ([\d.]+)px/.exec(source)[1]) / 0.75;
const places = (svg) =>
  Array.from(svg.matchAll(/<use x="([\d.]+)"[^>]*#(?:Xhead|r4)"/g), (m) => Number(m[1]));

describe('centredStaffs', () => {
  it('leaves as much room after the last note as before the first, the staff and its frame staying', () => {
    for (const after of [0.4, 1, 2]) {
      const svg = centredStaffs(abc(), (a) => line(widthOf(a), 48.5, after, 'Mike'));
      const notes = places(svg);
      expect(notes[0]).toBe(48.5);
      expect(Math.abs(800 - notes[3] - 48.5)).toBeLessThan(0.8);
      expect(svg).toMatch(/\swidth="800in" height="1in" viewBox="0 -2 600 77"/);
      expect(svg.match(/h800\.00/g)).toHaveLength(3);
      expect(svg).toContain('d="m800.00 79.04v-24.00"');
      expect(svg).toContain('d="m797.00 79.04v-24.00"');
      expect(svg).toContain('<text x="800.00" y="9" text-anchor="end">Mike'); // the author stays at the right
    }
  });

  it("starts every line's notes under the first line's, whatever the time signature's width", () => {
    for (const [signature, first] of [
      ['4/4', 48.5],
      ['12/8', 61.5],
    ]) {
      const svg = centredStaffs(abc(signature), (a) =>
        [first, 36.5].map((x) => line(widthOf(a), x, 1)).join('\n')
      );
      const notes = places(svg);
      const move = first - 36.5;
      expect(svg).toContain(`<g transform="translate(${move},0)">`);
      expect(notes[4] + move).toBe(first);
      expect(Math.abs(notes[7] + move - notes[3])).toBeLessThan(1.5);
    }
  });

  it('draws a long groove only a few times: lines alike share the drawing they need', () => {
    let drawn = 0;
    centredStaffs(abc(), (a) => {
      drawn++;
      return [48.5, ...Array(7).fill(36.5)].map((x) => line(widthOf(a), x, 1)).join('\n');
    });
    expect(drawn).toBeLessThan(5);
  });

  it('keeps the drawing when a narrower one would break the line in two', () => {
    const wide = line(800, 48.5, 0.2);
    const svg = centredStaffs(abc(), (a) =>
      widthOf(a) < 799 ? wide + wide : line(800, 48.5, 0.2)
    );
    expect(places(svg)).toEqual(places(wide));
  });

  it("leaves the legend, and a line that doesn't fill its staff, as they are", () => {
    const legend = line(800, 48.5, 1).replace('<g ', '<text>Hi-Hat</text><g ');
    const short = line(400, 36.5, 1);
    const svg = centredStaffs(abc(), () => legend + short);
    expect(svg).toBe(legend + short);
  });
});
