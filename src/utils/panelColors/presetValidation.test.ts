import assert from "node:assert/strict";
import test from "node:test";
import { BUILT_IN_PANEL_SCHEMES, type PanelColorScheme } from "./phase";
import {
  decodePanelPreferences,
  decodePanelPreferencesForReview,
  isPanelPresetValid,
  mergePanelPreferences,
  panelConfigurationLabel,
  PanelPreferencesConflictError,
  validatePanelBackup,
} from "./presetValidation";
import { MAX_SAVED_FIELD_CHARS } from "../storage/limits";

const preset: PanelColorScheme = {
  ...BUILT_IN_PANEL_SCHEMES[0], id: "custom-test", name: "School",
  isBuiltIn: false, isQuickChoice: false,
};
function serialized(scheme: PanelColorScheme = preset) {
  return JSON.stringify({ customSchemes: [scheme], selectedSchemeId: scheme.id });
}
test("loads existing local presets without requiring new optional panel details", () => {
  assert.deepEqual(decodePanelPreferences(serialized()).customSchemes, [preset]);
});
test("preserves the optional panel identifier and selected setup", () => {
  const saved = { ...preset, panelLabel: "L2 — Second floor" };
  assert.deepEqual(decodePanelPreferences(serialized(saved)), { customSchemes: [saved], selectedSchemeId: saved.id });
});
test("rejects corrupt data instead of silently replacing saved work", () => {
  for (const raw of ["bad json", "null", "{}", '{"customSchemes":[],"selectedSchemeId":"missing"}']) {
    assert.throws(() => decodePanelPreferences(raw));
  }
});
test("rejects unsupported saved phase layouts", () => {
  assert.throws(() => decodePanelPreferences(serialized({ ...preset, phaseOrder: ["A"] })));
  assert.throws(() => decodePanelPreferences(serialized({ ...preset, phaseOrder: ["C", "B", "A"] })));
});
test("rejects missing colors and collisions with built-in identifiers", () => {
  const { A: omitted, ...colors } = preset.colors;
  assert.ok(omitted);
  assert.throws(() => decodePanelPreferences(serialized({ ...preset, colors })));
  assert.throws(() => decodePanelPreferences(serialized({ ...preset, id: BUILT_IN_PANEL_SCHEMES[0].id })));
});
test("accepts supported single-phase presets", () => {
  const single = { ...BUILT_IN_PANEL_SCHEMES[2], id: "custom-single", isBuiltIn: false, isQuickChoice: false };
  assert.deepEqual(decodePanelPreferences(serialized(single)).customSchemes[0].phaseOrder, ["L1", "L2"]);
});

test("the layout follows the panel type and voltage on both local and backup reads", () => {
  assert.ok(BUILT_IN_PANEL_SCHEMES.every(isPanelPresetValid));
  const delta = { ...preset, voltageSystem: "480V Δ", configurationLabel: panelConfigurationLabel("three-phase", "480V Δ") };
  assert.equal(delta.configurationLabel, "3Ø delta • Standard branch panel");
  assert.doesNotThrow(() => validatePanelBackup(serialized(delta)));
  const single = { ...BUILT_IN_PANEL_SCHEMES[2], id: "custom-job", isBuiltIn: false, isQuickChoice: false };
  for (const bad of [
    { ...preset, configurationLabel: single.configurationLabel },
    { ...delta, configurationLabel: preset.configurationLabel },
    { ...preset, voltageSystem: "120/240V" },
    { ...single, voltageSystem: "120/208V" },
  ]) {
    assert.throws(() => decodePanelPreferences(serialized(bad)));
    assert.throws(() => validatePanelBackup(serialized(bad)));
    assert.equal(isPanelPresetValid(bad), false);
  }
});

test("legacy or misleading presets are available for repair only, without replacing saved fields", () => {
  const blue = preset.colors.C!;
  for (const bad of [
    { ...preset, name: " " },
    { ...preset, voltageSystem: "Custom", configurationLabel: "3Ø custom • Standard branch panel" },
    { ...preset, colors: { ...preset.colors, C: preset.colors.B } },
    { ...preset, colors: { ...preset.colors, C: { ...blue, hex: "#D94A43" } } },
    { ...preset, colors: { ...preset.colors, C: { ...blue, textHex: "#000000" } } },
    { ...preset, colors: { ...preset.colors, neutral: blue } },
    { ...preset, colors: { ...preset.colors, ground: blue } },
  ]) {
    const raw = serialized(bad);
    const review = decodePanelPreferencesForReview(raw);
    assert.equal(JSON.stringify(review), raw);
    assert.equal(isPanelPresetValid(review.customSchemes[0]), false);
    assert.throws(() => decodePanelPreferences(raw));
    assert.throws(() => validatePanelBackup(raw));
  }
});

test("even the editor refuses to guess missing panel identity or unreadable data", () => {
  for (const raw of ["", "{", "null", serialized({ ...preset, phaseOrder: ["B", "A", "C"] }),
    serialized({ ...preset, id: BUILT_IN_PANEL_SCHEMES[0].id }),
    JSON.stringify({ customSchemes: [preset, preset], selectedSchemeId: preset.id }),
    JSON.stringify({ customSchemes: [preset], selectedSchemeId: "missing" })]) {
    assert.throws(() => decodePanelPreferencesForReview(raw));
  }
});

test("name and panel ID cannot exceed the portable field limit on a new save", () => {
  const before = decodePanelPreferences(serialized());
  const limit = "A".repeat(MAX_SAVED_FIELD_CHARS);
  for (const field of ["name", "panelLabel"] as const) {
    const good = { ...preset, [field]: limit };
    const bad = { ...preset, [field]: limit + "B" };
    assert.doesNotThrow(() => validatePanelBackup(serialized(good)));
    assert.throws(() => validatePanelBackup(serialized(bad)));
    assert.throws(() => mergePanelPreferences({ ...before, customSchemes: [bad] }, before, before));
  }
});

test("one repair keeps other records intact and cannot silently activate an unverified panel", () => {
  const first = { ...preset, voltageSystem: "Custom" };
  const second = { ...preset, id: "other", colors: { ...preset.colors, C: preset.colors.B } };
  const before = { customSchemes: [first, second], selectedSchemeId: first.id };
  const partial = mergePanelPreferences({ ...before, customSchemes: [preset, second] }, before, before);
  assert.deepEqual(partial.customSchemes[1], second);
  assert.throws(() => mergePanelPreferences({ ...partial, selectedSchemeId: second.id }, partial, partial));
  const final = mergePanelPreferences({ ...partial, customSchemes: [preset, { ...preset, id: second.id }] }, partial, partial);
  assert.doesNotThrow(() => validatePanelBackup(JSON.stringify(final)));
});

test("an invalid active preset does not block repairing another panel or choosing a built-in", () => {
  const active = { ...preset, voltageSystem: "Custom" };
  const other = { ...preset, id: "other" };
  const duplicate = { ...other, colors: { ...other.colors, B: other.colors.A } };
  const before = { customSchemes: [active, duplicate], selectedSchemeId: active.id };
  const repaired = mergePanelPreferences({ ...before, customSchemes: [active, other] }, before, before);
  assert.equal(repaired.selectedSchemeId, active.id);
  assert.equal(isPanelPresetValid(repaired.customSchemes[0]), false);
  const selectedSchemeId = BUILT_IN_PANEL_SCHEMES[0].id;
  const selected = mergePanelPreferences({ ...repaired, selectedSchemeId }, repaired, repaired);
  assert.deepEqual(selected, { customSchemes: [active, other], selectedSchemeId });
  const invalidNew = { ...duplicate, id: "new" };
  assert.throws(() => mergePanelPreferences({ ...selected, customSchemes: [active, other, invalidNew] }, selected, selected));
});

test("Undo restores an exact pending repair without permitting new invalid records", () => {
  const before = decodePanelPreferences(serialized());
  const removed = { ...preset, id: "old", voltageSystem: "Custom" };
  const next = { ...before, customSchemes: [preset, removed] };
  assert.throws(() => mergePanelPreferences(next, before, before));
  assert.throws(() => mergePanelPreferences(next, before, before, { ...removed, name: "Changed" }));
  assert.deepEqual(mergePanelPreferences(next, before, before, removed), next);
  assert.throws(() => mergePanelPreferences({ ...next, selectedSchemeId: removed.id }, before, before, removed));
});

test("changing the built-in selection preserves a newer preset list from another tab", () => {
  const previous = decodePanelPreferences(serialized());
  const current = decodePanelPreferences(serialized({ ...preset, name: "Updated" }));
  const selectedSchemeId = BUILT_IN_PANEL_SCHEMES[2].id;
  const saved = mergePanelPreferences({ ...previous, selectedSchemeId }, previous, current);
  assert.deepEqual(saved, { ...current, selectedSchemeId });
});

test("stale edits, deletions and changed or missing custom selection targets are refused", () => {
  const previous = decodePanelPreferences(serialized());
  const current = decodePanelPreferences(serialized({ ...preset, name: "Updated" }));
  const removed = { customSchemes: [], selectedSchemeId: BUILT_IN_PANEL_SCHEMES[0].id };
  const changed = { ...previous, customSchemes: [{ ...preset, name: "Old page" }] };
  const fromBuiltin = { ...previous, selectedSchemeId: removed.selectedSchemeId };
  for (const next of [removed, changed]) {
    assert.throws(() => mergePanelPreferences(next, previous, current), PanelPreferencesConflictError);
    assert.throws(() => mergePanelPreferences(next, previous, fromBuiltin), PanelPreferencesConflictError);
  }
  for (const now of [removed, current]) {
    assert.throws(() => mergePanelPreferences(previous, fromBuiltin, now), PanelPreferencesConflictError);
  }
});
