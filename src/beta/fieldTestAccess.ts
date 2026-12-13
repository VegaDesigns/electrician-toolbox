export type BetaAccessMode = "free" | "pro";

// Expo inlines this public build-time flag. Only the fieldtest profile enables it.
export const fieldTestAccessEnabled = process.env.EXPO_PUBLIC_WIRIQ_FIELD_TEST === "1";
export const BETA_ACCESS_STORAGE_KEY = "wiriq:field-test-access:v1";

export function decodeBetaAccessMode(raw: string | null): BetaAccessMode {
  if (!raw) return "free";
  try {
    const value: unknown = JSON.parse(raw);
    if (value && typeof value === "object" && "version" in value && value.version === 1
      && "mode" in value && (value.mode === "free" || value.mode === "pro")) return value.mode;
  } catch { /* A damaged preference must never prevent the app from opening. */ }
  return "free";
}

/** Never interpret a simulated mode as a subscription outside field tests. */
export function hasBetaProAccess(enabled: boolean, mode: BetaAccessMode): boolean {
  return enabled && mode === "pro";
}

export { getBetaProNavigation, getBetaFeatureTitle, safeBetaReturnPath } from "./navigation";
