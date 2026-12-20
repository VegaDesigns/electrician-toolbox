import AsyncStorage from "./appStorage";
import { StorageConflictError } from "./persistentStore";
import { assertListWriteFits } from "../jobBoard/listLimits";
import { decodeLists, type MaterialLists } from "../jobBoard/materialLists";

// Separate from the earlier board: never overwrite or migrate its saved work.
const KEY = "electrician-toolbox:material-lists:v1";
export async function loadMaterialLists(): Promise<MaterialLists> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw === null ? { lists: [] } : decodeLists(raw);
}

let pending = Promise.resolve();

/** A write must still be based on the last record this editor loaded or saved. */
export function saveMaterialLists(data: MaterialLists, lastSaved: MaterialLists): Promise<void> {
  const save = async () => {
    assertListWriteFits(data, lastSaved);
    const expected = JSON.stringify(lastSaved);
    const next = JSON.stringify(data);
    const raw = await AsyncStorage.getItem(KEY);
    if (raw === next) return; // A retry after a failed readback may already be saved.
    // A missing key represents the empty collection. Preserve damaged or unfamiliar
    // bytes from another tab instead of replacing them with our cached collection.
    const current = raw ?? '{"lists":[]}';
    if (current !== expected) {
      let unchanged = false;
      try { unchanged = JSON.stringify(decodeLists(current)) === expected; }
      catch { /* Keep unfamiliar data intact. */ }
      if (!unchanged) throw new StorageConflictError("Saved lists changed while this editor was open.");
    }
    await AsyncStorage.setItem(KEY, next);
    if (typeof window !== "undefined" && window.document) {
      // Give other renderer processes a turn to publish localStorage changes.
      // On HTTP there is no Web Lock. A simultaneous writer can win despite
      // matching our initial read. Keep our draft if its write was displaced.
      await new Promise(resolve => setTimeout(resolve, 16));
      if (await AsyncStorage.getItem(KEY) !== next) {
        throw new StorageConflictError("Another tab saved these lists at the same time.");
      }
    }
  };
  // Lock the whole read/compare/write, including across tabs where supported.
  if (typeof window !== "undefined" && window.isSecureContext && window.navigator?.locks) {
    return window.navigator.locks.request(KEY, save);
  }
  const result = pending.then(save);
  pending = result.then(() => {}, () => {});
  return result;
}
