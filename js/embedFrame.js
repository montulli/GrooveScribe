// The editor inside another site's <iframe> (a teacher's own lesson page, say): keep the frame as tall as
// the editor, and show dialogs in the part of the frame that is on screen. See EMBEDDING.md.
//
// GrooveScribe posts { type: 'groovescribe:height', height } to the page around it whenever the editor's
// height changes, and answers { type: 'groovescribe:getHeight' } with it. That page can set its frame's
// height from it, so the editor never scrolls inside the frame. In a frame taller than the screen, a dialog
// centred in the frame could be off screen, so the page also posts { type: 'groovescribe:viewport', top,
// height }: the part of the frame on screen. Dialogs (.navModal) then cover and centre in that part.
//
// On the editor's own page and in the apps (no frame around it) none of this runs. Only numbers are passed.

// A dialog area is the part of the frame on screen, never shorter than this; a dialog taller than its area (Groove
// Info on a phone held sideways) scrolls inside it, so Done and Cancel can be reached. (It used to be at least 560px,
// the tallest dialog's height, which put Done below a phone's screen.)
const DIALOG_MIN_HEIGHT = 240;

// how far down the page an element's content reaches (its children's bottoms, not its own box, which can
// be stretched to the frame's height and would then never let the frame shrink again)
function contentBottom(element) {
  const style = getComputedStyle(element);
  if (style.display === 'none') return 0;
  let bottom = element.getBoundingClientRect().top;
  for (const child of element.children) {
    const childStyle = getComputedStyle(child);
    if (childStyle.display === 'none' || childStyle.position === 'fixed') continue;
    const rect = child.getBoundingClientRect();
    bottom = Math.max(bottom, rect.bottom + (parseFloat(childStyle.marginBottom) || 0));
  }
  return bottom + element.scrollTop + (parseFloat(style.paddingBottom) || 0);
}

function editorHeight() {
  const parts = ['RightHandContent', 'divisionSidebar']
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  const bottom = Math.max(0, ...parts.map(contentBottom));
  return Math.ceil(bottom + window.scrollY);
}

function showDialogsIn(top, height) {
  if (!Number.isFinite(top) || !Number.isFinite(height) || height <= 0) return;
  const frameHeight = window.innerHeight;
  const areaHeight = Math.min(frameHeight, Math.max(height, DIALOG_MIN_HEIGHT));
  const areaTop = Math.max(0, Math.min(top, frameHeight - areaHeight));
  for (const dialog of document.querySelectorAll('.navModal')) {
    dialog.style.top = areaTop + 'px';
    dialog.style.bottom = 'auto';
    dialog.style.height = areaHeight + 'px';
    const card = dialog.querySelector('.navModalCard');
    if (card) card.style.maxHeight = areaHeight - 16 + 'px'; // (the stylesheet's 100dvh is the whole frame's)
  }
}

export function initEmbedFrame() {
  if (window.parent === window) return;

  let lastHeight = 0;
  let scheduled = false;
  const postHeight = () => {
    scheduled = false;
    const height = editorHeight();
    if (height === lastHeight) return;
    lastHeight = height;
    window.parent.postMessage({ type: 'groovescribe:height', height }, '*');
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(postHeight);
  };

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || !event.data || typeof event.data !== 'object') return;
    if (event.data.type === 'groovescribe:getHeight') {
      lastHeight = 0;
      schedule();
    } else if (event.data.type === 'groovescribe:viewport') {
      showDialogsIn(Number(event.data.top), Number(event.data.height));
    }
  });

  // the editor's height changes with what is shown (measures, toms, stickings, permutations, view mode)
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(schedule);
    const content = document.getElementById('RightHandContent');
    if (content) {
      observer.observe(content);
      for (const child of content.children) observer.observe(child);
    }
    const sidebar = document.getElementById('divisionSidebar');
    if (sidebar) observer.observe(sidebar);
  }
  window.addEventListener('load', schedule);
  window.addEventListener('resize', schedule);
  schedule();
}
