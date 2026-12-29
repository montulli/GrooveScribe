// The full-screen count in Chrome on an iPad, whose full-screen mode needs a way of its own. A few seconds in, that
// Chrome puts its bars' room back though the bars are hidden: an empty band over the page, in which nothing can be drawn
// (a fixed layer and the page's own content were both cut off there), and the count shrank to what was left. But the band
// is exactly what the bars took before. So the count keeps the place on the screen it opened in, and only the bars go: the
// whole page goes full screen, and the count is a part of the page, as only the page can be moved about there.
// On the way out Chrome puts its bars back without moving the page down, so the page is put back until that has settled.
// Found out on Mike's iPad (no other browser does this): check any change there. Styling in modern.css.

const BAND_AT_LEAST = 90; // the iPad's own bars (status and home, 66px together) are no band
const PAGE_SCROLL = 600; // where the page is held in full screen: away from its top, where the browser moves it itself
const PLACE_MS = 100;
const SETTLE_MS = 2500;
const NUDGES_MS = [300, 1200]; // the page can sit in the wrong place while its scroll position reads right

/** @returns {boolean} */
export function isChromeOnIOS() {
  return /\bCriOS\//.test(navigator.userAgent);
}

// the screen as it is held (an iPad always gives its upright size)
function screenSize() {
  var short = Math.min(window.screen.width, window.screen.height);
  var long = Math.max(window.screen.width, window.screen.height);
  return window.innerWidth > window.innerHeight
    ? { width: long, height: short }
    : { width: short, height: long };
}

/**
 * @param {HTMLElement} countScreen
 */
export function createCountOnPage(countScreen) {
  var root = document.documentElement;
  var middle = /** @type {HTMLElement} */ (countScreen.querySelector('.countMiddle'));
  var isOpen = false;
  var scrollBefore = 0;
  var barsHeight = 0; // the browser's bars and the iPad's
  var placeTimer = 0;
  var settleTimer = 0;

  function holdPageAt(scroll) {
    if (Math.abs(window.scrollY - scroll) > 0.5) window.scrollTo(0, scroll);
  }

  // the count at the bottom of the screen, as tall as the page was under the browser's bars
  function place() {
    var tall = screenSize().height;
    var lost = tall - window.innerHeight;
    var full = Boolean(document.fullscreenElement);
    var height = full ? tall - barsHeight : window.innerHeight;
    // before the band comes, the iPad's own bars are over and under the page, half of what is lost each
    var under = full && lost < BAND_AT_LEAST ? lost / 2 : 0;
    holdPageAt(full ? PAGE_SCROLL : scrollBefore);
    countScreen.style.height = height + 'px';
    var off = window.innerHeight + under - height - countScreen.getBoundingClientRect().top;
    if (Math.abs(off) > 0.5) {
      countScreen.style.top = (parseFloat(countScreen.style.top) || 0) + off + 'px';
    }
    // sized by the screen, not the page, which changes: the number stays one size
    middle.style.setProperty('--count-gap', Math.min(40, 0.04 * tall) + 'px');
    middle.style.setProperty('--count-most', (0.58 * tall) / 0.711 + 'px');
  }

  function stopSettling() {
    if (!settleTimer) return;
    clearInterval(settleTimer);
    settleTimer = 0;
    window.removeEventListener('touchmove', stopSettling);
    window.removeEventListener('wheel', stopSettling);
    holdPageAt(scrollBefore);
    root.classList.remove('countPageTall');
  }

  function settle() {
    var waited = 0; // since full screen ended
    var nudges = NUDGES_MS.slice();
    settleTimer = window.setInterval(function () {
      if (document.fullscreenElement) return; // still on its way out
      waited += PLACE_MS;
      if (waited >= nudges[0]) {
        nudges.shift();
        window.scrollTo(0, scrollBefore + 1);
        window.requestAnimationFrame(function () {
          if (settleTimer) window.scrollTo(0, scrollBefore);
        });
      } else {
        holdPageAt(scrollBefore);
      }
      if (waited >= SETTLE_MS) stopSettling();
    }, PLACE_MS);
    // the user is scrolling: the page is theirs again
    window.addEventListener('touchmove', stopSettling, { passive: true });
    window.addEventListener('wheel', stopSettling, { passive: true });
  }

  return {
    isOpen: function () {
      return isOpen;
    },

    // not on an iPhone (it has no such mode), nor in half of an iPad's screen
    canOpen: function () {
      var size = screenSize();
      return (
        Boolean(root.requestFullscreen) &&
        Math.min(size.width, size.height) >= 600 &&
        Math.abs(size.width - window.innerWidth) < 2
      );
    },

    open: function () {
      stopSettling();
      isOpen = true;
      scrollBefore = window.scrollY;
      barsHeight = Math.max(0, screenSize().height - window.innerHeight);
      root.classList.add('countOnPage', 'countPageTall');
      root.requestFullscreen().catch(function () {}); // refused: the count fills the page, under the bars
      place();
      placeTimer = window.setInterval(place, PLACE_MS);
      window.addEventListener('resize', place);
    },

    close: function () {
      isOpen = false;
      clearInterval(placeTimer);
      window.removeEventListener('resize', place);
      root.classList.remove('countOnPage'); // still tall, so the page can be moved
      countScreen.style.removeProperty('height');
      countScreen.style.removeProperty('top');
      middle.style.removeProperty('--count-gap');
      middle.style.removeProperty('--count-most');
      holdPageAt(scrollBefore);
      if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
      settle();
    },
  };
}
