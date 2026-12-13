import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createInitialCalcState, evaluateTokens, pressKey, type CalcKey, type Token } from "./engine";
import { roundInches } from "./measure";
import { parseSmartExpression } from "./parser";

describe("carrying exact results into editable equations", () => {
  it("preserves a sixteenth-inch mark on re-entry and when changing a later operand", () => {
    const initial = { ...createInitialCalcState(), buffer: "10 1/16" };
    const keys: CalcKey[] = ["IN", "÷", "6", "=", "×", "3", "="];
    const state = keys.reduce(pressKey, initial);
    assert.deepEqual(state.lastResult, { kind: "measure", inches: 5.03125 });
    const unchanged = parseSmartExpression(state.lastExpression);
    assert.ok(unchanged.ok && unchanged.result.kind === "measure");
    assert.deepEqual(unchanged.result, state.lastResult);
    assert.equal(roundInches(unchanged.result.inches, 16), 5.0625);

    const edited = parseSmartExpression(state.lastExpression.replace(/3$/, "6"));
    assert.ok(edited.ok);
    assert.deepEqual(edited.result, { kind: "measure", inches: 10.0625 });
  });

  it("preserves tiny scalar operands when reparsing an equation", () => {
    const keys: CalcKey[] = ["1", "÷", "1", "0", "0", "0", "0", "0", "0", "0", "=", "×", "2", "="];
    const state = keys.reduce(pressKey, createInitialCalcState());
    assert.deepEqual(state.lastResult, { kind: "number", value: 0.0000002 });
    const parsed = parseSmartExpression(state.lastExpression);
    assert.ok(parsed.ok);
    assert.deepEqual(parsed.result, state.lastResult);
  });
});

describe("calculator engine safety", () => {
  it("uses standard arithmetic precedence", () => {
    const tokens: Token[] = [
      { kind: "number", value: 2 },
      { kind: "op", op: "+" },
      { kind: "number", value: 3 },
      { kind: "op", op: "*" },
      { kind: "number", value: 4 },
    ];

    assert.deepEqual(evaluateTokens(tokens), {
      result: { kind: "number", value: 14 },
      error: null,
    });
  });

  it("rejects adjacent values instead of silently dropping one", () => {
    const parsed = evaluateTokens([
      { kind: "number", value: 2 },
      { kind: "number", value: 3 },
    ]);

    assert.equal(parsed.result, null);
    assert.equal(parsed.error, "Add an operator between values");
  });

  it("rejects division by zero", () => {
    const parsed = evaluateTokens([
      { kind: "number", value: 2 },
      { kind: "op", op: "/" },
      { kind: "number", value: 0 },
    ]);

    assert.equal(parsed.result, null);
    assert.equal(parsed.error, "Divide by zero");
  });

  it("allows scaling one measurement but rejects dimensional ambiguity", () => {
    const scaled = evaluateTokens([
      { kind: "measure", inches: 24 },
      { kind: "op", op: "/" },
      { kind: "number", value: 2 },
    ]);
    assert.deepEqual(scaled, {
      result: { kind: "measure", inches: 12 },
      error: null,
    });

    const ambiguous = evaluateTokens([
      { kind: "measure", inches: 24 },
      { kind: "op", op: "/" },
      { kind: "measure", inches: 12 },
    ]);
    assert.equal(ambiguous.result, null);
    assert.match(ambiguous.error ?? "", /plain number/);
  });
});
