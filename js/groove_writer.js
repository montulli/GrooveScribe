// Javascript for the Groove Scribe HTML application
// Groove Scribe is for drummers and helps create sheet music with an easy to use WYSIWYG groove editor.
//
// Author: Lou Montulli
// Original Creation date: Feb 2015.
//
//  Copyright 2015-2020 Lou Montulli, Mike Johnston
//
//  This file is part of Project Groove Scribe.
//
//  Groove Scribe is free software: you can redistribute it and/or modify
//  it under the terms of the GNU General Public License as published by
//  the Free Software Foundation, either version 2 of the License, or
//  (at your option) any later version.
//
//  Groove Scribe is distributed in the hope that it will be useful,
//  but WITHOUT ANY WARRANTY; without even the implied warranty of
//  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
//  GNU General Public License for more details.
//
//  You should have received a copy of the GNU General Public License
//  along with Groove Scribe.  If not, see <http://www.gnu.org/licenses/>.

// GrooveUtils and the drum-notation / MIDI constants come from groove_utils.js.
// Vendored libraries (Midi, MIDI, Pablo) remain window globals
// provided by the classic <script> tags loaded before this module.
import { cleanExerciseNumber } from './grooveData.js';
import { GrooveUtils } from './groove_utils.js';
import { readDivision } from './urlSerialization.js';
import { centredStaffs, PAPER_STAFF_WIDTH } from './staffLayout.js';
import {
  constant_MAX_MEASURES,
  constant_ABC_HH_Accent,
  constant_ABC_HH_Close,
  constant_ABC_HH_Cow_Bell,
  constant_ABC_HH_Crash,
  constant_ABC_HH_Metronome_Accent,
  constant_ABC_HH_Metronome_Normal,
  constant_ABC_HH_Normal,
  constant_ABC_HH_Open,
  constant_ABC_HH_Ride,
  constant_ABC_HH_Ride_Bell,
  constant_ABC_HH_Stacker,
  constant_ABC_KI_Normal,
  constant_ABC_KI_SandK,
  constant_ABC_KI_Splash,
  constant_ABC_SN_Accent,
  constant_ABC_SN_Buzz,
  constant_ABC_SN_Drag,
  constant_ABC_SN_Flam,
  constant_ABC_SN_Ghost,
  constant_ABC_SN_Normal,
  constant_ABC_SN_XStick,
  constant_ABC_STICK_BOTH,
  constant_ABC_STICK_COUNT,
  constant_ABC_STICK_KICK,
  constant_ABC_STICK_L,
  constant_ABC_STICK_OFF,
  constant_ABC_STICK_R,
  constant_ABC_T1_Normal,
  constant_ABC_T4_Normal,
  constant_OUR_MIDI_HIHAT_ACCENT,
  constant_OUR_MIDI_HIHAT_COW_BELL,
  constant_OUR_MIDI_HIHAT_CRASH,
  constant_OUR_MIDI_HIHAT_FOOT,
  constant_OUR_MIDI_HIHAT_METRONOME_ACCENT,
  constant_OUR_MIDI_HIHAT_METRONOME_NORMAL,
  constant_OUR_MIDI_HIHAT_NORMAL,
  constant_OUR_MIDI_HIHAT_OPEN,
  constant_OUR_MIDI_HIHAT_RIDE,
  constant_OUR_MIDI_HIHAT_RIDE_BELL,
  constant_OUR_MIDI_HIHAT_STACKER,
  constant_OUR_MIDI_KICK_NORMAL,
  constant_OUR_MIDI_SNARE_ACCENT,
  constant_OUR_MIDI_SNARE_BUZZ,
  constant_OUR_MIDI_SNARE_DRAG,
  constant_OUR_MIDI_SNARE_FLAM,
  constant_OUR_MIDI_SNARE_GHOST,
  constant_OUR_MIDI_SNARE_NORMAL,
  constant_OUR_MIDI_SNARE_XSTICK,
  constant_OUR_MIDI_TOM1_NORMAL,
  constant_OUR_MIDI_TOM4_NORMAL,
  constant_OUR_MIDI_VELOCITY_NORMAL,
  constant_sticking_right_on_color_rgb,
  constant_sticking_left_on_color_rgb,
  constant_sticking_both_on_color_rgb,
  constant_sticking_kick_on_color_rgb,
  constant_sticking_count_on_color_rgb,
  constant_DRUM_KITS,
  constant_TRIPLET_CLICK,
} from './constants.js';
import { metronomeFrequencyInDivision } from './musicMath.js';
import { getDrumKit, setDrumKit as _setDrumKit } from './drumKit.js';
import { getClickSound, setClickSound } from './mikesCount.js';
import * as _perm from './permutations.js';
import * as _view from './viewHtml.js';
import * as _grid from './gridState.js';
import { notesAreAllEighths } from './midiFile.js';
import { create_note_mapping_array_for_custom, sheetMusicInOneColour } from './abcNotation.js';
import {
  CUSTOM_DIVISION,
  CUSTOM_PLACES_PER_BEAT,
  customBeatName,
  customCount,
  customPatternForDivision,
  customPlaceInTime,
  customPlaceIsUsed,
  customStepsPerBeat,
  resizeCustomPattern,
} from './customMeasure.js';

// GrooveWriter class.   The only one in this file.

function GrooveWriter() {
  'use strict';

  var root = this;

  root.myGrooveUtils = new GrooveUtils();
  /** @type {ReturnType<typeof root.myGrooveUtils.getBrowserInfo>} */
  root.browserInfo = null; // filled in by runsOnPageLoad

  var class_undo_stack = [];
  var class_redo_stack = [];
  // The notes as written, kept at a resolution every subdivision fits in (see noteMemoryAfterView):
  // changing subdivision shows what the new one can, and changing back brings the rest back.
  // null until the first change of subdivision. Undo / redo bring back the memory each step had.
  var class_note_memory = null;
  var class_note_memory_by_url = {};
  var constant_undo_stack_max_size = 40;

  // public class vars
  var class_number_of_measures = 1;
  var class_time_division = readDivision(window.location.search); // default to 16ths
  var class_num_beats_per_measure = 4; // TimeSigTop
  var class_note_value_per_measure = 4; // TimeSigBottom
  var class_notes_per_measure = root.myGrooveUtils.calc_notes_per_measure(
    class_time_division,
    class_num_beats_per_measure,
    class_note_value_per_measure
  );
  var class_metronome_auto_speed_up_active = false;
  var class_metronome_count_in_active = false;
  var class_metronome_count_in_is_playing = false;

  // set debugMode immediately so we can use it in index.html
  root.myGrooveUtils.debugMode = parseInt(
    root.myGrooveUtils.getQueryVariableFromURL('Debug', '0'),
    10
  );
  root.myGrooveUtils.grooveDBAuthoring = parseInt(
    root.myGrooveUtils.getQueryVariableFromURL('GDB_Author', '0'),
    10
  );

  // private vars in the scope of the class
  var class_app_title = 'Groove Scribe';
  var class_permutation_type = 'none';
  // Mike's note keys (NOTE_KEYS): on the hi-hat row H (a hi-hat), O (open), R (a ride), B (the ride's bell) and C (a
  // crash); on the snare row S (a snare), A (an accent) and G (a ghost note); on the kick row K (a kick) and F (the
  // hi-hat foot). Each press puts its note on the spot after the last note written, on any row, by a key, a click or a
  // note's menu (Mike), from 1; Shift with the letter skips a spot; after the last spot it starts on 1 again. A new
  // groove, a blank one or Clear start on 1 again. The place is kept in time (a measure, and quarter notes into it),
  // so it holds through a new subdivision.
  var class_writing_place = { measure: 0, quarters: 0 };
  var class_writing_place_by_url = {}; // where writing was at each undo / redo step
  // The custom measure (customMeasure.js; Mike's design): every beat its own subdivision. While one is being
  // written, class_time_division is 32 (the grid it is stored on), class_custom_beats holds each measure's notes
  // per beat, and class_custom_same is "Same in every measure" (a beat changed changes in every measure). Each
  // measure has its own pattern unless that is ticked (Mike: a second measure may want other subdivisions).
  var class_custom_beats = null;
  var class_custom_same = false;
  var class_custom_chooser = null; // the beat whose chooser is open: { measure, beat } (from 0)
  // Ctrl+C / Ctrl+V (Mike's shortcut): copy the beat being worked in (the one with the note last clicked), then
  // each paste puts it on the next beat, and the one after... (into the next measures; after the last beat, the first)
  var class_last_note_id = 0;
  var class_copied_beat = null;
  var class_paste_next_beat = 0;
  var class_permutation_options_by_type = {}; // each mode's ticked options (&PermOpts= code) when it was left
  var class_measure_for_note_label_click = 0;
  var class_which_index_last_clicked = 0; // which note was last clicked for the context menu

  // local constants (UI colors used only by the note setters; the shared "on"
  // colors the gridState readers also compare against now live in constants.js)
  var constant_note_on_color_hex = '#3D9BFF'; // brand blue (rgb form in constants.js)
  var constant_note_off_color_hex = 'transparent';
  var constant_note_border_color_hex = '#4A525E'; // --ink-33 in theme.css
  var constant_hihat_note_off_color_hex = '#4A525E';
  var constant_note_hidden_color_rgb = 'transparent';
  var constant_sticking_right_off_color_rgb = 'rgb(74, 82, 94)';
  var constant_sticking_left_off_color_rgb = 'transparent'; // off shows only a faint R (an L on top looked like an underline)
  var constant_snare_accent_on_color_hex = '#FFF';

  // functions below

  root.numberOfMeasures = function () {
    return class_number_of_measures;
  };

  root.notesPerMeasure = function () {
    return class_notes_per_measure;
  };

  // is the division a triplet groove?   12, 24, or 48 notes
  function usingTriplets() {
    return root.myGrooveUtils.isTripletDivision(class_time_division);
  }

  // is the division quintuplets or septuplets?   20 / 28 notes (five / seven per quarter note)
  function usingOddTuplets() {
    return root.myGrooveUtils.oddTupletSize(class_time_division) > 0;
  }

  // the division of the full-size note grid for the current division: 32, 48 (triplets),
  // 20 / 28 (quintuplets / septuplets)
  function fullGridDivision() {
    return root.myGrooveUtils.fullGridDivision(class_time_division);
  }

  // permutations need 4/4 time and a straight or triplet division (not a custom measure)
  function permutationsAvailable() {
    return (
      class_num_beats_per_measure == 4 &&
      class_note_value_per_measure == 4 &&
      !usingOddTuplets() &&
      !usingCustomMeasure()
    );
  }

  function usingCustomMeasure() {
    return class_custom_beats !== null;
  }
  // a measure's notes per beat (measure from 0), or null outside a custom measure
  function customPatternOf(measure) {
    if (!class_custom_beats) return null;
    return class_custom_beats[Math.min(measure, class_custom_beats.length - 1)];
  }
  // the subdivision as the menus name it: a division, or 'custom'
  function currentDivisionChoice() {
    return class_custom_beats ? 'custom' : class_time_division;
  }

  function addOrRemoveKeywordFromClass(tag_class, keyword, addElseRemove) {
    var return_val = true;

    if (tag_class) {
      if (tag_class.className != undefined) {
        if (addElseRemove) {
          if (tag_class.className.indexOf(keyword) < 0) {
            tag_class.className += ' ' + keyword;
          }
        } else {
          tag_class.className = tag_class.className.replace(' ' + keyword, '');
        }
      } else {
        console.log(
          'Warning in addOrRemoveKeywordFromClassName: null className for tag id: ' + tag_class.id
        );
        console.trace();
        return_val = false;
      }
    } else {
      console.log('Warning in addOrRemoveKeywordFromClassName: null tag_class passed in');
      return_val = false;
    }

    return return_val;
  }

  function addOrRemoveKeywordFromClassById(tagId, keyword, addElseRemove) {
    var tag_class = document.getElementById(tagId);

    if (!addOrRemoveKeywordFromClass(tag_class, keyword, addElseRemove))
      console.log('Warning in addOrRemoveKeywordFromClassById bad ID: ' + tagId);
  }

  function selectButton(element) {
    // highlight the new div by adding selected css class
    addOrRemoveKeywordFromClass(element, 'buttonSelected', true);
  }

  function unselectButton(element) {
    // remove selected class if it exists
    addOrRemoveKeywordFromClass(element, 'buttonSelected', false);
  }

  // --- Clickable-grid note state (extracted to gridState.js) -----------------
  // Thin wrappers preserving the in-file API; delegate to the pure DOM readers.
  function is_snare_on(id) {
    return _grid.is_snare_on(id);
  }
  function get_snare_state(id, returnType) {
    return _grid.get_snare_state(id, returnType);
  }
  function is_tom_on(id, tom_num) {
    return _grid.is_tom_on(id, tom_num);
  }
  function get_tom_state(id, tom_num, returnType) {
    return _grid.get_tom_state(id, tom_num, returnType);
  }
  function is_kick_on(id) {
    return _grid.is_kick_on(id);
  }
  function get_kick_state(id, returnType) {
    return _grid.get_kick_state(id, returnType);
  }
  function is_hh_on(id) {
    return _grid.is_hh_on(id);
  }
  function get_hh_state(id, returnType) {
    return _grid.get_hh_state(id, returnType);
  }
  function get_sticking_state(id, returnType) {
    return _grid.get_sticking_state(id, returnType);
  }

  // while a tap on a touch device is being handled, the note's sound is collected here instead of played
  // (noteLeftClick plays it a moment later, unless the tap turns out to be the first of a double tap)
  var class_tap_sounds_held = null;

  function play_single_note_for_note_setting(note_val) {
    if (class_tap_sounds_held) {
      class_tap_sounds_held.push(note_val);
      return;
    }
    if (MIDI.WebAudio) {
      MIDI.WebAudio.noteOn(9, note_val, constant_OUR_MIDI_VELOCITY_NORMAL, 0);
    } else if (MIDI.AudioTag) {
      MIDI.AudioTag.noteOn(9, note_val, constant_OUR_MIDI_VELOCITY_NORMAL, 0);
    }
  }

  // returns the ABC notation for the snare state
  // false = off
  //
  //  c == Snare Normal</li>
  //  !accent!c == Snare Accent</li>
  //  _c == Ghost Note    shows an x with a circle around it.   Needs improvement
  //  ^c == xstick   shows an x

  // returns the ABC notation for the Tom state
  // false = off
  // "x" = normal tom

  // set the tom note on with type
  function set_tom_state(id, tom_num, mode, make_sound) {
    // turn stuff on conditionally
    switch (mode) {
      case 'off':
        document.getElementById('tom_circle' + tom_num + '-' + id).style.backgroundColor =
          constant_note_off_color_hex;
        document.getElementById('tom_circle' + tom_num + '-' + id).style.borderColor =
          constant_note_border_color_hex;
        break;
      case 'normal':
        document.getElementById('tom_circle' + tom_num + '-' + id).style.backgroundColor =
          constant_note_on_color_hex;
        document.getElementById('tom_circle' + tom_num + '-' + id).style.borderColor =
          constant_note_border_color_hex;
        if (make_sound)
          switch (tom_num) {
            case 1:
              play_single_note_for_note_setting(constant_OUR_MIDI_TOM1_NORMAL);
              break;
            case 4:
              play_single_note_for_note_setting(constant_OUR_MIDI_TOM4_NORMAL);
              break;
            default:
              console.log('bad switch in set_tom_state. bad tom num:' + tom_num);
              break;
          }
        break;
      default:
        console.log('bad switch in set_tom_state');
        break;
    }
  }

  // silly helpers, but needed for argument compatibility with the other set states
  function set_tom1_state(id, mode, make_sound) {
    set_tom_state(id, 1, mode, make_sound);
  }

  function set_tom4_state(id, mode, make_sound) {
    set_tom_state(id, 4, mode, make_sound);
  }

  // is the any kick note on for this note in the measure?

  // returns the ABC notation for the kick state
  // false = off
  // "F" = normal kick
  // "^d," = splash
  // "F^d,"  = kick & splash

  // State classes for the note grid's look (css/modern.css). The CSS used to read these states with
  // :has() over inline styles (e.g. :has(.toms-container[style*='visible'])), which made Chrome
  // restyle the whole grid on every inline-style change, such as each beat's highlight during
  // playback. Each class says the same as the selector it replaced: an element's style attribute
  // contains the text.
  function styleAttributeHas(element, text) {
    return !!element && (element.getAttribute('style') || '').indexOf(text) !== -1;
  }

  // hasHiHatFoot: a measure's row has a hi-hat foot note (a kick_splash painted the note-on blue)
  function syncHiHatFootClass(row) {
    if (!row) return;
    var splashes = row.querySelectorAll('.kick_splash');
    var hasFoot = false;
    for (var i = 0; i < splashes.length && !hasFoot; i++)
      hasFoot = styleAttributeHas(splashes[i], '61, 155, 255');
    row.classList.toggle('hasHiHatFoot', hasFoot);
  }

  // hatMarksShown (on #musicalInput): a hi-hat somewhere has a mark over it (accent, open, closed), so the
  // hi-hat rows' bars grow to hold the marks, in every measure alike
  function syncHatMarksClass() {
    var musicalInput = document.getElementById('musicalInput');
    if (!musicalInput) return;
    musicalInput.classList.toggle(
      'hatMarksShown',
      Array.prototype.some.call(
        musicalInput.querySelectorAll('.hh_accent, .hh_open, .hh_close'),
        function (el) {
          return styleAttributeHas(el, '61, 155, 255');
        }
      )
    );
  }

  // tomsShown (on #musicalInput: any measure; on a row: that measure), kickRowHidden / snareRowHidden
  // (a permutation hides that row's notes), hasHiHatFoot
  function syncGridStateClasses() {
    syncHatMarksClass();
    var musicalInput = document.getElementById('musicalInput');
    if (!musicalInput) return;
    var rows = musicalInput.querySelectorAll('.notes-row-container');
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      row.classList.toggle(
        'tomsShown',
        Array.prototype.some.call(row.querySelectorAll('.toms-container'), function (el) {
          return styleAttributeHas(el, 'visible');
        })
      );
      row.classList.toggle(
        'kickRowHidden',
        styleAttributeHas(row.querySelector('.kick-container'), 'hidden')
      );
      row.classList.toggle(
        'snareRowHidden',
        styleAttributeHas(row.querySelector('.snare-container'), 'hidden')
      );
      syncHiHatFootClass(row);
    }
    musicalInput.classList.toggle(
      'tomsShown',
      Array.prototype.some.call(musicalInput.querySelectorAll('.toms-container'), function (el) {
        return styleAttributeHas(el, 'visible');
      })
    );
  }

  // sidebarShown on <body>: the time signature + subdivision sidebar is shown (inline display: block)
  function syncSidebarShownClass() {
    document.body.classList.toggle(
      'sidebarShown',
      styleAttributeHas(document.getElementById('divisionSidebar'), 'block')
    );
  }

  // set the kick note on with type
  function set_kick_state(id, mode, make_sound) {
    var splash = document.getElementById('kick_splash' + id);

    // hide everything optional
    document.getElementById('kick_circle' + id).style.backgroundColor =
      constant_note_hidden_color_rgb;
    splash.style.color = constant_note_hidden_color_rgb;

    // turn stuff on conditionally
    switch (mode) {
      case 'off':
        document.getElementById('kick_circle' + id).style.backgroundColor =
          constant_note_off_color_hex;
        document.getElementById('kick_circle' + id).style.borderColor =
          constant_note_border_color_hex;
        break;
      case 'normal':
        document.getElementById('kick_circle' + id).style.backgroundColor =
          constant_note_on_color_hex;
        document.getElementById('kick_circle' + id).style.borderColor =
          constant_note_border_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_KICK_NORMAL);
        break;
      case 'splash':
        // the hi-hat foot "x" sits under an empty kick circle, so the kick can still be clicked on
        document.getElementById('kick_splash' + id).style.color = constant_note_on_color_hex;
        document.getElementById('kick_circle' + id).style.backgroundColor =
          constant_note_off_color_hex;
        document.getElementById('kick_circle' + id).style.borderColor =
          constant_note_border_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_FOOT);
        break;
      case 'kick_and_splash':
        document.getElementById('kick_circle' + id).style.backgroundColor =
          constant_note_on_color_hex;
        document.getElementById('kick_circle' + id).style.borderColor =
          constant_note_border_color_hex;
        document.getElementById('kick_splash' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_FOOT);
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_KICK_NORMAL);
        break;
      default:
        console.log('bad switch in set_kick_state');
        break;
    }

    // the measure's hi-hat foot class follows its splashes (re-checked when one may have gone off)
    var row = splash.closest('.notes-row-container');
    if (row) {
      if (mode === 'splash' || mode === 'kick_and_splash') row.classList.add('hasHiHatFoot');
      else if (row.classList.contains('hasHiHatFoot')) syncHiHatFootClass(row);
    }
  }

  function set_snare_state(id, mode, make_sound) {
    // hide everything optional
    document.getElementById('snare_circle' + id).style.backgroundColor =
      constant_note_hidden_color_rgb;
    document.getElementById('snare_circle' + id).style.borderColor = constant_note_hidden_color_rgb;
    document.getElementById('snare_ghost' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('snare_accent' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('snare_xstick' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('snare_buzz' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('snare_flam' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('snare_drag' + id).style.color = constant_note_hidden_color_rgb;

    // turn stuff on conditionally
    switch (mode) {
      case 'off':
        document.getElementById('snare_circle' + id).style.backgroundColor =
          constant_note_off_color_hex;
        document.getElementById('snare_circle' + id).style.borderColor =
          constant_note_border_color_hex;
        break;
      case 'normal':
        document.getElementById('snare_circle' + id).style.backgroundColor =
          constant_note_on_color_hex;
        document.getElementById('snare_circle' + id).style.borderColor =
          constant_note_border_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_SNARE_NORMAL);
        break;
      case 'flam':
        document.getElementById('snare_flam' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_SNARE_FLAM);
        break;
      case 'drag':
        document.getElementById('snare_drag' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_SNARE_DRAG);
        break;
      case 'ghost':
        document.getElementById('snare_ghost' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_SNARE_GHOST);
        break;
      case 'accent':
        document.getElementById('snare_circle' + id).style.backgroundColor =
          constant_note_on_color_hex;
        document.getElementById('snare_circle' + id).style.borderColor =
          constant_note_border_color_hex;
        document.getElementById('snare_accent' + id).style.color =
          constant_snare_accent_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_SNARE_ACCENT);
        break;
      case 'xstick':
        document.getElementById('snare_xstick' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_SNARE_XSTICK);
        break;
      case 'buzz':
        document.getElementById('snare_buzz' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_SNARE_BUZZ);
        break;
      default:
        console.log('bad switch in set_snare_state');
        break;
    }
  }

  // returns the ABC notation for the HH state
  // false = off
  // see the top constants for mappings

  // (each mode is one of the cell's parts; a lookup table of constants could replace the switch)
  function set_hh_state(id, mode, make_sound) {
    // hide everything optional
    document.getElementById('hh_cross' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('hh_ride' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('hh_ride_bell' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('hh_cow_bell' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('hh_crash' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('hh_stacker' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('hh_metronome_normal' + id).style.color =
      constant_note_hidden_color_rgb;
    document.getElementById('hh_metronome_accent' + id).style.color =
      constant_note_hidden_color_rgb;
    document.getElementById('hh_open' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('hh_close' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('hh_accent' + id).style.color = constant_note_hidden_color_rgb;

    // turn stuff on conditionally
    switch (mode) {
      case 'off':
        document.getElementById('hh_cross' + id).style.color = constant_hihat_note_off_color_hex;
        break;
      case 'normal':
        document.getElementById('hh_cross' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_NORMAL);
        break;
      case 'ride':
        document.getElementById('hh_ride' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_RIDE);
        break;
      case 'ride_bell':
        document.getElementById('hh_ride_bell' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_RIDE_BELL);
        break;
      case 'cow_bell':
        document.getElementById('hh_cow_bell' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_COW_BELL);
        break;
      case 'crash':
        document.getElementById('hh_crash' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_CRASH);
        break;
      case 'stacker':
        document.getElementById('hh_stacker' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_STACKER);
        break;
      case 'metronome_normal':
        document.getElementById('hh_metronome_normal' + id).style.color =
          constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_METRONOME_NORMAL);
        break;
      case 'metronome_accent':
        document.getElementById('hh_metronome_accent' + id).style.color =
          constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_METRONOME_ACCENT);
        break;
      case 'open':
        document.getElementById('hh_cross' + id).style.color = constant_note_on_color_hex;
        document.getElementById('hh_open' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_OPEN);
        break;
      case 'close':
        document.getElementById('hh_cross' + id).style.color = constant_note_on_color_hex;
        document.getElementById('hh_close' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_NORMAL);
        break;
      case 'accent':
        document.getElementById('hh_cross' + id).style.color = constant_note_on_color_hex;
        document.getElementById('hh_accent' + id).style.color = constant_note_on_color_hex;
        if (make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_ACCENT);
        break;
      default:
        console.log('bad switch in set_hh_state');
        break;
    }
  }

  function set_sticking_state(id, new_state, make_sound) {
    // turn both off
    document.getElementById('sticking_right' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('sticking_left' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('sticking_both' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('sticking_kick' + id).style.color = constant_note_hidden_color_rgb;
    document.getElementById('sticking_count' + id).style.color = constant_note_hidden_color_rgb;

    switch (new_state) {
      case 'off':
        // show them all greyed out.
        document.getElementById('sticking_right' + id).style.color =
          constant_sticking_right_off_color_rgb;
        document.getElementById('sticking_left' + id).style.color =
          constant_sticking_left_off_color_rgb;
        break;
      case 'right':
        document.getElementById('sticking_right' + id).style.color =
          constant_sticking_right_on_color_rgb;
        break;
      case 'left':
        document.getElementById('sticking_left' + id).style.color =
          constant_sticking_left_on_color_rgb;
        break;
      case 'both':
        document.getElementById('sticking_both' + id).style.color =
          constant_sticking_both_on_color_rgb;
        break;
      case 'kick':
        document.getElementById('sticking_kick' + id).style.color =
          constant_sticking_kick_on_color_rgb;
        break;
      case 'count':
        var count_state = usingCustomMeasure()
          ? customCount(
              id % class_notes_per_measure,
              customPatternOf(Math.floor(id / class_notes_per_measure))
            )
          : root.myGrooveUtils.figure_out_sticking_count_for_index(
              id,
              class_notes_per_measure,
              class_time_division,
              class_note_value_per_measure
            );

        document.getElementById('sticking_count' + id).style.color =
          constant_sticking_count_on_color_rgb;
        document.getElementById('sticking_count' + id).innerHTML = '' + count_state;
        break;

      default:
        console.log('Bad state in set_sticking_state: ' + new_state);
        break;
    }
  }

  function sticking_rotate_state(id) {
    /** @type {string | false} */
    var new_state = false;
    var sticking_state = get_sticking_state(id, 'ABC');

    // figure out the next state
    // we could get fancy here and default down strokes to R and upstrokes to L
    // for now we will rotate through (Off, R, L, BOTH, K, COUNT) in order
    if (sticking_state == constant_ABC_STICK_OFF) {
      new_state = 'right';
    } else if (sticking_state == constant_ABC_STICK_R) {
      new_state = 'left';
    } else if (sticking_state == constant_ABC_STICK_L) {
      new_state = 'both';
    } else if (sticking_state == constant_ABC_STICK_BOTH) {
      new_state = 'kick';
    } else if (sticking_state == constant_ABC_STICK_KICK) {
      new_state = 'count';
    } else {
      new_state = 'off';
    }

    set_sticking_state(id, new_state, true);
  }

  // One row per drum line, so the click / menu / URL handlers need no per-instrument
  // switches. `set` writes a cell, `isOn`/`onState` drive the left-click toggle and
  // the ctrl-hover "on" gesture (stickings rotate instead, so they have no isOn).
  // `labelKey` names the row-label menu and `urlKey` the URL query parameter.
  var INSTRUMENTS = {
    sticking: {
      labelKey: 'stickings',
      urlKey: 'Stickings',
      set: set_sticking_state,
      onState: 'right',
    },
    hh: { labelKey: 'hh', urlKey: 'H', set: set_hh_state, isOn: is_hh_on, onState: 'normal' },
    tom1: {
      labelKey: 'tom1',
      urlKey: 'T1',
      set: set_tom1_state,
      isOn: (id) => is_tom_on(id, 1),
      onState: 'normal',
    },
    tom4: {
      labelKey: 'tom4',
      urlKey: 'T4',
      set: set_tom4_state,
      isOn: (id) => is_tom_on(id, 4),
      onState: 'normal',
    },
    snare: {
      labelKey: 'snare',
      urlKey: 'S',
      set: set_snare_state,
      isOn: is_snare_on,
      onState: 'normal', // a plain stroke (Mike's choice; accents are in the note's menu)
    },
    kick: {
      labelKey: 'kick',
      urlKey: 'K',
      set: set_kick_state,
      isOn: is_kick_on,
      onState: 'normal',
    },
  };
  var INSTRUMENTS_BY_LABEL = {};
  var INSTRUMENTS_BY_URL_KEY = {};
  Object.values(INSTRUMENTS).forEach(function (info) {
    INSTRUMENTS_BY_LABEL[info.labelKey] = info;
    INSTRUMENTS_BY_URL_KEY[info.urlKey] = info;
  });

  // highlight the note, this is used to play along with the midi track
  // only one note for each instrument can be highlighted at a time
  // Also unhighlight other instruments if their index is not equal to the passed in index
  // this means that only notes falling on the current beat will be highlighted.
  var class_cur_hh_highlight_id = false;
  var class_cur_tom1_highlight_id = false;
  var class_cur_tom4_highlight_id = false;
  var class_cur_snare_highlight_id = false;
  var class_cur_kick_highlight_id = false;

  var class_cur_all_notes_highlight_id = false;

  function hilight_all_notes_on_same_beat(instrument, id) {
    id = Math.floor(id);
    if (id < 0 || id >= class_notes_per_measure * class_number_of_measures) return;

    if (class_cur_all_notes_highlight_id === id) return; // already highligted

    if (class_cur_all_notes_highlight_id !== false) {
      // turn off old highlighting
      var bg_ele = document.getElementById('bg-highlight' + class_cur_all_notes_highlight_id);
      if (bg_ele) {
        bg_ele.style.background = 'transparent';
      }
    }

    // turn this one on;
    class_cur_all_notes_highlight_id = id;
    document.getElementById('bg-highlight' + class_cur_all_notes_highlight_id).style.background =
      'rgba(50, 126, 173, 0.2)';
  }

  function hilight_note(instrument, percent_complete) {
    if (percent_complete < 0) {
      clear_all_highlights('clear');
      return;
    }

    // if we are in a permutation, hightlight each measure as it goes
    if (class_permutation_type != 'none')
      percent_complete = (percent_complete * get_numberOfActivePermutationSections()) % 1.0;

    if (usingCustomMeasure()) {
      // a custom measure: find the beat, then the place in it (each beat has its own number of places)
      var beatsSoFar = percent_complete * class_num_beats_per_measure * class_number_of_measures;
      var beatIndex = Math.floor(beatsSoFar);
      var measure = Math.floor(beatIndex / class_num_beats_per_measure);
      var beatInMeasure = beatIndex % class_num_beats_per_measure;
      var pattern = customPatternOf(measure);
      if (!pattern) return;
      var n = pattern[beatInMeasure];
      var place = Math.min(n - 1, Math.floor((beatsSoFar - beatIndex) * n + 1e-9));
      hilight_all_notes_on_same_beat(
        instrument,
        measure * class_notes_per_measure + beatInMeasure * CUSTOM_PLACES_PER_BEAT + place
      );
      return;
    }

    var note_id_in_32 = Math.floor(
      percent_complete *
        root.myGrooveUtils.calc_notes_per_measure(
          fullGridDivision(),
          class_num_beats_per_measure,
          class_note_value_per_measure
        ) *
        class_number_of_measures
    );
    var real_note_id =
      note_id_in_32 /
      root.myGrooveUtils.getNoteScaler(
        class_notes_per_measure,
        class_num_beats_per_measure,
        class_note_value_per_measure
      );

    //hilight_individual_note(instrument, id);
    hilight_all_notes_on_same_beat(instrument, real_note_id);
  }

  function clear_all_highlights(instrument) {
    // now turn off  notes if necessary;
    if (class_cur_hh_highlight_id !== false) {
      document.getElementById('hi-hat' + class_cur_hh_highlight_id).style.borderColor =
        'transparent';
      class_cur_hh_highlight_id = false;
    }
    if (class_cur_tom1_highlight_id !== false) {
      document.getElementById('tom1-' + class_cur_tom1_highlight_id).style.borderColor =
        'transparent';
      class_cur_tom1_highlight_id = false;
    }
    if (class_cur_tom4_highlight_id !== false) {
      document.getElementById('tom4-' + class_cur_tom4_highlight_id).style.borderColor =
        'transparent';
      class_cur_tom4_highlight_id = false;
    }
    if (class_cur_snare_highlight_id !== false) {
      document.getElementById('snare' + class_cur_snare_highlight_id).style.borderColor =
        'transparent';
      class_cur_snare_highlight_id = false;
    }
    if (class_cur_kick_highlight_id !== false) {
      document.getElementById('kick' + class_cur_kick_highlight_id).style.borderColor =
        'transparent';
      class_cur_kick_highlight_id = false;
    }

    if (class_cur_all_notes_highlight_id !== false) {
      // turn off old highlighting
      var bg_ele = document.getElementById('bg-highlight' + class_cur_all_notes_highlight_id);
      if (bg_ele) {
        bg_ele.style.background = 'transparent';
      }
      class_cur_all_notes_highlight_id = false;
    }
  }

  // called every time the tempo changes, which can be a lot of times due to the range slider
  // update the main URL with the tempo, but only do it every third of a second at the most
  var global_tempoChangeCallbackTimeout = null;
  root.tempoChangeCallback = function (newTempo) {
    // if there is a timeout running clear it
    if (global_tempoChangeCallbackTimeout != null)
      window.clearTimeout(global_tempoChangeCallbackTimeout);

    // set a new timeout
    global_tempoChangeCallbackTimeout = window.setTimeout(function () {
      global_tempoChangeCallbackTimeout = null;
      // update the Main URL to show the new tempo
      root.updateCurrentURL();
    }, 300);
  };

  root.setMetronomeButton = function (metronomeInterval) {
    var id = '';
    switch (metronomeInterval) {
      case 4:
        id = 'metronome4ths';
        break;
      case 8:
        id = 'metronome8ths';
        break;
      case constant_TRIPLET_CLICK:
        id = 'metronomeTriplets';
        break;
      case 16:
        id = 'metronome16ths';
        break;
      case 0:
      /* falls through */
      default:
        // no click: id stays '', so none of 1/4, 1/8, 1/16 is lit (there is no OFF button)
        if (root.myGrooveUtils.getMetronomeSolo()) {
          // turn off solo if we are turning off the metronome
          root.metronomeOptionsMenuPopupClick('Solo');
        }
        break;
    }

    // clear other buttons
    var myElements = document.querySelectorAll('.metronomeButton');
    for (var i = 0; i < myElements.length; i++) {
      var thisButton = myElements[i];
      // remove active status
      unselectButton(thisButton);
    }

    if (id) selectButton(document.getElementById(id));

    // the metronome icon is lit (blue) while there is a click
    var icon = document.getElementById('metronomeLabel');
    if (icon) {
      icon.classList.toggle('clickOn', Boolean(id));
      icon.setAttribute('aria-pressed', id ? 'true' : 'false');
    }

    root.myGrooveUtils.midiNoteHasChanged(); // pretty likely the case
  };

  // the metronome icon (Mike): with no click, a tap turns on the 1/4-note click; with any click, a tap turns
  // it off
  root.metronomeIconClick = function () {
    root.setMetronomeFrequency(root.class_metronome_frequency > 0 ? 0 : 4);
  };

  // the top bar's 1/4, 1/8, Trip, 1/16: a tap turns that click on; a tap on the one that is on turns the click off
  root.metronomeButtonClick = function (frequency) {
    root.setMetronomeFrequency(root.class_metronome_frequency === frequency ? 0 : frequency);
  };

  root.class_metronome_frequency = 0;
  root.getMetronomeFrequency = function () {
    return root.class_metronome_frequency;
  };

  // Drum kit (Standard / Jazz / Rock): switch the player's sounds (js/drumKit.js), mark the chosen kit's
  // top-bar button and Drum kit menu item, and keep it in the URL (&Kit=) unless told not to.
  root.setDrumKit = function (kit, dontUpdateURL) {
    var chosen = _setDrumKit(kit);
    constant_DRUM_KITS.forEach(function (name) {
      addOrRemoveKeywordFromClassById('drumKit_' + name, 'buttonSelected', name === chosen);
      addOrRemoveKeywordFromClassById('drumKitMenu_' + name, 'menuChecked', name === chosen);
    });
    // a pad has no cross stick: with a Pad kit the snare's note menu leaves it out (modern.css)
    document.documentElement.classList.toggle('padKit', chosen === 'pad');
    relabelSnareForKit();
    if (!dontUpdateURL) root.updateCurrentURL();
  };

  root.setMetronomeFrequency = function (newFrequency) {
    root.class_metronome_frequency = newFrequency;
    root.setMetronomeButton(newFrequency);

    // update the current URL so that reloads and history traversal and link shares and bookmarks work correctly
    root.updateCurrentURL();
  };

  // the click on 1/8-note triplets ("Trip", between 1/8 and 1/16; Mike's request) is there in a triplet subdivision only:
  // with another one chosen while it is on, the click goes to 1/8
  function syncTripletClick() {
    var button = document.getElementById('metronomeTriplets');
    if (button) button.hidden = !usingTriplets();
    var frequency = metronomeFrequencyInDivision(
      root.class_metronome_frequency,
      class_time_division
    );
    if (frequency === root.class_metronome_frequency) return;
    root.class_metronome_frequency = frequency;
    root.setMetronomeButton(frequency); // (the link comes with the new subdivision's)
  }

  // the user has clicked on the metronome options button
  root.metronomeOptionsAnchorClick = function (event) {
    var contextMenu = document.getElementById('metronomeOptionsContextMenu');
    if (contextMenu) {
      var anchorPoint = document.getElementById('metronomeOptionsAnchor');

      if (anchorPoint) {
        var anchorRect = anchorPoint.getBoundingClientRect();
        contextMenu.style.top = anchorRect.bottom + 'px';
        contextMenu.style.left =
          Math.max(4, anchorRect.right - measureContextMenuWidth(contextMenu)) + 'px';
      }

      root.myGrooveUtils.showContextMenu(contextMenu);
      pointMetronomeSubmenuArrows(contextMenu);
    }
  };

  // a popup is display:none until shown, so briefly show it (invisibly) to read its real width
  function measureContextMenuWidth(contextMenu) {
    contextMenu.style.visibility = 'hidden';
    contextMenu.style.display = 'block';
    var width = contextMenu.offsetWidth;
    contextMenu.style.display = '';
    contextMenu.style.visibility = '';
    return width;
  }

  // These items are cascading submenus of the hamburger menu: the popup opens beside the open
  // menu panel, level with the item that was chosen. (The popups are position: fixed, so this
  // uses viewport coordinates.) Falls back to dropping down from the item when the item is not
  // inside an open hamburger menu.
  function positionMenuBesideItem(contextMenu, itemId) {
    var item = document.getElementById(itemId);
    var panel = document.getElementById('hamburgerMenu');
    if (!item) return;

    var itemRect = item.getBoundingClientRect();
    if (panel && panel.classList.contains('open')) {
      var menuWidth = measureContextMenuWidth(contextMenu);

      contextMenu.style.top = itemRect.top + 'px';
      contextMenu.style.left = Math.max(4, panel.getBoundingClientRect().left - menuWidth) + 'px';
    } else {
      contextMenu.style.top = itemRect.bottom + 'px';
      contextMenu.style.left = itemRect.right - 150 + 'px';
    }
  }

  // the user has clicked on the permutation menu
  root.permutationAnchorClick = function (event) {
    // permutations are disabled except in 4/4 time (and with quintuplets / septuplets): the submenu then just says so
    var contextMenu = document.getElementById(
      permutationsAvailable() ? 'permutationContextMenu' : 'permutationDisabledContextMenu'
    );
    if (contextMenu) {
      positionMenuBesideItem(contextMenu, 'permutationAnchor');
      root.myGrooveUtils.showContextMenu(contextMenu);
    }
  };

  // the user has clicked on the grooves menu
  root.groovesAnchorClick = function (event) {
    var contextMenu = document.getElementById('grooveListWrapper');
    if (contextMenu) {
      positionMenuBesideItem(contextMenu, 'groovesAnchor');
      root.myGrooveUtils.showContextMenu(contextMenu);
    }
  };

  // the user has clicked on one of the hamburger menu's groups (Edit, Display, Share & Export):
  // open its submenu beside the panel, level with the item
  root.menuGroupClick = function (menuId, itemId) {
    var contextMenu = document.getElementById(menuId);
    if (contextMenu) {
      positionMenuBesideItem(contextMenu, itemId);
      root.myGrooveUtils.showContextMenu(contextMenu);
    }
  };

  // figure out if the metronome options menu should be selected and change the UI
  root.metronomeOptionsMenuSetSelectedState = function () {
    if (
      root.myGrooveUtils.getMetronomeSolo() ||
      root.myGrooveUtils.getMetronomeGapClick() ||
      root.myGrooveUtils.getMetronomeVolume() != 100 ||
      class_metronome_auto_speed_up_active ||
      class_metronome_count_in_active ||
      root.myGrooveUtils.getMetronomeOffsetClickStart() != '1'
    ) {
      // make menu look active
      addOrRemoveKeywordFromClassById('metronomeOptionsAnchor', 'selected', true);
    } else {
      // inactive
      addOrRemoveKeywordFromClassById('metronomeOptionsAnchor', 'selected', false);
    }
  };

  // the Options menu's Volume slider: the whole player, drums and click together (kept on this device)
  root.setPlayerVolume = function (percent) {
    var v = root.myGrooveUtils.setPlayerVolume(percent);
    var output = document.getElementById('playerVolumeOutput');
    if (output) output.textContent = v + '%';
  };
  // the gear menu shows the click sound kept from last time (Mike's count ticked or not)
  root.showClickSound = function () {
    addOrRemoveKeywordFromClassById(
      'metronomeOptionsContextMenuMikesCount',
      'menuChecked',
      getClickSound() === 'voice'
    );
  };
  // the slider shows the volume kept from last time
  root.showPlayerVolume = function () {
    var v = root.myGrooveUtils.getPlayerVolume();
    var slider = /** @type {HTMLInputElement|null} */ (
      document.getElementById('playerVolumeSlider')
    );
    var output = document.getElementById('playerVolumeOutput');
    if (slider) slider.value = String(v);
    if (output) output.textContent = v + '%';
  };

  // the Options menu's Click volume slider: the click louder or softer than the drums, at once
  root.setMetronomeVolume = function (percent) {
    root.myGrooveUtils.setMetronomeVolume(percent);
    var output = document.getElementById('metronomeVolumeOutput');
    if (output) output.textContent = root.myGrooveUtils.getMetronomeVolume() + '%';
    root.metronomeOptionsMenuSetSelectedState();
  };

  // Metronome only, Count in, Gap click and the Offset click choices: the menu (and the Offset click
  // submenu) stays up for a moment after one is chosen, so the check mark can be seen coming on (or going
  // off), then closes. (Their clicks stop at the item, so the page's close-on-click doesn't shut the menu
  // at once; another choice meanwhile restarts the wait.)
  var METRONOME_OPTIONS_CLOSE_DELAY_MS = 500;
  var class_metronome_options_close_timer = null;
  function closeMetronomeOptionsSoon() {
    window.clearTimeout(class_metronome_options_close_timer);
    class_metronome_options_close_timer = window.setTimeout(function () {
      var shown = /** @type {HTMLElement | false} */ (root.myGrooveUtils.visible_context_menu);
      if (shown && /^metronomeOptions/.test(shown.id)) root.myGrooveUtils.hideContextMenu(shown);
    }, METRONOME_OPTIONS_CLOSE_DELAY_MS);
  }

  // a metronome Options submenu (Offset click, Gap click): the options menu stays up and the submenu
  // opens beside it, level with the chosen item -- to its left, else to its right. If neither side has
  // room (a phone) it goes directly below, so the options menu is never covered up. Choosing the item
  // again while its submenu is up just closes the submenu.
  // On a computer (a mouse: hover) the submenus also open when the pointer rests on their item, and a
  // click on an item whose submenu is up leaves it up.
  function hoverOpensSubmenus() {
    return Boolean(
      window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches
    );
  }

  // the side of the options menu a submenu this wide opens on: 'left' if there's room, else 'right', else
  // 'below' (a phone held upright)
  function metronomeSubmenuSide(parentRect, childWidth) {
    if (parentRect.left >= childWidth + 4) return 'left';
    if (parentRect.right + childWidth + 4 <= document.documentElement.clientWidth) return 'right';
    return 'below';
  }

  // the submenu an options menu item opens: Gap click's, or Offset click's (its own for triplets)
  function metronomeSubmenuOf(itemId) {
    if (itemId === 'metronomeOptionsContextMenuGapClick')
      return document.getElementById('metronomeOptionsGapClickContextMenu');
    return document.getElementById(
      usingTriplets()
        ? 'metronomeOptionsOffsetClickForTripletsContextMenu'
        : 'metronomeOptionsOffsetClickContextMenu'
    );
  }

  // each item with a submenu gets an arrow pointing at the side its submenu opens on (Mike: the arrow shows
  // the way it opens), read by nav.css from data-opens; the main menu's submenus always open to its left
  function pointMetronomeSubmenuArrows(parentMenu) {
    var parentRect = parentMenu.getBoundingClientRect();
    parentMenu.querySelectorAll('.menuCascade').forEach(function (item) {
      var submenu = metronomeSubmenuOf(item.id);
      if (submenu && submenu.style.display !== 'block')
        item.setAttribute(
          'data-opens',
          metronomeSubmenuSide(parentRect, measureContextMenuWidth(submenu))
        );
    });
  }

  function openMetronomeOptionsSubmenu(contextMenu, anchorId) {
    if (!contextMenu) return;
    if (contextMenu.style.display === 'block') {
      if (!hoverOpensSubmenus()) {
        root.myGrooveUtils.hideCascadedContextMenu();
        return;
      }
      // keep it up: this click must not reach the page's close-the-menus click either
      document.onclick = null;
      window.setTimeout(function () {
        if (root.myGrooveUtils.visible_context_menu)
          document.onclick = root.myGrooveUtils.documentOnClickHanderCloseContextMenu;
      }, 100);
      return;
    }
    // the other submenu may be up: close it first, keeping the options menu
    if (root.myGrooveUtils.visible_context_menu_parent)
      root.myGrooveUtils.hideCascadedContextMenu();
    var anchorPoint = document.getElementById(anchorId);
    var parentMenu = document.getElementById('metronomeOptionsContextMenu');
    if (anchorPoint && parentMenu) {
      var parentRect = parentMenu.getBoundingClientRect();
      var childWidth = measureContextMenuWidth(contextMenu);
      var side = metronomeSubmenuSide(parentRect, childWidth);
      if (side === 'left') {
        contextMenu.style.left = parentRect.left - childWidth + 'px';
        contextMenu.style.top = anchorPoint.getBoundingClientRect().top + 'px';
      } else if (side === 'right') {
        contextMenu.style.left = parentRect.right + 'px';
        contextMenu.style.top = anchorPoint.getBoundingClientRect().top + 'px';
      } else {
        contextMenu.style.left = Math.max(4, parentRect.left) + 'px';
        contextMenu.style.top = parentRect.bottom + 'px';
      }
    }
    root.myGrooveUtils.showContextMenu(contextMenu, parentMenu);
  }

  // computers: resting the pointer on Gap click or Offset click opens its submenu (after a moment, so one
  // passing over doesn't); resting on another item closes it. Moving into the submenu keeps it up.
  var METRONOME_SUBMENU_HOVER_MS = 150;
  function setupMetronomeSubmenuHover() {
    var parent = document.getElementById('metronomeOptionsContextMenu');
    if (!parent) return;
    var timer = null;
    var submenuItems = {
      metronomeOptionsContextMenuGapClick: 'GapClick',
      metronomeOptionsContextMenuOffTheOne: 'OffTheOne',
    };
    // the pointer has rested on an item of the options menu
    function restedOn(item) {
      if (parent.style.display !== 'block') return;
      var option = submenuItems[item.id];
      if (option) root.metronomeOptionsMenuPopupClick(option);
      else if (root.myGrooveUtils.visible_context_menu_parent === parent)
        root.myGrooveUtils.hideCascadedContextMenu();
    }
    function onItemEnter(event) {
      if (!hoverOpensSubmenus()) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(restedOn, METRONOME_SUBMENU_HOVER_MS, event.currentTarget);
    }
    function onSubmenuEnter() {
      window.clearTimeout(timer);
    }
    parent.querySelectorAll('li').forEach(function (item) {
      item.addEventListener('mouseenter', onItemEnter);
    });
    [
      'metronomeOptionsGapClickContextMenu',
      'metronomeOptionsOffsetClickContextMenu',
      'metronomeOptionsOffsetClickForTripletsContextMenu',
    ].forEach(function (id) {
      var submenu = document.getElementById(id);
      if (submenu) submenu.addEventListener('mouseenter', onSubmenuEnter);
    });
  }

  // Gap click's submenu: 'off', or a pattern of bars of click + bars of silence ('1+1', '2+2', '3+1').
  // Turning it on turns the metronome on (1/4 notes) if it is off.
  root.metronomeOptionsMenuGapClickPopupClick = function (pattern) {
    closeMetronomeOptionsSoon();
    var on = pattern !== 'off';
    if (on) root.myGrooveUtils.setMetronomeGapClickPattern(pattern);
    root.myGrooveUtils.setMetronomeGapClick(on);
    document.querySelectorAll('.metronomeOptionsGapClickContextMenuItem').forEach(function (item) {
      addOrRemoveKeywordFromClass(
        item,
        'menuChecked',
        item.id ===
          'metronomeOptionsGapClickContextMenu' + (on ? pattern.replace('+', 'plus') : 'Off')
      );
    });
    addOrRemoveKeywordFromClassById('metronomeOptionsContextMenuGapClick', 'menuChecked', on);
    if (on && root.getMetronomeFrequency() === 0) root.setMetronomeFrequency(4);
    root.myGrooveUtils.midiNoteHasChanged(); // if playing need to refresh
    root.metronomeOptionsMenuSetSelectedState();
  };

  root.metronomeOptionsMenuPopupClick = function (option_type) {
    if (option_type === 'Solo' || option_type === 'CountIn' || option_type === 'MikesCount')
      closeMetronomeOptionsSoon();
    switch (option_type) {
      case 'Solo':
        var current = root.myGrooveUtils.getMetronomeSolo();
        if (!current) {
          root.myGrooveUtils.setMetronomeSolo(true);
          addOrRemoveKeywordFromClassById('metronomeOptionsContextMenuSolo', 'menuChecked', true);
          if (root.getMetronomeFrequency() === 0) root.setMetronomeFrequency(4);
        } else {
          root.myGrooveUtils.setMetronomeSolo(false);
          addOrRemoveKeywordFromClassById('metronomeOptionsContextMenuSolo', 'menuChecked', false);
        }
        root.myGrooveUtils.midiNoteHasChanged(); // if playing need to refresh
        break;

      case 'GapClick':
        // its submenu: Off, 1+1, 2+2, 3+1 (bars of click + bars of silence)
        openMetronomeOptionsSubmenu(
          metronomeSubmenuOf('metronomeOptionsContextMenuGapClick'),
          'metronomeOptionsContextMenuGapClick'
        );
        break;

      case 'SpeedUp':
        if (class_metronome_auto_speed_up_active) {
          // just turn it off if it is on, don't show the configurator
          class_metronome_auto_speed_up_active = false;
          addOrRemoveKeywordFromClassById(
            'metronomeOptionsContextMenuSpeedUp',
            'menuChecked',
            false
          );
        } else {
          class_metronome_auto_speed_up_active = true;
          root.restartAutoSpeedUp(); // turned on again: a new climb from the tempo now
          addOrRemoveKeywordFromClassById(
            'metronomeOptionsContextMenuSpeedUp',
            'menuChecked',
            true
          );
          root.show_MetronomeAutoSpeedupConfiguration();
        }
        break;

      case 'CountIn':
        if (class_metronome_count_in_active) {
          // just turn it off if it is on, don't show the configurator
          class_metronome_count_in_active = false;
          addOrRemoveKeywordFromClassById(
            'metronomeOptionsContextMenuCountIn',
            'menuChecked',
            false
          );
        } else {
          class_metronome_count_in_active = true;
          root.myGrooveUtils.prepareMikesCountForCountIn(); // the count-in is in Mike's voice
          addOrRemoveKeywordFromClassById(
            'metronomeOptionsContextMenuCountIn',
            'menuChecked',
            true
          );
        }
        break;

      case 'MikesCount':
        // Mike's voice on the beats in place of the click (kept on this device); the music is built again
        // once his numbers are ready, so the next pass counts in his voice
        var voice = getClickSound() !== 'voice';
        addOrRemoveKeywordFromClassById(
          'metronomeOptionsContextMenuMikesCount',
          'menuChecked',
          voice
        );
        setClickSound(voice ? 'voice' : 'click').then(function () {
          root.myGrooveUtils.midiNoteHasChanged();
        });
        break;

      case 'OffTheOne':
        // bring up the next menu to be clicked
        openMetronomeOptionsSubmenu(
          metronomeSubmenuOf('metronomeOptionsContextMenuOffTheOne'),
          'metronomeOptionsContextMenuOffTheOne'
        );
        break;

      default:
        console.log('bad case in metronomeOptionsMenuPopupClick()');
        break;
    }

    root.metronomeOptionsMenuSetSelectedState();
  };

  // notFromMenu: a reset by the editor, not a choice in the menu (no closing of whatever menu is open)
  root.metronomeOptionsMenuOffsetClickPopupClick = function (option_type, notFromMenu) {
    if (!notFromMenu) closeMetronomeOptionsSoon();
    root.myGrooveUtils.setMetronomeOffsetClickStart(option_type);

    // clear other and select
    var myElements = document.querySelectorAll('.metronomeOptionsOffsetClickContextMenuItem');
    for (var i = 0; i < myElements.length; i++) {
      var thisItem = myElements[i];
      // remove active status
      addOrRemoveKeywordFromClass(thisItem, 'menuChecked', false);
    }

    // turn on the new one selected
    addOrRemoveKeywordFromClassById(
      'metronomeOptionsOffsetClickContextMenuOnThe' + option_type,
      'menuChecked',
      true
    );

    if (option_type != '1') {
      // 1 is the default state
      // add a check to the menu
      addOrRemoveKeywordFromClassById('metronomeOptionsContextMenuOffTheOne', 'menuChecked', true);
    } else {
      addOrRemoveKeywordFromClassById('metronomeOptionsContextMenuOffTheOne', 'menuChecked', false);
    }

    root.myGrooveUtils.midiNoteHasChanged();
    root.metronomeOptionsMenuSetSelectedState();
  };

  root.resetMetronomeOptionsMenuOffsetClick = function () {
    // call with the default option
    root.metronomeOptionsMenuOffsetClickPopupClick('1', true);
  };

  function setupPermutationMenu() {
    if (permutationsAvailable()) {
      addOrRemoveKeywordFromClassById('permutationAnchor', 'enabled', true);
    } else {
      // permutations disabled except in 4/4 time (and not with quintuplets / septuplets)
      addOrRemoveKeywordFromClassById('permutationAnchor', 'enabled', false);
      root.permutationPopupClick('none'); // make sure permutation is off
    }
  }

  // dontRender: leave the sheet music (and the URL) to the caller, which is still setting things up
  root.permutationPopupClick = function (perm_type, dontRender) {
    if (class_permutation_type == perm_type) return;

    // remember the options of the mode being left, to bring them back if it is chosen again
    if (class_permutation_type != 'none')
      class_permutation_options_by_type[permutationOptionsMemoryKey()] =
        permutationOptionsCodeFromUI();
    class_permutation_type = perm_type;

    switch (perm_type) {
      case 'kick_16ths':
        showHideCSS_ClassVisibility('.kick-container', true, false); // hide it
        showHideCSS_ClassVisibility('.snare-container', true, true); // show it
        while (class_number_of_measures > 1) {
          root.closeMeasureButtonClick(2);
        }
        selectButton(document.getElementById('permutationAnchor'));
        document.getElementById('PermutationOptions').innerHTML = root.HTMLforPermutationOptions();
        document.getElementById('PermutationOptions').className += ' displayed';
        break;

      case 'snare_16ths':
        showHideCSS_ClassVisibility('.kick-container', true, true); // show it
        showHideCSS_ClassVisibility('.snare-container', true, false); // hide it
        while (class_number_of_measures > 1) {
          root.closeMeasureButtonClick(2);
        }
        selectButton(document.getElementById('permutationAnchor'));
        document.getElementById('PermutationOptions').innerHTML = root.HTMLforPermutationOptions();
        document.getElementById('PermutationOptions').className += ' displayed';
        break;

      case 'hhfoot_16ths': // stepped hats: the hi-hat foot lives on the kick row, whose kicks stay
        showHideCSS_ClassVisibility('.kick-container', true, true); // show it
        showHideCSS_ClassVisibility('.snare-container', true, true); // show it
        while (class_number_of_measures > 1) {
          root.closeMeasureButtonClick(2);
        }
        selectButton(document.getElementById('permutationAnchor'));
        document.getElementById('PermutationOptions').innerHTML = root.HTMLforPermutationOptions();
        document.getElementById('PermutationOptions').className += ' displayed';
        break;

      case 'none':
      /* falls through */
      default:
        showHideCSS_ClassVisibility('.kick-container', true, true); // show it
        showHideCSS_ClassVisibility('.snare-container', true, true); // show it
        class_permutation_type = 'none';

        unselectButton(document.getElementById('permutationAnchor'));
        document.getElementById('PermutationOptions').innerHTML = root.HTMLforPermutationOptions();
        addOrRemoveKeywordFromClassById('PermutationOptions', 'displayed', false);
        break;
    }
    applySteppedHatsGridLook();
    if (class_permutation_type != 'none')
      applyPermutationOptionsCode(
        class_permutation_type,
        class_permutation_options_by_type[permutationOptionsMemoryKey()]
      );

    if (!dontRender) updateSheetMusic();
  };

  // ---- the permutation options in links (&PermOpts=, see encodePermutationOptions) ----

  function checkboxById(id) {
    return /** @type {HTMLInputElement|null} */ (document.getElementById(id));
  }

  // the options as the checkboxes show them now
  function permutationOptionsStateFromUI() {
    return _view
      .permutationOptionTypes(class_permutation_type, usingTriplets())
      .map(function (type) {
        var checkbox = checkboxById(type.id);
        return {
          id: type.id,
          on: Boolean(checkbox && checkbox.checked),
          subs: type.SubOptions.map(function (_name, i) {
            var sub = checkboxById(type.subid + (i + 1));
            return Boolean(sub && sub.checked);
          }),
        };
      });
  }

  // the code for the ticked options, or '' while they are the menu's defaults
  function permutationOptionsCodeFromUI() {
    if (class_permutation_type == 'none') return '';
    var code = _perm.encodePermutationOptions(permutationOptionsStateFromUI());
    var defaults = _perm.encodePermutationOptions(
      _view.permutationOptionTypes(class_permutation_type, usingTriplets()).map(function (type) {
        return {
          id: type.id,
          on: type.defaultOn,
          subs: type.SubOptions.map(function () {
            return type.defaultOn;
          }),
        };
      })
    );
    return code === defaults ? '' : code;
  }

  // turn on the permutation mode a link asks for, with its options ('' = the defaults)
  function setPermutationFromGrooveData(permutation, optionsCode) {
    if (permutation != 'none' && !permutationsAvailable()) permutation = 'none';
    root.permutationPopupClick(permutation, true);
    if (permutation == 'none') return;

    // start from the defaults, then apply the link's options
    document.getElementById('PermutationOptions').innerHTML = root.HTMLforPermutationOptions();
    applyPermutationOptionsCode(permutation, optionsCode);
  }

  // tick the options a code gives ('' leaves the checkboxes as they are)
  function applyPermutationOptionsCode(permutation, optionsCode) {
    if (!optionsCode) return;
    var state = _perm.decodePermutationOptions(optionsCode);
    _view.permutationOptionTypes(permutation, usingTriplets()).forEach(function (type) {
      var option = state[type.id];
      var checkbox = checkboxById(type.id);
      if (checkbox && option) checkbox.checked = option.on;
      type.SubOptions.forEach(function (_name, i) {
        var sub = checkboxById(type.subid + (i + 1));
        if (sub && option) sub.checked = option.subs.includes(i + 1);
      });
    });
  }

  // "Edit Groove" in the Permutation Options panel: back to normal editing, every row showing.
  // Choosing the same permutation again brings its ticked options back (permutationPopupClick).
  // straight and triplet grids offer different options, so each keeps its own
  function permutationOptionsMemoryKey() {
    return class_permutation_type + (usingTriplets() ? ':triplets' : '');
  }

  root.permutationEditGroove = function () {
    root.permutationPopupClick('none');
  };

  root.muteInstrument = function (instrument, measure, muteElseUnmute) {
    // find unmuteHHButton1  or unmuteSnareButton2
    var buttonName = 'unmute' + instrument + 'Button' + measure;
    var button = document.getElementById(buttonName);
    if (muteElseUnmute) button.style.display = 'inline-block';
    else button.style.display = 'none';
    // the row's container gets rowMuted, which fades its notes (modern.css, "Muted rows")
    button.parentElement.classList.toggle('rowMuted', Boolean(muteElseUnmute));

    root.myGrooveUtils.midiNoteHasChanged();
  };

  // the rows muted now, as [instrument, measure] (a mute lives on its row's unmute icon, which a new grid redraws)
  function mutedRows() {
    var rows = [];
    document.querySelectorAll('[id^="unmute"]').forEach(function (button) {
      var which = /^unmute(.+)Button(\d+)$/.exec(button.id);
      var element = /** @type {HTMLElement} */ (button);
      if (which && element.style.display == 'inline-block') rows.push([which[1], Number(which[2])]);
    });
    return rows;
  }

  // a different groove (loaded, or a blank one from Templates) starts with no rows muted (a mute is kept through edits,
  // undo and a new subdivision, not into another groove)
  function unmuteAllRows() {
    mutedRows().forEach(function (row) {
      root.muteInstrument(row[0], row[1], false);
    });
  }

  // mute those rows again in the new grid; a removed measure's go, and the measures after it move up one
  var class_removed_measure = 0; // set by closeMeasureButtonClick for the grid it rebuilds
  function restoreMutes(rows) {
    rows.forEach(function (row) {
      var measure = row[1];
      if (class_removed_measure && measure == class_removed_measure) return;
      if (class_removed_measure && measure > class_removed_measure) measure--;
      if (
        measure <= class_number_of_measures &&
        document.getElementById('unmute' + row[0] + 'Button' + measure)
      )
        root.muteInstrument(row[0], measure, true);
    });
    class_removed_measure = 0;
  }

  function isInstrumentMuted(instrument, measure) {
    // find unmuteHHButton1  or unmuteSnareButton2
    var buttonName = 'unmute' + instrument + 'Button' + measure;
    var button = document.getElementById(buttonName);
    return Boolean(button) && button.style.display == 'inline-block';
  }

  root.helpMenuPopupClick = function (help_type) {
    var win;

    switch (help_type) {
      case 'help':
        win = window.open('./gscribe_help.html', '_blank');
        win.focus();
        break;

      case 'about':
        win = window.open('./gscribe_about.html', '_blank');
        win.focus();
        break;

      default:
        console.log('bad case in helpMenuPopupClick()');
        break;
    }
  };

  // context menu for labels
  root.noteLabelClick = function (event, instrument, measure) {
    /** @type {HTMLElement | false} */
    var contextMenu = false;

    // store this in a global, there can only ever be one context menu open at a time.
    // Yes, I agree this sucks
    class_measure_for_note_label_click = measure;

    var labelInfo = INSTRUMENTS_BY_LABEL[instrument];
    if (labelInfo) {
      contextMenu = document.getElementById(instrument + 'LabelContextMenu');
    } else {
      console.log('bad case in noteLabelClick: ' + instrument);
    }

    if (contextMenu) {
      if (!event) event = window.event;
      if (event.clientX || event.clientY) {
        contextMenu.style.top = event.clientY - 30 + 'px';
        contextMenu.style.left = event.clientX - 35 + 'px';
      }
      root.myGrooveUtils.showContextMenu(contextMenu);
    }

    return false;
  };

  // Keep a note's kick as it is and add or remove the hi-hat foot (splash) on it.
  function kickStateWithHHFoot(id, hhFootOn) {
    var cur_state = get_kick_state(id, 'ABC');
    var kick_is_on = cur_state == constant_ABC_KI_SandK || cur_state == constant_ABC_KI_Normal;
    if (hhFootOn) return kick_is_on ? 'kick_and_splash' : 'splash';
    return kick_is_on ? 'normal' : 'off';
  }

  // ---- Stepped Hats: the permutation replaces the hi-hat foot notes, so the grid hides them ----
  // They stay in the grid (and the link) for when the mode is turned off: the foot "x" is hidden by
  // #musicalInput.steppedHatsMode in modern.css, a foot-only note is painted as an empty circle, and
  // turning a kick on or off there keeps its hidden foot.
  function hidesHiHatFoot() {
    return class_permutation_type == 'hhfoot_16ths';
  }

  // Keep a note's hi-hat foot as it is and add or remove the kick on it.
  function kickStateWithKick(id, kickOn) {
    var cur_state = get_kick_state(id, 'ABC');
    var foot_is_on = cur_state == constant_ABC_KI_SandK || cur_state == constant_ABC_KI_Splash;
    if (kickOn) return foot_is_on ? 'kick_and_splash' : 'normal';
    return foot_is_on ? 'splash' : 'off';
  }

  // turn a kick on or off in Stepped Hats mode, keeping the hidden hi-hat foot (sounding only the kick)
  function setKickKeepingHiddenFoot(id, kickOn, make_sound) {
    set_kick_state(id, kickStateWithKick(id, kickOn), false);
    if (kickOn && make_sound) play_single_note_for_note_setting(constant_OUR_MIDI_KICK_NORMAL);
  }

  function kickIsOn(id) {
    var cur_state = get_kick_state(id, 'ABC');
    return cur_state == constant_ABC_KI_SandK || cur_state == constant_ABC_KI_Normal;
  }

  // show or hide the hi-hat foot notes (modern.css hides them in Stepped Hats mode)
  function applySteppedHatsGridLook() {
    var grid = document.getElementById('musicalInput');
    if (grid) grid.classList.toggle('steppedHatsMode', hidesHiHatFoot());
    // a permutation works on one measure: no add-measure button while one is on (modern.css)
    if (grid) grid.classList.toggle('permutationOn', class_permutation_type != 'none');
  }

  // the Stickings row menu's rudiments (Mike's request), repeating from the start of each measure
  var STICKING_PATTERNS = {
    doubles: ['right', 'right', 'left', 'left'], // R R L L
    paradiddles: ['right', 'left', 'right', 'right', 'left', 'right', 'left', 'left'], // R L R R  L R L L
  };

  // One place of a custom measure for a row menu's action (noteLabelPopupClick): as in any measure, but the
  // rules that go by the beat use the place's beat: "every other" counts within the beat, the hi-hat foot's
  // numbers are each beat's first place, and its &s the beat's middle place (in an even number of places).
  function customLabelAction(instrument, action, i, indexInMeasure, pattern, playSound) {
    if (instrument == 'kick' && hidesHiHatFoot() && (action == 'all_off' || action == 'all_on')) {
      setKickKeepingHiddenFoot(i, action == 'all_on', playSound);
      return;
    }
    var state;
    if (action == 'all_off') state = 'off';
    else if (instrument == 'stickings')
      state = customStickingState(action, customPlacesBefore(indexInMeasure, pattern));
    else
      state = customActionState(
        instrument + ' ' + action,
        i,
        indexInMeasure % CUSTOM_PLACES_PER_BEAT,
        pattern[Math.floor(indexInMeasure / CUSTOM_PLACES_PER_BEAT)]
      );
    if (state) INSTRUMENTS_BY_LABEL[instrument].set(i, state, playSound);
  }

  // a custom measure's places before this one (Alternate, Doubles and Paradiddles count them)
  function customPlacesBefore(indexInMeasure, pattern) {
    var count = 0;
    for (var j = 0; j < indexInMeasure; j++) if (customPlaceIsUsed(j, pattern)) count++;
    return count;
  }

  function customStickingState(action, nth) {
    return {
      all_right: 'right',
      all_left: 'left',
      alternate: nth % 2 === 0 ? 'right' : 'left',
      doubles: STICKING_PATTERNS.doubles[nth % 4],
      paradiddles: STICKING_PATTERNS.paradiddles[nth % 8],
      all_count: 'count',
    }[action];
  }

  // the state an action ('<row> <action>') gives a custom measure's place: inBeat, its place in its beat, of
  // beatPlaces; null leaves it as it is
  function customActionState(rowAction, i, inBeat, beatPlaces) {
    switch (rowAction) {
      case 'hh downbeats':
        return inBeat % 2 === 0 ? 'normal' : 'off';
      case 'hh upbeats':
        return inBeat % 2 === 0 ? 'off' : 'normal';
      case 'snare all_on':
        return 'accent';
      case 'snare all_on_normal':
        return 'normal';
      case 'snare all_on_ghost':
        return 'ghost';
      case 'kick hh_foot_nums_on':
        return kickStateWithHHFoot(i, inBeat === 0);
      case 'kick hh_foot_ands_on':
        return kickStateWithHHFoot(i, beatPlaces % 2 === 0 && inBeat === beatPlaces / 2);
      default:
        return / all_on$/.test(rowAction) ? 'normal' : null;
    }
  }

  // Where "Hi-Hat foot on the &s" goes in each count: its middle (1/16: the "&"); with an odd number of places a
  // count (triplets "1 & a", quintuplets "1 e & a ga", septuplets) the "&" nearest the middle (a half would match
  // no place, which took every foot note away); -1 when a count is one place (x/8 in 1/8 notes): no "&"
  function andPlaceInCount(notesPerCount) {
    if (notesPerCount % 2 === 0) return notesPerCount / 2;
    var best = -1;
    for (var k = 0; k < notesPerCount; k++) {
      var count = root.myGrooveUtils.figure_out_sticking_count_for_index(
        k,
        class_notes_per_measure,
        class_time_division,
        class_note_value_per_measure
      );
      if (count !== '&') continue;
      if (best < 0 || Math.abs(k - notesPerCount / 2) < Math.abs(best - notesPerCount / 2))
        best = k;
    }
    return best;
  }

  root.noteLabelPopupClick = function (instrument, action) {
    var labelInfo = INSTRUMENTS_BY_LABEL[instrument];
    if (!labelInfo) {
      console.log('bad case in noteLabelPopupClick');
      return false;
    }
    var setFunction = labelInfo.set;

    if (action == 'mute') {
      root.muteInstrument(instrument, class_measure_for_note_label_click, true);
      return false;
    }

    // start at the first note of the measure we want to effect.   Only fill in the
    // notes for that measure
    // the last boolean in the setFunction should only be true on the first call (plays a sound)
    var startIndex = class_notes_per_measure * (class_measure_for_note_label_click - 1);
    // a custom measure: only each beat's own places, "every other note" counted within the beat, and the
    // first place written plays the sound
    var customPattern = customPatternOf(class_measure_for_note_label_click - 1);
    var nth = -1; // the place's number among the measure's places
    for (var i = startIndex; i - startIndex < class_notes_per_measure; i++) {
      if (customPattern && !customPlaceIsUsed(i - startIndex, customPattern)) continue;
      nth++;
      if (customPattern) {
        customLabelAction(instrument, action, i, i - startIndex, customPattern, nth === 0);
        continue;
      }
      if (instrument == 'kick' && hidesHiHatFoot() && (action == 'all_off' || action == 'all_on')) {
        setKickKeepingHiddenFoot(i, action == 'all_on', i == startIndex);
      } else if (action == 'all_off') {
        setFunction(i, 'off', i == startIndex);
      } else if (instrument == 'stickings') {
        switch (action) {
          case 'all_right':
            set_sticking_state(i, 'right', i == startIndex);
            break;
          case 'all_left':
            set_sticking_state(i, 'left', i == startIndex);
            break;
          case 'alternate': // (counted from the measure's start, as a measure can have an odd number of places)
            set_sticking_state(i, (i - startIndex) % 2 === 0 ? 'right' : 'left', i == startIndex);
            break;
          case 'doubles':
            set_sticking_state(i, STICKING_PATTERNS.doubles[(i - startIndex) % 4], i == startIndex);
            break;
          case 'paradiddles':
            set_sticking_state(
              i,
              STICKING_PATTERNS.paradiddles[(i - startIndex) % 8],
              i == startIndex
            );
            break;
          case 'all_count':
            set_sticking_state(i, 'count', i == startIndex);
            break;
          default:
            console.log('Bad sticking case in noteLabelPopupClick');
            break;
        }
      } else if (instrument == 'hh' && action == 'downbeats') {
        set_hh_state(i, (i - startIndex) % 2 === 0 ? 'normal' : 'off', i == startIndex);
      } else if (instrument == 'hh' && action == 'upbeats') {
        set_hh_state(i, (i - startIndex) % 2 === 0 ? 'off' : 'normal', i == startIndex + 1);
      } else if (instrument == 'snare' && action == 'all_on') {
        set_snare_state(i, 'accent', i == startIndex);
      } else if (instrument == 'snare' && action == 'all_on_normal') {
        set_snare_state(i, 'normal', i == startIndex);
      } else if (instrument == 'snare' && action == 'all_on_ghost') {
        set_snare_state(i, 'ghost', i == startIndex);
      } else if (instrument == 'kick' && action == 'hh_foot_nums_on') {
        var num_notes_per_count = class_time_division / class_note_value_per_measure;
        set_kick_state(
          i,
          kickStateWithHHFoot(i, (i - startIndex) % num_notes_per_count === 0),
          i == startIndex
        );
      } else if (instrument == 'kick' && action == 'hh_foot_ands_on') {
        var notes_per_count = class_time_division / class_note_value_per_measure;
        var andPlace = andPlaceInCount(notes_per_count);
        if (andPlace < 0) continue; // a count of one place has no "&": the row stays as it is
        set_kick_state(
          i,
          kickStateWithHHFoot(i, (i - startIndex) % notes_per_count === andPlace),
          i == startIndex + andPlace
        );
      } else if (action == 'all_on') {
        setFunction(i, 'normal', i == startIndex);
      } else if (action == 'cancel') {
        continue; // do nothing.
      } else {
        console.log('Bad IF case in noteLabelPopupClick');
      }
    }

    class_measure_for_note_label_click = 0; // reset

    updateSheetMusic();

    return false;
  };

  // returns true on error!
  // returns false if working.  (this is because of the onContextMenu handler
  root.noteRightClick = function (event, type, id) {
    class_which_index_last_clicked = id;
    class_last_note_id = id;
    var contextMenu;

    if (INSTRUMENTS[type]) {
      contextMenu = document.getElementById(type + 'ContextMenu');
    } else {
      console.log('Bad case in handleNotePopup');
    }

    if (contextMenu) {
      if (!event) event = window.event;
      if (event.clientX || event.clientY) {
        contextMenu.style.top = event.clientY - 30 + 'px';
        contextMenu.style.left = event.clientX - 75 + 'px';
      }
      root.myGrooveUtils.showContextMenu(contextMenu);
    } else {
      return true; //error
    }

    return false;
  };

  // Phones and tablets: a tap turns a note on or off at once, as a click does on a computer. A second
  // tap on the same note within DOUBLE_TAP_MS takes the first one back and opens the note's menu of
  // sounds (a right-click on a computer). The grid's state is its painted styles, so the note is put back
  // by restoring the styles of its cell, and the undo step the first tap made is dropped. The first tap's
  // sound waits DOUBLE_TAP_MS, so a double tap makes none (Mike heard the snare accent on every one). A
  // computer's click on a snare or hi-hat waits too, so its double click sounds only the accent (Mike), but
  // only CLICK_SOUND_MS: the second click's press already drops the sound, before its release makes it a click.
  var DOUBLE_TAP_MS = 300;
  var CLICK_SOUND_MS = 200;
  var class_last_note_tap = null;

  function noteCellStyles(cell) {
    return [cell].concat(Array.from(cell.querySelectorAll('*'))).map(function (el) {
      return { el: el, css: el.style.cssText };
    });
  }

  // a finger's tap; a mouse click is a mouse click even on a laptop with a touch screen
  function isTouchTap(event) {
    return !(event && event.pointerType === 'mouse') && root.myGrooveUtils.is_touch_device();
  }

  // the rows a computer's double click makes an accent on
  function hasDoubleClickAccent(type) {
    return type === 'snare' || type === 'hh';
  }

  // true if this click or tap is the second of a double one on the same note: the first is taken back, then a
  // touch device opens the note's menu, and a computer's double click on the snare or hi-hat makes it an accent (Mike's
  // choice: one click a normal stroke, another off, a double click an accent)
  function handledAsDoubleTap(event, type, id) {
    var last = class_last_note_tap;
    class_last_note_tap = null;
    if (!last || last.type !== type || last.id !== id || Date.now() - last.time > DOUBLE_TAP_MS)
      return false;
    var touch = isTouchTap(event);
    if (!touch && !hasDoubleClickAccent(type)) return false;
    window.clearTimeout(last.soundTimer); // the first tap's sound never plays
    class_writing_place = last.place;
    last.styles.forEach(function (saved) {
      saved.el.style.cssText = saved.css;
    });
    if (class_undo_stack.length > 1 && class_undo_stack[class_undo_stack.length - 1] === last.url)
      class_undo_stack.pop();
    if (touch) {
      updateSheetMusic();
      root.noteRightClick(event, type, id);
    } else {
      INSTRUMENTS[type].set(id, 'accent', true);
      writingMovesPast(id);
      updateSheetMusic();
    }
    return true;
  }

  // a plain click or tap: turn the note on or off (a sticking steps R, L, both, K, count, off)
  function toggleNoteFromClick(type, id) {
    var info = INSTRUMENTS[type];
    if (type == 'sticking') {
      sticking_rotate_state(id);
    } else if (type == 'kick' && hidesHiHatFoot()) {
      setKickKeepingHiddenFoot(id, !kickIsOn(id), true);
      noteChanged(id, kickIsOn(id));
    } else if (info) {
      info.set(id, info.isOn(id) ? 'off' : info.onState, true);
      noteChanged(id, info.isOn(id));
    } else {
      console.log('Bad case in noteLeftClick: ' + type);
    }
    updateSheetMusic();
  }

  root.noteLeftClick = function (event, type, id) {
    class_last_note_id = id; // Ctrl+C copies this note's beat
    if (handledAsDoubleTap(event, type, id)) return;
    // remember the cell as it was, for a double tap
    var cell = event && event.currentTarget;
    var stylesBefore = cell && cell.querySelectorAll ? noteCellStyles(cell) : null;
    var placeBefore = class_writing_place;
    var clickedAt = Date.now();
    var touch = isTouchTap(event);
    var soundWaits = Boolean(stylesBefore) && (touch || hasDoubleClickAccent(type));
    var sounds = [];
    if (soundWaits) class_tap_sounds_held = sounds;
    try {
      toggleNoteFromClick(type, id);
    } finally {
      class_tap_sounds_held = null;
    }
    var soundTimer = null;
    if (soundWaits && sounds.length) {
      soundTimer = window.setTimeout(
        function () {
          sounds.forEach(play_single_note_for_note_setting);
        },
        // a click's wait counts the time drawing the music took
        touch ? DOUBLE_TAP_MS : Math.max(0, CLICK_SOUND_MS - (Date.now() - clickedAt))
      );
      if (!touch)
        cell.addEventListener('pointerdown', () => window.clearTimeout(soundTimer), { once: true });
    }
    if (stylesBefore)
      class_last_note_tap = {
        type: type,
        id: id,
        time: Date.now(),
        styles: stylesBefore,
        place: placeBefore,
        url: class_undo_stack[class_undo_stack.length - 1],
        soundTimer: soundTimer,
      };
  };

  root.notePopupClick = function (type, new_setting) {
    var id = class_which_index_last_clicked;

    if (INSTRUMENTS[type]) {
      INSTRUMENTS[type].set(id, new_setting, true);
      if (type !== 'sticking') noteChanged(id, new_setting !== 'off');
    } else {
      console.log('Bad case in contextMenuClick');
    }

    updateSheetMusic();
  };

  // called when we initially mouseOver a note.
  // We can use it to sense left or right mouse or ctrl events
  root.noteOnMouseEnter = function (event, instrument, id) {
    /** @type {string | false} */
    var action = false;

    if (event.ctrlKey) action = 'on';
    if (event.altKey) action = 'off';

    if (action) {
      var info = INSTRUMENTS[instrument];
      if (instrument == 'kick' && hidesHiHatFoot()) {
        setKickKeepingHiddenFoot(id, !event.altKey, true); // Alt turns off, Ctrl turns on
      } else if (info) {
        info.set(id, action == 'off' ? 'off' : info.onState, true);
      } else {
        console.log('Bad case in noteOnMouseEnter');
      }
      if (instrument !== 'sticking') noteChanged(id, action === 'on');
      updateSheetMusic(); // update music
    }

    return false;
  };

  // --- Permutation engine (extracted to permutations.js) ---------------------
  // Thin wrappers preserving the original in-file API: they inject the current
  // usingTriplets() flag and delegate to the pure module functions.
  function get_permutation_pre_ABC(section, showTitle) {
    return _perm.get_permutation_pre_ABC(section, showTitle);
  }
  function get_permutation_post_ABC(section, isLast) {
    return _perm.get_permutation_post_ABC(section, usingTriplets(), isLast);
  }
  function get_kick16th_permutation_array(section) {
    return _perm.get_kick16th_permutation_array(section, usingTriplets());
  }
  function get_kick16th_permutation_array_minus_some(section) {
    return _perm.get_kick16th_permutation_array_minus_some(section, usingTriplets());
  }
  // The kick row for permutation section `section`. The kick permutation steps the kick and keeps the
  // user's hi-hat foot notes; the stepped hats permutation steps the hi-hat foot and keeps their kicks.
  function permutationKickArray(section, userKickArray) {
    var simplify = Boolean(checkboxById('PermuationOptionsSkipSomeFirstNotes')?.checked);
    if (class_permutation_type == 'hhfoot_16ths')
      return _perm.merge_kick_arrays(
        _perm.get_stepped_hats_permutation_array(section, usingTriplets(), simplify),
        _perm.filter_kick_array_for_stepped_hats(userKickArray)
      );
    var kicks = simplify
      ? get_kick16th_permutation_array_minus_some(section)
      : get_kick16th_permutation_array(section);
    return _perm.merge_kick_arrays(kicks, _perm.filter_kick_array_for_permutation(userKickArray));
  }
  function get_snare_permutation_array(section) {
    return _perm.get_snare_permutation_array(section, usingTriplets());
  }
  function get_snare_accent_permutation_array(section) {
    // the ghost notes go no faster than an 1/8 triplet grid's own notes
    var ghostStep = Number(class_time_division) === 12 ? 4 : 2;
    return _perm.get_snare_accent_permutation_array(section, usingTriplets(), ghostStep);
  }
  function get_snare_accent_with_diddle_permutation_array(section) {
    return _perm.get_snare_accent_with_diddle_permutation_array(section, usingTriplets());
  }
  function get_numSectionsFor_permutation_array() {
    return _perm.get_numSectionsFor_permutation_array();
  }

  // 16th note permutation array expressed in 32nd notes
  // some kicks are excluded at the beginning of the measure to make the groupings
  // easier to play through continuously

  // 16th note permutation array expressed in 32nd notes
  // all kicks are included, including the ones that start the measure

  // 48th note triplet kick permutation

  // create a new instance of an array with all the values prefilled with false
  // the array size is 32nd notes for the current time signature
  // 4/4 would be 32 notes
  // 5/4 would be 40 notes
  // 2/4 would be 16 notes
  // 4/2 would be 32 notes
  function get_empty_note_array_in_32nds() {
    var notes_per_4_beats = fullGridDivision(); // 32, 48 for triplets, 20 / 28 for quintuplets / septuplets
    var num_notes =
      (class_num_beats_per_measure * notes_per_4_beats) / class_note_value_per_measure;

    return _grid.get_empty_note_array(num_notes);
  }

  // snare permutation

  // Snare permutation, with Accented permutation.   Snare hits every 16th note, accent moves

  // Snare permutation, with Accented and diddled permutation.   Accented notes are singles, non accents are diddled

  // use the Permutation options to figure out if we should display a particular section
  function shouldDisplayPermutationForSection(sectionNum) {
    var ret_val = false;

    switch (sectionNum) {
      case 0:
        if (
          document.getElementById('PermuationOptionsOstinato').checked &&
          (!document.getElementById('PermuationOptionsOstinato_sub1') ||
            document.getElementById('PermuationOptionsOstinato_sub1').checked)
        )
          ret_val = true;
        break;
      case 1:
        if (
          document.getElementById('PermuationOptionsSingles').checked &&
          document.getElementById('PermuationOptionsSingles_sub1').checked
        )
          ret_val = true;
        break;
      case 2:
        if (
          document.getElementById('PermuationOptionsSingles').checked &&
          document.getElementById('PermuationOptionsSingles_sub2').checked
        )
          ret_val = true;
        break;
      case 3:
        if (
          document.getElementById('PermuationOptionsSingles').checked &&
          document.getElementById('PermuationOptionsSingles_sub3').checked
        )
          ret_val = true;
        break;
      case 4:
        if (
          !usingTriplets() &&
          document.getElementById('PermuationOptionsSingles').checked &&
          document.getElementById('PermuationOptionsSingles_sub4').checked
        )
          ret_val = true;
        break;
      case 5:
        if (
          document.getElementById('PermuationOptionsDoubles').checked &&
          document.getElementById('PermuationOptionsDoubles_sub1').checked
        )
          ret_val = true;
        break;
      case 6:
        if (
          document.getElementById('PermuationOptionsDoubles').checked &&
          document.getElementById('PermuationOptionsDoubles_sub2').checked
        )
          ret_val = true;
        break;
      case 7:
        if (
          document.getElementById('PermuationOptionsDoubles').checked &&
          document.getElementById('PermuationOptionsDoubles_sub3').checked
        )
          ret_val = true;
        break;
      case 8:
        if (
          !usingTriplets() &&
          document.getElementById('PermuationOptionsDoubles').checked &&
          document.getElementById('PermuationOptionsDoubles_sub4').checked
        )
          ret_val = true;
        break;
      case 9:
        if (
          !usingTriplets() &&
          document.getElementById('PermuationOptionsUpsDowns').checked &&
          document.getElementById('PermuationOptionsUpsDowns_sub1').checked
        )
          ret_val = true;
        break;
      case 10:
        if (
          !usingTriplets() &&
          document.getElementById('PermuationOptionsUpsDowns').checked &&
          document.getElementById('PermuationOptionsUpsDowns_sub2').checked
        )
          ret_val = true;
        break;
      case 11:
        if (
          document.getElementById('PermuationOptionsTriples').checked &&
          (!document.getElementById('PermuationOptionsTriples_sub1') ||
            document.getElementById('PermuationOptionsTriples_sub1').checked)
        )
          ret_val = true;
        break;
      case 12:
        if (
          !usingTriplets() &&
          document.getElementById('PermuationOptionsTriples').checked &&
          document.getElementById('PermuationOptionsTriples_sub2').checked
        )
          ret_val = true;
        break;
      case 13:
        if (
          !usingTriplets() &&
          document.getElementById('PermuationOptionsTriples').checked &&
          document.getElementById('PermuationOptionsTriples_sub3').checked
        )
          ret_val = true;
        break;
      case 14:
        if (
          !usingTriplets() &&
          document.getElementById('PermuationOptionsTriples').checked &&
          document.getElementById('PermuationOptionsTriples_sub4').checked
        )
          ret_val = true;
        break;
      case 15:
        if (
          !usingTriplets() &&
          document.getElementById('PermuationOptionsQuads').checked &&
          (!document.getElementById('PermuationOptionsQuads_sub1') ||
            document.getElementById('PermuationOptionsQuads_sub1').checked)
        )
          ret_val = true;
        break;
      default:
        console.log('bad case in groove_writer.js:shouldDisplayPermutationForSection()');
        return false;
      //break;
    }

    return ret_val;
  }

  // use the permutation options to count the number of active permutation sections
  // what the full-screen count (js/countScreen.js) needs: the time signature, and the bars in one
  // pass of the groove (its measures, times the permutation sections), as hilight_note counts them
  root.countScreenState = function () {
    var sections = class_permutation_type != 'none' ? get_numberOfActivePermutationSections() : 1;
    return {
      beatsPerBar: class_num_beats_per_measure,
      noteValue: class_note_value_per_measure,
      barsInPass: Math.max(1, sections) * class_number_of_measures,
      inTriplets: usingTriplets(),
    };
  };
  // set by js/countScreen.js; called with each note the player plays
  root.countScreenNotePlaying = null;
  root.openCountScreen = function () {}; // until js/countScreen.js is set up

  function get_numberOfActivePermutationSections() {
    var max_num = get_numSectionsFor_permutation_array();
    var total_on = 0;

    for (var i = 0; i < max_num; i++) {
      if (shouldDisplayPermutationForSection(i)) total_on++;
    }

    return total_on;
  }

  // query the clickable UI and generate a 32 element array representing the notes of one measure
  // note: the ui may have fewer notes, but we scale them to fit into the 32 elements proportionally
  // If using triplets returns 48 notes.   Otherwise always 32.
  //
  // (note: Only one measure, not all the notes on the page if multiple measures are present)
  // Return value is the number of notes.
  // Read one measure of the clickable grid into the passed-in arrays. Thin
  // wrapper: threads GrooveWriter's layout + row-visibility state into the
  // extracted gridState reader.
  function get32NoteArrayFromClickableUI(
    Sticking_Array,
    HH_Array,
    Snare_Array,
    Kick_Array,
    Toms_Array,
    startIndexForClickableUI
  ) {
    return _grid.get32NoteArrayFromClickableUI(
      Sticking_Array,
      HH_Array,
      Snare_Array,
      Kick_Array,
      Toms_Array,
      startIndexForClickableUI,
      {
        notesPerMeasure: class_notes_per_measure,
        numBeatsPerMeasure: class_num_beats_per_measure,
        noteValuePerMeasure: class_note_value_per_measure,
        stickingsVisible: isStickingsVisible(),
        tomsVisible: isTomsVisible(),
      }
    );
  }

  // each of the instruments can be muted.   Check the UI and zero out the array if the instrument is marked as muted
  // for a particular measure
  function muteArrayFromClickableUI(
    Sticking_Array,
    HH_Array,
    Snare_Array,
    Kick_Array,
    Toms_Array,
    measureIndex
  ) {
    return _grid.muteArrayFromClickableUI(
      Sticking_Array,
      HH_Array,
      Snare_Array,
      Kick_Array,
      Toms_Array,
      measureIndex,
      isInstrumentMuted
    );
  }

  // write one pass of the groove (every measure, or every permutation section) into midiTrack
  function writeMidiPassFromClickableUI(midiTrack, MIDI_type) {
    var Sticking_Array = get_empty_note_array_in_32nds();
    var HH_Array = get_empty_note_array_in_32nds();
    var Snare_Array = get_empty_note_array_in_32nds();
    var Kick_Array = get_empty_note_array_in_32nds();
    var Toms_Array = [
      get_empty_note_array_in_32nds(),
      get_empty_note_array_in_32nds(),
      get_empty_note_array_in_32nds(),
      get_empty_note_array_in_32nds(),
    ];

    var i,
      new_snare_array,
      num_notes_for_swing = 16;

    var metronomeFrequency = root.getMetronomeFrequency();

    // just the first measure
    var num_notes = get32NoteArrayFromClickableUI(
      Sticking_Array,
      HH_Array,
      Snare_Array,
      Kick_Array,
      Toms_Array,
      0
    );
    muteArrayFromClickableUI(Sticking_Array, HH_Array, Snare_Array, Kick_Array, Toms_Array, 0);

    var swing_percentage = root.myGrooveUtils.getSwing() / 100;

    // all of the permutations use just the first measure
    switch (class_permutation_type) {
      case 'kick_16ths':
      case 'hhfoot_16ths': // stepped hats
        var numSections = get_numSectionsFor_permutation_array();

        // compute sections with different kick (or hi-hat foot) patterns
        for (i = 0; i < numSections; i++) {
          if (shouldDisplayPermutationForSection(i)) {
            var new_kick_array = permutationKickArray(i, Kick_Array);

            root.myGrooveUtils.MIDI_from_HH_Snare_Kick_Arrays(
              midiTrack,
              HH_Array,
              Snare_Array,
              new_kick_array,
              Toms_Array,
              MIDI_type,
              metronomeFrequency,
              num_notes,
              num_notes_for_swing,
              swing_percentage,
              class_num_beats_per_measure,
              class_note_value_per_measure
            );
          }
        }
        break;

      case 'snare_16ths': // use the hh & snare from the user
        numSections = get_numSectionsFor_permutation_array();

        //compute sections with different snare patterns
        for (i = 0; i < numSections; i++) {
          if (shouldDisplayPermutationForSection(i)) {
            if (
              document.getElementById('PermuationOptionsAccentGridDiddled') &&
              document.getElementById('PermuationOptionsAccentGridDiddled').checked
            )
              new_snare_array = get_snare_accent_with_diddle_permutation_array(i);
            else if (
              document.getElementById('PermuationOptionsAccentGrid') &&
              document.getElementById('PermuationOptionsAccentGrid').checked
            )
              new_snare_array = get_snare_accent_permutation_array(i);
            else new_snare_array = get_snare_permutation_array(i);

            root.myGrooveUtils.MIDI_from_HH_Snare_Kick_Arrays(
              midiTrack,
              HH_Array,
              new_snare_array,
              Kick_Array,
              Toms_Array,
              MIDI_type,
              metronomeFrequency,
              num_notes,
              num_notes_for_swing,
              swing_percentage,
              class_num_beats_per_measure,
              class_note_value_per_measure
            );
          }
        }
        break;

      case 'none':
      /* falls through */
      default: {
        // every measure's notes (the first is read above)
        var measures = [{ HH: HH_Array, Snare: Snare_Array, Kick: Kick_Array, Toms: Toms_Array }];
        for (i = 1; i < class_number_of_measures; i++) {
          var measure = {
            Sticking: get_empty_note_array_in_32nds(),
            HH: get_empty_note_array_in_32nds(),
            Snare: get_empty_note_array_in_32nds(),
            Kick: get_empty_note_array_in_32nds(),
            Toms: [
              get_empty_note_array_in_32nds(),
              get_empty_note_array_in_32nds(),
              get_empty_note_array_in_32nds(),
              get_empty_note_array_in_32nds(),
            ],
          };
          get32NoteArrayFromClickableUI(
            measure.Sticking,
            measure.HH,
            measure.Snare,
            measure.Kick,
            measure.Toms,
            class_notes_per_measure * i
          );
          muteArrayFromClickableUI(
            measure.Sticking,
            measure.HH,
            measure.Snare,
            measure.Kick,
            measure.Toms,
            i
          );
          measures.push(measure);
        }

        // swing the 16th notes, or the 8th notes in a 1/16 groove that has no 16th notes
        // (notesAreAllEighths in midiFile.js)
        var swingEighths = class_time_division < 16;
        if (!swingEighths && swing_percentage > 0) {
          var allNotes = [];
          measures.forEach(function (m) {
            allNotes.push(m.HH, m.Snare, m.Kick);
            allNotes.push.apply(allNotes, m.Toms);
          });
          swingEighths = notesAreAllEighths(
            allNotes,
            num_notes,
            class_num_beats_per_measure,
            class_note_value_per_measure
          );
        }
        num_notes_for_swing =
          ((swingEighths ? 8 : 16) * class_num_beats_per_measure) / class_note_value_per_measure;

        measures.forEach(function (m, measureIndex) {
          root.myGrooveUtils.MIDI_from_HH_Snare_Kick_Arrays(
            midiTrack,
            m.HH,
            m.Snare,
            m.Kick,
            m.Toms,
            MIDI_type,
            metronomeFrequency,
            num_notes,
            num_notes_for_swing,
            swing_percentage,
            class_num_beats_per_measure,
            class_note_value_per_measure,
            usingCustomMeasure() ? customPatternOf(measureIndex) : undefined
          );
        });
        break;
      }
    }
  }

  function createMidiUrlFromClickableUI(MIDI_type) {
    var midiFile = new Midi.File();
    var midiTrack = new Midi.Track();
    midiFile.addTrack(midiTrack);

    midiTrack.setTempo(root.myGrooveUtils.getTempo());
    midiTrack.setInstrument(0, 0x13);

    writeMidiPassFromClickableUI(midiTrack, MIDI_type);
    // Gap Click: more passes in the same file until it holds whole click / silence cycles (e.g. four of a
    // 1-bar groove with 3+1), so it loops without being rebuilt
    var passes = root.myGrooveUtils.metronomeGapClickPasses(midiTrack.gsBarCount);
    for (var pass = 2; pass <= passes; pass++) writeMidiPassFromClickableUI(midiTrack, MIDI_type);
    root.myGrooveUtils.endMidiTrack(midiTrack);

    var midi_url = 'data:audio/midi;base64,' + btoa(midiFile.toBytes());
    root.myGrooveUtils.noteMidiFileBuilt(midi_url, passes);

    return midi_url;
  }

  // the downloaded file's name: the title, or "notation" without one (as the SVG and PNG downloads)
  function downloadFileName(extension, ending = '') {
    var field = /** @type {HTMLInputElement|null} */ (document.getElementById('tuneTitle'));
    var title = field ? field.value.trim() : '';
    return (title || 'notation').replace(/[\\/:*?"<>|]/g, '') + ending + '.' + extension;
  }

  root.MIDISaveAs = function () {
    var midi_url = createMidiUrlFromClickableUI('general_MIDI');

    // saved with a name, as the pictures are (opening the data address saved a file named "download")
    var link = document.createElement('a');
    link.href = midi_url;
    link.download = downloadFileName('mid');
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  // creates a grooveData class from the clickable UI elements of the page
  //
  root.grooveDataFromClickableUI = function () {
    var myGrooveData = new root.myGrooveUtils.grooveDataNew();

    myGrooveData.notesPerMeasure = class_notes_per_measure;
    myGrooveData.timeDivision = class_time_division;
    myGrooveData.numberOfMeasures = class_number_of_measures;
    myGrooveData.numBeats = class_num_beats_per_measure;
    myGrooveData.noteValue = class_note_value_per_measure;
    myGrooveData.showStickings = isStickingsVisible();
    myGrooveData.showToms = isTomsVisible();
    myGrooveData.title = document.getElementById('tuneTitle').value;
    myGrooveData.author = document.getElementById('tuneAuthor').value;
    myGrooveData.comments = document.getElementById('tuneComments').value;
    myGrooveData.exerciseNumber = exerciseNumberFromField();
    myGrooveData.showLegend = document.getElementById('showLegend').checked;
    myGrooveData.swingPercent = root.myGrooveUtils.getSwing();
    myGrooveData.tempo = root.myGrooveUtils.getTempo();
    myGrooveData.metronomeFrequency = root.getMetronomeFrequency();
    myGrooveData.drumKit = getDrumKit();
    myGrooveData.permutation = class_permutation_type;
    myGrooveData.permutationOptions = permutationOptionsCodeFromUI();
    myGrooveData.customBeats = class_custom_beats
      ? class_custom_beats.map(function (pattern) {
          return pattern.slice();
        })
      : null;
    myGrooveData.customBeatsSame = class_custom_same;
    myGrooveData.kickStemsUp = true;

    // (the loop that used to wrap this reused its counter below, so it only ever ran once)
    if (class_number_of_measures > 0) {
      var i;
      var total_notes = class_notes_per_measure * class_number_of_measures;
      myGrooveData.sticking_array = [];
      myGrooveData.hh_array = [];
      myGrooveData.snare_array = [];
      myGrooveData.kick_array = [];
      myGrooveData.toms_array = [[], [], [], []];

      // query the clickable UI and generate a arrays representing the notes of all measures
      // (stickings / toms visibility was read once above: re-reading it per note searched every
      // measure's rows each time, which made a click on a 16-measure groove take a quarter second)
      for (i = 0; i < total_notes; i++) {
        // only grab the stickings if they are visible
        if (myGrooveData.showStickings)
          myGrooveData.sticking_array.push(get_sticking_state(i, 'ABC'));

        myGrooveData.hh_array.push(get_hh_state(i, 'ABC'));
        myGrooveData.snare_array.push(get_snare_state(i, 'ABC'));
        myGrooveData.kick_array.push(get_kick_state(i, 'ABC'));

        if (myGrooveData.showToms) {
          myGrooveData.toms_array[0].push(get_tom_state(i, 1, 'ABC'));
          myGrooveData.toms_array[3].push(get_tom_state(i, 4, 'ABC'));
        } else {
          myGrooveData.toms_array[0].push(false);
          myGrooveData.toms_array[3].push(false);
        }
      }
    }

    return myGrooveData;
  };

  // called by the HTML when changes happen to forms that require the ABC to update
  root.refresh_ABC = function () {
    updateSheetMusic();
  };

  // Want to create something like this:
  //
  // {{GrooveTab
  // |HasTempo=90
  // |HasSwingPercent=0
  // |HasDivision=16
  // |HasMeasures=2
  // |HasNotesPerMeasure=32
  // |HasTimeSignature=4/4
  // |HasHiHatTab=x---o---+---x---x---o---+---x---x---o---+---x---x---o---+---x---
  // |HasSnareAccentTab=--------O-------------------O-----------O---------------O-------
  // |HasSnareOtherTab=--------------g-------------------g-----------g-----------------
  // |HasKickTab=o---------------o---o---------------o-----------o---o---------o-
  // |HasFootOtherTab=----------------------------------------------------------------
  // |HasTom1Tab=--------------------------------------------------------o-------
  // |HasTom4Tab=----------------o---------------------------------------o-------
  // |HasEditData=?GDB_Author=1&TimeSig=4/4&Div=32&Tempo=80&Measures=2&H=|--x-----x---x-------------------|--x-----x---x-------------------|&S=|----g-----g-------------ooo-o-o-|----g-----g-----------------gggg|&K=|o-----x-------o-o---------------|o-----x-------o-o---------------|&T1=|--------------------------------|------------------------x-------|&T4=|----------------x---------------|------------------------x-------|
  // }}
  //
  root.updateGrooveDBSource = function () {
    if (
      !document.getElementById('GrooveDB_source') ||
      document.getElementById('GrooveDB_source').style.display == 'none'
    )
      return; // nothing to update

    var myGrooveData = root.grooveDataFromClickableUI();

    var notesPerMeasureInTab = root.myGrooveUtils.calc_notes_per_measure(
      fullGridDivision(),
      class_num_beats_per_measure,
      class_note_value_per_measure
    );
    var maxNotesInTab = myGrooveData.numberOfMeasures * notesPerMeasureInTab;

    // scale up all the arrays to 48 or 32 notes so that they look normalized

    myGrooveData.hh_array = root.myGrooveUtils.scaleNoteArrayToFullSize(
      myGrooveData.hh_array,
      myGrooveData.numberOfMeasures,
      myGrooveData.notesPerMeasure,
      myGrooveData.numBeats,
      myGrooveData.noteValue
    );
    myGrooveData.snare_array = root.myGrooveUtils.scaleNoteArrayToFullSize(
      myGrooveData.snare_array,
      myGrooveData.numberOfMeasures,
      myGrooveData.notesPerMeasure,
      myGrooveData.numBeats,
      myGrooveData.noteValue
    );
    myGrooveData.kick_array = root.myGrooveUtils.scaleNoteArrayToFullSize(
      myGrooveData.kick_array,
      myGrooveData.numberOfMeasures,
      myGrooveData.notesPerMeasure,
      myGrooveData.numBeats,
      myGrooveData.noteValue
    );
    myGrooveData.toms_array[0] = root.myGrooveUtils.scaleNoteArrayToFullSize(
      myGrooveData.toms_array[0],
      myGrooveData.numberOfMeasures,
      myGrooveData.notesPerMeasure,
      myGrooveData.numBeats,
      myGrooveData.noteValue
    );
    myGrooveData.toms_array[3] = root.myGrooveUtils.scaleNoteArrayToFullSize(
      myGrooveData.toms_array[3],
      myGrooveData.numberOfMeasures,
      myGrooveData.notesPerMeasure,
      myGrooveData.numBeats,
      myGrooveData.noteValue
    );

    var DBString = '{{GrooveTab';

    DBString += '\n|HasTempo=' + myGrooveData.tempo;
    DBString += '\n|HasSwingPercent=' + myGrooveData.swingPercent;
    DBString += '\n|HasDivision=' + myGrooveData.notesPerMeasure;
    DBString += '\n|HasMeasures=' + myGrooveData.numberOfMeasures;
    DBString += '\n|HasNotesPerMeasure=' + notesPerMeasureInTab;
    DBString += '\n|HasTimeSignature=' + myGrooveData.numBeats + '/' + myGrooveData.noteValue;
    DBString +=
      '\n|HasHiHatTab=' +
      root.myGrooveUtils.tabLineFromAbcNoteArray(
        'H',
        myGrooveData.hh_array,
        true,
        true,
        maxNotesInTab,
        0
      );
    DBString +=
      '\n|HasSnareAccentTab=' +
      root.myGrooveUtils.tabLineFromAbcNoteArray(
        'S',
        myGrooveData.snare_array,
        true,
        false,
        maxNotesInTab,
        0
      );
    DBString +=
      '\n|HasSnareOtherTab=' +
      root.myGrooveUtils.tabLineFromAbcNoteArray(
        'S',
        myGrooveData.snare_array,
        false,
        true,
        maxNotesInTab,
        0
      );
    DBString +=
      '\n|HasKickTab=' +
      root.myGrooveUtils.tabLineFromAbcNoteArray(
        'K',
        myGrooveData.kick_array,
        true,
        false,
        maxNotesInTab,
        0
      );
    DBString +=
      '\n|HasFootOtherTab=' +
      root.myGrooveUtils.tabLineFromAbcNoteArray(
        'K',
        myGrooveData.kick_array,
        false,
        true,
        maxNotesInTab,
        0
      );
    DBString +=
      '\n|HasTom1Tab=' +
      root.myGrooveUtils.tabLineFromAbcNoteArray(
        'T1',
        myGrooveData.toms_array[0],
        false,
        true,
        maxNotesInTab,
        0
      );
    DBString +=
      '\n|HasTom4Tab=' +
      root.myGrooveUtils.tabLineFromAbcNoteArray(
        'T4',
        myGrooveData.toms_array[3],
        false,
        true,
        maxNotesInTab,
        0
      );
    DBString += '\n|HasEditData=' + class_undo_stack[class_undo_stack.length - 1];

    DBString += '\n}}';

    document.getElementById('GrooveDB_source').value = DBString;
  };

  root.undoCommand = function () {
    class_top_is_settings_change = false; // (a tempo change after Undo is a step of its own)
    if (class_undo_stack.length > 1) {
      var undoURL = class_undo_stack.pop();
      root.AddItemToUndoOrRedoStack(undoURL, class_redo_stack); // add to redo stack
      // the one we want to load is behind the head, since all changes go on the undo stack immediately
      // no need to pop, since it would just get added right back on anyways
      undoURL = class_undo_stack[class_undo_stack.length - 1];
      class_writing_place = class_writing_place_by_url[undoURL] || class_writing_place;
      set_Default_notes(undoURL, true, class_note_memory_by_url[undoURL]);
    }
  };

  root.redoCommand = function () {
    class_top_is_settings_change = false;
    if (class_redo_stack.length > 0) {
      var redoURL = class_redo_stack.pop();
      root.AddItemToUndoOrRedoStack(redoURL, class_undo_stack); // add to undo stack
      class_writing_place = class_writing_place_by_url[redoURL] || class_writing_place;
      set_Default_notes(redoURL, true, class_note_memory_by_url[redoURL]);
    }
  };

  // push the new URL on the undo or redo stack
  // keep the stacks at a managable size
  root.AddItemToUndoOrRedoStack = function (newURL, ourStack, noClear) {
    if (!ourStack) return false;

    if (newURL == class_undo_stack[class_undo_stack.length - 1]) {
      return false; // no change, so don't push
    }

    ourStack.push(newURL);
    while (ourStack.length > constant_undo_stack_max_size) ourStack.shift();

    return true;
  };

  // keep the note memory each undo / redo step had; forget the ones no longer on either stack
  function rememberNoteMemoryForUrl(urlFragment) {
    class_note_memory_by_url[urlFragment] = class_note_memory;
    class_writing_place_by_url[urlFragment] = class_writing_place;
    var keys = Object.keys(class_note_memory_by_url);
    if (keys.length <= 3 * constant_undo_stack_max_size) return;
    var kept = {};
    var keptPlaces = {};
    class_undo_stack.concat(class_redo_stack, [urlFragment]).forEach(function (url) {
      if (!(url in class_note_memory_by_url)) return;
      kept[url] = class_note_memory_by_url[url];
      keptPlaces[url] = class_writing_place_by_url[url];
    });
    class_note_memory_by_url = kept;
    class_writing_place_by_url = keptPlaces;
  }

  // A run of tempo and click changes in a row (a tempo slider dragged, Auto Speed Up's climb, the full-screen count
  // turning the click on and off) is one undo step, so they don't push real edits out of the history; one that ends
  // where it began is none.
  var class_top_is_settings_change = false; // the newest undo step only changed the tempo or the click
  function withoutSettings(urlFragment) {
    return urlFragment
      .replace(/^\?/, '')
      .split('&')
      .filter(function (part) {
        return !/^(Tempo|MetronomeFreq)=/.test(part);
      })
      .join('&');
  }

  root.AddFullURLToUndoStack = function (fullURL) {
    var urlFragment;

    var searchData = fullURL.indexOf('?');

    // (view or edit mode is how the groove is shown, not an edit: it is left out of the undo history, which
    // got stuck when Undo brought back a step without it)
    urlFragment = fullURL.slice(searchData).replace('Mode=view&', '');
    rememberNoteMemoryForUrl(urlFragment);

    var top = class_undo_stack[class_undo_stack.length - 1];
    var settingsOnly =
      top !== undefined &&
      top !== urlFragment &&
      withoutSettings(top) === withoutSettings(urlFragment);
    if (settingsOnly && class_top_is_settings_change) {
      class_undo_stack[class_undo_stack.length - 1] = urlFragment; // the same step, with the latest settings
      if (class_undo_stack[class_undo_stack.length - 2] === urlFragment) {
        class_undo_stack.pop(); // back where the step began: no step
        class_top_is_settings_change = false;
      }
      return;
    }

    // clear redo array whenever we add a new valid element to the stack
    // when we undo, we end up with a null push that returns false here
    if (root.AddItemToUndoOrRedoStack(urlFragment, class_undo_stack)) {
      class_redo_stack = [];
      class_top_is_settings_change = settingsOnly;
    }
  };

  // update the current URL so that reloads and history traversal and link shares and bookmarks work correctly
  var class_loading_groove = false; // set_Default_notes is putting a groove in: the link is written once, at its end

  root.updateCurrentURL = function () {
    if (class_loading_groove) return;
    var newURL = get_FullURLForPage();
    var newTitle = '';

    root.AddFullURLToUndoStack(newURL);

    var title = document.getElementById('tuneTitle').value.trim();
    if (title !== '') newTitle = title;

    var author = document.getElementById('tuneAuthor').value.trim();
    if (author !== '') {
      if (title) newTitle += ' by ' + author;
      else newTitle = 'Groove by ' + author;
    }

    if (!newTitle) newTitle = class_app_title;

    document.title = newTitle;
    try {
      window.history.replaceState(null, newTitle, newURL);
    } catch (err) {
      console.debug('history.replaceState not available', err);
    }

    if (root.myGrooveUtils.debugMode) {
      // put the search data on the bottom of the page to make it easy to cut & paste
      var searchDataEle = document.getElementById('URLSearchData');
      if (searchDataEle) {
        var searchIndex = newURL.indexOf('?');
        var searchURL = newURL.substring(searchIndex).replace('Debug=1&', '');
        searchDataEle.innerHTML = '<p style="margin-left: 10px;"><b>' + searchURL + '</b><p>';
      }
    }
  };

  // the exercise number box (Groove Setup), as the sheet music and links take it: digits, up to three
  function exerciseNumberFromField() {
    var field = document.getElementById('tuneExercise');
    return field ? cleanExerciseNumber(/** @type {HTMLInputElement} */ (field).value) : '';
  }

  function generate_ABC(renderWidth) {
    var Sticking_Array = get_empty_note_array_in_32nds();
    var HH_Array = get_empty_note_array_in_32nds();
    var Snare_Array = get_empty_note_array_in_32nds();
    var Kick_Array = get_empty_note_array_in_32nds();
    var Toms_Array = [
      get_empty_note_array_in_32nds(),
      get_empty_note_array_in_32nds(),
      get_empty_note_array_in_32nds(),
      get_empty_note_array_in_32nds(),
    ];
    var numSections;
    var i, new_snare_array, post_abc, flags;
    var num_notes = get32NoteArrayFromClickableUI(
      Sticking_Array,
      HH_Array,
      Snare_Array,
      Kick_Array,
      Toms_Array,
      0
    );

    // abc header boilerplate
    var tuneTitle = document.getElementById('tuneTitle').value;
    var tuneAuthor = document.getElementById('tuneAuthor').value;
    var tuneComments = document.getElementById('tuneComments').value;
    var exerciseNumber = exerciseNumberFromField();
    var showLegend = document.getElementById('showLegend').checked;
    root.myGrooveUtils.isLegendVisable = showLegend;

    var fullABC = '';

    switch (class_permutation_type) {
      case 'kick_16ths': // use the hh & snare from the user
      case 'hhfoot_16ths': // stepped hats: the same, stepping the hi-hat foot instead of the kick
        numSections = get_numSectionsFor_permutation_array();

        fullABC = root.myGrooveUtils.get_top_ABC_BoilerPlate(
          true, // (a permutation)
          tuneTitle,
          tuneAuthor,
          tuneComments,
          showLegend,
          usingTriplets(),
          false,
          class_num_beats_per_measure,
          class_note_value_per_measure,
          renderWidth,
          exerciseNumber
        );
        root.myGrooveUtils.note_mapping_array = [];

        // compute sections with different kick (or hi-hat foot) patterns
        for (i = 0; i < numSections; i++) {
          if (shouldDisplayPermutationForSection(i)) {
            var new_kick_array = permutationKickArray(i, Kick_Array);

            flags = _perm.get_permutation_display_flags(i, shouldDisplayPermutationForSection);
            post_abc = get_permutation_post_ABC(i, flags.isLast);

            fullABC += get_permutation_pre_ABC(i, flags.showTitle);
            fullABC += root.myGrooveUtils.create_ABC_from_snare_HH_kick_arrays(
              Sticking_Array,
              HH_Array,
              Snare_Array,
              new_kick_array,
              Toms_Array,
              post_abc,
              num_notes,
              class_time_division,
              num_notes,
              true,
              class_num_beats_per_measure,
              class_note_value_per_measure
            );
            root.myGrooveUtils.note_mapping_array = root.myGrooveUtils.note_mapping_array.concat(
              root.myGrooveUtils.create_note_mapping_array_for_highlighting(
                HH_Array,
                Snare_Array,
                new_kick_array,
                Toms_Array,
                num_notes
              )
            );
          }
        }
        break;

      case 'snare_16ths': // use the hh & kick from the user
        numSections = get_numSectionsFor_permutation_array();

        fullABC = root.myGrooveUtils.get_top_ABC_BoilerPlate(
          true, // (a permutation)
          tuneTitle,
          tuneAuthor,
          tuneComments,
          showLegend,
          usingTriplets(),
          false,
          class_num_beats_per_measure,
          class_note_value_per_measure,
          renderWidth,
          exerciseNumber
        );
        root.myGrooveUtils.note_mapping_array = [];

        //compute 16 sections with different snare patterns
        for (i = 0; i < numSections; i++) {
          if (shouldDisplayPermutationForSection(i)) {
            if (
              document.getElementById('PermuationOptionsAccentGridDiddled') &&
              document.getElementById('PermuationOptionsAccentGridDiddled').checked
            )
              new_snare_array = get_snare_accent_with_diddle_permutation_array(i);
            else if (
              document.getElementById('PermuationOptionsAccentGrid') &&
              document.getElementById('PermuationOptionsAccentGrid').checked
            )
              new_snare_array = get_snare_accent_permutation_array(i);
            else new_snare_array = get_snare_permutation_array(i);

            flags = _perm.get_permutation_display_flags(i, shouldDisplayPermutationForSection);
            post_abc = get_permutation_post_ABC(i, flags.isLast);

            fullABC += get_permutation_pre_ABC(i, flags.showTitle);
            fullABC += root.myGrooveUtils.create_ABC_from_snare_HH_kick_arrays(
              Sticking_Array,
              HH_Array,
              new_snare_array,
              Kick_Array,
              Toms_Array,
              post_abc,
              num_notes,
              class_time_division,
              num_notes,
              true,
              class_num_beats_per_measure,
              class_note_value_per_measure
            );
            root.myGrooveUtils.note_mapping_array = root.myGrooveUtils.note_mapping_array.concat(
              root.myGrooveUtils.create_note_mapping_array_for_highlighting(
                HH_Array,
                new_snare_array,
                Kick_Array,
                Toms_Array,
                num_notes
              )
            );
          }
        }
        break;

      case 'none':
      /* falls through */
      default:
        fullABC = root.myGrooveUtils.get_top_ABC_BoilerPlate(
          class_permutation_type != 'none',
          tuneTitle,
          tuneAuthor,
          tuneComments,
          showLegend,
          usingTriplets(),
          true,
          class_num_beats_per_measure,
          class_note_value_per_measure,
          renderWidth,
          exerciseNumber
        );
        root.myGrooveUtils.note_mapping_array = [];

        // two measures per line in every subdivision (Mike's choice: a 2-bar exercise stays on one line)
        var numberOfMeasuresPerLine = 2;
        var addon_abc;

        for (i = 0; i < class_number_of_measures; i++) {
          // we already go the array states above, don't get it again.
          if (i > 0) {
            // reset arrays
            Sticking_Array = get_empty_note_array_in_32nds();
            HH_Array = get_empty_note_array_in_32nds();
            Snare_Array = get_empty_note_array_in_32nds();
            Kick_Array = get_empty_note_array_in_32nds();

            get32NoteArrayFromClickableUI(
              Sticking_Array,
              HH_Array,
              Snare_Array,
              Kick_Array,
              Toms_Array,
              class_notes_per_measure * i
            );
          }

          if (i + 1 == class_number_of_measures) {
            // last measure
            addon_abc = '|\n';
          } else if ((i + 1) % numberOfMeasuresPerLine === 0) {
            // new line measure
            addon_abc = '\n';
          } else {
            // continuation measure
            addon_abc = '\\\n';
          }
          fullABC += root.myGrooveUtils.create_ABC_from_snare_HH_kick_arrays(
            Sticking_Array,
            HH_Array,
            Snare_Array,
            Kick_Array,
            Toms_Array,
            addon_abc,
            num_notes,
            class_time_division,
            num_notes,
            true,
            class_num_beats_per_measure,
            class_note_value_per_measure,
            usingCustomMeasure() ? [customPatternOf(i)] : undefined
          );
          root.myGrooveUtils.note_mapping_array = root.myGrooveUtils.note_mapping_array.concat(
            usingCustomMeasure()
              ? // even steps of time, the same number to the beat in every measure (customStepsPerBeat)
                create_note_mapping_array_for_custom(
                  [HH_Array, Snare_Array, Kick_Array].concat(Toms_Array),
                  num_notes,
                  1,
                  [customPatternOf(i)],
                  customStepsPerBeat(class_custom_beats)
                )
              : root.myGrooveUtils.create_note_mapping_array_for_highlighting(
                  HH_Array,
                  Snare_Array,
                  Kick_Array,
                  Toms_Array,
                  num_notes
                )
          );
        }

        break;
    }

    return fullABC;
  }

  // this is called by a bunch of places anytime we modify the musical notes on the page
  // this will recreate the ABC code and will then use the ABC to rerender the sheet music
  // on the page.
  function updateSheetMusic() {
    syncHatMarksClass();
    var renderWidth = 600;
    var svgTarget = document.getElementById('svgTarget');
    if (svgTarget) {
      renderWidth = svgTarget.offsetWidth - 100;
      renderWidth = Math.floor(renderWidth * 0.8); // reduce width by 20% (This actually makes the notes bigger, because we scale up everything to max width)
    }

    var fullABC = generate_ABC(renderWidth);

    document.getElementById('ABCsource').value = fullABC;
    root.updateGrooveDBSource();

    root.myGrooveUtils.midiNoteHasChanged(); // pretty likely the case

    // update the current URL so that reloads and history traversal and link shares and bookmarks work correctly
    root.updateCurrentURL();

    root.displayNewSVG();
  }

  // the sheet music of an ABC source
  function drawSheetMusic(abc_source) {
    var error_html = '';
    var svg = centredStaffs(abc_source, function (abc) {
      var drawn = root.myGrooveUtils.renderABCtoSVG(abc);
      error_html = error_html || drawn.error_html;
      return drawn.svg;
    });
    return { svg: svg, error_html: error_html };
  }

  // called by generate_ABC to remake the sheet music on the page
  root.displayNewSVG = function () {
    var svgTarget = document.getElementById('svgTarget'),
      diverr = document.getElementById('diverr');

    var abc_source = document.getElementById('ABCsource').value;
    var svg_return = drawSheetMusic(abc_source);

    diverr.innerHTML = svg_return.error_html;
    svgTarget.innerHTML = svg_return.svg;
    // the old notes are gone, so nothing in the new SVG is highlighted yet (the next note re-lights it)
    root.myGrooveUtils.abcNoteNumCurrentlyHighlighted = -1;
  };

  /**
   * The sheet music as one picture for download: abc2svg draws each line of music (the title
   * with the first) as its own <svg>, so they are stacked, top to bottom, in one <svg> of the
   * given width, each scaled to it whole, as they show on the page, with some room on the left and
   * right so the bar lines at the edges aren't cut off.
   * @param {string} svgText abc2svg's output: one or more <svg> elements
   * @param {number} width the music's width in pixels
   * @param {number} sidePadding empty pixels on the left and on the right of the music
   * @returns {string}
   */
  function stackSVGLines(svgText, width, sidePadding) {
    var pictureWidth = width + 2 * sidePadding;
    var lines = svgText.split('</svg>');
    var top = 0;
    var inner = '';
    // the split leaves whatever follows the last </svg> (nothing) as its last part
    for (var i = 0; i < lines.length - 1; i++) {
      var openTag = lines[i].match(/<svg[^>]*>/);
      var viewBox = openTag && openTag[0].match(/viewBox="([^"]*)"/);
      if (!viewBox) continue;
      var box = viewBox[1]
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      var height = Math.round((width * box[3]) / box[2]);
      var placed = openTag[0]
        .replace(/\s(x|y|width|height)="[^"]*"/g, '')
        .replace(
          '<svg',
          '<svg x="' +
            sidePadding +
            '" y="' +
            top +
            '" width="' +
            width +
            '" height="' +
            height +
            '"'
        );
      inner += lines[i].replace(openTag[0], placed) + '</svg>\n';
      top += height;
    }
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" xmlns:xlink="http://www.w3.org/1999/xlink"' +
      ' width="' +
      pictureWidth +
      'px" height="' +
      top +
      'px" viewBox="0 0 ' +
      pictureWidth +
      ' ' +
      top +
      '">\n' +
      inner +
      '</svg>'
    );
  }

  // The sheet music as one picture, 2000px wide with 30px of room on each side (2060px in all),
  // to download as an SVG or PNG file; the staffs are print's size. A PNG is all in one colour (`ink`),
  // on a see-through background, to lay over a video; the white one says so in its name.
  function downloadImages(imageType, ink) {
    var svg = drawSheetMusic(generate_ABC(PAPER_STAFF_WIDTH)).svg;
    if (ink) svg = sheetMusicInOneColour(svg, ink);
    var filename = downloadFileName(imageType, ink === 'white' ? ' (white)' : '');

    Pablo(stackSVGLines(svg, 2000, 30)).download(imageType, filename, function (result) {
      if (result.error) {
        showMessage(
          'Download PNG',
          'An error occurred when trying to convert the sheet music to a PNG file.'
        );
      }
    });
  }

  /** @param {'black'|'white'} [ink] the notation's colour */
  root.PNGSaveAs = function (ink = 'black') {
    Pablo.support.image.png(function (acceptable) {
      if (acceptable) {
        downloadImages('png', ink);
      } else {
        showMessage('Download PNG', "Sorry, this browser can't export PNG images.");
      }
    });
  };

  root.SVGSaveAs = function () {
    downloadImages('svg');
  };

  root.ShowHideABCResults = function () {
    var ABCResults = document.getElementById('ABC_Results');

    if (ABCResults.style.display == 'block') ABCResults.style.display = 'none';
    else ABCResults.style.display = 'block';

    return false; // don't follow the link
  };

  // remove a measure from the page
  // measureNum is indexed starting at 1, not 0
  root.closeMeasureButtonClick = function (measureNum) {
    var uiStickings = '';
    var uiHH = '';
    var uiTom1 = '';
    var uiTom4 = '';
    var uiSnare = '';
    var uiKick = '';

    // get the encoded notes out of the UI.
    // run through all the measure, but don't include the one that we are deleting
    var topIndex = class_notes_per_measure * class_number_of_measures;
    for (var i = 0; i < topIndex; i++) {
      // skip the range we are deleting
      if (
        i < (measureNum - 1) * class_notes_per_measure ||
        i >= measureNum * class_notes_per_measure
      ) {
        uiStickings += get_sticking_state(i, 'URL');
        uiHH += get_hh_state(i, 'URL');
        uiTom1 += get_tom_state(i, 1, 'URL');
        uiTom4 += get_tom_state(i, 4, 'URL');
        uiSnare += get_snare_state(i, 'URL');
        uiKick += get_kick_state(i, 'URL');
      }
    }

    var fromMeasures = [];
    for (var m = 0; m < class_number_of_measures; m++)
      if (m !== measureNum - 1) fromMeasures.push(m);
    rearrangeNoteMemory(fromMeasures);
    if (class_custom_beats) class_custom_beats.splice(measureNum - 1, 1); // a custom measure's pattern
    // the place to write next moves up with its measure
    if (class_writing_place.measure === measureNum - 1)
      class_writing_place = { measure: measureNum - 1, quarters: 0 };
    else if (class_writing_place.measure >= measureNum)
      class_writing_place = {
        measure: class_writing_place.measure - 1,
        quarters: class_writing_place.quarters,
      };

    class_number_of_measures--;
    class_removed_measure = measureNum; // (its mutes go; the next measures' move up)

    root.expandAuthoringViewWhenNecessary(class_notes_per_measure, class_number_of_measures);

    changeDivisionWithNotes(
      class_time_division,
      uiStickings,
      uiHH,
      uiTom1,
      uiTom4,
      uiSnare,
      uiKick
    );

    updateSheetMusic();
  };

  // add a measure to the page
  // currently always at the end of the measures
  // copy the notes from the last measure to the new measure
  root.addMeasureButtonClick = function (event) {
    if (class_number_of_measures >= constant_MAX_MEASURES) return; // (a link keeps no more)
    if (class_permutation_type != 'none') return; // (a permutation works on one measure)
    var uiStickings = '';
    var uiHH = '';
    var uiTom1 = '';
    var uiTom4 = '';
    var uiSnare = '';
    var uiKick = '';
    var i;

    // get the encoded notes out of the UI.
    var topIndex = class_notes_per_measure * class_number_of_measures;
    for (i = 0; i < topIndex; i++) {
      uiStickings += get_sticking_state(i, 'URL');
      uiHH += get_hh_state(i, 'URL');
      uiTom1 += get_tom_state(i, 1, 'URL');
      uiTom4 += get_tom_state(i, 4, 'URL');
      uiSnare += get_snare_state(i, 'URL');
      uiKick += get_kick_state(i, 'URL');
    }

    // run the the last measure twice to default in some notes
    for (i = topIndex - class_notes_per_measure; i < topIndex; i++) {
      uiStickings += get_sticking_state(i, 'URL');
      uiHH += get_hh_state(i, 'URL');
      uiTom1 += get_tom_state(i, 1, 'URL');
      uiTom4 += get_tom_state(i, 4, 'URL');
      uiSnare += get_snare_state(i, 'URL');
      uiKick += get_kick_state(i, 'URL');
    }

    var fromMeasures = [];
    for (i = 0; i < class_number_of_measures; i++) fromMeasures.push(i);
    fromMeasures.push(class_number_of_measures - 1); // the new measure copies the last one
    rearrangeNoteMemory(fromMeasures);
    // a custom measure: the new one has the last one's pattern
    if (class_custom_beats)
      class_custom_beats.push(class_custom_beats[class_custom_beats.length - 1].slice());

    class_number_of_measures++;

    root.expandAuthoringViewWhenNecessary(class_notes_per_measure, class_number_of_measures);

    changeDivisionWithNotes(
      class_time_division,
      uiStickings,
      uiHH,
      uiTom1,
      uiTom4,
      uiSnare,
      uiKick
    );

    // reference the button and scroll it into view
    var add_measure_button = document.getElementById('addMeasureButton');
    if (add_measure_button)
      add_measure_button.scrollIntoView({ block: 'start', behavior: 'smooth' });

    updateSheetMusic();
  };

  function showHideCSS_ClassDisplay(className, force, showElseHide, showState) {
    var myElements = document.querySelectorAll(className);
    var newStateIsOn = true;

    for (var i = 0; i < myElements.length; i++) {
      var element = myElements[i];

      if (force) {
        newStateIsOn = showElseHide;
      } else {
        // no-force means to swap on each call
        if (element.style.display == showState) newStateIsOn = false;
        else newStateIsOn = true;
      }

      if (newStateIsOn) element.style.display = showState;
      else element.style.display = 'none';
    }

    return newStateIsOn;
  }

  // returns true if the elements are now visible (false if hidden)
  function showHideCSS_ClassVisibility(className, force, showElseHide) {
    var myElements = document.querySelectorAll(className);
    var nowVisible = force ? !!showElseHide : false;
    for (var i = 0; i < myElements.length; i++) {
      var stickings = myElements[i];

      if (force) {
        if (showElseHide) stickings.style.visibility = 'visible';
        else stickings.style.visibility = 'hidden';
      } else {
        // no-force means to swap on each call
        if (stickings.style.visibility == 'visible') stickings.style.visibility = 'hidden';
        else stickings.style.visibility = 'visible';
        nowVisible = stickings.style.visibility == 'visible';
      }
    }
    syncGridStateClasses(); // the toms / kick / snare rows' state classes
    return nowVisible;
  }

  // Templates menu: start over with a blank groove this many measures long, keeping the time
  // signature and subdivision. Permutation mode is single-measure, so it is turned off. Undo
  // brings back the groove that was there.
  root.startBlankGroove = function (numberOfMeasures) {
    startNoteKeysOnOne();
    root.myGrooveUtils.hideContextMenu(document.getElementById('templatesContextMenu'));
    root.permutationPopupClick('none', true);
    class_permutation_options_by_type = {};
    class_note_memory = null;
    unmuteAllRows();
    class_number_of_measures = numberOfMeasures;
    if (class_custom_beats) {
      // a custom measure keeps its patterns: each measure its own, new ones the last one's
      var patterns = [];
      for (var m = 0; m < numberOfMeasures; m++) patterns.push(customPatternOf(m).slice());
      class_custom_beats = patterns;
    }
    // a new groove: the old one's title and comment go (a tester's report); the author is kept (that is
    // usually the person writing), as are the tempo, swing, drum kit and metronome
    /** @type {HTMLInputElement} */ (document.getElementById('tuneTitle')).value = '';
    document.getElementById('tuneComments').value = '';
    var exerciseField = /** @type {HTMLInputElement} */ (document.getElementById('tuneExercise'));
    if (exerciseField) exerciseField.value = '';
    root.expandAuthoringViewWhenNecessary(class_notes_per_measure, class_number_of_measures);
    var empty = root.myGrooveUtils.GetEmptyGroove(
      class_notes_per_measure,
      class_number_of_measures
    );
    changeDivisionWithNotes(class_time_division, empty, empty, empty, empty, empty, empty);
    updateSheetMusic();
  };

  // the sheet music's text: the title, author, comment and exercise number (Groove Info)
  function textFields() {
    return ['tuneTitle', 'tuneAuthor', 'tuneComments', 'tuneExercise']
      .map(function (id) {
        return /** @type {HTMLInputElement|null} */ (document.getElementById(id));
      })
      .filter(Boolean);
  }

  root.hasText = function () {
    return textFields().some(function (field) {
      return field.value.trim() !== '';
    });
  };

  // The Clear button's two choices (Mike's design): everything the sheet music shows, or the notes only. Undo brings
  // back either.
  root.clearNotesAndText = function () {
    textFields().forEach(function (field) {
      field.value = '';
    });
    root.clearNotes();
  };

  // the notes, on all measures
  root.clearNotes = function () {
    startNoteKeysOnOne();
    class_note_memory = null;
    for (var i = 0; i < class_number_of_measures * class_notes_per_measure; i++) {
      set_sticking_state(i, 'off');
      set_hh_state(i, 'off');
      set_tom1_state(i, 'off');
      set_tom4_state(i, 'off');
      set_snare_state(i, 'off');
      set_kick_state(i, 'off');
    }
    updateSheetMusic();
  };

  function isTomsVisible() {
    /** @type {NodeListOf<HTMLElement>} */
    var myElements = document.querySelectorAll('.toms-container');
    for (var i = 0; i < myElements.length; i++) {
      if (myElements[i].style.visibility == 'visible') return true;
    }

    return false;
  }

  root.showHideToms = function (force, showElseHide, dontRefreshScreen) {
    var OnElseOff = showHideCSS_ClassVisibility('.toms-container', force, showElseHide);
    showHideCSS_ClassVisibility('.tom-label', force, showElseHide);
    var tomsButton = document.getElementById('bottomToms'); // the bottom row's Toms, lit while shown
    if (tomsButton) tomsButton.classList.toggle('rowShown', Boolean(OnElseOff));

    if (!dontRefreshScreen) updateSheetMusic();

    return false; // don't follow the link
  };

  function isStickingsVisible() {
    /** @type {NodeListOf<HTMLElement>} */
    var myElements = document.querySelectorAll('.stickings-container');
    for (var i = 0; i < myElements.length; i++) {
      if (myElements[i].style.display == 'block') return true;
    }

    return false;
  }

  root.stickingsShowHide = function (force, showElseHide, dontRefreshScreen) {
    var OnElseOff = showHideCSS_ClassDisplay('.stickings-container', force, showElseHide, 'block');
    showHideCSS_ClassDisplay('.stickings-label', force, showElseHide, 'block');
    var stickingsButton = document.getElementById('bottomStickings'); // lit while shown
    if (stickingsButton) stickingsButton.classList.toggle('rowShown', Boolean(OnElseOff));

    if (!dontRefreshScreen) {
      updateSheetMusic();
    }

    return false; // don't follow the link
  };

  // if stickings are shown, hide them and vice versa
  // Display > Show / Hide legend: flips the hidden #showLegend checkbox (the state the ABC builder
  // reads), swaps the menu row's label, and redraws the music
  root.toggleLegend = function () {
    var checkbox = /** @type {HTMLInputElement} */ (document.getElementById('showLegend'));
    checkbox.checked = !checkbox.checked;
    addOrRemoveKeywordFromClassById('legendButton', 'ClickToHide', checkbox.checked);
    try {
      window.localStorage.setItem('gsShowLegend', checkbox.checked ? '1' : '0'); // kept on this device
    } catch (e) {
      console.debug('legend choice not kept', e);
    }
    root.refresh_ABC();
  };

  // the legend as it was left on this device (Display > Show legend)
  function showLegendAsKept() {
    var kept = null;
    try {
      kept = window.localStorage.getItem('gsShowLegend');
    } catch (e) {
      console.debug('legend choice not read', e);
    }
    var checkbox = /** @type {HTMLInputElement|null} */ (document.getElementById('showLegend'));
    if (kept === '1' && checkbox && !checkbox.checked) root.toggleLegend();
  }

  root.stickingsShowHideToggle = function () {
    var stickingsAreCurrentlyShown = isStickingsVisible();
    root.stickingsShowHide(true, !stickingsAreCurrentlyShown, false);
  };

  // Swap Right and Left stickings if any are shown
  root.stickingsReverseRL = function () {
    for (var i = 0; i < class_number_of_measures * class_notes_per_measure; i++) {
      var cur_state = get_sticking_state(i, 'URL');
      if (cur_state === 'R') {
        set_sticking_state(i, 'left', false);
      } else if (cur_state === 'L') {
        set_sticking_state(i, 'right', false);
      }
    }
    updateSheetMusic();
  };

  // The music as it prints: Mike's staff size (6.5in wide on a letter page), whatever the screen's. It is made as the page
  // is about to print, by the Print button or the browser's own, and taken away afterwards.
  function fillPrintTarget() {
    var target = document.getElementById('printTarget');
    if (target) target.innerHTML = drawSheetMusic(generate_ABC(PAPER_STAFF_WIDTH)).svg;
  }
  window.addEventListener('beforeprint', fillPrintTarget);
  window.addEventListener('afterprint', function () {
    var target = document.getElementById('printTarget');
    if (target) target.innerHTML = '';
  });

  root.printMusic = function () {
    var oldMethod = true;

    if (root.browserInfo.browser == 'Chrome' && root.browserInfo.platform == 'windows') {
      oldMethod = false;
    }

    if (oldMethod) {
      // css media queries wiil hide all but the music
      // force a print

      window.print();
    } else {
      // open a new window just for printing   (new method)
      var win = window.open('', class_app_title + ' Print');
      win.document.body.innerHTML =
        '<title>' +
        class_app_title +
        '</title>\n' +
        '<style>@page { margin: 0.5in 1in; } body { margin: 0; } svg { display: block; width: 100%; max-width: 6.5in; height: auto; margin: 0 auto; break-inside: avoid; }</style>\n' +
        '<center>\n';
      win.document.body.innerHTML += drawSheetMusic(generate_ABC(PAPER_STAFF_WIDTH)).svg;
      win.document.body.innerHTML += '\n</center>';
      win.print();
    }
  };

  // ---- copy and paste a beat (Ctrl+C / Ctrl+V). Every row of the grid is copied as it looks (each cell's parts
  // and their colours), so every kind of note comes along, accents, flams, stickings and all.
  var BEAT_ROWS = ['hi-hat', 'tom1-', 'snare', 'tom4-', 'kick', 'sticking'];

  function slotsPerBeat() {
    return Math.max(1, Math.round(class_notes_per_measure / class_num_beats_per_measure));
  }
  function totalBeats() {
    return Math.floor((class_notes_per_measure * class_number_of_measures) / slotsPerBeat());
  }
  function textIsSelected() {
    var sel = window.getSelection && window.getSelection();
    return Boolean(sel && String(sel).length);
  }
  // every row's cells of one beat, as their parts' styles
  function beatStyles(beat) {
    var out = [];
    var per = slotsPerBeat();
    for (var k = 0; k < per; k++) {
      var id = beat * per + k;
      BEAT_ROWS.forEach(function (prefix) {
        var cell = document.getElementById(prefix + id);
        out.push(cell ? noteCellStyles(cell).map((saved) => saved.css) : null);
      });
    }
    return out;
  }
  // a custom measure's beat (counted from the groove's first): its notes per beat
  function customBeatPlaces(beat) {
    var pattern = customPatternOf(Math.floor(beat / class_num_beats_per_measure));
    return pattern ? pattern[beat % class_num_beats_per_measure] : 0;
  }
  function copyBeat() {
    if (class_permutation_type != 'none') return false;
    var beat = Math.floor(class_last_note_id / slotsPerBeat());
    if (beat >= totalBeats()) beat = 0;
    class_copied_beat = {
      per: slotsPerBeat(),
      division: class_notes_per_measure,
      custom: usingCustomMeasure() ? customBeatPlaces(beat) : 0, // a custom beat: its subdivision too
      styles: beatStyles(beat),
    };
    class_paste_next_beat = beat + 1;
    return true;
  }
  function pasteBeat() {
    var copy = class_copied_beat;
    if (!copy || class_permutation_type != 'none') return false;
    if (copy.per !== slotsPerBeat() || copy.division !== class_notes_per_measure) return false; // a new grid
    if (Boolean(copy.custom) !== usingCustomMeasure()) return false; // a custom grid, or not
    var beat = class_paste_next_beat % totalBeats();
    if (copy.custom && customBeatPlaces(beat) !== copy.custom) {
      // a custom beat brings its subdivision along (every measure's, with "Same in every measure")
      class_note_memory = noteMemoryAfterView();
      applyCustomBeats(
        withBeatSubdivision(
          Math.floor(beat / class_num_beats_per_measure),
          beat % class_num_beats_per_measure,
          copy.custom
        ),
        true
      );
    }
    var i = 0;
    for (var k = 0; k < copy.per; k++) {
      var id = beat * copy.per + k;
      BEAT_ROWS.forEach(function (prefix) {
        var saved = copy.styles[i++];
        var cell = document.getElementById(prefix + id);
        if (!saved || !cell) return;
        noteCellStyles(cell).forEach(function (part, n) {
          if (saved[n] !== undefined) part.el.style.cssText = saved[n];
        });
      });
      // a count sticking shows its own place's count ("e", "&"): the styles alone would show the cell's "C"
      if (get_sticking_state(id, 'URL') === 'c') set_sticking_state(id, 'count', false);
    }
    syncGridStateClasses();
    writingMovesPast((beat + 1) * copy.per - 1);
    updateSheetMusic(); // one undo step
    class_paste_next_beat = beat + 1;
    return true;
  }

  // the note keys: the row each one writes on, and the note it puts there
  var NOTE_KEYS = {
    h: { row: 'hh', state: 'normal' },
    o: { row: 'hh', state: 'open' },
    r: { row: 'hh', state: 'ride' },
    b: { row: 'hh', state: 'ride_bell' },
    c: { row: 'hh', state: 'crash' },
    s: { row: 'snare', state: 'normal' },
    a: { row: 'snare', state: 'accent' },
    g: { row: 'snare', state: 'ghost' },
    k: { row: 'kick', state: 'normal' }, // keeping a hi-hat foot already on that spot
    f: { row: 'kick', state: 'splash' }, // the hi-hat foot, keeping a kick already on that spot
  };

  // the kick row holds the kick and the hi-hat foot: K adds a kick and F a foot, each keeping the other one there
  function putOnKickRow(id, state) {
    if (state === 'normal') {
      setKickKeepingHiddenFoot(id, true, true); // (a foot shown or hidden)
      return;
    }
    set_kick_state(id, kickIsOn(id) ? 'kick_and_splash' : 'splash', false);
    play_single_note_for_note_setting(constant_OUR_MIDI_HIHAT_FOOT);
  }

  function startNoteKeysOnOne() {
    class_writing_place = { measure: 0, quarters: 0 };
  }

  // the place in time of a spot of the grid
  function placeOfSpot(id) {
    var measure = Math.floor(id / class_notes_per_measure);
    var spot = id % class_notes_per_measure;
    if (class_custom_beats) {
      // each beat's notes are its first places
      var perBeat = class_notes_per_measure / class_num_beats_per_measure;
      var beat = Math.floor(spot / perBeat);
      var notes = customPatternOf(measure)[beat];
      return { measure: measure, quarters: beat + Math.min((spot % perBeat) / notes, 1) };
    }
    return { measure: measure, quarters: (spot / class_notes_per_measure) * quartersPerMeasure() };
  }

  function quartersPerMeasure() {
    return (class_num_beats_per_measure * 4) / class_note_value_per_measure;
  }

  // the first spot of the grid from the place to write on; past the last one, spot 1
  function spotToWriteOn() {
    var hair = 0.0001; // (thirds and fifths of a beat aren't exact)
    var place = class_writing_place;
    var spot;
    if (class_custom_beats) {
      var perBeat = class_notes_per_measure / class_num_beats_per_measure;
      var beat = Math.floor(place.quarters + hair);
      var notes = customPatternOf(place.measure)[beat] || 1;
      var inBeat = Math.ceil((place.quarters - beat) * notes - hair);
      spot = inBeat >= notes ? (beat + 1) * perBeat : beat * perBeat + Math.max(inBeat, 0);
    } else {
      spot = Math.ceil((place.quarters / quartersPerMeasure()) * class_notes_per_measure - hair);
    }
    // (a place past the end of its measure, in a shorter time signature, is the next measure's 1)
    var id =
      place.measure * class_notes_per_measure +
      Math.max(0, Math.min(spot, class_notes_per_measure));
    return id < class_notes_per_measure * class_number_of_measures ? id : 0;
  }

  // the next note goes on the spot after this one
  function writingMovesPast(id) {
    class_writing_place = placeOfSpot(id + 1);
  }

  // a note clicked, or picked from its menu: writing goes on after it, or on its spot when it was taken off
  function noteChanged(id, isOn) {
    if (isOn) writingMovesPast(id);
    else class_writing_place = placeOfSpot(id);
  }

  // a note key: its note on the spot after the last one written (skip: Shift with the letter, the spot left as it is)
  function noteKeyStep(noteKey, skip) {
    var id = spotToWriteOn();
    if (!skip) {
      if (noteKey.row === 'kick') putOnKickRow(id, noteKey.state);
      else INSTRUMENTS[noteKey.row].set(id, noteKey.state, true);
    }
    writingMovesPast(id);
    if (skip)
      // (Undo of the next note comes back to the spot skipped to)
      class_writing_place_by_url[class_undo_stack[class_undo_stack.length - 1]] =
        class_writing_place;
    else updateSheetMusic();
  }

  // Mike's note shortcuts: the note keys (NOTE_KEYS: a note after the last one written; alone or with Shift only, so Ctrl+C
  // still copies and the browser's shortcuts work), Ctrl+C / Ctrl+V (Cmd on a Mac: copy a beat, paste it on the
  // next). True when the key was one of them and was used.
  function noteShortcut(e) {
    var command = e.ctrlKey || e.metaKey;
    if (e.altKey) return false;
    var noteKey = !command && e.key && e.key.length === 1 ? NOTE_KEYS[e.key.toLowerCase()] : null;
    if (noteKey && class_permutation_type == 'none') {
      noteKeyStep(noteKey, e.shiftKey);
      return true;
    }
    if (command && e.which == 67) return !textIsSelected() && copyBeat(); // text selected: copy it as usual
    if (command && e.which == 86) return pasteBeat();
    return false;
  }

  // something covers the note grid: a dialog or the full-screen count (its shortcuts
  // must not change a groove that can't be seen)
  function gridIsCovered() {
    return (
      Boolean(document.querySelector('.navModal.open')) ||
      document.documentElement.classList.contains('countScreenOpen')
    );
  }

  // What a key does in the editor (no text box in focus, nothing covering the grid): its note shortcuts (R,
  // copy, paste), undo and redo, and the arrows for the tempo. View mode shows the music only: no editing there.
  // undo / redo keys: Ctrl+Z / Ctrl+Y, and on a Mac Cmd+Z / Cmd+Shift+Z (Ctrl+Shift+Z redoes too). Not Cmd+Y: a
  // Mac's browser opens its history with it.
  function undoRedoKey(e) {
    if ((e.ctrlKey || e.metaKey) && e.which == 90) return e.shiftKey ? 'redo' : 'undo';
    if (e.ctrlKey && e.which == 89) return 'redo';
    return '';
  }

  function answerEditorKey(e, target) {
    var editing = !root.myGrooveUtils.viewMode;
    if (editing && noteShortcut(e)) {
      e.preventDefault();
      return;
    }
    var undoRedo = editing ? undoRedoKey(e) : '';
    if (undoRedo === 'undo') root.undoCommand();
    else if (undoRedo === 'redo') root.redoCommand();
    else if (target.type == 'range')
      return; // a slider with the focus moves itself, not the tempo too
    else if (e.which == 37) root.myGrooveUtils.downTempo();
    else if (e.which == 39) root.myGrooveUtils.upTempo();
  }

  root.setupWriterHotKeys = function () {
    document.addEventListener('keydown', function (e) {
      var target = /** @type {HTMLInputElement} */ (e.target);
      var tag = target.tagName.toUpperCase();
      // not while typing in a box (a text field, the player's swing amount); a range slider isn't one
      if (
        target.isContentEditable ||
        tag == 'TEXTAREA' ||
        (tag == 'INPUT' && target.type != 'range')
      )
        return;
      if (e.key === 'Escape' && closeBeatChooser()) {
        e.preventDefault();
        return;
      }
      if (!gridIsCovered()) answerEditorKey(e, target);
    });
  };

  root.swapViewEditMode = function (dontUpdateURL) {
    var view_edit_button = document.getElementById('view-edit-switch');

    if (root.myGrooveUtils.viewMode) {
      showHideCSS_ClassDisplay('.edit-block', true, true, 'block'); // show

      if (view_edit_button) view_edit_button.innerHTML = 'View mode';
      root.myGrooveUtils.viewMode = false;

      if (!dontUpdateURL) root.updateCurrentURL();
    } else {
      showHideCSS_ClassDisplay('.edit-block', true, false, 'block'); // hide

      if (view_edit_button) view_edit_button.innerHTML = 'Edit mode';
      root.myGrooveUtils.viewMode = true;
      if (!dontUpdateURL) root.updateCurrentURL();
    }
    syncSidebarShownClass();
  };

  // public function.
  // This function initializes the data for the groove Scribe web page
  root.runsOnPageLoad = function () {
    root.setupWriterHotKeys(); // there are other hot keys in GrooveUtils for the midi player
    setupMetronomeSubmenuHover();

    setupPermutationMenu();
    root.setTimeSigLabel();

    // if Mode != "view" put into edit mode  (we default to view mode to prevent screen flicker)
    if ('view' != root.myGrooveUtils.getQueryVariableFromURL('Mode', 'edit'))
      root.swapViewEditMode(true);

    // set the background and text color of the current subdivision
    selectButton(document.getElementById('subdivision_' + class_time_division + 'ths'));
    syncTripletClick();

    // add html for the midi player
    root.myGrooveUtils.AddMidiPlayerToPage('midiPlayer', class_time_division);

    // load the groove from the URL data if it was passed in (a link without notes starts blank)
    set_Default_notes(withBlankGrooveIfNoNotes(window.location.search), true);

    root.myGrooveUtils.midiEventCallbacks.loadMidiDataEvent = function (myroot, playStarting) {
      var midiURL;

      if (playStarting && class_metronome_count_in_active) {
        midiURL = root.myGrooveUtils.MIDI_build_midi_url_count_in_track(
          class_num_beats_per_measure,
          class_note_value_per_measure
        );
        root.myGrooveUtils.midiNoteHasChanged(); // this track is temporary
        class_metronome_count_in_is_playing = true;
        root.myGrooveUtils.countInGrooveBars = root.countScreenState().barsInPass;
      } else {
        root.myGrooveUtils.countInGrooveBars = 0;
        if (class_metronome_count_in_is_playing) {
          // we saved the state above so that we could reset the Offset click start, otherwise it starts on the 'e'
          class_metronome_count_in_is_playing = false;
          root.myGrooveUtils.resetMetronomeOptionsOffsetClickStartRotation();
        }
        midiURL = createMidiUrlFromClickableUI('our_MIDI');
        root.myGrooveUtils.midiResetNoteHasChanged();
      }
      root.myGrooveUtils.loadMIDIFromURL(midiURL);
      root.updateGrooveDBSource();
    };

    root.myGrooveUtils.midiEventCallbacks.loopWillReload = function () {
      return class_metronome_auto_speed_up_active; // the tempo steps up (and the MIDI is rebuilt) every pass
    };

    root.myGrooveUtils.midiEventCallbacks.notePlaying = function (
      myroot,
      note_type,
      percent_complete
    ) {
      if (note_type == 'complete' && class_metronome_auto_speed_up_active) {
        // reload with new tempo
        root.myGrooveUtils.midiNoteHasChanged();
        root.metronomeAutoSpeedUpTempoUpdate();
      }

      hilight_note(note_type, percent_complete);
      if (root.countScreenNotePlaying) root.countScreenNotePlaying(note_type, percent_complete);
    };

    // Mike's numbers load quietly a moment after the sounds, so the count-in (always in his voice) is ready by the
    // first Play; about 50 KB
    root.myGrooveUtils.mikesCountForCountIn = true;
    root.myGrooveUtils.oneTimeInitializeMidi();

    // enable or disable swing
    root.myGrooveUtils.swingEnabled(
      root.myGrooveUtils.doesDivisionSupportSwing(class_time_division) && !usingCustomMeasure()
    );

    // The sheet music is drawn to fit the page WIDTH, so only a width change needs a redraw. Phones
    // fire resize whenever the address bar shows or hides (height only) and during rotation; each
    // redraw took 40-70ms and stalled playback, so ignore height-only changes and wait for resizing
    // to settle.
    var lastRenderedWidth = window.innerWidth;
    var resizeTimer = null;
    window.onresize = function () {
      if (window.innerWidth === lastRenderedWidth) return;
      // a new width (a phone turned): open menus were placed for the old one, so they close
      var utils = root.myGrooveUtils;
      if (utils.visible_context_menu) utils.hideContextMenu(utils.visible_context_menu);
      closeBeatChooser();
      var hamburger = document.getElementById('hamburgerMenu');
      if (hamburger) hamburger.classList.remove('open');
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        lastRenderedWidth = window.innerWidth;
        fitCustomMeasureToScreen();
        root.refresh_ABC();
      }, 150);
    };

    root.browserInfo = root.myGrooveUtils.getBrowserInfo();
    if (root.myGrooveUtils.debugMode) {
      var debugOutput = document.getElementById('debugOutput');
      if (debugOutput) {
        debugOutput.innerHTML +=
          '<div>This browser has been detected as: ' +
          root.browserInfo.browser +
          ' ver: ' +
          root.browserInfo.version +
          '.<br>' +
          root.browserInfo.uastring +
          '<br>Running on: ' +
          root.browserInfo.platform +
          '</div>';
      }
    }

    if (root.myGrooveUtils.is_touch_device()) {
      setTimeout(function () {
        // (not under the full-screen count, which holds the page still: countOnPage.js)
        if (!document.documentElement.classList.contains('countScreenOpen')) window.scrollTo(0, 1);
      }, 1000);
    }

    // get updates when the tempo or the swing changes (the link keeps both)
    root.myGrooveUtils.tempoChangeCallback = root.tempoChangeCallback;
    root.myGrooveUtils.swingChangeCallback = root.tempoChangeCallback;

    showLegendAsKept(); // Display > Show legend, as left on this device
  };

  // called right before the midi reloads for the next replay
  // set the new tempo based on the delta required for the time interval
  var class_our_midi_start_time = null;
  var class_our_midi_start_tempo = 0; // the tempo the climb started from: the goal is this + the amount
  var class_our_last_midi_tempo_increase_time = null;
  var class_our_last_midi_tempo_increase_remainder = 0;
  // what the climb last left the tempo at, and the settings it climbed with: the climb (and its goal)
  // carries on through a pause or a replay, and starts afresh only when the tempo was changed by hand,
  // the settings changed, or Auto speed up was turned on again (Mike: once at the goal, it stays there)
  var class_speed_up_last_tempo = null;
  var class_speed_up_settings = '';
  root.restartAutoSpeedUp = function () {
    class_speed_up_last_tempo = null;
  };
  root.metronomeAutoSpeedUpTempoUpdate = function () {
    var totalTempoIncreaseAmount = 1;
    if (document.getElementById('metronomeAutoSpeedupTempoIncreaseAmount'))
      totalTempoIncreaseAmount = parseInt(
        document.getElementById('metronomeAutoSpeedupTempoIncreaseAmount').value,
        10
      );
    var tempoIncreaseInterval = 60;
    if (document.getElementById('metronomeAutoSpeedupTempoIncreaseInterval')) {
      tempoIncreaseInterval = parseInt(
        document.getElementById('metronomeAutoSpeedupTempoIncreaseInterval').value,
        10
      );
      tempoIncreaseInterval = tempoIncreaseInterval * 60; // turn mins to secs
    }

    var keepIncreasingForever = false;
    if (document.getElementById('metronomeAutoSpeedUpKeepGoingForever'))
      keepIncreasingForever = document.getElementById(
        'metronomeAutoSpeedUpKeepGoingForever'
      ).checked;

    var curTempo = root.myGrooveUtils.getTempo();

    // a fresh climb (and goal) from here: the first time, after a change by hand or of the settings
    var settings =
      totalTempoIncreaseAmount + '/' + tempoIncreaseInterval + '/' + keepIncreasingForever;
    if (class_speed_up_last_tempo !== curTempo || class_speed_up_settings !== settings) {
      class_our_midi_start_tempo = curTempo;
      class_speed_up_settings = settings;
    }

    var midiStartTime = root.myGrooveUtils.getMidiStartTime();
    if (class_our_midi_start_time != midiStartTime) {
      // play was pressed (a start, or a resume after a pause): the timing starts again, the goal stays
      class_our_midi_start_time = midiStartTime;
      class_our_last_midi_tempo_increase_remainder = 0;
      class_our_last_midi_tempo_increase_time = new Date(0);
      class_speed_up_last_tempo = curTempo;
    } else if (!keepIncreasingForever) {
      if (curTempo >= class_our_midi_start_tempo + totalTempoIncreaseAmount) {
        class_speed_up_last_tempo = curTempo;
        return; // don't increase any more after we have gone up the total amount
      }
    }
    var totalMidiPlayTime = root.myGrooveUtils.getMidiPlayTime();
    var timeDiffMilliseconds =
      totalMidiPlayTime.getTime() - class_our_last_midi_tempo_increase_time.getTime();
    var tempoDiffFloat =
      totalTempoIncreaseAmount * (timeDiffMilliseconds / (tempoIncreaseInterval * 1000));

    // round the number down, but keep track of the remainder so we carry it forward.   Otherwise
    // rounding errors cause us to be way off.
    tempoDiffFloat += class_our_last_midi_tempo_increase_remainder;
    var tempoDiffInt = Math.floor(tempoDiffFloat);
    class_our_last_midi_tempo_increase_remainder = tempoDiffFloat - tempoDiffInt;

    class_our_last_midi_tempo_increase_time = totalMidiPlayTime;

    if (!keepIncreasingForever) {
      if (curTempo + tempoDiffInt > class_our_midi_start_tempo + totalTempoIncreaseAmount) {
        // increase to the total max amount, then we are done
        tempoDiffInt = class_our_midi_start_tempo + totalTempoIncreaseAmount - curTempo;
      }
    }

    // never past the BPM slider's top (300), even when it keeps increasing
    if (curTempo + tempoDiffInt > 300) tempoDiffInt = 300 - curTempo;

    if (tempoDiffInt > 0) root.myGrooveUtils.setTempo(root.myGrooveUtils.getTempo() + tempoDiffInt);
    class_speed_up_last_tempo = root.myGrooveUtils.getTempo();
  };

  // takes a string of notes encoded in a serialized string and sets the notes on or off
  // uses drum tab format adapted from wikipedia: http://en.wikipedia.org/wiki/Drum_tablature
  //
  //
  //  HiHat support:
  //      x: normal
  //      X: accent
  //      o: open
  //		+: close
  //      c: crash
  //      r: ride
  //      b: ride bell
  //      m: cow bell (more)
  //      s: stacker
  //      -: off
  //
  //   Snare support:
  //      o: normal
  //      O: accent
  //      f: flam
  //      d: drag
  //      g: ghost
  //      x: cross stick
  //      -: off
  //
  //   Kick support:
  //      o: normal
  //      x: hi hat splash with foot
  //      X: kick & hi hat splash with foot simultaneously
  //
  //  Note that "|" and " " will be skipped so that standard drum tabs can be applied
  //  Example:
  //     H=|x---x---x---x---|x---x---x---x---|x---x---x---x---|
  // or  H=x-x-x-x-x-x-x-x-x-x-x-x-
  //     S=|----o-------o---|----o-------o---|----o-------o---|
  // or  S=--o---o---o---o---o---o-
  //     B=|o-------o-------|o-------o-o-----|o-----o-o-------|
  // or  B=o---o---o----oo-o--oo---|
  //
  function setNotesFromURLData(drumType, noteString, numberOfMeasures) {
    var setFunction;

    if (INSTRUMENTS_BY_URL_KEY[drumType]) setFunction = INSTRUMENTS_BY_URL_KEY[drumType].set;

    // decode the %7C url encoding types
    noteString = decodeURIComponent(noteString);

    // ignore ":" and "|" by removing them
    var notes = noteString.replace(/[:|]/g, '');

    // multiple measures of "how_many_notes"
    var notesOnScreen = class_notes_per_measure * numberOfMeasures;

    var noteStringScaler = 1;
    var displayScaler = 1;
    if (notes.length > notesOnScreen && notes.length / notesOnScreen >= 2) {
      // if we encounter a 16th note groove for an 8th note board, let's scale it	down
      noteStringScaler = Math.ceil(notes.length / notesOnScreen);
    } else if (notes.length < notesOnScreen && notesOnScreen / notes.length >= 2) {
      // if we encounter a 8th note groove for an 16th note board, let's scale it up
      displayScaler = Math.ceil(notesOnScreen / notes.length);
    }

    //  DisplayIndex is the index into the notes on the HTML page  starts at 1/32\n%%flatbeams
    var displayIndex = 0;
    var topDisplay = class_notes_per_measure * class_number_of_measures;
    for (
      var i = 0;
      i < notes.length && displayIndex < topDisplay;
      i += noteStringScaler, displayIndex += displayScaler
    ) {
      switch (notes[i]) {
        case '$':
          setFunction(displayIndex, 'and', false);
          break;
        case '1':
          setFunction(displayIndex, '1', false);
          break;
        case 'a':
          setFunction(displayIndex, 'a', false);
          break;
        case 'B':
          if (drumType == 'Stickings') setFunction(displayIndex, 'both', false);
          break;
        case 'b':
          if (drumType == 'H') setFunction(displayIndex, 'ride_bell', false);
          else if (drumType == 'S') setFunction(displayIndex, 'buzz', false);
          break;
        case 'c':
          if (drumType == 'Stickings') setFunction(displayIndex, 'count', false);
          else setFunction(displayIndex, 'crash', false);
          break;
        case 'e':
          setFunction(displayIndex, 'e', false);
          break;
        case 'g':
          setFunction(displayIndex, 'ghost', false);
          break;
        case 'f':
          setFunction(displayIndex, 'flam', false);
          break;
        case 'd':
          setFunction(displayIndex, 'drag', false);
          break;
        case 'k':
        case 'K':
          if (drumType == 'Stickings') setFunction(displayIndex, 'kick', false);
          break;
        case 'l':
        case 'L':
          if (drumType == 'Stickings') setFunction(displayIndex, 'left', false);
          break;
        case 'm':
          if (drumType == 'H') setFunction(displayIndex, 'cow_bell', false);
          break;
        case 'n':
          if (drumType == 'H') setFunction(displayIndex, 'metronome_normal', false);
          break;
        case 'N':
          if (drumType == 'H') setFunction(displayIndex, 'metronome_accent', false);
          break;
        case 'O':
          setFunction(displayIndex, 'accent', false);
          break;
        case 'o':
          if (drumType == 'H') setFunction(displayIndex, 'open', false);
          else setFunction(displayIndex, 'normal', false);
          break;
        case 'r':
        case 'R':
          if (drumType == 'H') setFunction(displayIndex, 'ride', false);
          else if (drumType == 'Stickings') setFunction(displayIndex, 'right', false);
          break;
        case 's':
          setFunction(displayIndex, 'stacker', false);
          break;
        case 'x':
          if (drumType == 'S') setFunction(displayIndex, 'xstick', false);
          else if (drumType == 'K') setFunction(displayIndex, 'splash', false);
          else setFunction(displayIndex, 'normal', false);
          break;
        case 'X':
          if (drumType == 'K') setFunction(displayIndex, 'kick_and_splash', false);
          else setFunction(displayIndex, 'accent', false);
          break;
        case '+':
          setFunction(displayIndex, 'close', false);
          break;
        case '-':
          setFunction(displayIndex, 'off', false);
          break;
        default:
          console.log('Bad note in setNotesFromURLData: ' + notes[i]);
          break;
      }
    }
  }

  function setNotesFromABCArray(drumType, abcArray, numberOfMeasures) {
    var setFunction;

    // multiple measures of "how_many_notes"
    var notesOnScreen = class_notes_per_measure * numberOfMeasures;

    var noteStringScaler = 1;
    var displayScaler = 1;
    if (abcArray.length > notesOnScreen && abcArray.length / notesOnScreen >= 2) {
      // if we encounter a 16th note groove for an 8th note board, let's scale it	down
      noteStringScaler = Math.ceil(abcArray.length / notesOnScreen);
    } else if (abcArray.length < notesOnScreen && notesOnScreen / abcArray.length >= 2) {
      // if we encounter a 8th note groove for an 16th note board, let's scale it up
      displayScaler = Math.ceil(notesOnScreen / abcArray.length);
    }

    if (INSTRUMENTS_BY_URL_KEY[drumType]) setFunction = INSTRUMENTS_BY_URL_KEY[drumType].set;

    //  DisplayIndex is the index into the notes on the HTML page  starts at 1/32\n%%flatbeams
    var displayIndex = 0;
    var topDisplay = class_notes_per_measure * class_number_of_measures;
    for (
      var i = 0;
      i < abcArray.length && displayIndex < topDisplay;
      i += noteStringScaler, displayIndex += displayScaler
    ) {
      switch (abcArray[i]) {
        case constant_ABC_STICK_R:
          setFunction(displayIndex, 'right', false);
          break;
        case constant_ABC_STICK_L:
          setFunction(displayIndex, 'left', false);
          break;
        case constant_ABC_STICK_BOTH:
          setFunction(displayIndex, 'both', false);
          break;
        case constant_ABC_STICK_KICK:
          setFunction(displayIndex, 'kick', false);
          break;
        case constant_ABC_STICK_COUNT:
          setFunction(displayIndex, 'count', false);
          break;
        case constant_ABC_STICK_OFF:
          setFunction(displayIndex, 'off', false);
          break;
        case constant_ABC_HH_Ride:
          setFunction(displayIndex, 'ride', false);
          break;
        case constant_ABC_HH_Ride_Bell:
          setFunction(displayIndex, 'ride_bell', false);
          break;
        case constant_ABC_HH_Cow_Bell:
          setFunction(displayIndex, 'cow_bell', false);
          break;
        case constant_ABC_HH_Crash:
          setFunction(displayIndex, 'crash', false);
          break;
        case constant_ABC_HH_Stacker:
          setFunction(displayIndex, 'stacker', false);
          break;
        case constant_ABC_HH_Metronome_Normal:
          setFunction(displayIndex, 'metronome_normal', false);
          break;
        case constant_ABC_HH_Metronome_Accent:
          setFunction(displayIndex, 'metronome_accent', false);
          break;
        case constant_ABC_HH_Open:
          setFunction(displayIndex, 'open', false);
          break;
        case constant_ABC_HH_Close:
          setFunction(displayIndex, 'close', false);
          break;
        case constant_ABC_HH_Accent:
          setFunction(displayIndex, 'accent', false);
          break;
        case constant_ABC_HH_Normal:
          setFunction(displayIndex, 'normal', false);
          break;
        case constant_ABC_T1_Normal:
          setFunction(displayIndex, 'normal', false);
          break;
        case constant_ABC_T4_Normal:
          setFunction(displayIndex, 'normal', false);
          break;
        case constant_ABC_SN_Ghost:
          setFunction(displayIndex, 'ghost', false);
          break;
        case constant_ABC_SN_Accent:
          setFunction(displayIndex, 'accent', false);
          break;
        case constant_ABC_SN_Normal:
          setFunction(displayIndex, 'normal', false);
          break;
        case constant_ABC_SN_Flam:
          setFunction(displayIndex, 'flam', false);
          break;
        case constant_ABC_SN_Drag:
          setFunction(displayIndex, 'drag', false);
          break;
        case constant_ABC_SN_XStick:
          setFunction(displayIndex, 'xstick', false);
          break;
        case constant_ABC_SN_Buzz:
          setFunction(displayIndex, 'buzz', false);
          break;
        case constant_ABC_KI_SandK:
          setFunction(displayIndex, 'kick_and_splash', false);
          break;
        case constant_ABC_KI_Splash:
          setFunction(displayIndex, 'splash', false);
          break;
        case constant_ABC_KI_Normal:
          setFunction(displayIndex, 'normal', false);
          break;
        case false:
          setFunction(displayIndex, 'off', false);
          break;
        default:
          console.log('Bad note in setNotesFromABCArray: ' + abcArray[i]);
          break;
      }
    }
  }

  // get a really long URL that encodes all of the notes and the rest of the state of the page.
  // this will allow us to bookmark or reference a groove and handle undo/redo.
  //
  function get_FullURLForPage(url_destination) {
    var myGrooveData = root.grooveDataFromClickableUI();
    return root.myGrooveUtils.getUrlStringFromGrooveData(myGrooveData, url_destination);
  }

  // The settings are read straight from the dialog's inputs whenever a playback finishes, so
  // Cancel needs to know what they were when the dialog opened.
  var class_autoSpeedupSettingsOnOpen = null;
  var autoSpeedupRangeIds = [
    ['metronomeAutoSpeedupTempoIncreaseAmount', 'metronomeAutoSpeedupTempoIncreaseAmountOutput'],
    [
      'metronomeAutoSpeedupTempoIncreaseInterval',
      'metronomeAutoSpeedupTempoIncreaseIntervalOutput',
    ],
  ];

  function syncAutoSpeedupOutputLabels() {
    autoSpeedupRangeIds.forEach(function (ids) {
      var input = /** @type {HTMLInputElement | null} */ (document.getElementById(ids[0]));
      var output = document.getElementById(ids[1]);
      if (input && output) output.innerHTML = input.value;
    });
  }

  root.show_MetronomeAutoSpeedupConfiguration = function () {
    var popup = document.getElementById('metronomeAutoSpeedupConfiguration');

    // remember the settings so Cancel can put them back
    class_autoSpeedupSettingsOnOpen = {};
    autoSpeedupRangeIds.concat([['metronomeAutoSpeedUpKeepGoingForever']]).forEach(function (ids) {
      var input = /** @type {HTMLInputElement | null} */ (document.getElementById(ids[0]));
      if (input) {
        class_autoSpeedupSettingsOnOpen[ids[0]] =
          input.type == 'checkbox' ? input.checked : input.value;
      }
    });

    if (popup) {
      popup.classList.add('open');
    }

    syncAutoSpeedupOutputLabels();
  };

  // type 'ok' keeps the settings. type 'cancel' puts the settings back the way they were and turns
  // Auto speed up off again: the dialog only opens when it is being turned on.
  root.close_MetronomeAutoSpeedupConfiguration = function (type) {
    var popup = document.getElementById('metronomeAutoSpeedupConfiguration');

    if (popup) popup.classList.remove('open');

    if (type == 'cancel') {
      var saved = class_autoSpeedupSettingsOnOpen || {};
      Object.keys(saved).forEach(function (id) {
        var input = /** @type {HTMLInputElement | null} */ (document.getElementById(id));
        if (!input) return;
        if (input.type == 'checkbox') input.checked = saved[id];
        else input.value = saved[id];
      });
      syncAutoSpeedupOutputLabels();

      class_metronome_auto_speed_up_active = false;
      addOrRemoveKeywordFromClassById('metronomeOptionsContextMenuSpeedUp', 'menuChecked', false);
      root.metronomeOptionsMenuSetSelectedState();
    }
  };

  // turns on or off triplet 1/4 and 1/8 note selection based on the current time sig setting
  root.setTimeDivisionSelectionOnOrOff = function () {
    // check for incompatible odd time signature division  9/16 and 1/8 notes for instance
    if (((8 * class_num_beats_per_measure) / class_note_value_per_measure) % 1 != 0) {
      addOrRemoveKeywordFromClassById('subdivision_8ths', 'disabled', true);
    } else {
      addOrRemoveKeywordFromClassById('subdivision_8ths', 'disabled', false);
    }

    if (class_note_value_per_measure != 4) {
      // triplets are too complicated right now outside of x/4 time.
      // disable them

      addOrRemoveKeywordFromClassById('subdivision_12ths', 'disabled', true);
      addOrRemoveKeywordFromClassById('subdivision_24ths', 'disabled', true);
      addOrRemoveKeywordFromClassById('subdivision_48ths', 'disabled', true);
      addOrRemoveKeywordFromClassById('subdivision_20ths', 'disabled', true); // quintuplets: x/4 only too
      addOrRemoveKeywordFromClassById('subdivision_28ths', 'disabled', true); // septuplets: x/4 only too
      addOrRemoveKeywordFromClassById('subdivision_customths', 'disabled', true); // custom: x/4 only too
    } else {
      addOrRemoveKeywordFromClassById('subdivision_12ths', 'disabled', false);
      addOrRemoveKeywordFromClassById('subdivision_24ths', 'disabled', false);
      addOrRemoveKeywordFromClassById('subdivision_48ths', 'disabled', false);
      addOrRemoveKeywordFromClassById('subdivision_20ths', 'disabled', false);
      addOrRemoveKeywordFromClassById('subdivision_28ths', 'disabled', false);
      addOrRemoveKeywordFromClassById('subdivision_customths', 'disabled', false);
    }
  };

  root.setTimeSigLabel = function () {
    // turn on/off special features that are only available in 4/4 time

    // set the label
    document.getElementById('timeSigLabel').innerHTML =
      '<sup>' +
      class_num_beats_per_measure +
      '</sup>/<sub>' +
      class_note_value_per_measure +
      '</sub>';
  };

  // Is this subdivision usable in this time signature? (Mirrors the two guards in changeDivision,
  // which alert and bail out; this is for callers that want to decide quietly.)
  root.divisionFitsTimeSignature = function (division, timeSigTop, timeSigBottom) {
    if (division === 'custom') return timeSigBottom == 4; // a custom measure: x/4 time only
    if (((division * timeSigTop) / timeSigBottom) % 1 != 0) return false; // e.g. 1/8 notes in 9/16
    if (root.myGrooveUtils.isTripletDivision(division) && timeSigBottom != 4) return false;
    if (root.myGrooveUtils.oddTupletSize(division) && timeSigBottom != 4) return false;
    return true;
  };
  var divisionFitsTimeSignature = root.divisionFitsTimeSignature;

  // Apply the time signature chosen in the Groove Setup dialog's two dropdowns, and optionally a
  // new subdivision at the same time, in a single relayout (so one Undo reverts the whole Done).
  // A requested subdivision that does not fit the new time signature is ignored; if the current
  // one no longer fits (triplets outside x/4), 1/16 notes are used. callback, if given, runs after.
  // a whole number from 1 up, as a time signature's numbers are ("" or "abc" are not)
  function isCountingNumber(text) {
    var number = parseInt(text, 10);
    return !isNaN(number) && number > 0;
  }

  root.applyTimeSignature = function (newDivision, callback) {
    var newTimeSigTop = parseInt(document.getElementById('timeSigPopupTimeSigTop').value, 10);
    var newTimeSigBottom = parseInt(document.getElementById('timeSigPopupTimeSigBottom').value, 10);
    // (nothing chosen in a list: keep the time signature)
    if (!isCountingNumber(newTimeSigTop) || !isCountingNumber(newTimeSigBottom)) return;

    // the notes as written, read while the grid is still in the old time signature: each measure keeps
    // its notes where they are; a shorter measure loses those past its end, a longer one gains empty
    // space at its end (Mike)
    var notesInNewTimeSignature = noteMemoryInTimeSignature(
      noteMemoryAfterView(),
      newTimeSigTop,
      newTimeSigBottom
    );

    var division = currentDivisionChoice(); // a custom measure stays one, a beat longer or shorter
    if (newDivision && divisionFitsTimeSignature(newDivision, newTimeSigTop, newTimeSigBottom)) {
      division = newDivision;
    } else if (!divisionFitsTimeSignature(division, newTimeSigTop, newTimeSigBottom)) {
      division = 16; // triplets are not supported outside x/4 time
    }

    class_num_beats_per_measure = newTimeSigTop;
    class_note_value_per_measure = newTimeSigBottom;
    var new_notes_per_measure = root.myGrooveUtils.calc_notes_per_measure(
      division === 'custom' ? CUSTOM_DIVISION : division,
      class_num_beats_per_measure,
      class_note_value_per_measure
    );
    if (new_notes_per_measure < class_notes_per_measure)
      class_notes_per_measure = new_notes_per_measure;
    // relays out everything, with the notes read above (not read again from the old grid)
    root.changeDivision(division, notesInNewTimeSignature);

    if (callback) {
      callback();
    }
  };

  root.updateRangeLabel = function (event, idToUpdate) {
    var element = document.getElementById(idToUpdate);

    if (element) {
      element.innerHTML = event.currentTarget.value;
    }
  };

  root.fillInFullURLInFullURLPopup = function () {
    document.getElementById('embedCodeCheckbox').checked = false; // uncheck embedCodeCheckbox

    var popup = document.getElementById('fullURLPopup');
    if (popup) {
      var fullURL = get_FullURLForPage();
      var textField = document.getElementById('fullURLPopupTextField');
      textField.value = fullURL;

      popup.classList.add('open');

      // select the URL for copy/paste
      textField.focus();
      textField.select();
    }
  };

  root.show_FullURLPopup = function () {
    // open the popup with the full link (the short-link option went: the service it used, Firebase Dynamic
    // Links, was shut down by Google in 2025)
    root.fillInFullURLInFullURLPopup();
  };

  var copyLabelTimer = null; // puts the Copy button's label back after "Copied"

  root.copyShareURLToClipboard = function () {
    var copyText = document.getElementById('fullURLPopupTextField');

    copyText.select();
    // hack fix for mobile
    copyText.setSelectionRange(0, 99999);

    document.execCommand('copy');

    // say so on the button for a moment
    var label = document.getElementById('fullURLPopupCopyLabel');
    if (label) {
      label.textContent = 'Copied';
      clearTimeout(copyLabelTimer);
      copyLabelTimer = setTimeout(function () {
        label.textContent = 'Copy';
      }, 1500);
    }
  };

  root.close_FullURLPopup = function () {
    var popup = document.getElementById('fullURLPopup');

    if (popup) popup.classList.remove('open');
  };

  // embed looks something like this:
  // <iframe width="100%" height="240" src="https://hosting.com/path/GrooveDisplay.html?Div=16&Title=Example..." frameborder="0" ></iframe>
  function fillInEmbedURLInFullURLPopup(fullURL, cssIdOfTextFieldToFill) {
    document.getElementById('embedCodeCheckbox').checked = true; // this will be true if isn't already

    var embedText =
      '<iframe width="100%" height="240" src="' +
      fullURL +
      '" frameborder="0" allow="fullscreen" ></iframe>	';

    var textField = /** @type {HTMLInputElement} */ (
      document.getElementById(cssIdOfTextFieldToFill)
    );
    textField.value = embedText;

    // select the URL for copy/paste
    textField.focus();
    textField.select();
  }

  root.embedCodeCheckboxChanged = function () {
    if (document.getElementById('embedCodeCheckbox').checked) {
      fillInEmbedURLInFullURLPopup(get_FullURLForPage('display'), 'fullURLPopupTextField');
    } else {
      root.fillInFullURLInFullURLPopup(); // the plain link again
    }
  };

  // The groove the bare editor page (and the g logo) opens on, so the notes are there to see: 8th-note
  // hi-hats (all normal strokes, Mike's choice), an accented backbeat on the snare and the kick on 1 and 3, in 4/4 1/16
  // notes.
  var STARTER_GROOVE = {
    H: '|x-x-x-x-x-x-x-x-|',
    S: '|----O-------O---|',
    K: '|o-------o-------|',
  };
  var NOTE_VOICES = ['Stickings', 'H', 'S', 'K', 'T1', 'T2', 'T3', 'T4'];

  // A link with no notes in it opens on the starter groove when it is the bare editor (4/4, 1/16
  // notes, one measure), and otherwise on an empty grid, ready to write into, rather than the
  // default groove the URL parser fills in for missing voices.
  function withBlankGrooveIfNoNotes(encodedURLData) {
    var gu = root.myGrooveUtils;
    var hasNotes = NOTE_VOICES.some(function (voice) {
      return gu.getQueryVariableFromString(voice, false, encodedURLData) !== false;
    });
    if (hasNotes) return encodedURLData;
    var grooveData = gu.getGrooveDataFromUrlString(encodedURLData);
    var query = encodedURLData && encodedURLData !== '?' ? encodedURLData + '&' : '?';
    if (isBareEditorShape(grooveData, grooveData.timeDivision == 16)) {
      return query + 'H=' + STARTER_GROOVE.H + '&S=' + STARTER_GROOVE.S + '&K=' + STARTER_GROOVE.K;
    }
    var empty = gu.GetEmptyGroove(grooveData.notesPerMeasure, grooveData.numberOfMeasures);
    return query + 'H=' + empty + '&S=' + empty + '&K=' + empty;
  }

  // 4/4, one measure (and, if asked, 1/16 notes): the shape the starter groove lives in
  function isBareEditorShape(grooveData, isSixteenths) {
    return (
      grooveData.numBeats == 4 &&
      grooveData.noteValue == 4 &&
      grooveData.numberOfMeasures == 1 &&
      isSixteenths
    );
  }

  // applyPermutation: also take the permutation mode from the link (page load, undo/redo); grooves
  // picked from the library leave the current permutation mode as it is
  // noteMemory: the note memory to go with the groove (undo / redo); a new groove starts with none
  function set_Default_notes(encodedURLData, applyPermutation, noteMemory) {
    class_loading_groove = true;
    try {
      putGrooveIn(encodedURLData, applyPermutation, noteMemory);
    } finally {
      class_loading_groove = false;
    }
    updateSheetMusic(); // the sheet music and the link (one undo step), with all of the groove in it
  }

  function putGrooveIn(encodedURLData, applyPermutation, noteMemory) {
    closeBeatChooser(); // (open over the groove being replaced: undo / redo by keyboard)
    class_note_memory = noteMemory || null;
    var myGrooveData = root.myGrooveUtils.getGrooveDataFromUrlString(encodedURLData);
    // a groove in another time signature or subdivision lays the grid out again even when its measures have
    // as many notes (2/4 1/16 and 4/4 1/8; 4/4 and 2/2): its labels, grouping and subdivision come from it
    var gridChanged =
      myGrooveData.numBeats != class_num_beats_per_measure ||
      myGrooveData.noteValue != class_note_value_per_measure ||
      myGrooveData.timeDivision != class_time_division;

    class_num_beats_per_measure = myGrooveData.numBeats; // TimeSigTop
    class_note_value_per_measure = myGrooveData.noteValue; // TimeSigBottom

    // a custom measure's patterns (or none): a different set lays the grid out again
    var customChanged =
      JSON.stringify(myGrooveData.customBeats) !== JSON.stringify(class_custom_beats);
    class_custom_beats = myGrooveData.customBeats
      ? myGrooveData.customBeats.map(function (pattern) {
          return pattern.slice();
        })
      : null;
    class_custom_same = myGrooveData.customBeatsSame;

    if (
      myGrooveData.notesPerMeasure != class_notes_per_measure ||
      class_number_of_measures != myGrooveData.numberOfMeasures ||
      customChanged ||
      gridChanged
    ) {
      class_number_of_measures = myGrooveData.numberOfMeasures;
      changeDivisionWithNotes(myGrooveData.timeDivision);
    }

    root.expandAuthoringViewWhenNecessary(class_notes_per_measure, class_number_of_measures);

    // before anything below can update the URL (tempo, metronome, ...), so that it never records the
    // old permutation options under the new notes
    if (applyPermutation)
      setPermutationFromGrooveData(myGrooveData.permutation, myGrooveData.permutationOptions);

    // a permutation works on one measure: a groove of more put in during one (a link or Undo with one, a groove
    // picked from the library while one is on) keeps its first measure, as choosing a permutation does (the other
    // measures' notes used to be squeezed into it)
    if (class_permutation_type != 'none')
      while (class_number_of_measures > 1) root.closeMeasureButtonClick(2);
    var kept = function (notes) {
      return class_number_of_measures < myGrooveData.numberOfMeasures
        ? notes.slice(0, class_notes_per_measure * class_number_of_measures)
        : notes;
    };

    setNotesFromABCArray('Stickings', kept(myGrooveData.sticking_array), class_number_of_measures);
    setNotesFromABCArray('H', kept(myGrooveData.hh_array), class_number_of_measures);
    setNotesFromABCArray('T1', kept(myGrooveData.toms_array[0]), class_number_of_measures);
    setNotesFromABCArray('T4', kept(myGrooveData.toms_array[3]), class_number_of_measures);
    setNotesFromABCArray('S', kept(myGrooveData.snare_array), class_number_of_measures);
    setNotesFromABCArray('K', kept(myGrooveData.kick_array), class_number_of_measures);

    // shown or hidden as the groove has them (Undo after Toms or Stickings on hides them again)
    root.showHideToms(true, Boolean(myGrooveData.showToms), true);

    root.stickingsShowHide(true, Boolean(myGrooveData.showStickings), true);

    document.getElementById('tuneTitle').value = myGrooveData.title;

    document.getElementById('tuneAuthor').value = myGrooveData.author;

    document.getElementById('tuneComments').value = myGrooveData.comments;

    var exerciseField = /** @type {HTMLInputElement} */ (document.getElementById('tuneExercise'));
    if (exerciseField) exerciseField.value = myGrooveData.exerciseNumber || '';

    root.myGrooveUtils.setTempo(myGrooveData.tempo);

    root.myGrooveUtils.setSwing(myGrooveData.swingPercent);

    root.setMetronomeFrequency(myGrooveData.metronomeFrequency);

    root.setDrumKit(myGrooveData.drumKit, true);
  }

  // a groove from the library keeps the permutation mode on screen
  root.loadNewGroove = function (encodedURLData) {
    startNoteKeysOnOne();
    class_permutation_options_by_type = {}; // a different groove starts with the default options
    set_Default_notes(encodedURLData, false);
    unmuteAllRows();
  };

  function getABCDataWithLineEndings() {
    var myABC = document.getElementById('ABCsource').value;

    // add proper line endings for windows
    myABC = myABC.replace(/\r?\n/g, '\r\n');

    return myABC;
  }

  root.saveABCtoFile = function () {
    var myABC = getABCDataWithLineEndings();

    var myURL = 'data:text/plain;charset=utf-8;base64,' + btoa(myABC);

    console.log('Use "Save As" to save the new page to a local file');
    window.open(myURL);
  };

  // change the base division to something else.
  // eg  16th to 8ths or   32nds to 8th note triplets
  // need to re-layout the html notes, change any globals and then reinitialize
  //
  // OMG this needs to be refactored really bad.   There is a GrooveData struct from groove utils that
  //      would make this whole thing much easier.  :(
  function changeDivisionWithNotes(newDivision, Stickings, HH, Tom1, Tom4, Snare, Kick) {
    var oldDivision = class_time_division;
    var wasStickingsVisable = isStickingsVisible();
    var wasTomsVisable = isTomsVisible();

    class_time_division = newDivision;
    class_notes_per_measure = root.myGrooveUtils.calc_notes_per_measure(
      class_time_division,
      class_num_beats_per_measure,
      class_note_value_per_measure
    );

    var mutes = mutedRows(); // (kept through the new grid)
    var newHTML = '';
    for (var cur_measure = 1; cur_measure <= class_number_of_measures; cur_measure++) {
      newHTML += root.HTMLforStaffContainer(
        cur_measure,
        (cur_measure - 1) * class_notes_per_measure
      );
    }

    // rewrite the HTML for the HTML note grid
    document.getElementById('measureContainer').innerHTML = newHTML;
    restoreMutes(mutes);
    syncGridStateClasses();
    relabelSnareForKit();

    // change the Permutation options too
    newHTML = root.HTMLforPermutationOptions();
    document.getElementById('PermutationOptions').innerHTML = newHTML;

    if (wasStickingsVisable) root.stickingsShowHide(true, true, true);

    if (wasTomsVisable) root.showHideToms(true, true, true);

    // a kick or snare permutation's row stays hidden in the new grid (choosing one removes the other measures,
    // which lays the grid out again; so does a new subdivision)
    if (class_permutation_type == 'kick_16ths' || class_permutation_type == 'snare_16ths') {
      showHideCSS_ClassVisibility('.kick-container', true, class_permutation_type != 'kick_16ths');
      showHideCSS_ClassVisibility(
        '.snare-container',
        true,
        class_permutation_type != 'snare_16ths'
      );
    }

    // now set the right notes on and off
    if (Stickings && HH && Tom1 && Tom4 && Snare && Kick) {
      setNotesFromURLData('Stickings', Stickings, class_number_of_measures);
      setNotesFromURLData('H', HH, class_number_of_measures);
      setNotesFromURLData('T1', Tom1, class_number_of_measures);
      setNotesFromURLData('T4', Tom4, class_number_of_measures);
      setNotesFromURLData('S', Snare, class_number_of_measures);
      setNotesFromURLData('K', Kick, class_number_of_measures);
    }

    // un-highlight the old div (a custom measure's grid is 1/32's: either may have been chosen)
    unselectButton(document.getElementById('subdivision_' + oldDivision + 'ths'));
    unselectButton(document.getElementById('subdivision_customths'));

    // highlight the new div
    unselectButton(document.getElementById('subdivision_' + class_time_division + 'ths'));
    selectButton(document.getElementById('subdivision_' + currentDivisionChoice() + 'ths'));
    syncTripletClick();

    // This may disable or enable the menu
    setupPermutationMenu();

    // may turn on or off triplets and 1/4 or 1/8th notes based on time signature
    root.setTimeDivisionSelectionOnOrOff();

    // change the time label
    root.setTimeSigLabel();

    // enable or disable swing (a custom measure has none)
    root.myGrooveUtils.swingEnabled(
      root.myGrooveUtils.doesDivisionSupportSwing(newDivision) && !usingCustomMeasure()
    );

    fitCustomMeasureToScreen();
  }

  // A custom measure can be wider than a 1/16 measure (a 1/32 beat has eight places): on any screen its grid
  // shrinks to fit the card, as the smaller phones' grids do, down to 60%; past that it scrolls sideways, as 1/32
  // notes do. Any other grid keeps the stylesheet's size. Then each beat label is put over its notes.
  function fitCustomMeasureToScreen() {
    fitCustomGrid();
    placeBeatLabels();
  }

  // Each custom beat's label over the middle of its beat's notes. The spaces between the labels' spots are the
  // notes' own (viewHtml.js), which lines them up at full size; a zoomed grid (smaller phones) rounds the two
  // differently, so each label is measured against its notes and nudged into place.
  function placeBeatLabels() {
    if (!usingCustomMeasure()) return;
    var container = document.getElementById('measureContainer');
    var zoom = (container && parseFloat(getComputedStyle(container).zoom)) || 1;
    var placesPerBeat = class_notes_per_measure / class_num_beats_per_measure;
    document.querySelectorAll('.beatLabel').forEach(function (element) {
      var label = /** @type {HTMLElement} */ (element);
      var which = /^beatLabel(\d+)_(\d+)$/.exec(label.id);
      if (!which) return;
      var first = Number(which[1]) * class_notes_per_measure + Number(which[2]) * placesPerBeat;
      var left = Infinity;
      var right = -Infinity;
      for (var k = 0; k < placesPerBeat; k++) {
        var cell = document.getElementById('hi-hat' + (first + k));
        if (!cell || cell.classList.contains('customUnused')) continue;
        var box = cell.getBoundingClientRect();
        left = Math.min(left, box.left);
        right = Math.max(right, box.right);
      }
      if (left === Infinity) return;
      label.style.marginLeft = '';
      var at = label.getBoundingClientRect();
      var off = (left + right) / 2 - (at.left + at.width / 2);
      if (Math.abs(off) >= 0.5) label.style.marginLeft = off / zoom + 'px';
    });
  }

  function fitCustomGrid() {
    var container = document.getElementById('measureContainer');
    var card = document.getElementById('musicalInput');
    if (!container || !card) return;
    container.style.zoom = '';
    if (!usingCustomMeasure()) return; // (any screen: an iPad held sideways scrolled a measure with a 1/32 beat)
    var cardStyle = getComputedStyle(card);
    var padding = parseFloat(cardStyle.paddingLeft) + parseFloat(cardStyle.paddingRight);
    var zoom = parseFloat(getComputedStyle(container).zoom) || 1;
    // what the card would scroll (the add-measure button included), shrunk away; checked again, as text and
    // borders do not shrink quite evenly
    for (var tries = 0; tries < 3 && card.scrollWidth > card.clientWidth && zoom > 0.6; tries++) {
      var fit = (card.clientWidth - padding) / (card.scrollWidth - padding);
      zoom = Math.max(0.6, Math.floor(zoom * fit * 100) / 100);
      container.style.zoom = String(zoom);
    }
  }

  root.expandAuthoringViewWhenNecessary = function (numNotesPerMeasure, numberOfMeasures) {
    // set the size of the musicalInput authoring element based on the number of notes
    if (
      numNotesPerMeasure > 16 ||
      (numNotesPerMeasure > 4 && class_number_of_measures > 1) ||
      class_number_of_measures > 2
    ) {
      addOrRemoveKeywordFromClassById('musicalInput', 'expanded', true);
    } else {
      addOrRemoveKeywordFromClassById('musicalInput', 'expanded', false);
    }
  };

  // change the base division to something else.
  // eg  16th to 8ths or   32nds to 8th note triplets
  // need to re-layout the html notes, change any globals and then reinitialize
  var have_shown_mixed_division_message = false;

  // A notice in GrooveScribe's own message box (#messageModal in index.html, styled like the other
  // dialogs), or the browser's alert() on a page without one.
  function showMessage(title, text) {
    var modal = document.getElementById('messageModal');
    if (!modal) {
      window.alert(text);
      return;
    }
    document.getElementById('messageModalTitle').textContent = title;
    document.getElementById('messageModalText').textContent = text;
    modal.classList.add('open');
    document.getElementById('messageModalOK').focus();
  }
  // Places per measure of the note memory: 840 per quarter note, which every subdivision's places
  // divide (8 for 32nds, 12 for the triplet grid, 5 for quintuplets, 7 for septuplets).
  function noteMemoryPlacesPerMeasure() {
    return (3360 * class_num_beats_per_measure) / class_note_value_per_measure;
  }

  var NOTE_MEMORY_VOICES = {
    Stickings: function (i) {
      return get_sticking_state(i, 'URL');
    },
    HH: function (i) {
      return get_hh_state(i, 'URL');
    },
    Tom1: function (i) {
      return get_tom_state(i, 1, 'URL');
    },
    Tom4: function (i) {
      return get_tom_state(i, 4, 'URL');
    },
    Snare: function (i) {
      return get_snare_state(i, 'URL');
    },
    Kick: function (i) {
      return get_kick_state(i, 'URL');
    },
  };

  // The note memory with the grid as it is now written into it: every place the grid shows is
  // taken from the grid (a note, or a rest that clears the memory there); the memory keeps the
  // notes at places the grid has none for. A memory from another time signature or number of
  // measures is dropped.
  function noteMemoryAfterView() {
    var old = class_note_memory;
    var usable =
      old &&
      old.numBeats == class_num_beats_per_measure &&
      old.noteValue == class_note_value_per_measure &&
      old.numberOfMeasures == class_number_of_measures;
    var memory = {
      numBeats: class_num_beats_per_measure,
      noteValue: class_note_value_per_measure,
      numberOfMeasures: class_number_of_measures,
      voices: {},
    };
    var step = noteMemoryPlacesPerMeasure() / class_notes_per_measure;
    var total = class_notes_per_measure * class_number_of_measures;
    Object.keys(NOTE_MEMORY_VOICES).forEach(function (voice) {
      var notes = usable ? Object.assign({}, old.voices[voice]) : {};
      for (var i = 0; i < total; i++) {
        var place = memoryPlaceOf(i, step);
        if (place < 0) continue; // one of a custom beat's unused places: not on the grid
        var note = NOTE_MEMORY_VOICES[voice](i);
        if (note === '-') delete notes[place];
        else notes[place] = note;
      }
      memory.voices[voice] = notes;
    });
    return memory;
  }

  // the note memory's place for grid place i (step places of memory per grid place); in a custom measure
  // each beat's places are spread across its beat, and its unused places have none (-1)
  function memoryPlaceOf(i, step) {
    if (!class_custom_beats) return i * step;
    var measure = Math.floor(i / class_notes_per_measure);
    var place = customPlaceInTime(i % class_notes_per_measure, customPatternOf(measure));
    return place < 0 ? -1 : measure * noteMemoryPlacesPerMeasure() + place;
  }

  // The note memory moved to another time signature: every note keeps its place within its measure (in
  // time: places are 840 per quarter note whatever the signature), and those past the end of a shorter
  // measure are dropped. Call before class_num_beats_per_measure / class_note_value_per_measure change.
  function noteMemoryInTimeSignature(memory, newTop, newBottom) {
    var oldPerMeasure = (3360 * memory.numBeats) / memory.noteValue;
    var newPerMeasure = (3360 * newTop) / newBottom;
    var moved = {
      numBeats: newTop,
      noteValue: newBottom,
      numberOfMeasures: memory.numberOfMeasures,
      voices: {},
    };
    Object.keys(memory.voices).forEach(function (voice) {
      var notes = {};
      Object.keys(memory.voices[voice]).forEach(function (key) {
        var measure = Math.floor(Number(key) / oldPerMeasure);
        var place = Number(key) - measure * oldPerMeasure;
        if (place < newPerMeasure)
          notes[measure * newPerMeasure + place] = memory.voices[voice][key];
      });
      moved.voices[voice] = notes;
    });
    return moved;
  }

  // Rebuild the note memory measure by measure as the measures are added or removed: new measure
  // n takes the memory of old measure fromMeasures[n]. Call before class_number_of_measures changes.
  function rearrangeNoteMemory(fromMeasures) {
    var old = class_note_memory;
    if (
      !old ||
      old.numBeats != class_num_beats_per_measure ||
      old.noteValue != class_note_value_per_measure ||
      old.numberOfMeasures != class_number_of_measures
    ) {
      class_note_memory = null;
      return;
    }
    var perMeasure = noteMemoryPlacesPerMeasure();
    var memory = {
      numBeats: old.numBeats,
      noteValue: old.noteValue,
      numberOfMeasures: fromMeasures.length,
      voices: {},
    };
    Object.keys(old.voices).forEach(function (voice) {
      var oldNotes = old.voices[voice];
      var notes = {};
      for (var newMeasure = 0; newMeasure < fromMeasures.length; newMeasure++) {
        var shift = (newMeasure - fromMeasures[newMeasure]) * perMeasure;
        for (var key in oldNotes) {
          if (Math.floor(Number(key) / perMeasure) === fromMeasures[newMeasure])
            notes[Number(key) + shift] = oldNotes[key];
        }
      }
      memory.voices[voice] = notes;
    });
    class_note_memory = memory;
  }

  // The memory's notes written out on a grid of notesPerMeasure places per measure: each place
  // shows the note remembered at that moment, if any. patterns: the custom measures' notes per beat, when
  // the grid is a custom measure's (each beat's places spread across the beat, its unused places empty).
  function notesFromMemory(memory, notesPerMeasure, patterns) {
    var step = noteMemoryPlacesPerMeasure() / notesPerMeasure;
    var perMeasure = noteMemoryPlacesPerMeasure();
    var strings = {};
    Object.keys(memory.voices).forEach(function (voice) {
      var notes = '';
      for (var measure = 0; measure < class_number_of_measures; measure++) {
        notes += '|';
        for (var place = 0; place < notesPerMeasure; place++) {
          var note;
          if (patterns) {
            var pattern = patterns[Math.min(measure, patterns.length - 1)];
            var inTime = customPlaceInTime(place, pattern);
            note = inTime < 0 ? '' : memory.voices[voice][measure * perMeasure + inTime];
          } else note = memory.voices[voice][(measure * notesPerMeasure + place) * step];
          notes += note || '-';
        }
      }
      strings[voice] = notes + '|';
    });
    return strings;
  }

  // noteMemory: the notes to lay out, when the caller has them (a time signature change reads them before
  // the time signature changes); otherwise they are read from the grid as it is now
  root.changeDivision = function (newDivision, noteMemory) {
    if (newDivision === 'custom') {
      changeToCustomMeasure(noteMemory);
      return;
    }
    if (newDivision == 48 && !have_shown_mixed_division_message) {
      have_shown_mixed_division_message = true;
      showMessage(
        'Mixed Division',
        'The Mixed subdivision lets you combine triplets and non-triplet notes in one measure. Set every 3rd note for 16ths and every 6th note for 8th notes.'
      );
    }

    var isNewDivisionTriplets = root.myGrooveUtils.isTripletDivision(newDivision);
    var newDivisionTupletSize = root.myGrooveUtils.oddTupletSize(newDivision); // 5, 7 or 0

    // check for incompatible odd time signature division   9/8 and 1/4notes for instance or 9/16 and 1/8notes
    if (((newDivision * class_num_beats_per_measure) / class_note_value_per_measure) % 1 != 0) {
      showMessage(
        'Subdivision not available',
        '1/' +
          newDivision +
          ' notes are disabled in ' +
          class_num_beats_per_measure +
          '/' +
          class_note_value_per_measure +
          ' time. This combination would result in a half note.'
      );
      return;
    }
    if (isNewDivisionTriplets && class_note_value_per_measure != 4) {
      showMessage(
        'Subdivision not available',
        'Triplets are disabled in ' +
          class_num_beats_per_measure +
          '/' +
          class_note_value_per_measure +
          ' time. Use x/4 time for triplets.'
      );
      return;
    }

    if (newDivisionTupletSize && class_note_value_per_measure != 4) {
      var tupletName = newDivisionTupletSize == 5 ? 'Quintuplets' : 'Septuplets';
      showMessage(
        'Subdivision not available',
        tupletName +
          ' are disabled in ' +
          class_num_beats_per_measure +
          '/' +
          class_note_value_per_measure +
          ' time. Use x/4 time for ' +
          tupletName.toLowerCase() +
          '.'
      );
      return;
    }

    // The new division shows every note written that it has a place for, including notes from an
    // earlier division that the current one could not show (16ths -> 8th triplets -> 16ths keeps
    // the whole 16th-note groove): see noteMemoryAfterView.
    class_note_memory = noteMemory || noteMemoryAfterView();
    var carried = notesFromMemory(
      class_note_memory,
      root.myGrooveUtils.calc_notes_per_measure(
        newDivision,
        class_num_beats_per_measure,
        class_note_value_per_measure
      )
    );

    // changing to another grid (straight / triplet / quintuplet / septuplet): reset the metronome
    // click, since it has different options
    if (fullGridDivision() !== root.myGrooveUtils.fullGridDivision(newDivision))
      root.resetMetronomeOptionsMenuOffsetClick();

    class_custom_beats = null; // (the notes above were read while the grid was still a custom one)

    root.expandAuthoringViewWhenNecessary(newDivision, class_number_of_measures);

    changeDivisionWithNotes(
      newDivision,
      carried.Stickings,
      carried.HH,
      carried.Tom1,
      carried.Tom4,
      carried.Snare,
      carried.Kick
    );

    updateSheetMusic();
  };

  // Custom (the sidebar's Custom Measure tile, Groove Info's "Custom measure"): every beat its own subdivision.
  // It starts as the subdivision it replaces (1/16 notes: four 1/16 places a beat), so the groove stays as it
  // was; already in one (a new time signature), each measure keeps its pattern, a beat longer or shorter.
  function changeToCustomMeasure(noteMemory) {
    if (class_note_value_per_measure != 4) {
      showMessage(
        'Subdivision not available',
        'Custom measures are disabled in ' +
          class_num_beats_per_measure +
          '/' +
          class_note_value_per_measure +
          ' time. Use x/4 time for custom measures.'
      );
      return;
    }
    class_note_memory = noteMemory || noteMemoryAfterView();
    var patterns = [];
    for (var measure = 0; measure < class_number_of_measures; measure++) {
      patterns.push(
        class_custom_beats
          ? resizeCustomPattern(customPatternOf(measure), class_num_beats_per_measure)
          : customPatternForDivision(class_time_division, class_num_beats_per_measure)
      );
    }
    if (!class_custom_beats) class_custom_same = false; // each measure its own pattern (Mike)
    if (fullGridDivision() !== root.myGrooveUtils.fullGridDivision(CUSTOM_DIVISION))
      root.resetMetronomeOptionsMenuOffsetClick();
    applyCustomBeats(patterns);
  }

  // ---- the beat chooser (#beatChooser in index.html; Mike's design, option A): a tap on a beat's label over the
  // note grid opens it under the label; a choice changes the beat (and closes it, as any menu item does); "Same in
  // every measure" turns on or off without closing it. Esc or a click elsewhere closes it.
  root.beatLabelClick = function (event, measure, beat) {
    // this tap must not reach the page's "a click elsewhere closes the menu" (which a quick earlier choice can
    // leave set): it would close the chooser it opens
    if (event) event.stopPropagation();
    if (!class_custom_beats) return;
    var chooser = document.getElementById('beatChooser');
    if (!chooser) return;
    class_custom_chooser = { measure: measure, beat: beat };
    showBeatChooserState();
    var label = /** @type {HTMLElement} */ (event.currentTarget || event.target);
    var at = label.getBoundingClientRect();
    chooser.style.display = 'block'; // to measure it
    var width = chooser.offsetWidth;
    var screenWidth = document.documentElement.clientWidth;
    chooser.style.left =
      Math.max(8, Math.min(at.left + at.width / 2 - width / 2, screenWidth - width - 8)) + 'px';
    chooser.style.top = at.bottom + 8 + 'px';
    root.myGrooveUtils.showContextMenu(chooser); // moves it up if it would run off the screen
  };

  // the chooser's title, its chosen subdivision (blue) and its "Same in every measure" tick, for the beat it is open for
  function showBeatChooserState() {
    var target = class_custom_chooser;
    var chooser = document.getElementById('beatChooser');
    if (!target || !chooser || !class_custom_beats) return;
    var notesPerBeat = customPatternOf(target.measure)[target.beat];
    var title = 'Beat ' + (target.beat + 1);
    if (!class_custom_same && class_number_of_measures > 1)
      title = 'Measure ' + (target.measure + 1) + ' · ' + title;
    document.getElementById('beatChooserTitle').textContent = title;
    chooser.querySelectorAll('.beatChoice').forEach(function (choice) {
      var chosen = Number(/** @type {HTMLElement} */ (choice).dataset.notes) === notesPerBeat;
      choice.classList.toggle('selected', chosen);
      choice.setAttribute('aria-pressed', String(chosen));
      choice.setAttribute(
        'title',
        customBeatName(Number(/** @type {HTMLElement} */ (choice).dataset.notes), true)
      );
    });
    var same = document.getElementById('beatChooserSame');
    same.classList.toggle('on', class_custom_same);
    same.setAttribute('aria-pressed', String(class_custom_same));
  }

  // Esc: close the beat chooser, if it is open (true when it was)
  function closeBeatChooser() {
    var chooser = document.getElementById('beatChooser');
    class_custom_chooser = null;
    if (!chooser || chooser.style.display !== 'block') return false;
    root.myGrooveUtils.hideContextMenu(chooser);
    return true;
  }

  // a choice in the chooser: the beat's new subdivision (every measure's, with "Same in every measure"), the notes
  // kept where it has a place for them: one undo step
  root.customBeatChoose = function (notesPerBeat) {
    var target = class_custom_chooser;
    closeBeatChooser(); // (a click elsewhere closes it too, but only from 100ms after it opened)
    if (!target || !class_custom_beats || !class_custom_beats[target.measure]) return;
    if (target.beat >= class_custom_beats[target.measure].length) return; // (the measure has fewer beats now)
    if (customPatternOf(target.measure)[target.beat] === notesPerBeat) return;
    class_note_memory = noteMemoryAfterView();
    applyCustomBeats(withBeatSubdivision(target.measure, target.beat, notesPerBeat));
  };

  // "Same in every measure": on, every measure takes the pattern of the measure the chooser is open for; off, a
  // beat changed changes in its own measure only (the link records which)
  root.customSameToggle = function (event) {
    if (event) event.stopPropagation(); // the chooser stays open
    var target = class_custom_chooser;
    if (!target || !class_custom_beats) return;
    class_custom_same = !class_custom_same;
    var pattern = customPatternOf(target.measure);
    var differ = class_custom_beats.some(function (other) {
      return other.join('') !== pattern.join('');
    });
    if (class_custom_same && differ) {
      class_note_memory = noteMemoryAfterView();
      applyCustomBeats(
        class_custom_beats.map(function () {
          return pattern.slice();
        })
      );
    } else updateSheetMusic(); // the link: one pattern, or one per measure
    showBeatChooserState();
  };

  // the custom patterns with one beat's subdivision changed: in its measure, or in every measure while "Same in
  // every measure" is on
  function withBeatSubdivision(measure, beat, notesPerBeat) {
    return class_custom_beats.map(function (pattern, m) {
      var changed = pattern.slice();
      if (class_custom_same || m === measure) changed[beat] = notesPerBeat;
      return changed;
    });
  }

  // Lay the grid out for these custom patterns (one per measure) with the notes in the note memory, each
  // where its beat has a place for it (the memory keeps the others, so changing a beat back brings them back),
  // and redraw: one undo step. Read the memory (class_note_memory) first.
  function applyCustomBeats(patterns, dontRedraw) {
    var carried = notesFromMemory(
      class_note_memory,
      root.myGrooveUtils.calc_notes_per_measure(
        CUSTOM_DIVISION,
        class_num_beats_per_measure,
        class_note_value_per_measure
      ),
      patterns
    );
    class_custom_beats = patterns;
    root.expandAuthoringViewWhenNecessary(CUSTOM_DIVISION, class_number_of_measures);
    changeDivisionWithNotes(
      CUSTOM_DIVISION,
      carried.Stickings,
      carried.HH,
      carried.Tom1,
      carried.Tom4,
      carried.Snare,
      carried.Kick
    );
    if (!dontRedraw) updateSheetMusic();
  }

  // public function
  // function to create HTML for the music staff and notes.   We usually want more than one of these
  // baseIndex is the index for the css labels "staff-container1, staff-container2"
  // indexStartForNotes is the index for the note ids.
  // With a Pad kit the snare row is the practice pad: its row name and its menus say "Pad"
  function relabelSnareForKit() {
    var pad = document.documentElement.classList.contains('padKit');
    var word = pad ? 'Pad' : 'Snare';
    document.querySelectorAll('.snare-label').forEach(function (el) {
      el.textContent = word;
    });
    var texts = [
      ['#snareContextMenu li[onclick*="normal"]', word + ' Normal'],
      ['#snareContextMenu li[onclick*="accent"]', word + ' Accent'],
    ];
    texts.forEach(function (t) {
      var el = document.querySelector(t[0]);
      if (el) el.innerHTML = t[1];
    });
  }

  root.HTMLforStaffContainer = function (baseindex, indexStartForNotes) {
    return _view.buildStaffContainerHTML(baseindex, indexStartForNotes, {
      customBeats: customPatternOf(baseindex - 1), // a custom measure's notes per beat, or null
      notesPerMeasure: class_notes_per_measure,
      numBeatsPerMeasure: class_num_beats_per_measure,
      noteValuePerMeasure: class_note_value_per_measure,
      numberOfMeasures: class_number_of_measures,
      noteGrouping: root.myGrooveUtils.noteGroupingSize(
        class_notes_per_measure,
        class_num_beats_per_measure,
        class_note_value_per_measure
      ),
    });
  };

  // a click on a permutation option checkbox
  root.permutationOptionClick = function (event) {
    var optionId = event.target.id;
    var checkbox = /** @type {HTMLInputElement} */ (document.getElementById(optionId));
    var OnElseOff = checkbox.checked;

    for (var i = 1; i < 5; i++) {
      var subOption = optionId + '_sub' + i;

      checkbox = /** @type {HTMLInputElement} */ (document.getElementById(subOption));
      if (checkbox) checkbox.checked = OnElseOff;
    }

    root.refresh_ABC();
  };

  // a click on a permutation sub option checkbox
  root.permutationSubOptionClick = function (event) {
    var optionId = event.target.id;
    var checkbox = /** @type {HTMLInputElement} */ (document.getElementById(optionId));
    var OnElseOff = checkbox.checked;

    if (OnElseOff) {
      // only do this if turning a sub option on
      // remove the "_sub" and the number on the end (the last char)
      var mainOption = optionId.replace('_sub', '').slice(0, -1);

      checkbox = /** @type {HTMLInputElement} */ (document.getElementById(mainOption));
      if (checkbox) checkbox.checked = true;
    }

    root.refresh_ABC();
  };

  // public function
  // function to create HTML for the music staff and notes.   We usually want more than one of these
  // baseIndex is the index for the css labels "staff-container1, staff-container2"
  // indexStartForNotes is the index for the note ids.
  root.HTMLforPermutationOptions = function () {
    return _view.buildPermutationOptionsHTML(class_permutation_type, usingTriplets());
  };
} // end of class

export { GrooveWriter };
