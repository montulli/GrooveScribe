import { describe, expect, it } from 'vitest';
import { withThinStaffs } from '../js/staffLayout.js';

describe('withThinStaffs', () => {
  it("makes the staffs' lines thinner, not the bar lines or the stems", () => {
    const staff = '\n\td="m0.00 79.04\nh800.00m-800.00 -6h800.00m-800.00 -6h800.00"/>';
    const others =
      '<path class="stroke" d="m800.00 79.04v-24.00"/><path class="stroke" d="m52.00 49.04v-16.20"/>';
    expect(withThinStaffs('<path class="stroke"' + staff + others)).toBe(
      '<path class="stroke" style="stroke-width:0.57"' + staff + others
    );
  });
});
