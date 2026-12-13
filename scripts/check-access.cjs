// Run against simultaneous local field-test and production web exports.
// BROWSER_CHANNEL=msedge node scripts/check-access.cjs
// Set FIELDTEST_URL and PRODUCTION_URL to override the two loopback ports.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const modeKey = "wiriq:field-test-access:v1";
const historyKey = "electrician-toolbox:calc-history:v1";
const jobsKey = "electrician-toolbox:material-lists:v1";
const quizKey = "electrician-toolbox:daily-quiz:v1";
const profiles = [
  { field: true, url: process.env.FIELDTEST_URL || "http://127.0.0.1:8875" },
  { field: false, url: process.env.PRODUCTION_URL || "http://127.0.0.1:8876" },
];
const fields = { version: 1, mode: "pro" };
const protectedRoutes = [
  ["/wire-guide", "Wire Guide", "Wire Guide"],
  ["/conduit-fill", "Fill Guide", "Conduit Fill"],
  ["/box-fill", "Box Fill", "Box Fill"],
];

async function exercise(browser, { field, url }) {
  const base = new URL(url);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname), "Use a disposable local web export");
  const profile = field ? "fieldtest" : "production";
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-US" });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  let passed = 0;
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  const button = name => page.getByRole("button", { name, exact: typeof name === "string" });
  const click = name => button(name).click();
  const heading = name => page.getByRole("heading", { name, exact: typeof name === "string" }).waitFor();
  const option = name => page.getByRole("radio", { name });
  const go = async route => {
    const response = await page.goto(new URL(route, base).href);
    assert.ok(response?.ok(), "Failed to serve " + route);
  };
  const saved = key => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const pass = name => {
    assert.deepEqual(errors, []);
    console.log("PASS " + profile + " " + name);
    passed++;
  };
  async function offer(title) {
    await heading(title);
    assert.equal(new URL(page.url()).pathname, "/pro");
    assert.equal(await page.getByRole("heading", { name: "WirIQ Pro", exact: true }).count(), 1);
    const action = button(field ? "Try Pro - no charge" : "Purchases not available yet");
    await action.waitFor();
    assert.ok(await action.isDisabled());
    if (!field) {
      await option(/^Annual,/).click();
      assert.ok(await action.isDisabled());
      assert.equal(await button(/Try Pro|Test Pro|Subscribe for/).count(), 0);
    }
  }
  async function setMode(pro) {
    await go("/settings");
    await click(pro ? /^Test Pro/ : /^Test Free/);
    await page.waitForFunction(({ key, mode }) => JSON.parse(localStorage.getItem(key) || "{}").mode === mode,
      { key: modeKey, mode: pro ? "pro" : "free" });
  }
  async function checkPanel() {
    await go("/panel-colors");
    await page.getByText("120/240V", { exact: true }).waitFor();
    await click("5");
    await click("Enter circuit number");
    await button(/^Circuit 5, Leg L1, Black, original circuit/).waitFor();
  }

  try {
    await go("/settings");
    await button("WirIQ Pro").waitFor();
    if (field) {
      await button(/^Test Free .*✓/).waitFor();
      assert.equal(await saved(modeKey), null);
    } else {
      assert.equal(await button(/^Test (Pro|Free)/).count(), 0);
      // Seed a genuine simulated preference in this isolated browser origin only.
      await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [modeKey, fields]);
      await page.reload();
      await button("WirIQ Pro").waitFor();
      assert.deepEqual(await saved(modeKey), fields);
      assert.equal(await button(/^Test (Pro|Free)/).count(), 0);
    }
    pass(field ? "defaults to Test Free" : "no simulation controls after seeding Test Pro");

    await go("/");
    await click("All tools");
    await click(/^Wire Guide/);
    await offer("Wire Guide is part of Pro");
    await click("Back to my tools");
    await heading(/^(Favorites|Toolbox)$/);
    assert.equal((await saved(modeKey))?.mode, field ? undefined : "pro");
    pass("Home offer cancels to Home without writing access");

    for (const [route, title, tool] of protectedRoutes) {
      await go(route);
      await offer(title + " is part of Pro");
      assert.equal(await page.getByRole("heading", { name: tool, exact: true }).count(), 0);
      await click("Back to previous screen");
      await heading(/^(Favorites|Toolbox)$/);
      pass("direct " + route + " redirects once and exits safely");
    }

    await go("/job-board");
    await click("+ New list");
    await click("Back to lists");
    await click(/New list.*Pro/);
    await offer("Keep more jobs active");
    await click("Back to my lists");
    await heading("Jobsite Lists");
    assert.equal((await saved(jobsKey)).lists.length, 1);
    pass("one active job, second blocked without losing work");

    await go("/workpad");
    for (const digit of ["1", "2", "3", "4"]) {
      for (const key of ["Clear", digit, "Add numbers", "1", "Calculate"]) await click(key);
    }
    await click("Open calculation history");
    for (let i = 1; i <= 3; i++) {
      await button("Save calculation").first().click();
      await button("Remove from saved").nth(i - 1).waitFor();
    }
    await click(/Save calculation.*Pro/);
    await offer("Pin more calculations");
    await click("Back to Workpad");
    await heading("Workpad");
    const history = await saved(historyKey);
    assert.equal(history.length, 4);
    assert.equal(history.filter(item => item.isFavorite).length, 3);
    pass("three pins, fourth blocked without losing calculations");

    await go("/bending");
    await click(/^Change bend type/);
    await click("Offset");
    await click(/^Change bend type, currently Offset/);
    await click(/^Rolling offset/);
    await offer("More bends with Pro");
    await click("Back to Bending");
    await button(/^Change bend type, currently Offset/).waitFor();
    pass("standard offset available, rolling offset gated");

    await go("/panel-colors");
    await click(/^Panel colors:/);
    await click(/Common commercial 277V panel/);
    await page.getByText("480Y/277V", { exact: true }).waitFor();
    await click(/^Panel colors:/);
    await click(/Common residential panel/);
    await page.getByText("120/240V", { exact: true }).waitFor();
    await click(/^Panel colors:/);
    await click(/^Save a job preset/);
    await offer("Save a custom panel preset");
    await click("Back to Panel Colors");
    await checkPanel();
    pass("all built-in panels free, new custom preset gated");

    await go("/learn-practice/measurements/quiz");
    await click("Start today's quiz");
    await heading(/^Question 1 of 5/);
    await go("/learn-practice/fundamentals/quiz");
    await heading("Daily quiz used");
    await click("Explore Pro");
    await offer("Keep practicing with Pro");
    await click("Back to my lesson");
    await heading("Electrical fundamentals");
    assert.equal((await saved(quizKey)).attempts.length, 1);
    pass("one Free quiz per day, cancelling preserves the attempt");

    if (field) {
      await go("/wire-guide");
      await offer("Wire Guide is part of Pro");
      await option(/^Monthly,/).click();
      await click("Try Pro - no charge");
      await heading("Wire Guide");
      assert.deepEqual(await saved(modeKey), fields);
      await page.reload();
      await heading("Wire Guide");
      pass("simulated upgrade returns to requested tool and survives reload");
      await go("/settings");
      await click("WirIQ Pro");
      await heading("Your Pro tools are ready");
      await click("Back to settings");
      await button(/^Test Pro .*✓/).waitFor();
      assert.deepEqual(await saved(modeKey), fields);
      pass("dismissing an active Pro offer never downgrades");
      for (const [route, , tool] of protectedRoutes) {
        await go(route);
        await heading(tool);
      }
      pass("Test Pro can open all three gated routes");
      await go("/job-board");
      await click("+ New list");
      await button("Back to lists").waitFor();
      await go("/workpad");
      await click("Open calculation history");
      await click("Save calculation");
      await button("Remove from saved").nth(3).waitFor();
      await go("/learn-practice/fundamentals/quiz");
      await click("Start a new quiz");
      await heading(/^Question 1 of 5/);
      pass("Test Pro adds a second job, fourth pin and second quiz");
      await setMode(false);
      await checkPanel();
      assert.equal((await saved(jobsKey)).lists.length, 2);
      assert.equal((await saved(historyKey)).filter(item => item.isFavorite).length, 4);
      assert.equal((await saved(quizKey)).attempts.length, 2);
      await go("/job-board");
      await click(/New list.*Pro/);
      await offer("Keep more jobs active");
      await go("/wire-guide");
      await offer("Wire Guide is part of Pro");
      pass("downgrade preserves work and panel selection, reinstates limits");
    } else {
      assert.deepEqual(await saved(modeKey), fields);
      pass("seeded Test Pro never bypasses production routes or quotas");
    }
    return passed;
  } catch (error) {
    console.error("FAIL " + profile, page.url(), error.message, (await page.locator("body").ariaSnapshot()).slice(-1100), errors);
    throw error;
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
  try {
    const results = await Promise.allSettled(profiles.map(profile => exercise(browser, profile)));
    for (const result of results) if (result.status === "rejected") throw result.reason;
    console.log(results.reduce((sum, result) => sum + result.value, 0) + " access scenarios passed across both profiles.");
  } finally { await browser.close(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
