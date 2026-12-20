import { useMeasurementI18n } from "./measurementI18n";
import React, { useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { CalcKeyButton, NUMBER_ROWS } from "../../components/workpad/CalcKeypad";
import { defineStyles, FontSize, Layout, Radius, Space } from "../../theme";
import { COMMON_FRACTIONS } from "../../utils/calc/fractions";
import {
  enterFractionDigit, enterMeasurementKey, fractionEntryError, measurementEntry, measurementEntryError,
  measurementText, pickMeasurementFraction, removeMeasurementFraction,
} from "../../utils/bending/measurementEntry";

export function MeasurementKeypad({ initialValue, error, onChange, onSubmit, submitDisabled = false }: {
  initialValue: string; error: string; onChange: () => void; onSubmit: (value: string) => void; submitDisabled?: boolean;
}) {
  const { t } = useMeasurementI18n();
  const s = useStyles();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const availableHeight = height - insets.top - insets.bottom;
  const compact = availableHeight < 740;
  const [entry, setEntry] = useState(() => measurementEntry(initialValue));
  const [mode, setMode] = useState<"number" | "fractions" | "custom">("number");
  const [custom, setCustom] = useState({ top: "", bottom: "", active: "top" as "top" | "bottom", replace: true });
  const [localError, setLocalError] = useState("");
  const limitError = mode === "custom" ? fractionEntryError(custom.top, custom.bottom) : measurementEntryError(entry);
  const message = limitError || localError || error;
  const blocked = submitDisabled || !!limitError;
  function clearError() { setLocalError(""); onChange(); }
  function key(value: string) {
    clearError();
    if (mode !== "custom") { setEntry(current => enterMeasurementKey(current, value)); return; }
    setCustom(current => {
      if (value === "backspace") return { ...current, [current.active]: current[current.active].slice(0, -1), replace: false };
      const previous = current.replace ? "" : current[current.active];
      return { ...current, [current.active]: enterFractionDigit(previous, value), replace: false };
    });
  }
  function pick(label: string) {
    const next = pickMeasurementFraction(entry, label);
    if (!next) { setLocalError("Use a fraction greater than 0 and less than 1."); return; }
    setEntry(next); setMode("number"); clearError();
  }
  function openCustom() {
    const fraction = entry.text.match(/(\d+)\/(\d+)$/);
    setCustom({ top: fraction?.[1] ?? "", bottom: fraction?.[2] ?? "", active: "top", replace: true });
    setMode("custom"); clearError();
  }
  function submit() {
    if (blocked) return;
    if (mode === "custom") pick(`${custom.top}/${custom.bottom}`);
    else onSubmit(measurementText(entry));
  }
  const fractionLabel = entry.text.match(/\d+\/\d+$/)?.[0];
  // On short screens, give the active fraction fields the space used by the previous value.
  const showMeasurement = mode !== "custom" || availableHeight >= 640;
  return <View style={s.body}>
    {showMeasurement && <View style={[s.display, compact && s.compactDisplay]}>
      <Text style={s.label}>{t("Inches")}</Text>
      <Text accessibilityLiveRegion="polite" accessibilityLabel={t(`Measurement: ${entry.text || "empty"} inches`)}
        adjustsFontSizeToFit minimumFontScale={0.65} style={[s.value, entry.text.length > 9 && s.longValue]}>
        {entry.text ? `${entry.text}″` : "—"}
      </Text>
    </View>}
    <View style={[s.row, !compact && s.regularRow]}>
      {mode !== "number" && <Pressable accessibilityRole="button"
        accessibilityLabel={t(mode === "custom" ? "Back to common fractions" : "Return to number keypad")}
        style={[s.key, s.soft]} onPress={() => { setMode(mode === "custom" ? "fractions" : "number"); clearError(); }}>
        <Text style={s.accent}>{t("← Back")}</Text>
      </Pressable>}
      {mode === "fractions" ? (
        fractionLabel ? <Pressable accessibilityRole="button" style={s.key}
          onPress={() => { setEntry(removeMeasurementFraction(entry)); setMode("number"); clearError(); }}>
          <Text style={s.text}>{t("Remove fraction")}</Text>
        </Pressable> : null
      ) : <>
        <CalcKeyButton item={{ key: "C" }} compact={compact}
          accessibilityLabel={mode === "custom" ? "Clear custom fraction" : "Clear measurement"}
          onPress={() => {
            if (mode === "number") return key("clear");
            setCustom({ top: "", bottom: "", active: "top", replace: true });
            clearError();
          }} />
        <CalcKeyButton item={{ key: "⌫" }} compact={compact} accessibilityLabel="Backspace"
          onPress={() => key("backspace")} />
      </>}
    </View>
    {mode === "fractions" ? <View style={s.picker}>
      <Text style={s.label}>{t("COMMON FRACTIONS")}</Text>
      {[COMMON_FRACTIONS.slice(0, 4), COMMON_FRACTIONS.slice(4)].map((row, i) => <View key={i} style={s.row}>
        {row.map(fraction => <Pressable key={fraction.label} accessibilityRole="button" accessibilityLabel={t(`${fraction.label} inch`)}
          accessibilityState={{ selected: fractionLabel === fraction.label }}
          onPress={() => pick(fraction.label)} style={[s.key, fractionLabel === fraction.label && s.selected]}>
          <Text style={s.fractionText}>{fraction.label}</Text>
        </Pressable>)}
      </View>)}
      <Pressable accessibilityRole="button" style={[s.quiet, s.customButton]} onPress={openCustom}>
        <Text style={s.accent}>{t("Custom fraction")}</Text>
        <Text style={s.text}>›</Text>
      </Pressable>
    </View> : <>
      {mode === "custom" ? <View style={s.customFields}>
        {(["top", "bottom"] as const).map((field, i) => <React.Fragment key={field}>
          {i === 1 && <Text style={s.slash}>/</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel={t(field === "top" ? "Custom fraction numerator" : "Custom fraction denominator")}
            accessibilityState={{ selected: custom.active === field }}
            style={[s.customField, compact && s.compactField, custom.active === field && s.selected]}
            onPress={() => setCustom(current => ({ ...current, active: field, replace: true }))}>
            <Text style={s.label}>{t(field === "top" ? "Top" : "Bottom")}</Text>
            <Text style={s.customValue}>{custom[field] || "—"}</Text>
          </Pressable>
        </React.Fragment>)}
      </View> : null}
      <View style={s.keys}>
        {NUMBER_ROWS.map((row, i) => <View key={i} style={[s.row, !compact && s.regularRow]}>
          {row.map(item => {
            if (mode === "custom" && (item.key === "." || item.key === "FRAC")) return null;
            return <CalcKeyButton key={item.key} item={item} compact={compact}
              disabled={item.key === "FRAC" && !!limitError}
              onPress={() => {
                if (item.key !== "FRAC") return key(item.key);
                setMode("fractions");
                clearError();
              }} />;
          })}
        </View>)}
      </View>
    </>}
    {message ? <Text accessibilityRole="alert" style={s.error}>{t(message)}</Text> : null}
    <Pressable accessibilityRole="button" accessibilityLabel={t(mode === "custom" ? "Use custom fraction" : "Done, use measurement")}
      disabled={blocked} accessibilityState={{ disabled: blocked }} onPress={submit} style={[s.done, blocked && s.disabled]}>
      <Text style={s.doneText}>{t(mode === "custom" ? "Use fraction" : "Done ✓")}</Text>
    </Pressable>
  </View>;
}

const useStyles = defineStyles(({ colors: C }) => ({
  body: { gap: Space.xs },
  display: { minHeight: 72, paddingHorizontal: Space.xxs, justifyContent: "center" },
  compactDisplay: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Space.xs },
  label: { color: C.textMuted, fontSize: FontSize.caption, lineHeight: 18 },
  value: { flexShrink: 1, color: C.text, fontSize: 42, fontWeight: "600", lineHeight: 52, letterSpacing: -1.45, fontVariant: ["tabular-nums"], textAlign: "right" },
  longValue: { fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  quiet: { minHeight: Layout.touchTarget, minWidth: 64, paddingHorizontal: Space.sm, justifyContent: "center", borderRadius: Radius.control },
  soft: { backgroundColor: C.primarySoft, borderColor: C.primaryMuted },
  accent: { color: C.primary, fontSize: FontSize.label, fontWeight: "500" },
  text: { color: C.textMuted, fontSize: FontSize.label },
  keys: { gap: Space.xs },
  row: { flexDirection: "row", gap: Space.xs },
  regularRow: { gap: 10, minHeight: 56 },
  key: { flex: 1, minHeight: Layout.touchTarget, alignItems: "center", justifyContent: "center", backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border, borderRadius: Radius.card },
  fractionText: { color: C.text, fontSize: FontSize.body, fontWeight: "500" },
  disabled: { opacity: 0.35 },
  picker: { minHeight: 248, gap: Space.xs },
  selected: { backgroundColor: C.primarySoft, borderColor: C.primary },
  customButton: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderWidth: 1, borderColor: C.border },
  customFields: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  customField: { flex: 1, padding: Space.xs, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border, borderRadius: Radius.control },
  compactField: { paddingVertical: Space.xxs },
  customValue: { color: C.text, fontSize: FontSize.title, lineHeight: 32, textAlign: "center", fontVariant: ["tabular-nums"] },
  slash: { color: C.textMuted, fontSize: FontSize.title },
  done: { minHeight: 54, alignItems: "center", justifyContent: "center", backgroundColor: C.action, borderRadius: Radius.card },
  doneText: { color: C.inverseText, fontSize: FontSize.body, fontWeight: "600" },
  error: { color: C.error, fontSize: FontSize.label, lineHeight: 20 },
}));
