// Start npm run preview:local first. Runs against isolated web profiles and a private clipboard.
"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const field = new URL(process.env.FIELDTEST_URL || "http://127.0.0.1:8875");
const production = new URL(process.env.PRODUCTION_URL || "http://127.0.0.1:8876");
for (const url of [field, production]) {
  assert.ok(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname),
    "Use only the local WirIQ preview exports");
}
assert.notEqual(field.origin, production.origin, "Use separate test and production exports");

const panelKey = "electrician-toolbox:panel-colors:v1";
const modeKey = "wiriq:field-test-access:v1";
const themeKey = "electrician-toolbox:appearance:v1";
const high = "480Y/277V";
const split = "120/240V";
let passed = 0;

async function exercise(browser, base, spanish, savedPresets) {
  const simulation = base === field;
  const t = (en, es) => spanish ? es : en;
  const language = t("en", "es");
  const profile = (simulation ? "field " : "production ") + language;
  const context = await browser.newContext({
    viewport: spanish ? { width: 320, height: 667 } : { width: 390, height: 844 },
    locale: t("en-US", "es-US"), colorScheme: t("dark", "light"), reducedMotion: "reduce",
    isMobile: true, hasTouch: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8500);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  const pass = title => {
    assert.deepEqual(errors, []);
    console.log("PASS", profile, title);
    passed++;
  };
  const go = async route => {
    const response = await page.goto(new URL(route, base).href);
    assert.ok(response?.ok(), "Failed to serve " + route);
  };
  const button = name => page.getByRole("button", { name, exact: typeof name === "string" });
  // React Native Web keeps a closing sheet in the DOM through its exit animation.
  const waitForSheetsToClose = () => page.waitForFunction(() => !document.querySelector('[aria-modal="true"]'));
  const tap = async (...labels) => {
    for (const label of labels) {
      if (label === quick || label === advanced) await waitForSheetsToClose();
      await button(label).tap();
    }
  };
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), panelKey);
  const home = t("Panel Colors", "Colores del tablero");
  const quick = t(/^Panel colors:/, /^Colores del tablero:/);
  const advanced = t("Advanced panel settings", "Configuración avanzada del tablero");
  const add = t(/^Save a job preset/, /^Guardar ajuste del trabajo/);
  const manage = t("MANAGE", "GESTIONAR");
  const save = t("Save changes", "Guardar cambios");
  const create = t("Save and use preset", "Guardar y usar ajuste");
  const remove = t("Delete", "Eliminar");
  const done = t("Done", "Listo");
  const undo = t(/^Undo\b/, /^Deshacer\b/);
  const enter = t("Enter circuit number", "Confirmar número de circuito");
  const clear = t("Clear", "Borrar");
  const erase = t("Backspace", "Borrar último dígito");
  const copy = t("Copy circuit result", "Copiar resultado del circuito");
  const copied = t("Copied", "Copiado");
  const blue = t("Blue", "Azul");
  const yellow = t("Yellow", "Amarillo");
  const circuit = t("Circuit ", "Circuito ");
  const nameField = page.getByRole("textbox", { name: t("JOB / PRESET NAME", "NOMBRE DEL TRABAJO / AJUSTE") });
  const idField = page.getByRole("textbox", { name: t(/^PANEL ID/, /^ID DEL TABLERO/) });
  const live = page.locator('[aria-live="polite"][aria-label]').filter({ hasText: /Phase|Fase|Leg|Línea/ });
  const ready = async () => {
    await waitForSheetsToClose();
    await button(quick).waitFor();
  };
  const checkAnswer = async (n, phase, color) => {
    await live.filter({ hasText: color.toUpperCase() }).waitFor();
    assert.equal(await live.getAttribute("aria-label"), [circuit + n, phase, color].join(", "));
  };
  const checkFive = color => checkAnswer(5, t("Phase C", "Fase C"), color);
  const jobButton = (action, id) => new RegExp("^" + action + " .*" + id + "\\b");
  const editPanel = id => jobButton(t("Edit", "Editar"), id);
  const deletePanel = id => jobButton(remove, id);
  const pickerOption = id => page.getByRole("dialog").getByRole("button", { name: new RegExp("Tower.*" + id) });
  const offer = async from => {
    await tap(from, add);
    await page.waitForURL(url => url.pathname === "/pro");
    const action = button(simulation ? t("Try Pro - no charge", "Probar Pro - sin cobro")
      : t("Purchases not available yet", "Compras aún no disponibles"));
    await action.waitFor();
    await page.getByRole("radio", { name: t(/^Annual,/, /^Anual,/) }).tap();
    assert.equal(await action.isEnabled(), simulation);
    return action;
  };
  const waitMode = value => page.waitForFunction(([key, mode]) =>
    JSON.parse(localStorage.getItem(key) || "{}").mode === mode, [modeKey, value]);

  async function testKeypad() {
    assert.ok(await button(enter).isDisabled());
    await tap("9", "9", "9", "9", enter);
    await checkAnswer(9999, t("Phase B", "Fase B"), t("Red", "Rojo"));
    assert.equal(await button(/^Circuito? \d{5,},/).count(), 0, "Nearby exceeded the keypad limit");
    await tap(/^Circuito? 9998,/);
    await checkAnswer(9998, t("Phase A", "Fase A"), t("Black", "Negro"));
    await tap(t("Back to circuit 9999", "Volver al circuito 9999"));
    await checkAnswer(9999, t("Phase B", "Fase B"), t("Red", "Rojo"));
    await tap("0");
    assert.equal(await live.count(), 0, "Zero after submission left a stale result");
    await tap(clear, "1", "0", "0", "0", "1");
    assert.ok(await button(enter).isDisabled(), "A fifth digit must not submit a shorter number");
    assert.equal(await button(copy).count(), 0);
    await page.getByRole("alert").filter({ hasText: /9[,\s.]?999/ }).waitFor();
    await tap(erase, enter);
    await checkAnswer(1000, t("Phase B", "Fase B"), t("Red", "Rojo"));
    pass("Upper bound, zero after entry and overflow recovery");
  }

  async function testClipboard() {
    await tap("5", enter);
    await checkFive(blue);
    await page.evaluate(() => { window.testClipboard.mode = "denied"; });
    await tap(copy);
    const retry = button(t("Retry copying circuit result", "Reintentar copiar resultado del circuito"));
    await retry.waitFor();
    assert.equal(await page.evaluate(() => window.testClipboard.value), null);
    await page.evaluate(() => { window.testClipboard.mode = "ok"; });
    await retry.tap();
    await page.getByText(copied, { exact: true }).waitFor();
    const text = await page.evaluate(() => window.testClipboard.value);
    assert.ok(text.includes(circuit + "5") && text.endsWith(blue), text);
    pass("Failed clipboard write offers Retry and succeeds on the next attempt");

    // The legacy API can reject the request by returning false without throwing.
    // A LAN phone preview may lack navigator.clipboard even when loopback has it.
    await page.evaluate(() => {
      window.testClipboard.mode = "legacy-denied";
      window.testClipboard.value = null;
    });
    await tap(copy);
    await retry.waitFor();
    assert.equal(await page.evaluate(() => window.testClipboard.value), null);
    assert.equal(await page.getByText(copied, { exact: true }).count(), 0);
    await page.evaluate(() => { window.testClipboard.mode = "legacy-ok"; });
    await retry.tap();
    await page.getByText(copied, { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.testClipboard.value), text);
    assert.equal(await page.locator("textarea").count(), 0, "Temporary copy field was not removed");
    pass("Legacy clipboard false return rejects the copy, retry copies the same text");

    await page.evaluate(() => {
      window.testClipboard.mode = "delayed";
      window.testClipboard.value = null;
    });
    await tap(copy);
    await page.waitForFunction(() => !!window.testClipboard.release);
    await tap("3", enter);
    await checkAnswer(3, t("Phase B", "Fase B"), t("Red", "Rojo"));
    await page.evaluate(async () => {
      window.testClipboard.release();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    assert.equal(await page.evaluate(() => window.testClipboard.value), text);
    assert.equal(await page.getByText(copied, { exact: true }).count(), 0, "Stale success on another result");
    await page.evaluate(() => { window.testClipboard.mode = "ok"; });
    pass("Late copy of circuit 5 cannot report success on circuit 3");
  }

  async function createPresets() {
    assert.ok(simulation);
    const action = await offer(spanish ? advanced : quick);
    await action.tap();
    await waitMode("pro");
    await nameField.waitFor();
    await tap(t("Cancel", "Cancelar"));
    await checkFive(blue);
    pass("Simulated upgrade opens the requested editor and Cancel keeps circuit 5");

    await tap(quick, t(/commercial 277V panel/i, /comercial común de 277V/i), advanced, add);
    await nameField.fill("   ");
    assert.ok(await button(create).isDisabled());
    assert.ok(await button(t("PHASE A: Yellow", "FASE A: Amarillo")).isDisabled());
    const three = t("PANEL TYPE: Three-phase", "TIPO DE TABLERO: Trifásico");
    const single = t("PANEL TYPE: Single-phase", "TIPO DE TABLERO: Monofásico");
    const voltage = v => t("VOLTAGE SYSTEM: ", "SISTEMA DE VOLTAJE: ") + v;
    const selected = label => button(label).evaluate(el =>
      el.getAttribute("aria-pressed") === "true" || el.getAttribute("aria-selected") === "true");
    for (const [type, other, values] of [
      [three, single, ["208Y/120V", "240V Δ", "480V Δ", high]],
      [single, three, [split, "120/208V", "277/480V"]],
    ]) {
      await tap(type);
      for (const value of values) {
        await tap(voltage(value), type);
        assert.ok(await selected(type));
        assert.ok(await selected(voltage(value)), "Repeat tap lost " + value);
        await tap(other, type);
        assert.ok(await selected(voltage(value)), "Round trip lost " + value);
      }
    }
    await tap(three);
    assert.ok(await selected(voltage(high)));
    pass("All seven voltages survive type reselection and round trips");

    for (const id of ["HP-1", "HP-2"]) {
      if (id === "HP-2") await tap(quick, add, t("PHASE C: Blue", "FASE C: Azul"));
      await nameField.fill("Tower");
      await idField.fill(id);
      await tap(create);
      await button(quick).filter({ hasText: id }).waitFor();
      await checkFive(id === "HP-1" ? yellow : blue);
    }
    const data = await read();
    assert.deepEqual(data.customSchemes.map(preset => [preset.panelLabel, preset.voltageSystem, preset.colors.C.name]),
      [["HP-1", high, "Yellow"], ["HP-2", high, "Blue"]]);
    await go("/settings");
    await tap(t(/^Test Free/, /^Gratis de prueba/));
    await waitMode("free");
    await go("/panel-colors");
    await ready();
    assert.deepEqual(await read(), data);
    pass("Pro creation from both menus and downgrade preserve exact saved presets");
    return data;
  }

  async function testOfflineEdits(data) {
    await context.setOffline(true);
    await tap("5", enter);
    for (const [menu, pick] of [[quick, "HP-1"], [advanced, "HP-2"]]) {
      await tap(menu);
      for (const id of ["HP-1", "HP-2"]) {
        const row = pickerOption(id);
        await row.waitFor();
        const label = await row.getAttribute("aria-label");
        const visible = await row.innerText();
        for (const item of [id, high, "Tower", id === "HP-1" ? yellow : blue]) {
          assert.ok(label.includes(item) && visible.includes(item), item + " missing from option");
        }
      }
      await pickerOption(pick).tap();
      await ready();
      await checkFive(pick === "HP-1" ? yellow : blue);
      assert.ok((await button(quick).getAttribute("aria-label")).includes(pick));
    }
    pass("Both pickers distinguish same-name panels by ID and change circuit 5 offline");

    await tap(quick, manage, deletePanel("HP-1"));
    const keep = t("Keep it", "Conservar");
    const confirmation = page.getByRole("dialog").filter({ has: button(keep) });
    assert.match(await confirmation.innerText(), /HP-1/);
    await tap(keep, done);
    await ready();
    assert.deepEqual(await read(), data);
    await tap(quick, manage, editPanel("HP-1"));
    await nameField.fill("Riser");
    await tap(save);
    await ready();
    const after = await read();
    const edited = after.customSchemes.find(s => s.panelLabel === "HP-1");
    assert.equal(edited.name, "Riser");
    assert.equal(after.selectedSchemeId, data.selectedSchemeId, "Rename switched the active panel");
    await checkFive(blue);
    await tap(copy);
    await page.getByText(copied, { exact: true }).waitFor();
    const copiedText = await page.evaluate(() => window.testClipboard.value);
    for (const part of ["Tower", "HP-2", high, circuit + "5", blue]) assert.ok(copiedText.includes(part), copiedText);
    pass("Delete identifies the panel and renaming an inactive preset leaves result and Copy intact");

    await tap(quick, manage, deletePanel("HP-1"), remove);
    await button(undo).last().waitFor();
    await tap(done, quick, manage, editPanel("HP-2"));
    await nameField.fill("Lobby");
    await tap(save);
    await ready();
    assert.match(await button(undo).getAttribute("aria-label"), /HP-1/);
    assert.match(await button(undo).evaluate(el => el.parentElement.innerText), /Riser|HP-1/);
    await tap(undo);
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).customSchemes.length === 2, panelKey);
    const restored = await read();
    assert.deepEqual(restored.customSchemes.find(s => s.id === edited.id), edited);
    assert.equal(restored.customSchemes.find(s => s.id === data.selectedSchemeId).name, "Lobby");
    assert.equal(restored.selectedSchemeId, data.selectedSchemeId);
    await checkFive(blue);
    pass("Undo identifies and restores the deleted panel without discarding a later edit");
    await context.setOffline(false);
    await page.reload();
    await button(quick).filter({ hasText: "HP-2" }).waitFor();
    assert.deepEqual(await read(), restored);
    await tap("5", enter, quick, manage, deletePanel("HP-2"), remove);
    await button(undo).last().waitFor();
    await tap(done);
    await ready();
    assert.equal(await live.count(), 0);
    assert.equal(await button(copy).count(), 0);
    assert.ok(await button(enter).isDisabled());
    assert.ok(!(await read()).customSchemes.some(s => s.panelLabel === "HP-2"));
    pass("Deleting the active panel clears the number, answer and clipboard action");
  }

  try {
    await page.route("**/*", route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
    await page.addInitScript(seed => {
      if (!sessionStorage.getItem("panel-test")) {
        for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, JSON.stringify(value));
        sessionStorage.setItem("panel-test", "initialized");
      }
      const clip = window.testClipboard = { mode: "ok", value: null };
      const clipboard = { writeText: async text => {
        if (clip.mode === "denied") throw Error("Clipboard unavailable");
        if (clip.mode === "delayed") await new Promise(resolve => { clip.release = resolve; });
        clip.value = text;
      } };
      Object.defineProperty(navigator, "clipboard", {
        get: () => clip.mode.startsWith("legacy-") ? undefined : clipboard,
      });
      document.execCommand = command => {
        if (command !== "copy" || !clip.mode.startsWith("legacy-")) throw Error("Legacy clipboard unavailable");
        if (clip.mode === "legacy-denied") return false;
        const field = document.activeElement;
        clip.value = field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement
          ? field.value.slice(field.selectionStart, field.selectionEnd)
          : document.getSelection().toString();
        return true;
      };
    }, {
      [themeKey]: { language, themeId: "signature", mode: t("dark", "light"), version: 1 },
      // Production must ignore any simulation flag and still allow already-saved records.
      ...(!simulation && { [modeKey]: { version: 1, mode: "pro" }, [panelKey]: savedPresets }),
    });
    await go("/");
    await tap(home);
    await ready();
    if (!simulation) await tap(quick, t(/commercial 120V panel/i, /comercial común de 120V/i));
    await testKeypad();
    await testClipboard();
    await tap("5", enter);
    await offer(spanish ? quick : advanced);
    await tap(t("Back to Panel Colors", "Volver a Colores de panel"));
    await ready();
    await checkFive(blue);
    assert.equal(await nameField.count(), 0);
    pass("Free creation offer dismissal leaves the answer intact");
    if (simulation) savedPresets = await createPresets();
    else {
      await tap(quick);
      await pickerOption("HP-2").tap();
      await ready();
      assert.deepEqual(await read(), savedPresets);
    }
    await testOfflineEdits(savedPresets);
    await tap(quick, t(/residential panel/i, /residencial común/i));
    await button(quick).getByText(split, { exact: true }).waitFor();
    await tap(t("Return to toolbox home", "Volver al inicio"));
    await button(home).filter({ hasText: split }).waitFor();
    await tap(home);
    await button(quick).getByText(split, { exact: true }).waitFor();
    pass("Reopen and Home reflect the saved system");
    return savedPresets;
  } catch (error) {
    console.error("FAIL", profile, error.message, errors, (await page.locator("body").innerText().catch(() => "")).slice(-850));
    throw error;
  } finally {
    await context.close();
  }
}

(async () => {
  const channel = process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined);
  const browser = await chromium.launch({ channel });
  try {
    const results = await Promise.allSettled([false, true].map(async spanish => {
      const presets = await exercise(browser, field, spanish);
      await exercise(browser, production, spanish, presets);
    }));
    for (const result of results) if (result.status === "rejected") throw result.reason;
    console.log(passed + " Panel Colors reliability scenarios passed.");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
