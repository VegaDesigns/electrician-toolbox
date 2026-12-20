import assert from "node:assert/strict";
import test from "node:test";

import { BOX_WIRE_SIZES, calculateBoxFill, getNextStandardBox, type BoxWireEntry } from "./boxFill";

test("calculates the mixed-wire field example", () => {
  const result = calculateBoxFill({
    availableVolume: 30.3,
    deviceCount: 0,
    deviceWireSize: "12",
    hasInternalClamp: false,
    wires: [
      { quantity: 3, role: "insulated", size: "10" },
      { quantity: 1, role: "ground", size: "12" },
      { quantity: 5, role: "insulated", size: "12" },
    ],
  });

  assert.equal(result.requiredVolume, 21);
  assert.ok(Math.abs(result.remainingVolume - 9.3) < 0.000001);
  assert.equal(result.fits, true);
});

test("uses one ground allowance for up to four grounds", () => {
  const fourGrounds = calculateBoxFill({
    availableVolume: 30.3,
    deviceCount: 0,
    deviceWireSize: "12",
    hasInternalClamp: false,
    wires: [{ quantity: 4, role: "ground", size: "12" }],
  });
  const fiveGrounds = calculateBoxFill({
    availableVolume: 30.3,
    deviceCount: 0,
    deviceWireSize: "12",
    hasInternalClamp: false,
    wires: [{ quantity: 5, role: "ground", size: "12" }],
  });

  assert.equal(fourGrounds.breakdown.grounds, 2.25);
  assert.equal(fiveGrounds.breakdown.grounds, 2.8125);
});

test("counts each device yoke as two conductor allowances", () => {
  const result = calculateBoxFill({
    availableVolume: 21,
    deviceCount: 1,
    deviceWireSize: "12",
    hasInternalClamp: true,
    wires: [{ quantity: 4, role: "insulated", size: "12" }],
  });

  assert.equal(result.breakdown.insulated, 9);
  assert.equal(result.breakdown.devices, 4.5);
  assert.equal(result.breakdown.clamps, 2.25);
  assert.equal(result.requiredVolume, 15.75);
});

test("finds the next box in a preferred family", () => {
  assert.deepEqual(getNextStandardBox(21.1, "four-square"), {
    depth: "2-1/8",
    family: "four-square",
    volume: 30.3,
  });
});

test("includes constrained octagon and device-box presets", () => {
  assert.deepEqual(getNextStandardBox(20, "four-octagon"), {
    depth: "2-1/8",
    family: "four-octagon",
    volume: 21.5,
  });
  assert.deepEqual(getNextStandardBox(10, "three-two-device"), {
    depth: "2-1/4",
    family: "three-two-device",
    volume: 10.5,
  });
});

test("a larger connected device wire controls clamp fill only while a device is present", () => {
  const draft = {
    availableVolume: 12.5, deviceCount: 1, deviceWireSize: "12", hasInternalClamp: true,
    wires: [{ quantity: 3, role: "insulated", size: "14" }],
  } as const;
  const calculate = (deviceCount: number) => calculateBoxFill({ ...draft, wires: [...draft.wires], deviceCount });
  assert.equal(calculate(1).breakdown.clamps, 2.25);
  assert.equal(calculate(1).requiredVolume, 12.75);
  assert.equal(calculate(1).fits, false);
  assert.equal(calculate(0).breakdown.clamps, 2);
  assert.equal(calculate(0).requiredVolume, 8);
});

test("nonfinite and nonpositive volumes cannot produce FITS", () => {
  for (const availableVolume of [Infinity, NaN, -10, 0]) {
    const result = calculateBoxFill({
      availableVolume, deviceCount: 0, deviceWireSize: "12", hasInternalClamp: false,
      wires: [{ quantity: 1, role: "ground", size: "14" }],
    });
    assert.equal(result.fits, false);
    assert.equal(result.availableVolume, 0);
  }
});

test("mixed groups preserve ground, strap and clamp allowances at and just below capacity", () => {
  // Independent oracle in sixteenths of a cubic inch, across all supported sizes.
  const units = [24, 28, 32, 36, 40, 48, 80];
  for (const [i, size] of BOX_WIRE_SIZES.entries()) {
    for (const [j, ground] of BOX_WIRE_SIZES.entries()) {
      for (const [k, deviceWireSize] of BOX_WIRE_SIZES.entries()) {
        for (const count of [1, 4, 5, 9]) {
          const wires: BoxWireEntry[] = [
            { quantity: count, size: ground, role: "ground" },
            { quantity: 3, size, role: "insulated" },
          ];
          const options = { deviceCount: 2, deviceWireSize, hasInternalClamp: true };
          const required = (3 * units[i] + units[j] * Math.max(4, count) / 4
            + 4 * units[k] + Math.max(units[i], units[j], units[k])) / 16;
          const exact = calculateBoxFill({ ...options, wires, availableVolume: required });
          assert.equal(exact.requiredVolume, required);
          assert.equal(exact.fits, true);
          assert.equal(exact.remainingVolume, 0);
          assert.equal(calculateBoxFill({ ...options, wires, availableVolume: required - 0.0025 }).fits, false);
          const split = [wires[1], { ...wires[0], quantity: 1 }, { ...wires[0], quantity: count - 1 }];
          assert.deepEqual(calculateBoxFill({ ...options, wires: split, availableVolume: required }), exact);
        }
      }
    }
  }
});
