import assert from "node:assert/strict";
import test from "node:test";
import type { CalcHistoryItem } from "../calc/historyModel";
import type { MaterialList, MaterialLists } from "../jobBoard/materialLists";
import { createPersistentStore } from "../storage/persistentStore";
import {
  addBetaActiveList, assertBetaNewPinAllowed, betaActiveListRequiresPro,
  betaPinRequiresPro, BetaUsageLimitError, reopenBetaList,
} from "./betaUsageMutations";

const pin = (id: string, isFavorite = true): CalcHistoryItem => ({ id, expression: id, result: id, createdAt: 1, isFavorite });
const list = (id: string, completed = false): MaterialList => ({
  id, title: `Job ${id}`, completed, createdAt: 1,
  lines: [{ id: `${id}-note`, text: "Keep these notes", done: false, previous: [], kind: "note" }],
});

test("Test Free permits three unique pins and rejects only a new pin above the allowance", () => {
  assert.doesNotThrow(() => assertBetaNewPinAllowed([pin("a"), pin("b"), pin("recent", false)], true));
  assert.throws(() => assertBetaNewPinAllowed([pin("a"), pin("b"), pin("c")], true), BetaUsageLimitError);
  assert.equal(betaPinRequiresPro([pin("a"), pin("a"), pin("b")], true), false);
});

test("Verified and simulated Pro preserve unlimited pin/list behavior", () => {
  const pins = [pin("a"), pin("b"), pin("c"), pin("d")];
  assert.doesNotThrow(() => assertBetaNewPinAllowed(pins, false));
  const data: MaterialLists = { lists: [list("a"), list("b"), list("old", true)] };
  assert.equal(addBetaActiveList(data, list("c"), false).lists.length, 4);
  assert.equal(reopenBetaList(data, "old", false).lists.find(item => item.id === "old")?.completed, false);
});

test("Test Free counts active lists only and preserves completed lists when creating the first active job", () => {
  const archived = list("archived", true);
  const data: MaterialLists = { lists: [archived] };
  const next = addBetaActiveList(data, list("first"), true);
  assert.equal(next.lists.length, 2);
  assert.equal(next.lists[1], archived);
  assert.equal(betaActiveListRequiresPro(next, true), true);
  assert.throws(() => addBetaActiveList(next, list("second"), true), BetaUsageLimitError);
  assert.deepEqual(data, { lists: [archived] });
});

test("existing over-quota jobs remain intact and only a completed-to-active transition is restricted", () => {
  const data: MaterialLists = { lists: [list("a"), list("b"), list("archived", true)] };
  const before = structuredClone(data);
  assert.equal(reopenBetaList(data, "a", true), data);
  assert.equal(reopenBetaList(data, "missing", true), data);
  assert.equal(addBetaActiveList(data, list("a"), true), data);
  assert.throws(() => reopenBetaList(data, "archived", true), BetaUsageLimitError);
  assert.deepEqual(data, before);
  const noActive: MaterialLists = { lists: [list("archived", true)] };
  const reopened = reopenBetaList(noActive, "archived", true);
  assert.equal(reopened.lists[0].completed, false);
  assert.deepEqual(reopened.lists[0].lines, noActive.lists[0].lines);
});

test("rapid creation checks the optimistic store snapshot before any second active-list write", async () => {
  const saved: MaterialLists[] = [];
  const store = createPersistentStore(async (): Promise<MaterialLists> => ({ lists: [] }), async value => { saved.push(value); }, { lists: [] } as MaterialLists);
  await store.load();
  const first = store.setValue(current => addBetaActiveList(current, list("first"), true));
  assert.throws(() => store.setValue(current => addBetaActiveList(current, list("second"), true)), BetaUsageLimitError);
  assert.equal(await first, true);
  assert.equal(saved.length, 1);
  assert.equal(store.getSnapshot().value.lists.length, 1);
  assert.equal(store.getSnapshot().dirty, false);
  assert.equal(store.getSnapshot().error, null);
});

test("rapid reopening cannot activate two archived jobs and denied reopening does not damage the queue", async () => {
  const original: MaterialLists = { lists: [list("first", true), list("second", true)] };
  const saved: MaterialLists[] = [];
  const store = createPersistentStore(async () => original, async value => { saved.push(value); }, { lists: [] } as MaterialLists);
  await store.load();
  const first = store.setValue(current => reopenBetaList(current, "first", true));
  assert.throws(() => store.setValue(current => reopenBetaList(current, "second", true)), BetaUsageLimitError);
  assert.equal(await first, true);
  assert.equal(saved.length, 1);
  assert.equal(store.getSnapshot().error, null);
  assert.equal(await store.setValue(current => ({ lists: current.lists.map(item => item.id === "first" ? { ...item, completed: true } : item) })), true);
  assert.equal(await store.setValue(current => reopenBetaList(current, "second", true)), true);
  assert.deepEqual(store.getSnapshot().value.lists.map(item => [item.id, item.completed]), [["first", true], ["second", false]]);
  assert.deepEqual(original.lists.map(item => item.completed), [true, true]);
});
