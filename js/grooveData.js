// grooveData — the central data contract for Groove Scribe.
//
// A GrooveData describes a single groove: its time signature, subdivision and
// tempo, the per-instrument note lanes (hi-hat / snare / kick / toms / sticking)
// and the display flags. It is *produced* by URL parsing (urlSerialization) and
// *consumed* by the notation and audio generators (abcNotation / midiFile), so
// this module is the single place its shape is defined and constructed.

import { constant_DEFAULT_TEMPO, constant_DEFAULT_DRUM_KIT } from './constants.js';

// A fresh 32-slot note lane, every slot a rest. Each note array in a GrooveData
// is a copy of this (never a shared reference), so mutating one lane or measure
// never bleeds into another. A populated slot holds an ABC-notation token
// string (e.g. '^g'); an empty slot is `false`.
/** @type {Array<string | false>} */
const EMPTY_NOTE_ARRAY = [
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
  false,
];

/**
 * One groove: notation-independent state that fully describes what to render
 * and play.
 *
 * @typedef {Object} GrooveData
 * @property {number} notesPerMeasure  Slots per measure at the current subdivision.
 * @property {number} timeDivision     Subdivision (4, 8, 16, 32, or triplet forms 6/12/24/48).
 * @property {number} numberOfMeasures  Measure count.
 * @property {number} numBeats         Time-signature numerator (top).
 * @property {number} noteValue        Time-signature denominator (bottom).
 * @property {Array<string|boolean>} sticking_array  Sticking lane (R/L annotations); each slot is an ABC token or false.
 * @property {Array<string|boolean>} hh_array      Hi-hat / cymbal lane; each slot is an ABC token or false.
 * @property {Array<string|boolean>} snare_array   Snare lane; each slot is an ABC token or false.
 * @property {Array<string|boolean>} kick_array    Kick lane; each slot is an ABC token or false.
 * @property {Array<Array<string|boolean>>} toms_array  Four tom lanes (T1–T4), index 0-based.
 * @property {boolean} showToms        Whether the tom lanes are displayed.
 * @property {boolean} showStickings   Whether the sticking lane is displayed.
 * @property {string} title            Groove title.
 * @property {string} author           Groove author.
 * @property {string} comments         Free-text comments.
 * @property {string} exerciseNumber   An exercise number (digits, up to three; '' = none), circled under the comment.
 * @property {boolean} showLegend      Whether the notation legend is displayed.
 * @property {number} swingPercent     Swing amount, 0–100.
 * @property {number} tempo            Tempo in BPM.
 * @property {boolean} kickStemsUp     Kick note stem direction.
 * @property {number} metronomeFrequency  Metronome click subdivision (0, 4, 8, 16; 12 in triplet grooves).
 * @property {string} drumKit         Drum kit sounds: 'standard', 'jazz', 'rock' or 'pad' (constant_DRUM_KITS).
 * @property {string} permutation     Permutation practice mode: 'none', 'kick_16ths', 'snare_16ths' or 'hhfoot_16ths' (stepped hats).
 * @property {string} permutationOptions  The ticked permutation options as a code (permutations.js
 *                                    encodePermutationOptions); '' means the menu's defaults.
 * @property {?Array<Array<number>>} customBeats  A custom measure's notes per beat, one pattern per
 *                                    measure (customMeasure.js; timeDivision is then 32), or null.
 * @property {boolean} customBeatsSame  The custom measure's "Same in every measure".
 * @property {(boolean|number)} debugMode  Debug flag inherited from the owning GrooveUtils.
 * @property {(boolean|number)} grooveDBAuthoring   GrooveDB authoring mode flag.
 * @property {boolean} viewMode        View (vs. edit) mode flag.
 */

/**
 * Create a fresh {@link GrooveData} populated with default values.
 *
 * @param {{debugMode?: (boolean|number), grooveDBAuthoring?: (boolean|number), viewMode?: boolean}} [config]
 *   Instance-level flags inherited from the owning GrooveUtils. Each defaults to
 *   the same value the legacy `grooveDataNew` used for a freshly-constructed
 *   GrooveUtils (debugMode/grooveDBAuthoring off, viewMode on).
 * @returns {GrooveData}
 */
export function createGrooveData(config = {}) {
  return {
    notesPerMeasure: 16,
    timeDivision: 16,
    numberOfMeasures: 1,
    numBeats: 4, // TimeSigTop: Top part of Time Signture 3/4, 4/4, 5/4, 6/8, etc...
    noteValue: 4, // TimeSigBottom: Bottom part of Time Sig   4 = quarter notes, 8 = 8th notes, 16ths, etc..
    sticking_array: EMPTY_NOTE_ARRAY.slice(0), // copy by value
    hh_array: EMPTY_NOTE_ARRAY.slice(0), // copy by value
    snare_array: EMPTY_NOTE_ARRAY.slice(0), // copy by value
    kick_array: EMPTY_NOTE_ARRAY.slice(0), // copy by value
    // toms_array contains 4 toms  T1, T2, T3, T4 index starting at zero
    toms_array: [
      EMPTY_NOTE_ARRAY.slice(0),
      EMPTY_NOTE_ARRAY.slice(0),
      EMPTY_NOTE_ARRAY.slice(0),
      EMPTY_NOTE_ARRAY.slice(0),
    ],
    showToms: false,
    showStickings: false,
    title: '',
    author: '',
    comments: '',
    exerciseNumber: '',
    showLegend: false,
    swingPercent: 0,
    tempo: constant_DEFAULT_TEMPO,
    kickStemsUp: true,
    metronomeFrequency: 0, // 0, 4, 8, 16 (12: 1/8-note triplets)
    drumKit: constant_DEFAULT_DRUM_KIT, // 'standard', 'jazz', 'rock' or 'pad'
    permutation: 'none', // 'none', 'kick_16ths', 'snare_16ths' or 'hhfoot_16ths'
    permutationOptions: '', // '' = the default options
    customBeats: null, // a custom measure: notes per beat, one pattern per measure (customMeasure.js)
    customBeatsSame: true,
    debugMode: config.debugMode ?? false,
    grooveDBAuthoring: config.grooveDBAuthoring ?? false,
    viewMode: config.viewMode ?? true,
  };
}

/**
 * A line of text for the sheet music's title, author or comment: no line breaks or tabs. The notation the sheet
 * music is drawn from takes a line break as a new line, where a crafted link could start one of its own
 * (abc2svg would even run a %%beginjs block as code), so they become spaces.
 * @param {string} text
 * @returns {string}
 */
export function cleanTextLine(text) {
  return String(text || '').replace(/[\r\n\t\f\v\u2028\u2029]+/g, ' ');
}

/**
 * A link's text value (Title, Author, Comments): a + is a space (older links), %2B a plus; a broken escape (a
 * link cut short) keeps the text as it is rather than stopping the page; and one line (cleanTextLine).
 * @param {string|false|null|undefined} raw the value as it is in the link
 * @returns {string}
 */
export function decodeLinkText(raw) {
  var text = String(raw || '').replace(/\+/g, ' ');
  try {
    text = decodeURIComponent(text);
  } catch {
    // a broken escape: keep the text as it is
  }
  return cleanTextLine(text);
}

/**
 * The exercise number as it may be written: digits only, at most three.
 * @param {string} value what was typed, or found in a link
 * @returns {string}
 */
export function cleanExerciseNumber(value) {
  return String(value || '')
    .replace(/\D/g, '')
    .slice(0, 3);
}
