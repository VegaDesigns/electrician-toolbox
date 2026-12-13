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
