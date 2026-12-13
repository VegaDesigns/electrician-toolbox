import { AppIcon } from "../AppIcon";
import type { Precision } from "../../utils/calc/measure";
import { useMeasurementI18n } from "../../screens/bending/measurementI18n";
import { FeedbackPressable as Pressable } from "../FeedbackPressable";
import { Space, Radius, FontSize, Fonts } from "../../theme/tokens";
import { defineStyles, useAppTheme } from "../../theme";
import { displayScale } from "../../utils/calc/display";
import type { EquationSelection } from "../../utils/calc/equationEdit";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { LayoutChangeEvent, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

export type ResultFormatKey =
  | "standard"
  | "ft-in"
  | "exact-in"
  | "decimal-ft"
  | "rounded-in";

export type ResultOption = {
  key: ResultFormatKey;
  label: string;
  value: string;
};

const ENTRY_SIZE = 62;
const COMPACT_ENTRY_SIZE = 46;

type Props = {
  precision: Precision;
  compact: boolean;
  copyLabel: string;
  error: string | null;
  expression: string;
  hasResult: boolean;
  interpretation: string;
  onCopy: () => void;
  inputRef: React.RefObject<TextInput | null>;
  selection?: EquationSelection;
  onBeginEdit: () => void;
  onSelectionChange: (selection: EquationSelection) => void;
  onChangeText: (text: string) => void;
  onSubmitEdit: () => void;
  displayHeight: number;
  onOpenSettings: () => void;
  onSelectUnit: (key: "ft-in" | "rounded-in") => void;
  primary: string;
  roundingNotice: string;
  showUnitToggle: boolean;
  selectedUnit: ResultFormatKey;
};

export default function CalcDisplay({
  precision,
  compact,
  copyLabel,
  error,
  expression,
  hasResult,
  interpretation,
  onCopy,
  inputRef,
  selection,
  onBeginEdit,
  onSelectionChange,
  onChangeText,
  onSubmitEdit,
  displayHeight,
  onOpenSettings,
  onSelectUnit,
  primary,
  roundingNotice,
  showUnitToggle,
  selectedUnit,
}: Props) {
  const { t } = useMeasurementI18n();
  const styles = useStyles();
  const { theme: { colors } } = useAppTheme();

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [equationFocused, setEquationFocused] = useState(false);
  const equationMirrorRef = useRef<ScrollView>(null);
  const entryRef = useRef<ScrollView>(null);
  const entryWidth = useRef(0);
  const naturalWidth = useRef(0);
  const [fittedScale, setFittedScale] = useState(1);
  const followFrame = useRef<number | null>(null);
  const followLatest = useCallback(() => {
    // Content/layout and input events can arrive in the same frame. Follow once,
    // immediately, rather than continually restarting a native scroll animation.
    if (followFrame.current !== null) return;
    followFrame.current = requestAnimationFrame(() => {
      followFrame.current = null;
      entryRef.current?.scrollToEnd({ animated: false });
      equationMirrorRef.current?.scrollToEnd({ animated: false });
      // Browsers do not follow selection updates on an unfocused input. Keep
      // normal keypad entry at the trailing digit without stealing edit focus.
      if (Platform.OS === "web" && inputRef.current && !inputRef.current.isFocused()) {
        const field = inputRef.current as unknown as { scrollLeft: number; scrollWidth: number };
        field.scrollLeft = field.scrollWidth;
      }
    });
  }, [inputRef]);
  useEffect(followLatest, [expression, primary, hasResult, compact, equationFocused, followLatest]);
  useEffect(() => () => {
    if (followFrame.current !== null) cancelAnimationFrame(followFrame.current);
  }, []);
  const { fontScale } = useWindowDimensions();
  const baseSize = compact ? COMPACT_ENTRY_SIZE : ENTRY_SIZE;
  const readoutHeight = (compact ? 58 : 76) * Math.max(1, fontScale);
  const equationHeight = hasResult ? Math.max(48, 28 * fontScale) : readoutHeight;
  const minimumSize = compact ? FontSize.heading : FontSize.screen;
  function fitMeasuredText() {
    // Retain this size while the next character is being measured. Never reset
    // to full size on a keystroke. At the size floor, React skips state updates.
    setFittedScale(previous => displayScale(naturalWidth.current, entryWidth.current, baseSize, minimumSize, previous));
  }
  const cleanExpression = expression.trim();
  const feedback = error || roundingNotice || interpretation;
  const accuracy = precision === "none" ? t("None") : "1/" + precision + "″";
  const formatLabel = selectedUnit === "decimal-ft" ? t("Decimal feet")
    : selectedUnit === "exact-in" ? t("Decimal inches") : t("Format");
  const readWidth = (event: LayoutChangeEvent) => {
    entryWidth.current = event.nativeEvent.layout.width;
    fitMeasuredText();
    followLatest();
  };

  // Display typographical primes without changing the editable or copied value.
  const mainDisplay = hasResult
    ? primary.replace(/'/g, "′").replace(/"/g, "″")
    : cleanExpression.length > 0
      ? cleanExpression
      : "0";
  const scale = Math.max(minimumSize / baseSize, fittedScale);
  const equationTextStyle = hasResult
    ? styles.completedEquation
    : [styles.liveEquation, { fontSize: baseSize * scale, letterSpacing: -1.5 * scale }];

  return (
    <View style={[styles.display, { minHeight: displayHeight }]}>
      <View style={styles.toolbar}>
        {showUnitToggle ? (
          <View style={styles.unitGroup}>
            {(["ft-in", "rounded-in"] as const).map(key => {
              const selected = selectedUnit === key;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={t(key === "ft-in" ? "Show result in feet and inches" : "Show result in inches")}
                  accessibilityState={{ selected }}
                  aria-pressed={selected}
                  onPress={() => onSelectUnit(key)}
                  style={[styles.unitToggle, selected && styles.selectedUnit]}
                >
                  <Text style={[styles.unitToggleText, selected && styles.selectedUnitText]}>
                    {key === "ft-in" ? "ft / in" : "in"}
                  </Text>
                  {selected && <View style={styles.unitUnderline} />}
                </Pressable>
              );
            })}
          </View>
        ) : <View />}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Open Workpad settings")}
          accessibilityValue={{ text: formatLabel + ", " + t("Precision") + " " + accuracy }}
          accessibilityHint={t("Choose precision and answer format, including decimal feet and inches.")}
          onPress={onOpenSettings}
          style={styles.precision}
        >
          <View style={styles.precisionText}>
            <Text style={styles.formatLabel}>{formatLabel}</Text>
            <Text style={styles.precisionValue}>{accuracy}</Text>
          </View>
          <AppIcon name="down" color={colors.primary} size={15} />
        </Pressable>
      </View>

      <View style={styles.valueArea}>
        <View style={styles.equationLine}>
          <View onLayout={hasResult ? undefined : readWidth}
            style={[styles.equationFrame, { height: equationHeight }]}>
            {/* Keep the native field mounted so the original tap places the caret.
                Ordinary keypad entry is painted from the same expression with Text:
                native font/selection updates must not hide part of a mixed fraction. */}
            <TextInput
              ref={inputRef}
              accessibilityLabel={t("Equation")}
              accessibilityHint={t("Tap to place the cursor, then use the calculator keys. Press equals to calculate.")}
              value={expression}
              placeholder={hasResult ? "" : "0"}
              placeholderTextColor={colors.text}
              selectionColor={colors.primary}
              selection={equationFocused ? selection : { start: expression.length, end: expression.length }}
              showSoftInputOnFocus={false}
              inputMode="none"
              autoCorrect={false}
              autoCapitalize="none"
              spellCheck={false}
              multiline={false}
              returnKeyType="done"
              onFocus={() => { onBeginEdit(); setEquationFocused(true); }}
              onBlur={() => setEquationFocused(false)}
              onSelectionChange={event => {
                if (inputRef.current?.isFocused()) onSelectionChange(event.nativeEvent.selection);
              }}
              onChangeText={onChangeText}
              onSubmitEditing={onSubmitEdit}
              style={[styles.equationInput, equationTextStyle]}
            />
            {!equationFocused && <ScrollView
              ref={equationMirrorRef}
              horizontal
              pointerEvents="none"
              accessible={false}
              accessibilityElementsHidden
              aria-hidden
              importantForAccessibility="no-hide-descendants"
              style={styles.equationMirror}
              contentContainerStyle={styles.equationContent}
              showsHorizontalScrollIndicator={false}
              onLayout={followLatest}
              onContentSizeChange={followLatest}
            >
              <Text testID="workpad-equation-display" numberOfLines={1}
                style={[styles.equationText, equationTextStyle]}>
                {expression || (hasResult ? "" : "0")}
              </Text>
            </ScrollView>}
          </View>
          {hasResult && <Text aria-hidden style={styles.completedEquation}> =</Text>}
        </View>
        {hasResult && (
          <View style={styles.resultRow}>
            <Pressable
              accessibilityLabel={t(copyLabel)}
              accessibilityRole="button"
              onPress={onCopy}
              style={({ pressed }) => [styles.copyButton, pressed && styles.actionPressed]}
            >
              {copyLabel === "Copy answer" ? <AppIcon name="copy" size={24} color={colors.primary} />
                : <Text accessibilityLiveRegion="polite" style={[styles.copyButtonText, copyLabel === "Copy failed" && styles.copyError]}>
                    {t(copyLabel)}
                  </Text>}
            </Pressable>
            <ScrollView horizontal ref={entryRef} style={[styles.entryScroll, { height: readoutHeight }]}
              contentContainerStyle={styles.equationContent} showsHorizontalScrollIndicator={false}
              onLayout={readWidth}
              onContentSizeChange={followLatest}>
              <FormattedMainValue value={mainDisplay} compact={compact} scale={scale} />
            </ScrollView>
          </View>
        )}
      </View>
      {/* Measure the unscaled text offscreen. Horizontal content has no width cap;
          unlike character-count guesses, this also measures units and fractions. */}
      <ScrollView horizontal scrollEnabled={false} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={styles.measurement} showsHorizontalScrollIndicator={false}>
        <FormattedMainValue value={mainDisplay} compact={compact} formatFraction={hasResult}
          onLayout={event => { naturalWidth.current = event.nativeEvent.layout.width; fitMeasuredText(); }} />
      </ScrollView>

      {!!feedback && <Pressable
        accessibilityRole="button" accessibilityLabel={t("Read calculation details")}
        onPress={() => setDetailsOpen(true)} style={styles.feedbackSlot}>
        {error ? (
          <Text accessibilityRole="alert" numberOfLines={1} style={styles.error}>
            {t(error)}
          </Text>
        ) : roundingNotice ? (
          <Text numberOfLines={1} style={styles.roundingNotice}>{t(roundingNotice)}</Text>
        ) : interpretation ? (
          <View style={styles.interpretationRow}>
            <Text numberOfLines={1} style={styles.interpretationText}>{t(`✦ Interpreted as ${interpretation}`)}
            </Text>
          </View>
        ) : null}
        <Text style={styles.detailsIcon}>ⓘ</Text>
      </Pressable>}

      <Modal transparent visible={detailsOpen} animationType="fade" onRequestClose={() => setDetailsOpen(false)}>
        <SafeAreaProvider>
          <SafeAreaView edges={["top", "bottom"]} style={styles.detailSafe}>
            <Pressable accessibilityLabel={t("Close calculation details")} onPress={() => setDetailsOpen(false)} style={styles.detailScrim} feedback="none" />
            <View style={styles.detailSheet}>
              <View style={styles.toolbar}>
                <Text style={styles.detailTitle}>{t("Calculation details")}</Text>
                <Pressable accessibilityRole="button" onPress={() => setDetailsOpen(false)} style={styles.editButton}>
                  <Text style={styles.editText}>{t("Done")}</Text>
                </Pressable>
              </View>
              <ScrollView>
                {cleanExpression ? <>
                  <Text style={styles.detailLabel}>{t("EQUATION")}</Text>
                  <Text selectable style={[styles.detailBody, styles.fullCalculation]}>{cleanExpression}</Text>
                </> : null}
                {hasResult ? <>
                  <Text style={styles.detailLabel}>{t("ANSWER")}</Text>
                  <Text selectable style={[styles.detailBody, styles.fullCalculation]}>{primary}</Text>
                </> : null}
                {error ? <Text style={styles.detailError}>{t(error)}</Text> : null}
                {roundingNotice ? <Text style={styles.detailBody}>{t(roundingNotice)}</Text> : null}
                {interpretation ? <Text style={styles.detailBody}>{t(`Interpreted as ${interpretation}`)}</Text> : null}
              </ScrollView>
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
  );
}

function FormattedMainValue({ value, compact, scale = 1, formatFraction = true, onLayout }: {
  value: string; compact: boolean; scale?: number; formatFraction?: boolean; onLayout?: (event: LayoutChangeEvent) => void;
}) {
  const styles = useStyles();

  const parsed = formatFraction ? parseFractionDisplay(value) : null;
  const sized = { fontSize: (compact ? COMPACT_ENTRY_SIZE : ENTRY_SIZE) * scale, letterSpacing: -1.5 * scale };

  if (!parsed) {
    return (
      <Text
        onLayout={onLayout}
        style={[styles.mainValue, compact && styles.mainValueCompact, sized]}
        numberOfLines={1}
      >
        {value}
      </Text>
    );
  }

  return (
    <Text
      onLayout={onLayout}
      style={[styles.mainValue, compact && styles.mainValueCompact, sized]}
      numberOfLines={1}
    >
      {parsed.before}
      <Text style={[styles.inlineFraction, { fontSize: (compact ? FontSize.heading : FontSize.screen) * scale, letterSpacing: -0.8 * scale }]}>
        {parsed.numerator}/{parsed.denominator}
      </Text>
      {parsed.after.length > 0 && (
        <Text style={[styles.inlineUnit, { fontSize: (compact ? FontSize.screen : FontSize.display) * scale }]}>{parsed.after}</Text>
      )}
    </Text>
  );
}

function parseFractionDisplay(value: string): {
  before: string;
  numerator: string;
  denominator: string;
  after: string;
} | null {
  const trimmed = value.trim();

  const match = trimmed.match(/^(.*?)(\d+)\/(\d+)(["″]?)$/);

  if (!match) return null;

  return {
    before: match[1],
    numerator: match[2],
    denominator: match[3],
    after: match[4],
  };
}

const useStyles = defineStyles(({ colors: Colors }) => ({
  display: { justifyContent: "space-between", paddingBottom: Space.xs },
  valueArea: { paddingRight: Space.xs, gap: 0 },
  equationInput: { height: "100%", color: Colors.text, fontVariant: ["tabular-nums"], textAlign: "right", padding: 0, borderWidth: 0, backgroundColor: Colors.transparent, includeFontPadding: false },
  equationText: { color: Colors.text, fontVariant: ["tabular-nums"], textAlign: "right", includeFontPadding: false },
  equationMirror: { ...StyleSheet.absoluteFill, backgroundColor: Colors.bg },
  equationLine: { alignItems: "center", flexDirection: "row" },
  equationFrame: { flex: 1 },
  completedEquation: { color: Colors.textMuted, fontSize: FontSize.section, fontWeight: "400" },
  liveEquation: { fontWeight: "600" },
  measurement: { position: "absolute", left: 0, right: 0, top: 0, height: 0, opacity: 0 },
  resultRow: { flexDirection: "row", alignItems: "center", gap: Space.xs, marginTop: -7 },
  entryScroll: { flex: 1, minWidth: 0 },
  mainValue: {
    color: Colors.text,
    fontSize: ENTRY_SIZE,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    textAlign: "right",
    lineHeight: 74,
  },
  mainValueCompact: { fontSize: COMPACT_ENTRY_SIZE, lineHeight: 56 },

  inlineFraction: {
    color: Colors.text,
    fontSize: FontSize.screen,
    fontWeight: "400",
    letterSpacing: -0.8,
  },

  inlineUnit: {
    color: Colors.text,
    fontSize: FontSize.display,
    fontWeight: "400",
  },

  feedbackSlot: {
    height: 48,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
  },

  interpretationRow: {
    alignItems: "center",
    flexDirection: "row",
    flex: 1,
  },

  interpretationText: {
    color: Colors.primary,
    flex: 1,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  error: {
    color: Colors.error,
    flex: 1,
    fontSize: FontSize.caption,
    fontWeight: "500",
    textAlign: "right",
  },

  roundingNotice: {
    color: Colors.textMuted,
    flex: 1,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  unitGroup: {
    alignItems: "center",
    flexDirection: "row",
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 2,
    marginLeft: 3,
  },
  unitToggle: {
    alignItems: "center",
    borderRadius: Radius.control,
    minHeight: 48,
    minWidth: 58,
    justifyContent: "center",
    paddingHorizontal: 13,
  },
  selectedUnit: { backgroundColor: Colors.surface2 },
  unitUnderline: { position: "absolute", bottom: 5, height: 3, width: 22, borderRadius: 2, backgroundColor: Colors.primary },
  unitToggleText: { color: Colors.textMuted, fontSize: 15, fontWeight: "600" },
  selectedUnitText: { color: Colors.text },
  copyButton: {
    alignItems: "center",
    minHeight: 48,
    justifyContent: "center",
    minWidth: 48,
    maxWidth: "33%",
    borderRadius: Radius.control,
  },
  copyButtonText: { color: Colors.primary, fontSize: FontSize.caption, fontWeight: "600" },
  copyError: { color: Colors.error },

  actionPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.98 }],
  },
  precision: {
    alignItems: "center", justifyContent: "center", flexDirection: "row",
    minHeight: 48, minWidth: 74, flexShrink: 1, paddingHorizontal: Space.xs, gap: 6, borderRadius: Radius.control,
  },
  precisionText: { flexShrink: 1, alignItems: "flex-end" },
  formatLabel: { textAlign: "right", fontSize: FontSize.caption, color: Colors.textMuted, fontWeight: "500" },
  precisionValue: { textAlign: "right", color: Colors.primary, fontSize: FontSize.body, fontWeight: "600", fontVariant: ["tabular-nums"] },
  toolbar: { flexDirection: "row", minHeight: 48, alignItems: "center", justifyContent: "space-between" },
  detailLabel: { color: Colors.textMuted, fontSize: FontSize.caption, fontWeight: "500", marginTop: Space.sm },
  fullCalculation: { fontSize: FontSize.subtitle, lineHeight: 28 },
  editButton: { minHeight: 48, minWidth: 54, paddingHorizontal: Space.xs, justifyContent: "center", alignItems: "center" },
  editText: { color: Colors.textMuted, fontSize: FontSize.caption, fontWeight: "500" },
  equationContent: { flexGrow: 1, justifyContent: "flex-end", alignItems: "center" },
  detailsIcon: { color: Colors.textMuted, fontSize: FontSize.body },
  detailSafe: { flex: 1, justifyContent: "flex-end" },
  detailScrim: { ...StyleSheet.absoluteFill, backgroundColor: Colors.overlay },
  detailSheet: { backgroundColor: Colors.surface, padding: Space.md, borderTopLeftRadius: Radius.sheet, borderTopRightRadius: Radius.sheet, maxHeight: "75%" },
  detailTitle: { fontFamily: Fonts.heading, color: Colors.text, fontSize: FontSize.subtitle, fontWeight: "600", flexShrink: 1 },
  detailBody: { color: Colors.text, fontSize: FontSize.label, lineHeight: 23, marginVertical: 10 },
  detailError: { color: Colors.error, fontSize: FontSize.label, lineHeight: 23, marginVertical: 10 },
}));
