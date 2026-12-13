import type { PropsWithChildren } from "react";
import type { BetaAccessMode } from "./accessContext";

// Production resolves this module without importing test storage or a mode switch.
// PurchasesProvider supplies verified access below this pass-through wrapper.
export type { BetaAccessMode } from "./accessContext";
export { useBetaAccess } from "./accessContext";
export { BetaProGate } from "./BetaProGate";
export { safeBetaReturnPath, getBetaProNavigation, getBetaFeatureTitle } from "./navigation";
export const fieldTestAccessEnabled = false;
export function BetaAccessProvider({ children }: PropsWithChildren) { return <>{children}</>; }
export function BetaAccessBanner() { return null; }
export function BetaAccessControls(_props: { onModeSelected?: (mode: BetaAccessMode) => void } = {}) { return null; }
