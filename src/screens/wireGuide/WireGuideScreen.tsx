import { AppIcon } from "../../components/AppIcon";
import { useAppTheme } from "../../theme";
import { Conductor } from "./Conductor";
import { useI18n } from "../../i18n";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { returnHome } from "../../utils/navigation";
import { useStoredValue } from "../../hooks/useStoredValue";
import { wireGuidePreferences } from "../../state/preferenceStores";
import { DEFAULT_WIRE_GUIDE_PREFERENCES, type WireGuidePreferences } from "../../utils/storage/wireGuidePreferences";
import { StorageStatus } from "../../components/StorageStatus";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { BackButton } from "../../components/BackButton";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import {
  AMBIENT_OPTIONS,
  calculateAmpacity,
  CONDUCTOR_COUNT_OPTIONS,
  DEFAULT_AMPACITY_CONDITIONS,
  formatWireSize,
  getAmpacityRows,
  type AmbientBand,
  type ConductorCountBand,
  type ConductorMaterial,
  type LimitingReason,
  type LugRating,
  type WireSize,
} from "../../utils/wireGuide/ampacity";
import { useStyles } from "./styles";

type SheetKind = "size" | "aluminum-size" | "lug" | "ambient" | "conductors" | null;

const COMMON_COPPER: WireSize[] = ["14", "12", "10", "8", "6"];
const COMMON_ALUMINUM: WireSize[] = ["12", "10", "8", "6", "4"];

function pulse() {
  Haptics.selectionAsync().catch(() => {});
}

function percent(factor: number) {
  return `${Math.round(factor * 100)}%`;
}

function reasonLabel(reason: LimitingReason, effectiveLugRating: string, t: (source: string, params?: Record<string, string>) => string): string {
  if (reason === "small-wire") return t("Small-wire protection limit");
  if (reason === "termination") return t("{{rating}}°C equipment connection limit", { rating: effectiveLugRating });
  if (reason === "ambient") return t("Reduced for surrounding temperature");
  return t("Reduced for grouped conductors");
}

export default function WireGuideScreen() {
  const styles = useStyles();
  const { t } = useI18n();
  const { theme: { colors }, reduceMotion } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();

  const stored = useStoredValue(wireGuidePreferences);
  const [temporary, setTemporary] = useState<WireGuidePreferences | null>(null);
  const [reloadFailed, setReloadFailed] = useState(false);
  const setup = stored.ready ? stored.value : temporary ?? stored.value;
  const { material, size, lugRating, ambientBand, conductorCountBand } = setup;

  const [sheet, setSheet] = useState<SheetKind>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const result = useMemo(
    () => calculateAmpacity(material, size, { ambientBand, conductorCountBand, lugRating }),
    [ambientBand, conductorCountBand, lugRating, material, size],
  );
  const commonSizes = material === "copper" ? COMMON_COPPER : COMMON_ALUMINUM;
  const selectedIsOther = !commonSizes.includes(size);
  // Keep common gauges on one row where 48-point controls fit. Longer kcmil
  // labels and larger text use a second row instead of shrinking the targets.
  const compact = width < 380 || fontScale > 1.1 || Number(size) >= 250;
  const stacked = fontScale > 1.35 || width < 315;
  const ambientLabel = t(AMBIENT_OPTIONS.find(({ id }) => id === ambientBand)?.label ?? "78–86°F");
  const conductorCountLabel = CONDUCTOR_COUNT_OPTIONS.find(({ id }) => id === conductorCountBand)?.label ?? "1–3";
  const conditionsChanged = ambientBand !== "78-86" || conductorCountBand !== "1-3";

  function change(patch: Partial<WireGuidePreferences>) {
    function apply(current: WireGuidePreferences) {
      const next = { ...current, ...patch };
      // A rapid second tap can still refer to the previous material's buttons.
      return getAmpacityRows(next.material).some(row => row.size === next.size) ? next : current;
    }
    if (!stored.ready) setTemporary(current => current && apply(current));
    else void stored.setValue(apply);
  }

  async function reloadLatest() {
    setSheet(null);
    setReloadFailed(false);
    if (!await wireGuidePreferences.reloadLatest()) setReloadFailed(true);
  }

  function chooseMaterial(nextMaterial: ConductorMaterial) {
    pulse();
    if (nextMaterial === "aluminum" && size === "14") {
      setSheet("aluminum-size");
      return;
    }
    change({ material: nextMaterial });
  }

  function chooseSize(nextSize: WireSize) {
    pulse();
    change(sheet === "aluminum-size" ? { material: "aluminum", size: nextSize } : { size: nextSize });
    setSheet(null);
  }

  function resetConditions() {
    pulse();
    change({
      ambientBand: DEFAULT_AMPACITY_CONDITIONS.ambientBand,
      conductorCountBand: DEFAULT_AMPACITY_CONDITIONS.conductorCountBand,
    });
  }

  const reasons = result.limitingReasons;
  const combined = reasons.includes("ambient") && reasons.includes("grouping");
  const resultNote = reasons
    .filter(reason => !combined || reason !== "grouping")
    .map(reason => combined && reason === "ambient"
      ? t("Temperature and grouping reduce this limit")
      : reasonLabel(reason, result.effectiveLugRating, t))
    .join(" · ");
  const context = t("{{material}} THHN / THWN-2 • {{ambient}} • {{count}} current-carrying", {
    material: material === "copper" ? t("Copper") : t("Aluminum"),
    ambient: ambientLabel,
    count: conductorCountLabel,
  });

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <ScreenHeader>
        <BackButton accessibilityLabel={t("Return to toolbox home")}
          onPress={() => {
            pulse();
            returnHome();
          }} />
        <ScreenTitle>{t("Wire Guide")}</ScreenTitle>
        <View style={styles.saveIndicator}>
          {stored.saving && <ActivityIndicator accessibilityLabel={t("Saving…")} color={colors.primary} />}
        </View>
      </ScreenHeader>

      {stored.conflict ? (
        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.notice}>
            <Text accessibilityRole="alert" style={styles.noticeText}>{t("Saved settings changed elsewhere. This setup was not saved.")}</Text>
            <Text style={styles.noticeText}>{formatWireSize(size)} · {context} · {lugRating === "unknown" ? t("Not sure") : t("{{rating}}°C marked", { rating: lugRating })}</Text>
            {reloadFailed && <Text accessibilityRole="alert" style={styles.noticeText}>{t("Could not reload. Your setup is unchanged.")}</Text>}
            <Pressable
              accessibilityRole="button" disabled={stored.loading || stored.saving}
              style={styles.recoveryButton}
              onPress={reloadLatest}
            >
              <Text style={styles.recoveryLabel}>{t("Discard this setup and load saved settings")}</Text>
            </Pressable>
          </View>
        </ScrollView>
      ) : temporary && !stored.ready ? (
        <View style={styles.notice}>
          <Text accessibilityRole="alert" style={styles.noticeText}>{t("Temporary setup. Changes will be lost when you leave.")}</Text>
          <Pressable
            accessibilityRole="button" style={styles.recoveryButton}
            onPress={() => { setTemporary(null); void stored.retry(); }}
          >
            <Text style={styles.recoveryLabel}>{t("Return to saved settings")}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          {(!stored.ready || stored.error) && (
            <StorageStatus state={stored} onRetry={stored.retry} label={t("Wire Guide settings")} />
          )}
          {stored.error === "load" && (
            <Pressable
              accessibilityRole="button" style={styles.recoveryButton}
              onPress={() => setTemporary(DEFAULT_WIRE_GUIDE_PREFERENCES)}
            >
              <Text style={styles.recoveryLabel}>{t("Use temporary settings")}</Text>
            </Pressable>
          )}
        </>
      )}
      {!stored.conflict && (stored.ready || temporary) && <ScrollView
        bounces={false}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.promptRow}>
          <View style={styles.promptCopy}>
            <Text accessibilityRole="header" style={styles.promptTitle}>{t("Ampacity")}</Text>
            <Text style={styles.promptHint}>{t("Copper or aluminum THHN / THWN-2").replace(" THHN", "\nTHHN")}</Text>
          </View>
          {!stacked && <Conductor material={material} width={Math.min(width * 0.4, 183)} />}
        </View>

        <View style={[styles.segmented, stacked && styles.stacked]}>
          {(["copper", "aluminum"] as ConductorMaterial[]).map((option) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: material === option }}
              aria-pressed={material === option}
              key={option}
              onPress={() => chooseMaterial(option)}
              style={({ pressed }) => [
                styles.segment,
                material === option && styles.segmentSelected,
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.materialDot, option === "aluminum" && styles.materialDotAluminum]} />
              <Text style={[styles.segmentText, material === option && styles.segmentTextSelected]}>
                {option === "copper" ? t("Copper") : t("Aluminum")}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>{t("Wire size")}</Text>
          <Text style={styles.sectionHint}>{t("Tap the marking on the conductor")}</Text>
        </View>
        <View style={styles.sizeRow}>
          {commonSizes.map((option) => (
            <Pressable
              accessibilityLabel={t("Wire size {{size}}", { size: formatWireSize(option) })}
              accessibilityRole="button"
              accessibilityState={{ selected: size === option }}
              aria-pressed={size === option}
              key={option}
              onPress={() => chooseSize(option)}
              style={({ pressed }) => [
                styles.sizeButton,
                compact && styles.sizeGridButton,
                stacked && styles.sizeLargeButton,
                size === option && styles.sizeButtonSelected,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.sizeButtonText, size === option && styles.sizeButtonTextSelected]}>
                {formatWireSize(option)}
              </Text>
            </Pressable>
          ))}
          <Pressable
            accessibilityHint={t("Opens all supported wire sizes")}
            accessibilityRole="button"
            accessibilityState={{ selected: selectedIsOther }}
            aria-pressed={selectedIsOther}
            onPress={() => {
              pulse();
              setSheet("size");
            }}
            style={({ pressed }) => [
              styles.sizeButton,
              styles.otherSizeButton,
              compact && styles.sizeGridButton,
              stacked && styles.sizeLargeButton,
              selectedIsOther && styles.sizeButtonSelected,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.otherSizeText, selectedIsOther && styles.sizeButtonTextSelected]}>
              {selectedIsOther ? formatWireSize(size) : t("Other")}
            </Text>
            <AppIcon name="down" size={15} color={selectedIsOther ? colors.inverseText : colors.primary} />
          </Pressable>
        </View>

        <Pressable
          accessibilityHint={t("Opens equipment connection rating choices")}
          accessibilityRole="button"
          onPress={() => {
            pulse();
            setSheet("lug");
          }}
          style={({ pressed }) => [styles.connectionCard, pressed && styles.pressed]}
        >
          <View style={styles.connectionCopy}>
            <View style={styles.connectionTop}>
              <Text style={styles.connectionLabel}>{sentenceCase(t("EQUIPMENT CONNECTION"))}</Text>
              <View style={styles.connectionSelection}>
                <Text style={styles.connectionValue}>
                  {lugRating === "unknown" ? t("Not sure") : t("{{rating}}°C marked", { rating: lugRating })}
                </Text>
                <AppIcon name="right" size={17} color={colors.primary} />
              </View>
            </View>
            <Text style={styles.connectionHint}>
              {lugRating === "unknown"
                ? t("Using {{rating}}°C until you check the lug", { rating: result.effectiveLugRating })
                : t("Using the temperature marked on the equipment")}
            </Text>
          </View>
        </Pressable>

        <View style={styles.resultCard}>
          <Text style={styles.resultTitle}>
            {reasons.includes("small-wire") ? t("Guide limit with small-wire protection") : t("Ampacity estimate")}
          </Text>
          <View style={styles.resultTopRow}>
            <Text accessibilityLiveRegion="polite" style={[styles.ampValue, compact && styles.ampCompact]}>
              {result.finalAmpacity}<Text style={styles.ampUnit}> A</Text>
            </Text>
            <View style={styles.resultWireBadge}>
              <Text style={styles.resultWireSize}>{formatWireSize(size)}</Text>
              <Text style={styles.resultWireMaterial}>{material === "copper" ? "CU" : "AL"}</Text>
            </View>
          </View>

          <Text style={styles.limitText}>{resultNote || t("No additional reduction applies")}</Text>

          <Text style={styles.resultContext}>{context}</Text>
          {result.checkTerminationTable && (
            <View style={styles.notice}>
              <Text accessibilityRole="alert" style={styles.noticeTitle}>{t("Check the table")}</Text>
              <Text style={styles.noticeText}>{t("This 60°C aluminum value differs from the comparison table. Verify the applicable table before using this estimate.")}</Text>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showBreakdown }}
            aria-expanded={showBreakdown}
            onPress={() => {
              pulse();
              setShowBreakdown((current) => !current);
            }}
            style={({ pressed }) => [styles.breakdownButton, pressed && styles.pressed]}
          >
            <Text style={styles.breakdownButtonText}>{showBreakdown ? t("Hide calculation") : t("Why this answer?")}</Text>
            <Chevron expanded={showBreakdown} action />
          </Pressable>

          {showBreakdown ? (
            <View style={styles.breakdown}>
              <BreakdownRow label={t("90°C conductor starting value")} value={`${result.baseAmpacity} A`} />
              <BreakdownRow label={t("Temperature factor ({{temperature}})", { temperature: ambientLabel })} value={percent(result.ambientFactor)} />
              <BreakdownRow label={t("Grouping factor ({{count}} conductors)", { count: conductorCountLabel })} value={percent(result.conductorFactor)} />
              <BreakdownRow label={t("After heat and grouping")} value={`${result.adjustedAmpacity} A`} />
              <BreakdownRow label={t("{{rating}}°C equipment limit", { rating: result.effectiveLugRating })} value={`${result.terminationLimit} A`} />
              {result.smallWireLimit !== null ? (
                <BreakdownRow label={t("Small-wire limit")} value={`${result.smallWireLimit} A`} />
              ) : null}
              <View style={styles.breakdownRule} />
              <BreakdownRow emphasis label={t("Lowest limit, rounded down to whole amps")} value={`${result.finalAmpacity} A`} />
            </View>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showAdvanced }}
          aria-expanded={showAdvanced}
          onPress={() => {
            pulse();
            setShowAdvanced((current) => !current);
          }}
          style={({ pressed }) => [styles.advancedHeader, pressed && styles.pressed]}
        >
          <View style={styles.advancedHeaderCopy}>
            <Text style={styles.advancedEyebrow}>{t("JOB CONDITIONS")}</Text>
            <Text style={styles.advancedTitle}>{t("Advanced adjustments")}</Text>
          </View>
          {conditionsChanged ? <View style={styles.activeBadge}><Text style={styles.activeBadgeText}>{t("ON")}</Text></View> : null}
          <Chevron expanded={showAdvanced} />
        </Pressable>

        {showAdvanced ? (
          <View style={styles.advancedCard}>
            <SettingRow
              hint={t("Air around the conductor")}
              label={t("Temperature")}
              onPress={() => setSheet("ambient")}
              value={ambientLabel}
            />
            <View style={styles.settingRule} />
            <SettingRow
              hint={t("In this raceway or cable")}
              label={t("Current-carrying wires")}
              onPress={() => setSheet("conductors")}
              value={conductorCountLabel}
            />
            <Text style={styles.advancedHelp}>
              {t("Equipment grounds do not count here. Neutrals can count in some systems—verify when unsure.")}</Text>
            {conditionsChanged ? (
              <Pressable
                accessibilityRole="button"
                onPress={resetConditions}
                style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}
              >
                <Text style={styles.resetButtonText}>{t("Reset job conditions")}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View style={styles.referenceNote}>
          <Text style={styles.referenceTitle}>{t("FIELD REFERENCE")}</Text>
          <Text style={styles.referenceText}>
            {t("This checks conductor ampacity—it does not automatically choose a breaker. Continuous loads, equipment rules, cable type, installation method, local requirements, and job specifications can change the final design. Verify labels and conditions before installation.")}</Text>
        </View>
      </ScrollView>}

      <SelectionSheet
        reduceMotion={reduceMotion}
        kind={stored.conflict ? null : sheet}
        material={sheet === "aluminum-size" ? "aluminum" : material}
        onClose={() => setSheet(null)}
        onSelectAmbient={(next) => {
          pulse();
          change({ ambientBand: next });
          setSheet(null);
        }}
        onSelectConductors={(next) => {
          pulse();
          change({ conductorCountBand: next });
          setSheet(null);
        }}
        onSelectLug={(next) => {
          pulse();
          change({ lugRating: next });
          setSheet(null);
        }}
        onSelectSize={chooseSize}
        selectedAmbient={ambientBand}
        selectedConductors={conductorCountBand}
        selectedLug={lugRating}
        selectedSize={size}
      />
    </SafeAreaView>
  );
}

// The translation catalog stores legacy section labels in all caps.
function sentenceCase(label: string) {
  return label.slice(0, 1) + label.slice(1).toLowerCase();
}

function Chevron({ expanded, action = false }: { expanded: boolean; action?: boolean }) {
  const { theme: { colors } } = useAppTheme();
  return (
    <View style={{ transform: [{ rotate: expanded ? "-90deg" : "0deg" }] }}>
      <AppIcon name="right" size={20} color={action ? colors.inverseText : colors.primary} />
    </View>
  );
}

function SettingRow({ hint, label, onPress, value }: { hint: string; label: string; onPress: () => void; value: string }) {
  const styles = useStyles();
  const { theme: { colors } } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        pulse();
        onPress();
      }}
      style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
    >
      <View style={styles.settingCopy}>
        <Text style={styles.settingLabel}>{label}</Text>
        <Text style={styles.settingHint}>{hint}</Text>
      </View>
      <Text style={styles.settingValue}>{value}</Text>
      <AppIcon name="right" size={17} color={colors.primary} />
    </Pressable>
  );
}

function BreakdownRow({ emphasis = false, label, value }: { emphasis?: boolean; label: string; value: string }) {
  const styles = useStyles();

  return (
    <View style={styles.breakdownRow}>
      <Text style={[styles.breakdownLabel, emphasis && styles.breakdownEmphasis]}>{label}</Text>
      <Text style={[styles.breakdownValue, emphasis && styles.breakdownValueEmphasis]}>{value}</Text>
    </View>
  );
}

type SelectionSheetProps = {
  reduceMotion: boolean;
  kind: SheetKind;
  material: ConductorMaterial;
  onClose: () => void;
  onSelectAmbient: (value: AmbientBand) => void;
  onSelectConductors: (value: ConductorCountBand) => void;
  onSelectLug: (value: LugRating) => void;
  onSelectSize: (value: WireSize) => void;
  selectedAmbient: AmbientBand;
  selectedConductors: ConductorCountBand;
  selectedLug: LugRating;
  selectedSize: WireSize;
};

function SelectionSheet(props: SelectionSheetProps) {
  const styles = useStyles();
  const { t } = useI18n();

  const titles: Record<Exclude<SheetKind, null>, { eyebrow: string; title: string }> = {
    "aluminum-size": { eyebrow: "ALUMINUM", title: "Choose an aluminum wire size" },
    ambient: { eyebrow: "SURROUNDING AIR", title: "Temperature" },
    conductors: { eyebrow: "RACEWAY OR CABLE", title: "Current-carrying wires" },
    lug: { eyebrow: "READ THE EQUIPMENT LABEL", title: "Connection rating" },
    size: { eyebrow: props.material === "copper" ? "COPPER" : "ALUMINUM", title: "Choose wire size" },
  };
  const heading = props.kind ? titles[props.kind] : titles.size;

  return (
    <Modal accessibilityLabel={t(heading.title)} animationType={props.reduceMotion ? "none" : "slide"} onRequestClose={props.onClose} transparent visible={props.kind !== null}>
      <SafeAreaProvider>
        <SafeAreaView edges={["top", "bottom"]} style={styles.modalSafe}>
          <View aria-hidden style={styles.modalScrim} onStartShouldSetResponder={() => true} onResponderRelease={props.onClose} />
          <View accessibilityViewIsModal style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={styles.sheetHeadingCopy}>
                <Text style={styles.sheetEyebrow}>{t(heading.eyebrow)}</Text>
                <Text accessibilityRole="header" style={styles.sheetTitle}>{t(heading.title)}</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={props.onClose} style={styles.doneButton}>
                <Text style={styles.doneButtonText}>{props.kind === "aluminum-size" ? t("Cancel") : t("Done")}</Text>
              </Pressable>
            </View>

            {props.kind === "size" || props.kind === "aluminum-size" ? (
              <ScrollView contentContainerStyle={styles.sizeGrid}>
                {props.kind === "aluminum-size" && (
                  <Text style={styles.sizeSwitchHint}>{t("#14 aluminum is outside this guide. Select the actual wire size.")}</Text>
                )}
                {getAmpacityRows(props.material).map(({ size: option }) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: props.selectedSize === option }}
                    aria-pressed={props.selectedSize === option}
                    key={option}
                    onPress={() => props.onSelectSize(option)}
                    style={({ pressed }) => [
                      styles.sheetSizeOption,
                      Number(option) >= 250 && styles.wideGauge,
                      props.selectedSize === option && styles.sheetOptionSelected,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.sheetSizeText, props.selectedSize === option && styles.sheetOptionTextSelected]}>
                      {formatWireSize(option)}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}

            {props.kind === "lug" ? (
              <ScrollView contentContainerStyle={styles.optionList}>
                {([
                  { id: "unknown" as const, label: "Not sure", hint: "Uses a conservative default until you check" },
                  { id: "60" as const, label: "60°C marked", hint: "Equipment terminal or conductor limit" },
                  { id: "75" as const, label: "75°C marked", hint: "Common on listed equipment and larger conductors" },
                  { id: "90" as const, label: "90°C marked", hint: "Use only when the equipment connection is marked 90°C" },
                ]).map((option) => (
                  <SheetOption
                    hint={t(option.hint)}
                    key={option.id}
                    label={t(option.label)}
                    onPress={() => props.onSelectLug(option.id)}
                    selected={props.selectedLug === option.id}
                  />
                ))}
                <Text style={styles.sheetHelp}>{t("Look for a temperature marking on the breaker, lug, or equipment instructions.")}</Text>
              </ScrollView>
            ) : null}

            {props.kind === "ambient" ? (
              <ScrollView contentContainerStyle={styles.optionList}>
                {AMBIENT_OPTIONS.map((option) => (
                  <SheetOption
                    hint={option.factor90 === 1 ? t("Normal reference range") : t("{{factor}} adjustment factor", { factor: percent(option.factor90) })}
                    key={option.id}
                    label={t(option.label)}
                    onPress={() => props.onSelectAmbient(option.id)}
                    selected={props.selectedAmbient === option.id}
                  />
                ))}
                <Text style={styles.sheetHelp}>{t("Temperatures above 185°F are outside this guide.")}</Text>
              </ScrollView>
            ) : null}

            {props.kind === "conductors" ? (
              <ScrollView contentContainerStyle={styles.optionList}>
                {CONDUCTOR_COUNT_OPTIONS.map((option) => (
                  <SheetOption
                    hint={option.factor === 1 ? t("No grouping reduction") : t("{{factor}} adjustment factor", { factor: percent(option.factor) })}
                    key={option.id}
                    label={t("{{count}} conductors", { count: option.label })}
                    onPress={() => props.onSelectConductors(option.id)}
                    selected={props.selectedConductors === option.id}
                  />
                ))}
              </ScrollView>
            ) : null}
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function SheetOption({ hint, label, onPress, selected }: { hint: string; label: string; onPress: () => void; selected: boolean }) {
  const styles = useStyles();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      aria-pressed={selected}
      onPress={onPress}
      style={({ pressed }) => [styles.sheetOption, selected && styles.sheetOptionSelected, pressed && styles.pressed]}
    >
      <View style={styles.sheetOptionCopy}>
        <Text style={[styles.sheetOptionTitle, selected && styles.sheetOptionTextSelected]}>{label}</Text>
        <Text style={styles.sheetOptionHint}>{hint}</Text>
      </View>
      {selected && <Text style={styles.sheetCheck}>✓</Text>}
    </Pressable>
  );
}
