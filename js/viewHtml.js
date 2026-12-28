// View HTML builders (Step 4 extraction from groove_writer.js).
//
// Pure string builders for two chunks of the editor UI: the clickable staff
// container (one measure of note cells) and the permutation-options menu. They
// hold no state — layout numbers and the note-grouping size come in via a small
// context object / arguments, so GrooveWriter (which owns that state) delegates
// its HTMLforStaffContainer / HTMLforPermutationOptions methods here.

import { customPlaceIsUsed, customBeatName } from './customMeasure.js';
import { constant_MAX_MEASURES } from './constants.js';

// Exact-string attribute/spacing helpers shared by the staff rows below.
function noteClickAttrs(type, index) {
  return (
    'onClick="myGrooveWriter.noteLeftClick(event, \'' +
    type +
    "', " +
    index +
    ')" oncontextmenu="event.preventDefault(); myGrooveWriter.noteRightClick(event, \'' +
    type +
    "', " +
    index +
    ')"'
  );
}

function noteMouseEnterAttr(type, index) {
  return 'onmouseenter="myGrooveWriter.noteOnMouseEnter(event, \'' + type + "', " + index + ')"';
}

function labelClickAttrs(type, measure) {
  return (
    'onClick="myGrooveWriter.noteLabelClick(event, \'' +
    type +
    "', " +
    measure +
    ')" oncontextmenu="event.preventDefault(); myGrooveWriter.noteLabelClick(event, \'' +
    type +
    "', " +
    measure +
    ')"'
  );
}

// The spacer element between note groups (not after the last note of a measure).
function groupGap(i, indexStartForNotes, ctx, spacerHtml) {
  const betweenGroups = (i - (indexStartForNotes - 1)) % ctx.noteGrouping === 0;
  return betweenGroups && i < ctx.notesPerMeasure + indexStartForNotes - 1 ? spacerHtml : '';
}

// The icon at the end of a muted row (click it to unmute): a speaker with a small x, drawn in the
// current text colour (styled in modern.css, "Muted rows").
// a measure's remove button: a thin X in an outline circle, like the top bar's round buttons (Mike's pick)
const CLOSE_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M7 7 17 17M17 7 7 17"/></svg>';
const MUTE_ICON =
  '<span class="muteIcon" title="Muted: click to unmute"><svg viewBox="0 0 24 24" aria-hidden="true">' +
  '<path d="M3 9.5h3.6L11.5 5.5v13L6.6 14.5H3z" fill="currentColor"/>' +
  '<path d="M15.5 9.5l5 5M20.5 9.5l-5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/>' +
  '</svg></span>';
// A custom measure (ctx.customBeats, its notes per beat: customMeasure.js) shows each beat's own places only;
// the others are there, hidden, so every measure keeps its eight places a beat.
function spotClass(i, indexStartForNotes, ctx) {
  if (!ctx.customBeats) return '';
  return customPlaceIsUsed(i - indexStartForNotes, ctx.customBeats) ? '' : ' customUnused';
}

// A custom measure's beat labels, one over each beat ("1/16", "Quints", ...): a tap opens the beat's chooser
// (GrooveWriter.beatLabelClick). Each label sits over as many note-wide spaces as its beat has places, with the
// rows' gaps between beats, so it lines up with its beat at every size.
const CHEVRON =
  '<svg class="beatLabelChevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
function beatLabelsRowHTML(baseindex, ctx) {
  if (!ctx.customBeats) return '';
  var html =
    '<div class="beat-labels-row-container"><div class="line-labels"></div>' +
    '<div class="music-line-container"><div class="notes-container"><div class="beat-labels-container">' +
    '<div class="opening_note_space"> </div>';
  // (the spaces between the spots and around the slots are the ones between the note cells in the rows below:
  // a note's step is its width and a space, so the labels line up with their notes)
  ctx.customBeats.forEach(function (notesPerBeat, beat) {
    html += ' <span class="beatLabelSlot">';
    for (var k = 0; k < notesPerBeat; k++)
      html += (k ? ' ' : '') + '<span class="beatLabelSpot"></span>';
    html +=
      '<button type="button" class="beatLabel" id="beatLabel' +
      (baseindex - 1) +
      '_' +
      beat +
      '" aria-haspopup="true" title="Beat ' +
      (beat + 1) +
      ': ' +
      customBeatName(notesPerBeat, true) +
      '" onclick="myGrooveWriter.beatLabelClick(event, ' +
      (baseindex - 1) +
      ', ' +
      beat +
      ')">' +
      customBeatName(notesPerBeat) +
      CHEVRON +
      '</button></span>';
    if (beat < ctx.customBeats.length - 1)
      html += ' <div class="space_between_note_groups"> </div>';
  });
  return html + ' <div class="end_note_space"></div></div></div></div></div>\n';
}

export function buildStaffContainerHTML(baseindex, indexStartForNotes, ctx) {
  var newHTML =
    '\
						<div class="staff-container' +
    (ctx.customBeats ? ' customMeasure' : '') +
    '" id="staff-container' +
    baseindex +
    '">' +
    beatLabelsRowHTML(baseindex, ctx) +
    '\
							<div class="stickings-row-container">\
								<div class="line-labels">\
									<div class="stickings-label" ' +
    labelClickAttrs('stickings', baseindex) +
    '>Stickings</div>\
								</div>\
								<div class="music-line-container">\n\
									\
									<div class="notes-container">\n';

  newHTML +=
    '\
										<div class="stickings-container">\
											<div class="opening_note_space"> </div>';
  var i;
  for (i = indexStartForNotes; i < ctx.notesPerMeasure + indexStartForNotes; i++) {
    newHTML +=
      '\
														<div id="sticking' +
      i +
      '" class="sticking' +
      spotClass(i, indexStartForNotes, ctx) +
      '">\n\
															<div class="sticking_right note_part"  id="sticking_right' +
      i +
      '"  ' +
      noteClickAttrs('sticking', i) +
      ' ' +
      noteMouseEnterAttr('sticking', i) +
      '>R</div>\n\
															<div class="sticking_left note_part"   id="sticking_left' +
      i +
      '"   ' +
      noteClickAttrs('sticking', i) +
      '>L</div>\n\
															<div class="sticking_both note_part"   id="sticking_both' +
      i +
      '"   ' +
      noteClickAttrs('sticking', i) +
      '>R/L</div>\n\
															<div class="sticking_kick note_part"   id="sticking_kick' +
      i +
      '"   ' +
      noteClickAttrs('sticking', i) +
      '>K</div>\n\
															<div class="sticking_count note_part"   id="sticking_count' +
      i +
      '"   ' +
      noteClickAttrs('sticking', i) +
      '>C</div>\n\
														</div>\n\
													';

    // add space between notes, exept on the last note
    newHTML += groupGap(
      i,
      indexStartForNotes,
      ctx,
      '<div class="space_between_note_groups"> </div>\n'
    );
  }
  newHTML += '<div class="end_note_space"></div>\n</div>\n';

  newHTML +=
    '\
									</div>\
								</div>\
							</div>\n';

  newHTML +=
    '\
							<span class="notes-row-container">\
								<div class="line-labels">\
									<div class="hh-label" ' +
    labelClickAttrs('hh', baseindex) +
    '>Hi-Hat</div>\
									<div class="tom-label" id="tom1-label" ' +
    labelClickAttrs('tom1', baseindex) +
    '>Tom</div>\
									<div class="snare-label" ' +
    labelClickAttrs('snare', baseindex) +
    '>Snare</div>\
									<div class="tom-label" id="tom4-label" ' +
    labelClickAttrs('tom4', baseindex) +
    '>Floor</div>\
									<div class="kick-label" ' +
    labelClickAttrs('kick', baseindex) +
    '>Kick</div>\
								</div>\
								<div class="music-line-container">\
									\
									<div class="notes-container">\
									<div class="staff-line-1"></div>\
									<div class="staff-line-2"></div>\
									<div class="staff-line-3"></div>\
									<div class="staff-line-4"></div>\
									<div class="staff-line-5"></div>\n';

  // backgrounds for highlighting.  Evenly spaced cols of space
  newHTML +=
    '\
										<div class="background-highlight-container">\
											<div class="opening_note_space"> </div>';
  for (i = indexStartForNotes; i < ctx.notesPerMeasure + indexStartForNotes; i++) {
    newHTML +=
      '						<div id="bg-highlight' +
      i +
      '" class="bg-highlight' +
      spotClass(i, indexStartForNotes, ctx) +
      '" >\
												</div>\n';

    newHTML += groupGap(
      i,
      indexStartForNotes,
      ctx,
      '<div class="space_between_note_groups"> </div> \n'
    );
  }
  newHTML += '<div class="end_note_space"></div>\n</div>\n';

  // Hi-hats
  newHTML +=
    '\
										<div class="hi-hat-container">\
											<div class="opening_note_space"> </div>';
  for (i = indexStartForNotes; i < ctx.notesPerMeasure + indexStartForNotes; i++) {
    newHTML +=
      '\
														<div id="hi-hat' +
      i +
      '" class="hi-hat' +
      spotClass(i, indexStartForNotes, ctx) +
      '" ' +
      noteClickAttrs('hh', i) +
      ' ' +
      noteMouseEnterAttr('hh', i) +
      '>\
															<div class="hh_crash note_part"  id="hh_crash' +
      i +
      '"><i class="fa fa-asterisk"></i></div>\
															<div class="hh_ride note_part"   id="hh_ride' +
      i +
      '"><i class="fa fa-dot-circle-o"></i></div>\
															<div class="hh_ride_bell note_part"   id="hh_ride_bell' +
      i +
      '"><i class="fa fa-bell-o"></i></div>\
															<div class="hh_cow_bell note_part"    id="hh_cow_bell' +
      i +
      '"><i class="fa fa-plus-square-o"></i></div>\
															<div class="hh_stacker note_part"   id="hh_stacker' +
      i +
      '"><i class="fa fa-bars"></i></div>\
															<div class="hh_metronome_normal note_part"   id="hh_metronome_normal' +
      i +
      '"><i class="fa fa-neuter"></i></div>\
															<div class="hh_metronome_accent note_part"   id="hh_metronome_accent' +
      i +
      '"><i class="fa fa-map-pin"></i></div>\
															<div class="hh_cross note_part"  id="hh_cross' +
      i +
      '"><i class="fa fa-times"></i></div>\
															<div class="hh_open note_part"   id="hh_open' +
      i +
      '"><i class="fa fa-circle-o"></i></div>\
															<div class="hh_close note_part"  id="hh_close' +
      i +
      '"><i class="fa fa-plus"></i></div>\
															<div class="hh_accent note_part" id="hh_accent' +
      i +
      '"><i class="fa fa-angle-right"></i></div>\
														</div>\n\
													';

    newHTML += groupGap(
      i,
      indexStartForNotes,
      ctx,
      '<div class="space_between_note_groups"> </div> \n'
    );
  }
  newHTML +=
    '<div class="unmuteHHButton" id="unmutehhButton' +
    baseindex +
    '" onClick=\'myGrooveWriter.muteInstrument("hh", ' +
    baseindex +
    ", false)'>" +
    MUTE_ICON +
    '</div>';
  newHTML += '<div class="end_note_space"></div>\n</div>\n';

  // Toms 1
  newHTML +=
    '\
										<div class="toms-container" id="tom1-container">\
											<div class="opening_note_space"> </div>';
  for (i = indexStartForNotes; i < ctx.notesPerMeasure + indexStartForNotes; i++) {
    newHTML +=
      '\
						<div id="tom1-' +
      i +
      '" class="tom' +
      spotClass(i, indexStartForNotes, ctx) +
      '" ' +
      noteClickAttrs('tom1', i) +
      ' ' +
      noteMouseEnterAttr('tom1', i) +
      '>\
							<div class="tom_circle note_part"  id="tom_circle1-' +
      i +
      '"></div>\
						</div>\n\
						';

    newHTML += groupGap(
      i,
      indexStartForNotes,
      ctx,
      '<div class="space_between_note_groups"> </div> \n'
    );
  }
  newHTML +=
    '<span class="unmuteTom1Button" id="unmutetom1Button' +
    baseindex +
    '" onClick=\'myGrooveWriter.muteInstrument("tom1", ' +
    baseindex +
    ", false)'>" +
    MUTE_ICON;
  newHTML += '<div class="end_note_space"></div>\n</div>\n';

  // Snare stuff
  newHTML +=
    '\
										<div class="snare-container">\
											<div class="opening_note_space"> </div> ';
  for (i = indexStartForNotes; i < ctx.notesPerMeasure + indexStartForNotes; i++) {
    newHTML +=
      '' +
      '<div id="snare' +
      i +
      '" class="snare' +
      spotClass(i, indexStartForNotes, ctx) +
      '" ' +
      noteClickAttrs('snare', i) +
      ' ' +
      noteMouseEnterAttr('snare', i) +
      '>' +
      '<div class="snare_ghost note_part"  id="snare_ghost' +
      i +
      '">(<i class="fa fa-circle dot_in_snare_ghost_note"></i>)</div>' +
      '<div class="snare_circle note_part" id="snare_circle' +
      i +
      '"></div>' +
      '<div class="snare_xstick note_part" id="snare_xstick' +
      i +
      '"><i class="fa fa-times"></i></div>' +
      '<div class="snare_buzz note_part" id="snare_buzz' +
      i +
      '"><i class="fa fa-bars"></i></div>' +
      '<div class="snare_flam note_part" id="snare_flam' +
      i +
      '"><i class="fa ">' +
      '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" xmlns:xlink="http://www.w3.org/1999/xlink" xml:space="preserve" width="30" height="30">' +
      '	<style type="text/css">' +
      '		.flam_fill {fill: currentColor}' +
      '		.flam_stroke {stroke: currentColor; fill: none; stroke-width: .7}' +
      '	</style>' +
      '	<defs>' +
      '		<path id="flam_ghd" class="flam_fill" d="m1.7-1c-1-1.7-4.5 0.2-3.4 2 1 1.7 4.5-0.2 3.4-2"></path>' +
      '		<ellipse id="flam_hd" rx="4.1" ry="2.9" transform="rotate(-20)" class="flam_fill"></ellipse>' +
      '	</defs>' +
      '	<g id="note" transform="translate(-44 -35)">' +
      '		<path class="flam_stroke" d="m52.1 53.34v-14M52.1 39.34c0.6 3.4 5.6 3.8 3 10 1.2-4.4-1.4-7-3-7"></path>' +
      '		<use x="50.50" y="53.34" xlink:href="#flam_ghd"></use>' +
      '		<path class="flam_stroke" d="m49.5 49.34l9-5"></path>' +
      '		<path class="flam_stroke" d="m50.5 58.34c2.9 3 11.6 3 14.5 0M69.5 53.34v-21"></path><use x="66.00" y="53.34" xlink:href="#flam_hd"></use>' +
      '	</g>' +
      '</svg>' +
      '</i></div>' +
      '<div class="snare_drag note_part" id="snare_drag' +
      i +
      '"><i class="fa ">' +
      '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" xmlns:xlink="http://www.w3.org/1999/xlink" xml:space="preserve" width="30" height="30">' +
      '	<style type="text/css">' +
      '		.drag_fill {fill: currentColor}' +
      '		.drag_stroke {stroke: currentColor; fill: none; stroke-width: .7}' +
      '	</style>' +
      '	<defs>' +
      '		<path id="drag_ghd" class="drag_fill" d="m1.7-1c-1-1.7-4.5 0.2-3.4 2 1 1.7 4.5-0.2 3.4-2"></path>' +
      '		<ellipse id="drag_hd" rx="4.1" ry="2.9" transform="rotate(-20)" class="drag_fill"></ellipse>' +
      '	</defs>' +
      '	<g id="note" transform="translate(-44 -35)">' +
      '       <path class="fill" d="m51.81 38.34 l8.58 0.00v1.60l-8.58 0.00"></path>' +
      '	    <path class="fill" d="m52.10 41.34 l8.00 0.00v1.60l-8.00 0.00"></path>' +
      '		<path class="drag_stroke" d="m52.1 53.34v-15.00"></path>' +
      '		<use x="50.50" y="53.34" xlink:href="#drag_ghd"></use>' +
      '		<path class="drag_stroke" d="m49.50 49.34l8.00 -15.00"></path>' +
      '		<path class="drag_stroke" d="m60.10 53.34v-15.00"></path>' +
      '		<use x="58.50" y="53.34" xlink:href="#drag_ghd"></use>' +
      '		<path class="drag_stroke" d="m50.5 58.34c2.9 3 11.6 3 14.5 0M69.5 53.34v-21"></path><use x="66.00" y="53.34" xlink:href="#drag_hd"></use>' +
      '	</g>' +
      '</svg>' +
      '</i></div>' +
      '<div class="snare_accent note_part" id="snare_accent' +
      i +
      '">' +
      '  <i class="fa fa-chevron-right"></i>' +
      '</div>' +
      '</div> \n';

    newHTML += groupGap(
      i,
      indexStartForNotes,
      ctx,
      '<div class="space_between_note_groups"> </div> '
    );
  }
  newHTML +=
    '<span class="unmuteSnareButton" id="unmutesnareButton' +
    baseindex +
    '" onClick=\'myGrooveWriter.muteInstrument("snare", ' +
    baseindex +
    ", false)'>" +
    MUTE_ICON;
  newHTML += '<div class="end_note_space"></div>\n</div>\n';

  // Toms 4
  newHTML +=
    '\
										<div class="toms-container" id="tom4-container">\
											<div class="opening_note_space"> </div>';
  for (i = indexStartForNotes; i < ctx.notesPerMeasure + indexStartForNotes; i++) {
    newHTML +=
      '\
						<div id="tom4-' +
      i +
      '" class="tom' +
      spotClass(i, indexStartForNotes, ctx) +
      '" ' +
      noteClickAttrs('tom4', i) +
      ' ' +
      noteMouseEnterAttr('tom4', i) +
      '>\
							<div class="tom_circle note_part"  id="tom_circle4-' +
      i +
      '"></div>\
						</div>\n\
						';

    newHTML += groupGap(
      i,
      indexStartForNotes,
      ctx,
      '<div class="space_between_note_groups"> </div> \n'
    );
  }
  newHTML +=
    '<span class="unmuteTom4Button" id="unmutetom4Button' +
    baseindex +
    '" onClick=\'myGrooveWriter.muteInstrument("tom4", ' +
    baseindex +
    ", false)'>" +
    MUTE_ICON;
  newHTML += '<div class="end_note_space"></div>\n</div>\n';

  // Kick stuff
  newHTML +=
    '\
										<div class="kick-container">\
											<div class="opening_note_space"> </div> ';
  for (var j = indexStartForNotes; j < ctx.notesPerMeasure + indexStartForNotes; j++) {
    newHTML +=
      '\
														<div id="kick' +
      j +
      '" class="kick' +
      spotClass(j, indexStartForNotes, ctx) +
      '" ' +
      noteClickAttrs('kick', j) +
      ' ' +
      noteMouseEnterAttr('kick', j) +
      '>\
														<div class="kick_splash note_part" id="kick_splash' +
      j +
      '"><i class="fa fa-times"></i></div>\
														<div class="kick_circle note_part" id="kick_circle' +
      j +
      '"></div>\
														</div> \n\
													';

    newHTML += groupGap(
      j,
      indexStartForNotes,
      ctx,
      '<div class="space_between_note_groups"> </div> '
    );
  }
  newHTML +=
    '<span class="unmuteKickButton" id="unmutekickButton' +
    baseindex +
    '" onClick=\'myGrooveWriter.muteInstrument("kick", ' +
    baseindex +
    ", false)'>" +
    MUTE_ICON;
  newHTML += '<div class="end_note_space"></div>\n</div>\n';

  newHTML +=
    '\
								</div>\
							</div>\
						</span>\n';

  if (ctx.numberOfMeasures > 1)
    newHTML +=
      '<span title="Remove Measure" id="closeMeasureButton' +
      baseindex +
      '" onClick="myGrooveWriter.closeMeasureButtonClick(' +
      baseindex +
      ')" class="closeMeasureButton"><span class="closeMeasureIcon">' +
      CLOSE_ICON +
      '</span></span>';
  else newHTML += '<span class="closeMeasureButton"><i class="fa">&nbsp;&nbsp;&nbsp;</i></span>';

  if (baseindex == ctx.numberOfMeasures && ctx.numberOfMeasures < constant_MAX_MEASURES)
    // add new measure button (none at the most measures a link keeps)
    newHTML +=
      '<span id="addMeasureButton" title="Add measure" onClick="myGrooveWriter.addMeasureButtonClick(event)"><i class="fa fa-plus"></i></span>';

  newHTML += '</div>';

  return newHTML;
} // end function buildStaffContainerHTML

// The option groups of the permutation-options menu, in display order: checkbox id, sub-option id
// prefix (each sub-option's checkbox is subid + 1, 2, ...), label, sub-option labels and whether
// the group starts checked. Empty for 'none'. GrooveWriter also reads it to save the options in links.
export function permutationOptionTypes(permutationType, usingTriplets) {
  if (permutationType == 'none') return [];

  var optionTypeArray = [
    {
      id: 'PermuationOptionsOstinato',
      subid: 'PermuationOptionsOstinato_sub',
      name: 'Ostinato',
      SubOptions: [],
      defaultOn: false,
    },
    {
      id: 'PermuationOptionsSingles',
      subid: 'PermuationOptionsSingles_sub',
      name: 'Singles',
      SubOptions: ['1', '&', 'a'],
      defaultOn: true,
    },
    {
      id: 'PermuationOptionsDoubles',
      subid: 'PermuationOptionsDoubles_sub',
      name: 'Doubles',
      SubOptions: ['1', '&', 'a'],
      defaultOn: true,
    },
    {
      id: 'PermuationOptionsTriples',
      subid: 'PermuationOptionsTriples_sub',
      name: 'Triples',
      SubOptions: [],
      defaultOn: false,
    },
  ];

  // change and add other options for non triplet based ostinatos
  // Most of the types have 4 sub options
  // add up beats and down beats
  // add quads
  if (!usingTriplets) {
    optionTypeArray[1].SubOptions = ['1', 'e', '&', 'a']; // singles
    optionTypeArray[2].SubOptions = ['1', 'e', '&', 'a']; // doubles
    optionTypeArray[3].SubOptions = ['1', 'e', '&', 'a']; // triples
    optionTypeArray.splice(3, 0, {
      id: 'PermuationOptionsUpsDowns',
      subid: 'PermuationOptionsUpsDowns_sub',
      name: 'Downbeats/Upbeats',
      SubOptions: ['downs', 'ups'],
      defaultOn: true,
    });
    optionTypeArray.splice(5, 0, {
      id: 'PermuationOptionsQuads',
      subid: 'PermuationOptionsQuads_sub',
      name: 'Quads',
      SubOptions: [],
      defaultOn: false,
    });
  }

  switch (permutationType) {
    case 'snare_16ths':
      optionTypeArray.splice(0, 0, {
        id: 'PermuationOptionsAccentGrid',
        subid: '',
        name: 'Use Accent Grid',
        SubOptions: [],
        defaultOn: true,
      });
      break;
    case 'kick_16ths':
      if (!usingTriplets)
        optionTypeArray.splice(0, 0, {
          id: 'PermuationOptionsSkipSomeFirstNotes',
          subid: '',
          name: 'Simplify multiple kicks',
          SubOptions: [],
          defaultOn: false,
        });
      break;
    case 'hhfoot_16ths': // stepped hats: the same options as the kick, worded for the hi-hat foot
      if (!usingTriplets)
        optionTypeArray.splice(0, 0, {
          id: 'PermuationOptionsSkipSomeFirstNotes',
          subid: '',
          name: 'Simplify multiple hi-hats',
          SubOptions: [],
          defaultOn: false,
        });
      break;
    default:
      console.log('Bad case in buildPermutationOptionsHTML()');
      break;
  }

  return optionTypeArray;
}

export function buildPermutationOptionsHTML(permutationType, usingTriplets) {
  if (permutationType == 'none') return '';

  var optionTypeArray = permutationOptionTypes(permutationType, usingTriplets);

  // the title, with an Edit Groove button beside it (turns permutations off: GrooveWriter.permutationEditGroove)
  var newHTML =
    '<div id="PermutationOptionsHeaderRow"><span id="PermutationOptionsHeader">Permutation Options</span>' +
    '<button type="button" id="permutationEditGrooveButton" onclick="myGrooveWriter.permutationEditGroove()">' +
    '<i class="fa fa-pencil"></i> Edit Groove</button></div>\n';

  newHTML += '<span class="PermutationOptionWrapper">';

  for (var optionType in optionTypeArray) {
    newHTML +=
      '' +
      '<div class="PermutationOptionGroup" id="' +
      optionTypeArray[optionType].id +
      'Group">\n' +
      '<div class="PermutationOption">\n' +
      '<input ' +
      (optionTypeArray[optionType].defaultOn ? 'checked' : '') +
      ' type="checkbox" class="myCheckbox" id="' +
      optionTypeArray[optionType].id +
      '" onClick="myGrooveWriter.permutationOptionClick(event)">' +
      '<label for="' +
      optionTypeArray[optionType].id +
      '">' +
      optionTypeArray[optionType].name +
      '</label>\n' +
      '</div>' +
      '<span class="permutationSubOptionContainer" id="' +
      optionTypeArray[optionType].subid +
      '">\n';

    var count = 0;
    for (var optionName in optionTypeArray[optionType].SubOptions) {
      count++;
      newHTML +=
        '' +
        '<span class="PermutationSubOption">\n' +
        '	<input ' +
        (optionTypeArray[optionType].defaultOn ? 'checked' : '') +
        ' type="checkbox" class="myCheckbox" id="' +
        optionTypeArray[optionType].subid +
        count +
        '" onClick="myGrooveWriter.permutationSubOptionClick(event)">' +
        '	<label for="' +
        optionTypeArray[optionType].subid +
        count +
        '">' +
        optionTypeArray[optionType].SubOptions[optionName] +
        '</label>' +
        '</span>';
    }

    newHTML += '' + '	</span>\n' + '</div>\n';
  }

  newHTML += '</span>\n';
  return newHTML;
}

// Context menus that pop up over the note grid (right-click / double tap) and over
// the row labels. Each entry is [action, label HTML] or [action, label HTML, <li> id];
// the instrument table in groove_writer.js decides what an action does.
const NOTE_MENUS = {
  sticking: [
    ['off', 'Off'],
    ['right', '<b>R</b>ight'],
    ['left', '<b>L</b>eft'],
    ['both', '<b>R/L</b>'],
    ['kick', '<b>K</b>ick'],
    ['count', 'Count'],
  ],
  hh: [
    ['off', 'Off'],
    ['normal', 'Hi-Hat normal'],
    ['open', 'Hi-Hat open'],
    ['accent', 'Hi-Hat accent'],
    ['crash', 'Crash'],
    ['ride', 'Ride'],
    ['ride_bell', 'Ride Bell'],
    ['cow_bell', 'Cow Bell'],
    ['stacker', 'Stacker'],
    ['metronome_normal', 'Click'],
    ['metronome_accent', 'Click - accent'],
  ],
  tom1: [
    ['off', 'Off'],
    ['normal', 'Tom Normal'],
  ],
  tom4: [
    ['off', 'Off'],
    ['normal', 'Floor Normal'],
  ],
  snare: [
    ['off', 'Off'],
    ['normal', 'Snare Normal'],
    ['accent', 'Snare Accent'],
    ['ghost', 'Ghost Note'],
    ['xstick', 'Cross Stick'],
    ['buzz', 'Buzz Stroke'],
    ['flam', 'Flam'],
  ],
  kick: [
    ['off', 'Off'],
    ['normal', 'Kick Normal'],
    ['splash', 'Hi-Hat foot'],
    ['kick_and_splash', 'Kick &amp; Hi-Hat foot'],
  ],
};

// the row label menus: plain sentence-case wording, the row's name left out (the menu opens from it), and no
// "cancel" (a click anywhere else closes a menu); Mike's pick
const NOTE_LABEL_MENUS = {
  stickings: [
    ['all_off', 'All off'],
    ['alternate', 'Alternate R/L'],
    ['doubles', 'Doubles'],
    ['paradiddles', 'Paradiddles'],
    ['all_right', 'All R'],
    ['all_left', 'All L'],
    ['all_count', 'Counts'],
  ],
  hh: [
    ['all_off', 'All off'],
    ['all_on', 'All on'],
    ['downbeats', 'Downbeats'],
    ['upbeats', 'Upbeats'],
    ['mute', 'Mute', 'mute_hh_menu_item'],
  ],
  tom1: [
    ['all_off', 'All off'],
    ['all_on', 'All on'],
    ['mute', 'Mute', 'mute_tom1_menu_item'],
  ],
  tom4: [
    ['all_off', 'All off'],
    ['all_on', 'All on'],
    ['mute', 'Mute', 'mute_tom4_menu_item'],
  ],
  snare: [
    ['all_off', 'All off'],
    ['all_on', 'All accents'],
    ['all_on_normal', 'All normal'],
    ['all_on_ghost', 'All ghost notes'],
    ['mute', 'Mute', 'mute_snare_menu_item'],
  ],
  kick: [
    ['all_off', 'All off'],
    ['all_on', 'All on'],
    ['hh_foot_nums_on', 'Hi-Hat foot on the beats'],
    ['hh_foot_ands_on', 'Hi-Hat foot on the &amp;s'],
    ['mute', 'Mute', 'mute_kick_menu_item'],
  ],
};

function buildMenuHTML(menuId, popupFn, instrument, items) {
  const lis = items.map(([action, label, id]) => {
    const idAttr = id ? " id='" + id + "'" : '';
    return (
      '\t\t\t\t<li' +
      idAttr +
      " onclick='myGrooveWriter." +
      popupFn +
      '("' +
      instrument +
      '", "' +
      action +
      '");\'>' +
      label +
      '</li>\n'
    );
  });
  return (
    '\t\t<div class="noteContextMenu">\n\t\t\t<ul id="' +
    menuId +
    '" class="list">\n' +
    lis.join('') +
    '\t\t\t</ul>\n\t\t</div>\n'
  );
}

// The note and row-label context menus for every drum line (filled into index.html).
export function buildNoteMenusHTML() {
  let html = '';
  for (const [type, items] of Object.entries(NOTE_MENUS)) {
    html += buildMenuHTML(type + 'ContextMenu', 'notePopupClick', type, items);
  }
  for (const [type, items] of Object.entries(NOTE_LABEL_MENUS)) {
    html += buildMenuHTML(type + 'LabelContextMenu', 'noteLabelPopupClick', type, items);
  }
  return html;
}
