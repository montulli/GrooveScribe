// Time-signature and note-division math (Step 2 extraction). Pure functions
// with no DOM/GrooveUtils dependency — they only call each other. GrooveUtils
// delegates its matching methods here.

import { constant_TRIPLET_CLICK } from './constants.js';

export function parseTimeSigString(timeSigString) {
  // (some apps write a link's / as %2F)
  var split_arr = timeSigString.replace(/%2F/i, '/').split('/');

  if (split_arr.length != 2) return [4, 4];

  var timeSigTop = parseInt(split_arr[0], 10);
  var timeSigBottom = parseInt(split_arr[1], 10);

  if (!(timeSigTop >= 1 && timeSigTop <= 32)) timeSigTop = 4; // (also catches a top that isn't a number)

  // only valid if 2,4,8, or 16
  if (timeSigBottom != 2 && timeSigBottom != 4 && timeSigBottom != 8 && timeSigBottom != 16)
    timeSigBottom = 4;

  return [timeSigTop, timeSigBottom];
}

export function calc_notes_per_measure(division, time_sig_top, time_sig_bottom) {
  var numNotes = (division / time_sig_bottom) * time_sig_top;

  return numNotes;
}

export function isTripletDivision(division) {
  // we only support 12 & 24 & 48  1/8th, 1/16, & 1/32 note triplets
  return division % 12 === 0;
}

// The click a groove plays: the one on 1/8-note triplets ("Trip") is for triplet grooves only, and any other has the
// 1/8 click in its place (a new subdivision chosen while it is on, or a link made by hand).
export function metronomeFrequencyInDivision(frequency, division) {
  return frequency === constant_TRIPLET_CLICK && !isTripletDivision(division) ? 8 : frequency;
}

export function isTripletDivisionFromNotesPerMeasure(notesPerMeasure, timeSigTop, timeSigBottom) {
  var division = (notesPerMeasure / timeSigTop) * timeSigBottom;

  return isTripletDivision(division);
}

// Odd tuplets: five or seven 1/16 notes per quarter-note beat. We support 20, 1/16 note quintuplets
// (5 per beat) and 28, 1/16 note septuplets (7 per beat), x/4 time only. Each lives on its own
// full-size grid of 20 or 28 notes per 4/4 measure (see fullGridDivision): five or seven notes per
// beat fits neither the 32nd-note grid nor the 48 triplet grid.
// oddTupletSize gives the notes per beat: 5, 7, or 0 for every other division.
export function oddTupletSize(division) {
  if (division % 20 === 0) return 5;
  if (division % 28 === 0) return 7;
  return 0;
}

export function oddTupletSizeFromNotesPerMeasure(notesPerMeasure, timeSigTop, timeSigBottom) {
  return oddTupletSize((notesPerMeasure / timeSigTop) * timeSigBottom);
}

// The division of the full-size grid a subdivision is stored on: 32 (32nd notes) for 4, 8, 16, 32;
// 48 for the triplet divisions 12, 24, 48; 20 for quintuplets; 28 for septuplets.
export function fullGridDivision(division) {
  if (oddTupletSize(division)) return 4 * oddTupletSize(division);
  if (isTripletDivision(division)) return 48;
  return 32;
}

export function noteGroupingSize(notes_per_measure, timeSigTop, timeSigBottom) {
  var note_grouping;
  var usingTriplets = isTripletDivisionFromNotesPerMeasure(
    notes_per_measure,
    timeSigTop,
    timeSigBottom
  );

  if (oddTupletSizeFromNotesPerMeasure(notes_per_measure, timeSigTop, timeSigBottom)) {
    // quintuplets / septuplets: one group of five / seven per beat (x/4 time only)
    note_grouping = notes_per_measure / (timeSigTop * (4 / timeSigBottom));
  } else if (usingTriplets) {
    // triplets  ( we only support 2/4 here )
    if (timeSigTop != 2 && timeSigBottom != 4)
      console.log('Triplets are only supported in 2/4 and 4/4 time');
    note_grouping = notes_per_measure / (timeSigTop * (4 / timeSigBottom));
  } else if (timeSigTop == 3) {
    // 3/4, 3/8, 3/16
    // 3 groups
    // not triplets
    note_grouping = notes_per_measure / 3;
  } else if (timeSigTop % 6 == 0 && timeSigBottom % 8 == 0) {
    // 6/8, 12/8
    // 2 groups in 6/8 rather than 3 groups
    // 4 groups in 12/8
    // not triplets
    note_grouping = notes_per_measure / ((2 * timeSigTop) / 6);
  } else {
    // figure it out from the time signature
    // not triplets
    note_grouping = (notes_per_measure / timeSigTop) * (timeSigBottom / 4);
  }
  return note_grouping;
}

export function notesPerMeasureInFullSizeArray(is_triplet_division, timeSigTop, timeSigBottom) {
  // a full measure will be defined as 8 * timeSigTop.   (4 = 32, 5 = 40, 6 = 48, etc.)
  // that implies 32nd notes in quarter note beats
  // triplets use 48 per 4/4 measure instead
  if (is_triplet_division) return 48 * (timeSigTop / timeSigBottom);
  else return 32 * (timeSigTop / timeSigBottom);
}

export function getNoteScaler(notes_per_measure, timeSigTop, timeSigBottom) {
  var scaler;

  if (!timeSigTop || timeSigTop < 1 || timeSigTop > 36) {
    console.log('Error in getNoteScaler, out of range: ' + timeSigTop);
    scaler = 1;
  } else if (oddTupletSizeFromNotesPerMeasure(notes_per_measure, timeSigTop, timeSigBottom)) {
    var tupletSize = oddTupletSizeFromNotesPerMeasure(notes_per_measure, timeSigTop, timeSigBottom);
    scaler = Math.ceil((4 * tupletSize * (timeSigTop / timeSigBottom)) / notes_per_measure);
  } else {
    if (isTripletDivisionFromNotesPerMeasure(notes_per_measure, timeSigTop, timeSigBottom))
      scaler = Math.ceil(
        notesPerMeasureInFullSizeArray(true, timeSigTop, timeSigBottom) / notes_per_measure
      );
    else
      scaler = Math.ceil(
        notesPerMeasureInFullSizeArray(false, timeSigTop, timeSigBottom) / notes_per_measure
      );
  }

  return scaler;
}

export function scaleNoteArrayToFullSize(
  note_array,
  num_measures,
  notes_per_measure,
  timeSigTop,
  timeSigBottom
) {
  var scaler = getNoteScaler(notes_per_measure, timeSigTop, timeSigBottom); // fill proportionally
  var retArray = [];
  isTripletDivisionFromNotesPerMeasure(notes_per_measure, timeSigTop, timeSigBottom);
  var i;

  if (scaler == 1) return note_array; // no need to expand

  // preset to false (rest) all entries in the expanded array
  for (i = 0; i < num_measures * notes_per_measure * scaler; i++) retArray[i] = false;

  // sparsely fill in the return array with data from passed in array
  for (i = 0; i < num_measures * notes_per_measure; i++) {
    var ret_array_index = i * scaler;

    retArray[ret_array_index] = note_array[i];
  }

  return retArray;
}
