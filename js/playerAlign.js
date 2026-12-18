// Lines the player bar up with the top bar (computers, with the sidebar showing): BPM and SWING start
// under the CLICK group's first button (1/4), and the sliders run all the way to the right edge of the
// hamburger menu button, leading the eye to it. Measured rather than set in CSS, so it stays true
// whatever the fonts or the window width.

/** @param {HTMLElement} el */
function box(el) {
  return el.getBoundingClientRect();
}

export function initPlayerAlign() {
  var sidebar = document.getElementById('divisionSidebar');
  var off = document.getElementById('metronome4ths');
  var menu = document.getElementById('hamburgerButton');
  if (!sidebar || !off) return;

  function align() {
    var block = /** @type {HTMLElement|null} */ (
      document.querySelector('#midiPlayer .tempoAndProgress')
    );
    if (!block) return;
    block.style.marginLeft = '';
    block.style.flex = '';
    block.style.width = '';
    if (getComputedStyle(sidebar).display === 'none') return; // phones and view mode: as before
    var start = box(off).left;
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
