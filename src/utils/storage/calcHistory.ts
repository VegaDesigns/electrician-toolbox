import AsyncStorage from "./appStorage";
import { isStoragePreparing, registerStorageParticipant } from "./maintenance";
import { retainHistory, restoreHistory, toggleHistoryPin, type CalcHistoryItem } from "../calc/historyModel";
export type { CalcHistoryItem, CalcHistoryResultKind } from "../calc/historyModel";

const CALC_HISTORY_KEY = "electrician-toolbox:calc-history:v1";
let writes: Promise<unknown> = Promise.resolve();
registerStorageParticipant({ settle: async () => { await writes; }, reset: () => { writes = Promise.resolve(); } });

async function readHistory(forWrite = false): Promise<CalcHistoryItem[]> {
  const raw = await AsyncStorage.getItem(CALC_HISTORY_KEY);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("Unable to read calculation history");
  const known = parsed.filter(isCalcHistoryItem);
  if (forWrite && known.length !== parsed.length) {
    // Reading an older or newer file must not silently delete unfamiliar rows.
    throw new Error("Unsupported calculation history");
  }
  return known;
}

export async function loadCalcHistory(): Promise<CalcHistoryItem[]> {
  await writes.catch(() => {});
  return readHistory();
}

// Serialize read/modify/write so quick taps cannot overwrite each other's saves.
function mutateHistory(transform: (items: CalcHistoryItem[]) => CalcHistoryItem[]) {
  if (isStoragePreparing()) return Promise.reject(new Error("Please finish the backup operation before changing history."));
  const operation = writes.catch(() => {}).then(async () => {
    const current = await readHistory(true);
    const next = transform(current);
    // A validator can cancel by returning the original snapshot: no write and no failed storage queue.
    if (next !== current) await AsyncStorage.setItem(CALC_HISTORY_KEY, JSON.stringify(next));
    return next;
  });
  writes = operation;
  return operation;
}

export function saveCalcHistoryItem(item: CalcHistoryItem) {
  // A fast format switch or a retry may race the first write. Preserve the
  // stored row's position and any pin change if the insert already landed.
  return mutateHistory(items => items.some(row => row.id === item.id)
    ? items.map(row => row.id === item.id ? { ...item, isFavorite: row.isFavorite } : row)
    : retainHistory([item, ...items]));
}

export function updateCalcHistoryPresentation(
  id: string,
  presentation: Pick<CalcHistoryItem, "result" | "resultFormat" | "precision">,
) {
  return mutateHistory((items) => items.map((item) =>
    item.id === id ? { ...item, ...presentation } : item));
}

export function deleteCalcHistoryItem(id: string) {
  return mutateHistory((items) => items.filter((item) => item.id !== id));
}

export function restoreCalcHistoryItems(removed: CalcHistoryItem[]) {
  return mutateHistory((items) => restoreHistory(items, removed));
}

export function toggleCalcHistoryFavorite(id: string, beforeNewPin?: (items: readonly CalcHistoryItem[]) => void) {
  let validationRejected = false;
  let validationError: unknown;
  const operation = mutateHistory((items) => {
    const target = items.find(item => item.id === id);
    // Validation runs after the queued fresh read; unpinning always bypasses it.
    if (target && !target.isFavorite && beforeNewPin) {
      try { beforeNewPin(items); }
      catch (error) { validationRejected = true; validationError = error; return items; }
    }
    return toggleHistoryPin(items, id);
  });
  // Report the policy decision to the caller without poisoning backup's successfully settled storage queue.
  return operation.then(items => { if (validationRejected) throw validationError; return items; });
}

export function clearCalcHistory() {
  return mutateHistory((items) => items.filter((item) => item.isFavorite));
}

export function createCalcHistoryItem(
  expression: string,
  result: string,
  rawResult?: { kind: "number" | "measure"; value: number },
  cleanedExpression?: string,
): CalcHistoryItem {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    expression, result, cleanedExpression, createdAt: Date.now(),
    resultKind: rawResult?.kind, rawValue: rawResult?.value, isFavorite: false,
  };
}

function isCalcHistoryItem(value: unknown): value is CalcHistoryItem {
  if (!value || typeof value !== "object") return false;
  const item = value as CalcHistoryItem;
  if (typeof item.id !== "string" || typeof item.expression !== "string" ||
      typeof item.result !== "string" || !Number.isFinite(item.createdAt)) return false;
  if (item.isFavorite !== undefined && typeof item.isFavorite !== "boolean") return false;
  if (item.cleanedExpression !== undefined && typeof item.cleanedExpression !== "string") return false;
  if (item.precision !== undefined && !["none", 2, 4, 8, 16, 32].includes(item.precision)) return false;
  if (item.resultFormat !== undefined &&
      !["standard", "ft-in", "rounded-in", "exact-in", "decimal-ft"].includes(item.resultFormat)) return false;
  return (item.resultKind === undefined && item.rawValue === undefined) ||
    ((item.resultKind === "number" || item.resultKind === "measure") &&
      typeof item.rawValue === "number" && Number.isFinite(item.rawValue));
}
