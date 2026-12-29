import { describe, expect, it } from 'vitest';
import { centredStaffs, roomOfItsOwn } from '../js/staffLayout.js';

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

  it('gives a long last note room of its own, unless the line is too busy', () => {
    const quarterLast = ABC + '\nL:1/32\nV:Hands stem=up\nc1c1c1 c8 ||';
    const step = (notes) => notes[1] - notes[0];
    const { notes } = read(centredStaffs(quarterLast, (a) => line(widthOf(a), 48.5, 1, '4/4')));
    expect(notes[0] - 3.5 - 35.3).toBeCloseTo(18, 1); // the first is where it always is
    const after = 800 - 3 - 3.5 - 18 - notes[3];
    expect(after / step(notes)).toBeGreaterThan(1.75); // (1.83, near enough)
    expect(after / step(notes)).toBeLessThan(1.9);
    // no narrower drawing to be had: the notes start where they do without it, clear of the time signature
    const busy = line(800, 48.5, 0.1, '4/4');
    const draw = (a) => (widthOf(a) === 800 ? busy : busy + busy);
    expect(read(centredStaffs(quarterLast, draw)).notes).toEqual(
      read(centredStaffs(ABC, draw)).notes
    );
  });

  it("leaves the legend, and a line that doesn't fill its staff, as they are", () => {
    const legend = line(800, 48.5, 1, '4/4').replace('<g ', '<text>Hi-Hat</text><g ');
    const short = line(400, 36.5, 1);
    expect(centredStaffs(ABC, () => legend + short)).toBe(legend + short);
  });
});

// a long note at the end of a line has the room it deserves (Mike: a quarter note after 1/32 notes was pushed to the bar line)
describe('roomOfItsOwn', () => {
  const music = (...lines) =>
    'X:6\nM:4/4\nL:1/32\n%%beginsvg\n <defs>\n</defs>\n%%endsvg\nK:C clef=perc\n' +
    lines
      .map(
        (hands) =>
          `V:Stickings\n"R"x1"L"x1x6 x8 x8 x8 ${hands.slice(hands.lastIndexOf(' '))}\nV:Hands stem=up\n%%voicemap drum\n${hands}`
      )
      .join('\n');
  const room = (...lines) => roomOfItsOwn(music(...lines)).map((steps) => Number(steps.toFixed(2)));
  const THIRTYSECONDS = 'c1c1c1c1c1c1c1c1 '.repeat(3);

  it('gives a quarter note after shorter notes more, the shorter they are', () => {
    expect(room(`${THIRTYSECONDS}!accent!c8 ||`)).toEqual([1.83]);
    expect(room('[c2F2]c2c2c2 c2c2c2c2 [c2F2]c2c2c2 c8 ||')).toEqual([1]);
    expect(room('c4c4 c4c4 c4c4 [c8F8] ||')).toEqual([0.41]);
    expect(room('c2c2c2c2 c2c2c2c2 c8 z8 ||')).toEqual([1]); // a rest too
  });

  it('leaves even notes centred, and those a little longer at the end', () => {
    expect(room('^g8 ^g8 ^g8 ^g8 ||')).toEqual([0]);
    expect(room('^g4^g4 !accent![c4^g4]^g4 [^g4F4]^g4 !accent![c4^g4]^g4 ||')).toEqual([0]);
    expect(room('[^g4F4]^g2c2 ^g2c2^g4 ^g4^g4 ^g4[^g4F4] ||')).toEqual([0]); // 1/16 notes, then an 1/8 note
    expect(room(`${THIRTYSECONDS}c4c4 ||`)).toEqual([1]); // 1/32 notes, then an 1/8 note
  });

  it('goes by the note that starts last, in any voice and across the measures of a line', () => {
    expect(room('c2c2c2c2 c8 c8 c8 |\\\nV:Hands\nc8 c8 c8 c8 |', 'c8 c8 c8 c2c2c2c2 ||')).toEqual([
      1, 0,
    ]);
    const feet = music('c8 c8 c8 c8 ||') + '\nV:Feet stem=down\nF8 F8 F8 F2F2F2F2 ||';
    expect(roomOfItsOwn(feet)).toEqual([0]);
  });

  it('reads the length of a note with an octave mark (the hi-hat foot, the cymbals)', () => {
    expect(room("[^A'4F4]^d,2F2 ^A'4^d,2F2 [^A'4F4]^d,2F2 ^A'4^d,2F2 ||")).toEqual([0]);
    expect(
      room("(3:3:3^A'4^A'4^A'4 (3:3:3^d,4^A'4^A'4 (3:3:3^A'4^A'4^A'4 (3:3:3^d,4^A'4^A'4 ||")
    ).toEqual([0]);
    expect(room("^A'2^A'2^d,2^A'2 ^A'8 ^A'8 [^d,8F8] ||")).toEqual([1]);
  });

  it('reads the length of a chord on its notes or after it', () => {
    expect(room('F4^d,2F2 z4[F^d,]4 F4^d,2F2 z4[F^d,]4 ||')).toEqual([0]);
    expect(room('c2c2c2c2 c8 c8 [F^d,]8 ||')).toEqual([1]);
  });

  it('counts tuplets, flams and chords as they are played', () => {
    expect(room('(5:4:5c2c2c2c2c2 c8 c8 c8 ||')).toEqual([1.24]);
    expect(room('{/c}c2c2c2c2 c8 c8 [^g8c8F8] ||')).toEqual([1]);
    expect(roomOfItsOwn('X:6\nK:C\nV:Hands\nx8 x8 x8 x8 ||')).toEqual([0]);
    expect(roomOfItsOwn('X:6\nK:C')).toEqual([]);
  });
});
