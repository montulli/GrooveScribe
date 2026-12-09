import { describe, it, expect } from 'vitest';
import {
  get_permutation_display_flags,
  get_permutation_pre_ABC,
  get_permutation_post_ABC,
  get_kick16th_permutation_array,
  get_kick16th_permutation_array_minus_some,
  get_stepped_hats_permutation_array,
  filter_kick_array_for_stepped_hats,
  merge_kick_arrays,
} from '../js/permutations.js';
import { permutationOptionTypes } from '../js/viewHtml.js';
import {
  constant_ABC_KI_Normal,
  constant_ABC_KI_SandK,
  constant_ABC_KI_Splash,
} from '../js/constants.js';

const only =
  (...on) =>
  (s) =>
    on.includes(s);

describe('permutation section layout (issue #12)', () => {
  it('all sections on: heading on the first, close on the last (unchanged defaults)', () => {
    const all = () => true;
    expect(get_permutation_display_flags(1, all)).toEqual({ showTitle: true, isLast: false });
    expect(get_permutation_display_flags(4, all)).toEqual({ showTitle: false, isLast: true });
    expect(get_permutation_pre_ABC(1, true)).toBe(get_permutation_pre_ABC(1));
    expect(get_permutation_post_ABC(4, false, true)).toBe(
      get_permutation_post_ABC(4, false, false)
    );
  });

  it('unticking the "1" moves the heading to the next displayed section', () => {
    const isActive = only(2, 3, 4);
    expect(get_permutation_display_flags(2, isActive).showTitle).toBe(true);
    expect(get_permutation_display_flags(3, isActive).showTitle).toBe(false);
    expect(get_permutation_pre_ABC(2, true)).toMatch(
      /^T: \nP: Singles\n%\n%\n% singles on the "e"/
    );
    expect(get_permutation_pre_ABC(2, false)).not.toMatch(/P: Singles/);
  });

  it('unticking the "a" closes the measure on the last displayed section', () => {
    const isActive = only(1, 2, 3);
    expect(get_permutation_display_flags(3, isActive).isLast).toBe(true);
    expect(get_permutation_post_ABC(3, false, true)).toBe('|\n');
    expect(get_permutation_post_ABC(3, false, false)).toBe('\\\n');
  });

  it('groups are independent, and ostinato/quads are untouched', () => {
    const isActive = only(6, 7);
    expect(get_permutation_display_flags(6, isActive)).toEqual({ showTitle: true, isLast: false });
    expect(get_permutation_display_flags(7, isActive)).toEqual({ showTitle: false, isLast: true });
    expect(get_permutation_display_flags(0, isActive)).toEqual({ showTitle: false, isLast: false });
    expect(get_permutation_pre_ABC(15, true)).toBe(get_permutation_pre_ABC(15));
  });
});

describe('stepped hats permutation (hi-hat foot)', () => {
  const SPLASH = constant_ABC_KI_Splash;
  const notesAt = (arr) => arr.map((n, i) => (n === false ? -1 : i)).filter((i) => i >= 0);

  it("uses the kick permutation's places, played on the hi-hat foot", () => {
    for (const usingTriplets of [false, true]) {
      for (const section of usingTriplets ? [0, 1, 2, 3, 5, 6, 7, 11] : [...Array(16).keys()]) {
        const kick = get_kick16th_permutation_array(section, usingTriplets);
        const hats = get_stepped_hats_permutation_array(section, usingTriplets, false);
        expect(hats).toHaveLength(kick.length);
        expect(notesAt(hats)).toEqual(notesAt(kick));
        expect(hats.every((n) => n === false || n === SPLASH)).toBe(true);
      }
    }
  });

  it('"Simplify multiple hi-hats" uses the simplified kick places', () => {
    const simplified = get_stepped_hats_permutation_array(8, false, true);
    expect(notesAt(simplified)).toEqual(
      notesAt(get_kick16th_permutation_array_minus_some(8, false))
    );
    expect(simplified[0]).toBe(false); // no step on the "1" right after the "4a"
    expect(get_stepped_hats_permutation_array(8, false, false)[0]).toBe(SPLASH);
  });

  it('keeps the kicks from a kick row and drops its hi-hat foot notes', () => {
    const KICK = constant_ABC_KI_Normal;
    const BOTH = constant_ABC_KI_SandK;
    expect(filter_kick_array_for_stepped_hats([KICK, SPLASH, BOTH, false])).toEqual([
      KICK,
      false,
      KICK,
      false,
    ]);
    // merged under the permutation: a step on a kick becomes kick & hi-hat foot
    expect(merge_kick_arrays([SPLASH, SPLASH, false], [KICK, false, KICK])).toEqual([
      BOTH,
      SPLASH,
      KICK,
    ]);
  });

  it('offers the kick options, with "Simplify multiple hi-hats" in straight time only', () => {
    const names = (usingTriplets) =>
      permutationOptionTypes('hhfoot_16ths', usingTriplets).map((t) => t.name);
    const kickNames = (usingTriplets) =>
      permutationOptionTypes('kick_16ths', usingTriplets).map((t) => t.name);
    expect(names(false)).toEqual(
      kickNames(false).map((n) =>
        n === 'Simplify multiple kicks' ? 'Simplify multiple hi-hats' : n
      )
    );
    expect(names(false)[0]).toBe('Simplify multiple hi-hats');
    expect(names(true)).toEqual(kickNames(true));
  });
});
