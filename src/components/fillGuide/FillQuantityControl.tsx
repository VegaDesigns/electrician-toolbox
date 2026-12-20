import { useI18n } from "../../i18n";
import { SheetHeader } from "../SheetHeader";
import { FeedbackPressable as Pressable } from "../FeedbackPressable";
import { Space, Radius, FontSize, Layout } from "../../theme/tokens";
import { defineStyles } from "../../theme";
import * as Haptics from "expo-haptics";
import React, { useEffect, useState } from "react";
import { AccessibilityInfo, Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

type Props = {
  accessibilityLabel: string;
  onChange: (value: number) => void;
  value: number;
};

function clampQuantity(value: number) {
  return Math.max(1, Math.min(999, Math.floor(value)));
}

export function FillQuantityControl({
  accessibilityLabel,
  onChange,
  value,
}: Props) {
  const styles = useStyles();
  const { t } = useI18n();

  const [editorOpen, setEditorOpen] = useState(false);
  // null shows the saved quantity until the first digit replaces it.
  const [entry, setEntry] = useState<string | null>(null);
  const draft = entry ?? String(value);
  const canSave = /^[1-9]\d{0,2}$/.test(draft);
  const overflow = draft.length > 3;
  const hint = overflow ? t("Too many digits. Use 1–999.") : t("Enter a number from 1 to 999.");

  useEffect(() => {
    if (editorOpen && overflow && Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibility(hint);
    }
  }, [editorOpen, hint, overflow]);

  function pulse() {
    Haptics.selectionAsync().catch(() => {});
  }

  function step(change: number) {
    pulse();
    onChange(clampQuantity(value + change));
  }

  function openEditor() {
    pulse();
    setEntry(null);
    setEditorOpen(true);
  }

  function saveEditor() {
    if (!canSave) return;
    onChange(Number(draft));
    setEditorOpen(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }

  function enterDigit(digit: string) {
    pulse();
    setEntry((current) => {
      if (current === null || current === "0") return digit;
      // Keep the first overflowing digit visible and invalid until corrected.
      return current.length >= 4 ? current : current + digit;
    });
  }

  function clearDraft() {
    pulse();
    setEntry("");
  }

  function backspace() {
    pulse();
    setEntry((current) => (current ?? String(value)).slice(0, -1));
  }

  return (
    <>
      <View style={styles.control}>
        <Pressable
          accessibilityLabel={t("Decrease {{label}}", { label: accessibilityLabel })}
          accessibilityRole="button"
          disabled={value <= 1}
          onPress={() => step(-1)}
          style={({ pressed }) => [
            styles.stepButton,
            value <= 1 && styles.stepButtonDisabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.stepText}>−</Text>
        </Pressable>

        <Pressable
          accessibilityHint={t("Opens a number pad for direct entry")}
          accessibilityLabel={t("Edit {{label}}, current value {{value}}", { label: accessibilityLabel, value })}
          accessibilityRole="button"
          onPress={openEditor}
          style={({ pressed }) => [styles.valueButton, pressed && styles.pressed]}
        >
          <Text style={styles.valueText}>{value}</Text>
          <Text style={styles.valueLabel}>{t("QTY")}</Text>
        </Pressable>

        <Pressable
          accessibilityLabel={t("Increase {{label}}", { label: accessibilityLabel })}
          accessibilityRole="button"
          disabled={value >= 999}
          onPress={() => step(1)}
          style={({ pressed }) => [
            styles.stepButton,
            value >= 999 && styles.stepButtonDisabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>

      <Modal
        accessibilityLabel={accessibilityLabel}
        animationType="slide"
        onRequestClose={() => setEditorOpen(false)}
        onShow={Platform.OS === "web" ? undefined : () => AccessibilityInfo.announceForAccessibility(accessibilityLabel)}
        transparent
        visible={editorOpen}
      >
        <SafeAreaProvider>
          <SafeAreaView edges={["top", "bottom"]} style={styles.modalSafe}>
            <View
              aria-hidden
              onStartShouldSetResponder={() => true}
              onResponderRelease={() => setEditorOpen(false)}
              style={styles.scrim}
            />
            <ScrollView accessibilityViewIsModal style={styles.sheet} contentContainerStyle={styles.pad} bounces={false}>
              <View style={styles.handle} />
              <SheetHeader eyebrow={t("WIRE QUANTITY")} title={t("How many?")} closeLabel={t("Cancel quantity entry")} onClose={() => setEditorOpen(false)} />
              <View style={styles.display}>
                <Text
                  accessibilityLabel={`${accessibilityLabel}, ${draft || t("empty")}`}
                  style={[styles.displayValue, !canSave && styles.invalid, !draft && styles.displayEmpty]}
                >{draft || "—"}</Text>
              </View>
              <Text
                accessibilityRole={overflow ? "alert" : undefined}
                accessibilityLiveRegion={overflow ? "assertive" : "none"}
                style={[styles.hint, !canSave && styles.invalid]}
              >{hint}</Text>
              <View style={styles.keypad}>
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                  <Pressable
                    accessibilityLabel={digit}
                    accessibilityRole="button"
                    key={digit}
                    onPress={() => enterDigit(digit)}
                    style={({ pressed }) => [styles.numberKey, pressed && styles.pressed]}
                  >
                    <Text style={styles.numberKeyText}>{digit}</Text>
                  </Pressable>
                ))}
                <Pressable
                  accessibilityLabel={t("Clear quantity")}
                  accessibilityRole="button"
                  onPress={clearDraft}
                  style={({ pressed }) => [styles.actionKey, pressed && styles.pressed]}
                >
                  <Text style={styles.clearKeyText}>{t("Clear")}</Text>
                </Pressable>
                <Pressable
                  accessibilityLabel="0"
                  accessibilityRole="button"
                  onPress={() => enterDigit("0")}
                  style={({ pressed }) => [styles.numberKey, pressed && styles.pressed]}
                >
                  <Text style={styles.numberKeyText}>0</Text>
                </Pressable>
                <Pressable
                  accessibilityLabel={t("Backspace")}
                  accessibilityRole="button"
                  onPress={backspace}
                  style={({ pressed }) => [styles.actionKey, pressed && styles.pressed]}
                >
                  <Text style={styles.backspaceKeyText}>⌫</Text>
                </Pressable>
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={!canSave}
                onPress={saveEditor}
                style={({ pressed }) => [
                  styles.doneButton,
                  !canSave && styles.doneButtonDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.doneText}>{t("Done")}</Text>
              </Pressable>
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </>
  );
}

const useStyles = defineStyles(({ colors: c }) => ({
  control: {
    alignItems: "center", backgroundColor: c.surface, borderColor: c.border,
    borderRadius: Radius.control, borderWidth: StyleSheet.hairlineWidth,
    minHeight: 54, flexDirection: "row",
  },
  stepButton: { alignItems: "center", minHeight: Layout.touchTarget, justifyContent: "center", width: Layout.touchTarget },
  stepButtonDisabled: { opacity: 0.35 },
  stepText: { color: c.primary, fontSize: FontSize.title, fontWeight: "500" },
  valueButton: { minHeight: Layout.touchTarget, alignItems: "center", justifyContent: "center", minWidth: Layout.touchTarget },
  valueText: { color: c.text, fontSize: FontSize.section, fontWeight: "600", fontVariant: ["tabular-nums"] },
  valueLabel: { color: c.textMuted, fontSize: FontSize.caption, fontWeight: "500", letterSpacing: 0.2 },
  modalSafe: { flex: 1, justifyContent: "flex-end" },
  scrim: { backgroundColor: c.overlay, bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  sheet: {
    flexGrow: 0, width: "100%", alignSelf: "center", maxWidth: Layout.contentWidth, maxHeight: "95%",
    backgroundColor: c.bg, borderColor: c.border, borderWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: Radius.sheet, borderTopRightRadius: Radius.sheet,
  },
  pad: { paddingBottom: Space.md, paddingHorizontal: Space.md },
  handle: { alignSelf: "center", backgroundColor: c.borderStrong, borderRadius: 3, height: 4, marginTop: Space.sm, width: 40 },
  display: { alignItems: "center", minHeight: 68, justifyContent: "center" },
  displayValue: { color: c.text, fontSize: FontSize.display, letterSpacing: -1.6, fontWeight: "600", fontVariant: ["tabular-nums"] },
  displayEmpty: { color: c.textMuted },
  keypad: { flexDirection: "row", flexWrap: "wrap", gap: Space.xs, marginTop: Space.sm },
  numberKey: {
    alignItems: "center", backgroundColor: c.key, borderColor: c.border, borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth, minHeight: 54, justifyContent: "center", flexGrow: 1, flexBasis: "30%",
  },
  actionKey: {
    alignItems: "center", backgroundColor: c.keyUtility, borderColor: c.border, borderRadius: Radius.card,
    borderWidth: StyleSheet.hairlineWidth, minHeight: 54, justifyContent: "center", flexGrow: 1, flexBasis: "30%",
  },
  numberKeyText: { color: c.text, fontSize: FontSize.title, fontWeight: "600" },
  clearKeyText: { color: c.primary, fontSize: FontSize.body, fontWeight: "600" },
  backspaceKeyText: { color: c.primary, fontSize: FontSize.section, fontWeight: "500" },
  doneButton: { alignItems: "center", backgroundColor: c.action, borderRadius: Radius.card, justifyContent: "center", marginTop: Space.sm, minHeight: 54 },
  doneButtonDisabled: { opacity: 0.35 },
  doneText: { color: c.inverseText, fontSize: FontSize.body, fontWeight: "600" },
  hint: { color: c.textMuted, fontSize: FontSize.label, textAlign: "center" },
  invalid: { color: c.error, fontWeight: "600" },
  pressed: { opacity: 0.76, transform: [{ scale: 0.985 }] },
}));
