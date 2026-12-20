import { useMeasurementI18n } from "../../screens/bending/measurementI18n";
import { FeedbackPressable as Pressable } from "../FeedbackPressable";
import Svg, { Path } from "react-native-svg";
import { Space, Radius, FontSize } from "../../theme/tokens";
import { useAppTheme, defineStyles } from "../../theme";
import React, { useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import type { CalcKey } from "../../utils/calc/engine";
import { COMMON_FRACTIONS, type FractionSpec } from "../../utils/calc/fractions";
export type { FractionSpec } from "../../utils/calc/fractions";

type Props = {
  onKeyPress: (key: CalcKey) => void;
  onPickFraction: (fraction: FractionSpec) => void;
  onExitFractionMode: () => void;
  fractionMode?: boolean;
  compact?: boolean;
};

type KeySpec = {
  key: CalcKey;
  label?: string;
  span?: number;
};

// Bending uses the same three columns without Workpad's arithmetic operators.
export const NUMBER_ROWS = [
  [{ key: "7" }, { key: "8" }, { key: "9" }],
  [{ key: "4" }, { key: "5" }, { key: "6" }],
  [{ key: "1" }, { key: "2" }, { key: "3" }],
  [{ key: "0" }, { key: "." }, { key: "FRAC", label: "½" }],
] as const;

const ROWS: KeySpec[][] = [
  [
    { key: "C" },
    { key: "⌫" },
    { key: "FT", label: "ft" },
    { key: "IN", label: "in" },
  ],
  [...NUMBER_ROWS[0], { key: "÷" }],
  [...NUMBER_ROWS[1], { key: "×" }],
  [...NUMBER_ROWS[2], { key: "-", label: "−" }],
  [...NUMBER_ROWS[3], { key: "+" }],
  [{ key: "=", span: 4 }],
];

export default function CalcKeypad({
  onKeyPress,
  onPickFraction,
  onExitFractionMode,
  fractionMode = false,
  compact = false,
}: Props) {
  const { t } = useMeasurementI18n();
  const styles = useStyles();
  const { theme: { colors: Colors } } = useAppTheme();

  const [customNumerator, setCustomNumerator] = useState("");
  const [customDenominator, setCustomDenominator] = useState("");
  const [customError, setCustomError] = useState("");
  const denominatorInputRef = useRef<TextInput | null>(null);

  function resetCustomFraction() {
    setCustomNumerator("");
    setCustomDenominator("");
    setCustomError("");
  }

  function exitFractionMode() {
    resetCustomFraction();
    onExitFractionMode();
  }

  function pressFractionUtility(key: CalcKey) {
    resetCustomFraction();
    onKeyPress(key);
  }

  function pickFraction(fraction: FractionSpec) {
    resetCustomFraction();
    onPickFraction(fraction);
  }

  function updateCustomValue(
    value: string,
    setter: React.Dispatch<React.SetStateAction<string>>,
  ) {
    setter(value);
    setCustomError("");
  }

  function submitCustomFraction() {
    if (/\D/.test(customNumerator + customDenominator)) {
      setCustomError("Use digits only for the top and bottom numbers.");
      return;
    }
    const numerator = Number(customNumerator);
    const denominator = Number(customDenominator);

    if (!customNumerator || !customDenominator || denominator === 0) {
      setCustomError("Enter both numbers. The bottom number cannot be zero.");
      return;
    }

    if (numerator <= 0 || numerator >= denominator) {
      setCustomError("Use a fraction greater than 0 and less than 1.");
      return;
    }

    pickFraction({
      label: `${numerator}/${denominator}`,
      value: numerator / denominator,
    });
  }

  if (fractionMode) {
    const fractionRows = chunkFractions(COMMON_FRACTIONS);

    return (
      <View
        accessibilityLabel={t("Fraction keypad")}
        style={[styles.container, compact && styles.containerCompact]}
      >
        <View
          style={[
            styles.row,
            styles.fractionUtilityRow,
            compact && styles.fractionUtilityRowCompact,
          ]}
        >
          <Pressable
            accessibilityLabel={t("Return to number keypad")}
            accessibilityRole="button"
            hitSlop={4}
            onPress={exitFractionMode}
            style={({ pressed }) => [
              styles.keyBase,
              compact && styles.keyCompact,
              styles.backKey,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backKeyText}>{t("← Back")}</Text>
          </Pressable>

          {ROWS[0].slice(1).map((item) => (
            <CalcKeyButton
              key={`fraction-utility-${item.key}`}
              item={item}
              compact={compact}
              onPress={() => pressFractionUtility(item.key)}
            />
          ))}
        </View>

        <Text style={styles.fractionSectionLabel}>{t("Common fractions")}</Text>

        {fractionRows.map((row, rowIndex) => (
          <View
            key={`fraction-row-${rowIndex}`}
            style={[styles.row, styles.fractionChoiceRow]}
          >
            {row.map((fraction) => (
              <FractionButton
                compact={compact}
                fraction={fraction}
                key={fraction.label}
                onPress={() => pickFraction(fraction)}
              />
            ))}

            {Array.from({ length: 4 - row.length }).map((_, spacerIndex) => (
              <View
                aria-hidden
                key={`fraction-spacer-${rowIndex}-${spacerIndex}`}
                style={styles.keySpacer}
              />
            ))}
          </View>
        ))}

        <View
          style={[
            styles.customFractionCard,
            compact && styles.customFractionCardCompact,
          ]}
        >
          <Text style={styles.customFractionTitle}>{t("Custom fraction")}</Text>

          <View style={styles.customFractionRow}>
            <View style={styles.customField}>
              <Text style={styles.customFieldLabel}>{t("Top")}</Text>
              <TextInput
                accessibilityLabel={t("Custom fraction numerator")}
                keyboardType="number-pad"
                maxLength={3}
                onChangeText={(value) =>
                  updateCustomValue(value, setCustomNumerator)
                }
                onSubmitEditing={() => denominatorInputRef.current?.focus()}
                placeholder="1"
                placeholderTextColor={Colors.textSubtle}
                returnKeyType="next"
                selectTextOnFocus
                style={styles.customInput}
                value={customNumerator}
              />
            </View>

            <Text aria-hidden style={styles.customSlash}>
              /
            </Text>

            <View style={styles.customField}>
              <Text style={styles.customFieldLabel}>{t("Bottom")}</Text>
              <TextInput
                accessibilityLabel={t("Custom fraction denominator")}
                keyboardType="number-pad"
                maxLength={3}
                onChangeText={(value) =>
                  updateCustomValue(value, setCustomDenominator)
                }
                onSubmitEditing={submitCustomFraction}
                placeholder="16"
                placeholderTextColor={Colors.textSubtle}
                ref={denominatorInputRef}
                returnKeyType="done"
                selectTextOnFocus
                style={styles.customInput}
                value={customDenominator}
              />
            </View>

            <Pressable
              accessibilityLabel={t("Add custom fraction")}
              accessibilityRole="button"
              onPress={submitCustomFraction}
              style={({ pressed }) => [
                styles.customAddKey,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.customAddKeyText}>{t("Add")}</Text>
            </Pressable>
          </View>

          {!!customError && (
            <Text accessibilityRole="alert" style={styles.customError}>
              {t(customError)}
            </Text>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, compact && styles.containerCompact, styles.numberPad]}>
      {ROWS.map((row, rowIndex) => (
        <View key={rowIndex} style={[styles.row, compact && styles.rowCompact]}>
          {row.map((item) => (
            <CalcKeyButton
              key={`${item.key}-${rowIndex}`}
              item={item}
              compact={compact}
              onPress={() => onKeyPress(item.key)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function chunkFractions(fractions: FractionSpec[]): FractionSpec[][] {
  const rows: FractionSpec[][] = [];

  for (let index = 0; index < fractions.length; index += 4) {
    rows.push(fractions.slice(index, index + 4));
  }

  return rows;
}

function FractionButton({
  compact,
  fraction,
  onPress,
}: {
  compact: boolean;
  fraction: FractionSpec;
  onPress: () => void;
}) {
  const { t } = useMeasurementI18n();
  const styles = useStyles();

  return (
    <Pressable
      accessibilityLabel={t(`${fraction.label} inch`)}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.keyBase,
        compact && styles.keyCompact,
        styles.fractionKey,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.fractionKeyText}>{fraction.label}</Text>
    </Pressable>
  );
}

export function CalcKeyButton({
  item,
  compact,
  onPress,
  accessibilityLabel,
  disabled = false,
}: {
  item: KeySpec;
  compact: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  disabled?: boolean;
}) {
  const { t } = useMeasurementI18n();
  const styles = useStyles();

  const { theme: { colors } } = useAppTheme();
  const variant = getVariant(item.key);
  const label = item.label ?? item.key;

  return (
    <Pressable
      accessibilityLabel={t(accessibilityLabel ?? getAccessibilityLabel(item.key))}
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.keyBase,
        compact && styles.keyCompact,
        item.span === 4 && styles.keyFull,
        variant === "operator" && styles.keyOperator,
        variant === "primary" && styles.keyPrimary,
        variant === "utility" && styles.keyUtility,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
      hitSlop={4}
    >
      {item.key === "⌫" ? (
        <Svg width={25} height={25} viewBox="0 0 24 24" aria-hidden>
          <Path d="M20 4.8H9a2 2 0 0 0-1.6.8L2.2 12l5.2 6.4a2 2 0 0 0 1.6.8h11a1.8 1.8 0 0 0 1.8-1.8V6.6A1.8 1.8 0 0 0 20 4.8Z M11 9l6 6m0-6-6 6"
            stroke={colors.text} strokeWidth={1.65} strokeLinejoin="round" strokeLinecap="round" fill="none" />
        </Svg>
      ) : item.key === "FRAC" ? (
        <View style={styles.fractionMenu}>
          <Text style={styles.keyText}>{label}</Text>
          <Svg width={12} height={8} viewBox="0 0 12 8" aria-hidden>
            <Path d="M1 1h10L6 7Z" fill={colors.text} />
          </Svg>
        </View>
      ) : (
        <Text style={[
            styles.keyText,
            variant === "operator" && styles.keyTextOperator,
            variant === "primary" && styles.keyTextPrimary,
            variant === "utility" && styles.keyTextUtility,
          ]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

function getAccessibilityLabel(key: CalcKey): string {
  const labels: Partial<Record<CalcKey, string>> = {
    C: "Clear",
    "⌫": "Delete last entry",
    FT: "Feet",
    IN: "Inches",
    FRAC: "Choose fraction",
    "×": "Multiply",
    "÷": "Divide",
    "+": "Add numbers",
    "-": "Subtract",
    "=": "Calculate",
    ".": "Decimal point",
  };

  return labels[key] ?? key;
}

type Variant = "default" | "operator" | "primary" | "utility";

function getVariant(k: CalcKey): Variant {
  if (k === "=") return "primary";
  if (k === "+" || k === "-" || k === "×" || k === "÷") return "operator";
  if (k === "FT" || k === "IN" || k === "⌫" || k === "C") return "utility";
  return "default";
}

const useStyles = defineStyles(({ colors: Colors }) => ({
  container: { flexGrow: 1, minHeight: 358, maxHeight: 624, gap: 9 },
  containerCompact: { minHeight: 328, gap: 8 },
  numberPad: { flexBasis: 0, flexShrink: 1 },
  fractionMenu: { flexDirection: "row", alignItems: "center", gap: 4 },
  row: { flex: 1, flexDirection: "row", gap: 10, minHeight: 48 },
  rowCompact: { gap: 8 },
  keyBase: {
    flex: 1,
    minHeight: 52,
    borderRadius: Radius.card,
    backgroundColor: Colors.key,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.border,
  },
  keyFull: { flex: 4.25 },
  keyCompact: { minHeight: 48, borderRadius: Radius.control },
  keyOperator: { backgroundColor: Colors.keyOperator },
  keyPrimary: { backgroundColor: Colors.action },
  keyUtility: { backgroundColor: Colors.keyUtility },
  disabled: { opacity: 0.35 },

  fractionUtilityRow: {
    flexBasis: 60,
    flexGrow: 0,
    flexShrink: 0,
    height: 60,
  },

  fractionUtilityRowCompact: {
    flexBasis: 52,
    height: 52,
  },

  backKey: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primaryMuted,
  },

  backKeyText: {
    color: Colors.primary,
    fontSize: FontSize.label,
    fontWeight: "500",
  },

  fractionSectionLabel: {
    color: Colors.textMuted,
    flexShrink: 0,
    fontSize: FontSize.caption,
    fontWeight: "500",
    letterSpacing: 0.7,
    marginLeft: Space.xxs,
    textTransform: "uppercase",
  },

  fractionChoiceRow: {
    minHeight: 52,
  },

  fractionKey: {
    backgroundColor: Colors.surface2,
  },

  fractionKeyText: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: "500",
  },

  keySpacer: {
    flex: 1,
  },

  customFractionCard: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
    borderRadius: Radius.large,
    borderWidth: 1,
    flexGrow: 0,
    gap: Space.xs,
    padding: Space.sm,

  },

  customFractionCardCompact: {
    gap: 6,
    paddingVertical: 9,
  },

  customFractionTitle: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  customFractionRow: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: Space.xs,
  },

  customField: {
    flex: 1,
    gap: Space.xxs,
  },

  customFieldLabel: {
    color: Colors.textSubtle,
    fontSize: FontSize.caption,
    fontWeight: "500",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },

  customInput: {
    backgroundColor: Colors.surface2,
    borderColor: Colors.border,
    borderRadius: Radius.control,
    borderTopColor: Colors.border,
    borderBottomColor: Colors.border,
    borderWidth: 1,

    color: Colors.text,
    fontSize: FontSize.subtitle,
    fontWeight: "500",
    height: 48,
    paddingHorizontal: 10,
    textAlign: "center",
  },

  customSlash: {
    color: Colors.textMuted,
    fontSize: FontSize.title,
    fontWeight: "500",
    lineHeight: 48,
  },

  customAddKey: {
    alignItems: "center",
    backgroundColor: Colors.action,
    borderColor: Colors.primary,
    borderRadius: Radius.control,
    borderWidth: 1,
    height: 48,
    justifyContent: "center",
    paddingHorizontal: 18,

  },

  customAddKeyText: {
    color: Colors.inverseText,
    fontSize: FontSize.label,
    fontWeight: "500",
  },

  customError: {
    color: Colors.error,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.98 }],

  },

  keyText: { color: Colors.text, fontSize: 26, fontWeight: "500" },
  keyTextOperator: { color: Colors.primary, fontSize: 30 },
  keyTextPrimary: { color: Colors.inverseText, fontSize: FontSize.screen, fontWeight: "600" },
  keyTextUtility: { color: Colors.text, fontSize: FontSize.section, fontWeight: "600" },
}));
