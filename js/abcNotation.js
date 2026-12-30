// ABC-notation generation (Step 2 extraction from groove_utils.js).
// The public functions take a GrooveUtils instance (gu) for the note-scaling /
// triplet / sticking-count helpers that remain in GrooveUtils; the internal
// helpers below are pure. GrooveUtils delegates its ABC methods here.

import {
  constant_NUMBER_OF_TOMS,
  constant_ABC_STICK_COUNT,
  constant_ABC_STICK_OFF,
} from './constants.js';
import { cleanTextLine } from './grooveData.js';
import {
  isTripletDivisionFromNotesPerMeasure,
  oddTupletSizeFromNotesPerMeasure,
  notesPerMeasureInFullSizeArray,
  scaleNoteArrayToFullSize,
} from './musicMath.js';
import {
  create_note_mapping_array_for_highlighting,
  convert_sticking_counts_to_actual_counts,
} from './noteArrays.js';
import {
  CUSTOM_PLACES_PER_BEAT,
  customCount,
  customStepsPerBeat,
  spreadCustomMeasure,
} from './customMeasure.js';

function moveAccentsOrOtherModifiersOutsideOfGroup(abcNoteStrings, modifier_to_look_for) {
  var found_modifier = false;
  var rindex = abcNoteStrings.notes1.lastIndexOf(modifier_to_look_for);
  if (rindex > -1) {
    found_modifier = true;
    abcNoteStrings.notes1 = abcNoteStrings.notes1.replace(modifier_to_look_for, '');
  }
  rindex = abcNoteStrings.notes2.lastIndexOf(modifier_to_look_for);
  if (rindex > -1) {
    found_modifier = true;
    abcNoteStrings.notes2 = abcNoteStrings.notes2.replace(modifier_to_look_for, '');
  }
  rindex = abcNoteStrings.notes3.lastIndexOf(modifier_to_look_for);
  if (rindex > -1) {
    found_modifier = true;
    abcNoteStrings.notes3 = abcNoteStrings.notes3.replace(modifier_to_look_for, '');
  }
  if (found_modifier) return modifier_to_look_for;

  return ''; // didn't find it so return nothing
}

function testArrayOfArraysForEquality(array_of_arrays, test_index, test_value) {
  for (var i = 0; i < array_of_arrays.length; i++) {
    if (
      array_of_arrays[i][test_index] !== undefined &&
      array_of_arrays[i][test_index] !== test_value
    )
      return false;
  }

  return true;
}

function getABCforNote(note_array_of_arrays, start_index, end_of_group, scaler) {
  var ABC_String = '';
  var abcNoteStrings = {
    notes1: '',
    notes2: '',
    notes3: '',
  };
  var num_notes_on = 0;
  var nextCount;

  for (var which_array = 0; which_array < note_array_of_arrays.length; which_array++) {
    if (
      note_array_of_arrays[which_array][start_index] !== undefined &&
      note_array_of_arrays[which_array][start_index] !== false
    ) {
      // look ahead and see when the next note is
      // the length of this note is dependant on when the next note lands
      // for every empty space we increment nextCount, and then make the note that long
      nextCount = 1;
      for (var indexA = start_index + 1; indexA < start_index + end_of_group; indexA++) {
        if (!testArrayOfArraysForEquality(note_array_of_arrays, indexA, false)) {
          break;
        } else {
          nextCount++;
        }
      }

      abcNoteStrings.notes1 += note_array_of_arrays[which_array][start_index] + scaler * nextCount;
      num_notes_on++;
    }
  }

  if (num_notes_on > 1) {
    // if multiple are on, we need to combine them with []
    // horrible hack.  Turns out ABC will render the accents wrong unless the are outside the brackets []
    // look for any accents that are delimited by "!"  (eg !accent!  or !plus!)
    // move the accents to the front
    ABC_String += moveAccentsOrOtherModifiersOutsideOfGroup(abcNoteStrings, '!accent!');
    // in case there are two accents (on both snare and hi-hat) we remove the second one
    moveAccentsOrOtherModifiersOutsideOfGroup(abcNoteStrings, '!accent!');
    ABC_String += moveAccentsOrOtherModifiersOutsideOfGroup(abcNoteStrings, '!plus!');
    ABC_String += moveAccentsOrOtherModifiersOutsideOfGroup(abcNoteStrings, '!open!');
    ABC_String += moveAccentsOrOtherModifiersOutsideOfGroup(abcNoteStrings, '!///!');

    // Look for '[' and ']'.   They are added on to the the kick and splash and could be added to other notes
    // in the future.   They imply that the notes are on the same beat.   Since we are already putting multiple
    // notes on the same beat (see code below this line that adds '[' & ']'), we need to remove them or the
    // resulting ABC will be invalid
    moveAccentsOrOtherModifiersOutsideOfGroup(abcNoteStrings, '[');
    moveAccentsOrOtherModifiersOutsideOfGroup(abcNoteStrings, ']');

    // this is the flam notation, it can't be in a sub grouping
    ABC_String += moveAccentsOrOtherModifiersOutsideOfGroup(abcNoteStrings, '{/c}');
    // this is the drag notation, it can't be in a sub grouping
    ABC_String += moveAccentsOrOtherModifiersOutsideOfGroup(abcNoteStrings, '{/cc}');

    ABC_String += '[' + abcNoteStrings.notes1 + abcNoteStrings.notes2 + abcNoteStrings.notes3 + ']'; // [^gc]
  } else {
    ABC_String += abcNoteStrings.notes1 + abcNoteStrings.notes2 + abcNoteStrings.notes3; // note this could be a noOp if all strings are blank
  }

  return ABC_String;
}

function getABCforRest(note_array_of_arrays, start_index, end_of_group, scaler, use_hidden_rest) {
  var ABC_String = '';

  // count the # of rest
  if (testArrayOfArraysForEquality(note_array_of_arrays, start_index, false)) {
    var restCount = 1;
    for (var indexB = start_index + 1; indexB < start_index + end_of_group; indexB++) {
      if (!testArrayOfArraysForEquality(note_array_of_arrays, indexB, false)) break;
      else restCount++;
    }

    // now output a rest for the duration of the rest count
    if (use_hidden_rest) ABC_String += 'x' + scaler * restCount;
    else ABC_String += 'z' + scaler * restCount;
  }

  return ABC_String;
}

function abc_gen_note_grouping_size(usingTriplets, timeSigTop, timeSigBottom) {
  var note_grouping;

  if (usingTriplets) {
    note_grouping = 12;
  } else if (timeSigTop == 3) {
    // 3/4, 3/8, 3/16
    note_grouping = 8 * (4 / timeSigBottom);
  } else if (timeSigTop % 6 == 0 && timeSigBottom % 8 == 0) {
    // 3/4, 6/8, 9/8, 12/8
    note_grouping = 12 * (8 / timeSigBottom);
  } else {
    //note_grouping = 8 * (4/timeSigBottom);
    note_grouping = 8;
  }

  return note_grouping;
}

function count_active_notes_in_arrays(array_of_arrays, start_index, how_far_to_measure) {
  var num_active_notes = 0;

  for (var i = start_index; i < start_index + how_far_to_measure; i++) {
    for (var which_array = 0; which_array < array_of_arrays.length; which_array++) {
      if (array_of_arrays[which_array][i] !== false) {
        num_active_notes++;
        break; // exit this inner for loop immediately
      }
    }
  }

  return num_active_notes;
}

function snare_HH_kick_ABC_for_triplets(
  sticking_array,
  HH_array,
  snare_array,
  kick_array,
  toms_array,
  post_voice_abc,
  num_notes,
  sub_division,
  notes_per_measure,
  kick_stems_up,
  timeSigTop,
  timeSigBottom,
  numberOfMeasuresPerLine
) {
  var scaler = 1; // we are always in 48 notes here, and the ABC needs to think we are in 48 since the specified division is 1/32
  var ABC_String = '';
  var stickings_voice_string = 'V:Stickings\n';
  var hh_snare_voice_string = 'V:Hands stem=up\n%%voicemap drum\n';
  var kick_voice_string = 'V:Feet stem=down\n%%voicemap drum\n';
  var all_drum_array_of_array;

  // console.log(HH_array);
  // console.log(kick_array);
  // console.log(notes_per_measure);
  // console.log(sub_division);

  if (kick_stems_up) {
    all_drum_array_of_array = [snare_array, HH_array, kick_array];
  } else {
    all_drum_array_of_array = [snare_array, HH_array]; // exclude the kick
  }
  if (toms_array) all_drum_array_of_array = all_drum_array_of_array.concat(toms_array);

  // occationally we will change the sub_division output to 1/8th or 1/16th notes when we detect a beat that is better displayed that way
  // By default we use the base sub_division but this can be set different below
  var faker_sub_division = sub_division;

  for (var i = 0; i < num_notes; i++) {
    // triplets are special.  We want to output a note or a rest for every space of time
    // 8th note triplets should always use rests
    // end_of_group should be
    //  "4" for 1/8th note triplets
    //  "2" for 1/16th note triplets
    //  "1" for 1/32nd note triplets.
    var end_of_group = 48 / faker_sub_division;
    var grouping_size_for_rests = end_of_group;
    var skip_adding_more_notes = false;

    if ((i % notes_per_measure) + end_of_group > notes_per_measure) {
      // if we are in an odd time signature then the last few notes will have a different grouping to reach the end of the measure
      end_of_group = notes_per_measure - (i % num_notes);
    }

    if (i % abc_gen_note_grouping_size(true, timeSigTop, timeSigBottom) === 0) {
      // Look for some special cases that will format beats as non triplet groups.   Quarter notes, 1/8th and 1/16th notes only.

      // look for a whole beat of rests
      if (0 == count_active_notes_in_arrays(all_drum_array_of_array, i, 12)) {
        // there are no notes in the next beat.   Let's output a special string for a quarter note rest
        skip_adding_more_notes = true;
        stickings_voice_string += 'x8';
        hh_snare_voice_string += 'z8'; // quarter note rest
        i += 11; // skip past all the rests

        // look for 1/4 note with no triplets  "x--"
      } else if (0 == count_active_notes_in_arrays(all_drum_array_of_array, i + 1, 11)) {
        // code duplicated from below
        // clear any invalid stickings since they will mess up the formatting greatly
        for (let si = i + 1; si < i + 12; si++) sticking_array[si] = false;
        stickings_voice_string += getABCforRest([sticking_array], i, 8, scaler, true);
        stickings_voice_string += getABCforNote([sticking_array], i, 8, scaler);

        if (kick_stems_up) {
          hh_snare_voice_string += getABCforNote(all_drum_array_of_array, i, 8, scaler);
          kick_voice_string = '';
        } else {
          hh_snare_voice_string += getABCforNote(all_drum_array_of_array, i, 8, scaler);
          kick_voice_string += getABCforNote([kick_array], i, 8, scaler);
        }

        skip_adding_more_notes = true;
        i += 11; // skip past to the next beat

        // look for two 1/8 notes with no triplets in 1/16th & 1/32nd note triplets.   "x--x--", "x-----x-----"
      } else if (
        sub_division > 12 &&
        0 == count_active_notes_in_arrays(all_drum_array_of_array, i + 1, 5) &&
        0 == count_active_notes_in_arrays(all_drum_array_of_array, i + 7, 5)
      ) {
        // think of the 1/8 notes as two groups of 3 notes
        for (let eighth_index = i; eighth_index <= i + 6; eighth_index += 6) {
          // code duplicated from below
          // clear any invalid stickings since they will mess up the formatting greatly
          for (let si = eighth_index + 1; si < eighth_index + 6; si++) sticking_array[si] = false;
          stickings_voice_string += getABCforRest([sticking_array], eighth_index, 4, scaler, true);
          stickings_voice_string += getABCforNote([sticking_array], eighth_index, 4, scaler);

          if (kick_stems_up) {
            hh_snare_voice_string += getABCforRest(
              all_drum_array_of_array,
              eighth_index,
              4,
              scaler,
              false
            );
            hh_snare_voice_string += getABCforNote(
              all_drum_array_of_array,
              eighth_index,
              4,
              scaler
            );
            kick_voice_string = '';
          } else {
            hh_snare_voice_string += getABCforRest(
              all_drum_array_of_array,
              eighth_index,
              4,
              scaler,
              false
            );
            hh_snare_voice_string += getABCforNote(
              all_drum_array_of_array,
              eighth_index,
              4,
              scaler
            );
            kick_voice_string += getABCforNote([kick_array], eighth_index, 4, scaler);
          }
        }

        skip_adding_more_notes = true;
        i += 11; // skip past to the next beat

        // look for 1/16th notes with no triplets in 1/32nd note triplets.   "x--x--"
      } else if (
        sub_division == 48 &&
        0 == count_active_notes_in_arrays(all_drum_array_of_array, i + 1, 2) &&
        0 == count_active_notes_in_arrays(all_drum_array_of_array, i + 4, 2) &&
        0 == count_active_notes_in_arrays(all_drum_array_of_array, i + 7, 2) &&
        0 == count_active_notes_in_arrays(all_drum_array_of_array, i + 10, 2)
      ) {
        // think of the 1/8 notes as two groups of 3 notes
        for (let eighth_index = i; eighth_index <= i + 9; eighth_index += 3) {
          // code duplicated from below
          // clear any invalid stickings since they will mess up the formatting greatly
          for (let si = eighth_index + 1; si < eighth_index + 3; si++) sticking_array[si] = false;
          stickings_voice_string += getABCforRest([sticking_array], eighth_index, 2, scaler, true);
          stickings_voice_string += getABCforNote([sticking_array], eighth_index, 2, scaler);

          if (kick_stems_up) {
            hh_snare_voice_string += getABCforRest(
              all_drum_array_of_array,
              eighth_index,
              2,
              scaler,
              false
            );
            hh_snare_voice_string += getABCforNote(
              all_drum_array_of_array,
              eighth_index,
              2,
              scaler
            );
            kick_voice_string = '';
          } else {
            hh_snare_voice_string += getABCforRest(
              all_drum_array_of_array,
              eighth_index,
              2,
              scaler,
              false
            );
            hh_snare_voice_string += getABCforNote(
              all_drum_array_of_array,
              eighth_index,
              2,
              scaler
            );
            kick_voice_string += getABCforNote([kick_array], eighth_index, 2, scaler);
          }
        }

        skip_adding_more_notes = true;
        i += 11; // skip past to the next beat
      } else {
        // the normal case.   We tell ABC that we are using a triplet
        var notes_in_triplet_group = sub_division / 4; // 4 beats

        // look through the notes and see if we should "fake" 1/8 or 1/6th note triplets
        // If the groove can be expressed in "3" or "6" groups it is way easier to read than in a higher "12" group with rests
        // "3" looks like "x---x---x---"   one note and three rests
        // "6" looks like "x-x-x-x-x-x-"   one note and one rest
        if (sub_division == 48) {
          var can_fake_threes = true;
          var can_fake_sixes = true;
          for (var j = i; j < i + 12; j += 4) {
            if (0 < count_active_notes_in_arrays(all_drum_array_of_array, j + 1, 3)) {
              can_fake_threes = false;
            }
            if (
              0 < count_active_notes_in_arrays(all_drum_array_of_array, j + 1, 1) ||
              0 < count_active_notes_in_arrays(all_drum_array_of_array, j + 3, 1)
            ) {
              can_fake_sixes = false;
            }
            if (!can_fake_threes && !can_fake_sixes) break; // skip the rest, since we have an answer already
          }

          // reset

          if (can_fake_threes) faker_sub_division = 12;
          else if (can_fake_sixes) faker_sub_division = 24;
          else faker_sub_division = sub_division; // reset

          end_of_group = 48 / faker_sub_division;
          grouping_size_for_rests = end_of_group;
          notes_in_triplet_group = faker_sub_division / 4; // 4 beats
        }

        // creates the 3, 6 or 12 over the note grouping
        // looks like (3:3:3 or (6:6:6 or (12:12:12
        hh_snare_voice_string +=
          '(' +
          notes_in_triplet_group +
          ':' +
          notes_in_triplet_group +
          ':' +
          notes_in_triplet_group;
      }
    }

    // skip the code to add notes
    // Happens for special_rest when there are no notes for the next whole beat.
    // Happens when we found only a 1/4 or 1/8 note instead of triplets
    if (!skip_adding_more_notes) {
      if (i % grouping_size_for_rests === 0) {
        // we will output a rest for each place there could be a note
        stickings_voice_string += getABCforRest(
          [sticking_array],
          i,
          grouping_size_for_rests,
          scaler,
          true
        );

        if (kick_stems_up) {
          hh_snare_voice_string += getABCforRest(
            all_drum_array_of_array,
            i,
            grouping_size_for_rests,
            scaler,
            false
          );
          kick_voice_string = '';
        } else {
          hh_snare_voice_string += getABCforRest(
            all_drum_array_of_array,
            i,
            grouping_size_for_rests,
            scaler,
            false
          );
          kick_voice_string += getABCforRest(
            [kick_array],
            i,
            grouping_size_for_rests,
            scaler,
            true
          );
        }
      }

      stickings_voice_string += getABCforNote([sticking_array], i, end_of_group, scaler);

      if (kick_stems_up) {
        hh_snare_voice_string += getABCforNote(all_drum_array_of_array, i, end_of_group, scaler);
        kick_voice_string = '';
      } else {
        hh_snare_voice_string += getABCforNote(all_drum_array_of_array, i, end_of_group, scaler);
        kick_voice_string += getABCforNote([kick_array], i, end_of_group, scaler);
      }
    }

    if (
      i % abc_gen_note_grouping_size(true, timeSigTop, timeSigBottom) ==
      abc_gen_note_grouping_size(true, timeSigTop, timeSigBottom) - 1
    ) {
      stickings_voice_string += ' ';
      hh_snare_voice_string += ' '; // Add a space to break the bar line every group notes
      kick_voice_string += ' ';
    }

    // add a bar line every measure
    if ((i + 1) % (12 * timeSigTop * (4 / timeSigBottom)) === 0) {
      stickings_voice_string += '|';
      hh_snare_voice_string += '|';
      kick_voice_string += '|';

      // add a line break every numberOfMeasuresPerLine measures
      if (
        i < num_notes - 1 &&
        (i + 1) % (12 * timeSigTop * (4 / timeSigBottom) * numberOfMeasuresPerLine) === 0
      ) {
        stickings_voice_string += '\n';
        hh_snare_voice_string += '\n';
        kick_voice_string += '\n';
      }
    }
  }

  if (kick_stems_up)
    ABC_String += stickings_voice_string + post_voice_abc + hh_snare_voice_string + post_voice_abc;
  else
    ABC_String +=
      stickings_voice_string +
      post_voice_abc +
      hh_snare_voice_string +
      post_voice_abc +
      kick_voice_string +
      post_voice_abc;

  return ABC_String;
}

// Quintuplets / septuplets: the arrays are on the 20- or 28-per-4/4-measure grid, one group of five
// or seven per beat (x/4 time only). Every beat in every voice is written as exactly one quarter note
// long, so the voices stay aligned: a beat with notes is "(5:4:5" / "(7:4:7" (five / seven 1/16 notes
// in the time of four) with a note or rest in each place. Beats are kept as simple as possible: one
// with nothing in that voice is a single quarter note rest, and one whose only note is on the beat is
// a single quarter note.
function snare_HH_kick_ABC_for_odd_tuplets(
  sticking_array,
  HH_array,
  snare_array,
  kick_array,
  toms_array,
  post_voice_abc,
  num_notes,
  notes_per_measure,
  kick_stems_up,
  numberOfMeasuresPerLine,
  notes_per_beat
) {
  var scaler = 2; // each place is drawn as a 1/16 note (L:1/32)
  var tuplet = '(' + notes_per_beat + ':4:' + notes_per_beat;
  // The stickings voice needs the tuplets to stay in time with the hands, but must not draw them:
  // "%%tuplets 1 0 2" hides the bracket and number from there on; the drum voices set it back to the
  // default "0 0 0" (a "5" / "7" over each group, with a bracket when the group is not one beam).
  var stickings_voice_string = 'V:Stickings\n%%tuplets 1 0 2\n';
  var hh_snare_voice_string = 'V:Hands stem=up\n%%voicemap drum\n%%tuplets 0 0 0\n';
  var kick_voice_string = 'V:Feet stem=down\n%%voicemap drum\n%%tuplets 0 0 0\n';
  var all_drum_array_of_array;

  if (kick_stems_up) {
    all_drum_array_of_array = [snare_array, HH_array, kick_array];
  } else {
    all_drum_array_of_array = [snare_array, HH_array]; // exclude the kick
  }
  if (toms_array) all_drum_array_of_array = all_drum_array_of_array.concat(toms_array);

  // one beat of one voice: the five / seven places; or, written as simply as possible, a quarter note
  // rest when there is nothing to show, and a quarter note when the only note is on the beat
  function beatABC(arrays, beatStart, rest, quarterRest) {
    if (count_active_notes_in_arrays(arrays, beatStart, notes_per_beat) === 0) return quarterRest;
    if (count_active_notes_in_arrays(arrays, beatStart + 1, notes_per_beat - 1) === 0)
      return getABCforNote(arrays, beatStart, 1, 4 * scaler);
    var abc = tuplet;
    for (var i = beatStart; i < beatStart + notes_per_beat; i++) {
      var note = getABCforNote(arrays, i, 1, scaler);
      abc += note !== '' ? note : rest + scaler;
    }
    return abc;
  }

  for (var beatStart = 0; beatStart < num_notes; beatStart += notes_per_beat) {
    stickings_voice_string += beatABC([sticking_array], beatStart, 'x', 'x8') + ' ';
    hh_snare_voice_string += beatABC(all_drum_array_of_array, beatStart, 'z', 'z8') + ' ';
    if (!kick_stems_up) kick_voice_string += beatABC([kick_array], beatStart, 'x', 'x8') + ' ';

    var beatEnd = beatStart + notes_per_beat;
    if (beatEnd % notes_per_measure === 0) {
      // add a bar line every measure, and a line break every numberOfMeasuresPerLine measures
      stickings_voice_string += '|';
      hh_snare_voice_string += '|';
      kick_voice_string += '|';
      if (beatEnd < num_notes && beatEnd % (notes_per_measure * numberOfMeasuresPerLine) === 0) {
        stickings_voice_string += '\n';
        hh_snare_voice_string += '\n';
        kick_voice_string += '\n';
      }
    }
  }

  if (kick_stems_up)
    return stickings_voice_string + post_voice_abc + hh_snare_voice_string + post_voice_abc;
  return (
    stickings_voice_string +
    post_voice_abc +
    hh_snare_voice_string +
    post_voice_abc +
    kick_voice_string +
    post_voice_abc
  );
}

// A custom measure (customMeasure.js): every beat its own subdivision. The arrays hold each beat on eight
// places (the 32nd-note grid), of which it uses the first n. As with quintuplets, every beat in every voice is
// written exactly one quarter note long, so the voices stay aligned, and as simply as it can be: an empty
// beat is a quarter note rest, and a beat whose only note is on the beat is a quarter note.
// - 1/4, 1/8, 1/16 and 1/32 beats are spread onto the beat's eight 1/32 places and written as a regular
//   measure writes them (each note lasting to the next, leading rests joined): 8th-note hi-hats in a 1/16
//   beat are 8th notes.
// - triplet, quintuplet and septuplet beats are one tuplet with a note or rest in each place: "(3:2:3"
//   (three 1/8 notes in the time of two), "(5:4:5", "(6:4:6" and "(7:4:7" (1/16 notes in the time of four).
//   A 1/16 triplet beat that only uses 1/8 triplet places is written as 1/8 triplets, and one with notes
//   only on the 1 and the & as two 1/8 notes.
var CUSTOM_TUPLETS = { 3: '(3:2:3', 5: '(5:4:5', 6: '(6:4:6', 7: '(7:4:7' };

// one beat of one voice. arrays: the voice's note arrays, cut to this beat's eight places
function customBeatABC(arrays, n, rest, quarterRest) {
  if (count_active_notes_in_arrays(arrays, 0, n) === 0) return quarterRest;
  if (count_active_notes_in_arrays(arrays, 1, n - 1) === 0) return getABCforNote(arrays, 0, 1, 8);
  var places = null; // the places to write, for a 1/16 triplet beat written more simply
  if (n === 6) {
    if (
      count_active_notes_in_arrays(arrays, 1, 1) +
        count_active_notes_in_arrays(arrays, 3, 1) +
        count_active_notes_in_arrays(arrays, 5, 1) ===
      0
    )
      places = [0, 2, 4]; // 1/8 triplets
    else if (
      count_active_notes_in_arrays(arrays, 1, 2) + count_active_notes_in_arrays(arrays, 4, 2) ===
      0
    )
      places = [0, 3]; // two 1/8 notes
  }
  if (places) {
    arrays = arrays.map(function (notes) {
      return places.map(function (k) {
        return notes[k] === undefined ? false : notes[k];
      });
    });
    n = places.length;
  }
  if (!CUSTOM_TUPLETS[n]) {
    // 1/4, 1/8, 1/16, 1/32: on the beat's eight 1/32 places, as a regular measure
    var spread = arrays.map(function (notes) {
      var onThirtySeconds = [false, false, false, false, false, false, false, false];
      for (var k = 0; k < n; k++) {
        if (notes[k] !== undefined) onThirtySeconds[(k * 8) / n] = notes[k];
      }
      return onThirtySeconds;
    });
    var straight = getABCforRest(spread, 0, 8, 1, rest === 'x');
    for (var i = 0; i < 8; i++) straight += getABCforNote(spread, i, 8 - i, 1);
    return straight;
  }
  var unit = n === 3 ? 4 : 2; // 1/8 or 1/16 notes (L:1/32)
  var tuplet = CUSTOM_TUPLETS[n];
  for (var place = 0; place < n; place++) {
    var note = getABCforNote(arrays, place, 1, unit);
    tuplet += note !== '' ? note : rest + unit;
  }
  return tuplet;
}

function snare_HH_kick_ABC_for_custom(
  sticking_array,
  HH_array,
  snare_array,
  kick_array,
  toms_array,
  post_voice_abc,
  num_notes,
  notes_per_measure,
  kick_stems_up,
  numberOfMeasuresPerLine,
  customBeats
) {
  // the stickings voice keeps the tuplets, to stay in time with the hands, but does not draw them
  var stickings_voice_string = 'V:Stickings\n%%tuplets 1 0 2\n';
  var hh_snare_voice_string = 'V:Hands stem=up\n%%voicemap drum\n%%tuplets 0 0 0\n';
  var kick_voice_string = 'V:Feet stem=down\n%%voicemap drum\n%%tuplets 0 0 0\n';
  var all_drum_array_of_array = kick_stems_up
    ? [snare_array, HH_array, kick_array]
    : [snare_array, HH_array]; // exclude the kick
  if (toms_array) all_drum_array_of_array = all_drum_array_of_array.concat(toms_array);

  function cut(arrays, start) {
    return arrays.map(function (notes) {
      return notes.slice(start, start + CUSTOM_PLACES_PER_BEAT);
    });
  }

  var numMeasures = Math.round(num_notes / notes_per_measure);
  for (var measure = 0; measure < numMeasures; measure++) {
    var pattern = customBeats[Math.min(measure, customBeats.length - 1)];
    for (var beat = 0; beat < pattern.length; beat++) {
      var start = measure * notes_per_measure + beat * CUSTOM_PLACES_PER_BEAT;
      var n = pattern[beat];
      stickings_voice_string += customBeatABC(cut([sticking_array], start), n, 'x', 'x8') + ' ';
      hh_snare_voice_string +=
        customBeatABC(cut(all_drum_array_of_array, start), n, 'z', 'z8') + ' ';
      if (!kick_stems_up)
        kick_voice_string += customBeatABC(cut([kick_array], start), n, 'x', 'x8') + ' ';
    }
    // a bar line every measure, and a line break every numberOfMeasuresPerLine measures
    stickings_voice_string += '|';
    hh_snare_voice_string += '|';
    kick_voice_string += '|';
    if (measure < numMeasures - 1 && (measure + 1) % numberOfMeasuresPerLine === 0) {
      stickings_voice_string += '\n';
      hh_snare_voice_string += '\n';
      kick_voice_string += '\n';
    }
  }

  if (kick_stems_up)
    return stickings_voice_string + post_voice_abc + hh_snare_voice_string + post_voice_abc;
  return (
    stickings_voice_string +
    post_voice_abc +
    hh_snare_voice_string +
    post_voice_abc +
    kick_voice_string +
    post_voice_abc
  );
}

/**
 * The playing highlight's map for custom measures: one entry per even step in time (customStepsPerBeat
 * steps a beat, the same in every measure, so progress through the groove finds its step), true where a
 * note is written.
 * @param {Array<Array<any>>} arrays the hi-hat, snare and kick arrays (and the toms)
 * @param {number} notes_per_measure
 * @param {number} numMeasures
 * @param {number[][]} customBeats one pattern per measure
 * @param {number} [stepsPerBeat] the steps a beat (the editor maps a measure at a time, so it gives the
 *   whole groove's); customStepsPerBeat(customBeats) when not given
 * @returns {boolean[]}
 */
export function create_note_mapping_array_for_custom(
  arrays,
  notes_per_measure,
  numMeasures,
  customBeats,
  stepsPerBeat
) {
  var steps = stepsPerBeat || customStepsPerBeat(customBeats);
  var mapping = [];
  for (var measure = 0; measure < numMeasures; measure++) {
    var pattern = customBeats[Math.min(measure, customBeats.length - 1)];
    var start = measure * notes_per_measure;
    var spread = arrays.map(function (notes) {
      return spreadCustomMeasure(notes.slice(start, start + notes_per_measure), pattern, steps);
    });
    for (var step = 0; step < pattern.length * steps; step++) {
      mapping.push(
        spread.some(function (notes) {
          return notes[step] !== false;
        })
      );
    }
  }
  return mapping;
}

function snare_HH_kick_ABC_for_quads(
  sticking_array,
  HH_array,
  snare_array,
  kick_array,
  toms_array,
  post_voice_abc,
  num_notes,
  sub_division,
  notes_per_measure,
  kick_stems_up,
  timeSigTop,
  timeSigBottom,
  numberOfMeasuresPerLine
) {
  var scaler = 1; // we are always in 32ths notes here
  var ABC_String = '';
  var stickings_voice_string = 'V:Stickings\n'; // for stickings.  they are all rests with text comments added
  var hh_snare_voice_string = 'V:Hands stem=up\n%%voicemap drum\n'; // for hh and snare
  var kick_voice_string = 'V:Feet stem=down\n%%voicemap drum\n'; // for kick drum
  var all_drum_array_of_array;

  all_drum_array_of_array = [snare_array, HH_array]; // exclude the kick
  if (toms_array) all_drum_array_of_array = all_drum_array_of_array.concat(toms_array);
  // Add the kick array last to solve a subtle bug with the kick foot splash combo note
  // If the combo note comes last in a multi note event it will space correctly.  If it
  // comes first it will create a wrong sized note
  if (kick_stems_up) all_drum_array_of_array = all_drum_array_of_array.concat([kick_array]);

  for (var i = 0; i < num_notes; i++) {
    var grouping_size_for_rests = abc_gen_note_grouping_size(false, timeSigTop, timeSigBottom);
    // make sure the group end doesn't go beyond the measure.   Happens in odd time sigs
    if ((i % notes_per_measure) + grouping_size_for_rests > notes_per_measure) {
      // if we are in an odd time signature then the last few notes will have a different grouping to reach the end of the measure
      grouping_size_for_rests = notes_per_measure - (i % notes_per_measure);
    }

    var end_of_group;
    if (i % abc_gen_note_grouping_size(false, timeSigTop, timeSigBottom) === 0)
      end_of_group = abc_gen_note_grouping_size(false, timeSigTop, timeSigBottom);
    else
      end_of_group =
        abc_gen_note_grouping_size(false, timeSigTop, timeSigBottom) -
        (i % abc_gen_note_grouping_size(false, timeSigTop, timeSigBottom));

    // make sure the group end doesn't go beyond the measure.   Happens in odd time sigs
    if ((i % notes_per_measure) + end_of_group > notes_per_measure) {
      // if we are in an odd time signature then the last few notes will have a different grouping to reach the end of the measure
      end_of_group = notes_per_measure - (i % notes_per_measure);
    }

    if (i % abc_gen_note_grouping_size(false, timeSigTop, timeSigBottom) === 0) {
      // we will only output a rest at the beginning of a beat phrase
      stickings_voice_string += getABCforRest(
        [sticking_array],
        i,
        grouping_size_for_rests,
        scaler,
        true
      );

      if (kick_stems_up) {
        hh_snare_voice_string += getABCforRest(
          all_drum_array_of_array,
          i,
          grouping_size_for_rests,
          scaler,
          false
        );
        kick_voice_string = '';
      } else {
        hh_snare_voice_string += getABCforRest(
          all_drum_array_of_array,
          i,
          grouping_size_for_rests,
          scaler,
          false
        );
        kick_voice_string += getABCforRest([kick_array], i, grouping_size_for_rests, scaler, false);
      }
    }

    stickings_voice_string += getABCforNote([sticking_array], i, end_of_group, scaler);

    if (kick_stems_up) {
      hh_snare_voice_string += getABCforNote(all_drum_array_of_array, i, end_of_group, scaler);
      kick_voice_string = '';
    } else {
      hh_snare_voice_string += getABCforNote(all_drum_array_of_array, i, end_of_group, scaler);
      kick_voice_string += getABCforNote([kick_array], i, end_of_group, scaler);
    }

    if (
      i % abc_gen_note_grouping_size(false, timeSigTop, timeSigBottom) ==
      abc_gen_note_grouping_size(false, timeSigTop, timeSigBottom) - 1
    ) {
      stickings_voice_string += ' ';
      hh_snare_voice_string += ' '; // Add a space to break the bar line every group notes
      kick_voice_string += ' ';
    }

    // add a bar line every measure.   32 notes in 4/4 time.   (32/timeSigBottom * timeSigTop)
    if ((i + 1) % ((32 / timeSigBottom) * timeSigTop) === 0) {
      stickings_voice_string += '|';
      hh_snare_voice_string += '|';
      kick_voice_string += '|';
    }
    // add a line break every numberOfMeasuresPerLine measures, except the last
    if (
      i < num_notes - 1 &&
      (i + 1) % ((32 / timeSigBottom) * timeSigTop * numberOfMeasuresPerLine) === 0
    ) {
      stickings_voice_string += '\n';
      hh_snare_voice_string += '\n';
      kick_voice_string += '\n';
    }
  }

  if (kick_stems_up)
    ABC_String += stickings_voice_string + post_voice_abc + hh_snare_voice_string + post_voice_abc;
  else
    ABC_String +=
      stickings_voice_string +
      post_voice_abc +
      hh_snare_voice_string +
      post_voice_abc +
      kick_voice_string +
      post_voice_abc;

  return ABC_String;
}

// The title block's font: the device's own (Apple's on a Mac or iPhone, Segoe UI on Windows). abc2svg
// takes a font name without spaces and puts it into the SVG's CSS as it is (`font: 16px <name>`), so
// a list works, and so does a fill after a ";" (the grey of the author and the comment).
const HEADER_FONT = 'system-ui,-apple-system,BlinkMacSystemFont,Arial,sans-serif';
const HEADER_GREY = '#6e6e73';

/**
 * The sheet music all in one colour, for a PNG laid over a video (its background is see-through as
 * it is): the notes, and the author and comment, which are grey on the page. The exercise number's
 * digits stay the opposite of their circle. (The words have no colour of their own, so the drawing
 * gets one, `fill`.) Only tags and style sheets are changed, never words.
 * @param {string} svgText abc2svg's output
 * @param {'black'|'white'} ink
 * @returns {string}
 */
export function sheetMusicInOneColour(svgText, ink) {
  const paper = ink === 'white' ? 'black' : 'white';
  return svgText.replace(/<style[^<]*|<[^<>]*>/g, (part) =>
    part
      .replace(/fill:white/g, 'fill:' + paper)
      .replace(/color="black"/g, `color="${ink}" fill="${ink}"`)
      .replaceAll('fill:' + HEADER_GREY, 'fill:' + ink)
  );
}
// The sticking letters (R, L, R/L and the counts, written as chord symbols over the stickings voice): the title's
// font at medium weight (Mike's pick, option A one weight down from semibold; they were the browser's serif, Times).
// The weight rides after the name, as the grey does, so the SVG's CSS gets "font:16px <font>;font-weight:500".
const STICKING_FONT = HEADER_FONT + ';font-weight:500';
const HEADER_TITLE_SIZE = 24;
// the author and the comment: the title's size over the golden ratio (24 / 1.618 = 15)
const HEADER_AUTHOR_SIZE = 15;
const HEADER_COMMENT_SIZE = 15;
const HEADER_LETTER_WIDTH = 0.55; // a generous average letter width, in font sizes
const HEADER_GAP = 40; // the least room between the title and the author
const EXERCISE_MARK = '--gs-exercise'; // marks the exercise number's font in the SVG's CSS
const EXERCISE_RADIUS = 13; // the circle round the number (a pill for three digits)

/**
 * Raises every beam on a line of music to the height of its tallest one (Mike's rule), so the
 * beams line up across the bar: abc2svg places each beat's beam by its own highest note. Each
 * lower beam group moves up, its stems grow to meet it, and the marks over it (accents, open
 * hi-hats, tuplet numbers) move up with it. The stickings are level already: they stay so, moving up
 * together only as far as a raised mark needs. Only flat beams over stems going up are touched. A line
 * whose marks then reach past the top edge of its drawing is shown from that much higher up.
 * @param {string} svg abc2svg's output (one <svg> per line of music)
 * @returns {string}
 */
export function evenBeamHeights(svg) {
  return svg.replace(/<svg[\s\S]*?<\/svg>/g, evenBeamsOnOneLine);
}

// (a short beam to the right of its stem is drawn from its right end: its width is negative)
var BEAM_PATH =
  /<path class="fill" d="m([\d.]+) ([\d.]+)\nl(-?[\d.]+) 0\.00v([\d.]+)l-?[\d.]+ 0\.00"/g;
var STEM_UP_PATH = /<path class="stroke" d="m([\d.]+) ([\d.]+)v-([\d.]+)"/g;
// marks, and the groups that move them (abc2svg draws tuplet numbers inside a translated group)
var MARK_OR_GROUP = /<g\b[^>]*>|<\/g>|<(use|text)(\s[^>]*?)x="([-\d.]+)" y="([-\d.]+)"/g;
var TRANSLATE = /^<g transform="translate\(([-\d.]+),([-\d.]+)\)">$/;
// how far each mark reaches above its own y, and a hair more: an accent, a closed hi-hat's +, an open one's circle
var MARK_HEIGHTS = { accent: 5, dplus: 7, opend: 6.5 };
var DRAWING_SCALE = 0.75; // abc2svg draws its music at this scale

function markHeight(attrs, after) {
  var glyph = after.match(/^ xlink:href="#(\w+)"/);
  if (glyph) return MARK_HEIGHTS[glyph[1]] || 5;
  return attrs.includes('12px') ? 9 : 13; // a tuplet's number, or a letter (a sticking)
}

// abc2svg sizes a line's drawing before its marks move up, and a drawing hides whatever is outside it, wherever it is
// shown: on screen, in print, in a download. The first line has room to spare; a later one is shown from a little higher
// up, over its highest mark. Its size stays, so nothing around it moves or starts to scroll: what it gives up is blank,
// under the staff, where every line has more to spare than its marks ever need.
function showFrom(line, top) {
  return line.replace('viewBox="0 0 ', 'viewBox="0 ' + Math.floor(top * DRAWING_SCALE) + ' ');
}

// A buzz stroke is three slanted lines across the stem. abc2svg draws them so on a note by itself, but as flat bars,
// 10 wide, on beamed ones, counted down from the beam as if they were beams (so one could drift from the others).
var BUZZ_BAR = /<path class="fill" d="m([\d.]+) [\d.]+\nl10\.00 0\.00v[\d.]+l-10\.00 0\.00"\/>\n?/g;
var NOTE_HEAD = /<use x="([\d.]+)" y="([\d.]+)" xlink:href="#/g;
var BUZZ_OVER_HEAD = 22.2; // from a note head up to the top line's left end, as on a note by itself
var BUZZ_UNDER_BEAM = 5.5; // from the beams down to it, at the least (the line rises 3 of that)

/**
 * Takes the flat bars out of a line of music.
 * @param {string} line
 * @returns {{line: string, stems: number[]}} the line without them, and where across the buzzed stems are
 */
function takeOutBuzzBars(line) {
  var stems = [];
  line.replace(STEM_UP_PATH, function (all, x) {
    stems.push(+x);
    return all;
  });
  var buzzed = [];
  var without = line.replace(BUZZ_BAR, function (all, x) {
    var stem = stems.find(function (at) {
      return Math.abs(at - +x - 5) < 0.02;
    });
    if (stem === undefined) return all; // a short beam
    if (!buzzed.includes(stem)) buzzed.push(stem);
    return '';
  });
  return { line: without, stems: buzzed };
}

/**
 * Draws the three slanted lines on each of those stems, over its top note and under its beams.
 * @param {string} line
 * @param {number[]} buzzed
 */
function drawBuzzLines(line, buzzed) {
  if (!buzzed.length) return line;
  var beams = Array.from(line.matchAll(BEAM_PATH), function (b) {
    return {
      x: +b[1] + Math.min(+b[3], 0),
      end: +b[1] + Math.max(+b[3], 0),
      bottom: +b[2] + +b[4],
    };
  });
  var heads = Array.from(line.matchAll(NOTE_HEAD), function (h) {
    return { x: +h[1], y: +h[2] };
  });
  return line.replace(STEM_UP_PATH, function (all, x, y, len) {
    if (!buzzed.includes(+x)) return all;
    var top = +y - +len;
    var beamsEnd = Math.max.apply(
      null,
      beams
        .filter(function (b) {
          return +x >= b.x - 1 && +x <= b.end + 1 && b.bottom < +y && b.bottom < top + 25;
        })
        .map(function (b) {
          return b.bottom;
        })
        .concat(top)
    );
    var head = Math.min.apply(
      null,
      heads
        .filter(function (h) {
          return +x - h.x > 2 && +x - h.x < 5 && h.y > beamsEnd && h.y <= +y + 4;
        })
        .map(function (h) {
          return h.y;
        })
        .concat(+y)
    );
    var at = Math.max(head - BUZZ_OVER_HEAD, beamsEnd + BUZZ_UNDER_BEAM);
    return (
      '<path class="fill" d="m' +
      (+x - 4.5).toFixed(2) +
      ' ' +
      at.toFixed(2) +
      '\nl9 -3v3l-9 3zm0 5.4l9 -3v3l-9 3zm0 5.4l9 -3v3l-9 3z"/>\n' +
      all
    );
  });
}

/** @param {string} line one <svg> of abc2svg's output */
function evenBeamsOnOneLine(line) {
  var buzz = takeOutBuzzBars(line);
  return drawBuzzLines(raiseBeams(buzz.line), buzz.stems);
}

// a letter, as a sticking is (a tuplet's number is 12px)
function isLetter(tag, attrs) {
  return tag === 'text' && !attrs.includes('12px');
}
function fontOf(attrs) {
  return (attrs.match(/class="([^"]*)"/) || [])[1];
}

var UNDER_A_LETTER = 12; // a mark this close to a sticking, across, is under it

/**
 * How far up a line's stickings go: abc2svg has them all at one height, over the highest beam or mark that is under one
 * of them, so as far as the raised ones come to reach over that.
 * @param {string} line
 * @param {(tag: string, all: string) => number[] | null} scan
 * @param {(x: number, y: number) => {top: number, up: number} | null} beamsUnder what is under a place over the staff:
 *   the beams' height, and how far they are raised; null where there are none
 * @returns {{up: number, font: string | undefined}}
 */
function stickingsShift(line, scan, beamsUnder) {
  var letters = [];
  var marks = [];
  line.replace(MARK_OR_GROUP, function (all, tag, attrs, x, y, offset, whole) {
    var at = scan(tag, all);
    if (!at) return all;
    var place = { x: +x + at[0], y: +y + at[1] };
    var beams = beamsUnder(place.x, place.y);
    if (isLetter(tag, attrs)) letters.push({ ...place, font: fontOf(attrs), beams });
    else if (beams) {
      var reach = place.y - markHeight(attrs, whole.slice(offset + all.length));
      marks.push({ x: place.x, reach, up: beams.up });
    }
    return all;
  });
  // the stickings' font: the letters nearest over the beams (a title is further up)
  var lowest = letters
    .filter(function (letter) {
      return letter.beams;
    })
    .sort(function (a, b) {
      return b.y - a.y;
    })[0];
  if (!lowest) return { up: 0, font: undefined };
  var before = Infinity;
  var after = Infinity;
  letters.forEach(function (letter) {
    if (letter.font !== lowest.font || !letter.beams) return;
    before = Math.min(before, letter.beams.top);
    after = Math.min(after, letter.beams.top - letter.beams.up);
    marks.forEach(function (mark) {
      if (Math.abs(mark.x - letter.x) > UNDER_A_LETTER) return;
      before = Math.min(before, mark.reach);
      after = Math.min(after, mark.reach - mark.up);
    });
  });
  return { up: before - after, font: lowest.font };
}

/** @param {string} line */
function raiseBeams(line) {
  var beams = [];
  line.replace(BEAM_PATH, function (all, x, y, w) {
    beams.push({ x: +x + Math.min(+w, 0), y: +y, end: +x + Math.max(+w, 0) });
    return all;
  });
  if (beams.length < 2) return line;
  // one group per set of beams that overlap across
  beams.sort(function (a, b) {
    return a.x - b.x;
  });
  var groups = [];
  beams.forEach(function (beam) {
    var last = groups[groups.length - 1];
    if (last && beam.x <= last.end + 0.5) {
      last.end = Math.max(last.end, beam.end);
      last.top = Math.min(last.top, beam.y);
    } else groups.push({ x: beam.x, end: beam.end, top: beam.y });
  });
  var target = Math.min.apply(
    null,
    groups.map(function (g) {
      return g.top;
    })
  );
  var groupAt = function (x, y) {
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (x >= g.x - 1 && x <= g.end + 1 && y >= g.top - 0.01 && y <= g.top + 12) return g;
    }
    return null;
  };
  var markGroupAt = function (x, y) {
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (x >= g.x - 8 && x <= g.end + 4 && y < g.top && y >= g.top - 14) return g;
    }
    return null;
  };
  var shift = function (g) {
    return g ? g.top - target : 0;
  };
  var fmt = function (n) {
    return n.toFixed(2);
  };
  var moved = []; // the translations of the <g>s the scan is inside
  // where the scan is: abc2svg draws some marks inside a moved group
  var scan = function (tag, all) {
    if (tag) {
      return moved.reduce(
        function (sum, m) {
          return [sum[0] + m[0], sum[1] + m[1]];
        },
        [0, 0]
      );
    }
    var by = all.match(TRANSLATE);
    if (all === '</g>') moved.pop();
    else moved.push(by ? [+by[1], +by[2]] : [0, 0]);
    return null;
  };
  var stickings = stickingsShift(line, scan, function (x, y) {
    var g = groups.find(function (beams) {
      return x >= beams.x - 8 && x <= beams.end + 4 && y < beams.top;
    });
    return g ? { top: g.top, up: shift(g) } : null;
  });
  var top = 0; // the highest a moved mark reaches: above the drawing's top edge when it is under 0
  var even = line
    .replace(BEAM_PATH, function (all, x, y, w) {
      var g = groupAt(+x + Math.min(+w, 0) + 0.5, +y);
      var d = shift(g);
      return d > 0.005 ? all.replace('m' + x + ' ' + y, 'm' + x + ' ' + fmt(+y - d)) : all;
    })
    .replace(STEM_UP_PATH, function (all, x, y, len) {
      var d = shift(groupAt(+x, +y - +len - 1));
      return d > 0.005 ? all.replace('v-' + len, 'v-' + fmt(+len + d)) : all;
    })
    .replace(MARK_OR_GROUP, function (all, tag, attrs, x, y, offset, whole) {
      var at = scan(tag, all);
      if (!at) return all;
      var d = isLetter(tag, attrs)
        ? fontOf(attrs) === stickings.font && stickings.up
        : shift(markGroupAt(+x + at[0], +y + at[1]));
      if (d <= 0.005) return all;
      var height = markHeight(attrs, whole.slice(offset + all.length));
      top = Math.min(top, +y + at[1] - d - height);
      return '<' + tag + attrs + 'x="' + x + '" y="' + fmt(+y - d) + '"';
    });
  return top < 0 ? showFrom(even, top) : even;
}

/**
 * Draws the exercise number (Mike's design) as white on a solid black circle, under the comment:
 * abc2svg writes it as plain text (the A: field, see get_top_ABC_BoilerPlate), found here by its
 * font's mark. Three digits get a pill instead of a circle. An SVG without one comes back as it is.
 * @param {string} svg abc2svg's output
 * @returns {string}
 */
export function drawExerciseNumber(svg) {
  var font = svg.match(new RegExp('\\.(f\\d+_\\d+) \\{[^}]*' + EXERCISE_MARK));
  if (!font) return svg;
  var text = new RegExp(
    '<text class="' + font[1] + '" x="([-\\d.]+)" y="([-\\d.]+)"[^>]*>(\\d+)</text>'
  );
  return svg.replace(text, function (all, x, y, number) {
    var r = EXERCISE_RADIUS;
    var width = number.length > 2 ? number.length * 9 + 14 : 2 * r;
    var cx = Number(x) + width / 2;
    var cy = Number(y) - 5; // the middle of a 15px number on its baseline
    return (
      '<rect class="fill" x="' +
      x +
      '" y="' +
      (cy - r) +
      '" width="' +
      width +
      '" height="' +
      2 * r +
      '" rx="' +
      r +
      '"></rect>\n' +
      '<text x="' +
      cx +
      '" y="' +
      y +
      '" text-anchor="middle" style="font:bold 15px ' +
      HEADER_FONT +
      ';fill:white">' +
      number +
      '</text>'
    );
  });
}

// A title, author or comment as the notation takes it: a % starts a comment there ("100% Funk" was drawn as
// "100"), and a $ with a digit changes the font ("$1" lost both), so they are written another way.
function escapeTextLine(text) {
  return (
    text
      // any backslashes already before a % give way to the one written here; others are kept
      .replace(/\\+%?|%/g, (found) => (found.endsWith('%') ? '\\%' : found))
      .replace(/\$/g, '&#36;')
  );
}

export function get_top_ABC_BoilerPlate(
  gu,
  isPermutation,
  tuneTitle,
  tuneAuthor,
  tuneComments,
  showLegend,
  isTriplets,
  kick_stems_up,
  timeSigTop,
  timeSigBottom,
  renderWidth,
  exerciseNumber = ''
) {
  // one line each: a line break would start a line of its own in the notation (see cleanTextLine)
  tuneTitle = cleanTextLine(tuneTitle);
  tuneAuthor = cleanTextLine(tuneAuthor);
  tuneComments = cleanTextLine(tuneComments);

  // boiler plate
  var fullABC = '%abc\n%%fullsvg _' + gu.grooveUtilsUniqueIndex + '\nX:6\n';

  fullABC += 'M:' + timeSigTop + '/' + timeSigBottom + '\n';

  // always add a Title even if it's blank
  fullABC += 'T: ' + escapeTextLine(tuneTitle) + '\n';

  if (tuneAuthor !== '') {
    fullABC += 'C: ' + escapeTextLine(tuneAuthor) + '\n';
    fullABC += '%%musicspace 20px\n'; // add some more space
  }

  if (renderWidth < 400) renderWidth = 400; // min-width
  if (renderWidth > 3000) renderWidth = 3000; // max-width
  // the width of the music is always 25% bigger than what we pass in.   Go figure.
  renderWidth = Math.floor(renderWidth * 0.75);

  // the title block: the title and the author share a line, unless together they'd be wider than the
  // music; then the author goes on the comment's line, at the right. A title wider than the music on
  // its own is drawn smaller to fit. (Widths are guessed from the letters: abc2svg can't measure.)
  var lineWidth = renderWidth / 0.75; // the music's width in abc2svg's units (it draws at 0.75)
  var titleSize = HEADER_TITLE_SIZE;
  var titleWidth = tuneTitle.length * HEADER_LETTER_WIDTH * titleSize;
  if (titleWidth > lineWidth) {
    titleSize = Math.max(12, Math.floor(lineWidth / (tuneTitle.length * HEADER_LETTER_WIDTH)));
    titleWidth = tuneTitle.length * HEADER_LETTER_WIDTH * titleSize;
  }
  // the author and the comment shrink with the title, so the title stays the biggest
  var authorSize = Math.round((HEADER_AUTHOR_SIZE * titleSize) / HEADER_TITLE_SIZE);
  var commentSize = Math.round((HEADER_COMMENT_SIZE * titleSize) / HEADER_TITLE_SIZE);
  var authorWidth = tuneAuthor.length * HEADER_LETTER_WIDTH * authorSize;
  var authorFits = tuneTitle === '' || titleWidth + HEADER_GAP + authorWidth <= lineWidth;

  fullABC += 'L:1/' + 32 + '\n'; // 4/4 = 32,  6/8 = 64

  if (isPermutation) fullABC += '%%stretchlast 0\n';
  else fullABC += '%%stretchlast 1\n';

  fullABC +=
    '%%flatbeams 1\n' +
    // let busy lines squeeze their notes all the way (abc2svg's default stops at 65%), so two measures of
    // 32nds, septuplets or Mixed Division stay on one line instead of wrapping (Mike's choice)
    '%%maxshrink 1\n' +
    '%%ornament up\n' +
    '%%pagewidth ' +
    renderWidth +
    'px\n' +
    '%%leftmargin 0cm\n' +
    '%%rightmargin 0cm\n' +
    '%%topspace 10px\n' +
    // the title block (Mike's design): a bold title at the left, the author at the right on its
    // line, in grey, and the comment under the title in grey; in the device's own font
    // the exercise number (A:, abc2svg's "area" field) gets a row of its own under the comment
    (authorFits ? '%%titleformat T-1 C1, P-1, A-1\n' : '%%titleformat T-1, P-1 C1, A-1\n') +
    '%%titlefont ' +
    HEADER_FONT +
    '-Bold ' +
    titleSize +
    '\n' +
    '%%composerfont ' +
    HEADER_FONT +
    ';fill:' +
    HEADER_GREY +
    ' ' +
    authorSize +
    '\n' +
    // (abc2svg spaces the comment's line by its font size: the title's gives it room under the title,
    // and the CSS font-size after it draws it at its own size)
    '%%partsfont ' +
    HEADER_FONT +
    ';fill:' +
    HEADER_GREY +
    ';font-size:' +
    commentSize +
    'px ' +
    titleSize +
    '\n' +
    '%%gchordfont ' +
    STICKING_FONT +
    ' 13\n' + // (Mike's pick: 16 was a little imposing)
    '%%annotationfont calibri 16\n' +
    // the exercise number: its row spaced for the circle drawn round it (drawExerciseNumber), the
    // number itself at 15; the custom property marks its text for drawExerciseNumber to find
    '%%infofont ' +
    HEADER_FONT +
    ';font-size:15px;' +
    EXERCISE_MARK +
    ':1 30\n' +
    '%%textfont calibri 16\n' +
    '%%deco (. 0 a 5 1 1 "@-8,-3("\n' +
    '%%deco ). 0 a 5 1 1 "@4,-3)"\n' +
    '%%beginsvg\n' +
    ' <defs>\n' +
    ' <path id="Xhead" d="m-3,-3 l6,6 m0,-6 l-6,6" class="stroke" style="stroke-width:1.2"/>\n' +
    ' <path id="Trihead" d="m-3,2 l 6,0 l-3,-6 l-3,6 l6,0" class="stroke" style="stroke-width:1.2"/>\n' +
    ' </defs>\n' +
    '%%endsvg\n' +
    '%%map drum ^g heads=Xhead print=g       % Hi-Hat\n' +
    "%%map drum ^c' heads=Xhead print=c'   % Crash\n" +
    "%%map drum ^d' heads=Xhead print=d'   % Stacker\n" +
    "%%map drum ^e' heads=Xhead print=e'   % Metronome click\n" +
    "%%map drum ^f' heads=Xhead print=f'   % Metronome beep\n" +
    "%%map drum ^A' heads=Xhead print=A'   % Ride\n" +
    "%%map drum ^B' heads=Trihead print=A' % Ride Bell\n" +
    "%%map drum ^D' heads=Trihead print=g   % Cow Bell\n" +
    '%%map drum ^c heads=Xhead print=c  % Cross Stick\n' +
    '%%map drum ^d, heads=Xhead print=d,  % Foot Splash\n';

  //if(kick_stems_up)
  //fullABC += "%%staves (Stickings Hands)\n";
  //else
  fullABC += '%%staves (Stickings Hands Feet)\n';

  // print comments below the legend if there is one, otherwise in the header section
  if (tuneComments !== '') {
    fullABC += 'P: ' + escapeTextLine(tuneComments) + '\n';
    fullABC += '%%musicspace 20px\n'; // add some more space
  }

  if (exerciseNumber !== '') {
    fullABC += 'A: ' + exerciseNumber + '\n';
    if (tuneAuthor === '' && tuneComments === '') fullABC += '%%musicspace 20px\n'; // as they add
  }

  // the K ends the header;
  fullABC += 'K:C clef=perc\n';

  if (showLegend) {
    fullABC +=
      'V:Stickings\n' +
      'x8 x8 x8 x8 x8 x8 x8 x8 ||\n' +
      'V:Hands stem=up \n' +
      '%%voicemap drum\n' +
      '"^Hi-Hat"^g4 "^Open"!open!^g4 ' +
      '"^Crash"^c\'4 "^Stacker"^d\'4 "^Ride"^A\'4 "^Ride Bell"^B\'4 x2 "^Tom"e4 "^Tom"A4 "^Snare"c4 "^Buzz"!///!c4 "^Cross"^c4 "^Ghost  "!(.!!).!c4 "^Flam"{/c}c4  x10 ||\n' +
      'V:Feet stem=down \n' +
      '%%voicemap drum\n' +
      'x52 "^Kick"F4 "^HH foot"^d,4 x4 ||\n' +
      'T:\n';
  }

  // tempo setting
  //fullABC += "Q: 1/4=" + getTempo() + "\n";

  return fullABC;
}

export function create_ABC_from_snare_HH_kick_arrays(
  gu,
  sticking_array,
  HH_array,
  snare_array,
  kick_array,
  toms_array,
  post_voice_abc,
  num_notes,
  time_division,
  notes_per_measure,
  kick_stems_up,
  timeSigTop,
  timeSigBottom,
  customBeats
) {
  // the stickings are rewritten below: work on a copy, as at 1/32, quintuplets and septuplets the array is the
  // groove's own (the embed player's link to the editor lost its counts)
  // A spot without a sticking is left out: written as a blank one it had a place of its own on the staff, and a quarter note
  // among 1/32 notes had the room of eight of them, not the three it has without stickings (Mike).
  sticking_array = Array.from(sticking_array, (sticking) =>
    sticking === constant_ABC_STICK_OFF ? false : sticking
  );

  // convert sticking count symbol to the actual count
  // do this right before ABC output so it can't every get encoded into something that gets saved.
  if (customBeats) {
    // a custom measure counts each beat in its own subdivision
    for (var c = 0; c < sticking_array.length; c++) {
      if (sticking_array[c] == constant_ABC_STICK_COUNT) {
        var countPattern =
          customBeats[Math.min(Math.floor(c / notes_per_measure), customBeats.length - 1)];
        sticking_array[c] = '"' + customCount(c % notes_per_measure, countPattern) + '"x';
      }
    }
  } else {
    convert_sticking_counts_to_actual_counts(
      sticking_array,
      time_division,
      timeSigTop,
      timeSigBottom
    );
  }

  var numberOfMeasuresPerLine = 2; // Default

  if (notes_per_measure >= 28) {
    // Only put one measure per line for septuplets, 32nd notes and above because of width issues
    // (the editor writes one measure per call and lays out its own lines, two to a line in every
    // subdivision; this still sets the embed player's lines, which pass whole-measure 32nd grids: one a line)
    numberOfMeasuresPerLine = 1;
  }

  if (customBeats) {
    return snare_HH_kick_ABC_for_custom(
      sticking_array,
      HH_array,
      snare_array,
      kick_array,
      toms_array,
      post_voice_abc,
      num_notes,
      notes_per_measure,
      kick_stems_up,
      numberOfMeasuresPerLine,
      customBeats
    );
  }

  var tupletSize = oddTupletSizeFromNotesPerMeasure(notes_per_measure, timeSigTop, timeSigBottom);
  if (tupletSize) {
    return snare_HH_kick_ABC_for_odd_tuplets(
      sticking_array,
      HH_array,
      snare_array,
      kick_array,
      toms_array,
      post_voice_abc,
      num_notes,
      notes_per_measure,
      kick_stems_up,
      numberOfMeasuresPerLine,
      tupletSize
    );
  }

  if (isTripletDivisionFromNotesPerMeasure(notes_per_measure, timeSigTop, timeSigBottom)) {
    return snare_HH_kick_ABC_for_triplets(
      sticking_array,
      HH_array,
      snare_array,
      kick_array,
      toms_array,
      post_voice_abc,
      num_notes,
      time_division,
      notes_per_measure,
      kick_stems_up,
      timeSigTop,
      timeSigBottom,
      numberOfMeasuresPerLine
    );
  } else {
    return snare_HH_kick_ABC_for_quads(
      sticking_array,
      HH_array,
      snare_array,
      kick_array,
      toms_array,
      post_voice_abc,
      num_notes,
      time_division,
      notes_per_measure,
      kick_stems_up,
      timeSigTop,
      timeSigBottom,
      numberOfMeasuresPerLine
    );
  }
}

/**
 * Build the complete ABC-notation source for a groove.
 *
 * @param {Object} gu  The owning GrooveUtils instance (for note/tab helpers).
 * @param {import('./grooveData.js').GrooveData} myGrooveData  The groove to render.
 * @param {number} renderWidth  Target render width in pixels.
 * @returns {string}
 */
export function createABCFromGrooveData(gu, myGrooveData, renderWidth) {
  var FullNoteStickingArray = scaleNoteArrayToFullSize(
    myGrooveData.sticking_array,
    myGrooveData.numberOfMeasures,
    myGrooveData.notesPerMeasure,
    myGrooveData.numBeats,
    myGrooveData.noteValue
  );
  var FullNoteHHArray = scaleNoteArrayToFullSize(
    myGrooveData.hh_array,
    myGrooveData.numberOfMeasures,
    myGrooveData.notesPerMeasure,
    myGrooveData.numBeats,
    myGrooveData.noteValue
  );
  var FullNoteSnareArray = scaleNoteArrayToFullSize(
    myGrooveData.snare_array,
    myGrooveData.numberOfMeasures,
    myGrooveData.notesPerMeasure,
    myGrooveData.numBeats,
    myGrooveData.noteValue
  );
  var FullNoteKickArray = scaleNoteArrayToFullSize(
    myGrooveData.kick_array,
    myGrooveData.numberOfMeasures,
    myGrooveData.notesPerMeasure,
    myGrooveData.numBeats,
    myGrooveData.noteValue
  );
  var FullNoteTomsArray = [];

  for (var i = 0; i < constant_NUMBER_OF_TOMS; i++) {
    FullNoteTomsArray[i] = scaleNoteArrayToFullSize(
      myGrooveData.toms_array[i],
      myGrooveData.numberOfMeasures,
      myGrooveData.notesPerMeasure,
      myGrooveData.numBeats,
      myGrooveData.noteValue
    );
  }

  var is_triplet_division = isTripletDivisionFromNotesPerMeasure(
    myGrooveData.notesPerMeasure,
    myGrooveData.numBeats,
    myGrooveData.noteValue
  );

  var fullABC = gu.get_top_ABC_BoilerPlate(
    false,
    myGrooveData.title,
    myGrooveData.author,
    myGrooveData.comments,
    myGrooveData.showLegend,
    is_triplet_division,
    myGrooveData.kickStemsUp,
    myGrooveData.numBeats,
    myGrooveData.noteValue,
    renderWidth,
    myGrooveData.exerciseNumber
  );

  fullABC += gu.create_ABC_from_snare_HH_kick_arrays(
    FullNoteStickingArray,
    FullNoteHHArray,
    FullNoteSnareArray,
    FullNoteKickArray,
    FullNoteTomsArray,
    '|\n',
    FullNoteHHArray.length,
    myGrooveData.timeDivision,
    oddTupletSizeFromNotesPerMeasure(
      myGrooveData.notesPerMeasure,
      myGrooveData.numBeats,
      myGrooveData.noteValue
    )
      ? myGrooveData.notesPerMeasure // quintuplets / septuplets: already full size
      : notesPerMeasureInFullSizeArray(
          is_triplet_division,
          myGrooveData.numBeats,
          myGrooveData.noteValue
        ), // notes_per_measure, We scaled up to 48/32 above
    myGrooveData.kickStemsUp,
    myGrooveData.numBeats,
    myGrooveData.noteValue,
    myGrooveData.customBeats
  );

  if (myGrooveData.customBeats) {
    gu.note_mapping_array = create_note_mapping_array_for_custom(
      [FullNoteHHArray, FullNoteSnareArray, FullNoteKickArray].concat(FullNoteTomsArray),
      FullNoteHHArray.length / myGrooveData.numberOfMeasures,
      myGrooveData.numberOfMeasures,
      myGrooveData.customBeats
    );
  } else {
    gu.note_mapping_array = create_note_mapping_array_for_highlighting(
      FullNoteHHArray,
      FullNoteSnareArray,
      FullNoteKickArray,
      FullNoteTomsArray,
      FullNoteHHArray.length
    );
  }

  // console.log(fullABC);
  return fullABC;
}
