// Use the local field-test and production web previews. Each case uses a fresh browser context.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const base = new URL(process.env.FIELDTEST_URL || "http://127.0.0.1:8875");
const production = new URL(process.env.PRODUCTION_URL || "http://127.0.0.1:8876");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname), "Local field preview required");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(production.hostname), "Local production preview required");
const key = "electrician-toolbox:wire-guide:v1";
const original = { material: "copper", size: "6", ambientBand: "78-86", conductorCountBand: "1-3", lugRating: "60" };

async function check(browser, es, initial, scenario) {
  const t = (en, sp) => es ? sp : en;
  const profile = { version: 1, themeId: "signature", mode: t("dark", "light"), language: t("en", "es") };
  const ctx = await browser.newContext({
    viewport: es ? { width: 320, height: 667 } : { width: 390, height: 844 },
    hasTouch: true, isMobile: true, reducedMotion: "reduce", locale: profile.language + "-US",
    storageState: { cookies: [], origins: [{ origin: base.origin, localStorage: [
      { name: "wiriq:field-test-access:v1", value: JSON.stringify({ version: 1, mode: "pro" }) },
      { name: "electrician-toolbox:appearance:v1", value: JSON.stringify(profile) },
      { name: key, value: JSON.stringify(initial) },
    ] }] },
  });
  const p = await ctx.newPage();
  const errors = [];
  p.setDefaultTimeout(10000);
  p.on("pageerror", error => errors.push(error.message));
  const btn = name => p.getByRole("button", { name, exact: typeof name === "string" });
  const tap = name => btn(name).tap();
  const text = value => p.getByText(value, { exact: true }).first().waitFor();
  const saved = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const waitSaved = async expected => {
    await p.waitForFunction(([k, v]) => {
      const data = JSON.parse(localStorage.getItem(k));
      return Object.entries(v).every(([field, value]) => data[field] === value);
    }, [key, expected]);
    assert.deepEqual(await saved(), expected);
  };
  const dialog = p.getByRole("dialog");
  const select = async (open, option) => {
    await tap(open);
    await dialog.waitFor();
    assert.ok(await dialog.getAttribute("aria-label"));
    await dialog.getByRole("button", { name: option, exact: typeof option === "string" }).tap();
    await dialog.waitFor({ state: "hidden" });
  };
  try {
    assert.ok((await p.goto(new URL("/wire-guide", base).href)).ok());
    await scenario({ p, t, btn, text, tap, select, saved, waitSaved, dialog, initial });
    assert.deepEqual(errors, []);
    console.log("PASS Wire Guide", profile.language, scenario.name);
  } catch (error) {
    console.error("FAIL Wire Guide", profile.language, scenario.name, (await p.locator("body").innerText()).slice(0, 520));
    throw error;
  } finally {
    await ctx.close();
  }
}

async function gaugeAndConditions({ p, t, btn, tap, select, text, dialog, initial, saved, waitSaved }) {
  const aluminum = t("Aluminum", "Aluminio");
  const why = t("Why this answer?", "¿Por qué este resultado?");
  await btn(aluminum).waitFor();
  await p.context().setOffline(true);
  await tap(aluminum);
  await dialog.waitFor();
  assert.equal(await dialog.getByRole("button", { name: "#14", exact: true }).count(), 0);
  await tap(t("Cancel", "Cancelar"));
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(await saved(), initial);
  await select(aluminum, "#6");
  assert.equal(await btn(aluminum).getAttribute("aria-pressed"), "true");
  await select(t(/^Equipment connection/, /^Conexión del equipo/), t(/^75°C/, /^Marcado 75°C/));
  await tap(t("Copper", "Cobre"));
  const advanced = t(/^JOB CONDITIONS/, /^CONDICIONES DEL TRABAJO/);
  await tap(advanced);
  await btn(t(/^Temperature/, /^Temperatura/)).waitFor();
  assert.equal(await btn(advanced).getAttribute("aria-expanded"), "true");
  await select(t(/^Temperature/, /^Temperatura/), /^96–104°F/);
  await select(t(/^Current-carrying wires/, /^Conductores portadores/), /^4–6/);
  await text(t("Temperature and grouping reduce this limit", "La temperatura y el agrupamiento reducen este límite"));
  await tap(why);
  await text("54.6 A");
  await text("54 A");
  await waitSaved({ ...original, ambientBand: "96-104", conductorCountBand: "4-6", lugRating: "75" });
  await p.context().setOffline(false);
  await p.reload();
  await text("54 A");
  await tap(advanced);
  await p.evaluate(k => {
    const set = Storage.prototype.setItem;
    window.wireWrites = 0;
    Storage.prototype.setItem = function (name, value) {
      if (name === k) window.wireWrites++;
      return set.call(this, name, value);
    };
  }, key);
  await tap(t("Reset job conditions", "Restablecer condiciones"));
  await waitSaved({ ...original, lugRating: "75" });
  assert.equal(await p.evaluate(() => window.wireWrites), 1);
}

async function preserveDamaged({ t, btn, tap, saved, initial }) {
  const retry = t("Retry loading", "Volver a cargar");
  const copper = t("Copper", "Cobre");
  await btn(retry).waitFor();
  assert.equal(await btn(copper).count(), 0);
  await tap(t("Use temporary settings", "Usar ajustes temporales"));
  await tap(t("Wire size #6", "Calibre #6"));
  await tap(t("Return to saved settings", "Volver a los ajustes guardados"));
  await btn(retry).waitFor();
  assert.deepEqual(await saved(), initial);
}

async function staleAndRetry({ p, t, tap, text, saved, waitSaved, initial }) {
  const newer = { ...initial, ambientBand: "177-185", conductorCountBand: "41+" };
  await text("55 A");
  await p.evaluate(([k, data]) => localStorage.setItem(k, JSON.stringify(data)), [key, newer]);
  await tap(t("Wire size #8", "Calibre #8"));
  await p.getByRole("alert").waitFor();
  assert.deepEqual(await saved(), newer);
  await tap(t(/^Discard this setup/, /^Descartar estos ajustes/));
  await text("7 A");
  await p.evaluate(k => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === k) {
        Storage.prototype.setItem = set;
        throw Error("QA simulated write failure");
      }
      return set.call(this, name, value);
    };
  }, key);
  await tap(t("Wire size #8", "Calibre #8"));
  await p.getByRole("alert").waitFor();
  assert.deepEqual(await saved(), newer);
  await tap(t("Retry saving", "Volver a guardar"));
  await waitSaved({ ...newer, size: "8" });
}

async function fractionalLimit({ t, tap, text }) {
  await tap(t("Why this answer?", "¿Por qué este resultado?"));
  await text("7.9625 A");
  await text("7 A");
}

async function flaggedReferences({ t, btn, text, select }) {
  const alert = t("Check the table", "Consulta la tabla");
  await text(alert);
  await text("190 A");
  await select("300 kcmil", "700 kcmil");
  await text(alert);
  await text("310 A");
  await select(t(/^Equipment connection/, /^Conexión del equipo/), t(/^75°C/, /^Marcado 75°C/));
  await text("375 A");
  assert.equal(await btn("700 kcmil").getAttribute("aria-pressed"), "true");
}

async function productionGate(browser) {
  const ctx = await browser.newContext({
    locale: "en-US",
    storageState: { cookies: [], origins: [{ origin: production.origin, localStorage: [
      { name: "wiriq:field-test-access:v1", value: JSON.stringify({ version: 1, mode: "pro" }) },
      { name: key, value: JSON.stringify(original) },
    ] }] },
  });
  try {
    const p = await ctx.newPage();
    p.setDefaultTimeout(10000);
    assert.ok((await p.goto(new URL("/wire-guide", production).href)).ok());
    await p.getByRole("heading", { name: "Wire Guide is part of Pro", exact: true }).waitFor();
    assert.equal(await p.getByRole("button", { name: "Copper", exact: true }).count(), 0);
    assert.ok(await p.getByRole("button", { name: "Purchases not available yet" }).isDisabled());
    assert.deepEqual(await p.evaluate(k => JSON.parse(localStorage.getItem(k)), key), original);
    console.log("PASS Wire Guide production gate");
  } finally {
    await ctx.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined) });
  try {
    await productionGate(browser);
    for (const [initial, scenario] of [
      [{ ...original, size: "14" }, gaugeAndConditions],
      [{ ...original, lugRating: 60 }, preserveDamaged],
      [{ ...original, ambientBand: ["177-185"] }, preserveDamaged],
      [{ ...original, material: "aluminum", size: "14" }, preserveDamaged],
      [original, staleAndRetry],
      [{ ...original, size: "14", ambientBand: "96-104", conductorCountBand: "41+" }, fractionalLimit],
      [{ ...original, material: "aluminum", size: "300" }, flaggedReferences],
    ]) {
      const results = await Promise.allSettled([false, true].map(es => check(browser, es, initial, scenario)));
      for (const result of results) if (result.status === "rejected") {
        console.error(result.reason);
        process.exitCode = 1;
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
