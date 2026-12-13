import { useCallback, useEffect, useRef, useState, type PropsWithChildren } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fieldTestAccessEnabled, hasBetaProAccess, type BetaAccessMode } from "./fieldTestAccess";
import { AccessProvider } from "./accessContext";
import { createBetaModeStorage } from "./modeStorage";

export { useBetaAccess } from "./accessContext";

const modeStorage = createBetaModeStorage(AsyncStorage);

/** The only access preference is for the simulated field test. */
export function BetaAccessProvider({ children }: PropsWithChildren) {
  const [mode, setModeState] = useState<BetaAccessMode>("free");
  const [ready, setReady] = useState(false);
  const [persistenceError, setPersistenceError] = useState(false);
  const revision = useRef(0);
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  const mounted = useRef(true);
  useEffect(() => {
    if (!fieldTestAccessEnabled) return;
    let active = true;
    mounted.current = true;
    const initialRevision = revision.current;
    void modeStorage.read().then(restoredMode => {
      if (active && initialRevision === revision.current) setModeState(restoredMode);
    }, () => { if (active && initialRevision === revision.current) setPersistenceError(true); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; mounted.current = false; };
  }, []);
  const setMode = useCallback((next: BetaAccessMode) => {
    if (!fieldTestAccessEnabled || (next !== "free" && next !== "pro")) return;
    const currentRevision = ++revision.current;
    setModeState(next);
    setReady(true);
    // Serialize rapid toggles, including after a failed write.
    const operation = writes.current.catch(() => undefined).then(() => modeStorage.write(next));
    writes.current = operation;
    void operation.then(
      () => { if (mounted.current && currentRevision === revision.current) setPersistenceError(false); },
      () => { if (mounted.current && currentRevision === revision.current) setPersistenceError(true); },
    );
  }, []);
  if (!fieldTestAccessEnabled) return <>{children}</>;
  return <AccessProvider enabled ready={ready} isPro={hasBetaProAccess(true, mode)}
    persistenceError={persistenceError} setMode={setMode}>{children}</AccessProvider>;
}
