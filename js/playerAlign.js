// Lines the top bar and the player bar up with each other (computers, with the sidebar showing; Mike's
// design): the metronome icon ends where the time's digits (0:00) end, the gear stays where the row put it, and the
// click pill and the full-screen button between them are spaced so all three gaps are equal; BPM and SWING start
// 16px after the time's box (under the pill where it reaches that far), and the sliders run all the way to the right edge
// of the hamburger menu button, leading the eye to it. Measured rather than set in CSS, so it stays true
// whatever the fonts or the window width (the time's digits are measured as they stand then, not as
// they count, so nothing moves while a groove plays).

/** @param {HTMLElement} el */
function box(el) {
  return el.getBoundingClientRect();
}

export function initPlayerAlign() {
  var sidebar = document.getElementById('divisionSidebar');
  // the click choices' pill (1/4 · 1/8 · 1/16), whose left edge lines up with BPM
  var off = document.getElementById('clickPill') || document.getElementById('metronome4ths');
  var menu = document.getElementById('hamburgerButton');
  if (!sidebar || !off) return;

  var clickGroup = /** @type {HTMLElement} */ (
    document.getElementById('metronomeContainer') || off.parentElement
  );
  var icon = document.getElementById('metronomeLabel');

  // the right edge of the time's digits (its box is wider, to hold 10:00)
  function digitsRight(time) {
    var range = document.createRange();
    range.selectNodeContents(time);
    return range.getBoundingClientRect().right;
  }

  function resetClickRow() {
    ['countScreenButton', 'metronomeOptionsAnchor'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.marginLeft = '';
    });
  }

  // the metronome icon over the end of the time's digits, 1/4 over BPM's place (16px after the time)
  function alignTopBar(time) {
    if (!icon) return;
    clickGroup.style.marginLeft = '';
    icon.style.marginRight = '';
    resetClickRow();
    var shift = digitsRight(time) - box(icon).right;
    clickGroup.style.marginLeft =
      (parseFloat(getComputedStyle(clickGroup).marginLeft) || 0) + shift + 'px';
    var gap = box(time).right + 16 - box(off).left;
    icon.style.marginRight = (parseFloat(getComputedStyle(icon).marginRight) || 0) + gap + 'px';
    evenOutClickRow();
  }

  // the metronome and the last round button (the full-screen button, after the gear: Mike's order) stay where
  // they are; the pill and the round button between them are spaced so all three gaps are equal (Mike's design)
  function evenOutClickRow() {
    var full = document.getElementById('countScreenButton');
    var gear = document.getElementById('metronomeOptionsAnchor');
    if (!full || !gear || !box(gear).width) return;
    var gearFirst = Boolean(gear.compareDocumentPosition(full) & Node.DOCUMENT_POSITION_FOLLOWING);
    var middle = gearFirst ? gear : full;
    var last = gearFirst ? full : gear;
    var span = box(last).left - box(icon).right - box(off).width - box(middle).width;
    var even = span / 3;
    var rowGap = parseFloat(getComputedStyle(clickGroup).columnGap) || 0;
    var shift = box(icon).right + even - box(off).left;
    icon.style.marginRight = (parseFloat(getComputedStyle(icon).marginRight) || 0) + shift + 'px';
    middle.style.marginLeft = even - rowGap + 'px';
    last.style.marginLeft = even - rowGap + 'px';
  }

  function align() {
    var block = /** @type {HTMLElement|null} */ (
      document.querySelector('#midiPlayer .tempoAndProgress')
    );
    if (!block) return;
    block.style.marginLeft = '';
    block.style.flex = '';
    block.style.width = '';
    if (getComputedStyle(sidebar).display === 'none') {
      // phones and view mode: as before
      clickGroup.style.marginLeft = '';
      if (icon) icon.style.marginRight = '';
      resetClickRow();
      return;
    }
    var time = /** @type {HTMLElement|null} */ (
      document.querySelector('#midiPlayer .MIDIPlayTime')
    );
    if (time && box(time).width) alignTopBar(time);
    // under 1/4 where there is room; never over the time (0:00) before it: at least 16px after it
    var afterTime = time && box(time).width ? box(time).right + 16 : 0;
    var start = Math.max(box(off).left, afterTime);
    block.style.marginLeft = start - box(block).left + 'px';
    var end = menu && box(menu).width ? box(menu).right : 0;
    if (end > start) {
      block.style.flex = 'none';
      block.style.width = end - start + 'px';
    }
  }

  var pending = 0;
  function alignSoon() {
    window.cancelAnimationFrame(pending);
    pending = window.requestAnimationFrame(align);
  }
  window.addEventListener('resize', alignSoon);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(alignSoon);
  if (window.ResizeObserver) {
    var observer = new ResizeObserver(alignSoon);
    [sidebar, off.parentElement, menu].forEach((el) => el && observer.observe(el));
  }
  align();
}
