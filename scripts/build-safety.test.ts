import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { checkBuildProfile } from "./build-policy";

const load = createRequire(import.meta.url);
const root = dirname(load.resolve("../package.json"));
const profiles = load("../eas.json").build;
const flagName = "EXPO_PUBLIC_WIRIQ_FIELD_TEST";
const decode = load("../src/utils/queryDecoder.js") as (component: string) => string;

test("only production invokes the public release gate in EAS", () => {
  assert.equal(load("../package.json").scripts["eas-build-post-install"], "tsx scripts/check-release.ts --eas");
  for (const [name, flag] of [["production", "0"], ["fieldtest", "1"], ["preview", undefined]] as const) {
    const env = { EAS_BUILD: "true", EAS_BUILD_PROFILE: name, [flagName]: flag };
    const result = checkBuildProfile(profiles, env, true);
    assert.deepEqual(result, { publicRelease: name === "production", errors: [] });
  }
  assert.deepEqual(checkBuildProfile(profiles, {}, false), { publicRelease: true, errors: [] });
  assert.ok(checkBuildProfile(profiles, { [flagName]: "1" }, false).errors.length);
  assert.ok(checkBuildProfile(profiles, { EAS_BUILD: "true" }, true).errors.length);
});

test("EAS detects absent or conflicting field-test flags and crossed channels", () => {
  for (const [name, flag] of [["production", "0"], ["fieldtest", "1"]] as const) {
    const opposite = name === "production" ? "fieldtest" : "production";
    const env = { EAS_BUILD_PROFILE: name, [flagName]: flag };
    for (const invalid of [undefined, "true", flag === "0" ? "1" : "0"]) {
      assert.ok(checkBuildProfile(profiles, { ...env, [flagName]: invalid }, true).errors.length);
      const wrongConfig = { ...profiles, [name]: { ...profiles[name], env: { [flagName]: invalid } } };
      assert.ok(checkBuildProfile(wrongConfig, env, true).errors.length);
    }
    const crossed = { ...profiles, [name]: { ...profiles[name], channel: opposite } };
    assert.ok(checkBuildProfile(crossed, env, true).errors.length);
  }
});

test("the query adapter handles encoded characters and query spaces exactly once", () => {
  for (const s of ["", "job 42", "A+B", "2/0 #4 & ½″", "Δ tensión", "🧰", "%20", "%C3%A9", "x+y=z?"]) {
    assert.equal(decode(encodeURIComponent(s)), s);
  }
  assert.equal(decode("a+b%2Bc"), "a b+c");
  assert.equal(decode("espa%c3%b1ol"), "español");
  assert.equal(decode("%252Fpanel-colors"), "%2Fpanel-colors");
});

test("a typo in one escape leaves intact characters readable without decoding twice", () => {
  assert.equal(decode("Caja%20A%"), "Caja A%");
  assert.equal(decode("Jos%C3%A9%2G%2520%23%34"), "José%2G%20#4");
  assert.equal(decode("5%E2%80%B3%20%E2"), "5″ %E2");
  assert.equal(decode("tool%F0%9F%A7%B0%"), "tool🧰%");
});

test("Metro isolates purchase adapters and caches, and scopes the query decoder in each build mode", () => {
  const previous = process.env.EXPO_PUBLIC_WIRIQ_FIELD_TEST;
  const metro = load.resolve("../metro.config.js");
  const router = load.resolve("expo-router");
  const origin = load.resolve("query-string", { paths: [dirname(router)] });
  const betaEntry = resolve(root, "src/beta/index.ts");
  const betaDisabled = resolve(root, "src/beta/disabled.tsx");
  const resolveRequest = (_ctx: unknown, request: string) => ({
    type: "sourceFile", filePath: request === "../beta" ? betaEntry : request,
  });
  const context = { originModulePath: origin, resolveRequest };
  try {
    const cacheVersions = new Set<string>();
    for (const flag of ["1", "0"]) {
      process.env.EXPO_PUBLIC_WIRIQ_FIELD_TEST = flag;
      delete load.cache[metro];
      const request = load(metro).resolver.resolveRequest;
      cacheVersions.add(load(metro).cacheVersion);
      for (const adapter of ["store", "plansRevenueCat", "subscriptionStatusRevenueCat", "revenueCat"]) {
        const billing = resolve(root, "src/utils/purchases", adapter + ".native.ts");
        const inert = resolve(root, "src/utils/purchases", adapter + ".ts");
        assert.equal(request(context, billing, "ios").filePath, flag === "1" ? inert : billing);
      }
      for (const platform of ["ios", "android", "web"]) {
        assert.equal(request(context, "decode-uri-component", platform).filePath, load.resolve("../src/utils/queryDecoder.js"));
        assert.equal(request({ ...context, originModulePath: router }, "decode-uri-component", platform).filePath, "decode-uri-component");
        assert.equal(request(context, "../beta", platform).filePath, flag === "1" ? betaEntry : betaDisabled);
        assert.equal(request(context, "other", platform).filePath, "other");
      }
    }
    assert.equal(cacheVersions.size, 2);
  } finally {
    delete load.cache[metro];
    if (previous === undefined) delete process.env.EXPO_PUBLIC_WIRIQ_FIELD_TEST;
    else process.env.EXPO_PUBLIC_WIRIQ_FIELD_TEST = previous;
  }
});
