import assert from "node:assert/strict";
import test from "node:test";
import { createRevenueCatConnection, type RevenueCatConnectionConfiguration, type RevenueCatConnectionSdk } from "./connection";
import { initializeRevenueCatConnection } from "./revenueCat";

const ios = { platform: "ios", isExpoGo: false, applePublicSdkKey: "appl_connectionTest" };
function fakeSdk() {
  let configured = false;
  const configurations: RevenueCatConnectionConfiguration[] = [];
  const sdk: RevenueCatConnectionSdk = {
    isConfigured: async () => configured,
    configure(configuration) { configurations.push(configuration); configured = true; },
  };
  return { sdk, configurations };
}

test("unsupported platforms and Expo Go do not load a native or preview SDK", async () => {
  for (const environment of [
    { ...ios, platform: "web" }, { ...ios, platform: "android" },
    { ...ios, platform: "windows" }, { ...ios, isExpoGo: true },
  ]) {
    let loads = 0;
    const start = createRevenueCatConnection(environment, async () => { loads++; return fakeSdk().sdk; });
    assert.deepEqual(await start(), { status: "skipped", reason: environment.isExpoGo ? "expo-go" : "unsupported-platform" });
    assert.equal(loads, 0);
  }
});

test("missing and non-Apple keys cannot initialize a customer or Test Store connection", async () => {
  for (const key of [undefined, "", "test_sample", "goog_sample", "sk_sample", "appl_", "appl_key with spaces", " appl_key"]) {
    let loads = 0;
    const start = createRevenueCatConnection({ ...ios, applePublicSdkKey: key }, async () => { loads++; return fakeSdk().sdk; });
    assert.deepEqual(await start(), { status: "skipped", reason: key ? "invalid-apple-key" : "missing-key" });
    assert.equal(loads, 0);
  }
});

test("concurrent starts and repeated mounts share one initialization and generated SDK identity", async () => {
  const fake = fakeSdk();
  let resolve!: (sdk: RevenueCatConnectionSdk) => void;
  let loads = 0;
  const start = createRevenueCatConnection(ios, () => { loads++; return new Promise(done => { resolve = done; }); });
  const first = start(), second = start();
  assert.equal(first, second);
  assert.equal(loads, 1);
  resolve(fake.sdk);
  assert.deepEqual(await first, { status: "configured-locally" });
  assert.equal(start(), first);
  assert.equal(fake.configurations.length, 1);
  assert.deepEqual(fake.configurations[0], {
    apiKey: ios.applePublicSdkKey,
    diagnosticsEnabled: false,
    automaticDeviceIdentifierCollectionEnabled: false,
    shouldShowInAppMessagesAutomatically: false,
    entitlementVerificationMode: "INFORMATIONAL",
  });
});

test("an existing native instance is not reconfigured after a remount or refresh", async () => {
  let configurations = 0;
  const start = createRevenueCatConnection(ios, async () => ({
    isConfigured: async () => true,
    configure() { configurations++; },
  }));
  assert.deepEqual(await start(), { status: "already-configured-locally" });
  await start();
  assert.equal(configurations, 0);
});

test("missing native SDK and local configuration failures resolve safely without an ownership result", async () => {
  const sensitiveError = new Error("Do not expose identifiers or configuration details");
  const loaders: (() => Promise<RevenueCatConnectionSdk>)[] = [
    async () => { throw sensitiveError; },
    async () => ({ isConfigured: async () => { throw sensitiveError; }, configure() {} }),
    async () => ({ isConfigured: async () => false, configure() { throw sensitiveError; } }),
    async () => ({ isConfigured: async () => false, configure() {} }),
  ];
  for (const load of loaders) {
    const start = createRevenueCatConnection(ios, load);
    const result = await start();
    assert.deepEqual(result, { status: "unavailable" });
    assert.equal(Object.hasOwn(result, "ownership"), false);
    assert.equal(JSON.stringify(result).includes(sensitiveError.message), false);
    assert.equal(start(), start());
  }
});

test("Retry after transient startup failure can initialize once and resumes sharing success", async () => {
  let loads = 0;
  const fake = fakeSdk();
  const start = createRevenueCatConnection(ios, async () => {
    if (++loads === 1) throw Error("Unavailable at startup");
    return fake.sdk;
  });
  const first = start();
  assert.equal(first, start());
  assert.equal((await first).status, "unavailable");
  const retry = start();
  assert.equal(retry, start());
  assert.equal((await retry).status, "configured-locally");
  assert.equal(start(), retry);
  assert.equal(loads, 2);
  assert.equal(fake.configurations.length, 1);
});

test("the web/static entry point remains a shared unsupported-platform result", async () => {
  const first = initializeRevenueCatConnection();
  assert.equal(initializeRevenueCatConnection(), first);
  assert.deepEqual(await first, { status: "skipped", reason: "unsupported-platform" });
});
