/**
 * Local production or field-test web export. Each case uses a fresh, disposable
 * profile, including its storage faults and downloaded synthetic backup.
 */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");
const base = new URL(process.env.APP_URL || process.env.PRODUCTION_URL || "http://127.0.0.1:8876");
assert(base.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname),
  "Use a local WirIQ preview");
const board = "electrician-toolbox:job-board:v1";
const lists = "electrician-toolbox:material-lists:v1";
const task = (id, title) => ({
  id, kind: "task", title, status: "open", jobId: null, location: "", priority: "normal",
  dueOn: null, estimateMinutes: null, notes: "", quantity: 1, unit: "ea", checklist: [],
  materials: [], createdAt: 1, updatedAt: 1, completedAt: null,
});
const previous = { jobs: [], items: [task("a", "First"), task("b", "Bring 20 straps"), task("c", "Last")] };
const line = { id: "straps", text: "20 - Straps", previous: [], done: false };
const materials = (item = line) => ({
  lists: [{ id: "bay", title: "Bay 1", lines: [item], createdAt: 1, completed: false }],
});
const button = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" });
const tap = (p, name) => button(p, name).click();
const input = (p, name) => p.getByRole("textbox", { name, exact: true });
const text = (p, name) => p.getByText(name, { exact: true });
const raw = (p, key) => p.evaluate(k => localStorage.getItem(k), key);
const seed = (p, key, value) => p.evaluate(([k, v]) => localStorage.setItem(k, v),
  [key, typeof value === "string" ? value : JSON.stringify(value)]);
const firstList = async p => JSON.parse(await raw(p, lists)).lists[0];

async function run(browser, name, key, fixture, test) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: "en-US", reducedMotion: "reduce" });
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  try {
    await p.goto(base.href);
    await button(p, "Workpad").waitFor();
    await seed(p, key, fixture);
    await tap(p, "Jobsite Lists");
    if (key === board) await tap(p, /Previous Job Board/);
    await test(p);
    assert.deepEqual(errors, []);
    console.log("PASS", name);
  } catch (error) {
    console.error("FAIL", name, errors, (await p.locator("body").innerText()).slice(0, 500));
    throw error;
  } finally { await p.close(); }
}

function blockWrites(p, key) {
  return p.evaluate(target => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === target) throw Error("Simulated storage failure");
      return set.call(this, k, v);
    };
    window.resumeWrites = () => { Storage.prototype.setItem = set; };
  }, key);
}

async function editTask(p) {
  await tap(p, "Open Bring 20 straps");
  await input(p, "Work item title").fill("Bring 2 straps");
}

async function failDraft(p) {
  await editTask(p);
  await text(p, "Save").click();
  await p.getByText(/Tap Save to retry/).waitFor();
  assert.equal(await input(p, "Work item title").inputValue(), "Bring 2 straps");
  assert.deepEqual(JSON.parse(await raw(p, board)), previous);
}

async function confirmFinish(p) {
  await tap(p, "List options");
  await tap(p, "Mark completed");
  await text(p, "Mark this list completed?").waitFor();
  await tap(p, "Mark completed");
}

async function check(browser) {
  await run(browser, "delete and undo restore the saved title and position", board, previous, async p => {
    await editTask(p);
    p.once("dialog", dialog => dialog.accept());
    await text(p, "Delete item").click();
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).items.length === 2, board);
    await tap(p, "Undo last change");
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).items.length === 3, board);
    await p.reload();
    await button(p, "Open Bring 20 straps").waitFor();
    assert.deepEqual(JSON.parse(await raw(p, board)), previous);
  });

  for (const pending of [false, true]) {
    const name = pending ? "cancel preserves an unrelated retry" : "cancel discards a failed draft";
    await run(browser, name, board, previous, async p => {
      async function add() {
        await input(p, "Add task").fill("New task");
        await tap(p, "Add to Previous Job Board");
      }
      await blockWrites(p, board);
      if (pending) {
        await add();
        await button(p, "Retry").waitFor();
      }
      await failDraft(p);
      await text(p, "Cancel").click();
      await p.evaluate(() => window.resumeWrites());
      await button(p, "Open Bring 20 straps").waitFor();
      assert.equal(await button(p, "Retry").count(), pending ? 1 : 0);
      assert.deepEqual(JSON.parse(await raw(p, board)), previous);
      if (pending) await tap(p, "Retry");
      else await add();
      await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).items.length === 4, board);
      const { items } = JSON.parse(await raw(p, board));
      assert.ok(items.some(item => item.title === "New task"));
      assert.deepEqual(items.find(item => item.id === "b"), previous.items[1]);
    });
  }

  await run(browser, "retry Save in the editor and reload", board, previous, async p => {
    await blockWrites(p, board);
    await failDraft(p);
    await p.evaluate(() => window.resumeWrites());
    await text(p, "Save").click();
    await button(p, "Open Bring 2 straps").waitFor();
    await p.reload();
    await button(p, "Open Bring 2 straps").waitFor();
    assert.equal(JSON.parse(await raw(p, board)).items[1].title, "Bring 2 straps");
  });

  for (const [name, key, damaged] of [
    ["empty board", board, ""],
    ["duplicate tasks", board, { jobs: [], items: [task("x", "Room A"), task("x", "Room B")] }],
    ["blank material ID", lists, materials({ ...line, id: "" })],
  ]) {
    await run(browser, "protect and retry " + name, key, damaged, async p => {
      const retry = key === board ? "Retry" : "Retry loading";
      await button(p, retry).waitFor();
      assert.equal(await raw(p, key), typeof damaged === "string" ? damaged : JSON.stringify(damaged));
      await seed(p, key, key === board ? previous : materials());
      await tap(p, retry);
      await button(p, key === board ? "Open Bring 20 straps" : /Bay 1/).waitFor();
    });
  }

  await run(browser, "pending completion survives Close until retry", lists, materials(), async p => {
    await tap(p, /Bay 1/);
    await blockWrites(p, lists);
    await confirmFinish(p);
    await button(p, "Close").waitFor();
    assert.equal(await button(p, "Mark completed").isDisabled(), true);
    assert.equal((await firstList(p)).completed, false);
    await tap(p, "Close");
    await p.evaluate(() => window.resumeWrites());
    await tap(p, "Retry saving");
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).lists[0].completed, lists);
    await p.reload();
    await tap(p, "Completed (1)");
    await button(p, /Bay 1/).waitFor();
  });

  await run(browser, "undo into a completed list requires confirmation", lists, materials(), async p => {
    await tap(p, /Bay 1/);
    await tap(p, "Edit, Materials");
    await tap(p, "Remove 20 - Straps");
    await text(p, "Removed 20 - Straps from Bay 1").waitFor();
    await confirmFinish(p);
    await tap(p, "Undo removal");
    await button(p, "Restore to completed list").waitFor();
    assert.deepEqual((await firstList(p)).lines, []);
    await tap(p, "Restore to completed list");
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).lists[0].lines.length === 1, lists);
    assert.deepEqual(await firstList(p), { ...materials().lists[0], completed: true });
  });

  const oversized = materials({ ...line, text: "Z".repeat(100001), previous: ["Original wording"] });
  await run(browser, "review and remove only oversized history before export", lists, oversized, async p => {
    await tap(p, /Bay 1/);
    await tap(p, /^Edit Z/);
    await input(p, "Material text").fill("Connectors");
    await tap(p, "Save");
    await tap(p, "Review oversized history");
    await button(p, "Copy oversized history").waitFor();
    await tap(p, "Cancel");
    await button(p, "Review oversized history").waitFor();
    assert.deepEqual((await firstList(p)).lines[0].previous, ["Original wording", oversized.lists[0].lines[0].text]);
    await tap(p, "Review oversized history");
    await tap(p, "Remove oversized history");
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).lists[0].lines[0].previous.length === 1, lists);
    const saved = JSON.parse(await raw(p, lists));
    assert.equal(saved.lists[0].lines[0].text, "Connectors");
    assert.deepEqual(saved.lists[0].lines[0].previous, ["Original wording"]);
    await p.goto(new URL("/backup", base).href);
    const [download] = await Promise.all([p.waitForEvent("download"), tap(p, "Export backup")]);
    const backup = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
    assert.deepEqual(JSON.parse(backup.records[lists]), saved);
  });
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined) });
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
