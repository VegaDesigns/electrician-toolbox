import assert from "node:assert/strict";
import test from "node:test";
import type { RevenueCatConnectionResult } from "./connection";
import { createSubscriptionStatusReader, type SubscriptionStatusSdk } from "./subscriptionStatus";
import { readSubscriptionStatus } from "./subscriptionStatusRevenueCat";

const asOf = "2026-11-07T11:55:00.000Z";
const now = () => Date.parse("2026-11-07T12:00:00.000Z");
const configured = async (): Promise<RevenueCatConnectionResult> => ({ status: "configured-locally" });
function customerInfo(active = true, isSandbox = true, verification = "VERIFIED") {
  const entitlement = {
    identifier: "wiriq_pro", isActive: active, verification, store: "APP_STORE",
    productIdentifier: "com.brokecoderlabs.electriciantoolbox.pro.monthly", isSandbox,
    willRenew: true, expirationDate: "2026-12-07T11:55:00.000Z",
    billingIssueDetectedAt: null as string | null,
  };
  return {
    requestDate: asOf, originalAppUserId: "private-customer-not-for-the-screen",
    entitlements: { verification, all: { wiriq_pro: entitlement }, active: active ? { wiriq_pro: entitlement } : {} },
  };
}
function readerFor(value: unknown) {
  return createSubscriptionStatusReader(configured, async () => ({ getCustomerInfo: async () => value }), now);
}

test("verified absence confirms Free without inventing store provenance or returning private customer fields", async () => {
  const data = { requestDate: asOf, originalAppUserId: "private-id", entitlements: { verification: "VERIFIED", all: {}, active: {} } };
  assert.deepEqual(await readerFor(data)(), { status: "confirmed", record: { ownership: "free", asOf, verification: "server", environment: null } });
});

test("both approved Apple products report Pro with the correct test/production and verification provenance", async () => {
  for (const product of ["monthly", "annual"]) for (const isSandbox of [true, false]) for (const verification of ["VERIFIED", "VERIFIED_ON_DEVICE"]) {
    const data = customerInfo(true, isSandbox, verification);
    data.entitlements.all.wiriq_pro.productIdentifier = `com.brokecoderlabs.electriciantoolbox.pro.${product}`;
    const result = await readerFor(data)();
    assert.deepEqual(result, { status: "confirmed", record: {
      ownership: "pro", asOf, verification: verification === "VERIFIED" ? "server" : "device",
      environment: isSandbox ? "apple-test" : "apple-production",
    } });
    if (result.status === "confirmed") assert.equal(Object.isFrozen(result.record), true);
  }
});

test("verified inactive records confirm Free and preserve known Apple provenance", async () => {
  assert.deepEqual(await readerFor(customerInfo(false, false))(), { status: "confirmed", record: {
    ownership: "free", asOf, verification: "server", environment: "apple-production",
  } });
  const otherStore = customerInfo(false);
  otherStore.entitlements.all.wiriq_pro.store = "PROMOTIONAL";
  otherStore.entitlements.all.wiriq_pro.productIdentifier = "rc_promo";
  assert.deepEqual(await readerFor(otherStore)(), { status: "confirmed", record: {
    ownership: "free", asOf, verification: "server", environment: null,
  } });
});

test("collection or target verification failures and NOT_REQUESTED never become Free or Pro", async () => {
  for (const verification of ["FAILED", "NOT_REQUESTED", "unknown", ""]) {
    const collection = customerInfo(); collection.entitlements.verification = verification;
    const target = customerInfo(); target.entitlements.all.wiriq_pro.verification = verification;
    const inactive = customerInfo(false); inactive.entitlements.all.wiriq_pro.verification = verification;
    const empty = { requestDate: asOf, entitlements: { verification, all: {}, active: {} } };
    for (const data of [collection, target, inactive, empty]) assert.deepEqual(await readerFor(data)(), { status: "unconfirmed" });
  }
});

test("an on-device verification component is never presented as server-only verification", async () => {
  const data = customerInfo();
  data.entitlements.verification = "VERIFIED_ON_DEVICE";
  const result = await readerFor(data)();
  assert.equal(result.status, "confirmed");
  if (result.status === "confirmed") assert.equal(result.record.verification, "device");
});

test("cancelled renewal and billing grace respect SDK isActive instead of applying a raw expiration cutoff", async () => {
  const data = customerInfo();
  data.entitlements.all.wiriq_pro.willRenew = false;
  data.entitlements.all.wiriq_pro.expirationDate = "2026-11-06T11:55:00.000Z";
  data.entitlements.all.wiriq_pro.billingIssueDetectedAt = "2026-11-06T11:55:00.000Z";
  const result = await readerFor(data)();
  assert.equal(result.status, "confirmed");
  if (result.status === "confirmed") assert.equal(result.record.ownership, "pro");
});

test("active Test Store, promotional, other-store and unexpected-product records are not Apple Pro proof", async () => {
  for (const store of ["TEST_STORE", "PROMOTIONAL", "PLAY_STORE", "", "UNKNOWN_STORE"]) {
    const data = customerInfo(); data.entitlements.all.wiriq_pro.store = store;
    assert.deepEqual(await readerFor(data)(), { status: "unconfirmed" });
  }
  for (const product of ["monthly", "com.brokecoderlabs.electriciantoolbox.pro.annual:monthly", "rc_promo"]) {
    const data = customerInfo(); data.entitlements.all.wiriq_pro.productIdentifier = product;
    assert.deepEqual(await readerFor(data)(), { status: "unconfirmed" });
  }
  const malformed = customerInfo();
  Object.assign(malformed.entitlements.all.wiriq_pro, { isSandbox: "false" });
  assert.deepEqual(await readerFor(malformed)(), { status: "unconfirmed" });
});

test("as-of stays the cached response date; malformed or future request dates are unconfirmed", async () => {
  const old = customerInfo(); old.requestDate = "2025-01-01T00:00:00Z";
  const result = await readerFor(old)();
  assert.equal(result.status, "confirmed");
  if (result.status === "confirmed") assert.equal(result.record.asOf, old.requestDate);
  for (const requestDate of ["", "2026", "not-a-date", "2026-11-07T12:00:01Z", "2026-13-01T00:00:00Z", "2026-02-30T00:00:00Z", "2026-11-06T24:00:00Z"]) {
    const data = customerInfo(); data.requestDate = requestDate;
    assert.deepEqual(await readerFor(data)(), { status: "unconfirmed" });
  }
});

test("malformed and inconsistent entitlement maps produce no ownership decision", async () => {
  const invalid: unknown[] = [null, {}, { requestDate: asOf }, { requestDate: asOf, entitlements: { verification: "VERIFIED", all: [], active: {} } }];
  const missingAll = customerInfo();
  invalid.push({ ...missingAll, entitlements: { ...missingAll.entitlements, all: {} } });
  const missingActive = customerInfo();
  invalid.push({ ...missingActive, entitlements: { ...missingActive.entitlements, active: {} } });
  const inactiveInActive = customerInfo(false);
  invalid.push({ ...inactiveInActive, entitlements: { ...inactiveInActive.entitlements, active: inactiveInActive.entitlements.all } });
  const mismatch = customerInfo();
  invalid.push({ ...mismatch, entitlements: { ...mismatch.entitlements, active: { wiriq_pro: { ...mismatch.entitlements.all.wiriq_pro, isSandbox: false } } } });
  const invalidTarget = customerInfo(); invalidTarget.entitlements.all.wiriq_pro.identifier = "other_pro"; invalid.push(invalidTarget);
  for (const data of invalid) assert.deepEqual(await readerFor(data)(), { status: "unconfirmed" });
});

test("preview environments and unavailable configuration stop before loading the SDK", async () => {
  const cases: { connection: RevenueCatConnectionResult; expected: unknown }[] = [
    { connection: { status: "skipped", reason: "unsupported-platform" }, expected: { status: "preview", reason: "unsupported-platform" } },
    { connection: { status: "skipped", reason: "expo-go" }, expected: { status: "preview", reason: "expo-go" } },
    { connection: { status: "skipped", reason: "missing-key" }, expected: { status: "unconfirmed" } },
    { connection: { status: "skipped", reason: "invalid-apple-key" }, expected: { status: "unconfirmed" } },
    { connection: { status: "unavailable" }, expected: { status: "unconfirmed" } },
  ];
  for (const entry of cases) {
    let loads = 0;
    const read = createSubscriptionStatusReader(async () => entry.connection, async () => { loads++; return { getCustomerInfo: async () => customerInfo() }; }, now);
    assert.deepEqual(await read(), entry.expected);
    assert.equal(loads, 0);
  }
  assert.deepEqual(await readSubscriptionStatus(), { status: "preview", reason: "unsupported-platform" });
});

test("customer reads wait for startup and failures expose no private details or false Free fallback", async () => {
  let resolve!: (result: RevenueCatConnectionResult) => void;
  let loads = 0;
  const initialize = () => new Promise<RevenueCatConnectionResult>(done => { resolve = done; });
  const read = createSubscriptionStatusReader(initialize, async () => { loads++; return { getCustomerInfo: async () => customerInfo() }; }, now);
  const pending = read(); assert.equal(loads, 0);
  resolve({ status: "already-configured-locally" });
  assert.equal((await pending).status, "confirmed"); assert.equal(loads, 1);
  const sensitiveError = Error("Private customer/transaction details");
  const failures: [() => Promise<RevenueCatConnectionResult>, () => Promise<SubscriptionStatusSdk>][] = [
    [async () => { throw sensitiveError; }, async () => ({ getCustomerInfo: async () => customerInfo() })],
    [configured, async () => { throw sensitiveError; }],
    [configured, async () => ({ getCustomerInfo: async () => { throw sensitiveError; } })],
  ];
  for (const [connection, sdk] of failures) assert.deepEqual(await createSubscriptionStatusReader(connection, sdk, now)(), { status: "unconfirmed" });
});

test("Retry performs another read without changing the previously returned confirmed record", async () => {
  let reads = 0;
  const read = createSubscriptionStatusReader(configured, async () => ({
    async getCustomerInfo() { if (++reads === 2) throw Error("Offline"); return customerInfo(); },
  }), now);
  const confirmed = await read();
  assert.deepEqual(await read(), { status: "unconfirmed" });
  assert.equal(confirmed.status, "confirmed");
  if (confirmed.status === "confirmed") assert.equal(confirmed.record.ownership, "pro");
  assert.equal((await read()).status, "confirmed"); assert.equal(reads, 3);
});
