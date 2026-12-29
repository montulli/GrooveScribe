// The staffs of the editor's sheet music, of print and of the downloads (Mike's picks, from his Page Builder): the notes sit
// midway between the time signature (the clef, on the lines after the first) and the closing bar line, as much room before
// the first as after the last, and the staff's lines are hair-thin. The embed player doesn't use it: lesson pages keep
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

// where the first and the last note (or rest) of a line are, across; null for an empty staff
function notesSpan(drawing) {
  const places = Array.from(drawing.matchAll(HEAD_OR_REST), (found) => Number(found[1]));
  return places.length ? { first: Math.min(...places), last: Math.max(...places) } : null;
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
  const lines = asDrawn.match(EACH_DRAWING) || [];
  const wide = Math.max(0, ...lines.map(staffWidth));
  if (!wide || !pageWidth.test(abc)) return asDrawn;
  const hasLegend = lines.some((line) => line.includes('>Hi-Hat<'));
  const firstLine = lines.findIndex((line) => staffWidth(line) > 0);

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
    const lastNote = wide - BAR_LINES - ROOM - HALF_HEAD;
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
    // (music too busy to be drawn any closer starts sooner, rather than run past the end)
    return withNotesMoved(ended, Math.min(move, lastNote - notesSpan(ended).last));
  });
  let next = 0;
  return asDrawn.replace(EACH_DRAWING, () => centred[next++]);
}
