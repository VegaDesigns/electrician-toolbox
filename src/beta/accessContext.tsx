import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type PropsWithChildren } from "react";
import { router, usePathname, type Href } from "expo-router";
import type { Bend } from "../utils/bending/bending";
import { getBetaProNavigation, requestedBendAfterUpgrade } from "./navigation";

export type BetaAccessMode = "free" | "pro";
type Access = Readonly<{
  /** enabled controls simulation UI only. Both builds enforce feature limits. */
  enabled: boolean;
  restricted: boolean;
  ready: boolean;
  isPro: boolean;
  mode: BetaAccessMode;
  persistenceError: boolean;
  setMode(mode: BetaAccessMode): void;
  requirePro(feature: string, returnPath?: string, options?: { replace?: boolean; bend?: Bend }): boolean;
  takeRequestedBend(destination: string): Bend | null;
}>;
const ignore = () => {};
const Context = createContext<Access>({
  enabled: false, restricted: true, ready: false, isPro: false, mode: "free", persistenceError: false,
  setMode: ignore, requirePro: () => false, takeRequestedBend: () => null,
});
type Props = Pick<Access, "isPro" | "ready"> & Partial<Pick<Access, "enabled" | "setMode" | "persistenceError">>;

export function AccessProvider({ children, enabled = false, isPro, ready, setMode = ignore, persistenceError = false }: PropsWithChildren<Props>) {
  const pathname = usePathname();
  const openingOffer = useRef(false);
  const pendingBend = useRef<Bend | null>(null);
  useEffect(() => {
    if (pathname === "/pro") openingOffer.current = false;
    else pendingBend.current = null; // Includes native Back and dismissed offers.
  }, [pathname]);
  const takeRequestedBend = useCallback((destination: string) => {
    const bend = requestedBendAfterUpgrade(pendingBend.current, destination, { ready, isPro });
    pendingBend.current = null;
    return bend;
  }, [isPro, ready]);
  const requirePro = useCallback<Access["requirePro"]>((feature, returnPath, options) => {
    if (ready && isPro) return true;
    if ((!ready && (enabled || options?.bend)) || openingOffer.current || pathname === "/pro") return false;
    const navigation = getBetaProNavigation(returnPath ?? pathname, pathname);
    const offer = { pathname: "/pro", params: { feature, returnTo: navigation.returnTo, from: navigation.cancelTo } } as Href;
    pendingBend.current = pathname === "/bending" && navigation.returnTo === "/bending"
      ? options?.bend ?? null : null;
    openingOffer.current = true;
    try {
      if (options?.replace) router.replace(offer);
      else router.navigate(offer);
    } catch (error) {
      openingOffer.current = false;
      pendingBend.current = null;
      throw error;
    }
    return false;
  }, [enabled, isPro, pathname, ready]);
  const value = useMemo<Access>(() => ({
    enabled, restricted: true, ready, isPro, mode: isPro ? "pro" : "free", persistenceError, setMode, requirePro, takeRequestedBend,
  }), [enabled, isPro, ready, persistenceError, setMode, requirePro, takeRequestedBend]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useBetaAccess(): Access { return useContext(Context); }
