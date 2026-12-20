import assert from "node:assert/strict";
import test from "node:test";
import { createStoreSession, type StorePort, type StoreReply } from "./storeSession";
import type { SubscriptionReadResult } from "./subscriptionStatus";
import { createPurchaseAccess, type PurchaseAdapter } from "./access";

function adapter(overrides: Partial<PurchaseAdapter> = {}): PurchaseAdapter {
  return {
    readVerifiedOwnership: async () => "free",
    purchase: async () => "completed",
    restore: async () => {},
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

test("startup has no assumed ownership and a completed purchase still needs verified ownership", async () => {
  const verification = deferred<"free" | "pro">();
  const access = createPurchaseAccess(adapter({ readVerifiedOwnership: () => verification.promise }));
  assert.equal(access.getSnapshot().ownership, "unknown");
  const purchase = access.purchase();
  await Promise.resolve();
  assert.equal(access.getSnapshot().status, "checking");
  assert.equal(access.getSnapshot().ownership, "unknown");
  verification.resolve("free");
  assert.equal((await purchase).ownership, "free");
});

test("cancellation, pending approval and transaction failure neither grant nor erase ownership", async () => {
  for (const initial of ["free", "pro"] as const) {
    for (const outcome of ["cancelled", "pending", "failure"] as const) {
      let reads = 0;
      const access = createPurchaseAccess(adapter({
        readVerifiedOwnership: async () => { reads++; return initial; },
        purchase: async () => { if (outcome === "failure") throw Error("Store unavailable"); return outcome; },
      }));
      await access.refresh();
      const result = await access.purchase();
      assert.equal(result.ownership, initial);
      assert.equal(result.status, outcome === "failure" ? "error" : outcome);
      assert.equal(reads, 1);
    }
  }
});

test("verification failure after purchase preserves prior ownership and supports retry", async () => {
  let fail = false;
  const access = createPurchaseAccess(adapter({
    readVerifiedOwnership: async () => { if (fail) throw Error("Offline"); return "pro"; },
  }));
  await access.refresh();
  fail = true;
  assert.deepEqual(await access.purchase(), { ownership: "pro", status: "error", error: "verification" });
  fail = false;
  assert.deepEqual(await access.refresh(), { ownership: "pro", status: "idle", error: null });
});

test("restore obtains verified ownership and authoritative revocation removes Pro without storage writes", async () => {
  let ownership: "free" | "pro" = "pro";
  let restores = 0;
  const access = createPurchaseAccess(adapter({
    readVerifiedOwnership: async () => ownership,
    restore: async () => { restores++; },
  }));
  assert.equal((await access.restore()).ownership, "pro");
  assert.equal(restores, 1);
  ownership = "free";
  assert.equal((await access.refresh()).ownership, "free");
});

test("failed restore never erases a verified Pro owner", async () => {
  const access = createPurchaseAccess(adapter({
    readVerifiedOwnership: async () => "pro",
    restore: async () => { throw Error("Store unavailable"); },
  }));
  await access.refresh();
  assert.deepEqual(await access.restore(), { ownership: "pro", status: "error", error: "restore" });
});

test("newer revocation wins over a stale ownership refresh and stale errors", async () => {
  for (const oldOutcome of ["pro", "error"] as const) {
    const old = deferred<"free" | "pro">();
    let reads = 0;
    const access = createPurchaseAccess(adapter({ readVerifiedOwnership: () => ++reads === 1 ? old.promise : Promise.resolve("free") }));
    const stale = access.refresh();
    await access.refresh();
    if (oldOutcome === "error") old.reject(Error("Old failure"));
    else old.resolve("pro");
    await stale;
    assert.deepEqual(access.getSnapshot(), { ownership: "free", status: "idle", error: null });
  }
});

test("stale purchase and restore completions cannot start a new ownership read", async () => {
  for (const operation of ["purchase", "restore"] as const) {
    const transaction = deferred<"completed">();
    let reads = 0;
    const access = createPurchaseAccess(adapter({
      readVerifiedOwnership: async () => { reads++; return "free"; },
      purchase: () => transaction.promise,
      restore: async () => { await transaction.promise; },
    }));
    const stale = access[operation]();
    await access.refresh();
    transaction.resolve("completed");
    await stale;
    assert.equal(reads, 1);
    assert.equal(access.getSnapshot().ownership, "free");
  }
});

test("malformed ownership and purchase results fail closed; snapshots cannot be edited", async () => {
  const access = createPurchaseAccess(adapter({
    readVerifiedOwnership: async () => ({ pro: true }) as unknown as "pro",
    purchase: async () => "success" as "completed",
  }));
  assert.deepEqual(await access.refresh(), { ownership: "unknown", status: "error", error: "verification" });
  assert.deepEqual(await access.purchase(), { ownership: "unknown", status: "error", error: "purchase" });
  assert.equal(Object.isFrozen(access.getSnapshot()), true);
});

const activeRecord = {
  status: "confirmed", record: {
    ownership: "pro", verification: "server", environment: "apple-production", asOf: "2026-10-08T13:10:00Z",
  },
} as const;
const freeRecord = {
  status: "confirmed", record: {
    ownership: "free", verification: "server", environment: null, asOf: "2026-10-08T13:09:00Z",
  },
} as const;
const revocation = { status: "confirmed", record: { ...freeRecord.record, asOf: "2026-10-08T13:12:00Z" } } as const;
const checkout = { kind: "purchase", plan: { id: "monthly", priceString: "$5.99", currencyCode: "USD" } } as const;
function fakePort(overrides: Partial<StorePort> = {}): StorePort {
  return { read: async () => freeRecord, run: async () => activeRecord, watch: async () => undefined, ...overrides };
}

test("production denies unknown access and disabled checkout but permits explicit restore", async () => {
  let actions = 0;
  const store = createStoreSession(fakePort({ run: async () => { actions++; return activeRecord; } }), false);
  assert.equal(store.getSnapshot().isPro, false);
  await store.refresh();
  assert.equal(store.getSnapshot().ready, true);
  assert.equal(await store.run(checkout), "disabled");
  assert.equal(actions, 0);
  assert.equal(await store.run({ kind: "restore" }), "active");
  assert.equal(actions, 1);
  assert.equal(store.getSnapshot().isPro, true);
});

test("purchase requires a confirmed Free record and must yield an active verified subscription", async () => {
  const store = createStoreSession(fakePort(), true);
  assert.equal(await store.run(checkout), "disabled");
  await store.refresh();
  assert.equal(await store.run(checkout), "active");
  assert.equal(store.getSnapshot().isPro, true);
  assert.equal(await store.run(checkout), "disabled");
  store.receive(revocation);
  assert.equal(store.getSnapshot().isPro, false);
  store.receive(activeRecord);
  assert.equal(store.getSnapshot().isPro, false);
  assert.equal(store.getSnapshot().lastConfirmed, revocation.record);
});

test("browser, unconfirmed ownership and provider errors never grant or allow checkout", async () => {
  for (const read of [
    async () => ({ status: "preview", reason: "unsupported-platform" } as const),
    async () => ({ status: "unconfirmed" } as const),
    async () => { throw Error("Private SDK message"); },
  ]) {
    const store = createStoreSession(fakePort({ read }), true);
    await store.refresh();
    assert.equal(store.getSnapshot().ready, true);
    assert.equal(store.getSnapshot().isPro, false);
    assert.equal(await store.run(checkout), "disabled");
    assert.equal(JSON.stringify(store.getSnapshot()).includes("Private"), false);
  }
});

test("a prior sandbox session cannot grant paid access after a restart", async () => {
  const sandbox = { status: "confirmed", record: { ...activeRecord.record, environment: "apple-test" } } as const;
  const sdk = fakePort({ read: async () => sandbox, run: async () => sandbox });
  const store = createStoreSession(sdk, false);
  await store.refresh();
  assert.equal(store.getSnapshot().isPro, false);
  assert.equal(await store.run({ kind: "restore" }), "active");
  await store.refresh();
  assert.equal(store.getSnapshot().isPro, true);
  const restarted = createStoreSession(sdk, false);
  await restarted.refresh();
  assert.equal(restarted.getSnapshot().isPro, false);
});

test("cancelled, pending, failed, changed and unverified checkout results never grant access", async () => {
  for (const status of ["cancelled", "pending", "failed", "changed", "unconfirmed"] as const) {
    const store = createStoreSession(fakePort({ run: async () => ({ status }) }), true);
    await store.refresh();
    assert.equal(await store.run(checkout), status);
    assert.equal(store.getSnapshot().isPro, false);
    assert.equal(store.getSnapshot().operation, null);
  }
});

test("a verified production cache can unlock offline while a late read cannot erase a revocation", async () => {
  const late = deferred<SubscriptionReadResult>();
  let reads = 0;
  const store = createStoreSession(fakePort({ read: async () => ++reads === 1 ? activeRecord : late.promise }), true);
  await store.refresh();
  assert.equal(store.getSnapshot().isPro, true);
  const refresh = store.refresh();
  store.receive(revocation);
  late.resolve(activeRecord);
  await refresh;
  assert.equal(store.getSnapshot().isPro, false);
  assert.equal(store.getSnapshot().lastConfirmed, revocation.record);
});

test("StoreKit prompts serialize and defer foreground refresh until the transaction settles", async () => {
  const purchase = deferred<StoreReply>();
  let reads = 0;
  const store = createStoreSession(fakePort({
    read: async () => ++reads === 1 ? freeRecord : activeRecord, run: async () => purchase.promise,
  }), true);
  await store.refresh();
  const started = store.run(checkout);
  assert.equal(await store.run(checkout), "busy");
  assert.equal(await store.run({ kind: "restore" }), "busy");
  await store.refresh();
  assert.equal(reads, 1);
  purchase.resolve(activeRecord);
  assert.equal(await started, "active");
  assert.equal(reads, 2);
  assert.equal(store.getSnapshot().isPro, true);
});

test("failed restore during initialization cannot leave a cold route waiting forever", async () => {
  const late = deferred<SubscriptionReadResult>();
  let reads = 0;
  const store = createStoreSession(fakePort({
    read: async () => ++reads === 1 ? late.promise : freeRecord,
    run: async () => { throw Error("No connection"); },
  }), false);
  const first = store.refresh();
  assert.equal(await store.run({ kind: "restore" }), "failed");
  late.resolve(activeRecord);
  await first;
  assert.equal(reads, 2);
  assert.equal(store.getSnapshot().ready, true);
  assert.equal(store.getSnapshot().isPro, false);
});

test("a revocation during account management outlives the next cached refresh", async () => {
  const dialog = deferred<StoreReply>();
  const store = createStoreSession(fakePort({ read: async () => activeRecord, run: () => dialog.promise }), false);
  await store.refresh();
  const manage = store.run({ kind: "manage" });
  store.receive(revocation);
  assert.equal(store.getSnapshot().operation, "manage");
  assert.equal(store.getSnapshot().isPro, false);
  dialog.resolve({ status: "managed" });
  assert.equal(await manage, "managed");
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(store.getSnapshot().lastConfirmed, revocation.record);
  assert.equal(store.getSnapshot().isPro, false);
});

test("an older callback cannot suppress a fresher read of lost access", async () => {
  for (const reply of [freeRecord, activeRecord]) {
    const next = deferred<SubscriptionReadResult>();
    const store = createStoreSession(fakePort({ read: () => next.promise }), true);
    store.receive(activeRecord);
    const reading = store.refresh();
    store.receive(reply);
    next.resolve(revocation);
    await reading;
    assert.equal(store.getSnapshot().lastConfirmed, revocation.record);
    assert.equal(store.getSnapshot().isPro, false);
  }
});

test("contradictory ownership with the same timestamp blocks Pro and repeat checkout until newer evidence", async () => {
  const tie = { ...freeRecord, record: { ...freeRecord.record, asOf: activeRecord.record.asOf } };
  for (const order of [[tie, activeRecord], [activeRecord, tie]]) {
    const store = createStoreSession(fakePort(), true);
    order.forEach(store.receive);
    store.receive(activeRecord);
    assert.equal(store.getSnapshot().isPro, false);
    assert.equal(store.getSnapshot().phase, "unconfirmed");
    assert.equal(await store.run(checkout), "disabled");
    store.receive(revocation);
    assert.equal(store.getSnapshot().phase, "confirmed");
    assert.equal(store.getSnapshot().lastConfirmed, revocation.record);
  }
});
