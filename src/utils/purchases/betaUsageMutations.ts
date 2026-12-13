import type { CalcHistoryItem } from "../calc/historyModel";
import type { MaterialList, MaterialLists } from "../jobBoard/materialLists";
import { getUsageDecision, type UsageResource } from "./usageRules";

/** Quota signal shared by both builds. It is not a storage failure. */
export class BetaUsageLimitError extends Error {
  constructor(readonly resource: UsageResource) {
    super("This new activity requires Pro.");
    this.name = "BetaUsageLimitError";
  }
}

export function betaPinRequiresPro(items: readonly CalcHistoryItem[], testFree: boolean): boolean {
  return testFree && getUsageDecision({
    resource: "workpad-pin", ownership: "free", intent: "increase-usage",
    currentCount: new Set(items.filter(item => item.isFavorite).map(item => item.id)).size,
  }) !== "allowed";
}

export function assertBetaNewPinAllowed(items: readonly CalcHistoryItem[], testFree: boolean): void {
  if (betaPinRequiresPro(items, testFree)) throw new BetaUsageLimitError("workpad-pin");
}

export function betaActiveListRequiresPro(data: MaterialLists, testFree: boolean): boolean {
  return testFree && getUsageDecision({
    resource: "active-list", ownership: "free", intent: "increase-usage",
    currentCount: new Set(data.lists.filter(list => !list.completed).map(list => list.id)).size,
  }) !== "allowed";
}

/** Call inside the store's current-value updater. Existing/Undo work does not use this creation path. */
export function addBetaActiveList(data: MaterialLists, list: MaterialList, testFree: boolean): MaterialLists {
  if (data.lists.some(existing => existing.id === list.id)) return data;
  if (!list.completed && betaActiveListRequiresPro(data, testFree)) throw new BetaUsageLimitError("active-list");
  return { lists: [list, ...data.lists] };
}

export function reopenBetaList(data: MaterialLists, id: string, testFree: boolean): MaterialLists {
  const target = data.lists.find(list => list.id === id);
  if (!target || !target.completed) return data;
  if (betaActiveListRequiresPro(data, testFree)) throw new BetaUsageLimitError("active-list");
  return { lists: data.lists.map(list => list.id === id ? { ...list, completed: false } : list) };
}
