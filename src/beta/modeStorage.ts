import type { KeyValueStorage } from "../utils/storage/access";
import { BETA_ACCESS_STORAGE_KEY, decodeBetaAccessMode, type BetaAccessMode } from "./fieldTestAccess";

/**
 * Only the private test-mode key is reachable through this adapter. It is outside the nine
 * saved-work domains and their recovery transaction, so startup quarantine must not hide it.
 * User data continues to use the existing protected appStorage gate.
 */
export function createBetaModeStorage(storage: Pick<KeyValueStorage, "getItem" | "setItem">) {
  return {
    read: () => storage.getItem(BETA_ACCESS_STORAGE_KEY).then(decodeBetaAccessMode),
    write(mode: BetaAccessMode) {
      if (mode !== "free" && mode !== "pro") return Promise.reject(new Error("Invalid field-test mode"));
      return storage.setItem(BETA_ACCESS_STORAGE_KEY, JSON.stringify({ version: 1, mode }));
    },
  };
}

/** One field-test session. A queued storage event can describe an older value,
 * so every refresh reads the current preference after our own writes settle. */
export function createBetaModeSession(storage: ReturnType<typeof createBetaModeStorage>) {
  const listeners = new Set<() => void>();
  let snapshot = { mode: "free" as BetaAccessMode, ready: false, persistenceError: false };
  let writes: Promise<unknown> = Promise.resolve();
  let revision = 0;
  function publish(mode: BetaAccessMode, persistenceError: boolean) {
    if (snapshot.ready && snapshot.mode === mode && snapshot.persistenceError === persistenceError) return;
    snapshot = { mode, ready: true, persistenceError };
    listeners.forEach(listener => listener());
  }
  async function refresh() {
    const request = ++revision;
    // A failed write makes the local choice session-only until the user retries.
    // Focusing a tab must never restore an older saved Pro over that choice.
    try { await writes; } catch { return; }
    if (request !== revision) return;
    try {
      const mode = await storage.read();
      if (request === revision) publish(mode, false);
    } catch {
      if (request === revision) publish("free", true);
    }
  }
  async function setMode(mode: BetaAccessMode) {
    if (mode !== "free" && mode !== "pro") return;
    revision++;
    const operation = writes.catch(() => undefined).then(() => storage.write(mode));
    writes = operation;
    publish(mode, false);
    try { await operation; }
    catch { if (operation === writes) publish(mode, true); }
  }
  return {
    refresh, setMode,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
