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
export const conduitDraft = createSessionStore<ConduitDraft>(() => ({
  conduitType: "emt", conduitSize: "3/4", nextRowId: 2,
  wires: [{ id: 1, quantity: 3, size: "12" }],
}));
export const boxDraft = createSessionStore<BoxDraft>(() => ({
  boxFamily: "four-square", depth: "2-1/8", markedVolume: "", addOn: "none", addOnVolume: "",
  wires: [{ id: 1, quantity: 3, role: "insulated", size: "12" }],
  nextRowId: 2, deviceCount: 0, deviceWireSize: "12", hasInternalClamp: false,
}));

/** A repeated selection must not replace the chosen depth with a larger box. */
export function selectBoxFamily(current: BoxDraft, boxFamily: BoxFamily): BoxDraft {
  if (boxFamily === current.boxFamily) return current;
  if (boxFamily === "marked") return { ...current, boxFamily, addOn: "none", addOnVolume: "" };
  const options = STANDARD_BOXES[boxFamily];
  const depth = options.some(option => option.depth === current.depth)
    ? current.depth : options[options.length - 1].depth;
  return { ...current, boxFamily, depth, addOnVolume: "" };
}

/** The marked capacity belongs to the selected ring, not just to the box. */
export function selectBoxAddOn(current: BoxDraft, addOn: BoxDraft["addOn"]): BoxDraft {
  return current.addOn === addOn ? current : { ...current, addOn, addOnVolume: "" };
}
