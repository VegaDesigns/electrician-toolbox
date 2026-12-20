import assert from "node:assert/strict";
import test from "node:test";
import { calculate } from "./bending";
import { decodeBenderSetup, defaultBenderSetup, isCurrentBenderEdit, parseBenderSetup, prepareDeductionRepair, updateBenderSettings } from "./setup";

test("a keypad entry belongs to the original visible bend and snapshot, including during a tier refresh", () => {
  const setup = defaultBenderSetup();
  setup.bend = "rolling";
  const paid = { bend: "rolling" as const, setup };
  const free = { bend: "stub" as const, setup };
  assert.ok(isCurrentBenderEdit(paid, "rolling", setup));
  assert.ok(isCurrentBenderEdit(free, "stub", setup));
  assert.equal(isCurrentBenderEdit(paid, "stub", setup), false);
  assert.equal(isCurrentBenderEdit(free, "rolling", setup), false);
  assert.equal(isCurrentBenderEdit(paid, null, setup), false);
  assert.equal(isCurrentBenderEdit(free, "stub", { ...setup }), false);
});

test("unused legacy locations cannot strand local work, while malformed imports still fail", () => {
  const setup = defaultBenderSetup();
  setup.drafts.stub.location = "n/a";
  setup.drafts.back.location = "n/a";
  setup.drafts.rolling.location = "24 1/4";
  const loaded = decodeBenderSetup(JSON.stringify(setup));
  assert.equal(loaded.drafts.stub.location, "");
  assert.equal(loaded.drafts.back.location, "");
  assert.equal(loaded.drafts.rolling.location, "24 1/4");
  assert.throws(() => parseBenderSetup(setup));
  setup.drafts.rolling.location = "n/a";
  assert.throws(() => decodeBenderSetup(JSON.stringify(setup)));
});

test("saved bender setup retains dimensions, bend, deduction, and precision", () => {
  const setup = defaultBenderSetup();
  setup.bend = "offset";
  setup.settings = { size: 2, deduction: 7.5, precision: 32, method: "geometry" };
  setup.drafts.offset.height = "8 1/2";
  setup.drafts.offset.location = "24";
  assert.deepEqual(decodeBenderSetup(JSON.stringify(setup)), setup);
});
test("unreadable setups fail loading rather than becoming saved defaults", () => {
  for (const raw of ["", "broken", "null", "[]", "{}", '{"settings":[],"drafts":{}}']) {
    assert.throws(() => decodeBenderSetup(raw), raw);
  }
});

test("each EMT size retains its own deduction through switches, precision changes and reloads", () => {
  const setup = defaultBenderSetup();
  setup.drafts.stub.height = "24";
  // Legacy record with only the active size and a non-default deduction.
  setup.settings = { size: 3, deduction: 12, precision: 16, method: "field" };
  const original = setup.settings;
  for (const size of [1, 0, 2]) {
    setup.settings = updateBenderSettings(setup.settings, { size });
    assert.equal(setup.settings.deduction, [5, 6, 8][size]);
    setup.settings = updateBenderSettings(setup.settings, { deduction: setup.settings.deduction + 1 / 32 });
    setup.settings = decodeBenderSetup(JSON.stringify(setup)).settings;
  }
  setup.settings = updateBenderSettings(setup.settings, { method: "geometry", precision: 8 });
  for (const size of [0, 2, 1, 3]) {
    setup.settings = updateBenderSettings(setup.settings, { size });
    assert.equal(setup.settings.deduction, [5.03125, 6.03125, 8.03125, 12][size]);
  }
  const saved = decodeBenderSetup(JSON.stringify(setup));
  assert.equal(calculate("stub", saved.drafts.stub, saved.settings.deduction, "geometry", 8).result?.value, 12);
  assert.deepEqual(original, { size: 3, deduction: 12, precision: 16, method: "field" });
  assert.deepEqual(updateBenderSettings(saved.settings, { size: 3 }), saved.settings);
});

test("legacy single-bend data keeps the written measurement while missing active dimensions fail closed", () => {
  const { settings } = defaultBenderSetup();
  const offset = { height: '16-1/2"', angle: 45, location: "1 1/4″" };
  const read = (drafts: unknown) => decodeBenderSetup(JSON.stringify({ settings, bend: "offset", drafts }));
  const setup = read({ offset });
  assert.equal(setup.drafts.offset.height, offset.height);
  assert.equal(setup.drafts.offset.location, offset.location);
  assert.deepEqual(setup.drafts.stub, defaultBenderSetup().drafts.stub);
  for (const invalid of [{}, { offset: null }, { offset: { angle: 45 } }, { offset: { height: "5" } },
    { offset, rolling: { height: "8", angle: 10 } }, { offset, saddle4: { height: "3", angle: 30 } },
    { offset, saddle3: { height: "2" } }, { offset, back: { height: "24" } }]) {
    assert.throws(() => read(invalid));
  }
});

test("only a damaged active deduction can be corrected in isolation, with no fallback calculation", () => {
  const base = { size: 3, precision: 16, method: "field", deductionsBySize: { 1: 6.125 } };
  const drafts = { stub: { height: "24" }, offset: { height: "5 1/4", angle: 30 } };
  const raw = (settings: unknown) => JSON.stringify({ settings, bend: "stub", drafts });
  for (const deduction of [undefined, 0, "12", -1, 49]) {
    const damaged = raw({ ...base, deduction });
    assert.throws(() => decodeBenderSetup(damaged));
    const repair = prepareDeductionRepair(damaged)!;
    assert.equal(repair.size, 3);
    for (const invalid of [0, -1, 49, NaN, Infinity]) assert.throws(() => repair.encode(invalid));
    assert.deepEqual(JSON.parse(repair.encode(12)), { settings: { ...base, deduction: 12 }, bend: "stub", drafts });
  }
  assert.equal(prepareDeductionRepair(raw({ ...base, deduction: 12 })), null);
  for (const other of [{ size: 5 }, { precision: "16" }, { method: "ideal" }, { deductionsBySize: { 1: 85 } }]) {
    assert.throws(() => prepareDeductionRepair(raw({ ...base, ...other })));
  }
});
