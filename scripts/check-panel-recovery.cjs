/**
 * Run against the local production-profile export from npm run preview:local.
 * All fixtures, failed writes, browser tabs and backup downloads stay in a
 * throwaway Playwright context. No personal backup or billing information.
 */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");
const base = new URL(process.env.PRODUCTION_URL || "http://127.0.0.1:8876");
assert(base.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname),
  "Use a local WirIQ preview");
const key = "electrician-toolbox:panel-colors:v1";
const color = (name, hex, textHex = "#F5F7F8") => ({ name, hex, textHex });
const north = {
  id: "custom-north", name: "North", panelLabel: "N1", voltageSystem: "208Y/120V",
  isBuiltIn: false, isQuickChoice: false, configurationLabel: "3Ø wye • Standard branch panel",
  phaseOrder: ["A", "B", "C"],
  colors: {
    A: color("Black", "#14171A"), B: color("Red", "#D94A43"), C: color("Blue", "#3277D5"),
    ground: color("Green", "#29945B"), neutral: color("White", "#F0F1F2", "#12161B"),
  },
};
const other = { ...north, id: "custom-south", name: "South", panelLabel: "S2" };
const preferences = (...customSchemes) => JSON.stringify({ selectedSchemeId: north.id, customSchemes });
const bar = /^Panel colors:/;
const five = "Circuit 5, Phase C, Blue";
const button = (page, name) => page.getByRole("button", { name, exact: typeof name === "string" });
const tap = async (page, ...names) => { for (const name of names) await button(page, name).click(); };
const go = (page, route = "/panel-colors") => page.goto(new URL(route, base).href);
const raw = page => page.evaluate(k => localStorage.getItem(k), key);
const stored = async page => JSON.parse(await raw(page));
const write = (page, value) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, value]);
const answer = page => page.locator("[aria-live=polite][aria-label]").first();
const readAnswer = page => answer(page).getAttribute("aria-label");
const expectFive = async page => {
  await tap(page, "5", "Enter circuit number");
  assert.equal(await readAnswer(page), five);
};
const seed = async (page, value) => {
  await write(page, value);
  await go(page);
};
const expectNoLookup = async page => {
  for (const name of ["5", "Enter circuit number", "Copy circuit result"]) {
    assert.equal(await button(page, name).isVisible(), false, "Unexpected control " + name);
  }
  assert.equal(await answer(page).isVisible(), false);
};

async function unreadable(page) {
  for (const value of ["", "{", preferences(north, north)]) {
    await seed(page, value);
    await button(page, "Retry").waitFor();
    await expectNoLookup(page);
    assert.equal(await raw(page), value, "Reading must preserve the damaged record");
  }
  await write(page, preferences(north));
  await tap(page, "Retry");
  await expectFive(page);
  assert.equal(await raw(page), preferences(north));
  console.log("PASS blank records, invalid JSON and duplicate IDs block lookup, Retry recovers without overwriting");
}

async function repair(page) {
  // Keep two unrelated invalid presets in one record to prove that partial
  // recovery does not delete the second one or silently activate it.
  const wrongSwatch = structuredClone(north);
  wrongSwatch.colors.C.hex = north.colors.B.hex;
  const legacy = { ...other, voltageSystem: "Custom", configurationLabel: "1Ø split-phase • Standard branch panel",
    colors: { ...other.colors, C: other.colors.B } };
  const original = preferences(wrongSwatch, legacy);
  await seed(page, original);
  await button(page, "Review setup").waitFor();
  await expectNoLookup(page);
  await tap(page, "Review setup", "Cancel");
  assert.equal(await raw(page), original);
  await tap(page, "Review setup", "Save changes");
  await expectFive(page);
  const jacket = button(page, "Copy circuit result").locator("circle").first();
  assert.equal((await jacket.getAttribute("fill")).toUpperCase(), north.colors.C.hex);
  assert.deepEqual(await stored(page), JSON.parse(preferences(north, legacy)));
  const review = button(page, "Review saved panels before backing up");
  await review.waitFor();
  console.log("PASS Free can repair a conflicting swatch without changing another damaged preset");

  await tap(page, bar, /^South, S2, .*Review setup/);
  const save = button(page, "Save changes");
  await save.waitFor();
  assert(await save.isDisabled());
  await tap(page, "VOLTAGE SYSTEM: 208Y/120V");
  assert(await save.isDisabled(), "Duplicate colors must still block save");
  await tap(page, "PHASE C: Blue", "Save changes");
  await button(page, bar).waitFor();
  assert.equal(await readAnswer(page), five, "Inactive repair changed the live answer");
  const repaired = JSON.parse(preferences(north, other));
  assert.deepEqual(await stored(page), repaired);
  assert.equal(await review.isVisible(), false);
  await page.reload();
  await expectFive(page);
  await go(page, "/backup");
  const [download] = await Promise.all([page.waitForEvent("download"), tap(page, "Export backup")]);
  const backup = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
  assert.equal(Object.keys(backup.records).length, 9);
  assert.deepEqual(JSON.parse(backup.records[key]), repaired);
  console.log("PASS repairing a legacy voltage, layout and duplicate colors preserves the active result and restores full export");
}

async function offline(page) {
  const original = preferences(north);
  await seed(page, original);
  await expectFive(page);
  await page.context().setOffline(true);
  // Fail only the next panel write. The same app instance must recover offline.
  await page.evaluate(k => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === k) {
        Storage.prototype.setItem = write;
        throw Error("Simulated write fault");
      }
      return write.call(this, key, value);
    };
  }, key);
  await tap(page, bar, /commercial 277V panel/i);
  await button(page, "Retry").waitFor();
  assert.equal(await raw(page), original);
  assert.equal(await readAnswer(page), five);
  await tap(page, "Retry");
  const yellow = "Circuit 5, Phase C, Yellow";
  await page.locator('[aria-live=polite][aria-label="' + yellow + '"]').waitFor();
  assert.deepEqual(await stored(page), { customSchemes: [north], selectedSchemeId: "standard-277-480" });
  await page.context().setOffline(false);
  await page.reload();
  await tap(page, "5", "Enter circuit number");
  assert.equal(await readAnswer(page), yellow);
  console.log("PASS offline selection failure keeps previous setup, Retry applies new setup and survives reload");
}

async function concurrent(page) {
  await seed(page, preferences(north));
  await button(page, bar).waitFor();
  const second = await page.context().newPage();
  const edit = async (tab, name) => {
    await tap(tab, bar, "MANAGE", /^Edit North, N1/);
    await tab.getByRole("textbox").first().fill(name);
  };
  try {
    await go(second);
    await button(second, bar).waitFor();
    await edit(page, "Renamed");
    await tap(page, "Save changes");
    await button(page, /^Panel colors: Renamed/).waitFor();
    await tap(second, bar, /residential panel/i);
    await button(second, bar).getByText("120/240V", { exact: true }).waitFor();
    assert.deepEqual(await stored(second), {
      selectedSchemeId: "standard-120-240", customSchemes: [{ ...north, name: "Renamed" }],
    });
    await tap(second, bar);
    await button(second, /^Renamed, N1/).waitFor();
    console.log("PASS switching systems in a second tab preserves the latest list on disk and in the picker");

    await seed(page, preferences(north));
    await go(second);
    await expectFive(second);
    await edit(page, "Current tab");
    await edit(second, "Older tab");
    await tap(page, "Save changes");
    await button(page, /^Panel colors: Current tab/).waitFor();
    const latest = await raw(page);
    await tap(second, "Save changes");
    const dialog = second.getByRole("dialog");
    await dialog.getByRole("alert").filter({ hasText: /changed elsewhere/ }).waitFor();
    assert.equal(await raw(second), latest, "A stale edit overwrote a newer one");
    await dialog.getByRole("button", { name: "Reload", exact: true }).click();
    await button(second, /^Panel colors: Current tab/).waitFor();
    assert.equal(await answer(second).isVisible(), false, "Conflict recovery kept the stale result");
    assert.equal(await raw(second), latest);
    console.log("PASS concurrent edits stop on conflict, Reload keeps the successful edit and clears the stale answer");
  } finally { await second.close(); }
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined) });
  try {
    const context = await browser.newContext({ viewport: { width: 375, height: 667 }, locale: "en-US", reducedMotion: "reduce" });
    context.setDefaultTimeout(7500);
    const errors = [];
    context.on("page", page => page.on("pageerror", error => errors.push(error.message)));
    const page = await context.newPage();
    try {
      await go(page, "/settings");
      await page.getByRole("radio", { name: "English", exact: true }).click();
      for (const check of [unreadable, repair, offline, concurrent]) {
        await check(page);
        assert.deepEqual(errors, []);
      }
    } catch (error) {
      console.error(errors, (await page.locator("body").ariaSnapshot()).slice(0, 1200));
      throw error;
    } finally { await context.close(); }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
