import assert from "node:assert/strict";
import test from "node:test";
import { boxDraft, conduitDraft, selectBoxAddOn, selectBoxFamily } from "./fillDrafts";

test("reselecting Common box preserves shallow depths and the capacity of the same ring", () => {
  const draft = { ...boxDraft.getSnapshot(), depth: "1-1/2", addOn: "mud-ring" as const, addOnVolume: "3.25" };
  assert.equal(selectBoxFamily(draft, "four-square"), draft);
  assert.equal(selectBoxAddOn(draft, "mud-ring"), draft);
  assert.equal(selectBoxAddOn(draft, "extension").addOnVolume, "");
  assert.equal(selectBoxAddOn(draft, "none").addOnVolume, "");
  const changed = selectBoxFamily(draft, "four-eleven");
  assert.equal(changed.depth, draft.depth);
  assert.equal(changed.addOnVolume, "");
  assert.equal(selectBoxFamily(draft, "three-two-device").depth, "2-1/4");
  assert.equal(selectBoxFamily(draft, "marked").addOn, "none");
});

test("fill drafts retain independent selections and reset only their own tab", () => {
  conduitDraft.reset(); boxDraft.reset();
  conduitDraft.setValue(v => ({ ...v, conduitType: "pvc40", conduitSize: "1", nextRowId: 3, wires: [{ id: 1, quantity: 8, size: "10" }, { id: 2, quantity: 2, size: "12" }] }));
  boxDraft.setValue(v => ({ ...v, boxFamily: "marked", markedVolume: "42", deviceCount: 2, hasInternalClamp: true }));
  const retained = conduitDraft.getSnapshot();
  const unsubscribe = conduitDraft.subscribe(() => {});
  unsubscribe(); // Route unmount must not erase its draft.
  assert.deepEqual(conduitDraft.getSnapshot(), retained);
  boxDraft.reset();
  assert.equal(boxDraft.getSnapshot().markedVolume, "");
  assert.deepEqual(conduitDraft.getSnapshot(), retained);
  conduitDraft.reset();
  assert.deepEqual(conduitDraft.getSnapshot().wires, [{ id: 1, quantity: 3, size: "12" }]);
});
