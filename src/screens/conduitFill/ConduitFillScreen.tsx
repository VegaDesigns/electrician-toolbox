import { useI18n } from "../../i18n";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { conduitDraft } from "../../state/fillDrafts";
import { useSessionField } from "../../hooks/useSessionField";
import { ResetDraftButton } from "../../components/fillGuide/ResetDraftButton";
import { returnHome } from "../../utils/navigation";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { BackButton } from "../../components/BackButton";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState } from "react";
import { Modal, ScrollView, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { RacewayArt } from "../../components/fillGuide/FillArt";
import { AppIcon } from "../../components/AppIcon";
import { FillModeSwitch } from "../../components/fillGuide/FillModeSwitch";
import { FillQuantityControl } from "../../components/fillGuide/FillQuantityControl";
import {
  calculateConduitFill,
  CONDUIT_LABELS,
  CONDUIT_SIZES,
  type ConduitSize,
  type ConduitType,
  findMinimumConduitSize,
  getMaxAdditionalConductors,
  WIRE_SIZES,
  type WireSize,
} from "../../utils/conduitFill/conduitFill";
import { useStyles } from "./styles";

const QUICK_CONDUITS: ConduitType[] = ["emt", "pvc40", "rmc"];
const OTHER_CONDUITS: ConduitType[] = ["imc", "pvc80"];
const QUICK_SIZES: ConduitSize[] = ["1/2", "3/4", "1"];

function pulse() {
  Haptics.selectionAsync().catch(() => {});
}

function displayWireSize(size: WireSize) {
  return Number(size) >= 250 ? `${size} kcmil` : `#${size}`;
}

export default function ConduitFillScreen() {
  const styles = useStyles();
  const { t } = useI18n();

  const [conduitType, setConduitType] = useSessionField(conduitDraft, "conduitType");
  const [conduitSize, setConduitSize] = useSessionField(conduitDraft, "conduitSize");
  const [showOtherConduits, setShowOtherConduits] = useState(false);
  const [showOtherSizes, setShowOtherSizes] = useState(false);
  const [sizePickerRowId, setSizePickerRowId] = useState<number | null>(null);
  const [nextRowId, setNextRowId] = useSessionField(conduitDraft, "nextRowId");
  const [wires, setWires] = useSessionField(conduitDraft, "wires");

  const entries = wires.map(({ quantity, size }) => ({ quantity, size }));
  const result = useMemo(
    () => calculateConduitFill(conduitType, conduitSize, entries),
    // The values are primitive even though the mapped array is recreated.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conduitSize, conduitType, wires],
  );
  const minimumSize = useMemo(
    () => findMinimumConduitSize(conduitType, entries),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conduitType, wires],
  );
  const lastWire = wires[wires.length - 1];
  const maxAdditional = lastWire
    ? getMaxAdditionalConductors(
        conduitType,
        conduitSize,
        entries,
        lastWire.size,
      )
    : 0;

  function chooseConduit(nextType: ConduitType) {
    pulse();
    setConduitType(nextType);
  }

  function chooseSize(nextSize: ConduitSize) {
    pulse();
    setConduitSize(nextSize);
  }

  function setQuantity(id: number, quantity: number) {
    setWires((current) =>
      current.map((wire) =>
        wire.id === id
          ? { ...wire, quantity: Math.max(1, Math.min(999, quantity)) }
          : wire,
      ),
    );
  }

  function addWire() {
    pulse();
    setWires((current) => [
      ...current,
      { id: nextRowId, quantity: 1, size: current.at(-1)?.size ?? "12" },
    ]);
    setNextRowId((current) => current + 1);
  }

  function removeWire(id: number) {
    pulse();
    setWires((current) => current.filter((wire) => wire.id !== id));
  }

  function chooseWireSize(size: WireSize) {
    if (sizePickerRowId === null) return;
    pulse();
    setWires((current) =>
      current.map((wire) =>
        wire.id === sizePickerRowId ? { ...wire, size } : wire,
      ),
    );
    setSizePickerRowId(null);
  }

  const selectedSizeIsOther = !QUICK_SIZES.includes(conduitSize);
  const selectedConduitIsOther = OTHER_CONDUITS.includes(conduitType);

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <ScreenHeader>
        <BackButton accessibilityLabel={t("Return to toolbox home")}
          onPress={() => {
            pulse();
            returnHome();
          }} />
        <ScreenTitle>{t("Conduit Fill")}</ScreenTitle>
        <ResetDraftButton label={t("Reset conduit calculation")} onPress={() => { pulse(); conduitDraft.reset(); }} />
      </ScreenHeader>

      <View style={styles.modeSwitchWrap}>
        <FillModeSwitch mode="conduit" />
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.introRow}>
          <View style={styles.stepCopy}>
            <Text accessibilityRole="header" style={styles.heroTitle}>{t("Choose conduit")}</Text>
            <Text style={styles.sectionHint}>{t("Tap what is printed on the raceway.")}</Text>
          </View>
          <RacewayArt type={conduitType} />
        </View>

        <View style={styles.choiceRow}>
          {QUICK_CONDUITS.map((type) => (
            <Pressable
              accessibilityRole="button"
              key={type}
              accessibilityState={{ selected: conduitType === type }}
              onPress={() => chooseConduit(type)}
              style={({ pressed }) => [
                styles.choice,
                type === "pvc40" && styles.pvcChoice,
                conduitType === type && styles.choiceSelected,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[
                styles.choiceText,
                conduitType === type && styles.choiceTextSelected,
              ]}>{CONDUIT_LABELS[type]}</Text>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              pulse();
              setShowOtherConduits((current) => !current);
            }}
            accessibilityState={{ expanded: showOtherConduits, selected: selectedConduitIsOther }}
            style={({ pressed }) => [
              styles.choice,
              conduitType === "pvc80" && styles.pvcChoice,
              selectedConduitIsOther && styles.choiceSelected,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[
              styles.choiceText,
              selectedConduitIsOther && styles.choiceTextSelected,
            ]}>{selectedConduitIsOther ? CONDUIT_LABELS[conduitType] : t("Other")} {showOtherConduits ? "⌃" : "⌄"}</Text>
          </Pressable>
        </View>

        {showOtherConduits ? (
          <View style={styles.expandedChoices}>
            {OTHER_CONDUITS.map((type) => (
              <Pressable
                accessibilityRole="button"
                key={type}
                accessibilityState={{ selected: conduitType === type }}
                onPress={() => chooseConduit(type)}
                style={({ pressed }) => [
                  styles.expandedChoice,
                  conduitType === type && styles.expandedChoiceSelected,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.expandedChoiceText}>{CONDUIT_LABELS[type]}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.divider} />

        <View style={styles.introRow}>
          <View style={styles.stepCopy}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>{t("Choose size")}</Text>
            <Text style={styles.sectionHint}>{t("Trade size in inches.")}</Text>
          </View>
        </View>

        <View style={styles.choiceRow}>
          {QUICK_SIZES.map((size) => (
            <Pressable
              accessibilityRole="button"
              key={size}
              accessibilityState={{ selected: conduitSize === size }}
              onPress={() => chooseSize(size)}
              style={({ pressed }) => [
                styles.choice,
                conduitSize === size && styles.choiceSelected,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[
                styles.sizeChoiceText,
                conduitSize === size && styles.choiceTextSelected,
              ]}>{size}″</Text>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              pulse();
              setShowOtherSizes((current) => !current);
            }}
            accessibilityState={{ expanded: showOtherSizes, selected: selectedSizeIsOther }}
            style={({ pressed }) => [
              styles.choice,
              selectedSizeIsOther && styles.choiceSelected,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[
              styles.sizeChoiceText,
              selectedSizeIsOther && styles.choiceTextSelected,
            ]}>{selectedSizeIsOther ? `${conduitSize}″` : t("Other")} {showOtherSizes ? "⌃" : "⌄"}</Text>
          </Pressable>
        </View>

        {showOtherSizes ? (
          <View style={styles.expandedChoices}>
            {CONDUIT_SIZES.filter((size) => !QUICK_SIZES.includes(size)).map((size) => (
              <Pressable
                accessibilityRole="button"
                key={size}
                accessibilityState={{ selected: conduitSize === size }}
                onPress={() => chooseSize(size)}
                style={({ pressed }) => [
                  styles.expandedChoice,
                  styles.smallExpandedChoice,
                  conduitSize === size && styles.expandedChoiceSelected,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.expandedChoiceText}>{size}″</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.divider} />

        <View style={styles.introRow}>
          <View style={styles.stepCopy}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>{t("Add wires")}</Text>
            <Text style={styles.sectionHint}>{t("Copper THHN / THWN-2")}</Text>
          </View>
        </View>

        <View style={styles.wireList}>
          {wires.map((wire) => (
            <View key={wire.id} style={styles.wireTopRow}>
              <FillQuantityControl
                accessibilityLabel={t("{{size}} wire quantity", { size: displayWireSize(wire.size) })}
                onChange={(quantity) => setQuantity(wire.id, quantity)}
                value={wire.quantity}
              />

              <Pressable
                accessibilityHint={t("Opens the wire size list")}
                accessibilityLabel={t("Wire size {{size}}", { size: displayWireSize(wire.size) })}
                accessibilityRole="button"
                onPress={() => {
                  pulse();
                  setSizePickerRowId(wire.id);
                }}
                style={({ pressed }) => [styles.wireSizeButton, pressed && styles.pressed]}
              >
                <View style={styles.flexibleCopy}>
                  <Text style={styles.controlLabel}>{t("Wire size")}</Text>
                  <Text style={styles.controlValue}>{displayWireSize(wire.size)}</Text>
                </View>
                <AppIcon name="down" color={styles.chevron.color} size={18} />
              </Pressable>

              {wires.length > 1 ? (
                <Pressable
                  accessibilityLabel={t("Remove this wire row")}
                  accessibilityRole="button"
                  onPress={() => removeWire(wire.id)}
                  style={({ pressed }) => [styles.removeButton, pressed && styles.pressed]}
                >
                  <AppIcon name="close" color={styles.removeButtonText.color} size={21} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={addWire}
          style={({ pressed }) => [styles.addWireButton, pressed && styles.pressed]}
        >
          <Text style={styles.addWireIcon}>＋</Text>
          <Text style={styles.addWireText}>{t("Add another wire size")}</Text>
        </Pressable>

        <View style={[styles.resultCard, !result.fits && styles.resultCardFail]}>
          <View style={styles.resultTopRow} accessibilityLiveRegion="polite">
            <View style={styles.resultCopy}>
              <Text style={styles.resultEyebrow}>{t("RESULT")}</Text>
              <Text style={[styles.resultStatus, !result.fits && styles.resultStatusFail]}>
                {result.fits ? t("FITS") : t("TOO FULL")}
              </Text>
            </View>
            <View style={styles.fillBadge}>
              <Text style={styles.fillBadgeValue}>{result.fillPercent.toFixed(1)}%</Text>
              <Text style={styles.fillBadgeLabel}>{t("USED")}</Text>
            </View>
          </View>

          <View style={styles.meterTrack}>
            <View
              style={[
                styles.meterLimit,
                { left: `${result.fillLimitPercent}%` },
              ]}
            />
            <View
              style={[
                styles.meterFill,
                !result.fits && styles.meterFillFail,
                { width: `${Math.min(100, result.fillPercent)}%` },
              ]}
            />
          </View>
          <View style={styles.meterLabels}>
            <Text style={styles.meterLabel}>{t("{{count}} conductors", { count: result.conductorCount })}</Text>
            <Text style={styles.meterLabel}>{t("{{percent}}% nominal", { percent: result.fillLimitPercent })}</Text>
          </View>
          <Text style={styles.codeNoteText}>
            {t("Area used {{used}} in². Rounded limit {{limit}} in².", {
              used: result.usedArea.toFixed(4), limit: result.allowableArea.toFixed(3),
            })}
          </Text>

          <View style={styles.resultDetails}>
            <View style={styles.detailBlock}>
              <Text style={styles.detailLabel}>{t("SELECTED")}</Text>
              <Text style={styles.detailValue}>{conduitSize}″ {CONDUIT_LABELS[conduitType]}</Text>
            </View>
            <View style={styles.detailRule} />
            <View style={styles.detailBlock}>
              <Text style={styles.detailLabel}>{result.fits ? t("ROOM FOR") : t("USE AT LEAST")}</Text>
              <Text style={styles.detailValue}>
                {result.fits && lastWire
                  ? t("{{count}} more {{size}}", { count: maxAdditional, size: displayWireSize(lastWire.size) })
                  : minimumSize
                    ? `${minimumSize}″ ${CONDUIT_LABELS[conduitType]}`
                    : t("Larger raceway")}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.codeNote}>
          <Text style={styles.codeNoteTitle}>{t("FIELD REFERENCE")}</Text>
          <Text style={styles.codeNoteText}>
            {t("Physical fill only. Verify conductor construction, raceway dimensions, adjustment requirements, local rules, and job specifications before installation.")}</Text>
        </View>
      </ScrollView>

      <Modal
        animationType="slide"
        onRequestClose={() => setSizePickerRowId(null)}
        transparent
        visible={sizePickerRowId !== null}
      >
        <SafeAreaProvider>
          <SafeAreaView edges={["top", "bottom"]} style={styles.modalSafe}>
            <Pressable style={styles.modalScrim} onPress={() => setSizePickerRowId(null)} feedback="none" />
            <View style={styles.sheet}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <View style={styles.flexibleCopy}>
                  <Text style={styles.sheetEyebrow}>{t("COPPER THHN / THWN-2")}</Text>
                  <Text style={styles.sheetTitle}>{t("Choose wire size")}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSizePickerRowId(null)}
                  style={styles.doneButton}
                >
                  <Text style={styles.doneButtonText}>{t("Done")}</Text>
                </Pressable>
              </View>
              <ScrollView contentContainerStyle={styles.wireSizeGrid}>
                {WIRE_SIZES.map((size) => {
                  const selected = wires.find(({ id }) => id === sizePickerRowId)?.size === size;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      key={size}
                      onPress={() => chooseWireSize(size)}
                      style={({ pressed }) => [
                        styles.wireSizeOption,
                        selected && styles.wireSizeOptionSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={[
                        styles.wireSizeOptionText,
                        selected && styles.wireSizeOptionTextSelected,
                      ]}>{displayWireSize(size)}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </SafeAreaView>
  );
}
