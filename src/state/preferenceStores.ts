import { loadMaterialLists, saveMaterialLists } from "../utils/storage/materialListsStorage";
import { assertListWriteFits } from "../utils/jobBoard/listLimits";
import { createPersistentStore } from "../utils/storage/persistentStore";
import AsyncStorage from "../utils/storage/appStorage";
import { decodeBenderSetup, defaultBenderSetup, prepareDeductionRepair } from "../utils/bending/setup";
import { getBackupState } from "../utils/backup/service";
import { isStoragePreparing } from "../utils/storage/maintenance";
import { DEFAULT_WORKPAD_PREFERENCES, loadWorkpadPreferences, saveWorkpadPreferences } from "../utils/storage/preferences";
import { DEFAULT_WIRE_GUIDE_PREFERENCES, loadWireGuidePreferences, saveWireGuidePreferences } from "../utils/storage/wireGuidePreferences";
import { DEFAULT_TRADE_TALK_PREFERENCES, loadTradeTalkPreferences, saveTradeTalkPreferences } from "../utils/storage/tradeTalkPreferences";

export const workpadPreferences = createPersistentStore(loadWorkpadPreferences, saveWorkpadPreferences, DEFAULT_WORKPAD_PREFERENCES);
export const wireGuidePreferences = createPersistentStore(loadWireGuidePreferences, saveWireGuidePreferences, DEFAULT_WIRE_GUIDE_PREFERENCES);
export const tradeTalkPreferences = createPersistentStore(loadTradeTalkPreferences, saveTradeTalkPreferences, DEFAULT_TRADE_TALK_PREFERENCES);
const BENDER_KEY = "bending-suite-v1";
export async function loadBenderSetup() {
  const raw = await AsyncStorage.getItem(BENDER_KEY);
  return raw === null ? defaultBenderSetup() : decodeBenderSetup(raw);
}
export const benderPreferences = createPersistentStore(loadBenderSetup, async value => { await AsyncStorage.setItem(BENDER_KEY, JSON.stringify(value)); }, defaultBenderSetup());

export type BenderDeductionRepair = { size: number; save: (deduction: number) => Promise<boolean> };

/** The normal store intentionally refuses edits after a failed read. A verified user
 * correction can touch only the same still-failed record, never a newer edit or restore. */
export async function getBenderDeductionRepair(): Promise<BenderDeductionRepair | null> {
  const failed = benderPreferences.getSnapshot();
  const unchanged = () => benderPreferences.getSnapshot() === failed
    && !isStoragePreparing() && getBackupState().status === "ready";
  if (failed.error !== "load" || failed.ready || failed.loading || !unchanged()) return null;
  try {
    const original = await AsyncStorage.getItem(BENDER_KEY);
    if (!original || !unchanged()) return null;
    const repair = prepareDeductionRepair(original);
    if (!repair) return null;
    return {
      size: repair.size,
      async save(deduction) {
        if (!unchanged()) return false;
        try {
          const replacement = repair.encode(deduction);
          const saved = await AsyncStorage.exclusively(async storage => {
            if (await storage.getItem(BENDER_KEY) !== original || !unchanged()) return false;
            await storage.setItem(BENDER_KEY, replacement);
            return await storage.getItem(BENDER_KEY) === replacement;
          });
          if (!saved) return false;
          await benderPreferences.retry();
          return benderPreferences.getSnapshot().ready;
        } catch { return false; }
      },
    };
  } catch { return null; }
}

export const materialListsStore = createPersistentStore(loadMaterialLists, saveMaterialLists, { lists: [] }, assertListWriteFits);
