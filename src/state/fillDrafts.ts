import type { ConduitType, ConduitSize, WireSize } from "../utils/conduitFill/conduitFill";
import { STANDARD_BOXES, type BoxFamily, type BoxWireRole, type BoxWireSize } from "../utils/boxFill/boxFill";
import { createSessionStore } from "./sessionStore";

type ConduitDraft = {
  conduitType: ConduitType;
  conduitSize: ConduitSize;
  nextRowId: number;
  wires: { id: number; quantity: number; size: WireSize }[];
};
type BoxDraft = {
  boxFamily: BoxFamily;
  commonFamily: Exclude<BoxFamily, "marked">;
  depth: string;
  markedVolume: string;
  addOn: "none" | "mud-ring" | "extension";
  addOnVolume: string;
  wires: { id: number; quantity: number; role: BoxWireRole; size: BoxWireSize }[];
  nextRowId: number;
  deviceCount: number;
  deviceWireSize: BoxWireSize;
  hasInternalClamp: boolean;
};

function initialConduit(): ConduitDraft {
  return {
    conduitType: "emt", conduitSize: "3/4", nextRowId: 2,
    wires: [{ id: 1, quantity: 3, size: "12" }],
  };
}

/** Row IDs alone do not change the calculation. */
function isInitialConduit(draft: ConduitDraft) {
  const initial = initialConduit();
  return draft.conduitType === initial.conduitType && draft.conduitSize === initial.conduitSize
    && draft.wires.length === 1 && draft.wires[0].size === initial.wires[0].size
    && draft.wires[0].quantity === initial.wires[0].quantity;
}

// One undo snapshot per tab. It survives route changes and is wiped by a storage restore.
function createFillDraft<T extends BoxDraft | ConduitDraft>(initial: () => T, isInitial: (draft: T) => boolean) {
  const fresh = () => ({ ...initial(), resetUndo: null as T | null });
  const store = createSessionStore(fresh);
  return {
    ...store,
    setValue(next: Parameters<typeof store.setValue>[0]) {
      store.setValue(current => {
        const edited = typeof next === "function" ? next(current) : next;
        // Re-selecting a default preserves Undo. Editing the calculation retires it.
        const resetUndo = current.resetUndo && isInitial(edited) ? current.resetUndo : null;
        return { ...edited, resetUndo };
      });
    },
    resetWithUndo() {
      store.setValue(current => ({
        ...fresh(),
        resetUndo: isInitial(current) ? current.resetUndo : current,
      }));
    },
    undoReset() {
      const previous = store.getSnapshot().resetUndo;
      if (previous) store.setValue({ ...previous, resetUndo: null });
    },
  };
}

export const conduitDraft = createFillDraft(initialConduit, isInitialConduit);

function initialBox(): BoxDraft {
  return {
    boxFamily: "four-square", commonFamily: "four-square", depth: "2-1/8",
    markedVolume: "", addOn: "none", addOnVolume: "",
    wires: [{ id: 1, quantity: 3, role: "insulated", size: "12" }],
    nextRowId: 2, deviceCount: 0, deviceWireSize: "12", hasInternalClamp: false,
  };
}

function isInitialBox(draft: BoxDraft) {
  const initial = initialBox();
  return draft.boxFamily === initial.boxFamily && draft.depth === initial.depth
    && draft.markedVolume === "" && draft.addOn === "none" && draft.addOnVolume === ""
    && draft.deviceCount === 0 && draft.deviceWireSize === initial.deviceWireSize && !draft.hasInternalClamp
    && draft.wires.length === 1 && draft.wires[0].size === initial.wires[0].size
    && draft.wires[0].role === initial.wires[0].role && draft.wires[0].quantity === initial.wires[0].quantity;
}

export const boxDraft = createFillDraft(initialBox, isInitialBox);
type BoxSession = ReturnType<typeof boxDraft.getSnapshot>;

/** A repeated selection must not replace the chosen depth with a larger box. */
export function selectBoxFamily(current: BoxSession, boxFamily: BoxFamily): BoxSession {
  if (boxFamily === current.boxFamily) return current;
  if (boxFamily === "marked") {
    const commonFamily = current.boxFamily === "marked" ? current.commonFamily : current.boxFamily;
    return { ...current, boxFamily, commonFamily, addOn: "none", addOnVolume: "" };
  }
  const options = STANDARD_BOXES[boxFamily];
  const depth = options.some(option => option.depth === current.depth)
    ? current.depth : options[0].depth;
  return { ...current, boxFamily, commonFamily: boxFamily, depth, addOn: "none", addOnVolume: "" };
}

/** The marked capacity belongs to the selected ring, not just to the box. */
export function selectBoxAddOn(current: BoxSession, addOn: BoxDraft["addOn"]): BoxSession {
  return current.boxFamily === "marked" || current.addOn === addOn ? current : { ...current, addOn, addOnVolume: "" };
}
