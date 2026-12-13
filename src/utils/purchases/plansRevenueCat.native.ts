import { createProPlansLoader } from "./plans";
import { initializeRevenueCatConnection } from "./revenueCat";

export const loadProPlans = createProPlansLoader(
  initializeRevenueCatConnection,
  async () => (await import("react-native-purchases")).default,
);
