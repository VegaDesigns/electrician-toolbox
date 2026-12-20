import { useEffect, useState, useSyncExternalStore, type PropsWithChildren } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { BETA_ACCESS_STORAGE_KEY, fieldTestAccessEnabled, hasBetaProAccess } from "./fieldTestAccess";
import { AccessProvider } from "./accessContext";
import { createBetaModeSession, createBetaModeStorage } from "./modeStorage";

export { useBetaAccess } from "./accessContext";

const modeStorage = createBetaModeStorage(AsyncStorage);

/** The only access preference is for the simulated field test. */
export function BetaAccessProvider({ children }: PropsWithChildren) {
  const [session] = useState(() => createBetaModeSession(modeStorage));
  const { mode, ready, persistenceError } = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  useEffect(() => {
    if (!fieldTestAccessEnabled) return;
    const refresh = () => { void session.refresh(); };
    refresh();
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const onStorage = (event: StorageEvent) => {
      if (event.key === BETA_ACCESS_STORAGE_KEY || event.key === null) refresh();
    };
    const onVisibility = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [session]);
  if (!fieldTestAccessEnabled) return <>{children}</>;
  return <AccessProvider enabled ready={ready} isPro={hasBetaProAccess(true, mode)}
    persistenceError={persistenceError} setMode={session.setMode}>{children}</AccessProvider>;
}
