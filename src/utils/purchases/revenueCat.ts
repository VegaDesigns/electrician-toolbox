import type { RevenueCatConnectionResult } from "./connection";

// Web/static exports never import the native SDK or create a simulated customer.
const skipped: Promise<RevenueCatConnectionResult> = Promise.resolve({ status: "skipped", reason: "unsupported-platform" });
export function initializeRevenueCatConnection(): Promise<RevenueCatConnectionResult> {
  return skipped;
}
