import assert from "node:assert/strict";
import test from "node:test";
import { formatBoxVolume, normalizeVolumeInput, readBoxVolume } from "./volumeInput";

test("box results show the smallest meaningful shortage without floating-point noise", () => {
  assert.equal(formatBoxVolume(22.5 - 22.49), "0.01");
  assert.equal(formatBoxVolume(22.49), "22.49");
  assert.equal(formatBoxVolume(2.8125), "2.8125");
  assert.equal(formatBoxVolume(2.8125 - 2.81), "0.0025");
  assert.equal(formatBoxVolume(21), "21.0");
  assert.equal(formatBoxVolume(0), "0.0");
});

test("volume entry accepts the Spanish decimal key without changing the stored number", () => {
  for (const [input, expected] of [["30,3", "30.3"], ["2,25", "2.25"], ["0,00", "0.00"], [",5", ".5"], ["30.3", "30.3"]]) {
    assert.equal(normalizeVolumeInput(input), expected);
    assert.equal(Number(normalizeVolumeInput(input)), Number(expected));
  }
});

test("volume drafts allow clearing and a pending decimal separator", () => {
  for (const [input, expected] of [["", ""], [",", "."], [".", "."], ["30,", "30."], ["30", "30"]]) {
    assert.equal(normalizeVolumeInput(input), expected);
  }
});

test("volume entry rejects grouping, mixed separators and unsupported precision", () => {
  for (const input of ["1,234", "1.234", "1.234,56", "1,234.56", "1,,2", "1,2,3", "1..2", "2-1/8", "-1", "1 000", "NaN", "Infinity"]) {
    assert.equal(normalizeVolumeInput(input), null, input);
  }
});

test("an invalid replacement or an unfinished stamp cannot reuse an earlier fit", () => {
  for (const draft of ["6.749", "1,234", "30.", "30,", ".", "0", "0.00", "-1", "10 in³", "1e5", "9".repeat(400)]) {
    const result = readBoxVolume(draft);
    assert.equal(result.volume, null, draft);
    assert.ok(result.error, draft);
  }
  assert.deepEqual(readBoxVolume(""), { volume: null, error: null });
  assert.deepEqual(readBoxVolume("6,75"), { volume: 6.75, error: null });
  assert.deepEqual(readBoxVolume(".5"), { volume: 0.5, error: null });
  assert.equal(formatBoxVolume(Infinity), "—");
});
