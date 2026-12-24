// Drag one of a list's items to another place: a book page's exercises (js/bookPage.js), by their numbers over the
// sheet music or by their lines in the page preview (Mike's pick). The others make room as it passes them, and it goes
// in where it is let go. A press that hardly moves is still a click, and Esc puts the item back. Works with a mouse, a
// pen or a finger (the items need touch-action: none). Meanwhile the list has the class `dragging`, the item `dragged`.

const START_AFTER = 5; // pixels: less is a click with an unsteady hand
const PAST_THE_END = 8; // pixels an item can be dragged past the first or the last place

/**
 * @typedef {{start: number, size: number}} Box where an item starts, and how big it is, along the list
 */

/**
 * The place an item goes to if it is let go now: past each neighbour whose middle its front edge has crossed.
 * @param {Box[]} boxes the items, in order
 * @param {number} from the place it was picked up from (0 = the first)
 * @param {number} moved how far it has been dragged
 * @returns {number}
 */
export function placeAfterDrag(boxes, from, moved) {
  var start = boxes[from].start + moved;
  var end = start + boxes[from].size;
  var middle = function (i) {
    return boxes[i].start + boxes[i].size / 2;
  };
  var to = from;
  if (moved > 0) {
    while (to < boxes.length - 1 && end > middle(to + 1)) to++;
  } else {
    while (to > 0 && start < middle(to - 1)) to--;
  }
  return to;
}

/**
 * How far each item moves aside to make room at `to` for the one picked up at `from`.
 * @param {Box[]} boxes the items, in order, evenly spaced
 * @param {number} from
 * @param {number} to
 * @returns {number[]}
 */
export function movesAside(boxes, from, to) {
  var gap = boxes.length > 1 ? boxes[1].start - boxes[0].start - boxes[0].size : 0;
  var step = boxes[from].size + gap;
  return boxes.map(function (box, i) {
    if (i > from && i <= to) return -step;
    if (i < from && i >= to) return step;
    return 0;
  });
}

/**
 * @param {HTMLElement} list
 * @param {string} itemSelector its items
 * @param {boolean} vertical the items sit one under another (else side by side)
 * @param {(from: number, to: number) => void} onMove called when an item is let go in another place (0 = the first)
 */
export function dragToMove(list, itemSelector, vertical, onMove) {
  // the press being followed; its boxes are measured once it moves far enough to be a drag
  /** @type {{pointer: number, x: number, y: number, item: HTMLElement, items: HTMLElement[], boxes: Box[]|null,
   *   from: number, to: number, cancelled: boolean}|null} */
  var drag = null;

  function place(el, along) {
    var across = vertical ? '0 ' : '';
    el.style.translate = along ? across + along + 'px' : '';
  }

  function pickUp() {
    drag.boxes = drag.items.map(function (el) {
      var r = el.getBoundingClientRect();
      return vertical ? { start: r.top, size: r.height } : { start: r.left, size: r.width };
    });
    list.setPointerCapture(drag.pointer); // (only now: a captured press would click the list, not the item)
    list.classList.add('dragging');
    drag.item.classList.add('dragged');
  }

  function putBack() {
    list.classList.remove('dragging');
    drag.item.classList.remove('dragged');
    drag.items.forEach(function (el) {
      place(el, 0);
    });
  }

  function onPointerMove(e) {
    if (e.pointerId !== drag.pointer || drag.cancelled) return;
    var moved = vertical ? e.clientY - drag.y : e.clientX - drag.x;
    if (!drag.boxes) {
      if (Math.abs(moved) < START_AFTER) return;
      pickUp();
    }
    var boxes = drag.boxes;
    var own = boxes[drag.from];
    var last = boxes[boxes.length - 1];
    moved = Math.max(moved, boxes[0].start - own.start - PAST_THE_END);
    moved = Math.min(moved, last.start + last.size - own.start - own.size + PAST_THE_END);
    drag.to = placeAfterDrag(boxes, drag.from, moved);
    var aside = movesAside(boxes, drag.from, drag.to);
    drag.items.forEach(function (el, i) {
      place(el, i === drag.from ? moved : aside[i]);
    });
  }

  // letting go sends a click too: it isn't one on the item
  function ignoreClick() {
    var ignore = function (e) {
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('click', ignore, true);
    setTimeout(function () {
      window.removeEventListener('click', ignore, true);
    }, 0);
  }

  function onLetGo(e) {
    if (e.pointerId !== drag.pointer) return;
    var done = drag;
    stopFollowing();
    if (!done.boxes) return; // it never moved: a click
    ignoreClick();
    if (!done.cancelled && e.type === 'pointerup' && done.to !== done.from)
      onMove(done.from, done.to);
  }

  // Esc puts the item back (and does nothing else, such as closing the preview); the button may still be down
  function onKeyDown(e) {
    if (e.key !== 'Escape' || !drag.boxes || drag.cancelled) return;
    e.preventDefault();
    e.stopPropagation();
    drag.cancelled = true;
    putBack();
  }

  function stopFollowing() {
    if (drag.boxes) putBack();
    drag = null;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onLetGo);
    window.removeEventListener('pointercancel', onLetGo);
    window.removeEventListener('keydown', onKeyDown, true);
  }

  list.addEventListener('pointerdown', function (e) {
    if (drag && e.pointerId !== drag.pointer) return; // a second finger
    if (drag) stopFollowing(); // (the last press never said it ended)
    if (e.button !== 0) return;
    var item = /** @type {HTMLElement|null} */ (
      /** @type {HTMLElement} */ (e.target).closest(itemSelector)
    );
    if (!item) return;
    var items = /** @type {HTMLElement[]} */ (Array.from(list.querySelectorAll(itemSelector)));
    var from = items.indexOf(item);
    drag = {
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      item: item,
      items: items,
      boxes: null,
      from: from,
      to: from,
      cancelled: false,
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onLetGo);
    window.addEventListener('pointercancel', onLetGo);
    window.addEventListener('keydown', onKeyDown, true); // (before the preview's own Esc)
  });
}
