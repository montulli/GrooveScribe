// The staffs of the editor's sheet music, of print and of the downloads (Mike's pick, measured from a PDF of his favourite
// staffs). The embed player doesn't use it: lesson pages keep their layout. Pure: text in, text out.

// Print and the downloads: a staff this wide (in the music's own units; it is 24 tall), 6.5in on a letter page.
export const PAPER_STAFF_WIDTH = 512;

const LINE_THICKNESS = 0.57; // (abc2svg's own is 0.7)

/**
 * The sheet music with its staffs' lines a hair thinner, everything else as it is.
 * @param {string} svg abc2svg's drawings
 * @returns {string}
 */
export function withThinStaffs(svg) {
  // (a staff is one path: its lines, each drawn across and gone back from)
  return svg.replace(/<path class="stroke"(?=\s+d="m[^"]*h[\d.]+m-)/g, (path) => {
    return path + ' style="stroke-width:' + LINE_THICKNESS + '"';
  });
}
