import type { ProPlan } from "./plans";
import type { SubscriptionReadResult, SubscriptionRecord } from "./subscriptionStatus";

export type StoreAction = { kind: "purchase"; plan: ProPlan } | { kind: "restore" } | { kind: "manage" };
export type StoreReply = SubscriptionReadResult | { status: "cancelled" | "pending" | "failed" | "changed" | "managed" };
export type StorePort = {
  read(): Promise<SubscriptionReadResult>;
  run(action: StoreAction): Promise<StoreReply>;
  watch(listener: (result: SubscriptionReadResult) => void): Promise<(() => void) | undefined>;
};
type Snapshot = Readonly<{
  ready: boolean;
  isPro: boolean;
  checking: boolean;
  operation: StoreAction["kind"] | null;
  phase: "confirmed" | "preview" | "unconfirmed";
  lastConfirmed: SubscriptionRecord | null;
}>;
export type StoreOutcome = "active" | "inactive" | "unconfirmed" | "busy" | "disabled" | "failed" | "pending" | "cancelled" | "changed" | "managed";
const initial: Snapshot = { ready: false, isPro: false, checking: false, operation: null, phase: "unconfirmed", lastConfirmed: null };

/** In-memory only. Only verified SDK results can establish access. A cold start
 * consults the SDK again, including its signed offline cache. Saved work is separate.
 */
export function createStoreSession(port: StorePort, checkoutEnabled: boolean) {
  let snapshot = initial;
  const listeners = new Set<() => void>();
  let revision = 0;
  let sandboxSession = false;
  let refreshQueued = false;

  function publish(next: Partial<Snapshot>) {
    snapshot = { ...snapshot, ...next };
    listeners.forEach(listener => listener());
  }
  function accept(result: SubscriptionReadResult, transaction = false): StoreOutcome {
    if (result.status !== "confirmed") {
      publish({ ready: true, checking: false, phase: result.status, isPro: false });
      return "unconfirmed";
    }
    const { record } = result;
    // An older cached reply must never overwrite a newer revocation.
    if (snapshot.lastConfirmed && Date.parse(record.asOf) < Date.parse(snapshot.lastConfirmed.asOf)) {
      publish({ checking: false });
      return "unconfirmed";
    }
    // An App Store sandbox record alone cannot establish a production subscription.
    // Only a verified, user-initiated native transaction can begin a sandbox session.
    if (record.environment !== "apple-test" || record.ownership !== "pro") sandboxSession = false;
    else if (transaction) sandboxSession = true;
    const isPro = record.ownership === "pro" && (record.environment === "apple-production"
      || (record.environment === "apple-test" && sandboxSession));
    publish({ ready: true, checking: false, phase: "confirmed", isPro, lastConfirmed: record });
    return isPro ? "active" : record.ownership === "free" ? "inactive" : "unconfirmed";
  }
  async function refresh() {
    if (snapshot.operation) { refreshQueued = true; return; }
    if (snapshot.checking) return;
    const request = ++revision;
    publish({ checking: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<SubscriptionReadResult>(resolve => {
        timer = setTimeout(() => resolve({ status: "unconfirmed" }), 8000);
      });
      const result = await Promise.race([port.read(), timeout]);
      if (request === revision) accept(result);
    } catch {
      if (request === revision) accept({ status: "unconfirmed" });
    } finally { clearTimeout(timer); }
  }
  function receive(result: SubscriptionReadResult) {
    // Listener and foreground events must not cancel an in-flight StoreKit dialog.
    if (snapshot.operation) { refreshQueued = true; return; }
    revision++;
    accept(result);
  }
  async function run(action: StoreAction): Promise<StoreOutcome> {
    if (snapshot.operation) return "busy";
    if (action.kind === "purchase" && (!checkoutEnabled || !snapshot.ready || snapshot.checking
      || snapshot.phase !== "confirmed" || snapshot.lastConfirmed?.ownership !== "free")) return "disabled";
    refreshQueued ||= snapshot.checking || !snapshot.ready;
    revision++;
    publish({ checking: false, operation: action.kind });
    try {
      const result = await port.run(action);
      switch (result.status) {
        case "confirmed": case "unconfirmed": case "preview":
          return accept(result, action.kind === "purchase" || action.kind === "restore");
        case "managed": refreshQueued = true; return "managed";
        default: return result.status;
      }
    } catch {
      return "failed";
    } finally {
      publish({ operation: null });
      if (refreshQueued) {
        refreshQueued = false;
        void refresh();
      }
    }
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    refresh, receive, run, checkoutEnabled,
  };
}
