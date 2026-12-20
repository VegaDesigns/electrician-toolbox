import assert from "node:assert/strict";
import test from "node:test";
import { boxDraft, conduitDraft, selectBoxAddOn, selectBoxFamily } from "./fillDrafts";
import { resetStorageParticipants } from "../utils/storage/maintenance";

test("reselecting Common box preserves shallow depths and the capacity of the same ring", () => {
  const draft = { ...boxDraft.getSnapshot(), depth: "1-1/2", addOn: "mud-ring" as const, addOnVolume: "3.25" };
  assert.equal(selectBoxFamily(draft, "four-square"), draft);
  assert.equal(selectBoxAddOn(draft, "mud-ring"), draft);
  assert.equal(selectBoxAddOn(draft, "extension").addOnVolume, "");
  assert.equal(selectBoxAddOn(draft, "none").addOnVolume, "");
  const changed = selectBoxFamily(draft, "four-eleven");
  assert.equal(changed.depth, draft.depth);
  assert.equal(changed.addOn, "none");
  assert.equal(changed.addOnVolume, "");
  assert.equal(selectBoxFamily(draft, "three-two-device").depth, "2-1/4");
  assert.equal(selectBoxFamily(draft, "marked").addOn, "none");
});

test("switching from a stamp returns to the actual box without reusing any ring", () => {
  boxDraft.reset();
  const device = selectBoxFamily(boxDraft.getSnapshot(), "three-two-device");
  const extended = { ...selectBoxAddOn(device, "extension"), addOnVolume: "5.00" };
  const stamped = { ...selectBoxFamily(extended, "marked"), markedVolume: "12.5" };
  assert.equal(selectBoxAddOn(stamped, "mud-ring"), stamped);
  const restored = selectBoxFamily(stamped, stamped.commonFamily);
  assert.equal(restored.boxFamily, "three-two-device");
  assert.equal(restored.depth, "2-1/4");
  assert.equal(restored.addOn, "none");
  assert.equal(restored.addOnVolume, "");
  assert.equal(restored.markedVolume, "12.5");
  assert.equal(selectBoxFamily(device, "four-octagon").depth, "1-1/2");
});

test("Box Undo restores marked and common choices, rows and devices only until the next edit", () => {
  boxDraft.reset();
  conduitDraft.reset();
  const conduit = conduitDraft.getSnapshot();
  boxDraft.resetWithUndo();
  assert.equal(boxDraft.getSnapshot().resetUndo, null);
  boxDraft.setValue(v => ({
    ...selectBoxFamily(v, "four-eleven"),
    addOn: "mud-ring", addOnVolume: "3.25", markedVolume: "9.42", depth: "1-1/2",
    wires: [...v.wires, { id: 7, role: "ground", size: "14", quantity: 5 }], nextRowId: 8,
    deviceCount: 2, deviceWireSize: "10", hasInternalClamp: true,
  }));
  const before = boxDraft.getSnapshot();
  boxDraft.resetWithUndo();
  boxDraft.resetWithUndo();
  boxDraft.setValue(v => selectBoxFamily(v, "four-square"));
  boxDraft.undoReset();
  assert.deepEqual(boxDraft.getSnapshot(), before);
  assert.equal(conduitDraft.getSnapshot(), conduit);

  boxDraft.resetWithUndo();
  boxDraft.setValue(v => ({ ...v, deviceCount: 1 }));
  boxDraft.undoReset();
  assert.equal(boxDraft.getSnapshot().deviceCount, 1);
  boxDraft.resetWithUndo();
  resetStorageParticipants();
  boxDraft.undoReset();
  assert.equal(boxDraft.getSnapshot().deviceCount, 0);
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

test("Conduit Undo survives a second reset and a trip to Box, restoring every row and its ID", () => {
  conduitDraft.reset();
  const initial = conduitDraft.getSnapshot();
  conduitDraft.setValue({
    ...initial, conduitType: "pvc80", conduitSize: "2-1/2", nextRowId: 11,
    wires: [
      { id: 2, quantity: 4, size: "2/0" },
      { id: 7, quantity: 6, size: "4" },
      { id: 10, quantity: 6, size: "4" },
    ],
  });
  const before = conduitDraft.getSnapshot();
  conduitDraft.resetWithUndo();
  const { resetUndo, ...active } = conduitDraft.getSnapshot();
  assert.ok(resetUndo);
  assert.deepEqual({ ...active, resetUndo: null }, initial);
  conduitDraft.resetWithUndo();
  conduitDraft.setValue(v => ({ ...v, conduitType: "emt", wires: v.wires.map(wire => ({ ...wire })) }));
  const unsubscribe = conduitDraft.subscribe(() => {});
  unsubscribe();
  boxDraft.setValue(v => ({ ...v, markedVolume: "36" }));
  const box = boxDraft.getSnapshot();
  conduitDraft.undoReset();
  assert.deepEqual(conduitDraft.getSnapshot(), before);
  assert.equal(boxDraft.getSnapshot(), box);
  conduitDraft.undoReset();
  assert.deepEqual(conduitDraft.getSnapshot(), before);
});

test("Conduit Reset offers no Undo for defaults, including changed internal IDs", () => {
  conduitDraft.reset();
  conduitDraft.resetWithUndo();
  assert.equal(conduitDraft.getSnapshot().resetUndo, null);
  conduitDraft.setValue(v => ({ ...v, nextRowId: 5, wires: [{ ...v.wires[0], id: 4 }] }));
  conduitDraft.resetWithUndo();
  assert.equal(conduitDraft.getSnapshot().resetUndo, null);
});

test("any conduit edit cancels Undo, even if the user later returns to the defaults", () => {
  conduitDraft.reset();
  const initial = conduitDraft.getSnapshot();
  for (const edit of [
    { conduitType: "imc" as const },
    { conduitSize: "1" as const },
    { wires: [{ id: 1, quantity: 999, size: "12" as const }] },
    { wires: [{ id: 1, quantity: 3, size: "500" as const }] },
    { wires: [...initial.wires, { id: 2, quantity: 1, size: "12" as const }], nextRowId: 3 },
  ]) {
    // Each field on its own should be enough to trigger a recoverable reset.
    conduitDraft.setValue({ ...initial, ...edit });
    conduitDraft.resetWithUndo();
    assert.ok(conduitDraft.getSnapshot().resetUndo);
    conduitDraft.undoReset();
    assert.deepEqual(conduitDraft.getSnapshot(), { ...initial, ...edit });

    conduitDraft.setValue({ ...initial, conduitSize: "4" });
    conduitDraft.resetWithUndo();
    assert.ok(conduitDraft.getSnapshot().resetUndo);
    conduitDraft.setValue(v => ({ ...v, ...edit }));
    assert.equal(conduitDraft.getSnapshot().resetUndo, null);
    conduitDraft.undoReset();
    assert.deepEqual(conduitDraft.getSnapshot(), { ...initial, ...edit });
    conduitDraft.setValue(initial);
    conduitDraft.undoReset();
    assert.deepEqual(conduitDraft.getSnapshot(), initial);
  }
});

test("restoring app storage discards the old Conduit Undo snapshot", () => {
  conduitDraft.reset();
  const initial = conduitDraft.getSnapshot();
  conduitDraft.setValue({ ...initial, conduitSize: "4" });
  conduitDraft.resetWithUndo();
  assert.ok(conduitDraft.getSnapshot().resetUndo);
  resetStorageParticipants();
  conduitDraft.undoReset();
  assert.deepEqual(conduitDraft.getSnapshot(), initial);
});
