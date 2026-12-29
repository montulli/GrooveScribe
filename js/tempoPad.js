// The full-screen count's number pad (Mike's pick): a tap on the tempo opens it, over the tempo row. The new tempo shows
// in the tempo's own place as it is typed, here or on a keyboard; Set, Enter or a tap anywhere else takes it, and Esc
// leaves the tempo as it was. (Not the device's own keyboard: that would cover the tempo, at the bottom of the screen.)
// Styling is in modern.css ("The tempo's number pad").

const MOST_DIGITS = 3;
const BACK = 'back';
const NOTHING_TYPED = '\u2013';

/**
 * What has been typed, after one more key.
 * @param {string | null} typed null before the first key: the old tempo still shows, and the first digit replaces it
 * @param {string} key a digit, or 'back'
 * @returns {string | null}
 */
export function typeTempo(typed, key) {
  var text = typed || '';
  if (key === BACK) return text.slice(0, -1);
  if (text.length >= MOST_DIGITS || (key === '0' && !text)) return typed;
  return text + key;
}

export function tempoPadHTML() {
  var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(function (digit) {
    return '<button type="button" data-key="' + digit + '">' + digit + '</button>';
  });
  return (
    '<div class="tempoPad" id="countScreenPad" role="group" aria-label="Type the tempo">' +
    keys.join('') +
    '<button type="button" class="tempoPadBack" data-key="' +
    BACK +
    '" aria-label="Delete the last digit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6h11v12H9l-6-6zM12.5 9.5l5 5M17.5 9.5l-5 5"/></svg></button>' +
    '<button type="button" data-key="0">0</button>' +
    '<button type="button" class="tempoPadSet" data-key="set">Set</button>' +
    '</div>'
  );
}

/**
 * @param {HTMLElement} countScreen holds the pad's markup, the tempo and .countBehindPad (what a tap elsewhere lands on)
 * @param {{getTempo: () => number, setTempo: (tempo: number) => void, showTempo: () => void}} tempo
 */
export function createTempoPad(countScreen, tempo) {
  var isOpen = false;
  /** @type {string | null} */
  var typed = null;

  function press(key) {
    if (key === 'set') {
      close(true);
    } else {
      typed = typeTempo(typed, key);
      tempo.showTempo();
    }
  }

  function open() {
    isOpen = true;
    typed = null;
    countScreen.classList.add('pickingTempo');
  }

  /** @param {boolean} [take] the tempo typed, if there is one */
  function close(take) {
    if (!isOpen) return;
    isOpen = false;
    countScreen.classList.remove('pickingTempo');
    if (take && typed) tempo.setTempo(Number(typed));
    tempo.showTempo();
  }

  countScreen.querySelector('.tempoPad').addEventListener('click', function (event) {
    var button = /** @type {HTMLElement} */ (event.target).closest('button');
    if (button) press(button.getAttribute('data-key'));
  });
  countScreen.querySelector('.countBehindPad').addEventListener('click', function () {
    close(true);
  });
  countScreen.querySelector('.countBpm').addEventListener('click', function () {
    if (isOpen) close(true);
    else open();
  });

  return {
    close: close,

    // what the tempo's place shows
    text: function () {
      if (!isOpen || typed === null) return String(tempo.getTempo());
      return typed || NOTHING_TYPED;
    },

    /**
     * @param {KeyboardEvent} event
     * @returns {boolean} the pad took it
     */
    answerKey: function (event) {
      if (!isOpen || event.ctrlKey || event.metaKey || event.altKey) return false;
      if (/^\d$/.test(event.key)) press(event.key);
      else if (event.key === 'Backspace') press(BACK);
      else if (event.key === 'Enter') close(true);
      else if (event.key === 'Escape') close(false);
      else return false;
      return true;
    },
  };
}
