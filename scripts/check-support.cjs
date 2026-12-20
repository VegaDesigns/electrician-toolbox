// All clipboard, share and storage operations use disposable browser doubles.
"use strict";
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

const field = new URL(process.env.FIELDTEST_URL || "http://127.0.0.1:8875");
const production = new URL(process.env.PRODUCTION_URL || "http://127.0.0.1:8876");
for (const url of [field, production]) {
  assert.ok(url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
}
assert.notEqual(field.origin, production.origin);

async function exercise(browser, base, es, scenario) {
  const language = es ? "es" : "en";
  const page = await browser.newPage({
    viewport: es ? { width: 320, height: 667 } : { width: 390, height: 844 },
    hasTouch: true, isMobile: true, reducedMotion: "reduce", locale: language + "-US",
  });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
  await page.addInitScript(language => {
    const data = window.qa = { mode: "denied", shared: [], copied: [] };
    localStorage.setItem("electrician-toolbox:appearance:v1", JSON.stringify({
      version: 1, themeId: "signature", language, mode: language === "en" ? "dark" : "light",
    }));
    localStorage.setItem("electrician-toolbox:material-lists:v1", JSON.stringify({
      lists: [{ id: "private", title: "PRIVATE-JOB-333", lines: [], completed: false, createdAt: 1 }],
    }));
    Object.defineProperty(navigator, "clipboard", { get: () => data.mode === "denied" ? undefined : {
      writeText: async text => {
        if (data.mode === "slow") await new Promise(done => { data.release = done; });
        data.copied.push(text);
      },
    } });
    document.execCommand = () => false;
    Object.defineProperty(navigator, "share", { value: async ({ text }) => {
      if (data.mode === "cancel") throw new DOMException("Canceled", "AbortError");
      if (data.mode === "denied") throw new Error("Unavailable");
      data.shared.push(text);
    } });
  }, language);
  const t = (en, sp) => es ? sp : en;
  const button = name => page.getByRole("button", { name, exact: typeof name === "string" });
  const tap = async (...names) => { for (const name of names) await button(name).tap(); };
  const go = async route => {
    const response = await page.goto(new URL(route, base).href);
    assert.ok(response.ok());
    await page.getByRole("button").first().waitFor();
  };
  const mode = value => page.evaluate(value => { window.qa.mode = value; }, value);
  try {
    await scenario({ page, t, button, tap, go, mode, fieldTest: base === field });
    assert.deepEqual(errors, []);
    console.log("PASS", base === field ? "field" : "production", language, scenario.name);
  } finally { await page.close(); }
}

async function feedback({ page, t, button, tap, go, mode }) {
  await go("/help");
  const panel = t(/^Report a problem/, /^Reportar un problema/);
  const edit = page.getByRole("textbox", { name: t("What happened and steps to repeat", "Qué pasó y pasos para repetirlo") });
  const review = t("Review report", "Revisar reporte");
  const share = t("Share report", "Compartir reporte");
  const copy = t("Copy report", "Copiar reporte");
  const back = t("Return to toolbox home", "Volver al inicio");
  const guard = page.getByRole("dialog", { name: t("Leave with unsaved changes?", "¿Salir sin guardar los cambios?") });
  const keep = t("Keep editing", "Seguir editando");
  const text = "Fittings 2 × 90° · cañería {{user}}";
  await tap(panel);
  assert.equal(await button(panel).getAttribute("aria-expanded"), "true");
  await edit.fill(text);
  await tap(review, copy);
  await page.getByText(t(/^Could not copy\./, /^No se pudo copiar\./)).waitFor();
  await tap(back);
  await guard.waitFor();
  await tap(keep);
  await guard.waitFor({ state: "hidden" });
  assert.equal(await edit.inputValue(), text);
  await mode("slow");
  await tap(copy);
  await page.waitForFunction(() => !!window.qa.release);
  const amended = text + " updated";
  await edit.fill(amended);
  await page.evaluate(() => window.qa.release());
  await page.waitForFunction(() => window.qa.copied.length === 1);
  await tap(back);
  await guard.waitFor();
  await tap(keep);
  await guard.waitFor({ state: "hidden" });
  await mode("cancel");
  await tap(review, share);
  await page.waitForFunction(() => !document.querySelector('[role="alert"]'));
  await tap(back);
  await guard.waitFor();
  await tap(keep);
  await guard.waitFor({ state: "hidden" });
  await mode("ok");
  await tap(share);
  await page.getByText(t(/^Share sheet opened/, /^Se abrió la opción/)).waitFor();
  await tap(copy);
  await page.getByText(t(/^Report copied\./, /^Reporte copiado\./)).waitFor();
  const { shared, copied } = await page.evaluate(() => ({ shared: window.qa.shared, copied: window.qa.copied }));
  assert.equal(copied.length, 2);
  assert.deepEqual(shared, [copied[1]]);
  assert.ok(copied[0].includes(text) && !copied[0].includes(amended));
  assert.ok(shared[0].includes(amended));
  assert.ok(!shared[0].includes("PRIVATE-JOB-333"));
  await edit.fill("New draft");
  await tap(back);
  await guard.waitFor();
  await tap(t("Leave anyway", "Salir de todos modos"));
  await page.waitForURL(url => url.pathname === "/");
  await guard.waitFor({ state: "hidden" });
}

async function offer({ page, t, go, fieldTest }) {
  // A stale feature hint cannot switch the explanatory text to a different tool.
  await go("/pro?feature=wire&returnTo=%2Fbox-fill&from=%2F");
  await page.getByRole("heading", { name: t("Box Fill is part of Pro", "El llenado de cajas está en Pro") }).waitFor();
  const plan = page.getByRole("radio");
  await plan.first().focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await plan.last().getAttribute("aria-checked"), "true");
  const action = page.getByRole("button", { name: fieldTest ? /Try Pro|Probar Pro/ : /Purchases not available|compras no|compras aún|compras todavía/i });
  assert.equal(await action.isEnabled(), fieldTest);
  await page.getByRole("button", { name: t("Back to my tools", "Volver a mis herramientas") }).tap();
  await page.waitForURL(url => url.pathname === "/");
  assert.equal(await page.evaluate(() => localStorage.getItem("wiriq:field-test-access:v1")), null);
}

async function copyAnswers({ page, button, tap, go, mode }) {
  await go("/workpad");
  await tap("2", "Add numbers", "2", "Calculate", "Copy answer");
  await button("Copy failed").waitFor();
  await mode("slow");
  await tap("Copy failed");
  await page.waitForFunction(() => !!window.qa.release);
  await tap("Clear", "6", "Multiply", "2", "Calculate");
  await page.evaluate(() => window.qa.release());
  await page.waitForFunction(() => window.qa.copied.length === 1);
  await button("Copy answer").waitFor();
  await mode("ok");
  await tap("Copy answer");
  await button("Copied").waitFor();
  assert.deepEqual(await page.evaluate(() => window.qa.copied), ["4", "12"]);
  await go("/bending");
  await tap("Copy result");
  await page.getByText("Could not copy. Please try again.").waitFor();
  await mode("ok");
  await tap("Copy result");
  await button("Copied result").waitFor();
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined) });
  try {
    for (const [url, spanish] of [[field, false], [production, true]]) {
      for (const scenario of [feedback, offer, ...(spanish ? [] : [copyAnswers])]) {
        await exercise(browser, url, spanish, scenario);
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
