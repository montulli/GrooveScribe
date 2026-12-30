// embedPlayer.js (GrooveDisplay)
// The lesson player: utility functions to support displaying a groove on a page. Pages outside this project load it
// through groove_display.js, a plain script at the address they have always used.
//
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

// GrooveUtils comes from its ES module. The MIDI.js / abc2svg / jsmidgen
// libraries and CSS are still injected at load time (below), so a page needs only this
// module, or <script src="groove_display.js">.
import { GrooveUtils } from './groove_utils.js';
import { constant_ABC_STICK_R, constant_ABC_STICK_L } from './constants.js';
import { addMetronomeOptionsMenu } from './embedMetronomeOptions.js';
import { addCountScreenButton } from './embedCountScreen.js';
import { getQueryVariableFromString } from './urlSerialization.js';
import { setDrumKit } from './drumKit.js';

// GrooveDisplay class.   The only one in this file.
// singleton
if (typeof GrooveDisplay === 'undefined') {
  // singleton declared inside the guard on purpose; it is exported below
  // eslint-disable-next-line sonarjs/block-scoped-var
  var GrooveDisplay = {};

  (function () {
    'use strict';

    var root = GrooveDisplay;

    // list of files already added
    root.filesadded = '';
    var loading = []; // a promise for each of our own files, done when it has loaded (or can't be)

    // This module's own directory, used to resolve the relative asset paths
    // below. As an ES module, import.meta.url is the module-safe way to locate
    // ourselves (the old approach read the last <script> tag's src).
    root.getLocalScriptRoot = (function () {
      var url = import.meta.url;
      var rootSrc = url.slice(0, url.lastIndexOf('/') + 1);
      return function () {
        return rootSrc;
      };
    })();

    root.checkloadjscssfile = function (filename, filetype) {
      if (root.filesadded.indexOf('[' + filename + ']') == -1) {
        root.loadjscssfile(filename, filetype);
        root.filesadded += '[' + filename + ']'; //List of files added in the form "[filename1],[filename2],etc"
      } else {
        console.log('file already added!' + filename);
      }
    };

    root.loadjscssfile = function (filename, filetype) {
      if (filename[0] == '.') {
        // relative pathname
        filename = root.getLocalScriptRoot() + filename;
      }

      if (root.filesadded.indexOf('[' + filename + ']') != -1) return; // file already added

      var fileref;
      if (filetype == 'js') {
        //if filename is a external JavaScript file
        fileref = document.createElement('script');
        fileref.setAttribute('type', 'text/javascript');
        fileref.setAttribute('src', filename);
      } else if (filetype == 'css') {
        //if filename is an external CSS file
        fileref = document.createElement('link');
        fileref.setAttribute('rel', 'stylesheet');
        fileref.setAttribute('type', 'text/css');
        fileref.setAttribute('href', filename);
      }
      if (typeof fileref != 'undefined') {
        if (filename.indexOf(root.getLocalScriptRoot()) === 0) {
          loading.push(
            new Promise(function (resolve) {
              fileref.onload = fileref.onerror = resolve;
            })
          );
        }
        // the page's own styles come after ours, as they always have: beside groove_display.js's tag, if it has one
        var tag = document.head.querySelector('script[src*="groove_display.js"]');
        if (tag && filetype == 'css') tag.before(fileref);
        else document.head.appendChild(fileref);
      }
    };

    //	<!--   midi.js package for sound   -->
    root.loadjscssfile('../MIDI.js/js/MIDI/AudioDetect.js', 'js');
    root.loadjscssfile('../MIDI.js/js/MIDI/LoadPlugin.js', 'js');
    root.loadjscssfile('../MIDI.js/js/MIDI/Plugin.js', 'js');
    root.loadjscssfile('../MIDI.js/js/MIDI/Player.js', 'js');
    root.loadjscssfile('../MIDI.js/inc/DOMLoader.XMLHttp.js', 'js');
    //	<!-- jasmid package midi package required by midi.js above -->
    root.loadjscssfile('../MIDI.js/inc/jasmid/stream.js', 'js');
    root.loadjscssfile('../MIDI.js/inc/jasmid/midifile.js', 'js');
    root.loadjscssfile('../MIDI.js/inc/jasmid/replayer.js', 'js');
    //	<!-- extras -->
    root.loadjscssfile('../MIDI.js/inc/base64binary.js', 'js');
    //	<!-- jsmidgen -->
    root.loadjscssfile('./jsmidgen.js', 'js');
    //	<!-- iOS: allow Web Audio to play through the silent switch -->
    root.loadjscssfile('./unmute.js', 'js');
    //	<!-- script to render ABC to an SVG image -->
    root.loadjscssfile('./abc2svg-1.js', 'js');

    // (groove_utils.js is imported as an ES module above, not injected.)

    // the player's font, as in the editor
    root.loadjscssfile(
      'https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&family=Roboto+Mono:wght@700&display=swap',
      'css'
    );
    root.loadjscssfile('../font-awesome/4.7.0/css/font-awesome.min.css', 'css');
    root.loadjscssfile('../css/theme.css', 'css'); // the colours every stylesheet uses
    root.loadjscssfile('../css/player.css', 'css');
    root.loadjscssfile('../css/count.css', 'css'); // the full-screen count

    // for groove_display.js, whose page may have loaded long before a groove is drawn on it
    root.librariesLoaded = Promise.all(loading);

    root.GrooveDisplayUniqueCounter = 1;

    // time signature looks like this  "4/4", "5/4", "6/8", etc
    // Two numbers separated by a slash
    // return an array with two elements top and bottom in that order
    function parseTimeSignature(timeSig) {
      var timeSigTop = 4;
      var timeSigBottom = 4;

      if (timeSig) {
        var splitResults = timeSig.split('/');

        if (splitResults.length == 2) {
          timeSigTop = Math.ceil(splitResults[0]);
          timeSigBottom = Math.ceil(splitResults[1]);
        }
      }

      return [timeSigTop, timeSigBottom];
    }

    // Used by the GrooveDB to display a groove on a page.
    // Supports multiple grooves on one page as well.
    // shows the groove via SVG sheet music and a midi player
    root.GrooveDBFormatPutGrooveInHTMLElement = function (HtmlTagId, GrooveDBTabIn) {
      var myGrooveUtils = new GrooveUtils();
      var myGrooveData = new myGrooveUtils.grooveDataNew();

      var combinedSnareTab = myGrooveUtils.mergeDrumTabLines(
        GrooveDBTabIn.snareAccentTab,
        GrooveDBTabIn.snareOtherTab
      );
      var combinedKickTab = myGrooveUtils.mergeDrumTabLines(
        GrooveDBTabIn.kickTab,
        GrooveDBTabIn.footOtherTab
      );

      if (GrooveDBTabIn.div !== undefined && !isNaN(GrooveDBTabIn.div))
        myGrooveData.timeDivision = GrooveDBTabIn.div;
      if (GrooveDBTabIn.tempo !== undefined && !isNaN(GrooveDBTabIn.tempo))
        myGrooveData.tempo = GrooveDBTabIn.tempo;
      if (GrooveDBTabIn.swingPercent !== undefined && !isNaN(GrooveDBTabIn.swingPercent))
        myGrooveData.swingPercent = GrooveDBTabIn.swingPercent;
      if (GrooveDBTabIn.measures !== undefined && !isNaN(GrooveDBTabIn.measures))
        myGrooveData.numberOfMeasures = GrooveDBTabIn.measures;
      if (
        GrooveDBTabIn.notesPerTabMeasure !== undefined &&
        !isNaN(GrooveDBTabIn.notesPerTabMeasure)
      )
        myGrooveData.notesPerMeasure = GrooveDBTabIn.notesPerTabMeasure;
      if (GrooveDBTabIn.stickingTab !== undefined)
        myGrooveData.sticking_array = myGrooveUtils.noteArraysFromURLData(
          'Stickings',
          GrooveDBTabIn.stickingTab,
          GrooveDBTabIn.notesPerTabMeasure,
          GrooveDBTabIn.measures
        );
      if (GrooveDBTabIn.hihatTab !== undefined)
        myGrooveData.hh_array = myGrooveUtils.noteArraysFromURLData(
          'H',
          GrooveDBTabIn.hihatTab,
          GrooveDBTabIn.notesPerTabMeasure,
          GrooveDBTabIn.measures
        );
      myGrooveData.snare_array = myGrooveUtils.noteArraysFromURLData(
        'S',
        combinedSnareTab,
        GrooveDBTabIn.notesPerTabMeasure,
        GrooveDBTabIn.measures
      );
      myGrooveData.kick_array = myGrooveUtils.noteArraysFromURLData(
        'K',
        combinedKickTab,
        GrooveDBTabIn.notesPerTabMeasure,
        GrooveDBTabIn.measures
      );
      if (GrooveDBTabIn.tom1Tab !== undefined)
        myGrooveData.toms_array[0] = myGrooveUtils.noteArraysFromURLData(
          'T1',
          GrooveDBTabIn.tom1Tab,
          GrooveDBTabIn.notesPerTabMeasure,
          GrooveDBTabIn.measures
        );
      if (GrooveDBTabIn.tom4Tab !== undefined)
        myGrooveData.toms_array[3] = myGrooveUtils.noteArraysFromURLData(
          'T4',
          GrooveDBTabIn.tom4Tab,
          GrooveDBTabIn.notesPerTabMeasure,
          GrooveDBTabIn.measures
        );

      if (GrooveDBTabIn.timeSignature !== undefined) {
        var timeSig = parseTimeSignature(GrooveDBTabIn.timeSignature);
        myGrooveData.numBeats = timeSig[0];
        myGrooveData.noteValue = timeSig[1];
      }

      //console.log(myGrooveData);

      var svgTargetId = 'svgTarget' + root.GrooveDisplayUniqueCounter;
      var midiPlayerTargetId = 'midiPlayerTarget' + root.GrooveDisplayUniqueCounter;

      // spit out some HTML tags to hold the music and possibly the player
      document.getElementById(HtmlTagId).innerHTML =
        '' +
        '<div class="Printable"><div id="' +
        svgTargetId +
        '" class="svgTarget"  style="display:inline-block"></div></div>\n' +
        '<div class="nonPrintable"><div id="' +
        midiPlayerTargetId +
        '" ></div></div>\n';

      var svgTarget = document.getElementById(svgTargetId);
      var renderWidth = svgTarget.offsetWidth - 100;

      var abcNotation = myGrooveUtils.createABCFromGrooveData(myGrooveData, renderWidth);
      var svgReturn = myGrooveUtils.renderABCtoSVG(abcNotation);
      //console.log(abcNotation);

      svgTarget.innerHTML = svgReturn.svg;

      myGrooveUtils.setGrooveData(myGrooveData);

      myGrooveUtils.AddMidiPlayerToPage(midiPlayerTargetId, myGrooveData.timeDivision, true); // (swing by subdivision)
      myGrooveUtils.setHotKeyArea(document.getElementById(HtmlTagId)); // a click on it: the space bar plays it
      myGrooveUtils.expandOrRetractMIDI_playback(true, false); // make it small
      myGrooveUtils.setTempo(myGrooveData.tempo);
      myGrooveUtils.setSwing(myGrooveData.swingPercent);
      myGrooveUtils.oneTimeInitializeMidi();

      root.GrooveDisplayUniqueCounter++;
    };

    // Add a groove to a page
    root.GrooveDBFormatPutGrooveOnPage = function (GrooveDBTabIn) {
      root.GrooveDisplayUniqueCounter++;

      // add an html Element to hold the grooveDisplay. (Uses DOM insertion rather
      // than document.write so it works when loaded as a deferred ES module —
      // document.write after parsing would reopen/clear the document.)
      var HTMLElementID = 'GrooveDisplay' + root.GrooveDisplayUniqueCounter;
      var element = document.createElement('span');
      element.id = HTMLElementID;
      document.getElementsByTagName('body')[0].appendChild(element);

      window.addEventListener(
        'load',
        function () {
          root.GrooveDBFormatPutGrooveInHTMLElement(HTMLElementID, GrooveDBTabIn);
        },
        false
      );
    };

    root.AddGrooveDisplayToElementId = function (
      HtmlTagId,
      GrooveDefinition,
      showPlayer,
      linkToEditor,
      expandPlayer
    ) {
      var myGrooveUtils = new GrooveUtils();
      root.GrooveDisplayUniqueCounter++;

      var svgTargetId = 'svgTarget' + root.GrooveDisplayUniqueCounter;
      var midiPlayerTargetId = 'midiPlayerTarget' + root.GrooveDisplayUniqueCounter;

      // an element of the page's own (a lesson on mikeslessons.com) gets the player's look too; the page has room for
      // all of the music, so none of it scrolls in a space of its own, as it does in a frame
      var displayElement = document.getElementById(HtmlTagId);
      if (!displayElement.classList.contains('GrooveDisplay'))
        displayElement.classList.add('GrooveDisplay', 'inPage');

      displayElement.innerHTML =
        '' +
        '<div class="Printable"><div id="' +
        svgTargetId +
        '" class="svgTarget" style="display:inline-block"></div></div>\n' +
        '<div class="nonPrintable"><div id="' +
        midiPlayerTargetId +
        '"></div></div>\n';

      // load the groove from the URL data if it was passed in.
      var GrooveData = myGrooveUtils.getGrooveDataFromUrlString(GrooveDefinition);
      // the embed's metronome starts on (1/4 notes) unless the link says otherwise:
      // &MetronomeFreq=8 / 16 picks the note value, &MetronomeFreq=0 starts it off
      if (getQueryVariableFromString('MetronomeFreq', null, GrooveDefinition) === null)
        GrooveData.metronomeFrequency = 4;
      // console.log(GrooveData);

      var layoutFunction = function () {
        var svgTarget = document.getElementById(svgTargetId);
        // var renderWidth = svgTarget.offsetWidth;
        var renderWidth = 600;

        var abcNotation = myGrooveUtils.createABCFromGrooveData(GrooveData, renderWidth);
        // console.log(abcNotation);
        var svgReturn = myGrooveUtils.renderABCtoSVG(abcNotation);

        // a tap on the music opens the groove in GrooveScribe in a new tab (in the lesson page's frame it opened the
        // editor inside the 240px frame); the same address as the player's g logo
        if (linkToEditor)
          svgTarget.innerHTML =
            '<a style="text-decoration: none" target="_blank" rel="noopener" href="https://www.mikeslessons.com/gscribe/' +
            String(GrooveDefinition).replace(/"/g, '%22').replace(/</g, '%3C') +
            '">' +
            svgReturn.svg +
            '</a>';
        else svgTarget.innerHTML = svgReturn.svg;
        matchPlayerToMusic(svgTargetId, midiPlayerTargetId);
      };

      layoutFunction();

      // resize SVG on window resize (not needed now.   We render to 1000 and scale in css)
      //window.addEventListener("resize", layoutFunction);
      //window.addEventListener("beforeprint", layoutFunction);

      if (showPlayer) {
        myGrooveUtils.setGrooveData(GrooveData);
        //console.log(GrooveData);

        myGrooveUtils.AddMidiPlayerToPage(midiPlayerTargetId, GrooveData.timeDivision, true); // (swing by subdivision)
        myGrooveUtils.setHotKeyArea(document.getElementById(HtmlTagId)); // a click on it: the space bar plays it
        // always the full player: it has no expand / collapse button (expandPlayer is ignored)
        myGrooveUtils.expandOrRetractMIDI_playback(true, true);
        myGrooveUtils.setTempo(GrooveData.tempo);
        myGrooveUtils.setSwing(GrooveData.swingPercent);
        myGrooveUtils.setMetronomeFrequencyDisplay(GrooveData.metronomeFrequency);
        // the link's drum kit (&Kit=jazz / rock / pad), now and whenever this player starts: one page can
        // hold several embeds, which share the one set of drum sounds
        setDrumKit(GrooveData.drumKit);
        var playEvent = myGrooveUtils.playEventCallback;
        myGrooveUtils.playEventCallback = function () {
          setDrumKit(GrooveData.drumKit);
          if (playEvent) playEvent();
        };
        myGrooveUtils.oneTimeInitializeMidi();
        addMetronomeOptionsMenu(myGrooveUtils, GrooveData);
        addReverseStickingsButton(myGrooveUtils, GrooveData, layoutFunction);
        addCountScreenButton(myGrooveUtils, GrooveData);
        makeTempoTypeOver(myGrooveUtils);
        keepPlayerMatchedToMusic(svgTargetId, midiPlayerTargetId);
      }
    };

    // The player bar spans exactly the drawn music (its staff lines), so the two line up at any width. The
    // music can be narrower than the page: in a frame its height is capped (css/player.css), and it keeps its
    // shape. The bar is never narrower than its controls need; its layout follows its own width (container
    // queries in css/player.css).
    var PLAYER_MIN_WIDTH = 330;
    function matchPlayerToMusic(svgTargetId, midiPlayerTargetId) {
      var svgTarget = document.getElementById(svgTargetId);
      var player = document.getElementById(midiPlayerTargetId);
      if (!svgTarget || !player || !player.firstElementChild) return;
      var left = Infinity;
      var right = -Infinity;
      svgTarget.querySelectorAll('svg path, svg text, svg use').forEach(function (drawn) {
        var box = drawn.getBoundingClientRect();
        if (!box.width && !box.height) return;
        left = Math.min(left, box.left);
        right = Math.max(right, box.right);
      });
      var area = player.parentElement.getBoundingClientRect();
      if (!isFinite(left) || !area.width) {
        player.style.width = '';
        player.style.marginLeft = '';
        return;
      }
      var musicWidth = right - left;
      var width = Math.min(area.width, Math.max(PLAYER_MIN_WIDTH, musicWidth));
      // centred on the music when the controls need more room than it has, and kept inside the page
      var offset = left - area.left - (width - musicWidth) / 2;
      player.style.width = width + 'px';
      player.style.marginLeft = Math.max(0, Math.min(offset, area.width - width)) + 'px';
    }
    function keepPlayerMatchedToMusic(svgTargetId, midiPlayerTargetId) {
      var match = function () {
        matchPlayerToMusic(svgTargetId, midiPlayerTargetId);
      };
      match();
      window.addEventListener('resize', match);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(match);
      if (typeof ResizeObserver === 'function')
        new ResizeObserver(match).observe(document.getElementById(svgTargetId));
    }

    // A tap on the tempo selects it, so what is typed takes its place, as the swing amount does; Enter is done (it
    // closes a phone's keyboard, too). On phones held upright this is how the tempo is set (css/player.css).
    function makeTempoTypeOver(myGrooveUtils) {
      var field = /** @type {HTMLInputElement} */ (
        document.getElementById(`tempoTextField${myGrooveUtils.grooveUtilsUniqueIndex}`)
      );
      if (!field) return;
      var justTapped = false; // a second tap puts the cursor in the number, as usual
      field.addEventListener('focus', function () {
        justTapped = true;
      });
      field.addEventListener('click', function () {
        if (justTapped) field.setSelectionRange(0, field.value.length);
        justTapped = false;
      });
      field.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') field.blur();
      });
    }

    // The player's reverse-stickings button, for a groove with R/L stickings: each click swaps
    // every R and L in the stickings and redraws the music; the button is lit while reversed.
    function addReverseStickingsButton(myGrooveUtils, GrooveData, layoutFunction) {
      var button = document.getElementById(
        'midiReverseStickings' + myGrooveUtils.grooveUtilsUniqueIndex
      );
      var stickings = GrooveData.sticking_array || [];
      var hasRightsOrLefts = stickings.some(function (sticking) {
        return sticking === constant_ABC_STICK_R || sticking === constant_ABC_STICK_L;
      });
      if (!button || !hasRightsOrLefts) return;

      button.classList.add('available');
      button.addEventListener('click', function () {
        GrooveData.sticking_array = GrooveData.sticking_array.map(function (sticking) {
          if (sticking === constant_ABC_STICK_R) return constant_ABC_STICK_L;
          if (sticking === constant_ABC_STICK_L) return constant_ABC_STICK_R;
          return sticking;
        });
        button.classList.toggle('selected');
        layoutFunction();
      });
    }

    // Add a groove to a page
    // URLEncodedGrooveData:  The URL Search data from the Groove Scribe application looks like ?TimeSig=4/4&Div=16&Title=Test...
    // showPlayer:  true/false   true to add the sound player to the page along with the sheet music
    // linkToEditor: true/false  true to add a link back to Groove Scribe on the sheet music
    // expandPlayer: no longer used (the player is always full width); kept so old pages still work
    root.AddGrooveDisplayToPage = function (
      URLEncodedGrooveData,
      showPlayer,
      linkToEditor,
      expandPlayer
    ) {
      root.GrooveDisplayUniqueCounter++;

      // add an html Element to hold the grooveDisplay
      var HTMLElementID = 'GrooveDisplay' + root.GrooveDisplayUniqueCounter;
      var GrooveDisplayElement = document.createElement('div');
      GrooveDisplayElement.className = 'GrooveDisplay';
      GrooveDisplayElement.id = HTMLElementID;
      document.getElementsByTagName('body')[0].appendChild(GrooveDisplayElement);

      window.addEventListener(
        'load',
        function () {
          root.AddGrooveDisplayToElementId(
            HTMLElementID,
            URLEncodedGrooveData,
            showPlayer,
            linkToEditor,
            expandPlayer
          );
        },
        false
      );
    };
  })(); // end of class GrooveDisplay
} // end if

export { GrooveDisplay };
