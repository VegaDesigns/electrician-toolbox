import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";
import { revenueCatApplePublicSdkKey } from "../../config/purchases";
import { createRevenueCatConnection } from "./connection";

// StoreClient also includes development builds in SDK 57; use Expo's specific Expo Go detector.
export const initializeRevenueCatConnection = createRevenueCatConnection({
  platform: Platform.OS,
  isExpoGo: isRunningInExpoGo(),
  applePublicSdkKey: revenueCatApplePublicSdkKey,
}, async () => {
  const { default: Purchases } = await import("react-native-purchases");
  return {
    isConfigured: () => Purchases.isConfigured(),
    configure: configuration => Purchases.configure({
      ...configuration,
      // RN10.16 defaults to DISABLED; explicitly request SDK response verification.
      entitlementVerificationMode: Purchases.ENTITLEMENT_VERIFICATION_MODE.INFORMATIONAL,
    }),
  };
});
