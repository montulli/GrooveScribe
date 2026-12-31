// URL <-> grooveData serialization (Step 2 extraction from groove_utils.js).
// Pure module: it depends only on other pure modules (grooveData, musicMath,
// noteArrays) — no GrooveUtils instance. GrooveUtils delegates its
// getGrooveDataFromUrlString / getUrlStringFromGrooveData methods here, passing
// its instance flags through the parse function's `config` argument.

import { createGrooveData, cleanExerciseNumber, decodeLinkText } from './grooveData.js';
import {
  constant_DEFAULT_TEMPO,
  constant_TEMPO_MIN,
  constant_MAX_MEASURES,
  constant_DRUM_KITS,
  constant_DEFAULT_DRUM_KIT,
} from './constants.js';
import {
  parseTimeSigString,
  calc_notes_per_measure,
  metronomeFrequencyInDivision,
} from './musicMath.js';
import { parseCustomBeats, customBeatsUrlValue, CUSTOM_DIVISION } from './customMeasure.js';
import {
  noteArraysFromURLData,
  tabLineFromAbcNoteArray,
  GetDefaultStickingsGroove,
  GetDefaultHHGroove,
  GetDefaultSnareGroove,
  GetDefaultKickGroove,
  GetDefaultTomGroove,
} from './noteArrays.js';

// the subdivisions a link can have: 1/4, 1/8, 1/8 triplets, 1/16, quintuplets, 1/16 triplets, septuplets, 1/32 and
// Mixed Division (a custom measure is Div=Custom with its SubDiv=)
const KNOWN_DIVISIONS = [4, 8, 12, 16, 20, 24, 28, 32, 48];

/**
 * A link's subdivision. Div=Custom is a custom measure, kept on the 32nd-note grid; one GrooveScribe doesn't have (a typo,
 * a link cut short: Div=512 froze the page) is 1/16.
 * @param {string} encodedURLData
 * @returns {number}
 */
export function readDivision(encodedURLData) {
  // (for a day before release, custom measures' links said Custom=32 in place of Div: still read)
  var custom = getQueryVariableFromString('Custom', 16, encodedURLData);
  var value = String(getQueryVariableFromString('Div', custom, encodedURLData));
  var division = value.toLowerCase() === 'custom' ? CUSTOM_DIVISION : parseInt(value, 10);
  return KNOWN_DIVISIONS.indexOf(division) < 0 ? 16 : division;
}

export function getQueryVariableFromString(variable, def_value, my_string) {
  // Tolerate query strings with or without a leading '?'. window.location.search
  // and share URLs include it; some callers (e.g. GrooveDisplay embeds) pass a
  // bare 'Name=value&...' string. Only strip the '?' when it is actually there,
  // otherwise the first parameter name loses its first character.
  var query = my_string.charAt(0) === '?' ? my_string.substring(1) : my_string;
  var vars = query.split('&');
  for (var i = 0; i < vars.length; i++) {
    var pair = vars[i].split('=');
    if (pair[0].toLowerCase() == variable.toLowerCase()) {
      return pair[1] === undefined ? def_value : pair[1]; // (a name without a value: as if it weren't there)
    }
  }
  return def_value;
}

// A custom measure (customMeasure.js): each beat its own subdivision, on the 32nd-note grid; x/4 time only.
// Read before the notes, which it lays out. (Its first links, before release, said Div=32&Beats=4536: still read.)
function readCustomBeats(myGrooveData, encodedURLData) {
  if (myGrooveData.noteValue != 4) return;
  var customBeats = parseCustomBeats(
    getQueryVariableFromString(
      'SubDiv',
      getQueryVariableFromString('Beats', false, encodedURLData),
      encodedURLData
    ),
    myGrooveData.numBeats,
    myGrooveData.numberOfMeasures
  );
  if (!customBeats) return;
  myGrooveData.customBeats = customBeats.patterns;
  myGrooveData.customBeatsSame = customBeats.same;
  myGrooveData.timeDivision = CUSTOM_DIVISION;
  myGrooveData.notesPerMeasure = calc_notes_per_measure(
    CUSTOM_DIVISION,
    myGrooveData.numBeats,
    myGrooveData.noteValue
  );
}

/**
 * Parse an encoded groove URL (query string) into a {@link GrooveData}.
 *
 * @param {string} encodedURLData  The URL / query string to parse.
 * @param {{debugMode?: (boolean|number), grooveDBAuthoring?: (boolean|number), viewMode?: boolean}} [config]
 *   Instance flags to seed the new GrooveData with (passed by GrooveUtils).
 * @returns {import('./grooveData.js').GrooveData}
 */
export function getGrooveDataFromUrlString(encodedURLData, config = {}) {
  var Stickings_string;
  var HH_string;
  var Snare_string;
  var Kick_string;
  var myGrooveData = createGrooveData(config);
  var i;

  myGrooveData.debugMode = parseInt(
    getQueryVariableFromString('Debug', myGrooveData.debugMode, encodedURLData),
    10
  );

  var timeSigArray = parseTimeSigString(
    getQueryVariableFromString('TimeSig', '4/4', encodedURLData)
  );
  myGrooveData.numBeats = timeSigArray[0];
  myGrooveData.noteValue = timeSigArray[1];

  myGrooveData.timeDivision = readDivision(encodedURLData);
  myGrooveData.notesPerMeasure = calc_notes_per_measure(
    myGrooveData.timeDivision,
    myGrooveData.numBeats,
    myGrooveData.noteValue
  );

  myGrooveData.metronomeFrequency = metronomeFrequencyInDivision(
    parseInt(getQueryVariableFromString('MetronomeFreq', '0', encodedURLData), 10),
    myGrooveData.timeDivision
  );

  myGrooveData.numberOfMeasures = parseInt(
    getQueryVariableFromString('measures', 1, encodedURLData),
    10
  );
  if (myGrooveData.numberOfMeasures < 1 || isNaN(myGrooveData.numberOfMeasures))
    myGrooveData.numberOfMeasures = 1;
  else if (myGrooveData.numberOfMeasures > constant_MAX_MEASURES)
    myGrooveData.numberOfMeasures = constant_MAX_MEASURES;

  readCustomBeats(myGrooveData, encodedURLData);

  Stickings_string = getQueryVariableFromString('Stickings', false, encodedURLData);
  if (!Stickings_string) {
    Stickings_string = GetDefaultStickingsGroove(
      myGrooveData.notesPerMeasure,
      myGrooveData.numBeats,
      myGrooveData.noteValue,
      myGrooveData.numberOfMeasures
    );
    myGrooveData.showStickings = false;
  } else {
    myGrooveData.showStickings = true;
  }

  HH_string = getQueryVariableFromString('H', false, encodedURLData);
  if (!HH_string) {
    HH_string = GetDefaultHHGroove(
      myGrooveData.notesPerMeasure,
      myGrooveData.numBeats,
      myGrooveData.noteValue,
      myGrooveData.numberOfMeasures
    );
  }

  Snare_string = getQueryVariableFromString('S', false, encodedURLData);
  if (!Snare_string) {
    Snare_string = GetDefaultSnareGroove(
      myGrooveData.notesPerMeasure,
      myGrooveData.numBeats,
      myGrooveData.noteValue,
      myGrooveData.numberOfMeasures
    );
  }

  Kick_string = getQueryVariableFromString('K', false, encodedURLData);
  if (!Kick_string) {
    Kick_string = GetDefaultKickGroove(
      myGrooveData.notesPerMeasure,
      myGrooveData.numBeats,
      myGrooveData.noteValue,
      myGrooveData.numberOfMeasures
    );
  }

  // Get the Toms
  for (i = 0; i < 4; i++) {
    // toms are named T1, T2, T3, T4
    var Tom_string = getQueryVariableFromString('T' + (i + 1), false, encodedURLData);
    if (!Tom_string) {
      Tom_string = GetDefaultTomGroove(
        myGrooveData.notesPerMeasure,
        myGrooveData.numBeats,
        myGrooveData.noteValue,
        myGrooveData.numberOfMeasures
      );
    } else {
      myGrooveData.showToms = true;
    }

    /// the toms array index starts at zero (0) the first one is T1
    myGrooveData.toms_array[i] = noteArraysFromURLData(
      'T' + (i + 1),
      Tom_string,
      myGrooveData.notesPerMeasure,
      myGrooveData.numberOfMeasures
    );
  }

  myGrooveData.sticking_array = noteArraysFromURLData(
    'Stickings',
    Stickings_string,
    myGrooveData.notesPerMeasure,
    myGrooveData.numberOfMeasures
  );
  myGrooveData.hh_array = noteArraysFromURLData(
    'H',
    HH_string,
    myGrooveData.notesPerMeasure,
    myGrooveData.numberOfMeasures
  );
  myGrooveData.snare_array = noteArraysFromURLData(
    'S',
    Snare_string,
    myGrooveData.notesPerMeasure,
    myGrooveData.numberOfMeasures
  );
  myGrooveData.kick_array = noteArraysFromURLData(
    'K',
    Kick_string,
    myGrooveData.notesPerMeasure,
    myGrooveData.numberOfMeasures
  );

  // (a + is a space, %2B a plus; one line each, so a link can't add lines to the sheet music's notation)
  myGrooveData.title = decodeLinkText(getQueryVariableFromString('title', '', encodedURLData));
  myGrooveData.author = decodeLinkText(getQueryVariableFromString('author', '', encodedURLData));
  myGrooveData.comments = decodeLinkText(
    getQueryVariableFromString('comments', '', encodedURLData)
  );

  myGrooveData.exerciseNumber = cleanExerciseNumber(
    decodeLinkText(getQueryVariableFromString('exercise', '', encodedURLData))
  );

  myGrooveData.tempo = parseInt(
    getQueryVariableFromString('tempo', constant_DEFAULT_TEMPO, encodedURLData),
    10
  );
  if (
    isNaN(myGrooveData.tempo) ||
    myGrooveData.tempo < constant_TEMPO_MIN ||
    myGrooveData.tempo > 400
  )
    myGrooveData.tempo = constant_DEFAULT_TEMPO;

  myGrooveData.swingPercent = parseInt(getQueryVariableFromString('swing', 0, encodedURLData), 10);
  if (
    isNaN(myGrooveData.swingPercent) ||
    myGrooveData.swingPercent < 0 ||
    myGrooveData.swingPercent > 100
  )
    myGrooveData.swingPercent = 0;

  // drum kit: &Kit=jazz / &Kit=rock / &Kit=pad (any other value, or none, is the standard kit)
  var drumKit = String(
    getQueryVariableFromString('Kit', constant_DEFAULT_DRUM_KIT, encodedURLData)
  ).toLowerCase();
  if (drumKit === 'pad2') drumKit = 'pad'; // the pad's second side was dropped: its links play the pad
  myGrooveData.drumKit = constant_DRUM_KITS.includes(drumKit) ? drumKit : constant_DEFAULT_DRUM_KIT;

  readPermutationFromUrl(myGrooveData, encodedURLData);

  return myGrooveData;
}

// the permutation modes as they are named in links
var PERMUTATION_URL_NAMES = { kick: 'kick_16ths', snare: 'snare_16ths', hhfoot: 'hhfoot_16ths' };

// permutation mode: &Perm=kick / &Perm=snare / &Perm=hhfoot (stepped hats), with &PermOpts= when the options differ from the
// defaults (see encodePermutationOptions in permutations.js)
function readPermutationFromUrl(myGrooveData, encodedURLData) {
  var permutation = String(
    getQueryVariableFromString('Perm', 'none', encodedURLData)
  ).toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(PERMUTATION_URL_NAMES, permutation)) return;
  myGrooveData.permutation = PERMUTATION_URL_NAMES[permutation];
  var permutationOptions = String(getQueryVariableFromString('PermOpts', '', encodedURLData));
  if (/^(-|[A-Z]\d*(\.[A-Z]\d*)*)$/.test(permutationOptions))
    myGrooveData.permutationOptions = permutationOptions;
}

// the &Perm= / &PermOpts= part of a link (none for the embed viewer, which has no permutations)
function permutationUrlPart(myGrooveData, url_destination) {
  var name = Object.keys(PERMUTATION_URL_NAMES).find(
    (key) => PERMUTATION_URL_NAMES[key] === myGrooveData.permutation
  );
  if (!name || url_destination == 'display') return '';
  return (
    '&Perm=' +
    name +
    (myGrooveData.permutationOptions ? '&PermOpts=' + myGrooveData.permutationOptions : '')
  );
}

/**
 * Serialize a {@link GrooveData} back into an encoded groove URL string.
 *
 * @param {import('./grooveData.js').GrooveData} myGrooveData  The groove to serialize.
 * @param {string} [url_destination]  Optional base URL to prepend.
 * @returns {string}
 */
export function getUrlStringFromGrooveData(myGrooveData, url_destination) {
  var fullURL = window.location.protocol + '//' + window.location.host + window.location.pathname;

  if (!url_destination) {
    // then assume it is the groove writer display.  Do nothing
  } else if (url_destination == 'display') {
    // asking for the "groove_display" page
    if (fullURL.includes('index.html')) fullURL = fullURL.replace('index.html', 'GrooveEmbed.html');
    else if (fullURL.includes('/gscribe'))
      fullURL = fullURL.replace('/gscribe', '/groove/GrooveEmbed.html');
    else fullURL += 'GrooveEmbed.html';
  } else if (url_destination == 'fullGrooveScribe') {
    // asking for the full GrooveScribe link
    fullURL = 'https://www.mikeslessons.com/gscribe';
  }

  fullURL += '?';

  if (myGrooveData.debugMode) fullURL += 'Debug=1&';

  if (myGrooveData.viewMode) fullURL += 'Mode=view&';

  if (myGrooveData.grooveDBAuthoring) fullURL += 'GDB_Author=1&';

  fullURL += 'TimeSig=' + myGrooveData.numBeats + '/' + myGrooveData.noteValue;

  // # of notes, or Custom, which its SubDiv= then spells out
  fullURL += '&Div=' + (myGrooveData.customBeats ? 'Custom' : myGrooveData.timeDivision);

  // a custom measure: its notes per beat (customMeasure.js)
  if (myGrooveData.customBeats)
    fullURL +=
      '&SubDiv=' + customBeatsUrlValue(myGrooveData.customBeats, myGrooveData.customBeatsSame);

  if (myGrooveData.title !== '') fullURL += '&Title=' + encodeURIComponent(myGrooveData.title);

  if (myGrooveData.author !== '') fullURL += '&Author=' + encodeURIComponent(myGrooveData.author);

  if (myGrooveData.comments !== '')
    fullURL += '&Comments=' + encodeURIComponent(myGrooveData.comments);

  if (myGrooveData.exerciseNumber) fullURL += '&Exercise=' + myGrooveData.exerciseNumber;

  fullURL += '&Tempo=' + myGrooveData.tempo;

  if (myGrooveData.swingPercent > 0) fullURL += '&Swing=' + myGrooveData.swingPercent;

  // only a non-standard kit is written, so links to standard-kit grooves are unchanged
  if (myGrooveData.drumKit && myGrooveData.drumKit !== constant_DEFAULT_DRUM_KIT)
    fullURL += '&Kit=' + myGrooveData.drumKit;

  // # of measures
  fullURL += '&Measures=' + myGrooveData.numberOfMeasures;

  // # metronome setting
  if (myGrooveData.metronomeFrequency !== 0) {
    fullURL += '&MetronomeFreq=' + myGrooveData.metronomeFrequency;
  }

  fullURL += permutationUrlPart(myGrooveData, url_destination);

  // notes
  var total_notes = myGrooveData.notesPerMeasure * myGrooveData.numberOfMeasures;
  var HH =
    '&H=|' +
    tabLineFromAbcNoteArray(
      'H',
      myGrooveData.hh_array,
      true,
      true,
      total_notes,
      myGrooveData.notesPerMeasure
    );
  var Snare =
    '&S=|' +
    tabLineFromAbcNoteArray(
      'S',
      myGrooveData.snare_array,
      true,
      true,
      total_notes,
      myGrooveData.notesPerMeasure
    );
  var Kick =
    '&K=|' +
    tabLineFromAbcNoteArray(
      'K',
      myGrooveData.kick_array,
      true,
      true,
      total_notes,
      myGrooveData.notesPerMeasure
    );

  fullURL += HH + Snare + Kick;

  // only add if we need them.  // they are long and ugly. :)
  if (myGrooveData.showToms) {
    var Tom1 =
      '&T1=|' +
      tabLineFromAbcNoteArray(
        'T1',
        myGrooveData.toms_array[0],
        true,
        true,
        total_notes,
        myGrooveData.notesPerMeasure
      );
    var Tom4 =
      '&T4=|' +
      tabLineFromAbcNoteArray(
        'T4',
        myGrooveData.toms_array[3],
        true,
        true,
        total_notes,
        myGrooveData.notesPerMeasure
      );
    fullURL += Tom1 + Tom4;
  }

  // only add if we need them.  // they are long and ugly. :)
  if (myGrooveData.showStickings) {
    var Stickings =
      '&Stickings=|' +
      tabLineFromAbcNoteArray(
        'stickings',
        myGrooveData.sticking_array,
        true,
        true,
        total_notes,
        myGrooveData.notesPerMeasure
      );
    fullURL += Stickings;
  }

  return fullURL;
}
