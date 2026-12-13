import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  formatFeetInches,
  getRoundingDirection,
  reduceFraction,
  roundInches,
} from "./measure";

describe("measurement formatting", () => {
  it("reduces fractions", () => {
    assert.deepEqual(reduceFraction(4, 8), { num: 1, den: 2 });
    assert.deepEqual(reduceFraction(12, 16), { num: 3, den: 4 });
  });

  it("formats field measurements", () => {
    assert.equal(formatFeetInches(0, 16), '0"');
    assert.equal(formatFeetInches(12, 16), "1'");
    assert.equal(formatFeetInches(24.5, 16), `2' 1/2"`);
    assert.equal(formatFeetInches(-13.5, 16), `-1' 1 1/2"`);
  });

  it("supports normal fractional rounding and an unrounded mode", () => {
    assert.equal(roundInches(10.44, 16), 10.4375);
    assert.equal(roundInches(10.44, 8), 10.5);
    assert.equal(roundInches(10.44, 32), 10.4375);
    assert.equal(roundInches(10.44, "none"), 10.44);
    assert.equal(formatFeetInches(13.1234567, "none"), `1' 1.123457"`);
  });

  it("rounds equivalent decimal and integer divisions to the same sixteenth", () => {
    assert.equal(roundInches(3.3 / 3.2, 16), 1.0625);
    assert.equal(roundInches(33 / 32, 16), 1.0625);
    assert.equal(roundInches(3.3 / 3.2, "none"), 3.3 / 3.2);
  });

  it("rounds signed ties toward positive infinity without moving nearby values", () => {
    for (const precision of [2, 4, 8, 16, 32] as const) {
      const step = 1 / precision;
      for (const lower of [1, -2]) {
        const tie = lower + step / 2;
        assert.equal(roundInches(tie, precision), lower + step);
        assert.equal(roundInches(tie - Number.EPSILON, precision), lower + step);
        assert.equal(roundInches(tie - 1e-12, precision), lower);
        assert.equal(roundInches(tie + 1e-12, precision), lower + step);
      }
    }
  });

  it("describes whether normal rounding moved the answer up or down", () => {
    assert.equal(getRoundingDirection(4.4, 4.375), "down");
    assert.equal(getRoundingDirection(4.45, 4.5), "up");
    assert.equal(getRoundingDirection(4.5, 4.5), null);
  });
});
