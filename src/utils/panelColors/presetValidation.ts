import { BUILT_IN_PANEL_SCHEMES, makeConductorColor, type PanelColorScheme } from "./phase";
import { MAX_SAVED_FIELD_CHARS } from "../storage/limits";

export const PHASE_COLOR_OPTIONS = ["Black", "Red", "Blue", "Brown", "Orange", "Yellow", "Purple", "Pink"];
export const NEUTRAL_COLOR_OPTIONS = ["White", "Gray"];
export const GROUND_COLOR_OPTIONS = ["Green", "Bare", "Green / Bare", "Green / Yellow"];
export const VOLTAGE_OPTIONS = {
  "three-phase": ["208Y/120V", "480Y/277V", "240V Δ", "480V Δ"],
  "single-phase": ["120/240V", "120/208V", "277/480V"],
};

export type PanelColorPreferences = {
  customSchemes: PanelColorScheme[];
  selectedSchemeId: string;
};

/** The editor and the validator must agree on the layout shown beside the phase order. */
export function panelConfigurationLabel(panelType: keyof typeof VOLTAGE_OPTIONS, voltage: string) {
  if (panelType === "single-phase") return "1Ø • Standard branch panel";
  const type = voltage.includes("Y/") ? "3Ø wye" : voltage.includes("Δ") ? "3Ø delta" : "3Ø";
  return `${type} • Standard branch panel`;
}

function assertPanelStructure(parsed: unknown): asserts parsed is PanelColorPreferences {
  if (!parsed || typeof parsed !== "object") throw new Error("Unreadable panel presets");
  const value = parsed as PanelColorPreferences;
  if (!Array.isArray(value.customSchemes) || !value.customSchemes.every(isPanelColorScheme)) {
    throw new Error("Unsupported saved panel setup");
  }
  const ids = [...BUILT_IN_PANEL_SCHEMES.map((scheme) => scheme.id), ...value.customSchemes.map((scheme) => scheme.id)];
  if (new Set(ids).size !== ids.length) throw new Error("Duplicate panel preset identifiers");
  if (typeof value.selectedSchemeId !== "string" || !ids.includes(value.selectedSchemeId)) {
    throw new Error("Selected panel preset is unavailable");
  }
}

/** Local editor only. Keep recoverable choices intact until the user explicitly repairs them. */
export function decodePanelPreferencesForReview(raw: string): PanelColorPreferences {
  const parsed: unknown = JSON.parse(raw);
  assertPanelStructure(parsed);
  return parsed;
}

/** Never present unverified stored text or swatches as a circuit answer. */
export function isPanelPresetValid(scheme: PanelColorScheme): boolean {
  if (BUILT_IN_PANEL_SCHEMES.includes(scheme)) return true;
  if (!isPanelColorScheme(scheme)) return false;
  const panelType = scheme.phaseOrder.length === 2 ? "single-phase" : "three-phase";
  if (!scheme.name.trim() || !scheme.id.trim() || scheme.id.length > MAX_SAVED_FIELD_CHARS ||
      scheme.name.length > MAX_SAVED_FIELD_CHARS || (scheme.panelLabel?.length ?? 0) > MAX_SAVED_FIELD_CHARS ||
      !VOLTAGE_OPTIONS[panelType].includes(scheme.voltageSystem)) return false;

  // Existing 120/240V presets can carry the more specific built-in split-phase label.
  const split = panelType === "single-phase" && scheme.voltageSystem === "120/240V" &&
    scheme.configurationLabel === "1Ø split-phase • Standard branch panel";
  if (!split && scheme.configurationLabel !== panelConfigurationLabel(panelType, scheme.voltageSystem)) return false;

  const phases = new Set<string>();
  for (const role of [...scheme.phaseOrder, "neutral" as const, "ground" as const]) {
    const swatch = scheme.colors[role];
    const options = role === "neutral" ? NEUTRAL_COLOR_OPTIONS : role === "ground" ? GROUND_COLOR_OPTIONS : PHASE_COLOR_OPTIONS;
    if (!swatch || !options.includes(swatch.name)) return false;
    const expected = makeConductorColor(swatch.name);
    if (swatch.hex.toUpperCase() !== expected.hex || swatch.textHex.toUpperCase() !== expected.textHex) return false;
    if (role !== "neutral" && role !== "ground") {
      if (phases.has(swatch.name)) return false;
      phases.add(swatch.name);
    }
  }
  return true;
}

export function decodePanelPreferences(raw: string): PanelColorPreferences {
  const preferences = decodePanelPreferencesForReview(raw);
  if (!preferences.customSchemes.every(isPanelPresetValid)) throw new Error("Panel preset needs review");
  return preferences;
}

export function validatePanelBackup(raw: string) {
  decodePanelPreferences(raw);
}

export class PanelPreferencesConflictError extends Error {
  constructor() {
    super("Saved panel presets changed. Reload before making this edit.");
    this.name = "PanelPreferencesConflictError";
  }
}

/** Selection changes carry the freshest list. Never replay edits or deletions over another save. */
export function mergePanelPreferences(
  next: PanelColorPreferences, previous: PanelColorPreferences, current: PanelColorPreferences,
  undo?: PanelColorScheme,
): PanelColorPreferences {
  const original = JSON.stringify(previous.customSchemes);
  const selectionOnly = JSON.stringify(next.customSchemes) === original;
  if (!selectionOnly && (JSON.stringify(current.customSchemes) !== original ||
      current.selectedSchemeId !== previous.selectedSchemeId)) throw new PanelPreferencesConflictError();
  if (selectionOnly) {
    const target = (settings: PanelColorPreferences) => settings.customSchemes.find(s => s.id === next.selectedSchemeId);
    if (JSON.stringify(target(previous)) !== JSON.stringify(target(current))) throw new PanelPreferencesConflictError();
  }
  const merged = selectionOnly ? { ...current, selectedSchemeId: next.selectedSchemeId } : next;
  assertPanelStructure(merged);
  // Preserve other pending repairs and exact undos, but never activate an invalid setup.
  for (const item of merged.customSchemes) {
    if (isPanelPresetValid(item)) continue;
    const saved = current.customSchemes.find(s => s.id === item.id) ?? undo;
    if (JSON.stringify(item) !== JSON.stringify(saved) ||
        (item.id === merged.selectedSchemeId && item.id !== current.selectedSchemeId)) {
      throw new Error("Panel preset needs review");
    }
  }
  return merged;
}

function isPanelColorScheme(value: unknown): value is PanelColorScheme {
  if (!value || typeof value !== "object") return false;
  const scheme = value as PanelColorScheme;
  const order = JSON.stringify(scheme.phaseOrder);
  if (order !== '["A","B","C"]' && order !== '["L1","L2"]') return false;
  if (typeof scheme.id !== "string" || !scheme.id || typeof scheme.name !== "string" ||
      typeof scheme.voltageSystem !== "string" || typeof scheme.configurationLabel !== "string" ||
      scheme.isBuiltIn !== false || scheme.isQuickChoice !== false ||
      (scheme.panelLabel !== undefined && typeof scheme.panelLabel !== "string") || !scheme.colors) return false;
  return [...scheme.phaseOrder, "neutral" as const, "ground" as const].every((key) => {
    const color = scheme.colors[key];
    return !!color && typeof color.name === "string" && !!color.name.trim() &&
      typeof color.hex === "string" && typeof color.textHex === "string" &&
      /^#[0-9a-f]{6}$/i.test(color.hex) && /^#[0-9a-f]{6}$/i.test(color.textHex);
  });
}
