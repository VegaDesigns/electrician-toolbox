import type { SubscriptionReadResult } from "./subscriptionStatus";

// Browser/static previews do not import a billing SDK or claim real Free/Pro ownership.
export async function readSubscriptionStatus(): Promise<SubscriptionReadResult> {
  return { status: "preview", reason: "unsupported-platform" };
}
