import appStorage from "../storage/appStorage";
import { resetStorageParticipants, withSettledStorage } from "../storage/maintenance";
import { makeBackup, type BackupRecords, type ToolboxBackup } from "./schema";
import { createBackupTabGuard, RESTORE_REVISION_KEY } from "./tabGuard";
import { readRecords, recoverInterruptedRestore, RecoveryRequiredError, restoreBackup } from "./transaction";
import { withoutBackupNotice } from "./notice";

type BackupState = { status: "loading" | "ready" | "blocked"; epoch: number; notice: string; noticeTitle: string; error: string; stale: boolean };
let state: BackupState = { status: "loading", epoch: 0, notice: "", noticeTitle: "", error: "", stale: false };
const listeners = new Set<() => void>();
let startup: Promise<void> | null = null;
export const getBackupState = () => state;
export function subscribeBackup(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function publish(next: Partial<BackupState>) { state = { ...state, ...next }; listeners.forEach(listener => listener()); }
export function dismissBackupNotice() { publish(withoutBackupNotice(state)); }
const tabs = typeof window !== "undefined" && typeof document !== "undefined"
  ? createBackupTabGuard(() => window.localStorage, window.isSecureContext ? window.navigator.locks : undefined,
    () => { if (!state.stale && state.status === "ready") publish({ stale: true }); })
  : null;
if (tabs) appStorage.setCoordinator(tabs.coordinate);

/** Keep unfinished drafts on screen. Refreshing is a deliberate user action. */
export function watchForRestores() {
  if (!tabs) return;
  const check = () => {
    try { tabs.checkRevision(); } catch { /* The gate also checks at each operation. */ }
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === RESTORE_REVISION_KEY || event.key === null) check();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("pageshow", check);
  window.addEventListener("focus", check);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", check);
    window.removeEventListener("focus", check);
  };
}
export function initializeBackupRecovery() {
  if (startup) return startup;
  const retryingRecovery = state.status === "blocked";
  publish({ status: "loading", error: "" });
  appStorage.quarantine(true);
  startup = appStorage.exclusively(recoverInterruptedRestore).then(recovered => {
    resetStorageParticipants();
    appStorage.quarantine(false);
    publish({ status: "ready", epoch: state.epoch + 1, stale: false,
      noticeTitle: recovered ? "Previous work recovered" : retryingRecovery ? "Saved data ready" : state.noticeTitle,
      notice: recovered ? "An interrupted restore was canceled. Your previous saved data was recovered." : retryingRecovery ? "Saved data is ready again. Check your lists and settings before continuing." : state.notice });
  }).catch(() => {
    publish({ status: "blocked", error: "Saved data could not be checked or recovered. Keep the app installed and retry. Your saved work has not been reset." });
  }).finally(() => { startup = null; });
  return startup;
}
export async function captureUserBackup(appVersion: string): Promise<ToolboxBackup> {
  if (state.status !== "ready") throw new Error("Finish recovering saved data first.");
  return withSettledStorage(() => appStorage.exclusively(async storage => makeBackup(await readRecords(storage), appVersion)));
}
/** Compare raw originals, even when an unreadable record needs replacement. */
export async function captureReviewBaseline(): Promise<BackupRecords> {
  if (state.status !== "ready") throw new Error("Finish recovering saved data first.");
  return withSettledStorage(() => appStorage.exclusively(readRecords), "restore");
}
export async function replaceFromUserBackup(backup: ToolboxBackup, reviewed: BackupRecords) {
  if (state.status !== "ready") throw new Error("Finish recovering saved data first.");
  try {
    await withSettledStorage(async () => {
      await appStorage.exclusively(storage => restoreBackup(storage, backup, reviewed, tabs?.markReplacement));
      resetStorageParticipants();
      publish({ epoch: state.epoch + 1, noticeTitle: "Backup restored", notice: "Your saved work and settings are ready. Unfinished entry drafts were cleared." });
    }, "restore");
  } catch (error) {
    if (error instanceof RecoveryRequiredError) {
      appStorage.quarantine(true);
      publish({ status: "blocked", error: error.message });
    }
    throw error;
  }
}
