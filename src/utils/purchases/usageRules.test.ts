import assert from "node:assert/strict";
import test from "node:test";
import { getUsageDecision, type UsageRequest, type UsageResource } from "./usageRules";

const resources = ["workpad-pin", "active-list"] as const;
const ownerships = ["free", "pro", "unknown"] as const;
const increase = (resource: UsageResource, currentCount: number, ownership: UsageRequest["ownership"] = "free") =>
  getUsageDecision({ resource, currentCount, ownership, intent: "increase-usage" });

test("Free can add its third pin, while a fourth pin requires Pro", () => {
  for (const count of [0, 1, 2]) assert.equal(increase("workpad-pin", count), "allowed");
  for (const count of [3, 4, 20]) assert.equal(increase("workpad-pin", count), "pro-required");
});

test("Free allows a first active list, then requires Pro for additional active lists", () => {
  assert.equal(increase("active-list", 0), "allowed");
  for (const count of [1, 2, 12]) assert.equal(increase("active-list", count), "pro-required");
});

test("Pro has no additional commercial quota for valid pin and active-list counts", () => {
  for (const resource of resources) for (const count of [0, 1, 3, 100]) {
    assert.equal(increase(resource, count, "pro"), "allowed");
  }
});

test("unverified access keeps the Free allowance available without assuming Pro or confirmed Free", () => {
  for (const count of [0, 1, 2]) assert.equal(increase("workpad-pin", count, "unknown"), "allowed");
  assert.equal(increase("active-list", 0, "unknown"), "allowed");
  for (const [resource, count] of [["workpad-pin", 3], ["active-list", 1]] as const) {
    assert.equal(increase(resource, count, "unknown"), "verification-required");
    assert.equal(increase(resource, count + 10, "unknown"), "verification-required");
  }
});

test("existing work and recovery stay available regardless of ownership or above-limit usage", () => {
  for (const resource of resources) for (const ownership of ownerships) {
    // Existing-work intent deliberately needs no usage count or subscription verification.
    assert.equal(getUsageDecision({ resource, ownership, intent: "existing-work" }), "allowed");
  }
  // After Pro -> Free, the extra saved pins/lists remain usable; only new activity is limited.
  for (const resource of resources) {
    assert.equal(increase(resource, 8, "pro"), "allowed");
    assert.equal(getUsageDecision({ resource, ownership: "free", intent: "existing-work" }), "allowed");
    assert.equal(increase(resource, 8, "free"), "pro-required");
  }
});

test("invalid counts cannot grant new usage even for Pro", () => {
  for (const resource of resources) for (const ownership of ownerships) {
    for (const count of [-1, 0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, "0", null, undefined]) {
      const request = { resource, ownership, intent: "increase-usage", currentCount: count } as unknown as UsageRequest;
      assert.equal(getUsageDecision(request), "invalid-input");
    }
  }
});

test("malformed requests cannot enable a different feature or assume paid ownership", () => {
  for (const request of [
    null, undefined, "pro", {},
    { resource: "toString", ownership: "pro", intent: "increase-usage", currentCount: 0 },
    { resource: "quiz", ownership: "pro", intent: "existing-work" },
    { resource: "workpad-pin", ownership: "paid", intent: "increase-usage", currentCount: 0 },
    { resource: "active-list", ownership: "pro", intent: "buy", currentCount: 0 },
  ]) assert.equal(getUsageDecision(request as UsageRequest), "invalid-input");
});

test("evaluating a frozen request has no mutation, retained ownership or stale counter state", () => {
  const request = Object.freeze({ resource: "workpad-pin", ownership: "free", intent: "increase-usage", currentCount: 3 } as const);
  assert.equal(getUsageDecision(request), "pro-required");
  assert.equal(increase("workpad-pin", 3, "pro"), "allowed");
  assert.equal(getUsageDecision(request), "pro-required");
  // Unpinning frees capacity; evaluating a later counter never reuses the previous decision.
  assert.equal(getUsageDecision({ ...request, currentCount: 2 }), "allowed");
  assert.equal(getUsageDecision(request), "pro-required");
  assert.deepEqual(request, { resource: "workpad-pin", ownership: "free", intent: "increase-usage", currentCount: 3 });
});
