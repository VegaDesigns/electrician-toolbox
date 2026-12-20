import AsyncStorage from "./appStorage";

import {
  BUILT_IN_PANEL_SCHEMES,
  makeConductorColor,
  type PanelColorScheme,
} from "../panelColors/phase";
import {
  decodePanelPreferences,
  decodePanelPreferencesForReview,
  mergePanelPreferences,
  panelConfigurationLabel,
  type PanelColorPreferences,
} from "../panelColors/presetValidation";
export { PanelPreferencesConflictError, type PanelColorPreferences } from "../panelColors/presetValidation";

const STORAGE_KEY = "electrician-toolbox:panel-colors:v1";

export const DEFAULT_PANEL_COLOR_PREFERENCES: PanelColorPreferences = {
  customSchemes: [],
  selectedSchemeId: BUILT_IN_PANEL_SCHEMES[0].id,
};

export async function loadPanelColorPreferences(): Promise<PanelColorPreferences> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  return raw === null ? DEFAULT_PANEL_COLOR_PREFERENCES : decodePanelPreferences(raw);
}

/** The editor must check isPanelPresetValid before using any returned setup for a lookup. */
export async function loadPanelColorPreferencesForReview(): Promise<PanelColorPreferences> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  return raw === null ? DEFAULT_PANEL_COLOR_PREFERENCES : decodePanelPreferencesForReview(raw);
}

let pendingSave = Promise.resolve();

export function savePanelColorPreferences(
  preferences: PanelColorPreferences,
  previous?: PanelColorPreferences,
  undo?: PanelColorScheme,
  beforeWrite?: () => void,
): Promise<PanelColorPreferences> {
  const save = async () => {
    const current = previous ? await loadPanelColorPreferencesForReview() : await loadPanelColorPreferences();
    const next = previous
      ? mergePanelPreferences(preferences, previous, current, undo)
      : decodePanelPreferences(JSON.stringify(preferences));
    const raw = JSON.stringify(next);
    // A queued read or another tab may have delayed an entitlement-sensitive operation.
    beforeWrite?.();
    await AsyncStorage.setItem(STORAGE_KEY, raw);
    return next;
  };
  // Serialize the whole read/compare/write, including across tabs where Web Locks are available.
  if (typeof window !== "undefined" && window.isSecureContext && window.navigator?.locks) {
    return window.navigator.locks.request(STORAGE_KEY, save);
  }
  const result = pendingSave.then(save);
  pendingSave = result.then(() => {}, () => {});
  return result;
}

export function createCustomPanelScheme(input: {
  colors: Record<"ground" | "neutral" | "phase1" | "phase2" | "phase3", string>;
  id?: string;
  name: string;
  panelLabel?: string;
  panelType: "single-phase" | "three-phase";
  voltageSystem: string;
}): PanelColorScheme {
  const isSinglePhase = input.panelType === "single-phase";

  return {
    id: input.id ?? `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    isBuiltIn: false,
    isQuickChoice: false,
    name: input.name.trim(),
    panelLabel: input.panelLabel?.trim() || undefined,
    voltageSystem: input.voltageSystem,
    configurationLabel: panelConfigurationLabel(input.panelType, input.voltageSystem),
    phaseOrder: isSinglePhase ? ["L1", "L2"] : ["A", "B", "C"],
    colors: isSinglePhase
      ? {
          L1: makeConductorColor(input.colors.phase1),
          L2: makeConductorColor(input.colors.phase2),
          neutral: makeConductorColor(input.colors.neutral),
          ground: makeConductorColor(input.colors.ground),
        }
      : {
          A: makeConductorColor(input.colors.phase1),
          B: makeConductorColor(input.colors.phase2),
          C: makeConductorColor(input.colors.phase3),
          neutral: makeConductorColor(input.colors.neutral),
          ground: makeConductorColor(input.colors.ground),
        },
  };
}
