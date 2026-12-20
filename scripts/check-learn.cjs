// Local web profiles only. Every case gets a fresh, disposable device history.
"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const field = new URL(process.env.FIELDTEST_URL || process.env.APP_URL || "http://127.0.0.1:8875");
const prod = new URL(process.env.PRODUCTION_URL || "http://127.0.0.1:8876");
for (const base of [field, prod]) {
  assert.ok(base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname));
}
const quizKey = "electrician-toolbox:daily-quiz:v1";
const modeKey = "wiriq:field-test-access:v1";
const read = page => page.evaluate(key => JSON.parse(localStorage.getItem(key))?.attempts || [], quizKey);
const button = (page, name) => page.getByRole("button", { name, exact: typeof name === "string" });
const tap = async (page, name) => button(page, name).tap();
const start = "Start today's quiz";
const questionOne = "32 5/8 in";

async function check(browser, base, language, scenario, mode = "free") {
  const es = language === "es";
  const t = (en, sp) => es ? sp : en;
  const context = await browser.newContext({
    viewport: es ? { width: 320, height: 667 } : { width: 390, height: 844 },
    reducedMotion: "reduce", hasTouch: true, isMobile: true, locale: language + "-US",
    timezoneId: "America/New_York",
    storageState: { cookies: [], origins: [{ origin: base.origin, localStorage: [
      { name: modeKey, value: JSON.stringify({ version: 1, mode }) },
      { name: "electrician-toolbox:appearance:v1", value: JSON.stringify({
        version: 1, themeId: "signature", language, mode: t("dark", "light"),
      }) },
    ] }] },
  });
  const errors = [];
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === base.origin && route.request().method() === "GET") return route.continue();
    errors.push("Unexpected request to " + url.origin);
    return route.abort();
  });
  const go = async (page, path = "") => {
    assert.ok((await page.goto(new URL("/learn-practice" + path, base).href)).ok());
    await page.getByRole("button").first().waitFor();
  };
  const open = async (path, init) => {
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on("pageerror", e => errors.push(e.message));
    if (init) await init(page);
    await go(page, path);
    return page;
  };
  try {
    await scenario({ context, t, open, go });
    assert.deepEqual(errors, []);
    console.log("PASS", base === field ? "field" : "production", language, scenario.name);
  } finally { await context.close(); }
}

async function siblingReservation({ open }) {
  const a = await open("/measurements/quiz");
  const b = await open("/fundamentals/quiz");
  await button(b, start).waitFor();
  await tap(a, start);
  await tap(a, questionOne);
  await button(a, "Next question").waitFor();
  await b.getByRole("heading", { name: "Daily quiz used" }).waitFor();
  assert.equal(await button(b, start).count(), 0);
  const [first] = await read(a);
  assert.equal(first.selection, 0);
  await tap(b, "Resume quiz");
  await button(b, "Next question").waitFor();
  await tap(a, "Next question");
  await b.getByRole("heading", { name: /^Question 2 of 5/ }).waitFor();
  const after = await read(b);
  assert.equal(after.length, 1);
  assert.equal(after[0].id, first.id);
  assert.deepEqual(after[0].answers, [0]);
}

async function retryAndRestart({ open, go, context }) {
  const p = await open("/measurements/quiz");
  await tap(p, start);
  await button(p, questionOne).waitFor();
  await p.evaluate(k => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === k) {
        Storage.prototype.setItem = original;
        throw new DOMException("QA read-only", "QuotaExceededError");
      }
      return original.call(this, key, value);
    };
  }, quizKey);
  await tap(p, questionOne);
  await button(p, "Retry saved quizzes").waitFor();
  assert.equal((await read(p))[0].selection, null);
  await tap(p, "Retry saved quizzes");
  await button(p, questionOne).press("Enter");
  await button(p, "Next question").waitFor();
  await p.waitForFunction(() => document.activeElement?.tagName === "DIV" && document.activeElement.textContent.includes("Review this one"));
  assert.equal(await button(p, questionOne).getAttribute("aria-pressed"), "true");
  const [attempt] = await read(p);
  assert.equal(attempt.selection, 0);
  await go(p);
  await context.setOffline(true);
  await tap(p, /^Resume quiz, Measurements/);
  await tap(p, "Next question");
  await p.getByRole("heading", { name: /^Question 2 of 5/ }).waitFor();
  await context.setOffline(false);
  await p.reload();
  await p.getByRole("heading", { name: /^Question 2 of 5/ }).waitFor();
  assert.deepEqual((await read(p))[0].answers, [0]);
  assert.equal((await read(p)).length, 1);
}

async function damagedHistory({ open, go }) {
  const p = await open("/guides/quiz");
  await tap(p, start);
  await p.getByRole("heading", { name: /^Question 1 of 5/ }).waitFor();
  const [saved] = await read(p);
  const old = { ...saved, questionIds: ["retired", ...saved.questionIds.slice(1)] };
  const replace = value => p.evaluate(([key, data]) => localStorage.setItem(key, data), [quizKey, value]);
  await replace(JSON.stringify({ version: 1, attempts: [old] }));
  await p.reload();
  await p.getByText(/This saved set uses questions that have changed/).waitFor();
  assert.equal(await button(p, "Resume quiz").count(), 0);
  assert.deepEqual(await read(p), [old]);
  await replace("{unreadable");
  await go(p);
  await button(p, "Retry saved quizzes").waitFor();
  assert.equal(await p.evaluate(k => localStorage.getItem(k), quizKey), "{unreadable");
  await replace(JSON.stringify({ version: 1, attempts: [saved] }));
  await tap(p, "Retry saved quizzes");
  await tap(p, /^Resume quiz,/);
  await p.getByRole("heading", { name: /^Question 1 of 5/ }).waitFor();
  assert.deepEqual(await read(p), [saved]);
}

async function midnight({ open, go }) {
  const p = await open("/measurements/quiz", page =>
    page.clock.setFixedTime(new Date("2026-12-21T04:59:58Z")));
  await tap(p, start);
  await tap(p, questionOne);
  await button(p, "Next question").waitFor();
  const [yesterday] = await read(p);
  await go(p, "/trade-talk/quiz");
  await p.getByRole("heading", { name: "Daily quiz used" }).waitFor();
  await p.clock.setFixedTime(new Date("2026-12-21T05:00:01Z"));
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await tap(p, start);
  await p.getByText("Question 1 of 4", { exact: true }).waitFor();
  const sets = await read(p);
  assert.deepEqual(sets.map(a => a.dayKey), ["2026-12-20", "2026-12-21"]);
  assert.deepEqual(sets[0], yesterday);
  assert.equal(sets[1].lessonId, "trade-talk");
}

// Hold the same Web Lock in a sibling tab to make a delayed write deterministic.
async function holdWrites(sibling) {
  await sibling.evaluate(key => new Promise(ready => {
    navigator.locks.request(key, () => new Promise(release => {
      window.releaseQuizLock = release;
      ready();
    }));
  }), quizKey);
  return () => sibling.evaluate(() => window.releaseQuizLock());
}

async function navigateDuringSave({ open, go }) {
  const p = await open("/measurements/quiz");
  const sibling = await open();
  await tap(p, start);
  await button(p, questionOne).waitFor();
  const release = await holdWrites(sibling);
  await tap(p, questionOne);
  await tap(p, "Back to lesson");
  await p.waitForURL(/learn-practice\/measurements$/);
  assert.equal((await read(p))[0].selection, null);
  await release();
  await p.waitForFunction(key => JSON.parse(localStorage.getItem(key)).attempts[0].selection === 0, quizKey);
  await go(p);
  await tap(p, /^Resume quiz, Measurements/);
  await button(p, "Next question").waitFor();
  assert.equal((await read(p)).length, 1);
}

async function proToFree({ open, go }) {
  const p = await open("/trade-talk/quiz");
  await tap(p, "Start a new quiz");
  for (let i = 1; i <= 4; i++) {
    await p.getByText("Question " + i + " of 4", { exact: true }).waitFor();
    await p.getByRole("button").and(p.locator('[aria-pressed="false"]')).first().tap();
    await tap(p, i === 4 ? "See results" : "Next question");
  }
  await p.getByText("Session review", { exact: true }).waitFor();
  await p.getByText("Your answers are saved. You can review them anytime.", { exact: true }).waitFor();
  const [finished] = await read(p);
  assert.equal(finished.completed, true);
  await go(p, "/measurements/quiz");
  const sibling = await open();
  const release = await holdWrites(sibling);
  await tap(p, "Start a new quiz");
  await button(p, "Saving…").waitFor();
  await sibling.evaluate(k => localStorage.setItem(k, JSON.stringify({ version: 1, mode: "free" })), modeKey);
  await p.getByText("Free · 1 quiz set a day", { exact: true }).waitFor();
  await release();
  await button(p, start).waitFor();
  assert.deepEqual(await read(p), [finished]);
  await tap(p, start);
  await button(p, questionOne).waitFor();
  await go(p, "/trade-talk/quiz");
  await tap(p, /^Review answers,/);
  await p.getByText("Session review", { exact: true }).waitFor();
  const history = await read(p);
  assert.deepEqual(history.map(item => item.access), ["pro", "free"]);
  assert.deepEqual(history[0], finished);
}

async function circuit({ open, t, context }) {
  const page = await open("/simple-circuit");
  await context.setOffline(true);
  const next = t("Next", "Siguiente");
  const help = t("Explain more", "Explicar más");
  await button(page, t("Close switch", "Cerrar interruptor")).press("Enter");
  await button(page, t("Path complete", "Circuito completo")).waitFor();
  await page.waitForFunction(label => document.activeElement?.tagName === "DIV"
    && document.activeElement.textContent.includes(label), t("That’s why.", "Por eso funciona."));
  await tap(page, next);
  await tap(page, t("It becomes 0 V", "Baja a 0 V"));
  assert.equal(await page.getByRole("button", { pressed: true }).count(), 1);
  await page.getByText(t("Your choice", "Tu respuesta"), { exact: true }).waitFor();
  assert.ok(await button(page, next).isDisabled());
  await tap(page, help);
  assert.equal(await button(page, help).getAttribute("aria-expanded"), "true");
  await tap(page, t("It stays at 12 V", "Permanece en 12 V"));
  await tap(page, next);
  assert.equal(await button(page, help).getAttribute("aria-expanded"), "false");
  await tap(page, t("Back", "Atrás"));
  assert.ok(await button(page, next).isEnabled());
  await page.waitForFunction(() => document.activeElement?.tagName === "H1");
  // Independent expected positions for steps 3 through 12.
  for (const answer of [1, 1, 2, 0, 1, 2, 0, 0, 1, 2]) {
    await tap(page, next);
    await page.getByRole("button").and(page.locator('[aria-pressed="false"]')).nth(answer).tap();
  }
  await tap(page, t(/^Bonus/, /^Extra/));
  await tap(page, t("Electrical energy becomes heat", "La energía eléctrica se convierte en calor"));
  await tap(page, t("Try again", "Repetir"));
  await button(page, t("Close switch", "Cerrar interruptor")).waitFor();
  assert.ok(await button(page, next).isDisabled());
  assert.deepEqual(await read(page), []);
}

(async () => {
  const channel = process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined);
  const browser = await chromium.launch({ channel });
  try {
    for (const test of [siblingReservation, retryAndRestart, damagedHistory, midnight, navigateDuringSave]) {
      await check(browser, field, "en", test);
    }
    await check(browser, field, "en", proToFree, "pro");
    await check(browser, field, "es", circuit);
    await check(browser, prod, "en", circuit);
    // A simulated mode must have no effect on real daily entry.
    await check(browser, prod, "en", siblingReservation, "pro");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
