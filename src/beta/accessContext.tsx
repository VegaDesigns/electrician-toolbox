import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type PropsWithChildren } from "react";
import { router, usePathname, type Href } from "expo-router";
import { getBetaProNavigation } from "./navigation";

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
  requirePro(feature: string, returnPath?: string, options?: { replace?: boolean }): boolean;
}>;
const ignore = () => {};
const Context = createContext<Access>({
  enabled: false, restricted: true, ready: false, isPro: false, mode: "free", persistenceError: false,
  setMode: ignore, requirePro: () => false,
});
type Props = Pick<Access, "isPro" | "ready"> & Partial<Pick<Access, "enabled" | "setMode" | "persistenceError">>;

export function AccessProvider({ children, enabled = false, isPro, ready, setMode = ignore, persistenceError = false }: PropsWithChildren<Props>) {
  const pathname = usePathname();
  const openingOffer = useRef(false);
  useEffect(() => {
    if (pathname === "/pro") openingOffer.current = false;
  }, [pathname]);
  const requirePro = useCallback<Access["requirePro"]>((feature, returnPath, options) => {
    if (ready && isPro) return true;
    if ((!ready && enabled) || openingOffer.current || pathname === "/pro") return false;
    const navigation = getBetaProNavigation(returnPath ?? pathname, pathname);
    const offer = { pathname: "/pro", params: { feature, returnTo: navigation.returnTo, from: navigation.cancelTo } } as Href;
    openingOffer.current = true;
    try {
      if (options?.replace) router.replace(offer);
      else router.navigate(offer);
    } catch (error) {
      openingOffer.current = false;
      throw error;
    }
    return false;
  }, [enabled, isPro, pathname, ready]);
  const value = useMemo<Access>(() => ({
    enabled, restricted: true, ready, isPro, mode: isPro ? "pro" : "free", persistenceError, setMode, requirePro,
  }), [enabled, isPro, ready, persistenceError, setMode, requirePro]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useBetaAccess(): Access { return useContext(Context); }
