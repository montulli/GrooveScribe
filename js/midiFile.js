// MIDI-file generation (Step 2 extraction from groove_utils.js). Builds a
// data:audio/midi URL from grooveData. Takes a GrooveUtils instance (gu) for
// the note-scaling / triplet / metronome helpers; GrooveUtils delegates here.
// Uses the jsmidgen `Midi` window global (provided by the vendored classic script).

import {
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
  constant_ABC_T1_Normal,
  constant_ABC_T2_Normal,
  constant_ABC_T3_Normal,
  constant_ABC_T4_Normal,
  constant_NUMBER_OF_TOMS,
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
  constant_OUR_MIDI_METRONOME_1,
  constant_OUR_MIDI_METRONOME_NORMAL,
  constant_OUR_MIDI_METRONOME_SILENT,
  constant_TRIPLET_CLICK,
  constant_OUR_MIDI_VOICE_1,
  constant_OUR_MIDI_VOICE_COUNT,
  constant_OUR_MIDI_SNARE_ACCENT,
  constant_OUR_MIDI_SNARE_BUZZ,
  constant_OUR_MIDI_SNARE_DRAG,
  constant_OUR_MIDI_SNARE_FLAM,
  constant_OUR_MIDI_SNARE_GHOST,
  constant_OUR_MIDI_SNARE_NORMAL,
  constant_OUR_MIDI_SNARE_XSTICK,
  constant_OUR_MIDI_TOM1_NORMAL,
  constant_OUR_MIDI_TOM2_NORMAL,
  constant_OUR_MIDI_TOM3_NORMAL,
  constant_OUR_MIDI_TOM4_NORMAL,
  constant_OUR_MIDI_VELOCITY_ACCENT,
  constant_OUR_MIDI_VELOCITY_GHOST,
  constant_OUR_MIDI_VELOCITY_NORMAL,
} from './constants.js';
import {
  isTripletDivision,
  isTripletDivisionFromNotesPerMeasure,
  oddTupletSize,
  oddTupletSizeFromNotesPerMeasure,
  scaleNoteArrayToFullSize,
} from './musicMath.js';
import { customStepsPerBeat, spreadCustomMeasure } from './customMeasure.js';

// Mike's count (js/mikesCount.js): his voice says the beat number in place of the click on a beat, when it is chosen
// and ready; never in a downloaded MIDI file (general_MIDI), where notes 78 on are other drums
function voiceNoteForBeat(gu, beat, midi_output_type) {
  if (midi_output_type == 'general_MIDI' || !gu.useMikesCount || !gu.useMikesCount()) return false;
  if (beat < 1 || beat > constant_OUR_MIDI_VOICE_COUNT) return false;
  return constant_OUR_MIDI_VOICE_1 + beat - 1;
}

export function MIDI_build_midi_url_count_in_track(gu, timeSigTop, timeSigBottom) {
  var midiFile = new Midi.File();
  var midiTrack = new Midi.Track();
  midiFile.addTrack(midiTrack);

  midiTrack.setTempo(gu.getTempo());
  midiTrack.setInstrument(0, 0x13);

  // start of midi track
  // Some sort of bug in the midi player makes it skip the first note without a blank
  midiTrack.addNoteOff(9, 60, 1); // add a blank note for spacing

  // one beat of the time signature: a half note over x/2, a quarter note (128) over x/4, an 8th over x/8 ...
  var noteDelay = 512 / timeSigBottom;

  // add count in: always in Mike's voice, "1, 2, 3, 4" (Mike's choice), once his numbers are loaded (Count in
  // loads them); the click until then, and past beat 15
  var voiceLoaded = Boolean(gu.mikesCountLoaded && gu.mikesCountLoaded());
  for (var i = 0; i < timeSigTop; i++) {
    var countNote =
      (voiceLoaded && i < constant_OUR_MIDI_VOICE_COUNT && constant_OUR_MIDI_VOICE_1 + i) ||
      (i === 0 ? constant_OUR_MIDI_METRONOME_1 : constant_OUR_MIDI_METRONOME_NORMAL);
    midiTrack.addNoteOn(9, countNote, 0, constant_OUR_MIDI_VELOCITY_NORMAL);
    midiTrack.addNoteOff(9, countNote, noteDelay);
  }

  var midi_url = 'data:audio/midi;base64,' + btoa(midiFile.toBytes());

  return midi_url;
}

/**
 * Where a place falls in time within one swing pair (a long note then a short one), in ticks
 * from the pair's start: places in the pair's first half are stretched by the swing, those in
 * its second half squeezed, so the pair keeps its length.
 * @param {number} place 0 to 2 * placesPerUnit, the place within the pair
 * @param {number} placesPerUnit places in each half of the pair
 * @param {number} swing 0 to 1
 * @param {number} ticksPerPlace the straight length of one place
 * @returns {number}
 */
function swungTime(place, placesPerUnit, swing, ticksPerPlace) {
  if (place <= placesPerUnit) return place * ticksPerPlace * (1 + swing);
  return (
    placesPerUnit * ticksPerPlace * (1 + swing) +
    (place - placesPerUnit) * ticksPerPlace * (1 - swing)
  );
}

export function MIDI_from_HH_Snare_Kick_Arrays(
  gu,
  midiTrack,
  HH_Array,
  Snare_Array,
  Kick_Array,
  Toms_Array,
  midi_output_type,
  metronome_frequency,
  num_notes,
  num_notes_for_swing,
  swing_percentage,
  timeSigTop,
  timeSigBottom,
  customPattern
) {
  /** @type {number | false} */
  var prev_hh_note = 46; // default to open hi-hat so that the first hi-hat note also mutes any previous hh open.
  var midi_channel = 9; // percussion

  if (swing_percentage < 0 || swing_percentage > 0.99) {
    console.log('Swing percentage out of range in GrooveUtils.MIDI_from_HH_Snare_Kick_Arrays');
    swing_percentage = 0;
  }

  // start of midi track
  // Some sort of bug in the midi player makes it skip the first note without a blank
  if (midiTrack.events.length < 4) {
    midiTrack.addNoteOff(midi_channel, 60, 1); // add a blank note for spacing
  }

  // Each call writes one bar. Count them in the track, for Gap Click: every other bar has no click you
  // can hear. Its clicks become silent notes, so the beats still light up as the groove plays; a
  // downloaded MIDI file (general_MIDI) leaves them out, as another player would sound them.
  var barIndex = midiTrack.gsBarCount || 0;
  midiTrack.gsBarCount = barIndex + 1;
  var silentClicks = Boolean(gu.isMetronomeGapBar && gu.isMetronomeGapBar(barIndex));
  if (silentClicks && midi_output_type == 'general_MIDI') metronome_frequency = 0;

  // A custom measure (customMeasure.js): its notes spread out onto steps even in time, enough to the beat
  // for every place of every beat and every 1/16 note (60 for 1/16 + quints + 1/8 trip + 1/16 trip), so the
  // 1/8 and 1/16 clicks, and an offset click, land in time whatever the beat's subdivision. From there it
  // plays as any measure does; no swing.
  var customSteps = 0;
  if (customPattern) {
    customSteps = customStepsPerBeat([customPattern]);
    HH_Array = spreadCustomMeasure(HH_Array, customPattern, customSteps);
    Snare_Array = spreadCustomMeasure(Snare_Array, customPattern, customSteps);
    Kick_Array = spreadCustomMeasure(Kick_Array, customPattern, customSteps);
    if (Toms_Array)
      Toms_Array = Toms_Array.map(function (toms) {
        return spreadCustomMeasure(toms, customPattern, customSteps);
      });
    num_notes = customPattern.length * customSteps;
    swing_percentage = 0;
  }

  // 5 for quintuplets, 7 for septuplets, 0 otherwise
  var tupletSize = customSteps
    ? 0
    : oddTupletSizeFromNotesPerMeasure(num_notes, timeSigTop, timeSigBottom);
  var isTriplets =
    !customSteps &&
    !tupletSize &&
    isTripletDivisionFromNotesPerMeasure(num_notes, timeSigTop, timeSigBottom);
  var offsetClickStartBeat = gu.getMetronomeOptionsOffsetClickStartRotation(isTriplets);
  var delay_for_next_note = 0;

  if (tupletSize) {
    // quintuplets and septuplets have no e / & / a to start an offset click on, and no swing
    offsetClickStartBeat = '1';
    swing_percentage = 0;
  }

  for (var i = 0; i < num_notes; i++) {
    var duration = 0;

    if (customSteps) {
      // 128 ticks a beat over the steps, from the rounded running total: every beat exactly 128 ticks
      var step_in_beat = i % customSteps;
      duration =
        Math.round(((step_in_beat + 1) * 128) / customSteps) -
        Math.round((step_in_beat * 128) / customSteps);
    } else if (tupletSize) {
      // 128 ticks per quarter note over five places = 25.6 ticks (seven: 18.29). MIDI times are whole
      // ticks, so use the rounded running total (26, 25, 26, 25, 26 / 18, 19, 18, 18, 19, 18, 18):
      // every beat is exactly 128 ticks, no drift.
      var place_in_beat = i % tupletSize;
      duration =
        Math.round(((place_in_beat + 1) * 128) / tupletSize) -
        Math.round((place_in_beat * 128) / tupletSize);
    } else if (isTriplets) {
      // 48th-note triplets: 128 ticks per quarter note over 12 places = 10.666 ticks. MIDI times are
      // whole ticks, and jsmidgen drops the fraction of every delay it writes (10.666 -> 10, 42.66 -> 42),
      // which made each beat 126 ticks instead of 128 and triplet grooves play ~1.6% fast. Use the
      // rounded running total instead (11, 10, 11, 11, 10, 11, ...): every beat is exactly 128 ticks.
      var triplet_place = i % 12;
      duration =
        Math.round(((triplet_place + 1) * 128) / 12) - Math.round((triplet_place * 128) / 12);
    } else {
      duration = 16;
    }

    if (swing_percentage !== 0 && !isTriplets) {
      // swing effects the note placement of the e and the a.  (1e&a)
      // swing increases the distance between the 1 and the e ad shortens the distance between the e and the &
      // likewise the distance between the & and the a is increased and the a and the 1 is shortened
      //  So it sounds like this:   1-e&-a2-e&-a3-e&-a4-e&-a
      // MIDI times are whole ticks (jsmidgen drops fractions, which made every swung pair a tick or
      // two short and swing grooves play fast), so use the rounded running total within each pair:
      // every pair, and so every beat, keeps its exact length.
      var scaler = num_notes / num_notes_for_swing;
      var place_in_pair = i % (2 * scaler);
      // an odd bar (3/8, 5/8, 7/8 ...) ends on a note with no partner: it plays straight, so the bar keeps its length
      if (i - place_in_pair + 2 * scaler <= num_notes)
        duration =
          Math.round(swungTime(place_in_pair + 1, scaler, swing_percentage, duration)) -
          Math.round(swungTime(place_in_pair, scaler, swing_percentage, duration));
    } else if (swing_percentage !== 0) {
      var tripletScaler = num_notes / num_notes_for_swing;
      var val = i % (4 * tripletScaler);

      if (val < tripletScaler) {
        duration += duration * swing_percentage;
      } else if (val < tripletScaler * 2) {
        duration -= duration * swing_percentage;
      } else if (val < tripletScaler * 3) {
        duration += duration * swing_percentage;
      } else if (val < tripletScaler * 4) {
        duration -= duration * swing_percentage;
      }
    }

    // Metronome sounds.
    /** @type {number | false} */
    var metronome_note = false;
    var metronome_velocity = constant_OUR_MIDI_VELOCITY_ACCENT;
    if (metronome_frequency > 0) {
      var quarterNoteFrequency = isTriplets ? 12 : 8;
      var eighthNoteFrequency = isTriplets ? 6 : 4;
      var sixteenthNoteFrequency = 2;
      if (tupletSize) {
        // there is no 1/8 note place in a quintuplet or septuplet: 8th clicks fall on the beats,
        // and the 16th setting clicks every note of the group
        quarterNoteFrequency = tupletSize;
        eighthNoteFrequency = tupletSize;
        sixteenthNoteFrequency = 1;
      } else if (customSteps) {
        // a custom measure's steps: the clicks on the 1/8 and 1/16 notes, in time
        quarterNoteFrequency = customSteps;
        eighthNoteFrequency = customSteps / 2;
        sixteenthNoteFrequency = customSteps / 4;
      }

      var metronome_specific_index = i;
      switch (offsetClickStartBeat) {
        case '1':
          // default do nothing
          break;
        case 'E':
          if (isTriplets) console.log('OffsetClickStart error in MIDI_from_HH_Snare_Kick_Arrays');
          // shift by one sixteenth note
          metronome_specific_index -= sixteenthNoteFrequency;
          break;
        case 'AND':
          if (isTriplets) console.log('OffsetClickStart error in MIDI_from_HH_Snare_Kick_Arrays');
          // shift by two sixteenth notes
          metronome_specific_index -= 2 * sixteenthNoteFrequency;
          break;
        case 'A':
          if (isTriplets) console.log('OffsetClickStart error in MIDI_from_HH_Snare_Kick_Arrays');
          // shift by three sixteenth notes
          metronome_specific_index -= 3 * sixteenthNoteFrequency;
          break;
        case 'TI':
          if (!isTriplets) console.log('OffsetClickStart error in MIDI_from_HH_Snare_Kick_Arrays');
          // shift by one sixteenth note
          metronome_specific_index -= sixteenthNoteFrequency * 2;
          break;
        case 'TA':
          if (!isTriplets) console.log('OffsetClickStart error in MIDI_from_HH_Snare_Kick_Arrays');
          // shift by two sixteenth notes
          metronome_specific_index -= 2 * (sixteenthNoteFrequency * 2);
          break;
        default:
          console.log('bad case in MIDI_from_HH_Snare_Kick_Arrays');
          break;
      }

      if (metronome_specific_index >= 0) {
        // can go negative due to MetronomeOffsetClickStart shift above
        // Special sound on the one
        if (
          metronome_specific_index === 0 ||
          metronome_specific_index % (quarterNoteFrequency * timeSigTop * (4 / timeSigBottom)) === 0
        ) {
          metronome_note = constant_OUR_MIDI_METRONOME_1; // 1 count
        } else if (metronome_specific_index % quarterNoteFrequency === 0) {
          metronome_note = constant_OUR_MIDI_METRONOME_NORMAL; // standard metronome click
        }

        // Mike's count: his voice says the beat's number in place of the click (not with an offset click,
        // whose clicks are off the beat); the click still fills in the 1/8 or 1/16 notes between
        if (metronome_note && offsetClickStartBeat == '1') {
          var barLength = quarterNoteFrequency * timeSigTop * (4 / timeSigBottom);
          var beat = Math.floor((metronome_specific_index % barLength) / quarterNoteFrequency) + 1;
          metronome_note = voiceNoteForBeat(gu, beat, midi_output_type) || metronome_note;
        }

        if (!metronome_note && metronome_frequency == 8) {
          // 8th notes requested
          if (metronome_specific_index % eighthNoteFrequency === 0) {
            // click every 8th note
            metronome_note = constant_OUR_MIDI_METRONOME_NORMAL; // standard metronome click
          }
        } else if (!metronome_note && metronome_frequency == 16) {
          // 16th notes requested
          if (metronome_specific_index % sixteenthNoteFrequency === 0) {
            // click every 16th note
            metronome_note = constant_OUR_MIDI_METRONOME_NORMAL; // standard metronome click
            metronome_velocity = 25; // not as loud as the normal click
          }
        } else if (!metronome_note && metronome_frequency == constant_TRIPLET_CLICK && isTriplets) {
          // 8th note triplets requested ("Trip")
          if (metronome_specific_index % (quarterNoteFrequency / 3) === 0) {
            metronome_note = constant_OUR_MIDI_METRONOME_NORMAL;
            metronome_velocity = 25; // quieter, as the 16ths are, so the beat stands out of its three
          }
        }
      }

      if (metronome_note !== false) {
        //if(prev_metronome_note != false)
        //	midiTrack.addNoteOff(midi_channel, prev_metronome_note, 0);
        midiTrack.addNoteOn(
          midi_channel,
          silentClicks ? constant_OUR_MIDI_METRONOME_SILENT : metronome_note,
          delay_for_next_note,
          metronome_velocity
        );
        delay_for_next_note = 0; // zero the delay
        //prev_metronome_note = metronome_note;
      }
    }

    if (!gu.metronomeSolo) {
      // midiSolo means to play just the metronome
      var hh_velocity = constant_OUR_MIDI_VELOCITY_NORMAL;
      /** @type {number | false} */
      var hh_note = false;
      switch (HH_Array[i]) {
        case constant_ABC_HH_Normal: // normal
        case constant_ABC_HH_Close: // normal
          hh_note = constant_OUR_MIDI_HIHAT_NORMAL;
          break;
        case constant_ABC_HH_Accent: // accent
          if (midi_output_type == 'general_MIDI') {
            hh_note = constant_OUR_MIDI_HIHAT_NORMAL;
            hh_velocity = constant_OUR_MIDI_VELOCITY_ACCENT;
          } else {
            hh_note = constant_OUR_MIDI_HIHAT_ACCENT;
          }
          break;
        case constant_ABC_HH_Open: // open
          hh_note = constant_OUR_MIDI_HIHAT_OPEN;
          break;
        case constant_ABC_HH_Ride: // ride
          hh_note = constant_OUR_MIDI_HIHAT_RIDE;
          break;
        case constant_ABC_HH_Ride_Bell: // ride bell
          hh_note = constant_OUR_MIDI_HIHAT_RIDE_BELL;
          break;
        case constant_ABC_HH_Cow_Bell: // cow bell
          hh_note = constant_OUR_MIDI_HIHAT_COW_BELL;
          break;
        case constant_ABC_HH_Crash: // crash
          hh_note = constant_OUR_MIDI_HIHAT_CRASH;
          break;
        case constant_ABC_HH_Stacker: // stacker
          hh_note = constant_OUR_MIDI_HIHAT_STACKER;
          break;
        case constant_ABC_HH_Metronome_Normal: // Metronome beep
          hh_note = constant_OUR_MIDI_HIHAT_METRONOME_NORMAL;
          break;
        case constant_ABC_HH_Metronome_Accent: // Metronome beep
          hh_note = constant_OUR_MIDI_HIHAT_METRONOME_ACCENT;
          break;
        case false:
          break;
        default:
          console.log('Bad case in GrooveUtils.MIDI_from_HH_Snare_Kick_Arrays');
          break;
      }

      if (hh_note !== false) {
        // need to end hi-hat open notes else the hh open sounds horrible
        if (prev_hh_note !== false) {
          midiTrack.addNoteOff(midi_channel, prev_hh_note, delay_for_next_note);
          prev_hh_note = false;
          delay_for_next_note = 0; // zero the delay
        }
        midiTrack.addNoteOn(midi_channel, hh_note, delay_for_next_note, hh_velocity);
        delay_for_next_note = 0; // zero the delay

        // this if means that only the open hi-hat will get stopped on the next note
        if (HH_Array[i] == constant_ABC_HH_Open) prev_hh_note = hh_note;
      }

      var snare_velocity = constant_OUR_MIDI_VELOCITY_NORMAL;
      /** @type {number | false} */
      var snare_note = false;
      switch (Snare_Array[i]) {
        case constant_ABC_SN_Normal: // normal
          snare_note = constant_OUR_MIDI_SNARE_NORMAL;
          break;
        case constant_ABC_SN_Flam: // flam
          if (midi_output_type == 'general_MIDI') {
            snare_note = constant_OUR_MIDI_SNARE_NORMAL;
            snare_velocity = constant_OUR_MIDI_VELOCITY_ACCENT;
          } else {
            snare_note = constant_OUR_MIDI_SNARE_FLAM;
            snare_velocity = constant_OUR_MIDI_VELOCITY_NORMAL;
          }
          break;
        case constant_ABC_SN_Drag: // drag
          if (midi_output_type == 'general_MIDI') {
            snare_note = constant_OUR_MIDI_SNARE_NORMAL;
            snare_velocity = constant_OUR_MIDI_VELOCITY_ACCENT;
          } else {
            snare_note = constant_OUR_MIDI_SNARE_DRAG;
            snare_velocity = constant_OUR_MIDI_VELOCITY_NORMAL;
          }
          break;
        case constant_ABC_SN_Accent: // accent
          if (midi_output_type == 'general_MIDI') {
            snare_note = constant_OUR_MIDI_SNARE_NORMAL;
            snare_velocity = constant_OUR_MIDI_VELOCITY_ACCENT;
          } else {
            snare_note = constant_OUR_MIDI_SNARE_ACCENT; // custom note
          }
          break;
        case constant_ABC_SN_Ghost: // ghost
          if (midi_output_type == 'general_MIDI') {
            snare_note = constant_OUR_MIDI_SNARE_NORMAL;
            snare_velocity = constant_OUR_MIDI_VELOCITY_GHOST;
          } else {
            snare_note = constant_OUR_MIDI_SNARE_GHOST;
            snare_velocity = constant_OUR_MIDI_VELOCITY_GHOST;
          }
          break;
        case constant_ABC_SN_XStick: // xstick
          snare_note = constant_OUR_MIDI_SNARE_XSTICK;
          break;
        case constant_ABC_SN_Buzz: // xstick
          snare_note = constant_OUR_MIDI_SNARE_BUZZ;
          break;
        case false:
          break;
        default:
          console.log('Bad case in GrooveUtils.MIDI_from_HH_Snare_Kick_Arrays');
          break;
      }

      if (snare_note !== false) {
        //if(prev_snare_note != false)
        //	midiTrack.addNoteOff(midi_channel, prev_snare_note, 0);
        midiTrack.addNoteOn(midi_channel, snare_note, delay_for_next_note, snare_velocity);
        delay_for_next_note = 0; // zero the delay
        //prev_snare_note = snare_note;
      }

      /** @type {number | false} */
      var kick_note = false;
      /** @type {number | false} */
      var kick_splash_note = false;
      switch (Kick_Array[i]) {
        case constant_ABC_KI_Splash: // just HH Foot
          kick_splash_note = constant_OUR_MIDI_HIHAT_FOOT;
          break;
        case constant_ABC_KI_SandK: // Kick & HH Foot
          kick_splash_note = constant_OUR_MIDI_HIHAT_FOOT;
          kick_note = constant_OUR_MIDI_KICK_NORMAL;
          break;
        case constant_ABC_KI_Normal: // just Kick
          kick_note = constant_OUR_MIDI_KICK_NORMAL;
          break;
        case false:
          break;
        default:
          console.log('Bad case in GrooveUtils.MIDI_from_HH_Snare_Kick_Arrays');
          break;
      }
      if (kick_note !== false) {
        //if(prev_kick_note != false)
        //	midiTrack.addNoteOff(midi_channel, prev_kick_note, 0);
        midiTrack.addNoteOn(
          midi_channel,
          kick_note,
          delay_for_next_note,
          constant_OUR_MIDI_VELOCITY_NORMAL
        );
        delay_for_next_note = 0; // zero the delay
        //prev_kick_note = kick_note;
      }
      if (kick_splash_note !== false) {
        if (prev_hh_note !== false) {
          midiTrack.addNoteOff(midi_channel, prev_hh_note, delay_for_next_note);
          prev_hh_note = false;
          delay_for_next_note = 0; // zero the delay
        }
        //if(prev_kick_splash_note != false)
        //	midiTrack.addNoteOff(midi_channel, prev_kick_splash_note, 0);
        midiTrack.addNoteOn(
          midi_channel,
          kick_splash_note,
          delay_for_next_note,
          constant_OUR_MIDI_VELOCITY_NORMAL
        );
        delay_for_next_note = 0; // zero the delay
        //prev_kick_splash_note = kick_splash_note;
      }

      if (Toms_Array) {
        for (var which_array = 0; which_array < constant_NUMBER_OF_TOMS; which_array++) {
          /** @type {number | false} */
          var tom_note = false;
          if (Toms_Array[which_array][i] !== undefined) {
            switch (Toms_Array[which_array][i]) {
              case constant_ABC_T1_Normal: // Tom 1
                tom_note = constant_OUR_MIDI_TOM1_NORMAL; // midi code High tom 2
                break;
              case constant_ABC_T2_Normal: // Midi code Mid tom 1
                tom_note = constant_OUR_MIDI_TOM2_NORMAL;
                break;
              case constant_ABC_T3_Normal: // Midi code Mid tom 2
                tom_note = constant_OUR_MIDI_TOM3_NORMAL;
                break;
              case constant_ABC_T4_Normal: // Midi code Low Tom 1
                tom_note = constant_OUR_MIDI_TOM4_NORMAL;
                break;
              case false:
                break;
              default:
                console.log('Bad case in GrooveUtils.MIDI_from_HH_Snare_Kick_Arrays');
                break;
            }
          }
          if (tom_note !== false) {
            midiTrack.addNoteOn(
              midi_channel,
              tom_note,
              delay_for_next_note,
              constant_OUR_MIDI_VELOCITY_NORMAL
            );
            delay_for_next_note = 0; // zero the delay
          }
        }
      }
    } // end metronomeSolo

    delay_for_next_note += duration;
  }

  // a blank note for spacing: the rest of the bar after its last note. The whole of it -- the file's
  // first note comes one tick late (the blank the player needs, above), and endMidiTrack takes that tick
  // back once, from the file's last bar. (Taking it from every bar made each bar of a multi-bar groove one
  // tick short: 1023 ticks for two 4/4 bars, about 0.2% fast.)
  midiTrack.gsTrailingTicks = delay_for_next_note;
  if (delay_for_next_note) midiTrack.addNoteOff(0, 60, delay_for_next_note);
} // end of function

/**
 * After the last bar is written: the file's last blank note one tick shorter, so that with the one-tick
 * blank at its start the file is exactly its bars long and every bar starts exactly a bar after the last,
 * across the loop too.
 * @param {any} midiTrack
 */
export function endMidiTrack(midiTrack) {
  var trailing = midiTrack.gsTrailingTicks;
  if (typeof trailing !== 'number' || trailing <= 1) return;
  midiTrack.events.pop(); // the bar's blank note, added last by MIDI_from_HH_Snare_Kick_Arrays
  midiTrack.addNoteOff(0, 60, trailing - 1);
  midiTrack.gsTrailingTicks = trailing - 1;
}

/**
 * Swing moves the notes between the beat and the "&": at 1/16 notes that is the "e" and the "a".
 * A groove written at 1/16 notes with nothing smaller than 8th notes has no "e" or "a", so it
 * would not swing at all: such a groove swings its 8th notes (the "&"s) instead, as a drummer
 * means by swing. This says whether every note sits on an 8th-note place.
 *
 * @param {Array<Array<any>>} noteArrays full-size note arrays (any number of measures each);
 *   a place with no note is falsy
 * @param {number} notesPerMeasure places per measure in those arrays (32 for 4/4)
 * @param {number} numBeats the time signature's top number
 * @param {number} noteValue the time signature's bottom number
 * @returns {boolean}
 */
export function notesAreAllEighths(noteArrays, notesPerMeasure, numBeats, noteValue) {
  var step = notesPerMeasure / ((8 * numBeats) / noteValue); // places per 8th note
  if (step < 1 || step !== Math.floor(step)) return false;
  return noteArrays.every(function (notes) {
    for (var i = 0; i < notes.length; i++) {
      if (notes[i] && (i % notesPerMeasure) % step !== 0) return false;
    }
    return true;
  });
}

// The places per measure that swing counts in, as in the editor (writeMidiPassFromClickableUI): 16th notes at 1/16
// and 1/32, or 8th notes at 1/8 and in a groove with no notes smaller than 8th notes (see notesAreAllEighths).
// A measure of 3/4 has 12 16th notes, not 16.
function swingPlacesPerMeasure(myGrooveData, fullArrays, measure_notes, swing_percentage) {
  var division = myGrooveData.timeDivision;
  // (triplets, quintuplets and septuplets don't swing)
  if (swing_percentage <= 0 || isTripletDivision(division) || oddTupletSize(division))
    return division;
  var eighthsPerMeasure = (8 * myGrooveData.numBeats) / myGrooveData.noteValue;
  if (division < 16) return eighthsPerMeasure;
  var allNotes = fullArrays.slice();
  for (var t = 0; t < constant_NUMBER_OF_TOMS; t++) {
    allNotes.push(
      scaleNoteArrayToFullSize(
        myGrooveData.toms_array[t],
        myGrooveData.numberOfMeasures,
        myGrooveData.notesPerMeasure,
        myGrooveData.numBeats,
        myGrooveData.noteValue
      )
    );
  }
  return notesAreAllEighths(allNotes, measure_notes, myGrooveData.numBeats, myGrooveData.noteValue)
    ? eighthsPerMeasure
    : 2 * eighthsPerMeasure;
}

/**
 * Build a base64 data: URL for the MIDI rendering of a groove.
 *
 * @param {Object} gu  The owning GrooveUtils instance (for note/tab helpers).
 * @param {import('./grooveData.js').GrooveData} myGrooveData  The groove to render.
 * @param {string} [MIDI_type]  Optional MIDI rendering variant.
 * @returns {string}
 */
export function create_MIDIURLFromGrooveData(gu, myGrooveData, MIDI_type) {
  var midiFile = new Midi.File();
  var midiTrack = new Midi.Track();
  midiFile.addTrack(midiTrack);

  midiTrack.setTempo(myGrooveData.tempo);
  midiTrack.setInstrument(0, 0x13);

  var swing_percentage = myGrooveData.swingPercent / 100;

  // the midi converter expects all the arrays to be 32 or 48 notes long.
  // Expand them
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

  // the midi functions expect just one measure at a time to work correctly
  // call once for each measure
  var measure_notes = FullNoteHHArray.length / myGrooveData.numberOfMeasures;

  var num_notes_for_swing = swingPlacesPerMeasure(
    myGrooveData,
    [FullNoteHHArray, FullNoteSnareArray, FullNoteKickArray],
    measure_notes,
    swing_percentage
  );
  var passes = 1;
  for (var pass = 1; pass <= passes; pass++) {
    for (var measureIndex = 0; measureIndex < myGrooveData.numberOfMeasures; measureIndex++) {
      var FullNoteTomsArray = [];
      for (var i = 0; i < constant_NUMBER_OF_TOMS; i++) {
        var orig_measure_notes = myGrooveData.notesPerMeasure;
        FullNoteTomsArray[i] = scaleNoteArrayToFullSize(
          myGrooveData.toms_array[i].slice(
            orig_measure_notes * measureIndex,
            orig_measure_notes * (measureIndex + 1)
          ),
          1,
          myGrooveData.notesPerMeasure,
          myGrooveData.numBeats,
          myGrooveData.noteValue
        );
      }

      gu.MIDI_from_HH_Snare_Kick_Arrays(
        midiTrack,
        FullNoteHHArray.slice(measure_notes * measureIndex, measure_notes * (measureIndex + 1)),
        FullNoteSnareArray.slice(measure_notes * measureIndex, measure_notes * (measureIndex + 1)),
        FullNoteKickArray.slice(measure_notes * measureIndex, measure_notes * (measureIndex + 1)),
        FullNoteTomsArray,
        MIDI_type,
        myGrooveData.metronomeFrequency,
        measure_notes,
        num_notes_for_swing,
        swing_percentage,
        myGrooveData.numBeats,
        myGrooveData.noteValue,
        myGrooveData.customBeats ? myGrooveData.customBeats[measureIndex] : undefined
      );
    }
    // Gap Click: write the measures again until the file holds whole click / silence cycles, so it loops
    // without being rebuilt
    if (pass === 1 && gu.metronomeGapClickPasses)
      passes = gu.metronomeGapClickPasses(midiTrack.gsBarCount);
  }

  endMidiTrack(midiTrack);
  var midi_url = 'data:audio/midi;base64,' + btoa(midiFile.toBytes());
  if (gu.noteMidiFileBuilt) gu.noteMidiFileBuilt(midi_url, passes);

  return midi_url;
}
