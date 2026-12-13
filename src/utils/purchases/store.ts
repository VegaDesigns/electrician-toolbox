import type { StorePort } from "./storeSession";
import { readSubscriptionStatus } from "./subscriptionStatusRevenueCat";

// Static and browser builds never load the native SDK.
export const storePort: StorePort = {
  read: readSubscriptionStatus,
  run: async () => ({ status: "failed" }),
  watch: async () => undefined,
};
