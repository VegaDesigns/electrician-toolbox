import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateConduitFill,
  CONDUIT_LABELS,
  CONDUIT_SIZES,
  type ConduitType,
  findMinimumConduitSize,
  getFillLimitPercent,
  getMaxAdditionalConductors,
  WIRE_SIZES,
  type WireEntry,
} from "./conduitFill";

test("a split row cannot flip fill, minimum size or room remaining at the exact limit", () => {
  const larger: WireEntry = { quantity: 4, size: "2/0" };
  const smaller = (quantity: number): WireEntry => ({ quantity, size: "4" });
  for (const entries of [[larger, smaller(12)], [larger, smaller(6), smaller(6)], [smaller(11), larger, smaller(1)]]) {
    const result = calculateConduitFill("pvc40", "2-1/2", entries);
    assert.equal(result.usedArea, 1.878);
    assert.equal(result.allowableArea, 1.878);
    assert.equal(result.fits, true);
    assert.equal(result.remainingArea, 0);
    assert.equal(findMinimumConduitSize("pvc40", entries), "2-1/2");
    assert.equal(getMaxAdditionalConductors("pvc40", "2-1/2", entries, "4"), 0);
  }
  assert.equal(getMaxAdditionalConductors("pvc40", "2-1/2", [larger, smaller(11)], "4"), 1);
  assert.equal(calculateConduitFill("pvc40", "2-1/2", [larger, smaller(13)]).fits, false);
});

test("the rounded square-inch allowance remains the comparison basis", () => {
  const result = calculateConduitFill("emt", "1/2", [{ quantity: 2, size: "10" }, { quantity: 6, size: "12" }]);
  assert.equal(result.usedArea, 0.122);
  assert.equal(result.allowableArea, 0.122);
  assert.equal(result.fillPercent.toFixed(1), "40.1");
  assert.equal(result.excessArea, 0);
  assert.equal(result.remainingArea, 0);
  assert.equal(result.fits, true);
});

test("the badge rounds exact half-tenths up without changing the raw meter or fit", () => {
  const cases = [
    calculateConduitFill("pvc40", "1", [{ size: "14", quantity: 2 }, { size: "2", quantity: 1 }]),
    calculateConduitFill("emt", "1-1/4", [{ size: "14", quantity: 5 }, { size: "3", quantity: 2 }]),
  ];
  for (const result of cases) {
    assert.equal(result.fillPercent, 16.25);
    assert.equal(result.displayFillPercent, 16.3);
    assert.equal(result.fits, true);
  }
});

test("the exact excess distinguishes a mixed load that displays the nominal percentage", () => {
  const result = calculateConduitFill("pvc80", "1", [{ size: "2", quantity: 1 }, { size: "3", quantity: 1 }]);
  assert.equal(result.displayFillPercent, 31);
  assert.equal(result.excessArea, 0.0001);
  assert.equal(result.fits, false);
  assert.equal(result.checkSameSizeTable, false);
});

test("same-size rounding prompts verification without increasing the area recommendation", () => {
  const rows: WireEntry[] = [{ size: "14", quantity: 22 }];
  const result = calculateConduitFill("emt", "3/4", rows);
  assert.equal(result.checkSameSizeTable, true);
  assert.equal(result.fits, false);
  assert.equal(result.excessArea, 0.0004);
  assert.equal(getMaxAdditionalConductors("emt", "3/4", [], "14"), 21);
  assert.equal(findMinimumConduitSize("emt", rows), "1");
  assert.deepEqual(calculateConduitFill("emt", "3/4", [
    { size: "14", quantity: 12 }, { size: "14", quantity: 10 },
  ]), result);
  for (const quantity of [21, 23]) {
    assert.equal(calculateConduitFill("emt", "3/4", [{ size: "14", quantity }]).checkSameSizeTable, false);
  }
  // Rounding the area before the diagnostic misses this count.
  assert.equal(calculateConduitFill("emt", "1-1/4", [{ size: "6", quantity: 12 }]).checkSameSizeTable, true);
});

test("the review flag covers only the first over-limit count at the audited boundaries", () => {
  let checks = 0;
  for (const type of Object.keys(CONDUIT_LABELS) as ConduitType[]) {
    for (const size of CONDUIT_SIZES) for (const wire of WIRE_SIZES) {
      const max = getMaxAdditionalConductors(type, size, [], wire);
      const at = (quantity: number) => calculateConduitFill(type, size, [{ size: wire, quantity }]);
      assert.equal(at(max).checkSameSizeTable, false);
      if (at(max + 1).checkSameSizeTable) checks++;
      assert.equal(at(max + 2).checkSameSizeTable, false);
    }
  }
  assert.equal(checks, 168);
});

test("all two-size exact boundaries are independent of row order and grouping", () => {
  const units = WIRE_SIZES.map(size =>
    Math.round(10000 * calculateConduitFill("emt", "1", [{ size, quantity: 1 }]).usedArea));
  let boundaries = 0;
  for (const type of Object.keys(CONDUIT_LABELS) as ConduitType[]) {
    for (const size of CONDUIT_SIZES) {
      const limit = Math.round(10000 * calculateConduitFill(type, size, [{ size: "12", quantity: 3 }]).allowableArea);
      for (const [i, unit] of units.entries()) for (let j = 0; j < i; j++) {
        for (let count = 1; count * unit < limit; count++) {
          const other = (limit - count * unit) / units[j];
          if (!Number.isInteger(other) || count + other < 3) continue;
          boundaries++;
          const rows = [{ size: WIRE_SIZES[i], quantity: count }, { size: WIRE_SIZES[j], quantity: other }];
          const result = calculateConduitFill(type, size, rows);
          assert.equal(result.fits, true);
          assert.equal(result.remainingArea, 0);
          for (const [row, remaining] of [rows, [...rows].reverse()]) {
            for (let split = 1; split < row.quantity; split++) {
              const regrouped = [remaining, { ...row, quantity: split }, { ...row, quantity: row.quantity - split }];
              assert.deepEqual(calculateConduitFill(type, size, regrouped), result);
            }
          }
        }
      }
    }
  }
  assert.equal(boundaries, 407);
});

test("uses the Chapter 9 fill limit for the conductor count", () => {
  assert.equal(getFillLimitPercent(1), 53);
  assert.equal(getFillLimitPercent(2), 31);
  assert.equal(getFillLimitPercent(3), 40);
  assert.equal(getFillLimitPercent(20), 40);
});

test("calculates a common mixed THHN fill", () => {
  const result = calculateConduitFill("emt", "3/4", [
    { quantity: 3, size: "10" },
    { quantity: 6, size: "12" },
  ]);

  assert.equal(result.conductorCount, 9);
  assert.ok(Math.abs(result.usedArea - 0.1431) < 0.000001);
  assert.equal(result.allowableArea, 0.213);
  assert.equal(result.fits, true);
});

test("finds the smallest listed conduit that fits", () => {
  assert.equal(
    findMinimumConduitSize("emt", [{ quantity: 12, size: "10" }]),
    "1",
  );
});

test("additional conductor count accounts for a changing fill limit", () => {
  assert.equal(
    getMaxAdditionalConductors("emt", "1/2", [{ quantity: 1, size: "4" }], "4"),
    0,
  );
});
