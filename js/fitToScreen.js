// Bigger sheet music and note grid when the screen has room (Mike's "grow only when it fits"):
// on computers (the sidebar layout), the sheet music card and the note grid card are zoomed up to
// 1.3x, as far as the editor's content still fits the window without scrolling. A one-bar groove on a
// laptop grows; a longer groove that already fills the screen stays as it was. It re-checks whenever
// those cards change size (bars added, toms or stickings shown, another groove) and on resize.
// The sheet music is redrawn for its zoomed width (GrooveWriter.redrawSheetMusic), so its notes grow
// rather than just its picture. Tests turn it off with window.__gsNoFitToScreen (tests-e2e/fixtures.js).

const MAX_ZOOM = 1.3;
const STEP = 0.05;
const DESKTOP = '(min-width: 901px) and (min-height: 501px)';

/**
 * The zoom that makes the content just fit, from its current size: the zoomed cards grow or shrink
 * with the zoom, the rest stays. Rounded down to a step, kept between 1 and the maximum.
 * @param {{zoom: number, contentHeight: number, zoomedHeight: number, availableHeight: number}} m
 *   heights in screen pixels at the current zoom
 * @returns {number}
 */
export function fittingZoom(m) {
  var fixed = m.contentHeight - m.zoomedHeight;
  if (m.zoomedHeight <= 0) return 1;
  var zoom = (m.zoom * (m.availableHeight - fixed)) / m.zoomedHeight;
  zoom = Math.floor(zoom / STEP + 1e-6) * STEP;
  return Math.round(Math.min(MAX_ZOOM, Math.max(1, zoom)) * 100) / 100;
}

/**
 * @param {{redrawSheetMusic: Function}} writer the GrooveWriter
 */
export function initFitToScreen(writer) {
  if (window.__gsNoFitToScreen) return;
  // inside another site's frame the frame grows to fit the editor (js/embedFrame.js), so the window
  // has no fixed height to fill: leave the sizes alone there
  if (window.self !== window.top) return;
  var area = document.getElementById('RightHandContent');
  var sheet = document.getElementById('sheetMusicDiv');
  var grid = document.getElementById('musicalInput');
  if (!area || !sheet || !grid || !window.ResizeObserver || !window.matchMedia) return;
  var desktop = window.matchMedia(DESKTOP);
  var zoom = 1;
  var busy = false;

  function setZoom(z) {
    zoom = z;
    sheet.style.zoom = z === 1 ? '' : String(z);
    grid.style.zoom = z === 1 ? '' : String(z);
    writer.redrawSheetMusic();
  }
  // the editor's area grows with its content; the window is what must not scroll
  var overflowing = () => area.getBoundingClientRect().bottom > window.innerHeight + 1;

  function fit() {
    if (busy || printing) return;
    busy = true;
    try {
      if (!desktop.matches) {
        if (zoom !== 1) setZoom(1);
        return;
      }
      var target = fittingZoom({
        zoom: zoom,
        contentHeight: area.getBoundingClientRect().height,
        zoomedHeight: sheet.getBoundingClientRect().height + grid.getBoundingClientRect().height,
        availableHeight: window.innerHeight - area.getBoundingClientRect().top,
      });
      if (target !== zoom) setZoom(target);
      // the sheet music can need another line once it is narrower: step back until it all fits
      while (overflowing() && zoom > 1) setZoom(Math.max(1, Math.round((zoom - STEP) * 100) / 100));
    } finally {
      busy = false;
    }
  }

  // printing (the Print button or the browser's own) uses the normal size: the sheet music is drawn
  // for the page as before, then grows back afterwards
  var printing = false;
  function beforePrint() {
    printing = true;
    if (zoom !== 1) setZoom(1);
  }
  function afterPrint() {
    printing = false;
    fitSoon();
  }
  writer.fitToScreenBeforePrint = beforePrint;
  writer.fitToScreenAfterPrint = afterPrint;
  window.addEventListener('beforeprint', beforePrint);
  window.addEventListener('afterprint', afterPrint);

  var pending = 0;
  function fitSoon() {
    window.cancelAnimationFrame(pending);
    pending = window.requestAnimationFrame(fit);
  }
  var observer = new ResizeObserver(fitSoon);
  [sheet, grid, area].forEach((el) => observer.observe(el));
  var perm = document.getElementById('PermutationOptions');
  if (perm) observer.observe(perm);
  window.addEventListener('resize', fitSoon);
  fitSoon();
}
