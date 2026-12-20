import assert from "node:assert/strict";
import test from "node:test";
import { DATA_KEYS } from "../utils/backup/schema";
import { BETA_ACCESS_STORAGE_KEY, decodeBetaAccessMode, getBetaProNavigation, hasBetaProAccess, safeBetaReturnPath } from "./fieldTestAccess";
import { createStorageAccess } from "../utils/storage/access";
import { createBetaModeSession, createBetaModeStorage } from "./modeStorage";
import { requestedBendAfterUpgrade } from "./navigation";

test("production access cannot come from a saved test mode", () => {
  assert.equal(hasBetaProAccess(false, "free"), false);
  assert.equal(hasBetaProAccess(false, "pro"), false);
  assert.equal(hasBetaProAccess(true, "free"), false);
  assert.equal(hasBetaProAccess(true, "pro"), true);
});
test("only a valid versioned test preference can restore Test Pro", () => {
  assert.equal(decodeBetaAccessMode(JSON.stringify({ version: 1, mode: "pro" })), "pro");
  assert.equal(decodeBetaAccessMode(JSON.stringify({ version: 1, mode: "free" })), "free");
  for (const raw of [null, "", "pro", "{", "null", '"pro"', "true", '{"version":2,"mode":"pro"}', '{"version":1,"mode":"paid"}']) {
    assert.equal(decodeBetaAccessMode(raw), "free");
  }
});
test("test mode stays outside the saved-work backup allowlist", () => {
  assert.equal(DATA_KEYS.some(key => String(key) === BETA_ACCESS_STORAGE_KEY), false);
  assert.equal(DATA_KEYS.length, 9);
});
test("mock checkout returns only to supported internal tools and lesson routes", () => {
  for (const path of ["/", "/workpad", "/settings", "/conduit-fill", "/learn-practice/fundamentals/quiz"]) assert.equal(safeBetaReturnPath(path), path);
  for (const path of [undefined, null, ["/workpad"], "https://example.com", "//example.com", "/pro", "/../pro", "/workpad?purchase=1", "/learn-practice/unknown/quiz"]) {
    assert.equal(safeBetaReturnPath(path), "/");
  }
});

test("Home tool offers upgrade to the tool but cancel to Home; Settings offers keep Settings", () => {
  for (const path of ["/conduit-fill", "/box-fill", "/wire-guide"]) {
    assert.deepEqual(getBetaProNavigation(path, "/"), { returnTo: path, cancelTo: "/" });
    assert.deepEqual(getBetaProNavigation(path), { returnTo: path, cancelTo: "/" });
  }
  assert.deepEqual(getBetaProNavigation(undefined), { returnTo: "/settings", cancelTo: "/settings" });
});

test("partial premium-action offers return to their original usable Free screen", () => {
  for (const path of ["/workpad", "/job-board", "/panel-colors", "/bending"]) {
    assert.deepEqual(getBetaProNavigation(path, path), { returnTo: path, cancelTo: path });
  }
});

test("only confirmed Pro can resume one of the five requested advanced bends", () => {
  const active = { ready: true, isPro: true };
  for (const bend of ["rolling", "saddle3", "saddle4", "back", "box"]) {
    assert.equal(requestedBendAfterUpgrade(bend, "/bending", active), bend);
    assert.equal(requestedBendAfterUpgrade(bend, "/bending", { ready: false, isPro: true }), null);
    assert.equal(requestedBendAfterUpgrade(bend, "/bending", { ready: true, isPro: false }), null);
    assert.equal(requestedBendAfterUpgrade(bend, "/settings", active), null);
  }
  for (const invalid of ["stub", "offset", "", null, undefined, ["rolling"], "/bending?bend=rolling", "arbitrary"]) {
    assert.equal(requestedBendAfterUpgrade(invalid, "/bending", active), null);
  }
});

test("quiz offers retain their requested quiz and cancel to a Free lesson or topic list", () => {
  const quiz = "/learn-practice/measurements/quiz";
  for (const origin of ["/learn-practice", "/learn-practice/measurements"]) {
    assert.deepEqual(getBetaProNavigation(quiz, origin), { returnTo: quiz, cancelTo: origin });
  }
  assert.deepEqual(getBetaProNavigation(quiz), { returnTo: quiz, cancelTo: "/learn-practice/measurements" });
  assert.deepEqual(getBetaProNavigation(quiz, quiz), { returnTo: quiz, cancelTo: "/learn-practice/measurements" });
});

test("unsafe offer parameters never navigate externally or cancel into a protected loop", () => {
  for (const path of [null, ["/wire-guide"], "https://example.com", "//example.com", "/pro", "/wire-guide?x=1", "/learn-practice/unknown/quiz"]) {
    assert.deepEqual(getBetaProNavigation(path, path), { returnTo: "/", cancelTo: "/" });
  }
  assert.deepEqual(getBetaProNavigation("/workpad", ["/settings"]), { returnTo: "/workpad", cancelTo: "/" });
});

test("test mode survives startup recovery without bypassing the saved-work quarantine", async () => {
  const values = new Map([[BETA_ACCESS_STORAGE_KEY, JSON.stringify({ version: 1, mode: "pro" })], [DATA_KEYS[0], "private work"]]);
  const calls: string[] = [];
  const raw = {
    async getItem(key: string) { calls.push(key); return values.get(key) ?? null; },
    async setItem(key: string, value: string) { calls.push(key); values.set(key, value); },
    async removeItem(key: string) { calls.push(key); values.delete(key); },
  };
  const protectedWork = createStorageAccess(raw);
  protectedWork.quarantine(true);
  await assert.rejects(protectedWork.getItem(DATA_KEYS[0]), /recovered/);
  const testPreference = createBetaModeStorage(raw);
  assert.equal(await testPreference.read(), "pro");
  await testPreference.write("free");
  assert.equal(await testPreference.read(), "free");
  await assert.rejects(protectedWork.getItem(DATA_KEYS[0]), /recovered/);
  assert.equal(values.get(DATA_KEYS[0]), "private work");
  assert.ok(calls.length > 0 && calls.every(key => key === BETA_ACCESS_STORAGE_KEY));
});

test("test-preference storage failures remain retryable and never write an invalid mode", async () => {
  let attempts = 0;
  const written: string[] = [];
  const testPreference = createBetaModeStorage({
    async getItem() { if (++attempts === 1) throw Error("Unavailable"); return JSON.stringify({ version: 1, mode: "pro" }); },
    async setItem(_key, value) { written.push(value); },
  });
  await assert.rejects(testPreference.read(), /Unavailable/);
  assert.equal(await testPreference.read(), "pro");
  await assert.rejects(testPreference.write("paid" as "pro"), /Invalid/);
  assert.deepEqual(written, []);
  await testPreference.write("pro");
  assert.deepEqual(JSON.parse(written[0]), { version: 1, mode: "pro" });
});

test("sibling refresh relocks a Pro session without writing back or losing readiness", async () => {
  let saved: string | null = JSON.stringify({ version: 1, mode: "pro" });
  let writes = 0;
  const session = createBetaModeSession(createBetaModeStorage({
    async getItem() { return saved; }, async setItem() { writes++; },
  }));
  for (const replacement of [JSON.stringify({ version: 1, mode: "free" }), null, "{bad"]) {
    saved = JSON.stringify({ version: 1, mode: "pro" });
    await session.refresh();
    assert.equal(session.getSnapshot().mode, "pro");
    saved = replacement;
    const reading = session.refresh();
    assert.equal(session.getSnapshot().ready, true);
    await reading;
    assert.deepEqual(session.getSnapshot(), { mode: "free", ready: true, persistenceError: false });
  }
  assert.equal(writes, 0);
});

test("a delayed Pro read cannot override a newer sibling read or a local Free selection", async () => {
  for (const local of [false, true]) {
    const pending = Promise.withResolvers<"pro">();
    const started = Promise.withResolvers<void>();
    let reads = 0;
    const session = createBetaModeSession({
      async read() {
        if (reads++) return "free";
        started.resolve();
        return pending.promise;
      },
      async write() {},
    });
    const stale = session.refresh();
    await started.promise;
    if (local) await session.setMode("free");
    else await session.refresh();
    pending.resolve("pro");
    await stale;
    assert.deepEqual(session.getSnapshot(), { mode: "free", ready: true, persistenceError: false });
  }
});

test("focus preserves a failed session downgrade until a retry succeeds", async () => {
  let saved = JSON.stringify({ version: 1, mode: "pro" });
  let fail = true;
  const session = createBetaModeSession(createBetaModeStorage({
    async getItem() { return saved; },
    async setItem(_key, value) { if (fail) throw Error("read-only"); saved = value; },
  }));
  await session.refresh();
  const write = session.setMode("free");
  assert.equal(session.getSnapshot().mode, "free");
  await Promise.all([write, session.refresh()]);
  await session.refresh();
  assert.deepEqual(session.getSnapshot(), { mode: "free", ready: true, persistenceError: true });
  fail = false;
  await session.setMode("free");
  assert.deepEqual(session.getSnapshot(), { mode: "free", ready: true, persistenceError: false });
  saved = JSON.stringify({ version: 1, mode: "pro" });
  await session.refresh();
  assert.equal(session.getSnapshot().mode, "pro");
});
