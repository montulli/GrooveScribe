// The staffs of the editor's sheet music, of print and of the downloads (Mike's picks, from his Page Builder): the notes sit
// midway between the time signature (the clef, on the lines after the first) and the closing bar line, as much room before
// the first as after the last (more after a long one: roomOfItsOwn), and the staff's lines are hair-thin. The embed player doesn't use it: lesson pages keep
// their layout. Pure: text in, text out.
//
// abc2svg can't be asked for that room, so the music is drawn again at other widths, each line taken from the drawing that
// puts its last note in place, its notes moved to their start, and its staff ended where every staff ends.

// Print and the downloads: a staff this wide (in the music's own units; it is 24 tall). At 6.5in on a letter page that is
// Mike's favourite staff, measured from a PDF of his.
export const PAPER_STAFF_WIDTH = 512;

// the room before the first note and after the last (0.23in on paper)
const ROOM = 18;
const CLEF_END = 14;
const HALF_HEAD = 3.5;
const BAR_LINES = 3; // (a double bar line's width)
const START_WITHOUT_SIGNATURE = 36.5; // where abc2svg starts the notes of a line without a time signature

const LINE_THICKNESS = 0.57; // (abc2svg's own is 0.7)
const CLOSE_ENOUGH = 0.7; // how far off its place a last note may be
const MOST_DRAWINGS = 7; // of one groove, the first included (a long one takes a while)

const TIME_SIGNATURE =
  /<g style="font:bold 16px serif"\s+transform="translate\(([\d.]+),[^)]*\) scale\(1\.2,1\)">[\s\S]*?<\/g>/g;
const TITLE_BLOCK = [
  /<text[^>]* x="0\.00"[^>]*>[^<]*<\/text>/g, // the title and the comment
  /<text[^>]*text-anchor="end"[^>]*>[^<]*<\/text>/g, // the author
  /<rect class="fill"[^>]* rx="[^>]*>(?:<\/rect>)?/g, // the exercise number's circle
  /<text[^>]*fill:white[^>]*>[^<]*<\/text>/g, // and the number
];
const HEAD_OR_REST = /<use x="([\d.]+)" y="[^"]*" xlink:href="#(?:[hH]d|\w+head|r\d+)"/g;
const EACH_DRAWING = /<svg[\s\S]*?<\/svg>/g;

const QUARTER = 8; // in the ABC's own lengths (L:1/32)
const SAME_PLACE = 5; // heads closer than this are of one chord
const ABC_TOKEN = /\([\d:]+|\[|\]\d*|[a-gA-Gxz]\d*/g; // a tuplet's start, a chord's start and end, a note or a rest

// one voice of a line of music: the notes and rests drawn, as [when each starts, its length], and how long the line is
function eventsOf(text) {
  const drawn = [];
  let time = 0;
  let inTuplet = 0; // notes of it still to come
  let tupletBy = 1;
  let chord = -1; // the length of the one being read; -1 outside a chord
  const add = (length, isDrawn) => {
    const played = length * (inTuplet-- > 0 ? tupletBy : 1);
    if (isDrawn) drawn.push([time, played]);
    time += played;
  };
  const music = text
    .replace(/"[^"]*"/g, '') // stickings
    .replace(/![^!]*!/g, '') // accents and other marks
    .replace(/\{[^{}]*\}/g, '') // grace notes
    .replace(/[,']/g, ''); // octave marks, between a note and its length (^d,4)
  for (const [token] of music.matchAll(ABC_TOKEN)) {
    const kind = token[0];
    const length = Number(token.slice(1)) || 1;
    if (kind === '(') {
      const [count, inTimeOf = count, notes = count] = token.slice(1).split(':').map(Number);
      inTuplet = notes;
      tupletBy = inTimeOf / count;
    } else if (kind === '[') {
      chord = 0;
    } else if (kind === ']') {
      add(chord * length, true); // (a chord's length is on its notes, [c4F4], or after it, [cF]4)
      chord = -1;
    } else if (chord >= 0) {
      chord = chord || length;
    } else {
      add(length, kind !== 'x'); // (an x is an unseen rest)
    }
  }
  return { drawn, time };
}

/**
 * How much longer than an even note the last one of each line of music is spaced: a quarter note after 1/32 notes takes 1.8
 * of their steps more. 0 for even notes, and for one only a little longer that is under a quarter note (a groove of
 * 1/16 notes that ends on an 1/8 note). By abc2svg's own rule: twice as long, the square root of 2 as wide.
 * @param {string} abc
 * @returns {number[]}
 */
export function roomOfItsOwn(abc) {
  /** @type {{drawn: number[][], time: number}[][]} */
  const lines = [];
  const voices = {}; // each one's lines so far, and the one being read (a line goes on after a \)
  let voice = null;
  for (const row of abc.split('\n')) {
    const named = /^V:(\w+)/.exec(row);
    if (named) {
      voice = voices[named[1]] = voices[named[1]] || { count: 0, text: '' };
    } else if (voice && row.trim() && !/^(%|[A-Za-z]:|\s*<)/.test(row)) {
      voice.text += row.replace(/\\\s*$/, ' ');
      if (!/\\\s*$/.test(row)) {
        if (!lines[voice.count]) lines.push([]);
        lines[voice.count].push(eventsOf(voice.text));
        voice.count++;
        voice.text = '';
      }
    }
  }
  return lines.map((all) => {
    const drawn = all.flatMap((one) => one.drawn);
    if (!drawn.length) return 0;
    const end = Math.max(...all.map((one) => one.time));
    const last = end - Math.max(...drawn.map(([start]) => start));
    const shortest = Math.min(...drawn.map(([, length]) => length));
    const deserves = last >= QUARTER || last >= 4 * shortest;
    return deserves ? Math.max(0, Math.min(Math.sqrt(last / shortest), 3) - 1) : 0;
  });
}

// where the first and the last note (or rest) of a line are, across, and the smallest step between two; null for an empty staff
function notesSpan(drawing) {
  const places = Array.from(drawing.matchAll(HEAD_OR_REST), (found) => Number(found[1]));
  if (!places.length) return null;
  places.sort((a, b) => a - b);
  const steps = places.slice(1).map((place, i) => place - places[i]);
  const step = Math.min(...steps.filter((width) => width > SAME_PLACE)); // the closest two
  return {
    first: places[0],
    last: places[places.length - 1],
    step: Number.isFinite(step) ? step : 0,
  };
}

// how wide a drawing's staff is
function staffWidth(drawing) {
  const staff = /h([\d.]+)m-/.exec(drawing);
  return staff ? Number(staff[1]) : 0;
}

// a drawing's staff, its closing bar line and what is written at its right (the author) put where `full`'s are, its notes
// staying where they are; its lines made thin
function withStaffEnd(drawing, full) {
  const drawn = staffWidth(drawing);
  const wide = staffWidth(full);
  const end = wide.toFixed(2);
  const was = drawn.toFixed(2);
  const size = /<svg[^>]*?\swidth="([^"]*)"[^>]*?\sviewBox="\S+ \S+ (\S+)/.exec(full);
  return drawing
    .replace(/<svg[^>]*>/, (tag) =>
      size
        ? tag
            .replace(/\swidth="[^"]*"/, ' width="' + size[1] + '"')
            .replace(/(viewBox="\S+ \S+ )\S+/, '$1' + size[2])
        : tag
    )
    .replace(/<path class="stroke"\s+d="([^"]*)"/g, (all, d) => {
      if (!d.includes('h' + was)) return all;
      const lines = d.split('h' + was).join('h' + end);
      const thin = '<path class="stroke" style="stroke-width:' + LINE_THICKNESS + '" d="';
      return thin + lines.split('m-' + was).join('m-' + end) + '"';
    })
    .replace(
      /(<path class="stroke"\s+d="m)([\d.]+)( [\d.]+v-24\.00")/g,
      (all, before, x, after) => {
        const fromEnd = drawn - Number(x); // (a double bar line is two, 3 apart)
        return fromEnd < 3.5 ? before + (wide - fromEnd).toFixed(2) + after : all;
      }
    )
    .replace(/<text[^>]*text-anchor="end"[^>]*>/g, (tag) =>
      tag.replace(/ x="([\d.]+)"/, (all, x) =>
        Math.abs(drawn - Number(x)) < 3.5
          ? ' x="' + (Number(x) + wide - drawn).toFixed(2) + '"'
          : all
      )
    );
}

// a line's notes moved over; the title block, staff, clef, time signature and closing bar line stay
function withNotesMoved(drawing, by) {
  const wide = staffWidth(drawing);
  const [open, close] = ['<g transform="scale(0.75)">', '</g></svg>'];
  const start = drawing.indexOf(open) + open.length;
  const stop = drawing.lastIndexOf('</g>', drawing.lastIndexOf('</svg>'));
  if (
    start < open.length ||
    stop < start ||
    !drawing.slice(stop).replace(/\s/g, '').startsWith(close)
  )
    return drawing;
  let staying = '';
  const stay = (part) => {
    staying += part;
    return '';
  };
  const moving = TITLE_BLOCK.reduce(
    (all, part) => all.replace(part, stay),
    drawing.slice(start, stop)
  )
    .replace(TIME_SIGNATURE, stay)
    .replace(/<path class="stroke"[^>]*>(?:<\/path>)?|<use [^>]*#pclef"[^>]*>/g, (part) => {
      const bar = / d="m([\d.]+) [\d.]+v-24\.00"/.exec(part);
      const stays = part.includes('#pclef') || part.includes('h' + wide.toFixed(2));
      if (!stays && !(bar && Number(bar[1]) > wide - 3.5)) return part;
      return stay(part);
    });
  const moved = '<g transform="translate(' + by + ',0)">' + moving + '</g>';
  return drawing.slice(0, start) + staying + moved + drawing.slice(stop);
}

// how far a line's notes go from where abc2svg starts them, to have their room after the time signature or the clef
function moveToStart(drawing) {
  const [signature] = Array.from(drawing.matchAll(TIME_SIGNATURE));
  if (!signature) return CLEF_END + ROOM + HALF_HEAD - START_WITHOUT_SIGNATURE;
  const middle = Number(signature[1]);
  const digits = Array.from(signature[0].matchAll(/>(\d+)</g), (found) => found[1].length);
  const end = middle + Math.max(...digits) * 4.8; // (a digit is 9.6 wide)
  const start = 2 * middle - 12.5; // (abc2svg's: the wider the time signature, the further on)
  return end + ROOM + HALF_HEAD - start;
}

/**
 * The sheet music of an ABC source with its notes centred between the time signature and the end of each staff. A line that doesn't fill its staff (a
 * permutation's last one) and the legend are left as they are.
 * @param {string} abc
 * @param {(abc: string) => string} render abc2svg's drawings (an <svg> a line of music) of an ABC source
 * @returns {string}
 */
export function centredStaffs(abc, render) {
  const pageWidth = /^%%pagewidth ([\d.]+)px$/m;
  const asDrawn = render(abc);
  /** @type {string[]} */
  const lines = asDrawn.match(EACH_DRAWING) || [];
  const wide = Math.max(0, ...lines.map(staffWidth));
  if (!wide || !pageWidth.test(abc)) return asDrawn;
  const hasLegend = lines.some((line) => line.includes('>Hi-Hat<'));
  const staffs = lines.filter((line) => staffWidth(line) > 0);
  const firstLine = lines.indexOf(staffs[0]);
  const rooms = roomOfItsOwn(abc);

  // every drawing made so far serves every line: lines alike need the same width
  const drawings = [{ width: wide, lines }];
  const drawAt = (width) => {
    // (the title keeps the size it has: only the page is narrower)
    const drawn = render(abc.replace(pageWidth, `%%pagewidth ${(width * 0.75).toFixed(2)}px`));
    const found = drawn.match(EACH_DRAWING) || [];
    // (too narrow for its notes: a line was broken in two)
    const drawing = { width, lines: found.length === lines.length ? found : null };
    drawings.push(drawing);
    return drawing;
  };

  const centred = lines.map((line, at) => {
    const isLegend = hasLegend && at === firstLine;
    const span = notesSpan(line);
    if (isLegend || !span || Math.abs(staffWidth(line) - wide) > 1) return line;
    const move = moveToStart(line);
    // a long last note has room of its own, in steps of the notes as they will be
    const own = rooms.length === staffs.length ? rooms[staffs.indexOf(line)] : 0;
    const steps = span.last > span.first ? (own * span.step) / (span.last - span.first) : 0;
    const farthest = wide - BAR_LINES - ROOM - HALF_HEAD;
    const start = span.first + move;
    const lastNote = start + (farthest - start) / (1 + steps);
    const wanted = lastNote - move;
    let best = { line, off: Math.abs(span.last - wanted) };
    const look = ({ lines: drawn }) => {
      const places = drawn && notesSpan(drawn[at]);
      if (!places) return null;
      const off = Math.abs(places.last - wanted);
      if (off < best.off) best = { line: drawn[at], off };
      return places;
    };
    if (span.last - span.first >= 1) {
      drawings.forEach(look);
      // the notes spread nearly in step with the width, so the second try is there or very near
      let { width, last } = { width: wide, last: span.last };
      while (best.off > CLOSE_ENOUGH && drawings.length < MOST_DRAWINGS) {
        width = span.first + ((width - span.first) * (wanted - span.first)) / (last - span.first);
        const before = best.off;
        const places = look(drawAt(width));
        if (!places || best.off >= before) break;
        last = places.last;
      }
    }
    const ended = withStaffEnd(best.line, line);
    // (music too busy to be drawn any closer starts sooner, rather than run past the end; a long last note's own room goes
    // first)
    return withNotesMoved(ended, Math.min(move, farthest - notesSpan(ended).last));
  });
  let next = 0;
  return asDrawn.replace(EACH_DRAWING, () => centred[next++]);
}
