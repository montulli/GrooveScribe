// The address pages load the lesson player from: <script src=".../js/groove_display.js"></script>, then
// GrooveDisplay.AddGrooveDisplayToElementId(...) and the rest, as they have since 2015 (every lesson on mikeslessons.com
// does). The player itself is an ES module now (embedPlayer.js), which such a plain script tag can't load. So this file
// stays a plain script (no import or export): it has the same functions from the start, and each draws its groove as
// soon as the module and its libraries are here. type="module" on the tag works too. Our own pages import embedPlayer.js.

(function () {
  'use strict';

  var global = /** @type {any} */ (window);
  if (global.GrooveDisplay) return; // the tag is on the page twice

  var tag = /** @type {HTMLScriptElement} */ (
    document.currentScript || document.querySelector('script[src*="groove_display.js"]')
  );
  var player = import(new URL('embedPlayer.js', tag.src).href).then(function (module) {
    return module.GrooveDisplay.librariesLoaded.then(function () {
      return module.GrooveDisplay;
    });
  });
  player.catch(function (error) {
    console.error('GrooveScribe: the player could not be loaded', error);
  });

  // draws in the element with this id; it may be gone by then, on a site that changes pages without loading a new one
  function drawIn(method) {
    return function (elementId) {
      var args = arguments;
      player.then(function (GrooveDisplay) {
        if (document.getElementById(elementId)) GrooveDisplay[method].apply(null, args);
      });
    };
  }

  // draws where the script calling it is on the page, as document.write did (at the end of the page if it has loaded)
  var count = 0;
  function drawHere(method, tagName, className) {
    return function () {
      var element = document.createElement(tagName);
      element.id = 'GrooveDisplayHere' + ++count;
      element.className = className;
      var caller = document.currentScript;
      if (caller && document.body.contains(caller)) caller.after(element);
      else document.body.appendChild(element);
      drawIn(method).apply(null, [element.id].concat([].slice.call(arguments)));
    };
  }

  global.GrooveDisplay = {
    AddGrooveDisplayToElementId: drawIn('AddGrooveDisplayToElementId'),
    AddGrooveDisplayToPage: drawHere('AddGrooveDisplayToElementId', 'div', 'GrooveDisplay'),
    GrooveDBFormatPutGrooveInHTMLElement: drawIn('GrooveDBFormatPutGrooveInHTMLElement'),
    GrooveDBFormatPutGrooveOnPage: drawHere('GrooveDBFormatPutGrooveInHTMLElement', 'span', ''),
  };
})();
