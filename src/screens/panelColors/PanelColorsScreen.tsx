import { useI18n } from "../../i18n";
import { usePathname } from "expo-router";
import { panelColorLabel, panelSchemeLabel } from "../../i18n/electricalPresentation";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { returnHome } from "../../utils/navigation";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { BackButton } from "../../components/BackButton";
import { IconButton } from "../../components/IconButton";
import { ProBadge } from "../../components/ProBadge";
import { useAppTheme } from "../../theme";
import { AppIcon } from "../../components/AppIcon";
import {
  GROUND_COLOR_OPTIONS, NEUTRAL_COLOR_OPTIONS, PHASE_COLOR_OPTIONS, VOLTAGE_OPTIONS, isPanelPresetValid,
} from "../../utils/panelColors/presetValidation";
import { MAX_SAVED_FIELD_CHARS } from "../../utils/storage/limits";
import { copyText } from "../../utils/copyText";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type LayoutChangeEvent, Keyboard, Modal, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import {
  BUILT_IN_PANEL_SCHEMES,
  isPanelCircuit,
  MAX_CIRCUIT,
  getColorForPhase,
  getNearbyCircuits,
  getPhaseDisplayName,
  getPhaseForCircuit,
  makeConductorColor,
  type PanelColorScheme,
} from "../../utils/panelColors/phase";
import {
  createCustomPanelScheme,
  loadPanelColorPreferencesForReview,
  PanelPreferencesConflictError,
  savePanelColorPreferences,
} from "../../utils/storage/panelColorPreferences";
import { NEARBY_GAP, useStyles } from "./styles";
import { ConductorEnd } from "./ConductorEnd";
import { useBetaAccess } from "../../beta";

type OpenSheet = "advanced" | "palette" | null;
type PanelType = "single-phase" | "three-phase";
type RetryAction = "save" | "delete" | "undo" | "reload" | { select: PanelColorScheme };
class PanelAccessChangedError extends Error {}

type CustomDraft = {
  ground: string;
  name: string;
  panelLabel: string;
  neutral: string;
  panelType: PanelType;
  phase1: string;
  phase2: string;
  phase3: string;
  voltageSystem: string;
  otherVoltage?: string;
};

const EMPTY_DRAFT: CustomDraft = {
  ground: "Green",
  name: "",
  panelLabel: "",
  neutral: "Gray",
  panelType: "three-phase",
  phase1: "Brown",
  phase2: "Orange",
  phase3: "Yellow",
  voltageSystem: "480Y/277V",
};

const NEARBY_RADIUS = 25;

const KEYPAD_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["Clear", "0", "⌫"],
];

function pulse() {
  Haptics.selectionAsync().catch(() => {});
}

function getPaletteCaption(scheme: PanelColorScheme) {
  if (scheme.id === "standard-120-208") return "Common commercial 120V panel";
  if (scheme.id === "standard-277-480") return "Common commercial 277V panel";
  if (scheme.id === "standard-120-240") return "Common residential panel";
  return scheme.voltageSystem;
}

// Only built-in names are translated. Job and panel names belong to the user.
function schemeName(scheme: PanelColorScheme, t: (source: string) => string) {
  return panelSchemeLabel(scheme, t);
}

export default function PanelColorsScreen() {
  const beta = useBetaAccess();
  const pathname = usePathname();
  const styles = useStyles();
  const { t } = useI18n();
  const { theme: { colors } } = useAppTheme();

  const { height, width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const availableHeight = height - insets.top - insets.bottom;
  const compact = availableHeight < 730;
  // Leave room for the header, selection, result, phase strip and warning.
  // Let unusually large type scroll rather than clipping labels or shrinking keys.
  const keyHeight = Math.max(48, Math.min(76, Math.floor((availableHeight - (compact ? 408 : 448)) / 5)));
  // Browser text enlargement can leave fontScale at 1. Measure a label outside the tile strip.
  const [labelHeight, setLabelHeight] = useState(0);
  const largeText = fontScale > 1.15 || labelHeight > 22;
  const narrow = width < 380 || largeText;
  const stackCopy = largeText && width < 440;
  const [circuitInput, setCircuitInput] = useState("");
  const [submittedCircuit, setSubmittedCircuit] = useState<number | null>(null);
  const [anchorCircuit, setAnchorCircuit] = useState<number | null>(null);
  const [customSchemes, setCustomSchemes] = useState<PanelColorScheme[]>([]);
  const [selectedSchemeId, setSelectedSchemeId] = useState(
    BUILT_IN_PANEL_SCHEMES[0].id,
  );
  const [openSheet, setOpenSheet] = useState<OpenSheet>(null);
  const [isCustomEditorOpen, setIsCustomEditorOpen] = useState(false);
  const [isManagePresetsOpen, setIsManagePresetsOpen] = useState(false);
  const [editingSchemeId, setEditingSchemeId] = useState<string | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<PanelColorScheme | null>(null);
  const [draft, setDraft] = useState<CustomDraft>(EMPTY_DRAFT);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [storageBusy, setStorageBusy] = useState(false);
  const storageBusyRef = useRef(false);
  const [storageError, setStorageError] = useState("");
  const [storageInfo, setStorageInfo] = useState("");
  const [retry, setRetry] = useState<RetryAction | null>(null);
  const pendingEditor = useRef<"new" | "resume" | null>(null);
  const canCreate = useRef(false);
  const copyRequest = useRef(0);
  const [deletedPreset, setDeletedPreset] = useState<PanelColorScheme | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [nearbyWidth, setNearbyWidth] = useState(0);
  const nearbyScrollRef = useRef<ScrollView>(null);
  const visibleTiles = narrow || (anchorCircuit ?? 0) + NEARBY_RADIUS >= 1000 ? 3 : 5;

  const allSchemes = useMemo(
    () => [...BUILT_IN_PANEL_SCHEMES, ...customSchemes],
    [customSchemes],
  );
  // Panel identity must never change with the subscription or its network status.
  // All built-ins and existing job presets stay usable even with unverified access.
  const selectedScheme =
    allSchemes.find(({ id }) => id === selectedSchemeId) ?? allSchemes[0];

  const needsReview = !isPanelPresetValid(selectedScheme);
  const otherRepairs = useMemo(() => customSchemes.some(item => !isPanelPresetValid(item)), [customSchemes]);
  const invalidEntry = !!circuitInput && !isPanelCircuit(Number(circuitInput));
  const circuit = needsReview ? null : submittedCircuit;
  const phase = circuit ? getPhaseForCircuit(circuit, selectedScheme) : null;
  const phaseColor = phase ? getColorForPhase(selectedScheme, phase) : null;
  const nearby = !needsReview && anchorCircuit
    ? getNearbyCircuits(anchorCircuit, selectedScheme, NEARBY_RADIUS)
    : [];
  const isBrowsingNearby = !!circuit && !!anchorCircuit && circuit !== anchorCircuit;
  const shortLookup = compact && isBrowsingNearby;
  const enterDisabled = !circuitInput || invalidEntry || !!circuit || storageBusy || needsReview;

  // The store can change while the storage layer waits to re-read another tab's changes.
  useLayoutEffect(() => {
    canCreate.current = beta.ready && beta.isPro;
    return () => { canCreate.current = false; };
  }, [beta.ready, beta.isPro]);

  function reloadPreferences() {
    setRetry(null);
    setPreferencesLoaded(false);
    setStorageBusy(true);
    setStorageError("");
    loadPanelColorPreferencesForReview().then((preferences) => {
      setCustomSchemes(preferences.customSchemes);
      setSelectedSchemeId(preferences.selectedSchemeId);
      setPreferencesLoaded(true);
    }).catch(() => setStorageError("Saved panel setups couldn't be loaded. Retry to keep your existing presets safe."))
      .finally(() => setStorageBusy(false));
  }

  useEffect(() => {
    let active = true;
    loadPanelColorPreferencesForReview().then((preferences) => {
      if (!active) return;
      setCustomSchemes(preferences.customSchemes);
      setSelectedSchemeId(preferences.selectedSchemeId);
      setPreferencesLoaded(true);
    }).catch(() => {
      if (active) setStorageError("Saved panel setups couldn't be loaded. Retry to keep your existing presets safe.");
    });
    return () => { active = false; };
  }, []);

  // Resume only the editor that opened this offer. A canceled first attempt stays on the keypad.
  useEffect(() => {
    if (pathname !== "/panel-colors" || !pendingEditor.current || !beta.ready) return;
    if (beta.isPro || pendingEditor.current === "resume") setIsCustomEditorOpen(true);
    pendingEditor.current = null;
  }, [pathname, beta.ready, beta.isPro]);

  function resetCopy() {
    copyRequest.current += 1;
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    setCopied(false);
    setCopyFailed(false);
  }

  useEffect(() => () => {
    copyRequest.current += 1;
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  async function persist(action: RetryAction, nextSchemeId: string, nextCustomSchemes = customSchemes) {
    if (!preferencesLoaded || storageBusyRef.current) return false;
    storageBusyRef.current = true;
    setRetry(null);
    setStorageBusy(true);
    setStorageError("");
    setStorageInfo("");
    try {
      const saved = await savePanelColorPreferences(
        { customSchemes: nextCustomSchemes, selectedSchemeId: nextSchemeId },
        { customSchemes, selectedSchemeId },
        action === "undo" ? deletedPreset ?? undefined : undefined,
        action === "save" && !editingSchemeId ? () => {
          if (!canCreate.current) throw new PanelAccessChangedError();
        } : undefined,
      );
      resetCopy();
      setSelectedSchemeId(saved.selectedSchemeId);
      setCustomSchemes(saved.customSchemes);
      return true;
    } catch (error) {
      if (error instanceof PanelAccessChangedError) {
        setRetry("save");
        setStorageError("Pro access changed. Your draft is still here. Retry to check access.");
      } else if (error instanceof PanelPreferencesConflictError) {
        setRetry("reload");
        setStorageError("Saved panels changed elsewhere. Reload to discard local edits and review the latest setups.");
      } else {
        setRetry(action);
        setStorageError("Couldn't save on this device. Your previous setup is unchanged.");
      }
      return false;
    } finally {
      storageBusyRef.current = false;
      setStorageBusy(false);
    }
  }

  async function selectScheme(scheme: PanelColorScheme) {
    setOpenSheet(null);
    if (!isPanelPresetValid(scheme)) {
      editCustomScheme(scheme);
      return;
    }
    pulse();
    await persist({ select: scheme }, scheme.id);
  }

  function openCustomEditor() {
    pulse();
    setOpenSheet(null);
    setIsManagePresetsOpen(false);
    if (needsReview || !beta.ready) return;
    setStorageError("");
    setRetry(null);
    setEditingSchemeId(null);
    const single = selectedScheme.phaseOrder.includes("L1");
    setDraft({
      name: "", panelLabel: "",
      panelType: single ? "single-phase" : "three-phase",
      voltageSystem: selectedScheme.voltageSystem,
      phase1: getColorForPhase(selectedScheme, single ? "L1" : "A").name,
      phase2: getColorForPhase(selectedScheme, single ? "L2" : "B").name,
      phase3: single ? "Blue" : getColorForPhase(selectedScheme, "C").name,
      neutral: selectedScheme.colors.neutral.name,
      ground: selectedScheme.colors.ground.name,
    });
    setStorageInfo("");
    if (!beta.requirePro("New custom panel presets", "/panel-colors")) {
      pendingEditor.current = "new";
      return;
    }
    setIsCustomEditorOpen(true);
  }

  function editCustomScheme(scheme: PanelColorScheme) {
    pulse();
    setRetry(null);
    setStorageError("");
    setStorageInfo("");
    const isSinglePhase = scheme.phaseOrder.includes("L1");
    setEditingSchemeId(scheme.id);
    setDraft({
      ground: scheme.colors.ground.name,
      name: scheme.name,
      panelLabel: scheme.panelLabel ?? "",
      neutral: scheme.colors.neutral.name,
      panelType: isSinglePhase ? "single-phase" : "three-phase",
      phase1: getColorForPhase(scheme, isSinglePhase ? "L1" : "A").name,
      phase2: getColorForPhase(scheme, isSinglePhase ? "L2" : "B").name,
      phase3: isSinglePhase ? "Blue" : getColorForPhase(scheme, "C").name,
      voltageSystem: scheme.voltageSystem,
    });
    setIsManagePresetsOpen(false);
    setIsCustomEditorOpen(true);
  }

  function handleKey(key: string) {
    if (storageBusyRef.current || needsReview) return;
    pulse();
    resetCopy();

    if (key === "Enter") {
      const next = Number(circuitInput);
      if (!enterDisabled && isPanelCircuit(next)) {
        setSubmittedCircuit(next);
        setAnchorCircuit(next);
      }
      return;
    }
    setSubmittedCircuit(null);
    setAnchorCircuit(null);
    if (key === "Clear") setCircuitInput("");
    else if (key === "⌫") setCircuitInput(circuitInput.slice(0, -1));
    else {
      // Keep the first overflowing digit visible. Never submit a truncated prefix.
      const value = circuit || circuitInput === "0" ? "" : circuitInput;
      if (value.length <= String(MAX_CIRCUIT).length) setCircuitInput(value + key);
    }
  }

  const tileWidth = (nearbyWidth - NEARBY_GAP * (visibleTiles - 1)) / visibleTiles;
  const firstNearby = Number(nearby[0]?.circuit ?? 1);
  const scrollToAnchor = useCallback((animated: boolean) => {
    if (!anchorCircuit || !nearbyWidth) return;
    const anchorIndex = anchorCircuit - firstNearby;
    const x = Math.max(0, (anchorIndex - Math.floor(visibleTiles / 2)) * (tileWidth + NEARBY_GAP));
    nearbyScrollRef.current?.scrollTo({ animated, x });
  }, [anchorCircuit, firstNearby, nearbyWidth, tileWidth, visibleTiles]);

  function returnToAnchor() {
    if (!anchorCircuit) return;
    pulse();
    resetCopy();
    setCircuitInput(String(anchorCircuit));
    setSubmittedCircuit(anchorCircuit);
    scrollToAnchor(true);
  }

  function handleNearbyLayout(event: LayoutChangeEvent) {
    setNearbyWidth(event.nativeEvent.layout.width);
  }

  useEffect(() => {
    const timeout = setTimeout(() => scrollToAnchor(false), 0);
    return () => clearTimeout(timeout);
  }, [scrollToAnchor]);

  async function copyResult() {
    if (!circuit || !phase || !phaseColor) return;
    resetCopy();
    const request = copyRequest.current;

    try {
      const success = await copyText(
        t("{{scheme}} • {{voltage}} • Circuit {{circuit}} • {{phase}} • Expected color: {{color}}", {
          scheme: `${schemeName(selectedScheme, t)}${selectedScheme.panelLabel ? ` • ${selectedScheme.panelLabel}` : ""}`,
          voltage: selectedScheme.voltageSystem, circuit, phase: t(getPhaseDisplayName(phase)), color: panelColorLabel(phaseColor.name, t),
        }),
      );
      if (request !== copyRequest.current) return;
      if (!success) {
        setCopyFailed(true);
        return;
      }
      setCopied(true);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch {
      if (request === copyRequest.current) setCopyFailed(true);
    }
  }

  async function saveCustomScheme() {
    if (retry === "reload" || storageBusyRef.current) return;
    if (!editingSchemeId && !beta.requirePro("New custom panel presets", "/panel-colors")) {
      if (!beta.ready && beta.enabled) return;
      pendingEditor.current = "resume";
      setStorageError("");
      setRetry(null);
      setIsCustomEditorOpen(false);
      return;
    }
    const scheme = createCustomPanelScheme({
      id: editingSchemeId ?? undefined,
      name: draft.name,
      panelLabel: draft.panelLabel,
      panelType: draft.panelType,
      voltageSystem: draft.voltageSystem,
      colors: {
        ground: draft.ground,
        neutral: draft.neutral,
        phase1: draft.phase1,
        phase2: draft.phase2,
        phase3: draft.phase3,
      },
    });
    const nextCustomSchemes = editingSchemeId
      ? customSchemes.map((item) => item.id === editingSchemeId ? scheme : item)
      : [...customSchemes, scheme];

    // Editing a different job must never change the identity of a visible answer.
    if (!await persist("save", editingSchemeId ? selectedSchemeId : scheme.id, nextCustomSchemes)) return;
    setStorageInfo("Preset saved on this device.");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
    setIsCustomEditorOpen(false);
    setEditingSchemeId(null);
  }

  async function deleteCustomScheme(scheme: PanelColorScheme) {
    if (retry === "reload") return;
    const nextCustomSchemes = customSchemes.filter(({ id }) => id !== scheme.id);
    const nextSchemeId = selectedSchemeId === scheme.id
      ? BUILT_IN_PANEL_SCHEMES[0].id
      : selectedSchemeId;

    if (!await persist("delete", nextSchemeId, nextCustomSchemes)) return;
    if (selectedSchemeId === scheme.id) {
      // A result produced on the removed setup cannot be carried to another panel.
      setCircuitInput("");
      setSubmittedCircuit(null);
      setAnchorCircuit(null);
    }
    setDeletedPreset(scheme);
    setStorageInfo("Preset removed.");
    setDeleteCandidate(null);
    setIsManagePresetsOpen(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }

  async function undoDelete() {
    if (!deletedPreset) return;
    const restored = customSchemes.some((scheme) => scheme.id === deletedPreset.id)
      ? customSchemes : [...customSchemes, deletedPreset];
    if (!await persist("undo", selectedSchemeId, restored)) return;
    setDeletedPreset(null);
    setStorageInfo("Preset restored on this device.");
  }

  function discardAndReload() {
    setDeleteCandidate(null);
    setIsCustomEditorOpen(false);
    setIsManagePresetsOpen(false);
    setEditingSchemeId(null);
    setDeletedPreset(null);
    setCircuitInput("");
    setSubmittedCircuit(null);
    setAnchorCircuit(null);
    resetCopy();
    reloadPreferences();
  }

  // Keep the pending intent, never the render's access decision or an outdated save callback.
  function retryStorage() {
    if (storageBusyRef.current) return;
    if (!preferencesLoaded) return reloadPreferences();
    if (retry === "reload") return discardAndReload();
    if (retry === "save") return void saveCustomScheme();
    if (retry === "undo") return void undoDelete();
    if (retry === "delete" && deleteCandidate) return void deleteCustomScheme(deleteCandidate);
    if (retry && typeof retry === "object") void selectScheme(retry.select);
  }

  const showSetupAlert = !preferencesLoaded || !!storageError || storageBusy;
  const undoLabel = deletedPreset && !deleteCandidate && !isCustomEditorOpen
    ? describePanel(deletedPreset, t).label : undefined;
  const storageStatus = (
    <StorageStatus busy={storageBusy} error={storageError} info={storageInfo}
      loading={!preferencesLoaded && !storageError}
      reload={retry === "reload"} onRetry={retryStorage}
      undoLabel={undoLabel} onUndo={undoDelete} />
  );

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <ScreenHeader>
        <BackButton accessibilityLabel={t("Return to toolbox home")}
          disabled={storageBusy}
          onPress={() => {
            pulse();
            returnHome();
          }} />

        <ScreenTitle>{t("Panel Colors")}</ScreenTitle>
        <IconButton icon="settings" label="Advanced panel settings" disabled={!preferencesLoaded || storageBusy || needsReview || retry === "reload"}
          onPress={() => {
            pulse();
            setOpenSheet("advanced");
          }} />
      </ScreenHeader>

      <ScrollView
        bounces={false}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {showSetupAlert && storageStatus}
        {preferencesLoaded && retry !== "reload" ? (
          <View pointerEvents={storageBusy ? "none" : "auto"} style={[styles.contentStack, !compact && styles.spaciousStack, shortLookup && styles.shortStack]}>
            <PanelChoiceBar
              onPalette={() => {
                pulse();
                setOpenSheet("palette");
              }}
              scheme={selectedScheme}
              schemes={customSchemes}
            />

            {needsReview ? (
              <View style={styles.layoutGuide}>
                <Text accessibilityRole="alert" style={styles.optionTitle}>{t("Check this saved panel before using it.")}</Text>
                <Text style={styles.optionDescription}>{t("The stored setup has conflicting or unsupported values. Confirm the voltage and colors or select another panel. Your original is still saved.")}</Text>
                <Pressable accessibilityRole="button" style={styles.keyEnter} onPress={() => editCustomScheme(selectedScheme)}>
                  <Text style={styles.keyEnterText}>{t("Review setup")}</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={[styles.resultCard, narrow && styles.narrowResult, stackCopy && styles.wrappedResult, { minHeight: compact ? 84 : 108 }]}>
                  <View style={styles.circuitLine}>
                    <Text style={styles.circuitLabel} onLayout={event => setLabelHeight(event.nativeEvent.layout.height)}>
                      {t("CIRCUIT").toLowerCase()}
                    </Text>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.circuitNumber,
                      (compact || narrow) && styles.compactNumber,
                      circuitInput.length === 3 && styles.threeDigits,
                      circuitInput.length >= 4 && styles.longNumber,
                      circuitInput.length > 4 && styles.overflowNumber,
                      !circuitInput && styles.emptyNumber]}>{circuitInput || "—"}</Text>
                  </View>

                  {circuit && phase && phaseColor ? (
                    <>
                      <View style={[styles.resultBody, narrow && styles.narrowResultBody]}>
                        <Text style={styles.expectedLabel}>{t("Expected color")}</Text>
                        <View
                          accessible
                          accessibilityLiveRegion="polite"
                          accessibilityLabel={t("Circuit {{circuit}}, {{phase}}, {{color}}", {
                            circuit, phase: t(getPhaseDisplayName(phase)), color: panelColorLabel(phaseColor.name, t),
                          })}
                        >
                          <Text style={[styles.colorHeroText, narrow && styles.narrowResultText]}>
                            {panelColorLabel(phaseColor.name, t).toUpperCase()}
                          </Text>
                          <Text style={styles.phaseLabel}>{t(getPhaseDisplayName(phase))}</Text>
                        </View>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={copyFailed ? t("Retry copying circuit result") : t("Copy circuit result")}
                        disabled={storageBusy}
                        onPress={copyResult}
                        style={[styles.copyAction, stackCopy && styles.copyRow]}
                      >
                        <ConductorEnd color={phaseColor.hex} size={compact || narrow ? 40 : 52} />
                        <View style={styles.copyCaption}>
                          {(!narrow || stackCopy) && <AppIcon name="copy" size={14} color={colors.primary} />}
                          <Text accessibilityLiveRegion="polite" style={styles.copyActionText}>
                            {copyFailed ? t("Retry") : copied ? t("Copied") : t("Copy")}
                          </Text>
                        </View>
                      </Pressable>
                    </>
                  ) : invalidEntry ? (
                    <Text accessibilityRole="alert" style={[styles.emptyDescription, styles.storageError]}>
                      {t("Enter a circuit from 1 to {{max}}.", { max: MAX_CIRCUIT })}
                    </Text>
                  ) : (
                    <Text style={styles.emptyDescription}>{t("Type a circuit, then Enter")}</Text>
                  )}
                </View>

                <View onLayout={handleNearbyLayout} style={styles.nearbySection}>
                  <View style={styles.nearbyHeader}>
                    <Text style={styles.sectionLabel}>{(nearby.length ? t("NEARBY") : t("PATTERN")).toLowerCase()}</Text>
                    {isBrowsingNearby ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t("Back to circuit {{circuit}}", { circuit: anchorCircuit ?? "" })}
                        onPress={returnToAnchor}
                        style={styles.anchorAction}
                      >
                        <AppIcon name="back" size={15} />
                        <Text style={styles.anchorText}>{t("Back to")} {anchorCircuit}</Text>
                      </Pressable>
                    ) : nearby.length ? (
                      <Text style={styles.swipeHint}>{t("Swipe to browse ↔")}</Text>
                    ) : null}
                  </View>
                  {nearby.length > 0 ? (
                    <View style={styles.nearbyViewport}>
                      <ScrollView
                        contentContainerStyle={styles.nearbyRow}
                        decelerationRate="fast"
                        horizontal
                        onContentSizeChange={() => scrollToAnchor(false)}
                        ref={nearbyScrollRef}
                        showsHorizontalScrollIndicator={false}
                        snapToAlignment="start"
                        snapToInterval={nearbyWidth ? tileWidth + NEARBY_GAP : undefined}
                      >
                        {nearby.map((item) => {
                          const isSelected = item.circuit === circuit;
                          const isAnchor = item.circuit === anchorCircuit;
                          return (
                            <Pressable
                              accessibilityLabel={t("Circuit {{circuit}}, {{phase}}, {{color}}", { circuit: item.circuit, phase: t(getPhaseDisplayName(item.phase)), color: panelColorLabel(item.color.name, t) }) + (isAnchor ? t(", original circuit") : "")}
                              accessibilityRole="button"
                              accessibilityState={{ selected: isSelected }}
                              aria-pressed={isSelected}
                              key={item.circuit}
                              onPress={() => {
                                pulse();
                                resetCopy();
                                setCircuitInput(String(item.circuit));
                                setSubmittedCircuit(item.circuit);
                              }}
                              style={({ pressed }) => [
                                styles.nearbyItem,
                                nearbyWidth > 0
                                  ? { width: tileWidth }
                                  : undefined,
                                isSelected && styles.nearbyItemSelected,
                                pressed && styles.pressed,
                              ]}
                            >
                              <View style={styles.nearbyIdentity}>
                                <View style={[styles.nearbyDot, { backgroundColor: item.color.hex }]} />
                                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.nearbyCircuit, isSelected && styles.nearbyCircuitSelected]}>
                                  {item.circuit}
                                </Text>
                              </View>
                              <Text style={styles.nearbyColor}>
                                {panelColorLabel(item.color.name, t)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>
                  ) : (
                    <View style={styles.nearbyRow}>
                      {selectedScheme.phaseOrder.map((id) => {
                        const color = getColorForPhase(selectedScheme, id);
                        return (
                          <View key={id} style={[styles.nearbyItem, styles.patternItem]}>
                            <View style={styles.nearbyIdentity}>
                              <View style={[styles.nearbyDot, { backgroundColor: color.hex }]} />
                              <Text style={styles.patternPhase}>{t(getPhaseDisplayName(id))}</Text>
                            </View>
                            <Text style={styles.patternColor}>{panelColorLabel(color.name, t)}</Text>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>

                <View accessibilityLabel={t("Circuit number keypad")} style={[styles.keypad, shortLookup && styles.shortStack]}>
                  {KEYPAD_ROWS.map((row) => (
                    <View key={row.join("-")} style={styles.keypadRow}>
                      {row.map((key) => (
                        <Pressable
                          accessibilityLabel={key === "⌫" ? t("Backspace") : t(key)}
                          accessibilityRole="button"
                          key={key}
                          onPress={() => handleKey(key)}
                          style={({ pressed }) => [
                            styles.key,
                            { minHeight: keyHeight },
                            key === "Clear" && styles.keyClear,
                            key === "⌫" && styles.keyUtility,
                            pressed && styles.keyPressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.keyText,
                              key === "Clear" && styles.keyClearText,
                              key === "⌫" && styles.keyUtilityText,
                            ]}
                          >
                            {t(key)}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ))}
                  <Pressable
                    accessibilityLabel={t("Enter circuit number")}
                    accessibilityRole="button"
                    disabled={enterDisabled}
                    onPress={() => handleKey("Enter")}
                    style={({ pressed }) => [
                      styles.keyEnter,
                      { minHeight: keyHeight },
                      enterDisabled && styles.keyDisabled,
                      pressed && styles.keyPressed,
                    ]}
                  >
                    <Text style={[styles.keyEnterText, enterDisabled && styles.keyDisabledText]}>{t("Enter")}</Text>
                  </Pressable>
                </View>

                <Text style={styles.notice}>
                  {t("Match the panel schedule or job standard. This guide does not verify wiring or whether a circuit is energized.")}</Text>
              </>
            )}
            {!showSetupAlert && storageStatus}
            {!needsReview && otherRepairs && (
              <Pressable accessibilityRole="button" style={styles.resultAction}
                onPress={() => setIsManagePresetsOpen(true)}>
                <Text style={styles.copyActionText}>{t("Review saved panels before backing up")}</Text>
              </Pressable>
            )}
          </View>
        ) : null}
      </ScrollView>

      <PaletteModal
        customSchemes={customSchemes}
        isOpen={openSheet === "palette"}
        onAddCustom={openCustomEditor}
        onClose={() => setOpenSheet(null)}
        onManage={() => {
          setOpenSheet(null);
          setIsManagePresetsOpen(true);
        }}
        onSelect={selectScheme}
        selectedSchemeId={selectedScheme.id}
      />

      <AdvancedModal
        isOpen={openSheet === "advanced"}
        onAddCustom={openCustomEditor}
        onClose={() => setOpenSheet(null)}
        onManage={() => {
          setOpenSheet(null);
          setIsManagePresetsOpen(true);
        }}
        onSelect={selectScheme}
        schemes={allSchemes}
        selectedScheme={needsReview ? BUILT_IN_PANEL_SCHEMES[0] : selectedScheme}
      />

      <CustomSchemeModal
        busy={storageBusy}
        status={storageStatus}
        draft={draft}
        isEditing={!!editingSchemeId}
        isOpen={isCustomEditorOpen}
        onChange={(next) => {
          if (storageBusyRef.current || retry === "reload") return;
          setDraft(next);
          setStorageError("");
          setRetry(null);
        }}
        onClose={() => {
          if (storageBusyRef.current) return;
          if (retry === "reload") return discardAndReload();
          setStorageError("");
          setRetry(null);
          setIsCustomEditorOpen(false);
          setEditingSchemeId(null);
        }}
        onSave={saveCustomScheme}
      />

      <ManagePresetsModal
        busy={storageBusy}
        status={storageStatus}
        isOpen={isManagePresetsOpen}
        onClose={() => {
          if (storageBusyRef.current) return;
          if (retry === "reload") return discardAndReload();
          setIsManagePresetsOpen(false);
        }}
        onDelete={(scheme) => {
          setStorageError("");
          setRetry(null);
          setIsManagePresetsOpen(false);
          setDeleteCandidate(scheme);
        }}
        onEdit={editCustomScheme}
        schemes={customSchemes}
      />

      {deleteCandidate && <DeletePresetModal
        busy={storageBusy}
        status={storageBusy || storageError ? storageStatus : null}
        onCancel={() => {
          if (storageBusyRef.current) return;
          if (retry === "reload") return discardAndReload();
          setStorageError("");
          setRetry(null);
          setDeleteCandidate(null);
          setIsManagePresetsOpen(true);
        }}
        onConfirm={() => {
          if (deleteCandidate) deleteCustomScheme(deleteCandidate);
        }}
        scheme={deleteCandidate}
      />}
    </SafeAreaView>
  );
}

function StorageStatus({ busy, loading, error, info, reload, onRetry, onUndo, undoLabel }: {
  busy: boolean; loading: boolean; error: string; info: string;
  reload: boolean; onRetry: () => void; onUndo: () => void; undoLabel?: string;
}) {
  const styles = useStyles();
  const { t } = useI18n();

  if (!busy && !loading && !error && !info && !undoLabel) return null;
  return (
    <View style={styles.storageNotice}>
      <Text accessibilityLiveRegion="polite" accessibilityRole={error ? "alert" : undefined}
        style={[styles.storageText, !!error && styles.storageError]}>
        {loading ? t("Loading saved setups…") : busy ? t("Saving your setup…") : error ? t(error)
          : undoLabel ? t("Removed {{panel}}", { panel: undoLabel }) : t(info)}
      </Text>
      {error && !busy ? <Pressable accessibilityRole="button" onPress={onRetry} style={styles.resultAction}>
        <Text style={styles.copyActionText}>{reload ? t("Reload") : t("Retry")}</Text>
      </Pressable> : null}
      {undoLabel && !error && !busy ? <Pressable accessibilityRole="button"
        accessibilityLabel={t("Undo removal of {{panel}}", { panel: undoLabel })} onPress={onUndo} style={styles.resultAction}>
        <Text style={styles.copyActionText}>{t("Undo")}</Text>
      </Pressable> : null}
    </View>
  );
}

function SupportedLayout({ scheme }: { scheme: PanelColorScheme }) {
  const styles = useStyles();
  const { t } = useI18n();

  return (
    <View style={styles.layoutGuide}>
      <Text style={styles.optionTitle}>{t("Supported numbering")}</Text>
      <Text style={styles.optionDescription}>{t("Two circuits per row, starting at circuit 1.")}</Text>
      <View style={styles.layoutRows}>
        {scheme.phaseOrder.map((phase, index) => (
          <View key={phase} style={styles.layoutRow}>
            <Text style={styles.layoutNumbers}>{index * 2 + 1}     {index * 2 + 2}</Text>
            <Text style={styles.optionDescription}>{t(getPhaseDisplayName(phase))} • {panelColorLabel(getColorForPhase(scheme, phase).name, t)}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.optionDescription}>{t("Rows repeat this pattern. The voltage label does not change numbering. Other layouts, tandem labels and high-leg arrangements are not verified here.")}</Text>
    </View>
  );
}

function PanelChoiceBar({
  onPalette,
  scheme,
  schemes = [],
}: {
  onPalette: () => void;
  scheme: PanelColorScheme;
  schemes?: PanelColorScheme[];
}) {
  const styles = useStyles();
  const { t } = useI18n();
  const { name, panelId, label, colors, valid } = describePanel(scheme, t);
  const ambiguous = !scheme.isBuiltIn && schemes.some((other) =>
    other.id !== scheme.id && other.voltageSystem === scheme.voltageSystem &&
    other.name.trim().toLowerCase() === scheme.name.trim().toLowerCase() &&
    (other.panelLabel ?? "").trim().toLowerCase() === (scheme.panelLabel ?? "").trim().toLowerCase());

  return (
    <Pressable
      accessibilityLabel={t("Panel colors: {{name}}", { name: label })}
      accessibilityRole="button"
      onPress={onPalette}
      style={({ pressed }) => [styles.paletteButton, pressed && styles.pressed]}
    >
      {scheme.isBuiltIn ? (
        <Text style={styles.paletteContext}>{name}</Text>
      ) : (
        <View style={styles.optionCopy}>
          <Text numberOfLines={panelId ? 1 : 2} style={styles.optionTitle}>{name}</Text>
          {!!panelId && <Text numberOfLines={1} ellipsizeMode="middle" style={styles.panelId}>{panelId}</Text>}
          {valid && ambiguous && <Text style={styles.optionDescription}>{colors}</Text>}
        </View>
      )}
      <Text style={styles.activePaletteName}>{valid ? scheme.voltageSystem : t("Review setup")}</Text>
      <AppIcon name="down" size={18} />
    </Pressable>
  );
}

// Keep both ends of long pasted labels in menus. The editor retains the full text.
function shortPanelText(value: string) {
  if (value.length <= 160) return value;
  const start = Array.from(value.slice(0, 200)).slice(0, 100).join("");
  const end = Array.from(value.slice(-96)).slice(-48).join("");
  return `${start}…${end}`;
}

// Preserve user-authored labels. A saved swatch alone cannot identify a job or panel.
function describePanel(scheme: PanelColorScheme, t: (source: string) => string) {
  const name = shortPanelText(schemeName(scheme, t).trim()) || t("Unnamed preset");
  const panelId = shortPanelText(scheme.panelLabel?.trim() ?? "");
  const voltage = shortPanelText(scheme.voltageSystem);
  const valid = scheme.isBuiltIn || isPanelPresetValid(scheme);
  const colors = valid
    ? scheme.phaseOrder.map(phase => panelColorLabel(getColorForPhase(scheme, phase).name, t)).join(" • ")
    : t("Review setup");
  const label = [name, panelId, voltage, !scheme.isBuiltIn && colors].filter(Boolean).join(", ");
  return { name, panelId, voltage, valid, colors, label };
}

function SavedPanelInfo({ scheme, details }: {
  scheme: PanelColorScheme;
  details: ReturnType<typeof describePanel>;
}) {
  const styles = useStyles();
  const { name, panelId, voltage, valid, colors } = details;
  return (
    <>
      {valid && <PhaseSwatches scheme={scheme} />}
      <View style={styles.optionCopy}>
        <Text style={styles.paletteOptionTitle}>{name}</Text>
        {!!panelId && <Text style={styles.panelId}>{panelId}</Text>}
        <Text style={styles.optionDescription}>{voltage}</Text>
        <Text style={valid ? styles.optionDescription : styles.reviewLabel}>{colors}</Text>
      </View>
    </>
  );
}

function PhaseSwatches({ scheme }: { scheme: PanelColorScheme }) {
  const styles = useStyles();

  return (
    <View style={styles.paletteSwatches}>
      {scheme.phaseOrder.map((phase) => {
        const color = getColorForPhase(scheme, phase);
        return (
          <View
            key={phase}
            style={[styles.paletteSwatch, { backgroundColor: color.hex }]}
          />
        );
      })}
    </View>
  );
}

function PaletteModal({
  customSchemes,
  isOpen,
  onAddCustom,
  onClose,
  onManage,
  onSelect,
  selectedSchemeId,
}: {
  customSchemes: PanelColorScheme[];
  isOpen: boolean;
  onAddCustom: () => void;
  onClose: () => void;
  onManage: () => void;
  onSelect: (scheme: PanelColorScheme) => void;
  selectedSchemeId: string;
}) {
  const styles = useStyles();
  const { t } = useI18n();
  const beta = useBetaAccess();
  const newPresetLocked = beta.restricted && !beta.isPro;
  const needsReview = customSchemes.some(scheme => scheme.id === selectedSchemeId && !isPanelPresetValid(scheme));

  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={isOpen}>
      <SafeAreaProvider><SafeAreaView edges={["top", "bottom"]} style={styles.modalBackdrop}>
        <Pressable accessibilityLabel={t("Close panel colors")} onPress={onClose} style={styles.modalDismiss} feedback="none" />
        <View style={styles.selectionSheet}>
          <SheetHeader eyebrow={t("QUICK SETUP")} onClose={onClose} title={t("What colors do you see?")} />
          <ScrollView showsVerticalScrollIndicator={false}>
          <View style={styles.paletteOptionList}>
            {BUILT_IN_PANEL_SCHEMES.filter(({ isQuickChoice }) => isQuickChoice).map((scheme) => (
              <PaletteOption
                isSelected={scheme.id === selectedSchemeId}
                key={scheme.id}
                onPress={() => onSelect(scheme)}
                scheme={scheme}
              />
            ))}
          </View>

          {customSchemes.length > 0 && (
            <>
              <View style={styles.savedHeader}>
                <Text style={styles.savedLabel}>{t("SAVED JOB COLORS")}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={onManage}
                  style={({ pressed }) => [styles.manageLink, pressed && styles.pressed]}
                >
                  <Text style={styles.manageLinkText}>{t("MANAGE")}</Text>
                </Pressable>
              </View>
              <View style={styles.optionList}>
                {customSchemes.map((scheme) => (
                  <PaletteOption
                    isSelected={scheme.id === selectedSchemeId}
                    key={scheme.id}
                    onPress={() => onSelect(scheme)}
                    scheme={scheme}
                  />
                ))}
              </View>
            </>
          )}

          {!needsReview && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t("Save a job preset")}${beta.restricted ? ", Pro" : ""}`}
              onPress={onAddCustom}
              style={({ pressed }) => [styles.differentColorsButton, newPresetLocked && styles.proChoiceLocked, pressed && styles.pressed]}
            >
              <Text style={styles.differentColorsIcon}>＋</Text>
              <View style={styles.optionCopy}>
                <View style={styles.proChoiceTitleRow}>
                  <Text style={[styles.optionTitle, styles.proChoiceTitle]}>{t("Save a job preset")}</Text>
                  {beta.restricted ? <ProBadge locked={newPresetLocked} /> : null}
                </View>
                <Text style={styles.optionDescription}>{t("Save the colors used on this job")}</Text>
              </View>
            </Pressable>
          )}
          <Text style={styles.deviceNote}>{t("Saved on this device. Not synced or backed up to an account.")}</Text>
          </ScrollView>
          <Text style={styles.sheetNotice}>{t("Confirm the choice against the panel schedule or job standard.")}</Text>
        </View>
      </SafeAreaView></SafeAreaProvider>
    </Modal>
  );
}

function PaletteOption({
  isSelected,
  onPress,
  scheme,
  technical = false,
}: {
  isSelected: boolean;
  onPress: () => void;
  scheme: PanelColorScheme;
  technical?: boolean;
}) {
  const styles = useStyles();
  const { t } = useI18n();
  const details = describePanel(scheme, t);
  const description = scheme.isBuiltIn ? t(technical ? scheme.configurationLabel : getPaletteCaption(scheme)) : "";
  const label = technical
    ? [details.voltage, details.name, details.panelId, scheme.isBuiltIn ? description : details.colors].filter(Boolean).join(", ")
    : scheme.isBuiltIn ? `${details.label}, ${description}` : details.label;
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityState={{ selected: isSelected }}
      aria-pressed={isSelected}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        technical ? styles.option : styles.paletteOption,
        styles.proChoiceAvailable,
        isSelected && styles.optionSelected,
        pressed && styles.pressed,
      ]}
    >
      {scheme.isBuiltIn ? (
        <>
          <PhaseSwatches scheme={scheme} />
          <View style={styles.optionCopy}>
            <Text style={technical ? styles.optionTitle : styles.paletteOptionTitle}>
              {technical ? details.voltage : details.name}
            </Text>
            <Text style={styles.optionDescription}>
              {technical ? description : `${details.voltage} · ${description}`}
            </Text>
          </View>
        </>
      ) : <SavedPanelInfo scheme={scheme} details={details} />}
      {isSelected && <Text style={styles.optionCheck}>✓</Text>}
    </Pressable>
  );
}

function AdvancedModal({
  isOpen,
  onAddCustom,
  onClose,
  onManage,
  onSelect,
  schemes,
  selectedScheme,
}: {
  isOpen: boolean;
  onAddCustom: () => void;
  onClose: () => void;
  onManage: () => void;
  onSelect: (scheme: PanelColorScheme) => void;
  schemes: PanelColorScheme[];
  selectedScheme: PanelColorScheme;
}) {
  const styles = useStyles();
  const { t } = useI18n();
  const beta = useBetaAccess();
  const newPresetLocked = beta.restricted && !beta.isPro;
  const selected = describePanel(selectedScheme, t);

  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={isOpen}>
      <SafeAreaProvider><SafeAreaView edges={["top", "bottom"]} style={styles.modalBackdrop}>
        <Pressable accessibilityLabel={t("Close advanced settings")} onPress={onClose} style={styles.modalDismiss} feedback="none" />
        <View style={[styles.selectionSheet, styles.advancedSheet]}>
          <SheetHeader eyebrow={t("ADVANCED")} onClose={onClose} title={t("Panel details")} />

          <ScrollView showsVerticalScrollIndicator={false}>
            {selected.valid && (
              <>
                <View style={styles.detailsCard}>
                  {!selectedScheme.isBuiltIn && <DetailRow label={t("SAVED")} value={[selected.name, selected.panelId].filter(Boolean).join(" • ")} />}
                  <DetailRow label={t("SYSTEM")} value={selectedScheme.voltageSystem} />
                  <DetailRow label={t("LAYOUT")} value={t(selectedScheme.configurationLabel)} />
                  <DetailRow label={t("PATTERN")} value={selectedScheme.phaseOrder.join(" → ")} />
                  <DetailRow label={t("NEUTRAL")} value={panelColorLabel(selectedScheme.colors.neutral.name, t)} />
                  <DetailRow label={t("GROUND")} value={panelColorLabel(selectedScheme.colors.ground.name, t)} />
                </View>
                <SupportedLayout scheme={selectedScheme} />
              </>
            )}

            <Text style={styles.savedLabel}>{t("TECHNICAL PRESETS")}</Text>
            <View style={styles.optionList}>
              {schemes.map((scheme) => (
                <PaletteOption
                  technical
                  isSelected={scheme.id === selectedScheme.id}
                  key={scheme.id}
                  onPress={() => onSelect(scheme)}
                  scheme={scheme}
                />
              ))}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t("Save a job preset")}${beta.restricted ? ", Pro" : ""}`}
              onPress={onAddCustom}
              style={({ pressed }) => [styles.addPresetButton, newPresetLocked && styles.proChoiceLocked, pressed && styles.pressed]}
            >
              <View style={styles.proActionRow}>
                <Text style={[styles.addPresetButtonText, styles.proChoiceTitle, newPresetLocked && styles.proActionText]}>{t("＋ Save a job preset")}</Text>
                {beta.restricted ? <ProBadge locked={newPresetLocked} /> : null}
              </View>
            </Pressable>

            {schemes.some(({ isBuiltIn }) => !isBuiltIn) && (
              <Pressable
                accessibilityRole="button"
                onPress={onManage}
                style={({ pressed }) => [styles.managePresetButton, pressed && styles.pressed]}
              >
                <Text style={styles.managePresetButtonText}>{t("Manage saved presets")}</Text>
              </Pressable>
            )}
          </ScrollView>
        </View>
      </SafeAreaView></SafeAreaProvider>
    </Modal>
  );
}

function SheetHeader({
  eyebrow,
  onClose,
  title,
}: {
  eyebrow: string;
  onClose: () => void;
  title: string;
}) {
  const styles = useStyles();
  const { t } = useI18n();

  return (
    <View style={styles.sheetHeader}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={styles.sheetEyebrow}>{eyebrow}</Text>
        <Text style={styles.sheetTitle}>{title}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t("Close panel settings")} onPress={onClose} style={styles.closeButton}>
        <Text style={styles.closeButtonText}>{t("Done")}</Text>
      </Pressable>
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const styles = useStyles();

  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function CustomSchemeModal({
  busy, status,
  draft,
  isEditing,
  isOpen,
  onChange,
  onClose,
  onSave,
}: {
  busy: boolean;
  status: React.ReactNode;
  draft: CustomDraft;
  isEditing: boolean;
  isOpen: boolean;
  onChange: (draft: CustomDraft) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const styles = useStyles();
  const { t } = useI18n();

  function field<K extends keyof CustomDraft>(key: K, value: CustomDraft[K]) {
    onChange({ ...draft, [key]: value });
  }

  function setPanelType(panelType: PanelType) {
    if (panelType === draft.panelType) return;
    onChange({
      ...draft,
      panelType,
      otherVoltage: draft.voltageSystem,
      voltageSystem: draft.otherVoltage ?? VOLTAGE_OPTIONS[panelType][0],
    });
  }

  const phaseLabels = draft.panelType === "single-phase"
    ? ["LEG L1", "LEG L2"]
    : ["PHASE A", "PHASE B", "PHASE C"];
  const selectedPhaseColors = draft.panelType === "single-phase"
    ? [draft.phase1, draft.phase2]
    : [draft.phase1, draft.phase2, draft.phase3];
  const normalizedPhaseColors = selectedPhaseColors.map((color) => color.trim().toLowerCase());
  const hasDuplicatePhaseColors = new Set(normalizedPhaseColors).size !== normalizedPhaseColors.length;
  const tooLong = draft.name.trim().length > MAX_SAVED_FIELD_CHARS || draft.panelLabel.trim().length > MAX_SAVED_FIELD_CHARS;
  const unsupported = !VOLTAGE_OPTIONS[draft.panelType].includes(draft.voltageSystem)
    || !selectedPhaseColors.every(color => PHASE_COLOR_OPTIONS.includes(color))
    || !NEUTRAL_COLOR_OPTIONS.includes(draft.neutral) || !GROUND_COLOR_OPTIONS.includes(draft.ground);
  const canSave = !!draft.name.trim() && !tooLong && !unsupported && !hasDuplicatePhaseColors && !busy;

  return (
    <Modal animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen" visible={isOpen}>
      <SafeAreaProvider style={styles.editorSafe}>
      <SafeAreaView edges={["top", "bottom"]} style={styles.editorSafe}>
        <View style={styles.editorHeader}>
          <Pressable disabled={busy} accessibilityRole="button" onPress={onClose} style={styles.cancelButton}>
            <Text style={styles.cancelButtonText}>{t("Cancel")}</Text>
          </Pressable>
          <View style={styles.editorHeaderCopy}>
            <Text style={styles.headerEyebrow}>{isEditing ? t("EDIT PRESET") : t("NEW PRESET")}</Text>
            <Text style={styles.editorTitle}>{t("Panel setup")}</Text>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.editorContainer}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View pointerEvents={busy ? "none" : "auto"} style={styles.editorFields}>
            <View style={styles.editorIntro}>
              <Text style={styles.editorIntroTitle}>{t("Match the panel in front of you.")}</Text>
              <Text style={styles.editorIntroText}>{t("Choose from known conductor colors, then confirm everything against the panel schedule or job standard.")}</Text>
            </View>

            <DraftField
              label={t("JOB / PRESET NAME")}
              onChangeText={(value) => field("name", value)}
              placeholder={t("Hospital Project")}
              doneLabel={t("Finish entering preset name")}
              value={draft.name}
            />
            <DraftField label={t("PANEL ID (OPTIONAL)")} onChangeText={(value) => field("panelLabel", value)}
              placeholder={t("Panel L2 • Second floor")} doneLabel={t("Finish entering panel ID")} value={draft.panelLabel} />
            {tooLong && (
              <Text accessibilityRole="alert" style={styles.colorValidationError}>
                {t("Shorten the name or panel ID to {{limit}} characters or fewer.", { limit: MAX_SAVED_FIELD_CHARS })}
              </Text>
            )}

            <ChoiceSection
              label={t("PANEL TYPE")}
              onSelect={(value) => setPanelType(value as PanelType)}
              options={[
                { label: "Three-phase", value: "three-phase" },
                { label: "Single-phase", value: "single-phase" },
              ]}
              value={draft.panelType}
            />

            <ChoiceSection
              label={t("VOLTAGE SYSTEM")}
              onSelect={(value) => field("voltageSystem", value)}
              options={VOLTAGE_OPTIONS[draft.panelType].map((value) => ({ label: value, value }))}
              value={draft.voltageSystem}
            />
            {unsupported && (
              <Text accessibilityRole="alert" style={styles.colorValidationError}>
                {t("Choose a supported voltage and conductor colors before saving.")}
              </Text>
            )}

            <Text style={styles.colorSectionLabel}>{t("CONDUCTOR COLORS")}</Text>
            <Text style={styles.colorSectionHelp}>
              {t("Use the visible phase identifiers for this job. Each phase or leg needs a different selection.")}</Text>
            <View style={styles.colorFields}>
              <ColorChoiceRow label={phaseLabels[0]} onSelect={(value) => field("phase1", value)} options={PHASE_COLOR_OPTIONS} unavailableOptions={selectedPhaseColors.slice(1)} value={draft.phase1} />
              <ColorChoiceRow label={phaseLabels[1]} onSelect={(value) => field("phase2", value)} options={PHASE_COLOR_OPTIONS} unavailableOptions={[draft.phase1, ...(draft.panelType === "three-phase" ? [draft.phase3] : [])]} value={draft.phase2} />
              {draft.panelType === "three-phase" && (
                <ColorChoiceRow label={phaseLabels[2]} onSelect={(value) => field("phase3", value)} options={PHASE_COLOR_OPTIONS} unavailableOptions={[draft.phase1, draft.phase2]} value={draft.phase3} />
              )}
              <ColorChoiceRow label={t("NEUTRAL")} onSelect={(value) => field("neutral", value)} options={NEUTRAL_COLOR_OPTIONS} value={draft.neutral} />
              <ColorChoiceRow label={t("GROUND")} onSelect={(value) => field("ground", value)} options={GROUND_COLOR_OPTIONS} value={draft.ground} />
            </View>

            {hasDuplicatePhaseColors && (
              <Text accessibilityRole="alert" style={styles.colorValidationError}>
                {t("Choose a different identifier for each phase or leg before saving.")}</Text>
            )}

            <View style={styles.presetSummary}>
              <Text style={styles.presetSummaryLabel}>{t("PRESET SUMMARY")}</Text>
              <Text style={styles.presetSummaryName}>{shortPanelText(draft.name.trim()) || t("Unnamed preset")}</Text>
              {draft.panelLabel.trim() ? <Text style={styles.presetSummaryMeta}>{shortPanelText(draft.panelLabel.trim())}</Text> : null}
              <Text style={styles.presetSummaryMeta}>{shortPanelText(draft.voltageSystem)} • {draft.panelType === "three-phase" ? t("Three-phase") : t("Single-phase")}</Text>
              <View style={styles.presetSummaryColors}>
                {selectedPhaseColors.map((color, index) => (
                  <View key={phaseLabels[index]} style={styles.presetSummaryColor}>
                    {PHASE_COLOR_OPTIONS.includes(color) && <View style={[styles.summaryDot, { backgroundColor: makeConductorColor(color).hex }]} />}
                    <Text style={styles.presetSummaryColorText}>{t(phaseLabels[index])} {shortPanelText(panelColorLabel(color, t))}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.presetSummarySupport}>{t("Neutral")} {shortPanelText(panelColorLabel(draft.neutral, t))} {t("• Ground")} {shortPanelText(panelColorLabel(draft.ground, t))}</Text>
              <Text style={styles.presetSummarySupport}>{t("Standard paired rows: 1/2, 3/4, 5/6. Voltage is a label, not a different numbering layout.")}</Text>
            </View>
            <Text style={styles.deviceNote}>{t("For standard paired-row panels only. Other numbering, tandem labels, and high-leg arrangements are not verified by this tool. Saved on this device only.")}</Text>

            {status}
            <Pressable
              accessibilityRole="button"
              disabled={!canSave}
              onPress={onSave}
              style={({ pressed }) => [styles.saveButton, !canSave && styles.saveButtonDisabled, pressed && canSave && styles.pressed]}
            >
              <Text style={styles.saveButtonText}>{busy ? t("Saving…") : isEditing ? t("Save changes") : t("Save and use preset")}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function ChoiceSection({ label, onSelect, options, value }: {
  label: string;
  onSelect: (value: string) => void;
  options: { label: string; value: string }[];
  value: string;
}) {
  const styles = useStyles();
  const { t } = useI18n();

  return (
    <View style={styles.choiceSection}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.choiceGrid}>
        {options.map((option) => {
          const isSelected = option.value === value;
          return (
            <Pressable
              accessibilityLabel={`${label}: ${t(option.label)}`}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              aria-pressed={isSelected}
              key={option.value}
              onPress={() => onSelect(option.value)}
              style={({ pressed }) => [styles.choiceChip, isSelected && styles.choiceChipSelected, pressed && styles.pressed]}
            >
              <Text style={[styles.choiceChipText, isSelected && styles.choiceChipTextSelected]}>{t(option.label)}</Text>
              {isSelected && <Text style={styles.choiceCheck}>✓</Text>}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function ColorChoiceRow({ label, onSelect, options, unavailableOptions = [], value }: {
  label: string;
  onSelect: (value: string) => void;
  options: readonly string[];
  unavailableOptions?: string[];
  value: string;
}) {
  const styles = useStyles();
  const { t } = useI18n();

  return (
    <View style={styles.colorChoiceSection}>
      <View style={styles.colorChoiceHeader}>
        <Text style={styles.fieldLabel}>{t(label)}</Text>
        <Text style={styles.colorChoiceValue}>{shortPanelText(panelColorLabel(value, t))}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.colorChipRow} horizontal showsHorizontalScrollIndicator={false}>
        {options.map((option) => {
          const color = makeConductorColor(option);
          const isSelected = option === value;
          const isUnavailable = !isSelected && unavailableOptions.includes(option);
          return (
            <Pressable
              accessibilityLabel={`${t(label)}: ${t(option)}`}
              accessibilityRole="button"
              accessibilityState={{ disabled: isUnavailable, selected: isSelected }}
              aria-pressed={isSelected}
              disabled={isUnavailable}
              key={option}
              onPress={() => onSelect(option)}
              style={({ pressed }) => [styles.colorChip, isSelected && styles.colorChipSelected, isUnavailable && styles.colorChipUnavailable, pressed && styles.pressed]}
            >
              <View style={[styles.colorChipDot, { backgroundColor: color.hex }]} />
              <Text style={[styles.colorChipText, isSelected && styles.colorChipTextSelected, isUnavailable && styles.colorChipTextUnavailable]}>{t(option)}</Text>
              {isSelected && <Text style={styles.colorChipCheck}>✓</Text>}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function ManagePresetsModal({ busy, status, isOpen, onClose, onDelete, onEdit, schemes }: {
  busy: boolean;
  status: React.ReactNode;
  isOpen: boolean;
  onClose: () => void;
  onDelete: (scheme: PanelColorScheme) => void;
  onEdit: (scheme: PanelColorScheme) => void;
  schemes: PanelColorScheme[];
}) {
  const styles = useStyles();
  const { t } = useI18n();

  return (
    <Modal animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen" visible={isOpen}>
      <SafeAreaProvider style={styles.editorSafe}>
      <SafeAreaView edges={["top", "bottom"]} style={styles.editorSafe}>
        <View style={styles.editorHeader}>
          <Pressable disabled={busy} accessibilityRole="button" onPress={onClose} style={styles.cancelButton}>
            <Text style={styles.cancelButtonText}>{t("Done")}</Text>
          </Pressable>
          <View style={styles.editorHeaderCopy}>
            <Text style={styles.headerEyebrow}>{t("SAVED")}</Text>
            <Text style={styles.editorTitle}>{t("Manage presets")}</Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={styles.manageContainer} showsVerticalScrollIndicator={false}>
          {status}
          <Text style={styles.manageIntro}>{t("Saved on this device only. Edit a panel setup or remove one you no longer need.")}</Text>
          {schemes.length === 0 ? <Text style={styles.manageIntro}>{t("No saved presets. Your common color options are always available.")}</Text> : null}
          {schemes.map((scheme) => {
            const details = describePanel(scheme, t);
            return (
              <View key={scheme.id} style={styles.managePresetCard}>
                <View style={styles.managePresetInfo}>
                  <SavedPanelInfo scheme={scheme} details={details} />
                </View>
                <View style={styles.manageActions}>
                  <Pressable disabled={busy} accessibilityLabel={t("Edit {{name}}", { name: details.label })} accessibilityRole="button" onPress={() => onEdit(scheme)} style={({ pressed }) => [styles.editPresetButton, pressed && styles.pressed]}>
                    <Text style={styles.editPresetButtonText}>{t("Edit")}</Text>
                  </Pressable>
                  <Pressable disabled={busy} accessibilityLabel={t("Delete {{name}}", { name: details.label })} accessibilityRole="button" onPress={() => onDelete(scheme)} style={({ pressed }) => [styles.deletePresetButton, pressed && styles.pressed]}>
                    <Text style={styles.deletePresetButtonText}>{t("Delete")}</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </ScrollView>
      </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function DeletePresetModal({ busy, status, onCancel, onConfirm, scheme }: {
  busy: boolean;
  status: React.ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
  scheme: PanelColorScheme | null;
}) {
  const styles = useStyles();
  const { t } = useI18n();
  if (!scheme) return null;
  const { name, panelId, voltage, colors } = describePanel(scheme, t);

  return (
    <Modal animationType="fade" onRequestClose={onCancel} transparent visible>
      <View style={styles.confirmBackdrop}>
        <View style={styles.confirmCard}>
          <ScrollView style={styles.confirmContent}>
            <Text style={styles.confirmEyebrow}>{t("DELETE PRESET")}</Text>
            <Text style={styles.confirmTitle}>{t("Delete “{{name}}”?", { name })}</Text>
            {!!panelId && <Text style={styles.panelId}>{panelId}</Text>}
            <Text style={styles.confirmText}>{voltage} • {colors}</Text>
            <Text style={styles.confirmText}>{t("This removes the saved setup from this device. Undo will be available until the next deletion or until you leave Panel Colors.")}</Text>
            {status}
          </ScrollView>
          <View style={styles.confirmActions}>
            <Pressable disabled={busy} accessibilityRole="button" onPress={onCancel} style={styles.confirmCancelButton}>
              <Text style={styles.confirmCancelText}>{t("Keep it")}</Text>
            </Pressable>
            <Pressable disabled={busy} accessibilityRole="button" onPress={onConfirm} style={styles.confirmDeleteButton}>
              <Text style={styles.confirmDeleteText}>{busy ? t("Removing…") : t("Delete")}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function DraftField({
  label,
  onChangeText,
  placeholder,
  doneLabel,
  value,
}: {
  label: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  doneLabel: string;
  value: string;
}) {
  const styles = useStyles();
  const { t } = useI18n();
  const { theme: { colors: Colors } } = useAppTheme();

  const hasValue = !!value.trim();

  return (
    <View style={styles.field}>
      <View style={styles.fieldLabelRow}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {hasValue && (
          <Pressable
            accessibilityLabel={doneLabel}
            accessibilityRole="button"
            onPress={() => Keyboard.dismiss()}
            style={({ pressed }) => [styles.fieldDoneButton, pressed && styles.pressed]}
          >
            <Text style={styles.fieldDoneText}>{t("✓ DONE")}</Text>
          </Pressable>
        )}
      </View>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="words"
        onChangeText={onChangeText}
        onSubmitEditing={() => Keyboard.dismiss()}
        placeholder={placeholder}
        placeholderTextColor={Colors.textMuted}
        returnKeyType="done"
        selectionColor={Colors.primary}
        style={styles.fieldInput}
        value={value}
      />
    </View>
  );
}
