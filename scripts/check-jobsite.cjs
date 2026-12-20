// Run after npm run preview:local. All data and simulated purchases stay in isolated local contexts.
"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const field = new URL(process.env.FIELDTEST_URL || "http://127.0.0.1:8875");
const production = new URL(process.env.PRODUCTION_URL || "http://127.0.0.1:8876");
for (const url of [field, production]) {
  assert.ok(url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname),
    "Use the local WirIQ previews only");
}
assert.notEqual(field.origin, production.origin);

const key = "electrician-toolbox:material-lists:v1";
const row = (text, done = false) => ({ id: text, text, kind: "material", previous: [], done });
const job = (title, lines = [], completed = false) => ({ id: title, title, lines, completed, createdAt: 1 });
const east = job("East", [row("4 - Couplings")]);
const west = job("West", [row("8 - Straps")]);
const tasks = [];
function scenario(title, lists, run, profiles = [[production, false], [field, true]]) {
  for (const [base, es] of profiles) {
    tasks.push({ title: [base === field ? "field" : "production", es ? "es" : "en", title].join(" "), base, es, lists, run });
  }
}

async function execute(browser, { title, base, es, lists, run }) {
  const context = await browser.newContext({
    viewport: es ? { width: 320, height: 667 } : { width: 390, height: 844 },
    locale: es ? "es-US" : "en-US", colorScheme: es ? "light" : "dark",
    reducedMotion: "reduce", hasTouch: true, isMobile: true,
  });
  const errors = [];
  context.setDefaultTimeout(10000);
  context.on("page", p => p.on("pageerror", e => errors.push(e.message)));
  const t = (en, sp) => es ? sp : en;
  const p = await context.newPage();
  const route = new URL("/job-board", base).href;
  const btn = (name, page = p) => page.getByRole("button", { name, exact: typeof name === "string" });
  const tap = async (...names) => { for (const name of names) await btn(name).tap(); };
  const input = name => p.getByRole("textbox", { name, exact: true });
  const settle = () => p.waitForFunction(() => !document.querySelector('[aria-modal="true"]'));
  const read = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)).lists, key);
  try {
    // Seed once per context. A reload or second tab must see the actual previously saved record.
    await p.goto(base.href);
    await p.evaluate(({ key, lists, es }) => {
      if (lists.length) localStorage.setItem(key, JSON.stringify({ lists }));
      localStorage.setItem("electrician-toolbox:appearance:v1", JSON.stringify({
        version: 1, language: es ? "es" : "en", mode: es ? "light" : "dark", themeId: "signature",
      }));
      localStorage.setItem("wiriq:field-test-access:v1", JSON.stringify({ version: 1, mode: "free" }));
    }, { key, lists, es });
    assert.ok((await p.goto(route)).ok());
    await btn(t(/^Completed \(/, /^Terminadas \(/)).waitFor();
    await p.evaluate(() => document.fonts.ready);
    await run({ p, context, route, t, btn, tap, input, settle, read });
    assert.deepEqual(errors, []);
    console.log("PASS", title);
  } catch (error) {
    console.error("FAIL", title, error.message, errors, (await p.locator("body").innerText().catch(() => "")).slice(0, 350));
    throw error;
  } finally {
    await context.close();
  }
}

scenario("a vertical drag scrolls without opening swipe actions",
  Array.from({ length: 12 }, (_, i) => job("Bay " + (i + 1))), async ({ p, context, btn }) => {
    const card = btn(/Bay 3/);
    const { x, y, width, height } = await card.boundingBox();
    const cdp = await context.newCDPSession(p);
    const send = (type, delta) => cdp.send("Input.dispatchTouchEvent", {
      type, touchPoints: type === "touchEnd" ? [] : [{ x: x + width / 2, y: y + height / 2 - delta }],
    });
    await send("touchStart", 0);
    for (let dy = 15; dy <= 165; dy += 15) await send("touchMove", dy);
    await send("touchEnd");
    await p.waitForFunction(() => Array.from(document.querySelectorAll("div")).some(el => el.scrollTop > 80));
    assert.equal(await btn("Delete list").count(), 0);
    assert.equal(await btn("Mark completed").count(), 0);
    assert.equal(await btn("Rename list").count(), 0);
  }, [[production, false]]);

scenario("cross-job Undo identifies the destination and restores only that job", [east, west],
  async ({ p, tap, read }) => {
    await tap(/East/, "Edit, Materials", "Remove 4 - Couplings", "Back to lists", /West/);
    await p.getByText("Removed 4 - Couplings from East", { exact: true }).waitFor();
    await tap("Undo removal");
    await p.getByText("Restored in East.", { exact: true }).waitFor();
    assert.deepEqual(await read(), [east, west]);
  }, [[field, false]]);

scenario("stale new list cannot replace the first saved job", [], async ({ p, context, route, btn, tap, input, settle, read }) => {
  const older = await context.newPage();
  await older.goto(route);
  await btn("+ New list", older).waitFor();
  await p.bringToFront();
  await tap("+ New list", "Rename list");
  await input("List name").fill("Floor 4");
  await tap("Save name");
  await settle();
  await tap("+ Add item");
  await input("Material text").fill("EMT");
  await input("Quantity").fill("12");
  await tap("Add");
  await settle();
  await btn("Back to lists").tap();
  await btn(/Floor 4/).waitFor();
  const saved = await read();
  assert.equal(saved[0].lines[0].text, "12 - EMT");
  await older.bringToFront();
  await btn("+ New list", older).tap();
  await btn("Reload latest", older).tap();
  await btn("Discard local edits and reload", older).tap();
  await btn(/Floor 4/, older).waitFor();
  assert.deepEqual(await read(), saved);
}, [[field, false], [production, false]]);

scenario("multiline entry makes separate checkboxes offline", [job("East")], async ({ p, context, t, btn, tap, input, settle, read }) => {
  await tap(/East/);
  await context.setOffline(true);
  await tap(t("+ Add item", "+ Agregar material"));
  const items = ["6 couplings", "4 straps", "12 boxes"];
  await input(t("Material text", "Descripción del material")).focus();
  await p.keyboard.insertText(items.join("\r\n"));
  await p.getByText("3. 12 boxes", { exact: true }).waitFor();
  const qty = input(t("Quantity", "Cantidad"));
  const save = btn(t("Add 3 items", /^Agregar 3 /));
  await qty.fill("2");
  assert.ok(await save.isDisabled(), "One quantity must not be applied to every row");
  await qty.fill("0");
  await save.tap();
  await settle();
  const boxes = p.getByRole("checkbox");
  assert.equal(await boxes.count(), 3);
  assert.deepEqual((await read())[0].lines.map(l => l.text), items);
  await boxes.first().tap();
  await p.getByText("33%", { exact: true }).waitFor();
  assert.equal(await p.getByRole("checkbox", { checked: true }).count(), 1);
  await tap(t("Back to lists", "Volver a las listas"));
  await context.setOffline(false);
  await p.reload();
  await tap(/East/);
  assert.deepEqual((await read())[0].lines.map(l => l.done), [true, false, false]);
});

scenario("collecting an item never moves the next tap target", [east], async ({ p, tap }) => {
  await tap(/East/);
  const check = p.getByRole("checkbox").first();
  await check.waitFor();
  // Hold a real local write in flight so the saving state lasts a full frame.
  await p.evaluate(k => new Promise(ready => {
    void navigator.locks.request(k, () => new Promise(release => {
      window.releaseListSave = release;
      ready();
    }));
  }), key);
  const before = await check.boundingBox();
  try {
    await check.tap();
    await p.getByRole("checkbox", { checked: true }).waitFor();
    await p.waitForFunction(async k => (await navigator.locks.query()).pending.some(lock => lock.name === k), key);
    const during = await check.boundingBox();
    assert.ok(Math.abs(during.y - before.y) < 1, "Saving moved the item by " + (during.y - before.y) + " pixels");
  } finally { await p.evaluate(() => window.releaseListSave()); }
  await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).lists[0].lines[0].done, key);
  assert.ok(Math.abs((await check.boundingBox()).y - before.y) < 1);
});

scenario("part numbers keep all digits and collection state", [job("East")], async ({ p, t, tap, input, settle, read }) => {
  await tap(/East/);
  const material = input(t("Material text", "Descripción del material"));
  for (const id of ["000742", "1234567", "867530"]) {
    const text = id + " - EMT strap";
    await tap(t("+ Add item", "+ Agregar material"));
    await material.fill(text);
    await tap(t("Add", "Agregar"));
    await settle();
    await p.getByRole("checkbox", { name: new RegExp(id) }).tap();
    await p.getByRole("checkbox", { name: new RegExp(id), checked: true }).waitFor();
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).lists[0].lines.at(-1)?.done, key);
    const before = await read();
    assert.equal(before[0].lines.at(-1).done, true);
    await tap(new RegExp(id));
    assert.equal(await material.inputValue(), text);
    await tap(t("Save", "Guardar"));
    await settle();
    assert.deepEqual(await read(), before);
  }
});

scenario("incomplete rows never show 100% and checks expose state",
  [job("East", Array.from({ length: 200 }, (_, i) => row("EMT " + i, i < 199)))], async ({ p, btn, tap }) => {
    assert.match(await btn(/East/).innerText(), /99%/);
    await tap(/East/);
    await p.getByText("99%", { exact: true }).waitFor();
    assert.equal(await p.getByRole("checkbox", { checked: true }).count(), 199);
    await p.getByRole("checkbox", { checked: false }).tap();
    await p.getByText("100%", { exact: true }).waitFor();
  });

scenario("six digits fit the enlarged quantity input", [job("East", [row("123456 - Wire")])], async ({ tap, input }) => {
  await tap(/East/, /123456/);
  const qty = input("Cantidad");
  assert.equal(await qty.inputValue(), "123456");
  const fits = await qty.evaluate(el => {
    el.style.setProperty("font-size", parseFloat(getComputedStyle(el).fontSize) * 1.5 + "px", "important");
    const css = getComputedStyle(el);
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.font = css.font;
    return ctx.measureText(el.value).width <= el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) + 1;
  });
  assert.ok(fits, "Six visible digits at a 320px viewport and 150% text");
}, [[production, true]]);

scenario("long job opens at its heading", Array.from({ length: 12 }, (_, i) =>
  job("Bay " + i, Array.from({ length: 35 }, (_, j) => row("Pipe " + j)))), async ({ t, btn, tap }) => {
  await tap(/Bay 11/);
  const name = btn(t("Rename list", "Cambiar nombre"));
  await name.waitFor();
  const pos = await name.boundingBox();
  assert.ok(pos.y >= 0 && pos.y < 180, "Detail inherited overview scroll offset");
});

for (const quick of [false, true]) for (const dx of [-110, 110]) {
  const action = dx > 0 ? "Delete list" : "Mark completed";
  scenario((quick ? "quick flick" : "controlled swipe") + " then tap " + action, [east], async ({ p, context, btn, read }) => {
    const r = await btn(/East/).boundingBox();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    const cdp = await context.newCDPSession(p);
    const touch = (type, delta) => cdp.send("Input.dispatchTouchEvent", {
      type, touchPoints: type === "touchEnd" ? [] : [{ x: x + delta, y }],
    });
    await touch("touchStart", 0);
    for (let step = 1; step <= 12; step++) await touch("touchMove", dx * step / 12);
    // Hold the controlled drag still before lifting. A flick ends with the finger in motion.
    if (!quick) await p.waitForTimeout(180);
    await touch("touchEnd", dx);
    await btn(action).tap();
    await p.getByText(dx > 0 ? "Delete this list?" : "Mark this list completed?", { exact: true }).waitFor();
    await btn("Cancel").tap();
    assert.deepEqual(await read(), [east]);
  }, [[production, false]]);
}

for (const reopen of [true, false]) {
  scenario("simulated upgrade resumes " + (reopen ? "Reopen" : "New list"), [east, { ...west, completed: true }],
    async ({ p, t, tap, btn, read }) => {
      if (reopen) await tap(t(/^Completed \(/, /^Terminadas \(/), /West/, t(/^Reopen list.*Pro/, /^Reabrir lista.*Pro/));
      else await tap(t(/New list.*Pro/, /Nueva lista.*Pro/));
      await p.getByRole("radio", { name: t(/^Monthly,/, /^Mensual,/) }).tap();
      await tap(t("Try Pro - no charge", "Probar Pro - sin cobro"));
      await btn(t("+ Add item", "+ Agregar material")).waitFor();
      // Rename becomes available after the resumed save has finished.
      await btn(t("Rename list", "Cambiar nombre")).tap({ trial: true });
      await tap(t("Back to lists", "Volver a las listas"));
      await btn(reopen ? /West/ : t(/Untitled list/, /Lista sin nombre/)).waitFor();
      const jobs = await read();
      assert.equal(jobs.filter(j => !j.completed).length, 2);
      assert.equal(jobs.length, reopen ? 2 : 3);
    }, [[field, false], [field, true]]);
}

scenario("failed and delayed clipboard writes stay with the original job", [east, west], async ({ p, tap, settle }) => {
  await p.evaluate(() => {
    window.mockCopy = { mode: "deny", value: null };
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      writeText: async text => {
        if (window.mockCopy.mode === "deny") throw Error("Simulated rejection");
        if (window.mockCopy.mode === "delay") await new Promise(resolve => { window.mockCopy.finish = resolve; });
        window.mockCopy.value = text;
      },
    } });
    document.execCommand = () => false;
  });
  const copy = () => tap("List options", "Copy list");
  await tap(/East/);
  await copy();
  await p.getByText(/Couldn't copy this list/).waitFor();
  assert.equal(await p.evaluate(() => window.mockCopy.value), null);
  await p.evaluate(() => { window.mockCopy.mode = "ok"; });
  await copy();
  const success = p.getByText("Copied East.", { exact: true });
  await success.waitFor();
  assert.match(await p.evaluate(() => window.mockCopy.value), /East[\s\S]*4 - Couplings/);
  await tap("Back to lists", /West/);
  assert.equal(await success.count(), 0);
  await p.evaluate(() => { window.mockCopy.mode = "delay"; });
  await copy();
  await p.waitForFunction(() => !!window.mockCopy.finish);
  const close = p.getByRole("button", { name: "Cancel", exact: true });
  if (await close.isVisible()) await close.tap();
  await settle();
  await tap("Back to lists", /East/);
  await p.evaluate(async () => {
    window.mockCopy.finish();
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  assert.match(await p.evaluate(() => window.mockCopy.value), /^West/);
  assert.equal(await p.getByText(/Copied West\./).count(), 0);
}, [[production, false]]);

(async () => {
  const channel = process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined);
  const browser = await chromium.launch({ channel });
  let failed = 0;
  try {
    for (let i = 0; i < tasks.length; i += 3) {
      const results = await Promise.allSettled(tasks.slice(i, i + 3).map(task => execute(browser, task)));
      failed += results.filter(result => result.status === "rejected").length;
    }
  } finally {
    await browser.close();
  }
  console.log((tasks.length - failed) + "/" + tasks.length + " Jobsite Lists scenarios passed.");
  if (failed) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
