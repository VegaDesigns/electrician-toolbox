import { getReleaseLinks, releaseConfiguration } from "../../config/release";
import { selectedPackage } from "./plans";
import { initializeRevenueCatConnection } from "./revenueCat";
import { readCustomerInfo } from "./subscriptionStatus";
import { readSubscriptionStatus } from "./subscriptionStatusRevenueCat";
import type { StorePort } from "./storeSession";

async function getSdk() {
  if (process.env.EXPO_PUBLIC_WIRIQ_FIELD_TEST === "1") return null;
  const result = await initializeRevenueCatConnection();
  if (result.status !== "configured-locally" && result.status !== "already-configured-locally") return null;
  return (await import("react-native-purchases")).default;
}

export const storePort: StorePort = {
  read: readSubscriptionStatus,
  async watch(listener) {
    const sdk = await getSdk();
    if (!sdk) return undefined;
    const receive = (info: unknown) => listener(readCustomerInfo(info, Date.now()));
    sdk.addCustomerInfoUpdateListener(receive);
    return () => { sdk.removeCustomerInfoUpdateListener(receive); };
  },
  async run(action) {
    const sdk = await getSdk();
    if (!sdk) return { status: "failed" };
    try {
      if (action.kind === "manage") {
        await sdk.showManageSubscriptions();
        return { status: "managed" };
      }
      if (action.kind === "restore") {
        const info = await sdk.restorePurchases();
        return readCustomerInfo(info, Date.now());
      }
      // Never silently replace the selection with a different offering or fallback price.
      const links = getReleaseLinks();
      if (!releaseConfiguration.paymentsEnabled || !links.privacyUrl || !links.termsUrl) return { status: "failed" };
      const pkg = selectedPackage(await sdk.getOfferings(), action.plan);
      if (!pkg) return { status: "changed" };
      const { customerInfo } = await sdk.purchasePackage(pkg);
      return readCustomerInfo(customerInfo, Date.now());
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
      if (code === sdk.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return { status: "cancelled" };
      if (code === sdk.PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return { status: "pending" };
      return { status: "failed" };
    }
  },
};
