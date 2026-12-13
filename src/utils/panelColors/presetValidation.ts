import { BUILT_IN_PANEL_SCHEMES, makeConductorColor, type PanelColorScheme } from "./phase";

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

// Never silently discard saved work and overwrite it with defaults.
export function decodePanelPreferences(raw: string): PanelColorPreferences {
  const parsed: unknown = JSON.parse(raw);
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
  return value;
}

/** A portable preset must match the editor, including the names read by VoiceOver. */
export function validatePanelBackup(raw: string) {
  const { customSchemes } = decodePanelPreferences(raw);
  for (const scheme of customSchemes) {
    const panelType = scheme.phaseOrder.length === 2 ? "single-phase" : "three-phase";
    if (!scheme.name.trim() || !VOLTAGE_OPTIONS[panelType].includes(scheme.voltageSystem)) {
      throw new Error("Invalid panel name or voltage");
    }
    const phases = new Set<string>();
    for (const role of [...scheme.phaseOrder, "neutral" as const, "ground" as const]) {
      const swatch = scheme.colors[role];
      const options = role === "neutral" ? NEUTRAL_COLOR_OPTIONS : role === "ground" ? GROUND_COLOR_OPTIONS : PHASE_COLOR_OPTIONS;
      if (!swatch || !options.includes(swatch.name)) throw new Error("Unsupported conductor color");
      const expected = makeConductorColor(swatch.name);
      if (swatch.hex.toUpperCase() !== expected.hex || swatch.textHex.toUpperCase() !== expected.textHex) {
        throw new Error("Inconsistent conductor swatch");
      }
      if (role !== "neutral" && role !== "ground") {
        if (phases.has(swatch.name)) throw new Error("Duplicate phase color");
        phases.add(swatch.name);
      }
    }
  }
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
