import AsyncStorage from "./appStorage";
import { StorageConflictError } from "./persistentStore";
import {
  calculateAmpacity,
  DEFAULT_AMPACITY_CONDITIONS,
  type AmpacityConditions,
  type ConductorMaterial,
  type WireSize,
} from "../wireGuide/ampacity";

const STORAGE_KEY = "electrician-toolbox:wire-guide:v1";
export type WireGuidePreferences = AmpacityConditions & {
  material: ConductorMaterial;
  size: WireSize;
};

export const DEFAULT_WIRE_GUIDE_PREFERENCES: WireGuidePreferences = {
  ...DEFAULT_AMPACITY_CONDITIONS,
  material: "copper",
  size: "12",
};

// Keep the bytes for the last successful read/write outside the persisted record.
// A missing key is different from an explicit save of the same default values.
const snapshots = new WeakMap<WireGuidePreferences, string | null>();

export async function loadWireGuidePreferences(): Promise<WireGuidePreferences> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  const data = raw === null ? { ...DEFAULT_WIRE_GUIDE_PREFERENCES } : JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw Error("Unreadable preferences");
  // Use the engine's exact membership checks. A numeric 60 or an array of bands
  // must never be interpreted as a different (potentially higher) limit.
  calculateAmpacity(data.material, data.size, data);
  snapshots.set(data, raw);
  return data;
}

export async function saveWireGuidePreferences(preferences: WireGuidePreferences, lastSaved: WireGuidePreferences): Promise<void> {
  calculateAmpacity(preferences.material, preferences.size, preferences);
  const save = async () => {
    const next = JSON.stringify(preferences);
    const current = await AsyncStorage.getItem(STORAGE_KEY);
    if (current !== next) {
      if (current !== snapshots.get(lastSaved)) {
        throw new StorageConflictError("Saved Wire Guide settings changed elsewhere.");
      }
      await AsyncStorage.setItem(STORAGE_KEY, next);
      if (typeof window !== "undefined" && window.document) {
        // On a LAN preview the browser may lack locks. Detect a displaced save.
        await new Promise(resolve => setTimeout(resolve, 16));
        if (await AsyncStorage.getItem(STORAGE_KEY) !== next) {
          throw new StorageConflictError("Another tab changed Wire Guide settings.");
        }
      }
    }
    snapshots.set(preferences, next);
  };
  if (typeof window !== "undefined" && window.isSecureContext && window.navigator?.locks) {
    return window.navigator.locks.request(STORAGE_KEY, save);
  }
  return save();
}
