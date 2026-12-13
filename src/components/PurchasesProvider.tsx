import { createContext, useContext, useEffect, useState, useSyncExternalStore, type PropsWithChildren } from "react";
import { AppState } from "react-native";
import { fieldTestAccessEnabled } from "../beta";
import { AccessProvider } from "../beta/accessContext";
import { getReleaseLinks, releaseConfiguration } from "../config/release";
import { storePort } from "../utils/purchases/store";
import { createStoreSession } from "../utils/purchases/storeSession";

const disabled = createStoreSession({
  read: async () => ({ status: "unconfirmed" }), watch: async () => undefined,
  run: async () => ({ status: "failed" }),
}, false);
const Context = createContext(disabled);

export function usePurchases() {
  const session = useContext(Context);
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  return { ...state, refresh: session.refresh, run: session.run, checkoutEnabled: session.checkoutEnabled };
}

/** Kept above backup remounts. The simulated profile never connects to a store. */
export function PurchasesProvider({ children }: PropsWithChildren) {
  if (fieldTestAccessEnabled) return <>{children}</>;
  return <StoreProvider>{children}</StoreProvider>;
}

function StoreProvider({ children }: PropsWithChildren) {
  const [session] = useState(() => {
    const links = getReleaseLinks();
    return createStoreSession(storePort, Boolean(releaseConfiguration.paymentsEnabled && links.privacyUrl && links.termsUrl));
  });
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  useEffect(() => {
    void session.refresh();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") void session.refresh();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void session.refresh();
    }, 5 * 60 * 1000);
    return () => { clearInterval(timer); subscription.remove(); };
  }, [session]);
  // Retry listener installation after a failed initial setup when verification recovers.
  const confirmed = state.phase === "confirmed";
  useEffect(() => {
    if (!confirmed) return;
    let active = true;
    let stop: (() => void) | undefined;
    void storePort.watch(result => { if (active) session.receive(result); }).then(remove => {
      if (active) stop = remove;
      else remove?.();
    }).catch(() => undefined);
    return () => { active = false; stop?.(); };
  }, [session, confirmed]);
  return <Context.Provider value={session}>
    <AccessProvider isPro={state.isPro} ready={state.ready}>{children}</AccessProvider>
  </Context.Provider>;
}
