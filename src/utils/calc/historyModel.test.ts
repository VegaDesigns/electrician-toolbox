import assert from "node:assert/strict";
import test from "node:test";
import { retainHistory, restoreHistory, toggleHistoryPin, type CalcHistoryItem } from "./historyModel";

function item(id: number, isFavorite = false): CalcHistoryItem {
  return {
    id: String(id), expression: "4.3in", result: '4 5/16"',
    createdAt: id, isFavorite, resultKind: "measure", rawValue: 4.3,
    resultFormat: "rounded-in", precision: 16,
  };
}

test("keeps fifty recent calculations without evicting older saved items", () => {
  const entries = Array.from({ length: 120 }, (_, index) => item(120 - index, index >= 55));
  const retained = retainHistory(entries);
  assert.equal(retained.filter((entry) => !entry.isFavorite).length, 50);
  assert.equal(retained.filter((entry) => entry.isFavorite).length, 65);
  assert.ok(retained.some((entry) => entry.id === "1"));
});

test("retention preserves raw values, display format, precision and creation time", () => {
  const original = item(7);
  assert.deepEqual(retainHistory([original])[0], original);
  assert.equal(retainHistory([{ ...original, precision: "none", resultFormat: "decimal-ft" }])[0].precision, "none");
});

test("undo merges removed entries with calculations made since deletion", () => {
  const restored = restoreHistory([item(4)], [item(3), item(2)]);
  assert.deepEqual(restored.map((entry) => entry.id), ["4", "3", "2"]);
});

test("undo restores the newest deleted calculation to the top when space remains", () => {
  assert.deepEqual(restoreHistory([item(3), item(2)], [item(4)]), [item(4), item(3), item(2)]);
  const current = [item(1), item(99), item(66)];
  assert.deepEqual(restoreHistory(current, [item(77)]), [item(1), item(99), item(77), item(66)]);
});

for (const action of ["Delete", "Clear Recent"] as const) {
  test(`undo after ${action} and unpin preserves the current Recent order at capacity`, () => {
    const olderPin: CalcHistoryItem = {
      ...item(1, true), expression: "1in ÷ 3", rawValue: 1 / 3, precision: 32,
      resultFormat: "exact-in", result: '0.333333"',
    };
    const otherPin = item(2, true);
    const recent = Array.from({ length: 50 }, (_, index) => item(52 - index));
    const removed = action === "Delete" ? recent.slice(0, 1) : recent;
    const remaining = recent.slice(removed.length);
    const current = toggleHistoryPin([...remaining, otherPin, olderPin], olderPin.id);
    const restored = restoreHistory(current, removed);
    const reloaded = retainHistory(JSON.parse(JSON.stringify(restored)));
    const expected = action === "Delete" ? remaining : recent.slice(0, 49);
    assert.deepEqual(reloaded.filter(entry => !entry.isFavorite), [
      { ...olderPin, isFavorite: false }, ...expected,
    ]);
    assert.deepEqual(reloaded.filter(entry => entry.isFavorite), [otherPin]);
  });
}

test("undo never overwrites a newer favorite or format change", () => {
  const updated = { ...item(3, true), resultFormat: "decimal-ft" as const, result: "0.3583 ft" };
  assert.deepEqual(restoreHistory([updated], [item(3)]), [updated]);
});

test("duplicate entries do not consume the recent-history allowance", () => {
  assert.deepEqual(retainHistory([item(3), item(3), item(2), item(1)], 2).map((entry) => entry.id), ["3", "2"]);
});

test("unpinning an old result returns it to Recent at capacity with raw precision intact", () => {
  const olderPin = item(1, true);
  const full = [...Array.from({ length: 50 }, (_, i) => item(52 - i)), item(2, true), olderPin];
  const next = toggleHistoryPin(full, olderPin.id);
  const reloaded = retainHistory(JSON.parse(JSON.stringify(next)));
  assert.deepEqual(reloaded[0], { ...olderPin, isFavorite: false });
  assert.equal(reloaded.filter(entry => !entry.isFavorite).length, 50);
  assert.deepEqual(reloaded.filter(entry => entry.isFavorite), [item(2, true)]);
  assert.equal(reloaded.filter(entry => entry.id === olderPin.id).length, 1);
  assert.equal(toggleHistoryPin(reloaded, olderPin.id)[0].isFavorite, true);
  assert.equal(olderPin.isFavorite, true);
  assert.equal(toggleHistoryPin(full, "missing"), full);
});
