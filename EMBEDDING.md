# Putting the GrooveScribe editor on your own site

You can show the full editor on any web page in an `<iframe>`:

```html
<iframe
  id="groovescribe"
  src="https://montulli.github.io/GrooveScribe/"
  title="GrooveScribe"
  allow="fullscreen"
  style="display: block; width: 100%; height: 800px; border: 0"
></iframe>
```

`allow="fullscreen"` lets the full-screen count fill the screen.

That gives the editor a fixed 800px of height. Anything taller than that, such as a groove of three or more
measures or a permutation exercise, scrolls inside the frame.

## Let the frame grow with the editor

Add this script after the `<iframe>` and the frame grows to fit the editor, so nothing scrolls inside it. It
never gets shorter than `MIN_HEIGHT`, so the page around it doesn't jump for the usual one- or two-measure
groove.

```html
<script>
  (function () {
    var frame = document.getElementById('groovescribe');
    var MIN_HEIGHT = 800; // the frame's usual height

    // which part of the frame is on screen, so GrooveScribe shows its dialogs there
    function tellVisibleArea() {
      var r = frame.getBoundingClientRect();
      var top = Math.max(0, -r.top);
      var bottom = Math.min(r.height, window.innerHeight - r.top);
      frame.contentWindow.postMessage(
        { type: 'groovescribe:viewport', top: top, height: Math.max(0, bottom - top) },
        '*'
      );
    }

    // GrooveScribe tells us its height whenever it changes
    window.addEventListener('message', function (e) {
      if (e.source !== frame.contentWindow || !e.data || e.data.type !== 'groovescribe:height')
        return;
      frame.style.height = Math.max(MIN_HEIGHT, e.data.height) + 'px';
      tellVisibleArea();
    });
    window.addEventListener('scroll', tellVisibleArea, { passive: true });
    window.addEventListener('resize', tellVisibleArea);
    frame.addEventListener('load', function () {
      frame.contentWindow.postMessage({ type: 'groovescribe:getHeight' }, '*');
      tellVisibleArea();
    });
  })();
</script>
```

How it works (`js/embedFrame.js`): inside a frame, GrooveScribe posts `{ type: 'groovescribe:height', height }`
to the page around it each time the editor's height changes, and answers `{ type: 'groovescribe:getHeight' }`.
The page posts back `{ type: 'groovescribe:viewport', top, height }`, the part of the frame on screen, and
GrooveScribe's dialogs (Groove Setup, Share, messages) cover and centre in that part instead of the middle of a
frame that may be taller than the screen. Only numbers are passed either way.

With the frame grown, the editor's top bar and player scroll with the page instead of staying at the top of
the frame.

# Putting one groove on your page

The Share box's **Embed** option gives you a ready-made `<iframe>` of the player: the sheet music with its play bar. Its
`allow="fullscreen"` gives the bar a full-screen button, for a count the student can read from behind the kit; an older
embed code without it works as before, just without the button.

You can also draw a groove straight into a page, with no frame:

```html
<script src="https://montulli.github.io/GrooveScribe/js/groove_display.js"></script>
<div id="groove"></div>
<script>
  // the element's id, the groove (all of a link from its "?" on), show the player, link the music to the editor
  GrooveDisplay.AddGrooveDisplayToElementId(
    'groove',
    '?TimeSig=4/4&Div=8&Tempo=80&Measures=1&H=|xxxxxxxx|&S=|--O---O-|&K=|o---o---|',
    true,
    true
  );
</script>
```
