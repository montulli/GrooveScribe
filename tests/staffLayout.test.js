import { describe, expect, it } from 'vitest';
import { centredStaffs } from '../js/staffLayout.js';

// a line as abc2svg writes it: a title block, then four notes from `first` on, `after` steps of room after the last
const line = (width, first, after, signature = '') => {
  const step = (width - first) / (3 + after);
  const notes = [0, 1, 2, 3].map(
    (i) =>
      `<use x="${(first + i * step).toFixed(2)}" y="52.04" xlink:href="#${i % 2 ? 'r4' : 'Xhead'}"/>`
  );
  const w = width.toFixed(2);
  const [top, bottom] = signature.split('/');
  const time = signature
    ? `<g style="font:bold 16px serif"\n\ttransform="translate(${(first + 12.5) / 2},79.04) scale(1.2,1)">` +
      `<text y="-12">${top}</text><text>${bottom}</text></g>`
    : '';
  return (
    `<svg color="black"\n\twidth="${width}in" height="1in" viewBox="0 -2 ${width * 0.75} 77">\n<g transform="scale(0.75)">` +
    `<text class="f1_1" x="0.00" y="9">Title</text><text x="${w}" y="9" text-anchor="end">Mike</text>` +
    `<path class="stroke" d="m${w} 79.04v-24.00"/>\n<path class="stroke" d="m${(width - 3).toFixed(2)} 79.04v-24.00"/>` +
    `<path class="stroke" d="m0.00 79.04\nh${w}m-${w} -6h${w}m-${w} -6h${w}"/><use x="12.00" y="67.04" xlink:href="#pclef"/>` +
    `${time}<text class="f6_1" x="44.68" y="20">R</text>${notes.join('')}</g>\n</svg>`
  );
};
const ABC = 'X:6\nM:4/4\n%%pagewidth 600px\nK:C';
const widthOf = (source) => Number(/pagewidth ([\d.]+)px/.exec(source)[1]) / 0.75;
// a finished line: what stays where it was, and its notes where they show
const read = (svg) => {
  const [still, moved] = svg.split(/<g transform="translate\([-\d.]+,0\)">/);
  const by = Number(/<g transform="translate\(([-\d.]+),0\)">/.exec(svg)[1]);
  const notes = Array.from(moved.matchAll(/<use x="([\d.]+)"/g), (m) => Number(m[1]) + by);
  return { still, moved, notes };
};

describe('centredStaffs', () => {
  it('leaves the same room after the time signature as before the closing bar line', () => {
    for (const [signature, first, signatureEnd] of [
      ['4/4', 48.5, 35.3],
      ['12/8', 61.5, 46.6],
    ])
      for (const after of [0.4, 1, 2]) {
        const { notes } = read(
          centredStaffs(ABC, (a) => line(widthOf(a), first, after, signature))
        );
        expect(notes[0] - 3.5 - signatureEnd).toBeCloseTo(18, 1);
        expect(Math.abs(800 - 3 - 3.5 - notes[3] - 18)).toBeLessThan(0.8);
      }
  });

  it('moves only the notes and stickings: the title block, staff, clef and time signature stay', () => {
    const svg = centredStaffs(ABC, (a) => line(widthOf(a), 48.5, 1, '4/4'));
    const { still, moved } = read(svg);
    expect(svg).toMatch(/\swidth="800in" height="1in" viewBox="0 -2 600 77"/);
    expect(still.match(/h800\.00/g)).toHaveLength(3);
    for (const part of ['>Title<', 'x="800.00" y="9" text-anchor="end">Mike', '#pclef', '>4<'])
      expect(still).toContain(part);
    expect(still).toContain('d="m800.00 79.04v-24.00"');
    expect(still).toContain('d="m797.00 79.04v-24.00"');
    expect(moved).toContain('>R<');
    expect(moved).not.toMatch(/Title|Mike|pclef|v-24\.00/);
  });

  it('a line without a time signature has that room after the clef', () => {
    const svg = centredStaffs(
      ABC,
      (a) => line(widthOf(a), 48.5, 1, '4/4') + '\n' + line(widthOf(a), 36.5, 1)
    );
    const { notes } = read(svg.slice(svg.lastIndexOf('<svg')));
    expect(notes[0] - 3.5 - 14).toBeCloseTo(18, 1);
    expect(Math.abs(800 - 3 - 3.5 - notes[3] - 18)).toBeLessThan(0.8);
  });

  it('draws a long groove only a few times: lines alike share the drawing they need', () => {
    let drawn = 0;
    centredStaffs(ABC, (a) => {
      drawn++;
      return [48.5, ...Array(7).fill(36.5)]
        .map((x, i) => line(widthOf(a), x, 1, i ? '' : '4/4'))
        .join('\n');
    });
    expect(drawn).toBeLessThan(7);
  });

  it('a line that would break in two if drawn closer keeps its notes on the staff', () => {
    const busy = line(800, 48.5, 0.1, '4/4');
    const { notes } = read(centredStaffs(ABC, (a) => (widthOf(a) === 800 ? busy : busy + busy)));
    expect(notes[3]).toBeLessThan(800 - 3 - 18);
  });

  it("leaves the legend, and a line that doesn't fill its staff, as they are", () => {
    const legend = line(800, 48.5, 1, '4/4').replace('<g ', '<text>Hi-Hat</text><g ');
    const short = line(400, 36.5, 1);
    expect(centredStaffs(ABC, () => legend + short)).toBe(legend + short);
  });
});
