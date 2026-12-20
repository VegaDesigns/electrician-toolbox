/**
 * Run npm run preview:local, then node scripts/check-bending.cjs.
 * FIELDTEST_URL / PRODUCTION_URL override the local preview origins.
 * Only disposable browser storage, simulated access and a private clipboard.
 */
"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const FIELD = new URL(process.env.FIELDTEST_URL || "http://127.0.0.1:8875");
const PROD = new URL(process.env.PRODUCTION_URL || "http://127.0.0.1:8876");
for (const url of [FIELD, PROD]) {
  assert.ok(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
    "Use only local WirIQ preview exports");
}
assert.notEqual(FIELD.origin, PROD.origin, "Test the two different exports");

const setupKey = "bending-suite-v1";
const modeKey = "wiriq:field-test-access:v1";
const testPro = { version: 1, mode: "pro" };
const advanced = ["Rolling offset", "3-point saddle", "4-point saddle", "Back-to-back 90s", "Box offset"];
const guide = /^Show me how to bend/;
const clean = text => text.replace(/≈\s*/g, "").trim();

async function run(browser, { base, pro, spanish, setup, small, title, exercise }) {
  const page = await browser.newPage({
    viewport: small ? { width: 320, height: 667 } : { width: 390, height: 844 },
    locale: spanish ? "es-US" : "en-US", colorScheme: small ? "light" : "dark",
    isMobile: true, hasTouch: true, reducedMotion: "reduce",
  });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });

  const button = name => page.getByRole("button", { name, exact: typeof name === "string" });
  const dialog = page.getByRole("dialog");
  const diagram = page.locator("svg[aria-label]").last();
  const pipe = () => diagram.locator("path").evaluateAll(paths => paths.map(p => p.getAttribute("d")));
  const body = () => page.locator("body").innerText();
  const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), setupKey);
  const go = async route => {
    const response = await page.goto(new URL(route, base).href);
    assert.ok(response?.ok(), "Unable to load " + route);
  };
  const tap = async (...names) => {
    for (const name of names) await button(name).tap();
  };
  const submit = async (...names) => {
    await tap(...names);
    await dialog.waitFor({ state: "hidden" });
  };
  const choose = name => submit(spanish ? /^Cambiar tipo de doblez/ : /^Change bend type/, name);
  const edit = (label, value) =>
    submit(label, "Clear measurement", ...Array.from(value, k => k === "." ? "Decimal point" : k), "Done, use measurement");
  const copyButton = button(spanish ? /^(Copiar resultado|Resultado copiado)$/ : /^(Copy|Copied) result$/);
  const copy = async () => {
    await page.evaluate(() => { window.copiedText = null; });
    await copyButton.tap();
    await page.waitForFunction(() => typeof window.copiedText === "string");
    return page.evaluate(() => window.copiedText);
  };
  const help = async (label = spanish ? "Ayuda y referencias de doblado" : "Bender help and references") => {
    await tap(label);
    const text = await dialog.innerText();
    await submit(spanish ? "Listo" : "Done");
    return text;
  };
  const summary = async expected => {
    const result = await copyButton.evaluate(node => node.previousElementSibling.innerText);
    assert.equal(clean(result), expected + "″", "Main tape value");
  };
  const checkFirstView = async mode => {
    const measurement = await copyButton.evaluate(node => {
      const value = node.previousElementSibling;
      const { top, bottom, left, right } = value.getBoundingClientRect();
      return {
        visible: top >= 0 && bottom <= innerHeight && left >= 0 && right <= innerWidth,
        clipped: value.scrollWidth > value.clientWidth + 1 || value.scrollHeight > value.clientHeight + 1,
        top, bottom, left, right,
      };
    });
    assert.ok(measurement.visible && !measurement.clipped, mode + " result on initial screen " + JSON.stringify(measurement));
  };
  const blocked = async () => {
    await page.getByRole("alert").waitFor();
    assert.equal(await copyButton.count(), 0);
    assert.equal(await button(guide).count(), 0);
    assert.doesNotMatch(await body(), /MARKS FROM TIP/);
    assert.doesNotMatch(await help("How this is checked"), /AT THE BENDER|MARKS FROM THE STARTING END|Unrounded main value/);
  };
  // The oracle is the fixed set of known tape positions, independent of the app's rounding functions.
  const layout = async (gap, marks, instruction) => {
    await summary(gap);
    const badges = clean(await body()).split("MARKS FROM TIP\n")[1];
    assert.ok(badges, "Missing absolute marks");
    const rows = marks.map((at, i) => "Mark " + (i + 1) + ": " + at + "″ · Arrow · 45°");
    for (const [i, at] of marks.entries()) assert.ok(badges.includes("Mark " + (i + 1) + "\n" + at + "″\n"), rows[i]);
    for (const text of [await copy(), await help()]) {
      for (const row of rows) assert.ok(clean(text).includes(row), "Missing " + row + " in\n" + text);
      assert.match(clean(text), instruction);
    }
    await tap(guide, marks.length === 2 ? "2. Space" : "2. Marks");
    assert.match(clean(await body()), instruction);
  };

  try {
    await page.route("**/*", route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
    const seed = {};
    if (pro) seed[modeKey] = testPro;
    if (setup) seed[setupKey] = setup;
    await page.addInitScript(seed => {
      if (!sessionStorage.getItem("initial-seed")) {
        for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, JSON.stringify(value));
        sessionStorage.setItem("initial-seed", "done");
      }
      Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.copiedText = text; } } });
    }, seed);
    await go("/bending");
    if (!setup) await button(spanish ? /^Cambiar tipo de doblez/ : /^Change bend type/).waitFor();
    await exercise({ page, go, tap, submit, button, body, choose, edit, saved, copy, help, layout, summary, blocked,
      checkFirstView, diagram, pipe });
    assert.deepEqual(errors, []);
    console.log("PASS", title);
  } catch (error) {
    console.error("FAIL", title, error.message, (await body().catch(() => "")).slice(-750), errors);
    throw error;
  } finally {
    await page.close();
  }
}

const scenarios = [];
function check(title, options, exercise) {
  scenarios.push({ title, base: FIELD, ...options, exercise });
}

check("Free remembers the actual shoe across size changes and reload", { base: PROD }, async ({ page, submit, edit, saved, summary }) => {
  await edit("Edit Finished stub height", "24");
  await submit("Bender settings", "1¼″", /^90° deduction/, "1", "2", "Done, use measurement");
  await summary("12");
  await submit("Bender settings", "¾″", "Done");
  await summary("18");
  await page.reload();
  await submit("Bender settings", "1¼″", "Done");
  await summary("12");
  await page.reload();
  await summary("12");
  assert.equal((await saved()).settings.deduction, 12);
});

check("Stub instructions keep the precise deduction", { small: true }, async ({ submit, tap, copy, help, summary, body }) => {
  await submit("Bender settings", /^90° deduction/, "6", "Choose fraction", /^Custom fraction/,
    "1", "Custom fraction denominator", "3", "2", "Use custom fraction", "Done, use measurement");
  await summary("4");
  await tap(guide, "2. Deduct");
  for (const text of [await copy(), await help(), await body()]) {
    assert.match(text, /6(?: 1\/32|\.03125)″/);
    assert.doesNotMatch(text, /6 1\/16″/);
  }
});

check("Bending matches the Workpad number row and saves corrected mixed inches", { base: PROD, small: true },
  async ({ page, button, tap, submit, saved, summary }) => {
    await tap("Edit Finished stub height", "Clear measurement", "1", "2");
    const dialog = page.getByRole("dialog");
    const [clear, erase, seven, one, two, three, zero, point, fraction, done] = await Promise.all(
      ["Clear measurement", "Backspace", "7", "1", "2", "3", "0", "Decimal point", "Choose fraction", "Done, use measurement"]
        .map(name => button(name).boundingBox()));
    assert.ok(clear.y < seven.y && erase.y < seven.y && clear.x < erase.x, "Clear and backspace above digits");
    assert.ok(one.y < zero.y && zero.y < done.y && zero.x < point.x && point.x < fraction.x, "Bottom row order");
    for (const [key, above] of [[zero, one], [point, two], [fraction, three]]) {
      assert.ok(Math.abs(key.x - above.x) < 1 && Math.abs(key.y - zero.y) < 1, "Aligned number keys");
      assert.ok(key.width >= 48 && key.height >= 48, "Full-size touch target");
    }
    assert.match(await button("Choose fraction").innerText(), /½/);
    await tap("Choose fraction", "1/2 inch");
    await dialog.getByText("12 1/2″", { exact: true }).waitFor();
    await tap("Backspace");
    await dialog.getByText("12″", { exact: true }).waitFor();
    await submit("Choose fraction", "3/8 inch", "Done, use measurement");
    await summary("6 3/8");
    assert.equal((await saved()).drafts.stub.height, "12 3/8");
  });

check("Excess digits cannot silently change a custom fraction", { small: true }, async ({ page, button, tap, submit, saved }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await tap("Edit Finished stub height", "Choose fraction", /^Custom fraction/);
  const useFraction = await button("Use custom fraction").boundingBox();
  assert.ok(useFraction.y + useFraction.height <= page.viewportSize().height, "Confirm without scrolling on short phones");
  await tap("1", "Custom fraction denominator", "1", "0", "2", "4");
  await page.getByRole("alert").waitFor();
  assert.match(await page.getByRole("alert").innerText(), /3 digits/);
  assert.ok(await button("Use custom fraction").isDisabled());
  await tap("Backspace");
  assert.ok(await button("Use custom fraction").isEnabled());
  await submit("Cancel");
  assert.equal(await saved(), null);
});

check("Numeric keypad distinguishes a blank from zero and blocks a thirteenth character", { base: PROD },
  async ({ page, tap, button, submit, summary }) => {
    const dialog = page.getByRole("dialog");
    await tap("Edit Finished stub height", "Clear measurement");
    await dialog.getByText("—", { exact: true }).waitFor();
    await tap("0");
    await dialog.getByText("0″", { exact: true }).waitFor();
    await tap("Clear measurement", "1", "0", "Decimal point", ..."0000000001");
    assert.match(await dialog.getByRole("alert").innerText(), /12 characters/);
    assert.ok(await button("Done, use measurement").isDisabled());
    assert.ok(await button("Choose fraction").isDisabled());
    await submit("Backspace", "Done, use measurement");
    await summary("4");
  });

check("Free Offset keeps both marks and spacing visible on a short phone", { base: PROD, small: true },
  async ({ page, choose, edit, button, body, checkFirstView, summary, tap, submit, saved }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await choose("Offset");
    await edit("Edit Offset height", "4");
    await summary("8");
    assert.doesNotMatch(await body(), /MARKS FROM TIP/);
    await edit(/^Add First mark/, "4");
    await page.reload();
    const first = button(/^Edit First mark/);
    await first.waitFor();
    await checkFirstView("Offset");
    await summary("8");
    assert.match(await first.innerText(), /Mark 1\s+4″/);
    const a = await first.boundingBox();
    const b = await page.getByText("12″", { exact: true }).first().boundingBox();
    assert.ok(a.width >= 48 && a.height >= 48 && a.y > 0 && a.y + a.height <= 568);
    assert.ok(b.x > a.x && b.y >= a.y && b.y + b.height <= a.y + a.height, "Mark 2 alongside Mark 1");
    assert.equal(await page.getByText("MARKS FROM TIP", { exact: true }).count(), 1);
    await tap(/^Edit First mark/, "Choose fraction", "1/2 inch");
    await submit("Done, use measurement");
    assert.match(await body(), /Mark 2\s+12 1\/2″/);
    await summary("8");
    await edit(/^Edit First mark/, "");
    assert.equal((await saved()).drafts.offset.location, "");
    assert.doesNotMatch(await body(), /MARKS FROM TIP|12 1\/2″/);
    await summary("8");
  });

check("Free 45° half increment agrees on screen, guide, Help and Copy", { base: PROD }, async ({ choose, edit, submit, tap, layout }) => {
  await choose("Offset");
  await edit(/^Add First mark/, "20");
  await submit("Bender settings", "1/8″", "Done");
  await edit("Edit Offset height", "5.3125");
  await tap("45°");
  await layout("7 1/2", ["20", "27 1/2"], /second mark 7 1\/2″ from the first/);
});

check("Free switching to geometry updates the tape, instructions and saved precision", { base: PROD },
  async ({ page, choose, edit, submit, tap, summary, copy, body, layout }) => {
    await choose("Offset");
    await edit("Edit Offset height", "10");
    await edit(/^Add First mark/, "20");
    await tap("45°");
    await summary("14");
    assert.match(await body(), /Field method · 1\/16″/);
    await submit("Bender settings", "Ideal geometry · advanced", "1/32″", "Done");
    await page.reload();
    await layout("14 5/32", ["20", "34 5/32"], /second mark 14 5\/32″ from the first/);
    for (const text of [await body(), await copy()]) assert.match(text, /Ideal geometry · 1\/32″/);
  });

check("Zero gaps and positive marks rounded to zero stay hidden until corrected", { base: PROD, small: true },
  async ({ choose, edit, blocked, summary, copy, page }) => {
    await choose("Offset");
    await edit("Edit Offset height", "0.01");
    await blocked();
    await edit("Edit Offset height", "6");
    await edit(/^Add First mark/, "0.01");
    await blocked();
    await edit(/^Edit First mark/, "20");
    await page.reload();
    await summary("12");
    assert.match(await copy(), /Mark 2: 32″/);
    await edit(/^Edit First mark/, "");
    await summary("12");
    assert.doesNotMatch(await copy(), /Mark 2: 32″/);
  });

const damaged = { bend: "stub", settings: { size: 3, precision: 16, method: "field" }, drafts: { stub: { height: "24" } } };
check("Missing deduction needs a confirmed repair, retaining the original draft", { base: PROD, setup: damaged },
  async ({ page, tap, button, saved, submit, summary }) => {
    await page.getByRole("alert").waitFor();
    assert.equal(await button("Copy result").count(), 0);
    await tap("Confirm bender deduction");
    await page.getByRole("dialog").getByText("—", { exact: true }).waitFor();
    await submit("Cancel");
    assert.deepEqual(await saved(), damaged);
    await page.reload();
    await tap("Confirm bender deduction", "4", "9", "Done, use measurement");
    await page.getByRole("dialog").getByRole("alert").waitFor();
    assert.deepEqual(await saved(), damaged);
    await submit("Clear measurement", "1", "2", "Done, use measurement");
    await summary("12");
    assert.deepEqual(await saved(), { ...damaged, settings: { ...damaged.settings, deduction: 12 } });
    await page.reload();
    await summary("12");
  });

const invalidDraft = { ...damaged, drafts: { stub: { height: "unknown" } } };
check("An unreadable draft remains intact and cannot be repaired by guessing a deduction", { base: PROD, setup: invalidDraft },
  async ({ page, tap, button, saved }) => {
    await tap("Retry loading");
    await page.getByRole("alert").waitFor();
    assert.equal(await button("Confirm bender deduction").count(), 0);
    assert.equal(await button("Copy result").count(), 0);
    assert.deepEqual(await saved(), invalidDraft);
  });

check("An open repair cannot overwrite a newer saved setup", { base: PROD, setup: damaged },
  async ({ page, tap, submit, saved, summary }) => {
    await tap("Confirm bender deduction", "1", "2");
    const newer = { ...damaged, settings: { ...damaged.settings, deduction: 11 } };
    await page.evaluate(([key, setup]) => localStorage.setItem(key, JSON.stringify(setup)), [setupKey, newer]);
    await tap("Done, use measurement");
    assert.match(await page.getByRole("dialog").getByRole("alert").innerText(), /Retry loading/);
    assert.deepEqual(await saved(), newer);
    await submit("Cancel");
    await tap("Retry loading");
    await summary("13");
  });

for (const base of [FIELD, PROD]) {
  const field = base === FIELD;
  check((field ? "Test Free" : "Production ignoring a test preference") + " cancels all five offers without leaving Stub Check",
    { base, pro: !field }, async ({ page, tap, button, choose, body, diagram }) => {
      await tap(guide, "5. Check");
      const before = await diagram.getAttribute("aria-label");
      assert.match(before, /Check 10″/);
      for (const title of advanced) {
        await choose(title + ", Pro");
        await page.waitForURL(url => url.pathname === "/pro");
        const action = button(field ? "Try Pro - no charge" : "Purchases not available yet");
        await action.waitFor();
        assert.ok(await action.isDisabled());
        await tap("Back to Bending");
        await page.waitForURL(url => url.pathname === "/bending");
        await button(/^Change bend type, currently 90° stub-up/).waitFor();
        assert.equal(await diagram.getAttribute("aria-label"), before);
        assert.match(await body(), /5 of 5/);
      }
    });
}

for (const [plan, target] of [["Monthly", "Rolling offset"], ["Annual", "4-point saddle"]]) {
  check(plan + " simulated upgrade returns to the specific locked bend", { small: true },
    async ({ page, choose, button, tap, saved, edit }) => {
      await choose("Offset");
      await edit("Edit Offset height", "7");
      await choose(target + ", Pro");
      await page.getByRole("radio", { name: new RegExp("^" + plan + ",") }).tap();
      await tap("Try Pro - no charge");
      const selected = button(new RegExp("^Change bend type, currently " + target));
      await selected.waitFor();
      assert.equal((await saved()).drafts.offset.height, "7");
      await page.reload();
      await selected.waitFor();
    });
}

check("Saved Rolling survives offline editing, downgrade and recovery", { pro: true },
  async ({ page, go, choose, button, tap, edit, saved, body, summary }) => {
    await choose("Rolling offset, Pro");
    await page.context().setOffline(true);
    await edit("Edit Rise", "9");
    await edit("Edit Sideways travel", "12");
    await summary("30");
    assert.match(await body(), /True offset 15″ · Roll 53\.1°/);
    const draft = (await saved()).drafts.rolling;
    await page.context().setOffline(false);
    for (const mode of ["free", "pro"]) {
      await go("/settings");
      await tap(mode === "pro" ? /^Test Pro/ : /^Test Free/);
      await page.waitForFunction(([key, mode]) => JSON.parse(localStorage.getItem(key)).mode === mode, [modeKey, mode]);
      await go("/bending");
      await button(mode === "pro" ? /^Change bend type, currently Rolling/ : /^Change bend type, currently 90°/).waitFor();
      assert.deepEqual((await saved()).drafts.rolling, draft);
    }
    await summary("30");
  });

check("Pro rolling keeps sub-increment travel and returns to the original view", { pro: true, small: true },
  async ({ page, choose, edit, copy, help, tap, diagram, pipe }) => {
    await choose("Rolling offset, Pro");
    await edit("Edit Sideways travel", "0.02");
    for (const text of [await copy(), await help()]) {
      assert.match(text, /0\.2° from vertical/);
      assert.doesNotMatch(text, /end.view inset/i);
    }
    await page.getByRole("tab", { name: "Finished" }).tap();
    await diagram.getByText("Rise 6″ · Sideways 0.02″", { exact: true }).waitFor();
    const target = await pipe();
    assert.ok(target.length);
    await tap(guide, "6. Bend 2");
    await diagram.getByText(/View rotated 180°/).waitFor();
    assert.notDeepEqual(await pipe(), target);
    await tap("7. Check");
    await diagram.getByText(/Original view/).waitFor();
    await diagram.getByText("Rise 6″ · Sideways 0.02″", { exact: true }).waitFor();
    assert.deepEqual(await pipe(), target);
  });

check("Pro four-point saddle uses one tape plan and rotates before bends 2 and 4", { pro: true },
  async ({ choose, tap, edit, layout, body, submit }) => {
    await choose("4-point saddle, Pro");
    await tap("45°");
    await edit(/^Add First mark/, "20");
    await layout("8 3/8", ["20", "28 3/8", "40 3/8", "48 3/4"], /Marks 1–2: 8 3\/8″.*12″.*Marks 3–4: 8 3\/8″/);
    assert.match(await body(), /Rounding adds up/);
    for (const step of ["4. Bend 2", "6. Bend 4"]) {
      await tap(step);
      assert.match(await body(), /Rotate .*180°.*bend 45°/i);
    }
    await submit("Bender settings", "1/8″", "Done");
    await edit("Edit Obstacle height", "5.0625");
    await edit("Edit Between inner marks", "6.0625");
    await edit(/^Edit First mark/, "20.0625");
    await layout("7 1/8", ["20 1/8", "27 1/4", "33 3/8", "40 1/2"], /Marks 1–2: 7 1\/8″.*6 1\/8″.*Marks 3–4: 7 1\/8″/);
  });

check("Pro Box keeps the warning, rounded marks and original entry on a short Spanish screen",
  { pro: true, small: true, spanish: true }, async ({ page, choose, button, tap, submit, checkFirstView, body }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await choose("Desplazamiento para caja, Pro");
    await submit(/^Agregar primera marca/i, "4", "Punto decimal", "1", "Listo, usar medida");
    const first = button(/^Editar primera marca/i);
    await first.waitFor();
    await checkFirstView("Box");
    assert.match(await body(), /Ingresaste 4\.1″/);
    assert.match(await first.innerText(), /Marca 1\s+≈ 4 1\/8″/);
    assert.match(await body(), /Marca 2\s+≈ 7 1\/8″/);
    const warning = await page.getByText("Verifica espacio para la dobladora", { exact: true }).boundingBox();
    assert.ok(warning.y > 0 && warning.y + warning.height <= 568);
    await tap(/^Editar primera marca/i);
    await page.getByRole("dialog").getByText("4.1″", { exact: true }).waitFor();
  });

check("Pro fixed bridge and box warnings only propose useful changes", { pro: true },
  async ({ choose, tap, button, edit, body, summary }) => {
    await choose("4-point saddle, Pro");
    await edit("Edit Between inner marks", "0.5");
    assert.match(await body(), /inner marks are 1\/2″ apart/i);
    assert.equal(await button(/^Try \d/).count(), 0);
    await choose("Box offset, Pro");
    await tap("45°");
    assert.match(await body(), /Likely too tight/);
    await tap(/^Try 10°/);
    await summary("3");
    assert.match(await body(), /Check room for the bender/);
  });

check("Pro three-point reference marks, alternate center and near-tip guard", { pro: true },
  async ({ choose, tap, edit, body, blocked, copy, help }) => {
    await choose("3-point saddle, Pro");
    await edit(/^Add Obstacle center/, "20");
    for (const [angle, marks] of [[45, ["15 3/8″", "20 3/8″", "25 3/8″"]], [60, ["16 1/2″", "20 1/2″", "24 1/2″"]]]) {
      await tap(angle + "°");
      const badges = await body();
      for (const mark of marks) assert.ok(badges.includes(mark), "Missing " + mark);
      for (const text of [await copy(), await help()]) {
        assert.ok(text.includes("Near return: " + marks[0] + " · Arrow · " + angle / 2 + "°"));
        assert.ok(text.includes("Center · bend first: " + marks[1] + " · " + angle + "° center notch · " + angle + "°"));
        assert.ok(text.includes("Far return: " + marks[2] + " · Arrow · " + angle / 2 + "°"));
      }
    }
    await tap("45°");
    await edit("Edit Obstacle height", "4.75");
    await edit(/^Edit Obstacle center/, "11");
    await blocked();
  });

check("Pro back-to-back guided drawing matches Finished and screens outside span", { pro: true, small: true },
  async ({ choose, page, tap, edit, body, diagram, pipe }) => {
    await choose("Back-to-back 90s, Pro");
    await page.getByRole("tab", { name: "Finished" }).tap();
    await diagram.getByText("90° · Star", { exact: true }).waitFor();
    const target = await pipe();
    assert.ok(target.length);
    await tap(guide);
    await diagram.getByText(/★ Star mark/).waitFor();
    assert.notDeepEqual(await pipe(), target);
    for (const step of ["4. Bend", "5. Check"]) {
      await tap(step);
      await diagram.getByText("90° · Star", { exact: true }).waitFor();
      assert.deepEqual(await pipe(), target);
    }
    await edit(/^Edit Outside/, "10.5");
    assert.match(await body(), /Tight back-to-back bends/);
  });

check("Spanish first view, Help and Copy for all seven modes on a small phone", { pro: true, small: true, spanish: true },
  async ({ choose, copy, help, page, button, checkFirstView }) => {
    const modes = ["Doblez de 90°", "Desplazamiento", "Desplazamiento compuesto, Pro", "Silleta de 3 puntos, Pro",
      "Silleta de 4 puntos, Pro", "Dos 90° enfrentados, Pro", "Desplazamiento para caja, Pro"];
    for (const mode of modes) {
      await choose(mode);
      // A fresh visit starts at the top, before Playwright scrolls controls into view.
      await page.reload();
      const active = await button(/^Cambiar tipo de doblez/).getAttribute("aria-label");
      assert.ok(active.endsWith(mode.replace(/, Pro$/, "")), mode + " after reload");
      await checkFirstView(mode);
      const clipboard = await copy();
      const instructions = (await help()).split("\n").filter(line => /^\d+\. /.test(line));
      assert.ok(instructions.length >= 4, mode + " numbered steps");
      for (const step of instructions) {
        assert.doesNotMatch(step, /\b(the|bend|from|marks|place|make|measure|sideways|rotate)\b/i);
        assert.ok(clipboard.includes(step.replace(/^\d+\. /, "")), "Missing Spanish instruction " + step);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    }
  });

(async () => {
  const channel = process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : "chromium");
  const browser = await chromium.launch({ headless: true, ...(channel === "chromium" ? {} : { channel }) });
  let failed = 0;
  try {
    for (let i = 0; i < scenarios.length; i += 3) {
      const results = await Promise.allSettled(scenarios.slice(i, i + 3).map(s => run(browser, s)));
      failed += results.filter(r => r.status === "rejected").length;
    }
  } finally {
    await browser.close();
  }
  console.log((scenarios.length - failed) + "/" + scenarios.length + " Bending scenarios passed");
  if (failed) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
