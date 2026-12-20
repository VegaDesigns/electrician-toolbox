// Use preview:local. All replacement and recovery trials use a new disposable browser context.
"use strict";
const assert = require("node:assert/strict");
const { Buffer } = require("node:buffer");
const { chromium } = require("playwright");
const profiles = {
  field: process.env.FIELDTEST_URL || "http://127.0.0.1:8875",
  production: process.env.PRODUCTION_URL || "http://127.0.0.1:8876",
};
const key = name => "electrician-toolbox:" + name + ":v1";
const domains = ["material-lists", "panel-colors", "calc-history", "preferences", null,
  "wire-guide", "trade-talk", "appearance", "job-board"].map(name => name ? key(name) : "bending-suite-v1");
const lists = key("material-lists"), board = key("job-board"), journal = key("restore-journal");
const originalBoard = JSON.stringify({ jobs: [{ id: "j1", name: "Test", createdAt: 1 }], items: [] });
const list = title => JSON.stringify({ lists: [{ id: "one", title, lines: [], completed: false, createdAt: 1 }] });
const empty = JSON.stringify({
  format: "electrician-toolbox-backup", version: 1, createdAt: "2026-12-10T08:25:10.000Z", appVersion: "0.9.3",
  records: Object.fromEntries(domains.map(name => [name, null])),
});
const button = (page, name) => page.getByRole("button", { name, exact: true });
const read = (page, name) => page.evaluate(k => localStorage.getItem(k), name);

async function run(browser, profile, scenario) {
  const base = new URL(profiles[profile]);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname), "Use the private test export");
  const language = scenario === spanishReplacement ? "es" : "en";
  const t = (en, es) => language === "es" ? es : en;
  const seed = {
    [lists]: list("Original"), [board]: originalBoard,
    [key("appearance")]: JSON.stringify({ version: 1, themeId: "signature", mode: t("light", "dark"), language }),
    unrelated: "safe",
  };
  const context = await browser.newContext({
    viewport: { width: 320, height: 568 }, locale: language + "-US", reducedMotion: "reduce",
    storageState: { cookies: [], origins: [{ origin: base.origin, localStorage: Object.entries(seed).map(([name, value]) => ({ name, value })) }] },
  });
  context.setDefaultTimeout(12000);
  // Exercise the phone HTTP fallback separately from the secure loopback lock.
  if (profile === "production") await context.addInitScript(() => {
    Object.defineProperty(navigator, "locks", { value: undefined });
  });
  const errors = [];
  context.on("page", tab => tab.on("pageerror", error => errors.push(error.message)));
  const page = await context.newPage();
  const picker = button(page, t("Choose backup file", "Elegir archivo de copia"));
  const checkbox = page.getByRole("checkbox");
  const restore = button(page, t("Restore and replace", "Restaurar y reemplazar"));
  const choose = async (contents = empty) => {
    const [file] = await Promise.all([page.waitForEvent("filechooser"), picker.click()]);
    await file.setFiles({ name: "trial.json", mimeType: "application/json", buffer: Buffer.from(contents) });
  };
  const review = async () => {
    await choose();
    await page.getByText(t("Previous board jobs", "Trabajos del tablero anterior"), { exact: true }).waitFor();
    await page.getByText(t(/This backup is empty/, /Esta copia está vacía/)).waitFor();
    assert.ok(await restore.isDisabled());
    await checkbox.click();
  };
  try {
    await page.goto(base.origin + "/backup");
    await picker.waitFor();
    await scenario({ context, base, page, picker, review, choose, checkbox, restore });
    assert.equal(await read(page, "unrelated"), "safe");
    assert.equal(await read(page, journal), null);
    assert.deepEqual(errors, []);
    console.log("PASS", profile, scenario.name);
  } finally { await context.close(); }
}

async function staleConfirmation({ context, base, page, picker, review, restore }) {
  const other = await context.newPage();
  await other.goto(base.origin);
  await review();
  await other.evaluate(([k, v]) => localStorage.setItem(k, v), [lists, list("New work")]);
  await restore.click();
  await page.getByRole("alert").filter({ hasText: /changed during review/ }).waitFor();
  await picker.waitFor();
  assert.equal(await read(page, lists), list("New work"));
  assert.equal(await read(page, board), originalBoard);
}

async function staleWriter({ context, page, base, review, restore }) {
  const other = await context.newPage();
  await other.goto(base.origin + "/previous-job-board");
  const input = other.getByRole("textbox", { name: "Add task" });
  await input.fill("Unfinished task");
  await review();
  await restore.click();
  await page.getByRole("dialog", { name: "Backup restored" }).waitFor();
  await other.getByRole("alert").filter({ hasText: /Another tab restored/ }).waitFor();
  assert.equal(await input.inputValue(), "Unfinished task");
  await button(other, "Add to Previous Job Board").click();
  await button(other, "Retry").waitFor();
  assert.equal(await read(page, board), null);
  await other.reload();
  await input.waitFor();
  await input.fill("New task");
  await button(other, "Add to Previous Job Board").click();
  await other.waitForFunction(k => JSON.parse(localStorage.getItem(k))?.items?.length === 1, board);
  assert.equal(JSON.parse(await read(other, board)).items[0].title, "New task");
}

async function failureAndRetry({ page, review, checkbox, restore }) {
  await review();
  await page.evaluate(name => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === name) { Storage.prototype.setItem = original; throw Error("Simulated disk full"); }
      return original.call(this, k, v);
    };
  }, journal);
  await restore.click();
  const error = page.getByRole("alert").filter({ hasText: /restore did not start/ });
  await error.waitFor();
  assert.ok(await error.evaluate(e => e.getBoundingClientRect().top >= 0 && e.getBoundingClientRect().bottom <= innerHeight));
  assert.ok(await restore.isDisabled());
  assert.ok(!await checkbox.isChecked());
  assert.equal(await read(page, board), originalBoard);
  await checkbox.click();
  await restore.click();
  await page.getByRole("dialog", { name: "Backup restored" }).waitFor();
  assert.equal(await read(page, board), null);
}

async function spanishReplacement({ page, choose, review, restore, checkbox }) {
  await choose(empty.replace('"records":{', '"records":{"' + lists + '":null,'));
  await page.getByRole("alert").filter({ hasText: /copia legible/ }).waitFor();
  assert.equal(await read(page, lists), list("Original"));
  await review();
  assert.ok(!/✓|□/.test(await checkbox.ariaSnapshot()));
  await restore.click();
  await page.getByRole("dialog", { name: "Copia restaurada" }).waitFor();
  for (const name of domains) assert.equal(await read(page, name), null);
}

(async () => {
  const channel = process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined);
  const browser = await chromium.launch({ channel });
  try {
    for (const scenario of [staleConfirmation, staleWriter, failureAndRetry, spanishReplacement]) {
      await Promise.all(Object.keys(profiles).map(profile => run(browser, profile, scenario)));
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
