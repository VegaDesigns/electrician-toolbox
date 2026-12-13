import type { RevenueCatConnectionResult } from "./connection";

export type SubscriptionRecord = Readonly<{
  ownership: "free" | "pro";
  asOf: string;
  verification: "server" | "device";
  environment: "apple-test" | "apple-production" | null;
}>;
export type SubscriptionReadResult = Readonly<
  | { status: "confirmed"; record: SubscriptionRecord }
  | { status: "unconfirmed" }
  | { status: "preview"; reason: "unsupported-platform" | "expo-go" }
>;

/** This read-only port cannot buy, restore, alter attributes or invalidate the SDK cache. */
export type SubscriptionStatusSdk = { getCustomerInfo(): Promise<unknown> };
type Verification = SubscriptionRecord["verification"];
type Entitlement = Readonly<{
  isActive: boolean;
  verification: Verification;
  store: string;
  productIdentifier: string;
  isSandbox: boolean;
}>;
const entitlementId = "wiriq_pro";
const appleProducts = new Set([
  "com.brokecoderlabs.electriciantoolbox.pro.monthly",
  "com.brokecoderlabs.electriciantoolbox.pro.annual",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function verificationOf(value: unknown): Verification | null {
  if (value === "VERIFIED") return "server";
  if (value === "VERIFIED_ON_DEVICE") return "device";
  return null;
}
function readEntitlement(value: unknown): Entitlement | null {
  if (!isRecord(value) || value.identifier !== entitlementId || typeof value.isActive !== "boolean") return null;
  const verification = verificationOf(value.verification);
  if (!verification || typeof value.store !== "string" || !value.store.trim()
    || typeof value.productIdentifier !== "string" || !value.productIdentifier.trim()
    || typeof value.isSandbox !== "boolean") return null;
  return {
    isActive: value.isActive, verification, store: value.store,
    productIdentifier: value.productIdentifier, isSandbox: value.isSandbox,
  };
}
function isKnownAppleRecord(entitlement: Entitlement): boolean {
  return entitlement.store === "APP_STORE" && appleProducts.has(entitlement.productIdentifier);
}
function environmentOf(entitlement: Entitlement): SubscriptionRecord["environment"] {
  return isKnownAppleRecord(entitlement) ? entitlement.isSandbox ? "apple-test" : "apple-production" : null;
}
function combinedVerification(collection: Verification, entitlement?: Verification): Verification {
  return collection === "device" || entitlement === "device" ? "device" : "server";
}
function validRequestDate(value: unknown, now: number): value is string {
  if (typeof value !== "string") return false;
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  if (!parts) return false;
  const year = Number(parts[1]), month = Number(parts[2]), day = Number(parts[3]);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth[month - 1]) return false;
  const timestamp = Date.parse(value);
  // This is the SDK response's date, which can be old when cached. No freshness window is invented here.
  return Number.isFinite(now) && Number.isFinite(timestamp) && timestamp <= now;
}
function confirmed(
  ownership: SubscriptionRecord["ownership"], asOf: string, verification: Verification,
  environment: SubscriptionRecord["environment"],
): SubscriptionReadResult {
  return { status: "confirmed", record: Object.freeze({ ownership, asOf, verification, environment }) };
}

export function readCustomerInfo(value: unknown, now: number): SubscriptionReadResult {
  if (!isRecord(value) || !validRequestDate(value.requestDate, now) || !isRecord(value.entitlements)) return { status: "unconfirmed" };
  const collection = value.entitlements;
  const verification = verificationOf(collection.verification);
  if (!verification || !isRecord(collection.all) || !isRecord(collection.active)) return { status: "unconfirmed" };
  const allHasTarget = Object.hasOwn(collection.all, entitlementId);
  const activeHasTarget = Object.hasOwn(collection.active, entitlementId);
  if (!allHasTarget) return activeHasTarget ? { status: "unconfirmed" } : confirmed("free", value.requestDate, verification, null);

  const entitlement = readEntitlement(collection.all[entitlementId]);
  if (!entitlement) return { status: "unconfirmed" };
  const recordVerification = combinedVerification(verification, entitlement.verification);
  if (!entitlement.isActive) {
    return activeHasTarget ? { status: "unconfirmed" } : confirmed("free", value.requestDate, recordVerification, environmentOf(entitlement));
  }
  const active = readEntitlement(collection.active[entitlementId]);
  if (!active || !isKnownAppleRecord(entitlement) || !active.isActive
    || active.verification !== entitlement.verification || active.store !== entitlement.store
    || active.productIdentifier !== entitlement.productIdentifier || active.isSandbox !== entitlement.isSandbox) return { status: "unconfirmed" };
  // isActive is the SDK's decision, including cancellations and billing grace. Do not deny from raw dates/flags.
  return confirmed("pro", value.requestDate, recordVerification, environmentOf(entitlement));
}

/** Read on demand. Failures return no ownership and cannot overwrite a caller's last confirmed record. */
export function createSubscriptionStatusReader(
  initializeConnection: () => Promise<RevenueCatConnectionResult>,
  loadSdk: () => Promise<SubscriptionStatusSdk>,
  now: () => number = Date.now,
): () => Promise<SubscriptionReadResult> {
  return async () => {
    try {
      const connection = await initializeConnection();
      if (connection.status === "skipped") {
        if (connection.reason === "unsupported-platform" || connection.reason === "expo-go") return { status: "preview", reason: connection.reason };
        return { status: "unconfirmed" };
      }
      if (connection.status !== "configured-locally" && connection.status !== "already-configured-locally") return { status: "unconfirmed" };
      const sdk = await loadSdk();
      return readCustomerInfo(await sdk.getCustomerInfo(), now());
    } catch {
      // Provider errors can contain private customer/transaction details. Expose no raw error or false Free result.
      return { status: "unconfirmed" };
    }
  };
}
