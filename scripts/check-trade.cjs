// Disposable profiles only. No real jobs, clipboard, email or external requests.
"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const field = new URL(process.env.FIELDTEST_URL || process.env.APP_URL || "http://127.0.0.1:8875");
const production = new URL(process.env.PRODUCTION_URL || "http://127.0.0.1:8876");
const key = "electrician-toolbox:trade-talk:v1";
const appearance = "electrician-toolbox:appearance:v1";

async function run(browser, base, language, check, record = { favoriteIds: ["pigtail"], recentIds: ["emt"] }) {
  assert.ok(base.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname));
  const es = language === "es";
  const t = (en, sp) => es ? sp : en;
  const context = await browser.newContext({
    locale: language + "-US", reducedMotion: "reduce", hasTouch: true, isMobile: true,
    viewport: es ? { width: 320, height: 667 } : { width: 390, height: 844 },
    storageState: { cookies: [], origins: [{ origin: base.origin, localStorage: [
      { name: appearance, value: JSON.stringify({ language, mode: t("dark", "light"), themeId: "signature", version: 1 }) },
      { name: key, value: JSON.stringify(record) },
    ] }] },
  });
  const errors = [];
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === base.origin && route.request().method() === "GET") return route.continue();
    errors.push("Unexpected request to " + url.origin);
    return route.abort();
  });
  const open = async () => {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", e => errors.push(e.message));
    assert.ok((await page.goto(new URL("/trade-talk", base).href)).ok());
    const btn = name => page.getByRole("button", { name, exact: true });
    const term = id => page.getByTestId("trade-entry-" + id).first();
    const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    const search = page.getByRole("textbox");
    const dialog = page.getByRole("dialog");
    const rows = page.getByTestId(/^trade-entry-/);
    const close = async () => {
      await btn(t("Done", "Listo")).tap();
      await dialog.waitFor({ state: "hidden" });
    };
    await btn(t("All", "Todos")).waitFor();
    await page.getByText(/Loading trade talk|Cargando favoritos/i).waitFor({ state: "hidden" });
    return { page, btn, term, saved, search, dialog, rows, close };
  };
  try {
    await check({ context, open, t, record });
    assert.deepEqual(errors, []);
    console.log("PASS", base === field ? "field" : "production", language, check.name);
  } finally {
    await context.close();
  }
}

async function searchAndSave({ context, open, t }) {
  const { page, btn, term, search, dialog, rows, close, saved } = await open();
  await context.setOffline(true);
  assert.ok(await search.evaluate(input => {
    const { fontFamily, fontSize } = getComputedStyle(input);
    const canvas = document.createElement("canvas").getContext("2d");
    canvas.font = `${parseFloat(fontSize) * 1.5}px ${fontFamily}`;
    return input.placeholder && canvas.measureText(input.placeholder).width <= input.clientWidth;
  }), "Search hint should fit at 150% text size");
  const favorites = btn(t("Favorites", "Favoritos"));
  await favorites.tap();
  assert.equal(await favorites.getAttribute("aria-pressed"), "true");
  await page.getByText(t("1 TERM", "1 TÉRMINO"), { exact: true }).waitFor();
  assert.equal(await rows.count(), 1);
  await search.fill("battleship");
  await btn(t("Search all terms", "Buscar en todos los términos")).tap();
  await term("battleship").waitFor();

  for (const [query, first] of [
    ["E.M.T.", "emt"], ["G F C I", "gfci"], ["CAÍDA DE VOLTAJE", "voltage-drop"],
    ["guia pasacables", "fish-tape"], ["1900 box", "four-square"], ["battlship", "battleship"],
  ]) {
    await search.fill(query);
    await term(first).waitFor();
    assert.equal(await rows.first().getAttribute("data-testid"), "trade-entry-" + first);
  }
  await search.fill("a");
  assert.equal(await rows.count(), 43);
  for (const query of ["!!!", "apprentice"]) {
    await search.fill(query);
    await rows.first().waitFor({ state: "hidden" });
    assert.equal(await page.getByRole("button", { name: /Suggest|Sugerir|Quiz|Práctica/i }).count(), 0);
  }
  await search.fill("beep stick");
  await term("ticker").tap();
  await page.getByRole("dialog", { name: "Ticker" }).waitFor();
  await dialog.getByText(t("FIELD SAFETY", "SEGURIDAD EN LA OBRA")).waitFor();
  await btn(t("Add to favorites", "Agregar a favoritos")).tap();
  const star = btn(t("Remove from favorites", "Quitar de favoritos"));
  await star.waitFor();
  assert.equal(await star.getAttribute("aria-pressed"), "true");
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).favoriteIds.includes("ticker"), key);
  await close();
  assert.deepEqual((await saved()).favoriteIds, ["ticker", "pigtail"]);
  await context.setOffline(false);
  await page.reload();
  await favorites.tap();
  await term("ticker").waitFor();
  assert.equal(await rows.count(), 2);
  await term("ticker").tap();
  await star.tap();
  await page.waitForFunction(k => !JSON.parse(localStorage.getItem(k)).favoriteIds.includes("ticker"), key);
  await close();
  assert.deepEqual(await saved(), { favoriteIds: ["pigtail"], recentIds: ["ticker", "emt"] });
}

async function staleFavorite({ open }) {
  const first = await open();
  const stale = await open();
  await first.term("battleship").tap();
  await first.btn("Add to favorites").tap();
  await first.page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).favoriteIds.includes("battleship"), key);
  const winning = await first.saved();
  await stale.term("smurf-tube").tap();
  await stale.dialog.getByRole("alert").waitFor();
  assert.ok(await stale.btn("Add to favorites").isDisabled());
  assert.deepEqual(await stale.saved(), winning);
  await stale.btn("Reload saved terms").tap();
  await stale.btn("Add to favorites").tap();
  await stale.page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).favoriteIds.includes("smurf-tube"), key);
  assert.deepEqual((await stale.saved()).favoriteIds, ["smurf-tube", "battleship", "pigtail"]);
}

async function failedSave({ open }) {
  const { page, term, btn, dialog, saved } = await open();
  await term("emt").tap();
  await page.evaluate(k => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === k) throw new Error("Synthetic write failure");
      original.call(this, name, value);
    };
    window.allowTradeWrites = () => { Storage.prototype.setItem = original; };
  }, key);
  await btn("Add to favorites").tap();
  await dialog.getByRole("alert").waitFor();
  assert.deepEqual((await saved()).favoriteIds, ["pigtail"]);
  await page.evaluate(() => window.allowTradeWrites());
  await btn("Retry saving").tap();
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).favoriteIds.includes("emt"), key);
  assert.deepEqual((await saved()).favoriteIds, ["emt", "pigtail"]);
}

async function damagedPreferences({ open, record, t }) {
  const { page, term, btn, dialog, saved } = await open();
  await btn(t("Retry loading", "Volver a cargar")).waitFor();
  await term("ampacity").tap();
  await dialog.getByRole("alert").waitFor();
  const add = btn(t("Add to favorites", "Agregar a favoritos"));
  assert.ok(await add.isDisabled());
  assert.deepEqual(await saved(), record);
  await page.evaluate(k => localStorage.setItem(k, JSON.stringify({
    favoriteIds: ["pigtail", "pigtail", "unknown-id"], recentIds: ["emt"], extra: "future",
  })), key);
  await btn(t("Retry loading", "Volver a cargar")).tap();
  await add.tap();
  await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).favoriteIds.includes("ampacity"), key);
  assert.deepEqual(await saved(), {
    favoriteIds: ["ampacity", "pigtail", "unknown-id"], recentIds: ["emt"], extra: "future",
  });
}

(async () => {
  const channel = process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined);
  const browser = await chromium.launch({ channel });
  try {
    for (const language of ["en", "es"]) {
      await Promise.all([field, production].map(base => run(browser, base, language, searchAndSave)));
    }
    await Promise.all([
      run(browser, field, "en", staleFavorite),
      run(browser, production, "en", failedSave),
      run(browser, field, "es", damagedPreferences, { favoriteIds: ["pigtail", 9], recentIds: ["emt"] }),
    ]);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
