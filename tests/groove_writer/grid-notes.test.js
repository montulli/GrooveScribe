import { describe, it, expect, beforeEach, vi, afterAll } from 'vitest';
import {
  newGrooveWriter,
  buildGridDOM,
  shimCrossModuleConstants,
} from '../helpers/loadGrooveWriter.js';

// noteLeftClick/noteOnMouseEnter always pass make_sound=true, which calls
// play_single_note_for_note_setting() -> MIDI.WebAudio.noteOn(...). The
// `MIDI` (MIDI.js) global is also not present under jsdom, so we mock the
// two entry points groove_writer.js can call.
function makeMidiMock() {
  return {
    WebAudio: { noteOn: vi.fn() },
    AudioTag: { noteOn: vi.fn() },
  };
}

// Elements grooveDataFromClickableUI / updateSheetMusic (called by every
// note-mutating method) reach for beyond the note grid itself.
function addExtraFixtures() {
  const extra = document.createElement('div');
  extra.innerHTML =
    '<textarea id="ABCsource"></textarea><div id="svgTarget"></div><div id="diverr"></div>';
  document.body.appendChild(extra);

  // Context menus referenced by noteRightClick/noteLabelClick.
  const menuIds = [
    'stickingContextMenu',
    'hhContextMenu',
    'tom1ContextMenu',
    'tom4ContextMenu',
    'snareContextMenu',
    'kickContextMenu',
    'stickingsLabelContextMenu',
    'hhLabelContextMenu',
    'tom1LabelContextMenu',
    'tom4LabelContextMenu',
    'snareLabelContextMenu',
    'kickLabelContextMenu',
  ];
  menuIds.forEach((id) => {
    const ul = document.createElement('ul');
    ul.id = id;
    document.body.appendChild(ul);
  });
}

let gw;

beforeEach(async () => {
  document.body.innerHTML = '';
  shimCrossModuleConstants();
  globalThis.MIDI = makeMidiMock();
  gw = await newGrooveWriter();
  buildGridDOM(gw, 1);
  addExtraFixtures();
  // Stub cascading render helpers not under test here (heavy SVG/ABC/URL work).
  gw.refresh_ABC = vi.fn();
  gw.updateCurrentURL = vi.fn();
  gw.displayNewSVG = vi.fn();
});

// an opened note menu waits 100ms before a click closes it (groove_utils.js): let that pass before the page goes
afterAll(() => new Promise((done) => setTimeout(done, 150)));

describe('GrooveWriter clickable grid: grooveDataFromClickableUI', () => {
  it('returns all-false arrays sized notesPerMeasure * numberOfMeasures on an empty grid', () => {
    const gd = gw.grooveDataFromClickableUI();
    const expectedLen = gw.notesPerMeasure() * gw.numberOfMeasures();

    expect(gd.hh_array).toHaveLength(expectedLen);
    expect(gd.snare_array).toHaveLength(expectedLen);
    expect(gd.kick_array).toHaveLength(expectedLen);
    expect(gd.hh_array.every((v) => v === false)).toBe(true);
    expect(gd.snare_array.every((v) => v === false)).toBe(true);
    expect(gd.kick_array.every((v) => v === false)).toBe(true);
  });

  it('toms_array is a 4-slot array but only index 0 (tom1) and 3 (tom4) are ever populated', () => {
    // Quirk: toms_array is declared as [[],[],[],[]] (one slot per rack/floor
    // tom) but the writer only ever reads/writes tom1 and tom4 (see
    // set_tom1_state/set_tom4_state) -- indices 1 and 2 are permanently empty.
    const gd = gw.grooveDataFromClickableUI();
    expect(gd.toms_array).toHaveLength(4);
    expect(gd.toms_array[1]).toEqual([]);
    expect(gd.toms_array[2]).toEqual([]);
    expect(gd.toms_array[0]).toHaveLength(gw.notesPerMeasure() * gw.numberOfMeasures());
    expect(gd.toms_array[3]).toHaveLength(gw.notesPerMeasure() * gw.numberOfMeasures());
  });

  it('showStickings/showToms default to false, and sticking_array is only populated when stickings are shown', () => {
    let gd = gw.grooveDataFromClickableUI();
    expect(gd.showStickings).toBe(false);
    expect(gd.showToms).toBe(false);
    expect(gd.sticking_array).toEqual([]); // not collected while hidden

    gw.stickingsShowHide(true, true, true); // force show, don't re-render
    gd = gw.grooveDataFromClickableUI();
    expect(gd.showStickings).toBe(true);
    expect(gd.sticking_array).toHaveLength(gw.notesPerMeasure() * gw.numberOfMeasures());
    // Quirk: an "off" sticking reads back as the ABC_STICK_OFF string '""x',
    // NOT boolean false like the other (hh/snare/kick/tom) arrays.
    expect(gd.sticking_array.every((v) => v === '""x')).toBe(true);
  });

  it('showToms toggles the toms_array between all-false placeholders and real (still-off) tom states', () => {
    gw.showHideToms(true, true, true);
    const gd = gw.grooveDataFromClickableUI();
    expect(gd.showToms).toBe(true);
    expect(gd.toms_array[0].every((v) => v === false)).toBe(true); // off tom reads back as false, same as hh/snare/kick
  });
});

describe('GrooveWriter clickable grid: noteLeftClick', () => {
  const ev = { target: {}, preventDefault() {}, stopPropagation() {} };

  it('toggles a hi-hat note on (normal) then back off', () => {
    gw.noteLeftClick(ev, 'hh', 0);
    expect(gw.grooveDataFromClickableUI().hh_array[0]).toBe('^g'); // constant_ABC_HH_Normal
    gw.noteLeftClick(ev, 'hh', 0);
    expect(gw.grooveDataFromClickableUI().hh_array[0]).toBe(false);
  });

  it('toggles a snare note on as a normal stroke, like every other drum (Mike: not an accent)', () => {
    gw.noteLeftClick(ev, 'snare', 1);
    expect(gw.grooveDataFromClickableUI().snare_array[1]).toBe('c'); // constant_ABC_SN_Normal
    gw.noteLeftClick(ev, 'snare', 1);
    expect(gw.grooveDataFromClickableUI().snare_array[1]).toBe(false);
  });

  it('makes a snare note an accent on a double click (Mike: one click normal, another off, a double click accent)', () => {
    const cell = document.getElementById('snare1');
    const click = {
      target: cell,
      currentTarget: cell,
      pointerType: 'mouse',
      preventDefault() {},
      stopPropagation() {},
    };
    gw.noteLeftClick(click, 'snare', 1);
    gw.noteLeftClick(click, 'snare', 1); // quickly, on the same note
    expect(gw.grooveDataFromClickableUI().snare_array[1]).toBe('!accent!c'); // constant_ABC_SN_Accent
    gw.noteLeftClick(click, 'snare', 1);
    expect(gw.grooveDataFromClickableUI().snare_array[1]).toBe(false); // a later single click turns it off
  });

  it('makes a hi-hat note an accent on a double click, as the snare (Mike)', () => {
    const cell = document.getElementById('hi-hat0');
    const click = {
      target: cell,
      currentTarget: cell,
      pointerType: 'mouse',
      preventDefault() {},
      stopPropagation() {},
    };
    gw.noteLeftClick(click, 'hh', 0);
    gw.noteLeftClick(click, 'hh', 0);
    expect(gw.grooveDataFromClickableUI().hh_array[0]).toBe('!accent!^g'); // constant_ABC_HH_Accent
    gw.noteLeftClick(click, 'hh', 0);
    expect(gw.grooveDataFromClickableUI().hh_array[0]).toBe(false);
  });

  it('sounds a click after 200ms, and a double click as only the accent, dropping the first at the second press (Mike)', () => {
    vi.useFakeTimers();
    try {
      const cell = document.getElementById('snare1');
      const click = {
        target: cell,
        currentTarget: cell,
        pointerType: 'mouse',
        preventDefault() {},
        stopPropagation() {},
      };
      const played = globalThis.MIDI.WebAudio.noteOn;
      const sounds = () => played.mock.calls.splice(0).map((call) => call[1]);
      sounds();
      gw.noteLeftClick(click, 'snare', 1);
      vi.advanceTimersByTime(199);
      expect(sounds()).toEqual([]);
      vi.advanceTimersByTime(1);
      expect(sounds()).toEqual([38]); // constant_OUR_MIDI_SNARE_NORMAL
      vi.advanceTimersByTime(500);
      gw.noteLeftClick(click, 'snare', 1); // off: no sound
      vi.advanceTimersByTime(500);
      expect(sounds()).toEqual([]);

      gw.noteLeftClick(click, 'snare', 1);
      vi.advanceTimersByTime(150);
      cell.dispatchEvent(new Event('pointerdown')); // the second click's press ...
      vi.advanceTimersByTime(100);
      expect(sounds()).toEqual([]);
      gw.noteLeftClick(click, 'snare', 1); // ... and its release, 250ms after the first
      vi.advanceTimersByTime(500);
      expect(sounds()).toEqual([22]); // constant_OUR_MIDI_SNARE_ACCENT
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a double click on the kick as two plain clicks (on, then off)', () => {
    const cell = document.getElementById('kick0');
    const click = {
      target: cell,
      currentTarget: cell,
      pointerType: 'mouse',
      preventDefault() {},
      stopPropagation() {},
    };
    gw.noteLeftClick(click, 'kick', 0);
    gw.noteLeftClick(click, 'kick', 0);
    expect(gw.grooveDataFromClickableUI().kick_array[0]).toBe(false);
  });

  it('toggles a kick note on (normal) then back off', () => {
    gw.noteLeftClick(ev, 'kick', 2);
    expect(gw.grooveDataFromClickableUI().kick_array[2]).toBe('F'); // constant_ABC_KI_Normal
    gw.noteLeftClick(ev, 'kick', 2);
    expect(gw.grooveDataFromClickableUI().kick_array[2]).toBe(false);
  });

  it('toggles tom1 and tom4 notes on (normal) then back off', () => {
    gw.showHideToms(true, true, true);
    gw.noteLeftClick(ev, 'tom1', 3);
    gw.noteLeftClick(ev, 'tom4', 4);
    let gd = gw.grooveDataFromClickableUI();
    expect(gd.toms_array[0][3]).toBe('e'); // constant_ABC_T1_Normal
    expect(gd.toms_array[3][4]).toBe('A'); // constant_ABC_T4_Normal

    gw.noteLeftClick(ev, 'tom1', 3);
    gw.noteLeftClick(ev, 'tom4', 4);
    gd = gw.grooveDataFromClickableUI();
    expect(gd.toms_array[0][3]).toBe(false);
    expect(gd.toms_array[3][4]).toBe(false);
  });

  it('rotates sticking state off -> right -> left -> both -> kick -> count -> off on repeated clicks', () => {
    gw.stickingsShowHide(true, true, true);
    const cycle = ['"R"x', '"L"x', '"R/L"x', '"K"x', '"count"x', '""x'];
    cycle.forEach((expected) => {
      gw.noteLeftClick(ev, 'sticking', 0);
      expect(gw.grooveDataFromClickableUI().sticking_array[0]).toBe(expected);
    });
  });
});

describe('GrooveWriter clickable grid: noteRightClick / notePopupClick', () => {
  it('noteRightClick opens the matching context menu and records which note was clicked', () => {
    const ev = { clientX: 10, clientY: 20, preventDefault() {}, stopPropagation() {} };
    const returnedError = gw.noteRightClick(ev, 'hh', 3);
    expect(returnedError).toBe(false); // false == "handled ok", per the function's own doc comment

    const menu = document.getElementById('hhContextMenu');
    expect(menu.style.display).toBe('block');
    // Positioned relative to the click, offset -75px on X (vs. -35px for label menus).
    expect(menu.style.top).toBe(`${20 - 30}px`);
    expect(menu.style.left).toBe(`${10 - 75}px`);
  });

  it('noteRightClick returns true (error) for an unknown note type (no matching context menu)', () => {
    const ev = { clientX: 10, clientY: 20, preventDefault() {}, stopPropagation() {} };
    const returnedError = gw.noteRightClick(ev, 'bogus', 0);
    expect(returnedError).toBe(true);
  });

  it('notePopupClick applies the chosen articulation to the note last opened via noteRightClick', () => {
    const ev = { clientX: 10, clientY: 20, preventDefault() {}, stopPropagation() {} };
    gw.noteRightClick(ev, 'hh', 4); // records class_which_index_last_clicked = 4
    gw.notePopupClick('hh', 'ride');
    expect(gw.grooveDataFromClickableUI().hh_array[4]).toBe("^A'"); // constant_ABC_HH_Ride
  });

  it('notePopupClick works for tom1/tom4 via the set_tom1_state/set_tom4_state indirection', () => {
    const ev = { clientX: 1, clientY: 1, preventDefault() {}, stopPropagation() {} };
    gw.showHideToms(true, true, true);
    gw.noteRightClick(ev, 'tom1', 2);
    gw.notePopupClick('tom1', 'normal');
    expect(gw.grooveDataFromClickableUI().toms_array[0][2]).toBe('e');
  });
});

describe('GrooveWriter clickable grid: noteOnMouseEnter', () => {
  it('does nothing when hovering without ctrl or alt held', () => {
    gw.noteOnMouseEnter({ ctrlKey: false, altKey: false }, 'hh', 6);
    expect(gw.grooveDataFromClickableUI().hh_array[6]).toBe(false);
  });

  it('turns the note on when ctrlKey is held', () => {
    gw.noteOnMouseEnter({ ctrlKey: true, altKey: false }, 'hh', 5);
    expect(gw.grooveDataFromClickableUI().hh_array[5]).toBe('^g');
  });

  it('turns the note off when altKey is held', () => {
    gw.noteOnMouseEnter({ ctrlKey: true, altKey: false }, 'hh', 5); // turn on first
    gw.noteOnMouseEnter({ ctrlKey: false, altKey: true }, 'hh', 5);
    expect(gw.grooveDataFromClickableUI().hh_array[5]).toBe(false);
  });

  it('also drives snare and kick (as normal)', () => {
    gw.noteOnMouseEnter({ ctrlKey: true, altKey: false }, 'snare', 7);
    gw.noteOnMouseEnter({ ctrlKey: true, altKey: false }, 'kick', 8);
    const gd = gw.grooveDataFromClickableUI();
    expect(gd.snare_array[7]).toBe('c');
    expect(gd.kick_array[8]).toBe('F');
  });

  it('drives tom1/tom4 (as normal) when toms are shown', () => {
    gw.showHideToms(true, true, true); // force show, don't re-render
    gw.noteOnMouseEnter({ ctrlKey: true, altKey: false }, 'tom1', 3);
    gw.noteOnMouseEnter({ ctrlKey: true, altKey: false }, 'tom4', 4);
    const gd = gw.grooveDataFromClickableUI();
    expect(gd.toms_array[0][3]).toBe('e'); // constant_ABC_T1_Normal
    expect(gd.toms_array[3][4]).toBe('A'); // constant_ABC_T4_Normal
  });

  it('drives stickings (ctrl -> right, alt -> off) when stickings are shown', () => {
    gw.stickingsShowHide(true, true, true); // force show, don't re-render
    gw.noteOnMouseEnter({ ctrlKey: true, altKey: false }, 'sticking', 2);
    expect(gw.grooveDataFromClickableUI().sticking_array[2]).toBe('"R"x'); // constant_ABC_STICK_R
    gw.noteOnMouseEnter({ ctrlKey: false, altKey: true }, 'sticking', 2);
    expect(gw.grooveDataFromClickableUI().sticking_array[2]).toBe('""x'); // constant_ABC_STICK_OFF
  });
});

describe('GrooveWriter clickable grid: noteLabelClick / noteLabelPopupClick', () => {
  const evAt = (x, y) => ({ clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} });

  it('noteLabelClick opens the label context menu for the given instrument', () => {
    gw.noteLabelClick(evAt(15, 25), 'hh', 1);
    const menu = document.getElementById('hhLabelContextMenu');
    expect(menu.style.display).toBe('block');
    // Label-menu offset is -35px on X (vs. -75px for per-note right-click menus).
    expect(menu.style.left).toBe(`${15 - 35}px`);
  });

  it('"all_on" turns every note of the measure on (hh -> normal)', () => {
    gw.noteLabelClick(evAt(1, 1), 'hh', 1);
    gw.noteLabelPopupClick('hh', 'all_on');
    const gd = gw.grooveDataFromClickableUI();
    expect(gd.hh_array.every((v) => v === '^g')).toBe(true);
  });

  it('"all_off" turns every note of the measure off, even if individually set beforehand', () => {
    const ev = { target: {}, preventDefault() {}, stopPropagation() {} };
    gw.noteLeftClick(ev, 'hh', 0);
    gw.noteLeftClick(ev, 'hh', 1);

    gw.noteLabelClick(evAt(1, 1), 'hh', 1);
    gw.noteLabelPopupClick('hh', 'all_off');
    const gd = gw.grooveDataFromClickableUI();
    expect(gd.hh_array.every((v) => v === false)).toBe(true);
  });

  it('"downbeats" alternates normal/off starting on-beat', () => {
    gw.noteLabelClick(evAt(1, 1), 'hh', 1);
    gw.noteLabelPopupClick('hh', 'downbeats');
    const gd = gw.grooveDataFromClickableUI();
    gd.hh_array.forEach((v, i) => {
      expect(v).toBe(i % 2 === 0 ? '^g' : false);
    });
  });

  it('"cancel" is a no-op', () => {
    const ev = { target: {}, preventDefault() {}, stopPropagation() {} };
    gw.noteLeftClick(ev, 'hh', 0);
    const before = gw.grooveDataFromClickableUI().hh_array.slice();

    gw.noteLabelClick(evAt(1, 1), 'hh', 1);
    gw.noteLabelPopupClick('hh', 'cancel');

    expect(gw.grooveDataFromClickableUI().hh_array).toEqual(before);
  });

  it('"alternate" sticking action alternates right/left starting on-beat', () => {
    gw.stickingsShowHide(true, true, true);
    gw.noteLabelClick(evAt(1, 1), 'stickings', 1);
    gw.noteLabelPopupClick('stickings', 'alternate');
    const gd = gw.grooveDataFromClickableUI();
    expect(gd.sticking_array[0]).toBe('"R"x');
    expect(gd.sticking_array[1]).toBe('"L"x');
    expect(gd.sticking_array[2]).toBe('"R"x');
    expect(gd.sticking_array[3]).toBe('"L"x');
  });

  it('"all_on_ghost" sets every snare note in the measure to a ghost note', () => {
    gw.noteLabelClick(evAt(1, 1), 'snare', 1);
    gw.noteLabelPopupClick('snare', 'all_on_ghost');
    const gd = gw.grooveDataFromClickableUI();
    expect(gd.snare_array.every((v) => v === '!(.!!).!c')).toBe(true); // constant_ABC_SN_Ghost
  });

  it('"mute" action delegates to muteInstrument for the clicked measure/instrument', () => {
    gw.noteLabelClick(evAt(1, 1), 'hh', 1);
    gw.noteLabelPopupClick('hh', 'mute');
    expect(document.getElementById('unmutehhButton1').style.display).toBe('inline-block');
  });
});

describe('GrooveWriter clickable grid: muteInstrument', () => {
  it('shows the unmute button when muting, hides it when unmuting', () => {
    const btn = document.getElementById('unmutehhButton1');
    expect(btn.style.display).not.toBe('inline-block');

    gw.muteInstrument('hh', 1, true);
    expect(btn.style.display).toBe('inline-block');

    gw.muteInstrument('hh', 1, false);
    expect(btn.style.display).toBe('none');
  });
});

describe('GrooveWriter clickable grid: clearNotesAndText', () => {
  it('turns every instrument off, including stickings and toms, across the whole grid', () => {
    const ev = { target: {}, preventDefault() {}, stopPropagation() {} };
    gw.showHideToms(true, true, true);
    gw.stickingsShowHide(true, true, true);

    gw.noteLeftClick(ev, 'hh', 0);
    gw.noteLeftClick(ev, 'snare', 1);
    gw.noteLeftClick(ev, 'kick', 2);
    gw.noteLeftClick(ev, 'tom1', 3);
    gw.noteLeftClick(ev, 'tom4', 4);
    gw.noteLeftClick(ev, 'sticking', 0);

    // sanity: notes are actually on before clearing
    let gd = gw.grooveDataFromClickableUI();
    expect(gd.hh_array[0]).not.toBe(false);
    expect(gd.sticking_array[0]).not.toBe('""x');

    gw.clearNotesAndText();

    gd = gw.grooveDataFromClickableUI();
    expect(gd.hh_array.every((v) => v === false)).toBe(true);
    expect(gd.snare_array.every((v) => v === false)).toBe(true);
    expect(gd.kick_array.every((v) => v === false)).toBe(true);
    expect(gd.toms_array[0].every((v) => v === false)).toBe(true);
    expect(gd.toms_array[3].every((v) => v === false)).toBe(true);
    // Sticking's "off" is the ABC_STICK_OFF string, not boolean false (same
    // quirk as the baseline-grid test above).
    expect(gd.sticking_array.every((v) => v === '""x')).toBe(true);
  });
});
