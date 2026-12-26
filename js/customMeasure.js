// The custom measure (Mike's design, Dec 2026): every beat of a measure has its own subdivision, from one
// 1/4 note to 1/32 notes, so 1/16 notes, quintuplets, 1/8 triplets and 1/16 triplets can share one bar. It
// takes Mixed Division's place in the menus (old Mixed Division links still open as they always did).
//
// Storage: every beat sits on the 32nd-note grid (Div=32, eight places a beat) and uses only its first n
// places, n being the beat's notes: 1 (a 1/4 note), 2 (1/8), 3 (1/8 triplets), 4 (1/16), 5 (1/16
// quintuplets), 6 (1/16 triplets), 7 (1/16 septuplets) or 8 (1/32). So every measure is the same length,
// as the rest of GrooveScribe expects, and only what depends on time (the sheet music, playback, the
// highlights and the counts) reads the pattern: one number per beat. x/4 time only.
//
// Links: &Div=Custom&SubDiv=4536 (one pattern, the same in every measure) or &SubDiv=|4536|4448| (a pattern per
// measure: "Same in every measure" was off).

export const CUSTOM_DIVISION = 32; // the grid a custom measure is stored on
export const CUSTOM_PLACES_PER_BEAT = 8;
const PLACES_PER_BEAT_IN_TIME = 840; // the note memory's unit: every choice divides it

const SHORT_NAMES = {
  1: '1/4',
  2: '1/8',
  3: '1/8 trip',
  4: '1/16',
  5: 'Quints',
  6: '1/16 trip',
  7: 'Septs',
  8: '1/32',
};
const LONG_NAMES = {
  1: '1/4 notes',
  2: '1/8 notes',
  3: '1/8 triplets',
  4: '1/16 notes',
  5: '1/16 quintuplets',
  6: '1/16 triplets',
  7: '1/16 septuplets',
  8: '1/32 notes',
};

/**
 * A beat's subdivision as the grid's label and the chooser show it ("1/16", "Quints"), or in full.
 * @param {number} notesPerBeat 1 to 8
 * @param {boolean} [long] the full name ("1/16 quintuplets")
 * @returns {string}
 */
export function customBeatName(notesPerBeat, long) {
  return (long ? LONG_NAMES : SHORT_NAMES)[notesPerBeat] || '';
}

/**
 * One measure's pattern from a link's digits: one per beat, 1 to 8. A missing or bad digit repeats the
 * beat before it (1/16 notes for the first beat); extra digits are dropped.
 * @param {string} digits
 * @param {number} numBeats
 * @returns {number[]}
 */
function cleanPattern(digits, numBeats) {
  var pattern = [];
  for (var beat = 0; beat < numBeats; beat++) {
    var n = parseInt(String(digits).charAt(beat), 10);
    if (!(n >= 1 && n <= 8)) n = pattern.length ? pattern[pattern.length - 1] : 4;
    pattern.push(n);
  }
  return pattern;
}

/**
 * The patterns a link's SubDiv= value gives: "4536" is one pattern for every measure (same: true);
 * "|4536|4448|" is a pattern per measure (same: false), the last one repeated for any measures past it.
 * @param {string|false|null|undefined} value
 * @param {number} numBeats the time signature's top number
 * @param {number} numberOfMeasures
 * @returns {{patterns: number[][], same: boolean} | null} null when there is no usable value
 */
export function parseCustomBeats(value, numBeats, numberOfMeasures) {
  if (!value) return null;
  var text = String(value);
  try {
    text = decodeURIComponent(text);
  } catch {
    // a broken escape (a link cut short): the check below turns it away
  }
  text = text.trim();
  var parts = text.split('|').filter(function (part) {
    return part.length > 0;
  });
  if (!parts.length || !/^[0-9|]+$/.test(text)) return null;
  var patterns = [];
  for (var measure = 0; measure < Math.max(1, numberOfMeasures); measure++) {
    patterns.push(cleanPattern(parts[Math.min(measure, parts.length - 1)], numBeats));
  }
  return { patterns: patterns, same: text.indexOf('|') < 0 };
}

/**
 * The link's SubDiv= value for these patterns: one pattern when every measure shares it, else one per
 * measure between bars.
 * @param {number[][]} patterns one per measure
 * @param {boolean} same "Same in every measure"
 * @returns {string}
 */
export function customBeatsUrlValue(patterns, same) {
  if (same) return patterns[0].join('');
  return (
    '|' +
    patterns
      .map(function (pattern) {
        return pattern.join('');
      })
      .join('|') +
    '|'
  );
}

/**
 * Where a grid place falls in time, in 840ths of a beat from the start of its measure (the note memory's
 * unit), or -1 for one of a beat's unused places.
 * @param {number} indexInMeasure 0 to 8 * beats - 1
 * @param {number[]} pattern the measure's notes per beat
 * @returns {number}
 */
export function customPlaceInTime(indexInMeasure, pattern) {
  var beat = Math.floor(indexInMeasure / CUSTOM_PLACES_PER_BEAT);
  var k = indexInMeasure % CUSTOM_PLACES_PER_BEAT;
  var n = pattern[beat];
  if (!n || k >= n) return -1;
  return beat * PLACES_PER_BEAT_IN_TIME + (k * PLACES_PER_BEAT_IN_TIME) / n;
}

/**
 * The grid place at a time in the measure (840ths of a beat), or -1 when the beat's subdivision has no
 * place there.
 * @param {number} placeInTime
 * @param {number[]} pattern
 * @returns {number}
 */
export function customIndexAtTime(placeInTime, pattern) {
  var beat = Math.floor(placeInTime / PLACES_PER_BEAT_IN_TIME);
  var within = placeInTime - beat * PLACES_PER_BEAT_IN_TIME;
  var n = pattern[beat];
  if (!n || (within * n) % PLACES_PER_BEAT_IN_TIME !== 0) return -1;
  return beat * CUSTOM_PLACES_PER_BEAT + (within * n) / PLACES_PER_BEAT_IN_TIME;
}

/**
 * Is this grid place one of its beat's places (and not one of the unused ones after them)?
 * @param {number} indexInMeasure
 * @param {number[]} pattern
 * @returns {boolean}
 */
export function customPlaceIsUsed(indexInMeasure, pattern) {
  return customPlaceInTime(indexInMeasure, pattern) >= 0;
}

/**
 * The count of a grid place, as the Stickings row's count shows it: 1 e & a for 1/16 notes, 1 & a for
 * 1/8 triplets, 1 e & a ga for quintuplets, 1 & a 1 & a for 1/16 triplets, 1 & a 1 & a ga for septuplets
 * and 1 e & a 1 e & a for 1/32 notes (Mike's counting).
 * @param {number} indexInMeasure
 * @param {number[]} pattern
 * @returns {string}
 */
export function customCount(indexInMeasure, pattern) {
  var beat = Math.floor(indexInMeasure / CUSTOM_PLACES_PER_BEAT);
  var k = indexInMeasure % CUSTOM_PLACES_PER_BEAT;
  var n = pattern[beat];
  if (!n || k >= n) return '';
  var num = String(beat + 1);
  var counts = {
    1: [num],
    2: [num, '&'],
    3: [num, '&', 'a'],
    4: [num, 'e', '&', 'a'],
    5: [num, 'e', '&', 'a', 'ga'],
    6: [num, '&', 'a', num, '&', 'a'],
    7: [num, '&', 'a', num, '&', 'a', 'ga'],
    8: [num, 'e', '&', 'a', num, 'e', '&', 'a'],
  };
  return counts[n][k];
}

function gcd(a, b) {
  while (b) {
    var t = b;
    b = a % b;
    a = t;
  }
  return a;
}

/**
 * The fewest even steps a beat can be cut into so that every place of every beat in these measures
 * falls on a step, and so does every 1/16 note (for the 1/8 and 1/16 clicks): 4 * the patterns' notes,
 * least common multiple (60 for 1/16 · quints · 1/8 trip · 1/16 trip; at most 840).
 * @param {number[][]} patterns
 * @returns {number}
 */
export function customStepsPerBeat(patterns) {
  var steps = 4;
  patterns.forEach(function (pattern) {
    pattern.forEach(function (n) {
      steps = (steps * n) / gcd(steps, n);
    });
  });
  return steps;
}

/**
 * One measure's notes (eight places a beat, as stored) spread out onto even steps in time,
 * stepsPerBeat to the beat: what playback and the playing highlight work on.
 * @param {Array<any>} notes the measure's notes; false (or missing) for none
 * @param {number[]} pattern
 * @param {number} stepsPerBeat from customStepsPerBeat
 * @returns {Array<any>}
 */
export function spreadCustomMeasure(notes, pattern, stepsPerBeat) {
  var spread = new Array(pattern.length * stepsPerBeat).fill(false);
  pattern.forEach(function (n, beat) {
    for (var k = 0; k < n; k++) {
      var note = notes[beat * CUSTOM_PLACES_PER_BEAT + k];
      if (note !== undefined && note !== false)
        spread[beat * stepsPerBeat + (k * stepsPerBeat) / n] = note;
    }
  });
  return spread;
}

/**
 * A pattern that writes a subdivision's notes as they are: its notes per beat in every beat (x/4 time),
 * so changing to Custom keeps the groove as it was. A subdivision with more than eight notes a beat
 * (Mixed Division) gives 1/16 notes.
 * @param {number} division 4, 8, 12, 16, 20, 24, 28, 32 or 48
 * @param {number} numBeats
 * @returns {number[]}
 */
export function customPatternForDivision(division, numBeats) {
  var n = division / 4;
  if (!(n >= 1 && n <= 8 && n % 1 === 0)) n = 4;
  var pattern = [];
  for (var beat = 0; beat < numBeats; beat++) pattern.push(n);
  return pattern;
}

/**
 * A pattern for another number of beats: beats past the old last one take its subdivision.
 * @param {number[]} pattern
 * @param {number} numBeats
 * @returns {number[]}
 */
export function resizeCustomPattern(pattern, numBeats) {
  var resized = pattern.slice(0, numBeats);
  while (resized.length < numBeats) resized.push(resized.length ? resized[resized.length - 1] : 4);
  return resized;
}
