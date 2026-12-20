// Use a local field-test export. Each case starts in a disposable browser profile.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const base = new URL(process.env.APP_URL || "http://127.0.0.1:8875");
assert(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname), "Use a local field-test export");

async function run(browser, title, check) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  p.setDefaultTimeout(7000);
  try {
    await p.addInitScript(() => {
      localStorage.setItem("wiriq:field-test-access:v1", JSON.stringify({ version: 1, mode: "pro" }));
    });
    const go = async route => {
      await p.goto(new URL(route, base).href);
      await p.getByRole("button").first().waitFor();
    };
    const button = name => p.getByRole("button", { name, exact: typeof name === "string" });
    const tap = async (...names) => {
      for (const name of names) await button(name).first().click();
    };
    const text = () => p.locator("body").innerText();
    await check({ p, go, button, tap, text });
    assert.deepEqual(errors, []);
    console.log("PASS", title);
  } finally {
    await p.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {}) });
  try {
    await run(browser, "Home layout survives reload across sizes and languages", async ({ p, go }) => {
      for (const [language, list, grid] of [["en", "List view", "Grid view"], ["es", "Lista", "Cuadrícula"]]) {
        await go("/");
        await p.evaluate(language => localStorage.setItem("electrician-toolbox:appearance:v1",
          JSON.stringify({ version: 1, mode: language === "es" ? "light" : "dark", themeId: "volt", language })), language);
        for (const width of [320, 390, 1200]) {
          await p.setViewportSize({ width, height: width === 320 ? 667 : 844 });
          await p.reload();
          const openTools = () => p.getByRole("button", { name: language === "es" ? "Todas las herramientas" : "All tools", exact: true }).click();
          await openTools();
          const toggle = name => p.getByRole("radio", { name, exact: true });
          for (const view of [list, grid]) {
            await toggle(view).click();
            await p.waitForFunction(view => JSON.parse(localStorage.getItem("electrician-toolbox:appearance:v1")).toolView === view,
              view === grid ? "grid" : "list");
            await p.reload();
            await openTools();
            await p.getByRole("radio", { name: view, exact: true, checked: true }).waitFor();
            const tiles = await p.getByRole("button").evaluateAll(elements => elements.slice(-8).map(e => {
              const r = e.getBoundingClientRect();
              return { x: r.left, end: r.right, w: r.width, h: r.height };
            }));
            assert.equal(tiles.length, 8);
            assert.ok(tiles.every(t => t.x >= 0 && t.end <= width + 0.5 && t.h >= 48 && t.w >= 48));
            assert.equal(new Set(tiles.map(t => Math.round(t.x))).size, view === list ? 1 : width >= 840 ? 4 : 2);
          }
        }
      }
    });
    await run(browser, "Favorites swap, replace and reset independently of list data", async ({ p, go, tap, button }) => {
      const key = "electrician-toolbox:appearance:v1";
      const lists = "electrician-toolbox:material-lists:v1";
      await go("/");
      await p.evaluate(k => localStorage.setItem(k, JSON.stringify({ lists: [] })), lists);
      await tap("Edit favorites", "Move Workpad up", "Replace Panel Colors", "Learn", "Save");
      const changed = ["workpad", "bending", "learn-practice", "job-board"];
      await p.waitForFunction(k => JSON.parse(localStorage.getItem(k))?.favorites?.[2] === "learn-practice", key);
      await p.reload();
      await button("Learn").waitFor();
      assert.deepEqual(await p.evaluate(k => JSON.parse(localStorage.getItem(k)).favorites, key), changed);
      await tap("Edit favorites", "Reset favorites", "Save", "Search tools");
      await p.getByRole("textbox", { name: "Search tools" }).fill("calculator");
      await tap("Workpad", "Return to toolbox home", "Open app settings", "Porcelain", "Close settings");
      await button("Panel Colors").waitFor();
      await p.reload();
      await button("Edit favorites").waitFor();
      const saved = await p.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
      assert.equal(saved.mode, "light");
      assert.equal(saved.themeId, "signature");
      assert.deepEqual(saved.favorites, ["bending", "workpad", "panel-colors", "job-board"]);
      assert.equal(await p.evaluate(k => localStorage.getItem(k), lists), JSON.stringify({ lists: [] }));
    });
    await run(browser, "Workpad rejects adjacent inch entries without writing a result", async ({ p, go, tap, text }) => {
      await go("/workpad");
      await tap("1", "0", "Inches", "Subtract", "2", "Inches", "3", "Inches", "Calculate");
      assert.match(await text(), /operator/i);
      await p.getByRole("textbox", { name: "Equation", exact: true }).focus();
      await tap("Calculate");
      assert.match(await text(), /operator|could not understand/i);
      assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem("electrician-toolbox:calc-history:v1")) || []), []);
    });
    await run(browser, "Grouping an exact-limit conduit load preserves the result", async ({ go, tap, button, text }) => {
      await go("/conduit-fill");
      await tap("PVC Sch. 40");
      await button(/^Other/).last().click();
      await tap(/^2-1\/2/, "Increase #12 wire quantity", "Wire size #12", "#2/0", /Add another wire/);
      await button("Wire size #2/0, row 2").click();
      await tap("#4", ...Array(11).fill("Increase #4 wire quantity, row 2"));
      const result = async () => (await text()).split("AREA ESTIMATE").pop();
      const original = await result();
      assert.match(original, /FITS\s+40\.0%/);
      await tap(...Array(6).fill("Decrease #4 wire quantity, row 2"), /Add another wire/);
      for (let n = 0; n < 5; n++) await button("Increase #4 wire quantity, row 3").click();
      assert.equal(await result(), original);
    });
    await run(browser, "Box Fill preserves depth and displays a hundredth of a cubic inch", async ({ p, go, tap, text }) => {
      await go("/box-fill");
      await tap(/Box depth/, /1-1\/2.*deep/);
      await p.getByText("BUILD YOUR BOX", { exact: true }).waitFor({ state: "hidden" });
      await tap(...Array(7).fill("Increase #12 wire quantity"));
      const before = (await text()).split("RESULT").pop();
      assert.match(before, /TOO FULL/);
      await tap("Common box");
      assert.equal((await text()).split("RESULT").pop(), before);
      await tap("Use stamped volume");
      await p.getByRole("textbox", { name: "Box volume in cubic inches" }).fill("22.49");
      await p.getByText(/Need 0\.01 in³ more/).first().waitFor();
    });
    await run(browser, "Blocked marks stay out of Bending warnings and Help", async ({ p, go, tap, text }) => {
      await go("/bending");
      await tap(/Change bend type/, "Offset", "Edit Offset height", "Clear measurement", "0", "Decimal point", "0", "1",
        "Done, use measurement", /Add First mark/, "Clear measurement", "2", "0", "Done, use measurement");
      assert.match(await text(), /0\.01″/);
      assert.match(await text(), /Marks are too close/);
      await tap("How this is checked");
      await p.getByText("BENDER FIT CHECK", { exact: true }).waitFor();
      const visible = await text();
      assert.doesNotMatch(visible, /≈ 0″|0″ mark spacing|second mark.{0,15}20″/i);
      assert.ok((visible.match(/20″/g) || []).length <= 1);
    });
    await run(browser, "An older Pro quiz resumes without creating another attempt", async ({ p, go, tap, button }) => {
      const attempts = () => p.evaluate(() => JSON.parse(localStorage.getItem("electrician-toolbox:daily-quiz:v1"))?.attempts || []);
      for (const topic of ["measurements", "fundamentals"]) {
        await go("/learn-practice/" + topic + "/quiz");
        await tap("Start a new quiz");
        await p.waitForFunction(topic => JSON.parse(localStorage.getItem("electrician-toolbox:daily-quiz:v1"))?.attempts.some(a => a.lessonId === topic), topic);
      }
      const saved = await attempts();
      assert.equal(saved.length, 2);
      await go("/learn-practice");
      await tap(/Quiz history, View all/);
      await button(/Resume quiz, Measurements/i).click();
      await p.waitForURL(/measurements\/quiz.*attemptId=/);
      assert.equal(new URL(p.url()).searchParams.get("attemptId"), saved.find(a => a.lessonId === "measurements").id);
      assert.deepEqual(await attempts(), saved);
    });
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
