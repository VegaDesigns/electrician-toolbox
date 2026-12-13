import type { RevenueCatConnectionResult } from "./connection";

export type ProPlanId = "monthly" | "annual";
export type ProPlan<Id extends ProPlanId = ProPlanId> = Readonly<{
  id: Id;
  priceString: string;
  currencyCode: string;
}>;
export type ProPlansResult = Readonly<
  | { status: "ready"; plans: readonly [ProPlan<"monthly">, ProPlan<"annual">] }
  | { status: "preview"; reason: "unsupported-platform" | "expo-go" }
  | { status: "unavailable" }
>;

/** Read-only port: this screen cannot purchase, restore or grant access. */
export type ProPlansSdk = { getOfferings(): Promise<unknown> };

const expectedPlans = {
  monthly: {
    packageId: "$rc_monthly", packageType: "MONTHLY", period: "P1M",
    productId: "com.brokecoderlabs.electriciantoolbox.pro.monthly",
  },
  annual: {
    packageId: "$rc_annual", packageType: "ANNUAL", period: "P1Y",
    productId: "com.brokecoderlabs.electriciantoolbox.pro.annual",
  },
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readPlan<Id extends ProPlanId>(value: unknown, id: Id): ProPlan<Id> | null {
  const expected = expectedPlans[id];
  if (!isRecord(value) || value.identifier !== expected.packageId || value.packageType !== expected.packageType) return null;
  const product = value.product;
  if (!isRecord(product) || product.identifier !== expected.productId || product.subscriptionPeriod !== expected.period) return null;
  if (typeof product.price !== "number" || !Number.isFinite(product.price) || product.price <= 0) return null;
  if (typeof product.priceString !== "string" || !product.priceString.trim()) return null;
  if (typeof product.currencyCode !== "string" || !product.currencyCode.trim()) return null;
  return Object.freeze({ id, priceString: product.priceString, currencyCode: product.currencyCode.trim() });
}

export function readPlans(offerings: unknown): ProPlansResult {
  if (!isRecord(offerings) || !isRecord(offerings.all)) return { status: "unavailable" };
  // Use the reviewed offering explicitly, rather than an unrelated current/targeted offering.
  const offering = offerings.all.default;
  if (!isRecord(offering) || offering.identifier !== "default" || !Array.isArray(offering.availablePackages)
    || offering.availablePackages.length !== 2) return { status: "unavailable" };
  const packages: unknown[] = offering.availablePackages;
  const monthly = readPlan(packages.find(value => isRecord(value) && value.identifier === "$rc_monthly"), "monthly");
  const annual = readPlan(packages.find(value => isRecord(value) && value.identifier === "$rc_annual"), "annual");
  if (!monthly || !annual || monthly.currencyCode !== annual.currencyCode) return { status: "unavailable" };
  return { status: "ready", plans: Object.freeze([monthly, annual] as const) };
}

/** Recheck the exact package and localized price shown before invoking StoreKit. */
export function selectedPackage<T extends { identifier: string }>(
  offerings: { all: Record<string, { availablePackages: readonly T[] }> }, displayed: ProPlan,
): T | null {
  const parsed = readPlans(offerings);
  if (parsed.status !== "ready") return null;
  const current = parsed.plans.find(plan => plan.id === displayed.id);
  if (!current || current.priceString !== displayed.priceString || current.currencyCode !== displayed.currencyCode) return null;
  return offerings.all.default.availablePackages.find(pkg => pkg.identifier === expectedPlans[current.id].packageId) ?? null;
}

/** Each call may retry a read. The separate startup connection retains its own singleton guard. */
export function createProPlansLoader(
  initializeConnection: () => Promise<RevenueCatConnectionResult>,
  loadSdk: () => Promise<ProPlansSdk>,
): () => Promise<ProPlansResult> {
  return async () => {
    try {
      const connection = await initializeConnection();
      if (connection.status === "skipped") {
        if (connection.reason === "unsupported-platform" || connection.reason === "expo-go") {
          return { status: "preview", reason: connection.reason };
        }
        return { status: "unavailable" };
      }
      if (connection.status !== "configured-locally" && connection.status !== "already-configured-locally") return { status: "unavailable" };
      const sdk = await loadSdk();
      return readPlans(await sdk.getOfferings());
    } catch {
      // Never substitute example prices or disclose provider errors/customer details after a failed read.
      return { status: "unavailable" };
    }
  };
}
