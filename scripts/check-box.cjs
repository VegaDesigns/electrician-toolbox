// Local field export, disposable Pro sessions only. The shared access suite covers both profile gates.
"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const base = new URL(process.env.FIELDTEST_URL || "http://127.0.0.1:8875");
assert.ok(base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname));

async function check(browser, language, scenario) {
  const es = language === "es";
  const t = (en, sp) => es ? sp : en;
  const context = await browser.newContext({
    viewport: es ? { width: 320, height: 667 } : { width: 390, height: 844 },
    locale: language + "-US", hasTouch: true, isMobile: true, reducedMotion: "reduce",
    storageState: { cookies: [], origins: [{ origin: base.origin, localStorage: [
      { name: "wiriq:field-test-access:v1", value: JSON.stringify({ version: 1, mode: "pro" }) },
      { name: "electrician-toolbox:appearance:v1", value: JSON.stringify({
        version: 1, language, mode: t("dark", "light"), themeId: "signature",
      }) },
    ] }] },
  });
  const p = await context.newPage();
  const errors = [];
  p.setDefaultTimeout(10000);
  p.on("pageerror", err => errors.push(err.message));
  const button = name => p.getByRole("button", { name, exact: typeof name === "string" });
  const tap = async (...names) => { for (const name of names) await button(name).tap(); };
  const text = value => p.getByText(value, { exact: true }).first().waitFor();
  const dialog = p.getByRole("dialog");
  const select = async (control, choice, row = 0) => {
    await button(control).nth(row).tap();
    await dialog.waitFor();
    assert.ok(await dialog.getAttribute("aria-label"), "Give each sheet a name");
    assert.equal(await dialog.getByRole("button", { pressed: true }).count(), 1);
    await dialog.getByRole("button", { name: choice, exact: typeof choice === "string" }).tap();
    await dialog.waitFor({ state: "hidden" });
  };
  const tab = async name => {
    const target = p.getByRole("tab", { name, exact: true });
    await target.tap();
    await p.getByRole("tab", { name, exact: true, selected: true }).waitFor();
  };
  try {
    assert.ok((await p.goto(new URL("/box-fill", base).href)).ok());
    await button(t("Common box", "Caja común")).waitFor();
    await p.evaluate(() => document.fonts.ready);
    await context.setOffline(true);
    await scenario({ p, button, t, tap, text, select, tab });
    assert.deepEqual(errors, []);
    console.log("PASS", language, scenario.name);
  } catch (error) {
    console.error("FAIL", language, scenario.name, errors, (await p.locator("body").innerText()).slice(0, 450));
    throw error;
  } finally {
    await context.close();
  }
}

async function stampAndClamp({ p, button, t, tap, text, select }) {
  await tap(t("Use stamped volume", "Volumen marcado"));
  const stamp = p.getByRole("textbox");
  const fits = t("FITS", "CABE");
  const over = t("TOO FULL", "NO CABE");
  await stamp.fill("30,3");
  await text(fits);
  for (const invalid of ["6.749", "30.", "2,3.4", "-4", "9".repeat(400)]) {
    await stamp.fill(invalid);
    await text(t("CHECK VOLUME", "REVISA EL VOLUMEN"));
    assert.equal(await p.getByText(fits, { exact: true }).count(), 0);
    assert.ok(!(await p.locator("body").innerText()).includes("Infinity"));
  }
  await stamp.fill("6,75");
  await text(fits);
  await stamp.fill("6,74");
  await text(over);
  await text(t("0.01 in³ short", "Faltan 0.01 in³"));
  await stamp.fill("12.5");
  await select(t(/^Wire size /, /^Calibre /), "#14");
  assert.ok(await button(t("Remove one device", "Quitar un dispositivo")).isDisabled());
  await tap(t("Add one device", "Agregar un dispositivo"));
  const clamp = p.getByRole("switch");
  assert.equal(await clamp.getAttribute("aria-checked"), "false");
  await clamp.tap();
  assert.equal(await clamp.getAttribute("aria-checked"), "true");
  await text(over);
  await text("12.75");
  await text(t("0.25 in³ short", "Faltan 0.25 in³"));
  await tap(t(/See what counts/, /Ver qué se cuenta/));
  await text("2.25 in³");
  await tap(t("Remove one device", "Quitar un dispositivo"));
  await text(fits);
  await text("2.0 in³");
}

async function commonBoxAndRing({ p, button, t, tap, text, select }) {
  const common = t("Common box", "Caja común");
  const ring = t(/^Box add-on /, /^Accesorio de caja /);
  const mud = t(/^Mud ring/, /^Anillo de realce/);
  const field = p.getByRole("textbox");
  const increase = t(/^Increase /, /^Aumentar /);
  const over = t("TOO FULL", "NO CABE");
  await select(ring, mud);
  await field.fill("3.75");
  await tap(common);
  await select(ring, mud);
  assert.equal(await field.inputValue(), "3.75");
  await field.fill("1,222");
  await text(t("CHECK VOLUME", "REVISA EL VOLUMEN"));
  await select(ring, t(/^Extension ring/, /^Anillo de extensión/));
  assert.equal(await field.inputValue(), "");
  await field.fill("3.75");
  await select(t(/^Box shape /, /^Forma de caja /), t(/^Device box/, /^Para dispositivo/));
  assert.equal(await field.count(), 0, "An unrelated ring does not carry over");
  await tap(increase, increase);
  await text(over);
  await text("10.5 in³");
  assert.equal(await p.getByText(/Octagon/).count(), 0, "Do not recommend a different box family");
  await tap(t("Use stamped volume", "Volumen marcado"));
  await field.fill("42");
  await text(t("FITS", "CABE"));
  await tap(common);
  await text(over);
  await text("10.5 in³");
  assert.equal(await button(common).getAttribute("aria-pressed"), "true");
  await tap(t("Use stamped volume", "Volumen marcado"));
  assert.equal(await field.inputValue(), "42");
}

async function groundsAndUndo({ p, button, t, tap, text, select, tab }) {
  const stamp = t("Use stamped volume", "Volumen marcado");
  const field = p.getByRole("textbox");
  const add = t(/Add another wire/, /Agregar otro conductor/);
  const role = t(/^Count as /, /^Contar como /);
  const ground = t(/Equipment ground/, /Tierra de equipos/);
  const reset = t("Reset box calculation", "Restablecer cálculo de caja");
  const undo = t("Undo reset", "Deshacer reinicio");
  const help = t(/How do I identify/, /Cómo la identifico/);
  const details = t(/See what counts/, /Ver qué se cuenta/);
  await tap(stamp);
  await field.fill("2.81");
  await select(role, ground);
  await tap(add);
  await select(role, ground, 1);
  await text(t("FITS", "CABE"));
  await button(t(/^Increase /, /^Aumentar /)).last().tap();
  await text(t("TOO FULL", "NO CABE"));
  await text(t("0.0025 in³ short", "Faltan 0.0025 in³"));
  const removeLabels = await button(t(/^Remove wire row /, /^Eliminar fila /))
    .evaluateAll(rows => rows.map(r => r.getAttribute("aria-label")));
  assert.equal(new Set(removeLabels).size, 2);
  await tap(help, details, reset);
  await button(undo).waitFor();
  assert.equal(await button(help).getAttribute("aria-expanded"), "false");
  assert.equal(await button(details).getAttribute("aria-expanded"), "false");
  await tap(reset);
  await tab(t("Conduit", "Tubería"));
  await tap("RMC");
  await tab(t("Box", "Caja"));
  await tap(undo);
  assert.equal(await field.inputValue(), "2.81");
  await text(t("0.0025 in³ short", "Faltan 0.0025 in³"));
  await tap(reset, add);
  assert.equal(await button(undo).count(), 0, "Undo cannot overwrite new work");
  await tab(t("Conduit", "Tubería"));
  assert.equal(await button("RMC").getAttribute("aria-pressed"), "true");
}

(async () => {
  const channel = process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined);
  const browser = await chromium.launch({ channel });
  try {
    for (const scenario of [stampAndClamp, commonBoxAndRing, groundsAndUndo]) {
      const results = await Promise.allSettled(["en", "es"].map(lang => check(browser, lang, scenario)));
      for (const result of results) if (result.status === "rejected") {
        console.error(result.reason);
        process.exitCode = 1;
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
