// Run after npm run preview:local. Simulated Pro is confined to disposable field-test contexts.
"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const field = new URL(process.env.FIELDTEST_URL || "http://127.0.0.1:8875");
assert.ok(field.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(field.hostname),
  "Use the local WirIQ field-test preview only");

async function check(browser, language, scenario) {
  const es = language === "es";
  const t = (en, sp) => es ? sp : en;
  const context = await browser.newContext({
    viewport: es ? { width: 320, height: 667 } : { width: 390, height: 844 },
    hasTouch: true, isMobile: true, reducedMotion: "reduce", locale: language + "-US",
    storageState: { cookies: [], origins: [{ origin: field.origin, localStorage: [
      { name: "electrician-toolbox:appearance:v1", value: JSON.stringify({
        version: 1, themeId: "signature", mode: t("dark", "light"), language,
      }) },
      { name: "wiriq:field-test-access:v1", value: JSON.stringify({ version: 1, mode: "pro" }) },
    ] }] },
  });
  const p = await context.newPage();
  const errors = [];
  p.setDefaultTimeout(8000);
  p.on("pageerror", error => errors.push(error.message));
  const btn = name => p.getByRole("button", { name, exact: typeof name === "string" });
  const tap = async (...names) => { for (const name of names) await btn(name).tap(); };
  const dialog = p.getByRole("dialog");
  const close = async name => {
    await tap(name);
    await dialog.waitFor({ state: "hidden" });
  };
  const edits = btn(t(/^Edit .*current value /, /^Editar .*valor actual /));
  const quantities = async (...expected) => {
    const values = await edits.evaluateAll(rows => rows.map(row =>
      Number(row.getAttribute("aria-label").match(/(?:current value|valor actual) (\d+)/)?.[1])));
    assert.deepEqual(values, expected, "Committed quantities in display order");
  };
  const tab = async box => {
    const name = box ? t("Box", "Caja") : t("Conduit", "Tubería");
    await p.getByRole("tab", { name, exact: true }).tap();
    await p.getByRole("heading", { name: box ? t("Box Fill", "Ocupación de cajas")
      : t("Conduit Fill", "Ocupación de tubería"), exact: true }).waitFor();
  };
  try {
    assert.ok((await p.goto(new URL("/conduit-fill", field).href)).ok());
    await edits.first().waitFor();
    await p.evaluate(() => document.fonts.ready);
    await context.setOffline(true);
    await scenario({ p, t, btn, tap, dialog, close, edits, quantities, tab });
    assert.deepEqual(errors, []);
    console.log("PASS", language, scenario.name);
  } catch (error) {
    console.error("FAIL", language, scenario.name, errors, (await p.locator("body").innerText()).slice(0, 500));
    throw error;
  } finally {
    await context.close();
  }
}

async function quantityEntry({ t, btn, tap, dialog, close, edits, quantities, tab }) {
  const done = t("Done", "Listo");
  const clear = t("Clear quantity", "Borrar cantidad");
  const back = t("Backspace", "Borrar último dígito");
  const cancel = t("Cancel quantity entry", "Cancelar cantidad");
  const overflow = async () => {
    await tap("1", "0", "0", "0");
    assert.ok(await btn(done).isDisabled(), "A fourth digit must block saving the first three");
    await dialog.getByText("1000", { exact: true }).waitFor();
    assert.match(await dialog.getByRole("alert").innerText(), /999/);
  };
  await edits.tap();
  await overflow();
  await tap(back);
  await close(done);
  await quantities(100);
  await edits.tap();
  await tap("0");
  assert.ok(await btn(done).isDisabled());
  await tap(back, back);
  assert.ok(await btn(done).isDisabled());
  await tap("9", "9", "9");
  await close(done);
  await quantities(999);
  assert.ok(await btn(t(/^Increase /, /^Aumentar /)).isDisabled());

  await tap(t(/Add another wire size/, /Agregar otro calibre/));
  await edits.nth(1).tap();
  await overflow();
  await tap("7", "8");
  assert.ok(await btn(done).isDisabled(), "Further digits must not silently re-enable Done");
  await close(cancel);
  await quantities(999, 1);
  await edits.nth(1).tap();
  assert.ok(await btn(done).isEnabled(), "Cancel must discard the invalid draft");
  await tap("4", "2");
  await close(done);
  await quantities(999, 42);

  await tab(true);
  await edits.tap();
  await overflow();
  await tap(clear);
  assert.ok(await btn(done).isDisabled());
  await tap("1");
  await close(done);
  await quantities(1);
  await tab(false);
  await quantities(999, 42);
}

async function resultAndLabels({ p, t, btn, tap, dialog, close, edits }) {
  const text = value => p.getByText(value, { exact: true }).waitFor();
  const gauge = btn(t(/^Wire size /, /^Calibre /));
  const change = async (index, count) => {
    await edits.nth(index).tap();
    assert.ok(await dialog.getAttribute("aria-label"));
    assert.equal(await btn(t("Cancel quantity entry", "Cancelar cantidad")).count(), 1);
    await tap(...String(count));
    await close(t("Done", "Listo"));
  };
  const selected = p.getByRole("tab", { selected: true });
  assert.equal(await selected.innerText(), t("Conduit", "Tubería"));
  assert.equal(await btn("EMT").getAttribute("aria-pressed"), "true");
  assert.equal(await btn("3/4″").getAttribute("aria-pressed"), "true");
  const other = t("Other trade sizes", "Otros tamaños comerciales");
  await tap(other);
  assert.equal(await btn(other).getAttribute("aria-expanded"), "true");
  await tap(other);
  assert.equal(await btn(other).getAttribute("aria-expanded"), "false");
  await gauge.tap();
  assert.equal(await dialog.getAttribute("aria-label"), t("Choose wire size", "Elige el calibre"));
  assert.equal(await btn("#12").getAttribute("aria-pressed"), "true");
  await close("#14");
  await change(0, 1);
  await text("1 conductor");
  await change(0, 21);
  await text(t("FITS", "CABE"));
  const add = t(/Add another wire size/, /Agregar otro calibre/);
  await tap(add);
  await text(t("CHECK TABLE", "VER TABLA"));
  await text(t("0.0004 in² over the rounded limit", "Excede el límite redondeado en 0.0004 pulg²"));
  const remove = btn(t(/^Remove wire row /, /^Eliminar fila /));
  const labels = await remove.evaluateAll(items => items.map(el => el.getAttribute("aria-label")));
  assert.equal(new Set(labels).size, 2);
  await remove.last().tap();
  await change(0, 22);
  await text(t("CHECK TABLE", "VER TABLA"));
  await change(0, 23);
  await text(t("TOO FULL", "NO CABE"));

  await tap("1/2″");
  await change(0, 2);
  await gauge.tap();
  await close("#10");
  await tap(add);
  await gauge.last().tap();
  await close("#12");
  await change(1, 6);
  await text(t("At rounded limit", "En el límite redondeado"));
  await text("40.1%");
  await text(t("FITS", "CABE"));
}

async function resetAndUndo({ p, t, btn, tap, close, quantities, tab }) {
  const reset = t("Reset conduit calculation", "Restablecer cálculo de tubería");
  const undo = t("Undo reset", "Deshacer reinicio");
  const add = t(/Add another wire size/, /Agregar otro calibre/);
  const increase = t(/^Increase /, /^Aumentar /);
  await tab(true);
  await tap(increase);
  await tab(false);
  await tap("RMC", "1″", increase, add);
  await btn(t(/^Wire size /, /^Calibre /)).nth(1).tap();
  await close("#10");
  await btn(/^Other|^Otro/).first().tap();
  await btn(/^Other|^Otro/).last().tap();
  await btn("IMC").waitFor();
  await btn("4″").waitFor();
  await tap(add, add, add, add);
  await quantities(4, 1, 1, 1, 1, 1);

  // Measure before touching another control. Playwright auto-scroll could hide a reset bug.
  const atTop = () => btn("EMT").evaluate(el => {
    for (let node = el.parentElement; node; node = node.parentElement) {
      if (node.scrollTop > 0) return false;
    }
    return true;
  });
  assert.equal(await atTop(), false, "Start reset with the controls scrolled off screen");
  await tap(reset);
  await btn(undo).waitFor();
  assert.ok(await atTop(), "Reset should return to the top of the calculation");
  assert.equal(await btn("IMC").count(), 0);
  assert.equal(await btn("4″").count(), 0);
  await quantities(3);
  await p.getByText("3/4″ EMT", { exact: true }).waitFor();
  if (await btn(reset).isEnabled()) await tap(reset);
  await tab(true);
  await quantities(4);
  await tab(false);
  await tap(t("Return to toolbox home", "Volver al inicio"));
  const allTools = t("All tools", "Todas las herramientas");
  await btn(t(/^(All tools|Fill Guide)/, /^(Todas las herramientas|Guía de llenado)/)).first().waitFor();
  if (await btn(allTools).isVisible()) await tap(allTools);
  await tap(t(/^Fill Guide/, /^Guía de llenado/));
  await tap(undo);
  await quantities(4, 1, 1, 1, 1, 1);
  await p.getByText("1″ RMC", { exact: true }).waitFor();
  assert.equal(await btn(t(/^Wire size #10/, /^Calibre #10/)).count(), 5);
  assert.equal(await btn(undo).count(), 0);

  await tap(reset, increase);
  await quantities(4);
  assert.equal(await btn(undo).count(), 0, "Undo must not overwrite new edits");
  await tab(true);
  await tap(t("Reset box calculation", "Restablecer cálculo de caja"));
  await quantities(3);
  await tab(false);
  await quantities(4);
}

(async () => {
  const channel = process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined);
  const browser = await chromium.launch({ channel });
  try {
    const results = await Promise.allSettled(["en", "es"].flatMap(language =>
      [quantityEntry, resetAndUndo, resultAndLabels].map(scenario => check(browser, language, scenario))));
    for (const result of results) {
      if (result.status === "rejected") {
        console.error(result.reason);
        process.exitCode = 1;
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
