// Use a local web export. All injected failures and data belong to disposable profiles.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const base = new URL(process.env.APP_URL || "http://127.0.0.1:8875");
assert(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname), "Use a local web export");
const key = "electrician-toolbox:appearance:v1";
const initial = { version: 1, mode: "dark", themeId: "signature", language: "en" };
const button = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" });
const radio = (p, name) => p.getByRole("radio", { name, exact: true });
async function tap(p, ...names) { for (const name of names) await button(p, name).tap(); }
const raw = p => p.evaluate(k => localStorage.getItem(k), key);
const waitSaved = (p, patch) => p.waitForFunction(({ key, patch }) => {
  const saved = JSON.parse(localStorage.getItem(key));
  return Object.entries(patch).every(([k, v]) => JSON.stringify(saved[k]) === JSON.stringify(v));
}, { key, patch });

async function check(browser, title, run) {
  const c = await browser.newContext({
    viewport: { width: 320, height: 667 }, locale: "en-US", hasTouch: true, isMobile: true, reducedMotion: "reduce",
    storageState: { cookies: [], origins: [{ origin: base.origin, localStorage: [{ name: key, value: JSON.stringify(initial) }] }] },
  });
  c.setDefaultTimeout(12000);
  const errors = [];
  await c.route("**/*", r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
  async function open(route = "/") {
    const p = await c.newPage();
    p.on("pageerror", e => errors.push(e.message));
    await p.goto(new URL(route, base).href);
    await p.getByRole("heading").first().waitFor();
    return p;
  }
  try {
    await run(open, c);
    assert.deepEqual(errors, []);
    console.log("PASS", title);
  } finally { await c.close(); }
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    await check(browser, "A stale settings page preserves newly saved favorites", async open => {
      const [home, settings] = await Promise.all([open(), open("/settings")]);
      const favorites = ["workpad", "bending", "panel-colors", "job-board"];
      await tap(home, "Edit favorites", "Move Workpad up", "Save");
      await waitSaved(home, { favorites });
      await tap(settings, "Porcelain");
      await waitSaved(settings, { mode: "light" });
      assert.deepEqual(JSON.parse(await raw(home)).favorites, favorites);
      await settings.getByRole("button", { name: "Porcelain", pressed: true }).waitFor();
      await radio(settings, "Graphite Classic theme").waitFor();
    });
    await check(browser, "Two editors can explicitly discard or keep the second edit", async open => {
      const [a, b] = await Promise.all([open(), open()]);
      const first = ["workpad", "bending", "panel-colors", "job-board"];
      await tap(b, "Edit favorites", "Move Jobsite Lists up");
      await tap(a, "Edit favorites", "Move Workpad up", "Save");
      await waitSaved(a, { favorites: first });
      await tap(b, "Save");
      await button(b, "Load saved favorites").waitFor();
      assert.deepEqual(JSON.parse(await raw(a)).favorites, first);
      await tap(b, "Load saved favorites", "Edit favorites");
      assert.ok(await button(b, "Move Workpad up").isDisabled());
      await tap(b, "Move Jobsite Lists up");
      await tap(a, "Edit favorites", "Move Bending up", "Save");
      await waitSaved(a, { favorites: ["bending", "workpad", "panel-colors", "job-board"] });
      await tap(b, "Save", "Save my favorites");
      await waitSaved(a, { favorites: ["workpad", "bending", "job-board", "panel-colors"] });
    });
    await check(browser, "A malformed or newer record is protected and backup access stays open", async open => {
      const p = await open("/settings");
      for (const value of ["{bad", JSON.stringify({ ...initial, version: 2, preserve: true })]) {
        await p.evaluate(([k, v]) => localStorage.setItem(k, v), [key, value]);
        await p.reload();
        await button(p, "Retry loading").waitFor();
        assert.ok(await button(p, "Porcelain").isDisabled());
        for (const control of await p.getByRole("radio").all()) assert.ok(await control.isDisabled());
        assert.ok(await button(p, /^Backup & restore/).isEnabled());
        assert.equal(await raw(p), value);
      }
      await p.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(initial)]);
      await tap(p, "Retry loading", "Porcelain");
      await waitSaved(p, { mode: "light" });
    });
    await check(browser, "A write failure retains unsaved changes and merges unrelated changes on retry", async open => {
      const p = await open("/settings");
      await p.evaluate(k => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (name, value) {
          if (name === k) {
            Storage.prototype.setItem = set;
            throw new Error("Simulated storage failure");
          }
          return set.call(this, name, value);
        };
      }, key);
      await tap(p, "Porcelain");
      await button(p, "Save again").waitFor();
      assert.deepEqual(JSON.parse(await raw(p)), initial);
      await p.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify({ ...initial, toolView: "list" })]);
      await tap(p, "Save again");
      await waitSaved(p, { mode: "light", toolView: "list" });
      await p.reload();
      await p.getByRole("button", { name: "Porcelain", pressed: true }).waitFor();
    });
    await check(browser, "Spanish search, favorite picker, start screen and offline changes", async (open, c) => {
      const p = await open();
      await tap(p, "Open app settings");
      await radio(p, "Español").tap();
      await radio(p, "Todas las herramientas").tap();
      await waitSaved(p, { language: "es", startScreen: "all" });
      await tap(p, "Cerrar ajustes");
      const search = p.getByRole("textbox", { name: "Buscar herramientas" });
      for (const word of ["desfase", "doblez", "conduit-bender"]) {
        await search.fill(word);
        await button(p, "Doblado").waitFor();
      }
      await tap(p, "Volver a favoritos", "Editar favoritos", "Reemplazar Doblado");
      await p.getByRole("button", { name: "Doblado", pressed: true }).waitFor();
      await button(p, "Guía de llenado, PRO").waitFor();
      await c.setOffline(true);
      await tap(p, "Calculadora", "Guardar");
      await waitSaved(p, { favorites: ["workpad", "bending", "panel-colors", "job-board"] });
      await c.setOffline(false);
      await p.reload();
      await search.waitFor();
      assert.equal(await p.locator("html").getAttribute("lang"), "es");
    });
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
