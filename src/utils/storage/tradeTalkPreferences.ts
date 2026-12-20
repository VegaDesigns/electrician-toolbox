import AsyncStorage from "./appStorage";
import { StorageConflictError } from "./persistentStore";

const STORAGE_KEY = "electrician-toolbox:trade-talk:v1";
const MAX_RECENT = 8;

export type TradeTalkPreferences = {
  favoriteIds: string[];
  recentIds: string[];
};

export const DEFAULT_TRADE_TALK_PREFERENCES: TradeTalkPreferences = {
  favoriteIds: [],
  recentIds: [],
};

function decode(raw: string | null): TradeTalkPreferences {
  if (raw === null) return DEFAULT_TRADE_TALK_PREFERENCES;
  const parsed = JSON.parse(raw) as TradeTalkPreferences;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
      !isIdList(parsed.favoriteIds) || !isIdList(parsed.recentIds) || parsed.recentIds.length > MAX_RECENT) {
    throw Error("Unreadable Trade Talk preferences");
  }
  // Preserve unfamiliar IDs and extra fields across edits. Avoid duplicate rows
  // from older imports without rewriting the user's record just to read it.
  return {
    ...parsed,
    favoriteIds: [...new Set(parsed.favoriteIds)],
    recentIds: [...new Set(parsed.recentIds)],
  };
}

export async function loadTradeTalkPreferences(): Promise<TradeTalkPreferences> {
  return decode(await AsyncStorage.getItem(STORAGE_KEY));
}

/** Opening a term writes recents. Never let that write erase newer favorites. */
export async function saveTradeTalkPreferences(preferences: TradeTalkPreferences, lastSaved: TradeTalkPreferences) {
  const save = async () => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const next = JSON.stringify(preferences);
    if (raw === next) return; // Retry after the original write succeeded but readback failed.
    let current: TradeTalkPreferences;
    try { current = decode(raw); }
    catch { throw new StorageConflictError("Saved terms can no longer be read."); }
    if (JSON.stringify(current) !== JSON.stringify(lastSaved)) {
      throw new StorageConflictError("Saved terms changed in another tab.");
    }
    await AsyncStorage.setItem(STORAGE_KEY, next);
    if (typeof window !== "undefined" && window.document) {
      // An HTTP preview can lack Web Locks. Check for a competing writer.
      await new Promise(resolve => setTimeout(resolve, 16));
      if (await AsyncStorage.getItem(STORAGE_KEY) !== next) {
        throw new StorageConflictError("Another tab saved terms at the same time.");
      }
    }
  };
  // The persistent store serializes local edits. Also serialize across tabs
  // on browsers with Web Locks.
  if (typeof window !== "undefined" && window.isSecureContext && window.navigator?.locks) {
    return window.navigator.locks.request(STORAGE_KEY, save);
  }
  return save();
}

export function addRecentTradeTalkEntry(current: string[], id: string): string[] {
  return [id, ...current.filter((candidate) => candidate !== id)].slice(0, MAX_RECENT);
}

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}
