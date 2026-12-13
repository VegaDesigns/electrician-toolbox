import assert from "node:assert/strict";
import test from "node:test";
import type { SubscriptionRecord } from "../../utils/purchases/subscriptionStatus";
import { initialSubscriptionStatus, subscriptionStatusReducer as reduce } from "./subscriptionStatusState";

const pro: SubscriptionRecord = Object.freeze({ ownership: "pro", asOf: "2026-11-07T16:00:00.000Z", verification: "server", environment: "apple-test" });
const free: SubscriptionRecord = Object.freeze({ ownership: "free", asOf: "2026-11-07T16:01:00.000Z", verification: "server", environment: null });

test("initial and browser preview states never imply a real subscription", () => {
  assert.deepEqual(initialSubscriptionStatus, { requestId: 0, phase: "checking", lastConfirmed: null });
  const preview = reduce(initialSubscriptionStatus, { type: "result", requestId: 0, result: { status: "preview", reason: "unsupported-platform" } });
  assert.equal(preview.phase, "preview");
  assert.equal(preview.lastConfirmed, null);
});

test("a failed retry preserves the previous verified record as history, without a new date or Free result", () => {
  const confirmed = reduce(initialSubscriptionStatus, { type: "result", requestId: 0, result: { status: "confirmed", record: pro } });
  const checking = reduce(confirmed, { type: "retry" });
  assert.equal(checking.phase, "checking");
  assert.equal(checking.lastConfirmed, pro);
  const failed = reduce(checking, { type: "result", requestId: 1, result: { status: "unconfirmed" } });
  assert.equal(failed.phase, "unconfirmed");
  assert.equal(failed.lastConfirmed, pro);
  assert.equal(failed.lastConfirmed?.asOf, "2026-11-07T16:00:00.000Z");
});

test("a late old request cannot replace a newer confirmed Free or Pro result", () => {
  const second = reduce(initialSubscriptionStatus, { type: "retry" });
  const confirmed = reduce(second, { type: "result", requestId: 1, result: { status: "confirmed", record: free } });
  assert.equal(reduce(confirmed, { type: "result", requestId: 0, result: { status: "confirmed", record: pro } }), confirmed);
  assert.equal(reduce(confirmed, { type: "result", requestId: 0, result: { status: "unconfirmed" } }), confirmed);
  const third = reduce(confirmed, { type: "retry" });
  assert.equal(reduce(third, { type: "result", requestId: 1, result: { status: "confirmed", record: pro } }), third);
});

test("an older cached snapshot stays unconfirmed instead of replacing a newer record", () => {
  const latest = reduce(initialSubscriptionStatus, { type: "result", requestId: 0, result: { status: "confirmed", record: free } });
  const checking = reduce(latest, { type: "retry" });
  const stale = reduce(checking, { type: "result", requestId: 1, result: { status: "confirmed", record: pro } });
  assert.equal(stale.phase, "unconfirmed");
  assert.equal(stale.lastConfirmed, free);
});

test("successful retry replaces history with the accepted SDK record without mutating state", () => {
  const first = Object.freeze(reduce(initialSubscriptionStatus, { type: "result", requestId: 0, result: { status: "confirmed", record: pro } }));
  const retry = reduce(first, { type: "retry" });
  const next = reduce(retry, { type: "result", requestId: 1, result: { status: "confirmed", record: free } });
  assert.equal(next.phase, "confirmed");
  assert.equal(next.lastConfirmed, free);
  assert.equal(first.lastConfirmed, pro);
  assert.equal(first.requestId, 0);
});
