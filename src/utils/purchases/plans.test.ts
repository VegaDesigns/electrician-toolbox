import assert from "node:assert/strict";
import test from "node:test";
import type { RevenueCatConnectionResult } from "./connection";
import { createProPlansLoader, selectedPackage, type ProPlansSdk } from "./plans";
import { loadProPlans } from "./plansRevenueCat";

function offerings() {
  const availablePackages = [
    {
      identifier: "$rc_monthly", packageType: "MONTHLY",
      product: {
        identifier: "com.brokecoderlabs.electriciantoolbox.pro.monthly",
        subscriptionPeriod: "P1M", price: 5.99, priceString: "US$5.99", currencyCode: "USD",
      },
    },
    {
      identifier: "$rc_annual", packageType: "ANNUAL",
      product: {
        identifier: "com.brokecoderlabs.electriciantoolbox.pro.annual",
        subscriptionPeriod: "P1Y", price: 49.99, priceString: "US$49.99", currencyCode: "USD",
      },
    },
  ];
  return { all: { default: { identifier: "default", availablePackages } }, current: null };
}

const configured = async (): Promise<RevenueCatConnectionResult> => ({ status: "configured-locally" });
function loaderFor(value: unknown) {
  return createProPlansLoader(configured, async () => ({ getOfferings: async () => value }));
}

test("approved default plans keep localized store strings and a stable monthly/annual order", async () => {
  const data = offerings();
  data.all.default.availablePackages.reverse();
  data.all.default.availablePackages[0].product.priceString = "49,99\u00a0$US";
  data.all.default.availablePackages[1].product.priceString = "5,99\u00a0$US";
  const result = await loaderFor(data)();
  assert.deepEqual(result, { status: "ready", plans: [
    { id: "monthly", priceString: "5,99\u00a0$US", currencyCode: "USD" },
    { id: "annual", priceString: "49,99\u00a0$US", currencyCode: "USD" },
  ] });
  if (result.status === "ready") {
    assert.equal(Object.isFrozen(result.plans), true);
    assert.equal(Object.isFrozen(result.plans[0]), true);
  }
});

test("a targeted current offering cannot replace the explicitly reviewed default", async () => {
  const data = offerings();
  const other = { ...data.all.default, identifier: "another-offering", availablePackages: [] };
  const result = await loaderFor({ ...data, current: other, all: { ...data.all, another: other } })();
  assert.equal(result.status, "ready");
  assert.deepEqual(await loaderFor({ all: {}, current: data.all.default })(), { status: "unavailable" });
});

test("missing, duplicate, extra and wrong product/period mappings cannot become paid plans", async () => {
  const invalid: unknown[] = [null, {}, { all: {} }, { all: { default: null } }];
  const mutations: ((value: ReturnType<typeof offerings>) => void)[] = [
    value => { value.all.default.identifier = "unexpected"; },
    value => { value.all.default.availablePackages.pop(); },
    value => { value.all.default.availablePackages.push(value.all.default.availablePackages[0]); },
    value => { value.all.default.availablePackages[1] = value.all.default.availablePackages[0]; },
    value => { value.all.default.availablePackages[0].identifier = "$rc_lifetime"; },
    value => { value.all.default.availablePackages[0].packageType = "ANNUAL"; },
    value => { value.all.default.availablePackages[0].product.identifier = "monthly"; },
    value => { value.all.default.availablePackages[1].product.identifier = "com.brokecoderlabs.electriciantoolbox.pro.monthly"; },
    value => { value.all.default.availablePackages[1].product.identifier += ":monthly"; },
    value => { value.all.default.availablePackages[0].product.subscriptionPeriod = "P1Y"; },
    value => { value.all.default.availablePackages[1].product.subscriptionPeriod = "P1M"; },
  ];
  for (const mutate of mutations) { const data = offerings(); mutate(data); invalid.push(data); }
  for (const data of invalid) assert.deepEqual(await loaderFor(data)(), { status: "unavailable" });
});

test("malformed prices and mismatched currencies have no hardcoded fallback", async () => {
  const edits: Record<string, unknown>[] = [
    { price: 0 }, { price: -1 }, { price: NaN }, { price: Infinity }, { price: "5.99" },
    { priceString: "" }, { priceString: " \u00a0" }, { priceString: null },
    { currencyCode: "" }, { currencyCode: " " }, { currencyCode: null }, { currencyCode: "CAD" },
    { subscriptionPeriod: null },
  ];
  for (const edit of edits) {
    const data = offerings();
    Object.assign(data.all.default.availablePackages[0].product, edit);
    assert.deepEqual(await loaderFor(data)(), { status: "unavailable" });
  }
  const data = offerings();
  data.all.default.availablePackages[0].product.priceString = "US$7.25";
  data.all.default.availablePackages[0].product.price = 7.25;
  const result = await loaderFor(data)();
  assert.equal(result.status, "ready");
  if (result.status === "ready") assert.equal(result.plans[0].priceString, "US$7.25");
});

test("platform previews and bad/missing keys stop before loading the SDK", async () => {
  const cases: { connection: RevenueCatConnectionResult; expected: unknown }[] = [
    { connection: { status: "skipped", reason: "unsupported-platform" }, expected: { status: "preview", reason: "unsupported-platform" } },
    { connection: { status: "skipped", reason: "expo-go" }, expected: { status: "preview", reason: "expo-go" } },
    { connection: { status: "skipped", reason: "missing-key" }, expected: { status: "unavailable" } },
    { connection: { status: "skipped", reason: "invalid-apple-key" }, expected: { status: "unavailable" } },
    { connection: { status: "unavailable" }, expected: { status: "unavailable" } },
  ];
  for (const entry of cases) {
    let loads = 0;
    const load = createProPlansLoader(async () => entry.connection, async () => { loads++; return { getOfferings: async () => offerings() }; });
    assert.deepEqual(await load(), entry.expected);
    assert.equal(loads, 0);
  }
  assert.deepEqual(await loadProPlans(), { status: "preview", reason: "unsupported-platform" });
});

test("SDK loading waits for initialization and already configured instances can read plans", async () => {
  let resolve!: (result: RevenueCatConnectionResult) => void;
  let loads = 0;
  const initialize = () => new Promise<RevenueCatConnectionResult>(done => { resolve = done; });
  const load = createProPlansLoader(initialize, async () => { loads++; return { getOfferings: async () => offerings() }; });
  const pending = load();
  assert.equal(loads, 0);
  resolve({ status: "already-configured-locally" });
  assert.equal((await pending).status, "ready");
  assert.equal(loads, 1);
});

test("connection, SDK and store failures expose no raw errors and remain retryable", async () => {
  const sensitiveError = Error("Private provider detail must not reach the screen");
  const failures: [() => Promise<RevenueCatConnectionResult>, () => Promise<ProPlansSdk>][] = [
    [async () => { throw sensitiveError; }, async () => ({ getOfferings: async () => offerings() })],
    [configured, async () => { throw sensitiveError; }],
    [configured, async () => ({ getOfferings: async () => { throw sensitiveError; } })],
  ];
  for (const [initialize, sdk] of failures) {
    const result = await createProPlansLoader(initialize, sdk)();
    assert.deepEqual(result, { status: "unavailable" });
    assert.equal(JSON.stringify(result).includes(sensitiveError.message), false);
  }
  let reads = 0;
  const retry = createProPlansLoader(configured, async () => ({
    async getOfferings() { if (++reads === 1) throw sensitiveError; return offerings(); },
  }));
  assert.deepEqual(await retry(), { status: "unavailable" });
  assert.equal((await retry()).status, "ready");
  assert.equal(reads, 2);
});

test("checkout requires matching current package, currency and exact displayed localized price", () => {
  const data = offerings();
  const annual = { id: "annual", priceString: "US$49.99", currencyCode: "USD" } as const;
  assert.equal(selectedPackage(data, annual), data.all.default.availablePackages[1]);
  assert.equal(selectedPackage(data, { ...annual, currencyCode: "CAD" }), null);
  assert.equal(selectedPackage(data, { ...annual, priceString: "US$39.99" }), null);
  assert.equal(selectedPackage(data, { ...annual, id: "monthly" }), null);
  data.all.default.availablePackages[1].product.identifier = "unknown.product";
  assert.equal(selectedPackage(data, annual), null);
});
