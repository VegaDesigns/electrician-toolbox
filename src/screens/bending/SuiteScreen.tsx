import { AppIcon } from "../../components/AppIcon";
import { useMeasurementI18n } from "./measurementI18n";
import { MeasurementKeypad } from "./MeasurementKeypad";
import { IconButton } from "../../components/IconButton";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { returnHome } from "../../utils/navigation";
import { useStoredValue } from "../../hooks/useStoredValue";
import { benderPreferences, getBenderDeductionRepair, type BenderDeductionRepair } from "../../state/preferenceStores";
import { StorageStatus } from "../../components/StorageStatus";
import { BENDER_SIZES as sizes, isCurrentBenderEdit, updateBenderSettings, type BenderSettings as Settings, type BenderSetup } from "../../utils/bending/setup";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { BackButton } from "../../components/BackButton";
import { ProBadge } from "../../components/ProBadge";
import { Space, useAppTheme } from "../../theme";
import { BendArtwork, BendGlyph } from "./BendArtwork";
import React, { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Modal, Platform, ScrollView, Text, useWindowDimensions, View } from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { copyText } from "../../utils/copyText";
import {
  ANGLES,
  BENDS,
  Bend,
  Draft,
  Field,
  Precision,
  type Result,
  calculate,
  formatDeduction,
  inches,
  inputInches,
  parseInches,
  tapeText,
} from "../../utils/bending/bending";
import { fitForDraft } from "../../utils/bending/feasibility";
import { BendPreview } from "./BendPreview";
import { OffsetMarks } from "./OffsetMarks";
import { StubPreview } from "./StubPreview";
import { useStyles as useS } from "./suiteStyles";
import { useBetaAccess } from "../../beta";

type MeasurementEdit = {
  bend: Bend;
  field: Field | "deduction";
  label: string;
  initial: string;
  setup: BenderSetup;
  repair?: BenderDeductionRepair;
};
const isAdvanced = (bend: Bend) => bend !== "stub" && bend !== "offset";
// Includes the header, full-size controls, a wrapped Spanish title and the
// summary. Only the decorative header art can give up space on short screens.
const formHeight: Record<Bend, number> = {
  stub: 400, back: 400, offset: 500, saddle3: 525, saddle4: 565, rolling: 570, box: 575,
};

function Button({
  label,
  onPress,
  selected = false,
  primary = false,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
  primary?: boolean;
}) {
  const { t } = useMeasurementI18n();
  const s = useS();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        t(label === "←"
          ? "Return to toolbox home"
          : label === "⚙"
            ? "Bender settings"
            : label)
      }
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        selected && s.selected,
        primary && s.primary,
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={[s.text, selected && s.amber, primary && s.inverse]}>
        {t(label)}
      </Text>
    </Pressable>
  );
}
function SetupRecovery({ onRepair }: { onRepair: (correction: BenderDeductionRepair) => void }) {
  const { t } = useMeasurementI18n();
  const s = useS();
  const [repair, setRepair] = useState<BenderDeductionRepair | null>(null);
  useEffect(() => {
    let active = true;
    void getBenderDeductionRepair().then(value => { if (active) setRepair(value); });
    return () => { active = false; };
  }, []);
  return <ScrollView contentContainerStyle={[s.body, s.recovery]}>
    {repair && <>
      <Text style={s.text}>{sizes[repair.size].name} EMT</Text>
      <Text style={s.muted}>{t("Enter the deduction stamped on your bender to recover this setup. Your other measurements will stay the same.")}</Text>
      <Button primary label="Confirm bender deduction" onPress={() => onRepair(repair)} />
    </>}
    <Text style={s.muted}>{t("If loading still fails, check your backup in Settings. Restoring a backup replaces all saved sections.")}</Text>
  </ScrollView>;
}

// Keyed by the displayed layout. A dismissed offer keeps the step and view.
// A changed layout starts fresh, even if an old clipboard write finishes later.
function LayoutPreview({ bend, result, precision, copy, onGuideOpen, onHelp }: {
  bend: Bend; result: Result; precision: Precision; copy: () => Promise<void>;
  onGuideOpen: (y: number) => void; onHelp: () => void;
}) {
  const { t } = useMeasurementI18n();
  const s = useS();
  const [finished, setFinished] = useState(false);
  const [feedback, setFeedback] = useState<"copied" | "failed" | null>(null);
  useEffect(() => {
    if (feedback !== "copied") return;
    const timer = setTimeout(() => setFeedback(null), 2200);
    return () => clearTimeout(timer);
  }, [feedback]);
  const onCopy = async () => {
    try {
      await copy();
      setFeedback("copied");
    } catch { setFeedback("failed"); }
  };
  const props = { result, precision, finished, onFinishedChange: setFinished, copied: feedback === "copied", onCopy, onGuideOpen, onHelp };
  return <>
    {feedback === "failed" && <Text accessibilityRole="alert" style={s.error}>{t("Could not copy. Please try again.")}</Text>}
    {bend === "stub" ? <StubPreview {...props} /> : <BendPreview {...props} bend={bend} />}
  </>;
}

export default function SuiteScreen() {
  const beta = useBetaAccess();
  const { t } = useMeasurementI18n();
  const s = useS();

  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { theme: { colors }, reduceMotion } = useAppTheme();
  const scroll = useRef<ScrollView>(null);
  const resultTop = useRef(0);
  function revealGuide(buttonY: number) {
    // Wait until the step selector replaces the tabs before scrolling.
    requestAnimationFrame(() => scroll.current?.scrollTo({ y: resultTop.current + buttonY, animated: !reduceMotion }));
  }
  const stored = useStoredValue(benderPreferences);
  const { bend: storedBend, drafts, settings } = stored.value;
  const advancedSaved = beta.restricted && isAdvanced(storedBend);
  const checking = advancedSaved && !beta.ready;
  const bend: Bend = advancedSaved && (!beta.ready || !beta.isPro) ? "stub" : storedBend;
  const setBend = (bend: Bend) => {
    if (isAdvanced(bend) && !beta.requirePro("Advanced bends", "/bending", { bend })) return;
    if (bend === storedBend) return;
    void stored.setValue(v => ({ ...v, bend }));
  };
  const [sheet, setSheet] = useState<
      "bends" | "settings" | "help" | "input" | null
    >(null),
    [edit, setEdit] = useState<MeasurementEdit | null>(null),
    [repairing, setRepairing] = useState(false),
    [inputError, setInputError] = useState(""),
    [referenceError, setReferenceError] = useState("");
  const repairInProgress = useRef(false);
  const loadFailed = stored.error === "load" && !stored.loading;
  // Keep the original target and the typed number together through store refreshes.
  const visibleBend = stored.ready && !checking ? bend : null;
  const editChanged = !!edit && (edit.repair ? !loadFailed : !isCurrentBenderEdit(edit, visibleBend, stored.value));
  const draft = drafts[bend],
    calc = calculate(
      bend,
      draft,
      settings.deduction,
      settings.method,
      settings.precision,
    ),
    b = BENDS.find((b) => b.id === bend)!;
  const fit = calc.result ? fitForDraft(bend, calc.result, draft, settings.size, settings.deduction, settings.method, settings.precision) : null;
  const strongFitWarning = fit?.issues.some(i => i.blocksLayout || i.title === "Likely too tight for the bender" || i.title === "Tight back-to-back bends") ?? false;
  const layoutBlocked = fit?.issues.some(i => i.blocksLayout) ?? false;
  // Only a displayable result can reach the preview, clipboard or Help steps.
  const r = layoutBlocked || !stored.ready || checking ? undefined : calc.result;
  const estimate = r?.shrink !== undefined && r.tape.shrink !== undefined
    ? t(`\nEstimated ${bend === "saddle3" ? "center-location correction" : "shrink"}: ${tapeText(r.shrink, r.tape.shrink, settings.precision)}`)
    : "";
  const method = t(bend === "back" ? "Star method" : bend === "saddle3" ? "Saddle method"
    : bend !== "stub" && settings.method === "geometry" ? "Ideal geometry" : "Field method");
  const context = `${method} · 1/${settings.precision}″`;
  const markHeading = t(bend === "back" ? "FROM THE OUTSIDE BACK OF THE FIRST 90" : "MARKS FROM THE STARTING END");
  const markRows = !r || r.relative ? [] : r.tape.marks.map((mark, i) =>
    `${t(mark.label)}: ${tapeText(r.marks[i].at, mark.at, settings.precision)} · ${t(mark.align)} · ${mark.angle}°`);
  const shortReminder = bend === "box" && fit?.issues.length === 1 &&
    fit.issues[0].title === "Check room for the bender" && fit.suggestedAngle === undefined;
  const usableHeight = height - insets.top - insets.bottom;
  const offsetMarks = r && !r.relative && r.tape.marks.length === 2 ? r : null;
  const artHeight = usableHeight - formHeight[bend] - (height >= 700 ? 32 : 0) - (offsetMarks ? 52 : 0);
  const previewKey = `${bend}:${JSON.stringify(draft)}:${settings.deduction}:${settings.method}:${settings.precision}:${settings.size}`;
  function applySettings(change: Partial<Settings>) {
    void stored.setValue(v => ({ ...v, settings: updateBenderSettings(v.settings, change) }));
  }
  function update(change: Partial<Draft>, target: Bend = bend) {
    void stored.setValue(v => ({ ...v, drafts: { ...v.drafts, [target]: { ...v.drafts[target], ...change } } }));
  }
  function openInput(field: Field | "deduction", correction?: BenderDeductionRepair) {
    const initial = correction ? "" : field === "deduction" ? formatDeduction(settings.deduction) : draft[field];
    const label = correction ? `${sizes[correction.size].name} EMT · ${t(labels[field])}` : labels[field];
    setEdit({ field, label, initial, bend, setup: stored.value, repair: correction });
    setInputError("");
    setSheet("input");
  }
  async function done(value: string) {
    if (!edit || editChanged || repairInProgress.current) return;
    if (!edit.repair && !isCurrentBenderEdit(edit, visibleBend, benderPreferences.getSnapshot().value)) return;
    const editing = edit.field;
    const n = parseInches(value);
    if (editing === "location" && !value.trim()) {
      update({ location: "" }, edit.bend);
      setSheet(null);
      return;
    }
    if (
      n === null ||
      n < 0 ||
      (editing !== "location" && n === 0) ||
      (editing === "deduction" && n > 48)
    ) {
      setInputError(
        "Enter a valid measurement, such as 6, 6.5, or 6 1/2 inches.",
      );
      return;
    }
    if (edit.repair) {
      repairInProgress.current = true;
      setRepairing(true);
      const saved = await edit.repair.save(n);
      repairInProgress.current = false;
      setRepairing(false);
      if (!saved) {
        setInputError("Could not verify the correction. Retry loading before entering it again.");
        return;
      }
    } else if (editing === "deduction") applySettings({ deduction: n });
    else update({ [editing]: value.trim() }, edit.bend);
    setSheet(null);
  }
  const labels: Record<Field | "deduction", string> = {
    height:
      bend === "stub"
        ? "Finished stub height"
        : bend === "rolling"
          ? "Rise"
          : bend === "saddle3" || bend === "saddle4"
            ? "Obstacle height"
            : "Offset height",
    roll: "Sideways travel",
    bridge: "Between inner marks",
    span: "Outside back-to-back",
    location:
      bend === "saddle3" ? "Obstacle center from tip" : "First mark from tip",
    deduction: "Bender deduction",
  };
  function tile(field: Field) {
    const n = parseInches(draft[field]);
    return (
      <Pressable
        key={field}
        accessibilityRole="button"
        accessibilityLabel={t(`Edit ${labels[field]}`)}
        style={({ pressed }) => [s.field, { opacity: pressed ? 0.7 : 1 }]}
        onPress={() => openInput(field)}
      >
        <Text style={s.fieldLabel}>{t(labels[field])}</Text>
        <Text style={s.fieldValue}>{t(n === null ? "Set location" : inputInches(draft[field], settings.precision))}</Text>
        <AppIcon name="right" size={17} color={colors.primary} />
      </Pressable>
    );
  }
  async function copy() {
    if (!r) return;
    const copied = await copyText([
      `${t(b.title)} · ${sizes[settings.size].name} EMT`, context,
      `${t(r.label)}: ${tapeText(r.value, r.tape.value, settings.precision)}`, t(r.origin),
      ...(markRows.length ? [markHeading, ...markRows] : []),
      ...r.steps.map(t), ...(estimate ? [estimate.trim()] : []), ...r.warnings.map(t),
      ...(fit?.issues.map(i => `${t(i.title)}: ${t(i.message)}`) ?? []),
      `${t(r.method)}. ${t(`Nearest 1/${settings.precision} inch. Verify with your bender.`)}`,
    ].join("\n"));
    if (!copied) throw new Error("Clipboard unavailable");
  }
  function openGuide(url: string) {
    setReferenceError("");
    Linking.openURL(url).catch(() =>
      setReferenceError(
        "Could not open the guide. Check your connection and try again.",
      ),
    );
  }
  return (
    <SafeAreaView edges={["top", "bottom"]} style={s.safe}>
      <ScreenHeader>
        <BackButton accessibilityLabel={t("Return to toolbox home")}
          onPress={() => returnHome()} />
        <ScreenTitle>{t("Bending Suite")}</ScreenTitle>
        <IconButton icon="settings" label={t("Bender settings")} disabled={!stored.ready || checking} onPress={() => setSheet("settings")} />
      </ScreenHeader>
      <StorageStatus state={stored} onRetry={stored.retry} label={t("Bender setup")} />
      {loadFailed && <SetupRecovery onRepair={correction => openInput("deduction", correction)} />}
      {stored.ready && checking && <Text style={[s.body, s.muted]}>{t("Checking subscription…")}</Text>}
      {stored.ready && !checking && <ScrollView
        ref={scroll}
        contentContainerStyle={s.body}
        keyboardShouldPersistTaps="handled"
      >
        {advancedSaved && !beta.isPro && <Text style={s.muted}>{t("Pro drafts stay saved. Reopen them with Pro.")}</Text>}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(`Change bend type, currently ${b.title}`)}
          accessibilityHint={t(b.hint)}
          onPress={() => setSheet("bends")}
          style={({ pressed }) => [s.row, s.bendChoice, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={s.bendTitle}>{t(b.title)}</Text>
          <AppIcon name="down" size={19} color={colors.primary} />
        </Pressable>
        {r && !strongFitWarning && artHeight >= 72 && <BendArtwork bend={bend} size={settings.size} angle={r.angle}
          rise={bend === "back" ? r.span : bend === "rolling" ? Math.hypot(r.height, r.roll) : r.height}
          maxHeight={artHeight} target={bend === "rolling" ? undefined : bend === "back" ? inputInches(draft.span, settings.precision) : r.heightText}
          precision={settings.precision} />}
        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${sizes[settings.size].name} ${t("EMT · Hand bender")}`}
            onPress={() => setSheet("settings")}
            style={({ pressed }) => [s.field, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={s.fieldLabel}>{t("Conduit")}</Text>
            <Text style={s.fieldValue}>{sizes[settings.size].name} EMT</Text>
            <AppIcon name="right" size={17} color={colors.primary} />
          </Pressable>
          {tile(bend === "back" ? "span" : "height")}
          {bend === "rolling" && tile("roll")}
          {bend === "saddle4" && tile("bridge")}
          {bend === "saddle4" && (
            <Text style={[s.muted, s.bridgeHint]}>{t("Between marks 2 and 3, not the clear opening.")}</Text>
          )}
          {!["stub", "back"].includes(bend) && (
            <View style={s.angle}>
              <Text style={s.muted}>
                {t(bend === "saddle3"
                  ? "Center bend · returns are half this angle"
                  : "Angle of each bend")}
              </Text>
              <View style={s.angles}>
                {(bend === "saddle3" ? [45, 60] : ANGLES).map(a => {
                  const selected = (bend === "saddle3" ? draft.center : draft.angle) === a;
                  return <Pressable key={a} accessibilityRole="button" accessibilityLabel={`${a}°`}
                    accessibilityState={{ selected }}
                    onPress={() => bend === "saddle3"
                      ? update({ center: a as 45 | 60 })
                      : update({ angle: a as Draft["angle"] })}
                    style={({ pressed }) => [s.angleOption, selected && s.selected, { opacity: pressed ? 0.7 : 1 }]}
                  >
                    <Text style={[s.angleValue, selected && s.amber]}>{a}°</Text>
                  </Pressable>;
                })}
              </View>
            </View>
          )}
          {!["stub", "back"].includes(bend) && (
            offsetMarks ? (
              <OffsetMarks result={offsetMarks} precision={settings.precision} location={draft.location}
                onEdit={() => openInput("location")} />
            ) : draft.location ? (
              <View style={s.savedLocation}>
                <Text style={[s.text, s.grow]}>
                  {t(`${labels.location}: ${inputInches(draft.location, settings.precision)}`)}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel={t(`Edit ${labels.location}`)}
                  onPress={() => openInput("location")}
                  style={({ pressed }) => [s.locationEdit, { opacity: pressed ? 0.7 : 1 }]}>
                  <Text style={s.label}>{t("Edit")}</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={t(`Add ${labels.location}, optional`)}
                onPress={() => openInput("location")}
                style={({ pressed }) => [s.locationButton, { opacity: pressed ? 0.7 : 1 }]}>
                {bend === "saddle3" ? <>
                  <Text style={s.locationIcon}>＋</Text>
                  <Text style={s.locationText}>{t("Add obstacle center")}</Text>
                  <Text style={s.muted}>{t("optional")}</Text>
                </> : <>
                  <Text style={s.fieldLabel}>{t(labels.location)}</Text>
                  <Text style={s.label}>＋ {t("Add")}</Text>
                </>}
              </Pressable>
            )
          )}
        </View>
        {shortReminder && fit && <Pressable accessibilityRole="button" accessibilityLabel={t("How this is checked")}
          accessibilityHint={t(fit.issues[0].message)} style={[s.row, s.clearance]} onPress={() => setSheet("help")}>
          <Text style={[s.label, s.grow]}>{t(fit.issues[0].title)}</Text>
          <AppIcon name="right" size={17} color={colors.primary} />
        </Pressable>}
        {!shortReminder && fit && fit.issues.length > 0 && <View style={[s.fitWarning, !strongFitWarning && s.fitReminder]} accessibilityRole="alert">
          {fit.issues.map(issue => <View key={issue.title} style={{ gap: Space.xxs }}>
            <Text style={s.label}>{t(issue.title)}</Text><Text style={s.fitBody}>{t(issue.message)}</Text>
          </View>)}
          {strongFitWarning && <Text style={s.muted}>{t("Reference shoe only. Match your actual bender; clearance can require more room.")}</Text>}
          {layoutBlocked && <Button label={t("Change precision")} onPress={() => setSheet("settings")} />}
          {fit.suggestedAngle !== undefined && <Button label={t(`Try ${fit.suggestedAngle}° · more spacing`)}
            onPress={() => update({ angle: fit.suggestedAngle! })} />}
          <Pressable accessibilityRole="button" onPress={() => setSheet("help")} style={s.locationEdit}>
            <Text style={s.label}>{t("How this is checked")}</Text>
          </Pressable>
        </View>}
        {r && <Text style={[s.muted, s.method]}>{context}</Text>}
        {!layoutBlocked && <View onLayout={e => { resultTop.current = e.nativeEvent.layout.y; }}>
          {r ? (
            <LayoutPreview key={previewKey} bend={bend} result={r} precision={settings.precision}
              copy={copy} onGuideOpen={revealGuide} onHelp={() => setSheet("help")} />
          ) : (
            <View style={{ minHeight: 280, justifyContent: "center", gap: Space.md }}>
              <Text accessibilityRole="alert" style={s.error}>
                {t(calc.error ?? fit?.issues.find(i => i.blocksLayout)?.message ?? "")}
              </Text>
              <Button
                label={t("Bender help and references")}
                onPress={() => setSheet("help")}
              />
            </View>
          )}
        </View>}
      </ScrollView>}
      <Modal
        visible={sheet !== null && (sheet === "input" || (stored.ready && !checking))}
        transparent
        animationType="slide"
        onRequestClose={() => { if (!repairInProgress.current) setSheet(null); }}
      >
        <KeyboardAvoidingView
          style={s.overlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View
            style={[
              s.sheet,
              {
                paddingBottom: Math.max(insets.bottom, 16),
                paddingTop: 20,
                marginTop: insets.top + 12,
              },
            ]}
          >
            <View style={s.row}>
              <Text style={[s.title, s.grow]}>
                {t(sheet === "bends"
                  ? "Choose a bend"
                  : sheet === "settings"
                    ? "Bender setup"
                    : sheet === "help"
                      ? "Before you bend"
                      : edit?.label ?? "")}
              </Text>
              <Pressable accessibilityRole="button" style={s.locationEdit} disabled={repairing} onPress={() => setSheet(null)}>
                <Text style={[s.text, s.amber]}>{t(sheet === "input" ? "Cancel" : "Done")}</Text>
              </Pressable>
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[s.sheetBody, sheet === "bends" && s.bendOptions]}
              showsVerticalScrollIndicator={false}
            >
              {sheet === "bends" &&
                BENDS.map((item) => {
                  const proChoice = beta.restricted && isAdvanced(item.id);
                  const proLocked = proChoice && !beta.isPro;
                  return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${t(item.title)}${proChoice ? ", Pro" : ""}`}
                    disabled={proChoice && !beta.ready}
                    accessibilityState={{ selected: bend === item.id, disabled: proChoice && !beta.ready }}
                    onPress={() => {
                      setBend(item.id);
                      setSheet(null);
                    }}
                    style={[s.card, s.row, proLocked && s.proChoiceLocked, bend === item.id && s.selected]}
                  >
                    <BendGlyph bend={item.id} />
                    <View style={s.proChoiceCopy}>
                      <View style={s.proChoiceTitleRow}>
                        <Text style={[s.text, s.proChoiceTitle]}>{t(item.title)}</Text>
                        {proChoice ? <ProBadge locked={proLocked} /> : null}
                      </View>
                      <Text style={s.muted}>{t(proChoice && !beta.ready ? "Checking subscription…" : item.hint)}</Text>
                    </View>
                  </Pressable>
                  );
                })}
              {sheet === "input" && edit && (
                <>
                  <MeasurementKeypad
                    key={edit.field}
                    initialValue={edit.initial}
                    submitDisabled={editChanged || repairing}
                    error={editChanged && !repairing
                      ? "Access changed. This number is still here. Return to the original bend or cancel this edit. Neither draft was changed."
                      : inputError}
                    onChange={() => setInputError("")}
                    onSubmit={done}
                  />
                  {edit.field === "location" && <Text style={s.muted}>{t("Clear, then Done to use relative marks.")}{t(edit.bend === "saddle3"
                      ? " Enter the obstacle center from the pipe end; center-location correction is included."
                      : " Enter the first mark from the pipe end; shrink is not automatically added.")}
                  </Text>}
                </>
              )}
              {sheet === "settings" && (
                <>
                  <Text style={s.eyebrow}>{t("EMT · MATCH YOUR ACTUAL SHOE")}</Text>
                  <View style={s.wrap}>
                    {sizes.map((v, i) => (
                      <Button
                        key={i}
                        label={v.name}
                        selected={settings.size === i}
                        onPress={() => {
                          if (settings.size !== i) applySettings({ size: i });
                        }}
                      />
                    ))}
                  </View>
                  <Text style={s.muted}>{t("Common hand-bender starting values for EMT. Match the deduction stamped on your shoe; it can vary by model. For 1¼″ EMT, tools may specify 11″ or 12″—check yours.")}</Text>
                  <Button
                    label={t(`90° deduction: ${formatDeduction(settings.deduction)}″ · Change`)}
                    onPress={() => openInput("deduction")}
                  />
                  <Text style={s.muted}>{t("Your deduction is saved separately for each EMT size.")}</Text>
                  <Text style={s.eyebrow}>{t("TAPE-MEASURE PRECISION")}</Text>
                  <View style={s.wrap}>
                    {([8, 16, 32] as Precision[]).map((p) => (
                      <Button
                        key={p}
                        label={`1/${p}″`}
                        selected={settings.precision === p}
                        onPress={() =>
                          applySettings({ precision: p })
                        }
                      />
                    ))}
                  </View>
                  <Text style={s.eyebrow}>{t("OFFSET CALCULATION")}</Text>
                  <Button
                    label={t("Hand-bender multipliers")}
                    selected={settings.method === "field"}
                    onPress={() =>
                      applySettings({ method: "field" })
                    }
                  />
                  <Button
                    label={t("Ideal geometry · advanced")}
                    selected={settings.method === "geometry"}
                    onPress={() =>
                      applySettings({ method: "geometry" })
                    }
                  />
                  <Text style={s.muted}>{t("Field mode uses common rounded multipliers (30° × 2). Geometry uses 1/sin(angle), not a calibrated shoe model. Three-point saddles always use their separate field method.")}</Text>
                </>
              )}
              {sheet === "help" && (
                <>
                  {referenceError ? (
                    <Text accessibilityRole="alert" style={s.error}>
                      {t(referenceError)}
                    </Text>
                  ) : null}
                  {fit && <View style={{ gap: Space.xs }}>
                    <Text style={s.eyebrow}>{t("BENDER FIT CHECK")}</Text>
                    {fit.issues.map(issue => <Text key={issue.title} style={s.warning}>{t(issue.title)} · {t(issue.message)}</Text>)}
                    {bend === "back" && <Text style={s.muted}>{t("For back-to-back bends, the minimum outside span in this model is twice the reference centerline radius plus the outside diameter of the tube. Allow extra room for the shoe.")}</Text>}
                    <Text style={s.muted}>{t(`Checks use an illustrative ${inches(fit.referenceRadius, 16)} centerline radius from the Greenlee Site-Rite manual for this EMT size. This is not your identified shoe.`)}</Text>
                    {bend !== "back" && bend !== "stub" && <Text style={s.muted}>{t("Two equal round bends need at least 2 × radius × (1 − cos(angle)) of height before any straight section fits between them. The app compares height to that geometric bound, not the multiplier mark distance to an arc length.")}</Text>}
                    <Text style={s.muted}>{t("A warning is not a universal rejection. No warning is not a guarantee: hook engagement, bend radius, springback, pipe length and obstacle clearance still require your actual tool. Close marks under 4″ and tip marks under 1″ trigger conservative reminders, not manufacturer minimums. Numeric layouts that round to zero or merge marks are withheld.")}</Text>
                  </View>}
                  {r && (
                    <>
                      <Text style={s.eyebrow}>
                        {t(`${b.title} · AT THE BENDER`).toUpperCase()}</Text>
                      {r.steps.map((step, i) => (
                        <Text
                          key={i}
                          style={s.step}
                        >{`${i + 1}. ${t(step)}`}</Text>
                      ))}
                      {r.warnings.map((warning) => (
                        <Text key={warning} style={s.warning}>
                          {t(warning)}
                        </Text>
                      ))}
                      {markRows.length > 0 && (
                        <>
                          <Text style={s.eyebrow}>{markHeading}</Text>
                          {markRows.map(row => <Text key={row} style={s.step}>{row}</Text>)}
                        </>
                      )}
                      {r.marks.length > 1 && <Text style={s.muted}>{t("Tape marks use the rounded starting mark and spacing. For a three-point saddle, measure both returns from the rounded center. Use finer precision to reduce rounding differences.")}</Text>}
                      <Text style={s.muted}>
                        {t(r.method)}
                        {t(r.factor
                          ? ` · multiplier ${Number(r.factor.toFixed(4))}`
                          : "")}
                        {t(`\nUnrounded main value: ${r.value.toFixed(4)} in · Display: nearest 1/${settings.precision}″`)}
                        {estimate}
                        {t(r.rollAngle !== undefined
                          ? `\nRoll plane: ${r.rollAngle.toFixed(1)}° from vertical toward sideways travel`
                          : "")}
                      </Text>
                      <Text style={s.muted}>{t("The pipe preview is schematic, not a calibrated shoe profile or cut-length calculation.")}</Text>
                      <View style={s.divider} />
                    </>
                  )}
                  <Text style={s.step}>{t("Arrow: stub mark, offset marks and saddle return marks.")}{"\n\n"}{t("Star: back of the second 90, measured from the outside back of an existing bend.")}{"\n\n"}{t("Center notch: the middle saddle bend. Use the notch for your selected center angle.")}</Text>
                  <Text style={s.step}>{t("Offsets show spacing—not where the obstacle starts. Place your first mark for the job. Shrink is an estimate, not a finished cut length.")}</Text>
                  <Text style={s.step}>{t("Rolling offsets combine up and sideways travel into one bending plane. Four-point saddles ask for inner mark spacing; that is not guaranteed clearance around an obstacle.")}</Text>
                  <Text style={s.warning}>{t("Confirm your manufacturer’s instructions. A short stub or closely spaced marks may not fit the shoe. Practice on scrap, check the resting angle, and verify dimensions before installation.")}</Text>
                  <Button
                    label={t("Open Gardner Bender hand-bender guide ↗")}
                    onPress={() => {
                      openGuide(
                        "https://www.gardnerbender.com/-/media/inriver/GAR_BRO_032_1220_Hand%20Bender%20How%20To%20Guide.pdf",
                      );
                    }}
                  />
                  <Button
                    label={t("Open Greenlee hand-bender guide ↗")}
                    onPress={() => {
                      openGuide(
                        "https://cdn.greenlee.com/resources/media?key=1adba548-f1d2-43d2-bf44-fe4b89a8b579&languageCode=en&type=document",
                      );
                    }}
                  />
                  <Button
                    label={t("Open Klein bending guide ↗")}
                    onPress={() => {
                      openGuide(
                        "https://data.kleintools.com/sites/all/product_assets/documents/instructions/klein/ConduitBenderGuide.pdf",
                      );
                    }}
                  />
                  <Text style={s.muted}>{t("Independent field aid. Not affiliated with or endorsed by any tool manufacturer. Markings and shoe profiles vary; follow the instructions for your actual tool. Segmented bends, kicks and powered-bender setups are not included.")}</Text>
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
