import { useMeasurementI18n } from "../bending/measurementI18n";
import { useBetaAccess } from "../../beta";
import { assertBetaNewPinAllowed, betaPinRequiresPro, BetaUsageLimitError } from "../../utils/purchases/betaUsageMutations";
import { IconButton } from "../../components/IconButton";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { returnHome } from "../../utils/navigation";
import { useStoredValue } from "../../hooks/useStoredValue";
import { workpadPreferences } from "../../state/preferenceStores";
import { StorageStatus } from "../../components/StorageStatus";
import { BackButton } from "../../components/BackButton";
import { copyText } from "../../utils/copyText";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, TextInput, useWindowDimensions } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import CalcDisplay, {
  type ResultFormatKey,
  type ResultOption,
} from "../../components/workpad/CalcDisplay";
import CalcKeypad from "../../components/workpad/CalcKeypad";
import HistoryDrawer from "../../components/workpad/HistoryDrawer";
import WorkpadSettingsSheet from "../../components/workpad/WorkpadSettingsSheet";

import {
  createInitialCalcState,
  formatNumberForToken,
  getExpressionString,
  pressKey,
  type CalcKey,
  type CalcResult,
} from "../../utils/calc/engine";

import {
  formatFeetInches,
  ftToIn,
  getRoundingDirection,
  inToFt,
  roundInches,
  type Precision,
} from "../../utils/calc/measure";
import { parseSmartExpression } from "../../utils/calc/parser";
import { clampSelection, editEquationFraction, editEquationKey, type EquationEdit, type EquationSelection } from "../../utils/calc/equationEdit";
import {
  inferPreferredResultFormat,
  shouldOfferUnitToggle,
  shouldShowInterpretation,
} from "../../utils/calc/outputIntent";

import {
  clearCalcHistory,
  createCalcHistoryItem,
  deleteCalcHistoryItem,
  loadCalcHistory,
  restoreCalcHistoryItems,
  saveCalcHistoryItem,
  updateCalcHistoryPresentation,
  toggleCalcHistoryFavorite,
  type CalcHistoryItem,
} from "../../utils/storage/calcHistory";

import { useStyles } from "./styles";

type FractionPick = { label: string; value: number };
const HISTORY_LOAD_ERROR = "History couldn't be loaded. Try reopening Workpad.";

function formatCleanDecimal(n: number, maxDecimals = 6): string {
  if (!Number.isFinite(n)) return "0";

  const rounded = Number(n.toFixed(maxDecimals));
  return formatNumberForToken(rounded === 0 && n !== 0 ? n : rounded);
}

function formatPlainNumber(n: number): string {
  return formatCleanDecimal(n, 8);
}

function formatDecimalResult(n: number, maxDecimals: number): string {
  const formatted = formatCleanDecimal(n, maxDecimals);
  return formatted.includes(".") ? formatted : `${formatted}.0`;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);

  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }

  return x || 1;
}

function formatInchesOnlyFraction(
  totalInches: number,
  precisionValue: Precision,
): string {
  if (!Number.isFinite(totalInches)) return '0"';
  if (precisionValue === "none") {
    return `${formatCleanDecimal(totalInches, 6)}"`;
  }

  const sign = totalInches < 0 ? "-" : "";
  const absInches = Math.abs(totalInches);

  const totalUnits = Math.round(absInches * precisionValue);

  const wholeInches = Math.floor(totalUnits / precisionValue);
  const fractionUnits = totalUnits - wholeInches * precisionValue;

  const parts: string[] = [];

  if (wholeInches > 0) {
    parts.push(String(wholeInches));
  }

  if (fractionUnits > 0) {
    const divisor = gcd(fractionUnits, precisionValue);
    const numerator = fractionUnits / divisor;
    const denominator = precisionValue / divisor;

    parts.push(`${numerator}/${denominator}`);
  }

  if (parts.length === 0) {
    return '0"';
  }

  return `${sign}${parts.join(" ")}"`;
}

export default function WorkpadScreen() {
  const { t } = useMeasurementI18n();
  const beta = useBetaAccess();
  const testFree = beta.restricted && !beta.isPro;
  const styles = useStyles();

  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState(createInitialCalcState());
  const [isFracOpen, setIsFracOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [equationEdit, setEquationEdit] = useState<EquationEdit | null>(null);
  const equationEditRef = useRef<EquationEdit | null>(null);
  const equationInputRef = useRef<TextInput>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState<CalcHistoryItem[]>([]);
  const [removedHistory, setRemovedHistory] = useState<CalcHistoryItem[]>([]);
  const [historyError, setHistoryError] = useState("");
  const [recalled, setRecalled] = useState<{ result: CalcResult; precision: Precision } | null>(null);
  const [failedWrite, setFailedWrite] = useState<{ result: CalcResult; retry: () => void } | null>(null);
  const [cleanedExpression, setCleanedExpression] = useState("");
  const [copyLabel, setCopyLabel] = useState("Copy answer");
  const stored = useStoredValue(workpadPreferences);
  const { precision } = stored.value;
  const setPrecision = (precision: Precision) => { void stored.setValue({ precision }); };
  const [selectedResultKey, setSelectedResultKey] =
    useState<ResultFormatKey>("ft-in");

  const historyReceipt = useRef<{
    result: CalcResult;
    item: CalcHistoryItem;
    persisted: boolean;
  } | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyRequest = useRef<symbol | null>(null);

  const availableHeight = height - insets.top - insets.bottom;
  const isCompact = availableHeight < 740;
  // Leave most of the available height for equal-sized keys, even on short phones.
  const displayHeight = Math.round(Math.min(244, Math.max(148, (availableHeight - 86) / 3.5)));
  const [pendingUnit, setPendingUnit] = useState<"ft-in" | "rounded-in" | null>(null);

  const expression = equationEdit?.text ?? getExpressionString(state);

  const result: CalcResult | null = state.lastResult;

  const isEditing = state.tokens.length > 0 || state.buffer.length > 0;
  const hasResult = !!result && !isEditing;
  const displayPrecision = hasResult && recalled?.result === result ? recalled.precision : precision;

  const resultOptions: ResultOption[] = useMemo(() => {
    if (!result) return [];

    if (result.kind === "number") {
      return [
        {
          key: "standard",
          label: "Result",
          value: formatPlainNumber(result.value),
        },
      ];
    }

    const roundedInches = roundInches(result.inches, displayPrecision);
    const decFt = inToFt(result.inches);

    return [
      {
        key: "ft-in",
        label: "Feet & inches",
        value: formatFeetInches(roundedInches, displayPrecision),
      },
      {
        key: "rounded-in",
        label: "Inches",
        value: formatInchesOnlyFraction(roundedInches, displayPrecision),
      },
      {
        key: "exact-in",
        label: "Decimal inches",
        value: `${formatDecimalResult(result.inches, 6)}"`,
      },
      {
        key: "decimal-ft",
        label: "Decimal feet",
        value: `${formatDecimalResult(decFt, 4)} ft`,
      },
    ];
  }, [result, displayPrecision]);

  const primary = useMemo(() => {
    if (!result) return "0";

    const selected = resultOptions.find((o) => o.key === selectedResultKey);

    if (selected) {
      return selected.value;
    }

    if (result.kind === "number") {
      return formatPlainNumber(result.value);
    }

    const rounded = roundInches(result.inches, displayPrecision);
    return formatFeetInches(rounded, displayPrecision);
  }, [result, resultOptions, selectedResultKey, displayPrecision]);

  useEffect(() => {
    loadCalcHistory()
      .then(setHistoryItems)
      .catch(() => setHistoryError(HISTORY_LOAD_ERROR));
  }, []);

  useEffect(() => {
    return () => {
      copyRequest.current = null;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [primary, hasResult]);

  useEffect(() => {
    if (!hasResult || !result || !state.lastExpression.trim()) return;

    // Continuing and then backspacing to an answer reuses its result object.
    // A new calculation gets its own object, even for an identical equation.
    const previous = historyReceipt.current;
    const sameAnswer = previous?.result === result;
    if (sameAnswer && previous.item.precision === displayPrecision &&
        previous.item.resultFormat === selectedResultKey) return;

    const presentation = { result: primary, resultFormat: selectedResultKey, precision: displayPrecision };
    const source = sameAnswer ? previous.item : createCalcHistoryItem(
      state.lastExpression,
      primary,
      { kind: result.kind, value: result.kind === "measure" ? result.inches : result.value },
      cleanedExpression || state.lastExpression,
    );
    const item = { ...source, ...presentation };
    const receipt = { result, item, persisted: sameAnswer && previous.persisted };
    historyReceipt.current = receipt;

    function save() {
      const write = receipt.persisted
        ? updateCalcHistoryPresentation(item.id, presentation)
        : saveCalcHistoryItem(item);
      write.then(items => {
        receipt.persisted = true;
        setHistoryItems(items);
        setHistoryError(message => message === HISTORY_LOAD_ERROR ? "" : message);
        if (historyReceipt.current === receipt) setFailedWrite(null);
      }).catch(() => {
        if (historyReceipt.current === receipt) setFailedWrite({ result: receipt.result, retry: save });
      });
    }
    save();
  }, [
    cleanedExpression,
    hasResult,
    result,
    state.lastExpression,
    displayPrecision,
    selectedResultKey,
    primary,
  ]);

  function applyFraction(
    buffer: string,
    fractionLabel: string,
  ): { next: string; error: string | null } {
    const b = buffer.trim();

    if (b.includes(".")) {
      return {
        next: buffer,
        error: "Decimals stay decimal until calculated",
      };
    }

    if (b.length === 0) {
      return {
        next: fractionLabel,
        error: null,
      };
    }

    const existingFractionMatch = b.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);

    if (existingFractionMatch) {
      const whole = existingFractionMatch[1];

      return {
        next: whole ? `${whole} ${fractionLabel}` : fractionLabel,
        error: null,
      };
    }

    const whole = Number(b);

    if (Number.isInteger(whole) && whole >= 0) {
      return {
        next: whole === 0 ? fractionLabel : `${whole} ${fractionLabel}`,
        error: null,
      };
    }

    return {
      next: buffer,
      error: "Enter a whole number before adding a fraction",
    };
  }

  function onKeyPress(key: CalcKey) {
    setCopyLabel("Copy answer");
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    if (key === "FRAC") {
      setIsFracOpen((v) => !v);
      Haptics.selectionAsync().catch(() => {});
      return;
    }

    if (isFracOpen) {
      setIsFracOpen(false);
    }

    if (hasResult && !equationEditRef.current &&
        (key === "=" || key === "⌫" || (result.kind === "measure" && (key === "IN" || key === "FT")))) {
      Haptics.selectionAsync().catch(() => {});
      return;
    }

    if (key !== "=") {
      setCleanedExpression("");
    }

    if (key === "C") {
      setPendingUnit(null);
      endEquationEdit();
      setState(createInitialCalcState());
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      return;
    }
    if (equationEditRef.current) {
      if (key === "=") calculateEditedEquation();
      else {
        changeEquation(editEquationKey(equationEditRef.current, key));
        equationInputRef.current?.focus();
      }
      Haptics.selectionAsync().catch(() => {});
      return;
    }

    if (
      hasResult &&
      result?.kind === "number" &&
      (key === "IN" || key === "FT")
    ) {
      const displayNumber = formatNumberForToken(result.value);

      const inches = key === "IN" ? result.value : ftToIn(result.value);

      const display =
        key === "IN" ? `${displayNumber}in` : `${displayNumber}ft`;

      setState({
        tokens: [
          {
            kind: "measure",
            inches,
            display,
          },
        ],
        buffer: "",
        mode: "measure",
        lastResult: null,
        lastExpression: "",
        error: null,
      });

      setSelectedResultKey(key === "IN" ? "rounded-in" : "ft-in");
      Haptics.selectionAsync().catch(() => {});
      return;
    }

    setState((prev) => {
      const next = pressKey(prev, key);

      if (key === "=" && next.error === null) {
        if (next.lastResult?.kind === "measure") {
          setSelectedResultKey(
            pendingUnit ?? inferPreferredResultFormat(next.lastExpression, "measure"),
          );
        }
        setPendingUnit(null);

        if (next.lastResult?.kind === "number") {
          setSelectedResultKey("standard");
        }

        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
      } else if (key === "⌫") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      } else {
        Haptics.selectionAsync().catch(() => {});
      }

      return next;
    });
  }

  function onPickFraction(f: FractionPick) {
    if (equationEditRef.current) {
      changeEquation(editEquationFraction(equationEditRef.current, f.label));
      setIsFracOpen(false);
      equationInputRef.current?.focus();
      Haptics.selectionAsync().catch(() => {});
      return;
    }
    setState((prev) => {
      if (prev.rejectedFeet) return prev;
      const r = applyFraction(prev.buffer, f.label);

      return {
        ...prev,
        buffer: r.next,
        error: r.error,
      };
    });

    setIsFracOpen(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }

  function onSelectResultOption(key: ResultFormatKey) {
    setSelectedResultKey(key);
    setCopyLabel("Copy answer");
    Haptics.selectionAsync().catch(() => {});
  }

  function chooseUnit(unit: "ft-in" | "rounded-in") {
    // A deliberate choice applies once. Unmodified entries still infer their
    // units from the expression, and plain arithmetic stays unitless.
    if (hasResult) onSelectResultOption(unit);
    else {
      setPendingUnit(unit);
      Haptics.selectionAsync().catch(() => {});
    }
  }

  function onCopyPrimary() {
    const request = Symbol();
    copyRequest.current = request;
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyText(primary)
      .then(copied => {
        if (request !== copyRequest.current) return;
        if (!copied) { setCopyLabel("Copy failed"); return; }
        setCopyLabel("Copied");
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});

        copyTimerRef.current = setTimeout(
          () => setCopyLabel("Copy answer"),
          1600,
        );
      })
      .catch(() => {
        if (request === copyRequest.current) setCopyLabel("Copy failed");
      });
  }

  function onClearHistory() {
    const removed = historyItems.filter((item) => !item.isFavorite);
    setHistoryError("");
    clearCalcHistory()
      .then((next) => {
        setHistoryItems(next);
        setRemovedHistory(removed);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      })
      .catch(() => setHistoryError("Couldn't clear history. Please try again."));
  }

  function onDeleteHistoryItem(id: string) {
    const removed = historyItems.filter((item) => item.id === id);
    setHistoryError("");
    deleteCalcHistoryItem(id)
      .then((next) => {
        setHistoryItems(next);
        setRemovedHistory(removed);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      })
      .catch(() => setHistoryError("Couldn't delete this calculation. Please try again."));
  }

  function onUndoHistory() {
    restoreCalcHistoryItems(removedHistory).then((next) => {
      setHistoryItems(next);
      const restored = new Set(next.map(item => item.id));
      const remaining = removedHistory.filter(item => !restored.has(item.id));
      setRemovedHistory(remaining);
      setHistoryError(remaining.length ? "Recent is full. Pin a calculation, then tap Undo again." : "");
      Haptics.selectionAsync().catch(() => {});
    }).catch(() => setHistoryError("Couldn't restore history. Tap Undo to try again."));
  }

  function onToggleHistoryFavorite(id: string) {
    toggleCalcHistoryFavorite(id, items => assertBetaNewPinAllowed(items, testFree))
      .then((next) => {
        setHistoryItems(next);
        setHistoryError("");
        Haptics.selectionAsync().catch(() => {});
      })
      .catch((error: unknown) => {
        if (error instanceof BetaUsageLimitError) {
          setIsHistoryOpen(false);
          beta.requirePro("workpad", "/workpad");
        } else setHistoryError("Couldn't change saved status. Please try again.");
      });
  }

  function onSelectHistoryItem(item: CalcHistoryItem) {
    endEquationEdit();
    setIsFracOpen(false);
    setPendingUnit(null);
    setIsHistoryOpen(false);
    setCopyLabel("Copy answer");
    Haptics.selectionAsync().catch(() => {});

    if (!item.resultKind || typeof item.rawValue !== "number" || !Number.isFinite(item.rawValue)) {
      // Older versions stored display text only. Never treat a rounded
      // label as a raw number or change the original row on recall.
      const end = item.expression.length;
      changeEquation({ text: item.expression, selection: { start: end, end } });
      return;
    }

    const answer: CalcResult = item.resultKind === "measure"
      ? { kind: "measure", inches: item.rawValue }
      : { kind: "number", value: item.rawValue };
    const format = answer.kind === "number" ? "standard"
      : item.resultFormat && item.resultFormat !== "standard"
        ? item.resultFormat : inferPreferredResultFormat(item.expression, "measure");
    const savedPrecision = item.precision ?? precision;
    historyReceipt.current = {
      result: answer, persisted: true,
      item: { ...item, resultFormat: format, precision: savedPrecision },
    };
    setRecalled({ result: answer, precision: savedPrecision });
    setSelectedResultKey(format);
    setCleanedExpression(item.cleanedExpression ?? item.expression);
    setState({
      ...createInitialCalcState(), mode: answer.kind, lastResult: answer, lastExpression: item.expression,
    });
  }

  function updateEquationEdit(next: EquationEdit | null) {
    // Keep the next key independent of React render timing during rapid entry.
    equationEditRef.current = next;
    setEquationEdit(next);
  }

  function beginEquationEdit() {
    if (equationEditRef.current) return;
    // Do not send an end-of-text selection back on focus: the native tap is
    // still choosing its caret. Adopt that position in onSelectionChange.
    equationEditRef.current = { text: expression, selection: { start: expression.length, end: expression.length } };
  }

  function selectEquation(selection: EquationSelection) {
    const current = equationEditRef.current;
    if (!current) return;
    const next = clampSelection(current.text, selection);
    if (next.start === current.selection.start && next.end === current.selection.end) return;
    updateEquationEdit({ ...current, selection: next });
  }

  function changeEquation(next: EquationEdit) {
    updateEquationEdit(next);
    setState(createInitialCalcState());
    setCleanedExpression("");
    setCopyLabel("Copy answer");
  }

  function changeEquationText(text: string) {
    const previous = equationEditRef.current;
    const caret = previous ? previous.selection.start + text.length - previous.text.length
      + previous.selection.end - previous.selection.start : text.length;
    changeEquation({ text, selection: clampSelection(text, { start: caret, end: caret }) });
  }

  function endEquationEdit() {
    equationInputRef.current?.blur();
    updateEquationEdit(null);
  }

  function calculateEditedEquation() {
    const value = equationEditRef.current?.text ?? expression;
    if (hasResult && value === state.lastExpression) {
      // A focus tap followed by equals isn't a new calculation. This also
      // preserves raw answers recalled from older, abbreviated equations.
      endEquationEdit();
      return;
    }
    const parsed = parseSmartExpression(value);

    if (!parsed.ok) {
      setState(prev => ({ ...prev, error: parsed.error }));
      return;
    }
    endEquationEdit();
    setCopyLabel("Copy answer");

    setState({
      tokens: [],
      buffer: "",
      mode: parsed.result.kind === "measure" ? "measure" : "number",
      lastResult: parsed.result,
      lastExpression: value.trim(),
      error: null,
    });
    setCleanedExpression(parsed.cleaned);
    setSelectedResultKey(parsed.result.kind === "measure" && pendingUnit
      ? pendingUnit : inferPreferredResultFormat(value, parsed.result.kind));
    setPendingUnit(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
  }

  function updatePrecision(next: Precision) {
    setRecalled(null);
    setPrecision(next);
    Haptics.selectionAsync().catch(() => {});
  }

  const interpretation =
    hasResult &&
    result &&
    shouldShowInterpretation(
      state.lastExpression,
      cleanedExpression,
      result.kind,
    )
      ? cleanedExpression.trim()
      : "";
  const outputUnit = hasResult ? selectedResultKey
    : pendingUnit ?? inferPreferredResultFormat(expression, "measure");
  const showUnitToggle = !hasResult || shouldOfferUnitToggle(result);
  const roundingNotice = useMemo(() => {
    if (
      !hasResult ||
      result?.kind !== "measure" ||
      displayPrecision === "none" ||
      (selectedResultKey !== "ft-in" && selectedResultKey !== "rounded-in")
    ) {
      return "";
    }

    const rounded = roundInches(result.inches, displayPrecision);
    const direction = getRoundingDirection(result.inches, rounded);
    if (!direction) return "";

    const original =
      selectedResultKey === "ft-in"
        ? formatFeetInches(result.inches, "none")
        : `${formatCleanDecimal(result.inches, 6)}"`;

    return `${direction === "up" ? "↑" : "↓"} Rounded ${direction} from ${original}`;
  }, [hasResult, displayPrecision, result, selectedResultKey]);

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <ScreenHeader>
        <BackButton accessibilityLabel={t("Return to toolbox home")}
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            returnHome();
          }} />

        <ScreenTitle>{t("Workpad")}</ScreenTitle>

        <IconButton icon="history" label={t("Open calculation history")} onPress={() => setIsHistoryOpen(true)} />
      </ScreenHeader>

      <StorageStatus state={stored} onRetry={stored.retry} label={t("Workpad settings")} />
      {stored.ready && <ScrollView
        bounces={false}
        contentContainerStyle={[
          styles.container,
          isCompact && styles.containerCompact,
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {hasResult && failedWrite?.result === result && (
          <StorageStatus state={{ ready: true, loading: false, saving: false, error: "save" }}
            onRetry={failedWrite.retry} label={t("History")} />
        )}
        <CalcDisplay
          precision={displayPrecision}
          compact={isCompact}
          copyLabel={copyLabel}
          error={state.error}
          expression={expression}
          hasResult={hasResult}
          interpretation={interpretation}
          onCopy={onCopyPrimary}
          inputRef={equationInputRef}
          selection={equationEdit?.selection}
          onBeginEdit={beginEquationEdit}
          onSelectionChange={selectEquation}
          onChangeText={changeEquationText}
          onSubmitEdit={calculateEditedEquation}
          displayHeight={displayHeight}
          onSelectUnit={chooseUnit}
          onOpenSettings={() => {
            Haptics.selectionAsync().catch(() => {});
            setIsSettingsOpen(true);
          }}
          primary={primary}
          roundingNotice={roundingNotice}
          showUnitToggle={showUnitToggle}
          selectedUnit={outputUnit}
        />

        <CalcKeypad
          compact={isCompact}
          fractionMode={isFracOpen}
          onExitFractionMode={() => setIsFracOpen(false)}
          onKeyPress={onKeyPress}
          onPickFraction={onPickFraction}
        />
      </ScrollView>}

      <HistoryDrawer
        pinLimitReached={betaPinRequiresPro(historyItems, testFree)}
        undoCount={removedHistory.length}
        onUndo={onUndoHistory}
        error={historyError}
        visible={isHistoryOpen}
        items={historyItems}
        onClose={() => setIsHistoryOpen(false)}
        onClear={onClearHistory}
        onDeleteItem={onDeleteHistoryItem}
        onSelectItem={onSelectHistoryItem}
        onToggleFavorite={onToggleHistoryFavorite}
      />

      <WorkpadSettingsSheet
        onChangePrecision={updatePrecision}
        onClose={() => setIsSettingsOpen(false)}
        onSelectResultFormat={onSelectResultOption}
        precision={displayPrecision}
        resultOptions={hasResult ? resultOptions : []}
        selectedResultKey={selectedResultKey}
        visible={isSettingsOpen}
      />
    </SafeAreaView>
  );
}
