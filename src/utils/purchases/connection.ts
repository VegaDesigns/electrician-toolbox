export type RevenueCatConnectionEnvironment = Readonly<{
  platform: string;
  isExpoGo: boolean;
  applePublicSdkKey?: string;
}>;

export type RevenueCatConnectionConfiguration = Readonly<{
  apiKey: string;
  diagnosticsEnabled: false;
  automaticDeviceIdentifierCollectionEnabled: false;
  shouldShowInAppMessagesAutomatically: false;
  entitlementVerificationMode: "INFORMATIONAL";
}>;

/** This connection port deliberately exposes no purchase, restore, attributes or entitlement methods. */
export type RevenueCatConnectionSdk = {
  configure(configuration: RevenueCatConnectionConfiguration): void;
  isConfigured(): Promise<boolean>;
};

export type RevenueCatConnectionResult = Readonly<
  | { status: "skipped"; reason: "unsupported-platform" | "expo-go" | "missing-key" | "invalid-apple-key" }
  | { status: "configured-locally" | "already-configured-locally" }
  | { status: "unavailable" }
>;

/**
 * Local SDK initialization only. No result establishes a network connection,
 * verifies a receipt or grants access. Keep purchase identity in the SDK's own
 * storage, outside the app's manual backup and saved-work recovery lifecycle.
 */
export function createRevenueCatConnection(
  environment: RevenueCatConnectionEnvironment,
  loadSdk: () => Promise<RevenueCatConnectionSdk>,
) {
  let initialization: Promise<RevenueCatConnectionResult> | undefined;

  async function initialize(): Promise<RevenueCatConnectionResult> {
    if (environment.platform !== "ios") return { status: "skipped", reason: "unsupported-platform" };
    if (environment.isExpoGo) return { status: "skipped", reason: "expo-go" };
    const apiKey = environment.applePublicSdkKey;
    if (!apiKey) return { status: "skipped", reason: "missing-key" };
    if (!/^appl_[A-Za-z0-9]+$/.test(apiKey)) return { status: "skipped", reason: "invalid-apple-key" };
    try {
      const sdk = await loadSdk();
      if (await sdk.isConfigured()) return { status: "already-configured-locally" };
      // Omit appUserID so RevenueCat generates and retains its own customer ID.
      sdk.configure({
        apiKey,
        diagnosticsEnabled: false,
        automaticDeviceIdentifierCollectionEnabled: false,
        shouldShowInAppMessagesAutomatically: false,
        entitlementVerificationMode: "INFORMATIONAL",
      });
      return await sdk.isConfigured() ? { status: "configured-locally" } : { status: "unavailable" };
    } catch {
      // Do not expose SDK errors/identifiers or turn an unavailable setup into Free/Pro ownership.
      return { status: "unavailable" };
    }
  }

  // Only cache successful setup and permanent platform/configuration skips. A transient
  // error must not poison Retry for the rest of the process. Concurrent calls still join.
  return function start(): Promise<RevenueCatConnectionResult> {
    initialization ??= initialize().then(result => {
      if (result.status === "unavailable") initialization = undefined;
      return result;
    });
    return initialization;
  };
}
