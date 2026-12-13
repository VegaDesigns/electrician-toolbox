import type { MaterialList, MaterialLists } from "../../utils/jobBoard/materialLists";

/** Count line items the same way on Home and on the list. Quantities and notes aren't checkboxes. */
export function summarizeList(list: MaterialList) {
  let total = 0;
  let done = 0;
  for (const line of list.lines) {
    if (line.kind === "note") continue;
    total += 1;
    if (line.done) done += 1;
  }
  return {
    id: list.id,
    title: list.title.trim(),
    done,
    total,
    remaining: total - done,
    percent: total ? Math.round((done / total) * 100) : 0,
    notes: list.lines.length - total,
  };
}

/** Prefer the active draft, then use the first visible list in the same order as Jobsite Lists. */
export function getJobSummary(data: MaterialLists, selectedId?: string | null) {
  const current = selectedId != null && data.lists.find(list => !list.completed && list.id === selectedId);
  const list = current || data.lists.find(item => !item.completed);
  return list ? summarizeList(list) : null;
}
