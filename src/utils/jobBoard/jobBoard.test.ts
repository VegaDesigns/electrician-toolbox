import assert from "node:assert/strict";
import test from "node:test";

import {
  createWorkItem,
  dateKeyFromChoice,
  decodeJobBoard,
  dueChoice,
  dueLabel,
  jobProgress,
  materialProgress,
  sortWorkItems,
  toggleWorkItem,
} from "./jobBoard";

test("creates a fast item with field-friendly defaults", () => {
  const item = createWorkItem("one", "task", "  Finish room 210  ", 100);
  assert.equal(item.title, "Finish room 210");
  assert.equal(item.dueOn, null);
  assert.equal(item.status, "open");
  assert.equal(item.jobId, null);
});

test("stores real calendar dates for today and tomorrow", () => {
  const now = new Date(2026, 8, 6, 15, 30);
  assert.equal(dateKeyFromChoice("today", now), "2026-09-06");
  assert.equal(dateKeyFromChoice("tomorrow", now), "2026-09-07");
  assert.equal(dueChoice("2026-09-07", now), "tomorrow");
  assert.equal(dueLabel("2026-09-08", now), "Sep 8");
});

test("previous board anchors relative dates to the last edit and preserves explicit due dates", () => {
  const item = { ...createWorkItem("task", "task", "Label boxes", 1), updatedAt: new Date(2024, 1, 28, 23, 30).getTime() };
  const previous = (due: string) => ({ ...item, dueOn: undefined, due });
  const read = (row: unknown) => decodeJobBoard({ jobs: [], items: [row] }).items[0];
  assert.deepEqual(read(previous("today")), { ...item, dueOn: "2024-02-28" });
  assert.deepEqual(read(previous("tomorrow")), { ...item, dueOn: "2024-02-29" });
  assert.deepEqual(read(previous("none")), item);
  assert.deepEqual(read({ ...item, due: "today" }), item);
  assert.deepEqual(read(read(previous("tomorrow"))), read(previous("tomorrow")));
  assert.throws(() => read(previous("later")));
  assert.throws(() => read({ ...item, dueOn: "2025-02-29" }));
  assert.throws(() => read({ ...item, dueOn: "2024-13-99" }));
});

test("previous board validates row identities, references and nested content before editing", () => {
  const job = { id: "job", name: "Office", createdAt: 1 };
  const material = { id: "line", quantity: 2, name: "Boxes", collected: false, unit: "ea" };
  const step = { id: "step", label: "Label boxes", done: true };
  const item = {
    ...createWorkItem("one", "punch", "Install", 1), jobId: job.id,
    checklist: [step], materials: [material],
  };
  const board = { jobs: [job], items: [item, { ...item, id: "two" }] };
  assert.deepEqual(decodeJobBoard(board), board);
  for (const jobs of [[null], [job, job], [{ ...job, id: "" }], [{ ...job, name: [] }]]) {
    assert.throws(() => decodeJobBoard({ jobs, items: [] }), /Invalid saved board/);
  }
  const damaged = [
    { id: " " }, { title: {} }, { status: "missing" }, { priority: ["high"] }, { kind: "constructor" },
    { jobId: "missing" }, { notes: null }, { updatedAt: 1e30 }, { completedAt: "now" },
    { estimateMinutes: -1 }, { quantity: 0 }, { quantity: 100000 }, { checklist: [step, step] },
    { checklist: [{ ...step, done: "true" }] }, { materials: [null] }, { materials: [material, material] },
    { materials: [{ ...material, quantity: 1.5 }] }, { materials: [{ ...material, collected: "yes" }] },
  ];
  for (const row of damaged) {
    assert.throws(() => decodeJobBoard({ jobs: [job], items: [{ ...item, ...row }] }), /Invalid saved board/);
  }
  assert.throws(() => decodeJobBoard({ jobs: [job], items: [item, item] }), /Invalid saved board/);
});

test("completing and reopening an item keeps its history coherent", () => {
  const item = createWorkItem("one", "punch", "Label panel", 100);
  const done = toggleWorkItem(item, 200);
  assert.equal(done.status, "done");
  assert.equal(done.completedAt, 200);
  const reopened = toggleWorkItem(done, 300);
  assert.equal(reopened.status, "open");
  assert.equal(reopened.completedAt, null);
});

test("open work sorts high priority first and done work sorts newest first", () => {
  const low = { ...createWorkItem("low", "note", "Low", 300), priority: "low" as const };
  const high = { ...createWorkItem("high", "task", "High", 100), priority: "high" as const };
  const done = toggleWorkItem(createWorkItem("done", "task", "Done", 200), 400);
  assert.deepEqual(sortWorkItems([low, done, high]).map(({ id }) => id), ["high", "low", "done"]);
});

test("job and material progress include the right work", () => {
  const first = { ...createWorkItem("one", "material", "Couplings"), jobId: "job-a" };
  const second = toggleWorkItem({ ...createWorkItem("two", "task", "Rough in"), jobId: "job-a" });
  const third = {
    ...createWorkItem("three", "task", "Trim"),
    materials: [{ id: "wire", name: "#12 wire", quantity: 2, unit: "roll", collected: true }],
  };
  assert.deepEqual(jobProgress("job-a", [first, second, third]), { complete: 1, open: 1, total: 2 });
  assert.deepEqual(materialProgress([first, second, third]), { collected: 1, remaining: 1, total: 2 });
});
