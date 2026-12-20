import type { StorageCoordinator } from "../storage/access";
import { DATA_KEYS } from "./schema";
import { RESTORE_JOURNAL_KEY } from "./transaction";

// This web-only token holds no user data. It stays out of the nine backup records.
export const RESTORE_REVISION_KEY = "electrician-toolbox:restore-revision:v1";
export const STALE_TAB = "Another tab restored a backup. Copy your drafts, then reload this tab before saving.";

export function createBackupTabGuard(
  local: () => Pick<Storage, "getItem" | "setItem">,
  locks: Pick<LockManager, "request"> | undefined,
  onStale: () => void,
) {
  let revision: string | null = null;
  function checkRevision() {
    if (revision !== local().getItem(RESTORE_REVISION_KEY)) {
      onStale();
      throw new Error(STALE_TAB);
    }
  }
  function markReplacement() {
    const next = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    local().setItem(RESTORE_REVISION_KEY, next);
    if (local().getItem(RESTORE_REVISION_KEY) !== next) throw new Error("Saved data could not be verified.");
    revision = next;
  }

  // Secure browsers serialize replacement and startup against every affected
  // storage operation. On HTTP, check both the durable journal and revision at
  // the point of use, even if a background tab missed the storage event.
  const coordinate: StorageCoordinator = (run, scope, key) => {
    if (key && !DATA_KEYS.some(saved => saved === key)) return run();
    const guarded = async () => {
      if (scope === "recovery") {
        const result = await run();
        revision = local().getItem(RESTORE_REVISION_KEY);
        return result;
      }
      checkRevision();
      if (local().getItem(RESTORE_JOURNAL_KEY) !== null) {
        throw new Error("Saved work is being restored. Wait for it to finish, then reload this tab.");
      }
      return run();
    };
    return locks ? locks.request(RESTORE_JOURNAL_KEY, { mode: scope === "normal" ? "shared" : "exclusive" }, guarded) : guarded();
  };
  return { coordinate, checkRevision, markReplacement };
}
