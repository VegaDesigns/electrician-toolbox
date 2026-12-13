import { initializeRevenueCatConnection } from "./revenueCat";
import { createSubscriptionStatusReader } from "./subscriptionStatus";

export const readSubscriptionStatus = createSubscriptionStatusReader(
  initializeRevenueCatConnection,
  async () => (await import("react-native-purchases")).default,
);
