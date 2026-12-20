export type WorkItemKind = "note" | "material" | "punch" | "task";
export type WorkItemStatus = "open" | "done";
export type WorkItemPriority = "low" | "normal" | "high";

export type ChecklistLine = {
  id: string;
  label: string;
  done: boolean;
};

export type MaterialLine = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  collected: boolean;
};

export type Job = {
  id: string;
  name: string;
  createdAt: number;
};

export type WorkItem = {
  id: string;
  kind: WorkItemKind;
  title: string;
  status: WorkItemStatus;
  jobId: string | null;
  location: string;
  priority: WorkItemPriority;
  dueOn: string | null;
  estimateMinutes: number | null;
  notes: string;
  waitingOn?: string;
  quantity: number;
  unit: string;
  checklist: ChecklistLine[];
  materials: MaterialLine[];
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
};

export type JobBoardData = {
  jobs: Job[];
  items: WorkItem[];
};

export const EMPTY_JOB_BOARD: JobBoardData = { jobs: [], items: [] };

export const KIND_LABELS: Record<WorkItemKind, string> = {
  note: "Note",
  material: "Material",
  punch: "Punch",
  task: "Task",
};

export const KIND_ICONS: Record<WorkItemKind, string> = {
  note: "✎",
  material: "□",
  punch: "!",
  task: "✓",
};

export function createWorkItem(
  id: string,
  kind: WorkItemKind,
  title: string,
  now = Date.now(),
): WorkItem {
  return {
    id,
    kind,
    title: title.trim(),
    status: "open",
    jobId: null,
    location: "",
    priority: "normal",
    dueOn: null,
    estimateMinutes: null,
    notes: "",
    quantity: 1,
    unit: "ea",
    checklist: [],
    materials: [],
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  };
}

export function localDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateKeyFromChoice(choice: "none" | "today" | "tomorrow", now = new Date()): string | null {
  if (choice === "none") return null;
  const date = new Date(now);
  if (choice === "tomorrow") date.setDate(date.getDate() + 1);
  return localDateKey(date);
}

function checkBoard(condition: unknown): asserts condition {
  if (!condition) throw new Error("Invalid saved board");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function nonblank(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function timestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(new Date(value).getTime());
}

function quantity(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 99999;
}

// Each collection is edited by ID. Reject ambiguous rows before rendering or restoring.
function boardRows(value: unknown): Record<string, unknown>[] {
  checkBoard(Array.isArray(value));
  const ids = new Set<string>();
  for (const row of value) {
    checkBoard(isRecord(row) && nonblank(row.id) && !ids.has(row.id));
    ids.add(row.id);
  }
  return value;
}

function decodeDueDate(item: Record<string, unknown>, updatedAt: number): string | null {
  if (item.dueOn === null) return null;
  if (item.dueOn === undefined) {
    if (item.due === undefined || item.due === "none") return null;
    checkBoard(item.due === "today" || item.due === "tomorrow");
    // Legacy relative dates belong to the last edit, independent of the day we open the board.
    return dateKeyFromChoice(item.due, new Date(updatedAt));
  }
  checkBoard(typeof item.dueOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.dueOn));
  const [year, month, day] = item.dueOn.split("-").map(Number);
  checkBoard(localDateKey(new Date(year, month - 1, day)) === item.dueOn);
  return item.dueOn;
}

/** Apply the same validation to local reads and the retained section of a backup. */
export function decodeJobBoard(value: unknown): JobBoardData {
  checkBoard(isRecord(value));
  const jobs = boardRows(value.jobs);
  const jobIds = new Set<string>();
  for (const job of jobs) {
    checkBoard(nonblank(job.id) && nonblank(job.name) && timestamp(job.createdAt));
    jobIds.add(job.id);
  }
  const items = boardRows(value.items).map(item => {
    checkBoard(typeof item.kind === "string" && Object.hasOwn(KIND_LABELS, item.kind));
    checkBoard(item.status === "open" || item.status === "done");
    checkBoard(item.priority === "low" || item.priority === "normal" || item.priority === "high");
    checkBoard(nonblank(item.title) && typeof item.location === "string" && typeof item.notes === "string");
    checkBoard(item.waitingOn === undefined || typeof item.waitingOn === "string");
    checkBoard(item.jobId === null || (nonblank(item.jobId) && jobIds.has(item.jobId)));
    checkBoard(item.estimateMinutes === null || (typeof item.estimateMinutes === "number" && Number.isFinite(item.estimateMinutes) && item.estimateMinutes >= 0));
    checkBoard(quantity(item.quantity) && nonblank(item.unit));
    checkBoard(timestamp(item.createdAt) && timestamp(item.updatedAt) && (item.completedAt === null || timestamp(item.completedAt)));
    for (const line of boardRows(item.checklist)) {
      checkBoard(nonblank(line.label) && typeof line.done === "boolean");
    }
    for (const line of boardRows(item.materials)) {
      checkBoard(nonblank(line.name) && quantity(line.quantity) && nonblank(line.unit) && typeof line.collected === "boolean");
    }
    const migrated: Record<string, unknown> = { ...item, dueOn: decodeDueDate(item, item.updatedAt) };
    delete migrated.due;
    return migrated;
  });
  return { jobs, items } as JobBoardData;
}

export function dueChoice(dueOn: string | null, now = new Date()): "none" | "today" | "tomorrow" | "other" {
  if (!dueOn) return "none";
  if (dueOn === dateKeyFromChoice("today", now)) return "today";
  if (dueOn === dateKeyFromChoice("tomorrow", now)) return "tomorrow";
  return "other";
}

export function dueLabel(dueOn: string | null, now = new Date()): string {
  const choice = dueChoice(dueOn, now);
  if (choice === "none") return "";
  if (choice === "today") return "Today";
  if (choice === "tomorrow") return "Tomorrow";
  const dateKey = dueOn ?? "";
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) return "";
  const label = new Date(year, month - 1, day).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return dateKey < localDateKey(now) ? `Overdue ${label}` : label;
}

export function toggleWorkItem(item: WorkItem, now = Date.now()): WorkItem {
  const done = item.status === "open";
  return {
    ...item,
    status: done ? "done" : "open",
    completedAt: done ? now : null,
    updatedAt: now,
  };
}

export function sortWorkItems(items: WorkItem[]): WorkItem[] {
  const priorityOrder: Record<WorkItemPriority, number> = { high: 0, normal: 1, low: 2 };
  return [...items].sort((a, b) => {
    if (a.status !== b.status) return a.status === "open" ? -1 : 1;
    if (a.status === "done") return (b.completedAt ?? b.updatedAt) - (a.completedAt ?? a.updatedAt);
    if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    }
    return b.updatedAt - a.updatedAt;
  });
}

export function jobProgress(jobId: string, items: WorkItem[]) {
  const jobItems = items.filter((item) => item.jobId === jobId);
  const complete = jobItems.filter((item) => item.status === "done").length;
  return { complete, open: jobItems.length - complete, total: jobItems.length };
}

export function materialProgress(items: WorkItem[]) {
  const standalone = items.filter((item) => item.kind === "material");
  const nested = items.flatMap((item) => item.materials);
  const total = standalone.length + nested.length;
  const collected = standalone.filter((item) => item.status === "done").length
    + nested.filter((line) => line.collected).length;
  return { collected, remaining: total - collected, total };
}
