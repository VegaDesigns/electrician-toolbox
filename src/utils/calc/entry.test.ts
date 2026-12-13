import assert from "node:assert/strict";
import test from "node:test";
import { createInitialCalcState, getExpressionString, pressKey, type CalcKey } from "./engine";
import { parseSmartExpression } from "./parser";
import { calculateConduitFill, getMaxAdditionalConductors } from "../conduitFill/conduitFill";

test("adjacent inches never create an unprinted group or an invented operator", () => {
  for (const prefix of [
    ["1", "0", "IN", "-", "2", "IN"],
    ["2", "×", "2", "IN"],
  ] as CalcKey[][]) {
    const entered = prefix.reduce(pressKey, createInitialCalcState());
    for (const buffer of ["3", "1/2"]) {
      const pending = { ...entered, buffer };
      for (const key of ["IN", "FT", "=", "+", "×"] as const) {
        const rejected = pressKey(pending, key);
        assert.equal(rejected.error, "Add an operator between values");
        assert.equal(getExpressionString(rejected), getExpressionString(pending));
        assert.equal(rejected.lastResult, null);
        assert.equal(pressKey(rejected, "=").error, rejected.error);
      }
    }
  }
});

test("explicit operators, compound lengths and either scalar order agree with the edit parser", () => {
  const cases: [CalcKey[], number][] = [
    [["1", "0", "IN", "-", "2", "IN", "+", "3", "IN", "="], 11],
    [["2", "FT", "+", "5", "FT", "6", "IN", "="], 90],
    [["2", "FT", "+", "3", "×", "2", "IN", "="], 30],
    [["2", "FT", "+", "2", "IN", "×", "3", "="], 30],
    [["1", "FT", "6", "×", "3", "="], 54],
  ];
  for (const [keys, expected] of cases) {
    const state = keys.reduce(pressKey, createInitialCalcState());
    assert.equal(state.error, null);
    assert.deepEqual(state.lastResult, { kind: "measure", inches: expected });
    const edited = parseSmartExpression(state.lastExpression);
    assert.ok(edited.ok);
    assert.deepEqual(edited.result, state.lastResult);
  }
});

test("uninterrupted input retains every digit across long equation display thresholds", () => {
  const digits = "123456789012345678901234567890";
  let state = createInitialCalcState();
  for (let i = 0; i < digits.length; i++) {
    state = pressKey(state, digits[i] as CalcKey);
    assert.equal(state.buffer, digits.slice(0, i + 1));
    assert.equal(getExpressionString(state), digits.slice(0, i + 1));
  }
  for (let i = digits.length - 1; i >= 0; i--) {
    state = pressKey(state, "⌫");
    assert.equal(state.buffer, digits.slice(0, i));
  }
  assert.equal(pressKey(state, "7").buffer, "7");
});

test("keypad and typed entry agree on measurement scaling and continuation", () => {
  for (const [keys, input, expected] of [
    [["2", "FT", "×", "3", "="], "2ft * 3", 72],
    [["2", "FT", "÷", "2", "="], "2ft ÷ 2", 12],
    [["2", "×", "3", "FT", "="], "2 * 3ft", 72],
    [["2", "FT", "+", "3", "FT", "×", "2", "="], "2ft + 3ft * 2", 96],
    [["2", "FT", "=", "×", "3", "="], "2ft * 3", 72],
  ] as [CalcKey[], string, number][]) {
    const keypad = keys.reduce(pressKey, createInitialCalcState());
    const typed = parseSmartExpression(input);
    assert.equal(keypad.error, null, input);
    assert.deepEqual(keypad.lastResult, { kind: "measure", inches: expected });
    assert.ok(typed.ok, input);
    if (typed.ok) assert.deepEqual(typed.result, keypad.lastResult);
  }
});
test("fraction multipliers and signed zero feet keep their intended values", () => {
  for (const [input, expected] of [["2ft * 1/2", 12], ["1/2 * 2ft", 12], ["-0ft 6in", -6], ["-0' 1/2\"", -0.5]] as const) {
    const parsed = parseSmartExpression(input);
    assert.ok(parsed.ok, input);
    if (parsed.ok) assert.deepEqual(parsed.result, { kind: "measure", inches: expected });
  }
  for (const input of ["2ft * 3ft", "2 ÷ 1ft", "2ft ÷ 0"]) assert.equal(parseSmartExpression(input).ok, false);
});
test("invalid buffered input cannot silently calculate an earlier value", () => {
  const state = ["2", "FT"].reduce((s, k) => pressKey(s, k as CalcKey), createInitialCalcState());
  assert.ok(pressKey({ ...state, buffer: "1/2." }, "=").error);
});

test("backspacing a mixed fraction permits decimal entry without an orphaned separator", () => {
  for (const [fraction, intermediate] of [
    ["1/2", ["32 1/", "32 1", "32"]],
    ["13/16", ["32 13/1", "32 13/", "32 13", "32 1", "32"]],
  ] as const) {
    let state = (["5", "FT", "-", "3", "2"] as CalcKey[]).reduce(pressKey, createInitialCalcState());
    // The fraction picker places its label in the current numeric buffer.
    state = { ...state, buffer: `${state.buffer} ${fraction}` };
    for (const expected of intermediate) {
      state = pressKey(state, "⌫");
      assert.equal(state.buffer, expected);
    }
    state = pressKey(pressKey(state, "."), "5");
    assert.equal(getExpressionString(state), "5ft - 32.5");
    state = pressKey(state, "=");
    assert.equal(state.error, null);
    assert.deepEqual(state.lastResult, { kind: "measure", inches: 27.5 });
  }
});

test("fraction backspacing preserves standalone fractions and unrelated spaces", () => {
  for (const [buffer, expected] of [["13/16", "13/1"], ["1", ""], ["32 ", "32"], ["32  1", "32  "]]) {
    assert.equal(pressKey({ ...createInitialCalcState(), buffer }, "⌫").buffer, expected);
  }
});

test("committing inches preserves a mixed fraction in decimal subtraction", () => {
  let state = (["1", "5", "3", ".", "5", "-", "1", "3", "8"] as CalcKey[])
    .reduce(pressKey, createInitialCalcState());
  state = pressKey({ ...state, buffer: `${state.buffer} 3/8` }, "IN");
  assert.equal(getExpressionString(state), "153.5 - 138 3/8in");
  state = pressKey(state, "=");
  assert.equal(state.error, null);
  assert.deepEqual(state.lastResult, { kind: "measure", inches: 15.125 });
});
test("additional-conductor search checks the two-to-three allowance transition", () => {
  const wires = [{ size: "1" as const, quantity: 1 }];
  assert.equal(getMaxAdditionalConductors("emt", "3/4", wires, "14"), 5);
  assert.equal(calculateConduitFill("emt", "3/4", [...wires, { size: "14", quantity: 5 }]).fits, true);
  assert.equal(calculateConduitFill("emt", "3/4", [...wires, { size: "14", quantity: 6 }]).fits, false);
});
