import assert from "node:assert/strict";
import test from "node:test";

import {
  AMBIENT_OPTIONS,
  calculateAmpacity,
  CONDUCTOR_COUNT_OPTIONS,
  DEFAULT_AMPACITY_CONDITIONS,
  getAmpacityRows,
  resolveLugRating,
  type AmpacityConditions,
  type ConductorMaterial,
} from "./ampacity";

test("uses the small-conductor limit for common #12 copper", () => {
  const result = calculateAmpacity("copper", "12", DEFAULT_AMPACITY_CONDITIONS);
  assert.equal(result.finalAmpacity, 20);
  assert.deepEqual(result.limitingReasons, ["small-wire"]);
});

test("honors a marked 75 degree termination", () => {
  const result = calculateAmpacity("copper", "8", {
    ...DEFAULT_AMPACITY_CONDITIONS,
    lugRating: "75",
  });
  assert.equal(result.finalAmpacity, 50);
  assert.deepEqual(result.limitingReasons, ["termination"]);
});

test("applies heat and conductor grouping from the 90 degree conductor value", () => {
  const result = calculateAmpacity("copper", "6", {
    ambientBand: "96-104",
    conductorCountBand: "4-6",
    lugRating: "75",
  });
  assert.equal(result.adjustedAmpacity, 54.6);
  assert.equal(result.finalAmpacity, 54);
  assert.deepEqual(result.limitingReasons, ["ambient", "grouping"]);
});

test("applies the common small-conductor limit to #10 aluminum", () => {
  const result = calculateAmpacity("aluminum", "10", {
    ...DEFAULT_AMPACITY_CONDITIONS,
    lugRating: "75",
  });
  assert.equal(result.finalAmpacity, 25);
  assert.deepEqual(result.limitingReasons, ["small-wire"]);
});

test("not sure uses a conservative connection temperature by conductor size", () => {
  assert.equal(resolveLugRating("1", "unknown"), "60");
  assert.equal(resolveLugRating("1/0", "unknown"), "75");
});

test("rejects #14 aluminum because it is not in the supported reference set", () => {
  assert.throws(
    () => calculateAmpacity("aluminum", "14", DEFAULT_AMPACITY_CONDITIONS),
    /not available/,
  );
});

test("malformed saved settings never substitute a different ampacity column or band", () => {
  for (const patch of [
    { lugRating: 60 }, { lugRating: ["60"] }, { lugRating: null },
    { ambientBand: ["177-185"] }, { ambientBand: "185+" },
    { conductorCountBand: ["41+"] }, { conductorCountBand: undefined },
  ]) {
    const invalid = { ...DEFAULT_AMPACITY_CONDITIONS, ...patch } as unknown as AmpacityConditions;
    assert.throws(() => calculateAmpacity("copper", "6", invalid), /Unsupported/);
  }
  assert.throws(() => calculateAmpacity("other" as ConductorMaterial, "6", DEFAULT_AMPACITY_CONDITIONS));
});

test("adjustments retain the exact product even when rounding to tenths would show the next amp", () => {
  const result = calculateAmpacity("copper", "14", {
    lugRating: "unknown", ambientBand: "96-104", conductorCountBand: "41+",
  });
  assert.equal(result.adjustedAmpacity, 7.9625);
  assert.equal(result.finalAmpacity, 7);
  assert.deepEqual(result.limitingReasons, ["ambient", "grouping"]);
});

test("review flags preserve the lower 60°C aluminum limits without affecting the other columns", () => {
  for (const [size, limit] of [["300", 190], ["700", 310]] as const) {
    const conditions = { ...DEFAULT_AMPACITY_CONDITIONS, lugRating: "60" as const };
    const result = calculateAmpacity("aluminum", size, conditions);
    assert.equal(result.checkTerminationTable, true);
    assert.equal(result.finalAmpacity, limit);
    assert.equal(calculateAmpacity("copper", size, conditions).checkTerminationTable, false);
    assert.equal(calculateAmpacity("aluminum", size, DEFAULT_AMPACITY_CONDITIONS).checkTerminationTable, false);
  }
});

test("all supported combinations use both factors and the lowest applicable whole-amp limit", () => {
  const ambient = [115, 112, 108, 104, 100, 96, 91, 87, 82, 76, 71, 65, 58, 50, 41, 29];
  const grouping = [100, 80, 70, 50, 45, 40, 35];
  const small: Record<string, number> = { copper14: 15, copper12: 20, copper10: 30, aluminum12: 15, aluminum10: 25 };
  let combinations = 0;
  for (const material of ["copper", "aluminum"] as const) for (const row of getAmpacityRows(material)) {
    for (const lugRating of ["unknown", "60", "75", "90"] as const) {
      const rating = lugRating === "unknown" ? (Number(row.size) <= 14 ? "60" : "75") : lugRating;
      const ceiling = Math.min(row[`c${rating}`], small[material + row.size] ?? Infinity);
      for (const [i, temperature] of AMBIENT_OPTIONS.entries()) {
        for (const [j, group] of CONDUCTOR_COUNT_OPTIONS.entries()) {
          const result = calculateAmpacity(material, row.size, {
            ambientBand: temperature.id, conductorCountBand: group.id, lugRating,
          });
          const adjusted = row.c90 * ambient[i] * grouping[j] / 10000;
          assert.equal(result.adjustedAmpacity, adjusted);
          assert.equal(result.finalAmpacity, Math.min(ceiling, Math.floor(adjusted)));
          assert.ok(result.limitingReasons.length > 0);
          assert.equal(result.limitingReasons.includes("ambient"), ambient[i] < 100 && adjusted <= ceiling);
          assert.equal(result.limitingReasons.includes("grouping"), grouping[j] < 100 && adjusted <= ceiling);
          combinations++;
        }
      }
    }
  }
  assert.equal(combinations, 21056);
});
