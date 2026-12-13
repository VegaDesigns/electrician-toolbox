import type { Precision } from "./measure";

export type HistoryFormat = "standard" | "ft-in" | "rounded-in" | "exact-in" | "decimal-ft";
export type CalcHistoryResultKind = "number" | "measure";
export type CalcHistoryItem = {
  id: string;
  expression: string;
  result: string;
  cleanedExpression?: string;
  createdAt: number;
  resultKind?: CalcHistoryResultKind;
  rawValue?: number;
  isFavorite?: boolean;
  resultFormat?: HistoryFormat;
  precision?: Precision;
};

export function retainHistory(items: CalcHistoryItem[], recentLimit = 50): CalcHistoryItem[] {
  const seen = new Set<string>();
  let recent = 0;
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    if (item.isFavorite) return true;
    return recent++ < recentLimit;
  });
}

/** Unpinning returns the calculation to the front of Recent, even after 50 newer results. */
export function toggleHistoryPin(items: CalcHistoryItem[], id: string): CalcHistoryItem[] {
  const target = items.find(item => item.id === id);
  if (!target) return items;
  if (target.isFavorite) {
    return retainHistory([{ ...target, isFavorite: false }, ...items]);
  }
  return items.map(item => item.id === id ? { ...item, isFavorite: true } : item);
}

// Reserve space for every current entry before restoring removed rows.
// An old calculation may be first in Recent because it was just unpinned.
export function restoreHistory(current: CalcHistoryItem[], removed: CalcHistoryItem[]): CalcHistoryItem[] {
  const merged = retainHistory([...current, ...removed]);
  // A single deletion can return to its chronological position. Never
  // re-sort the current list or move a restored batch ahead of newer work.
  if (removed.length === 1 && merged.length > current.length) {
    const row = removed[0];
    let index = current.length;
    while (index > 0 && current[index - 1].createdAt < row.createdAt) index--;
    if (index < current.length) {
      merged.pop();
      merged.splice(index, 0, row);
    }
  }
  return merged;
}
