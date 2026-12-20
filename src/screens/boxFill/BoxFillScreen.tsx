import { useI18n } from "../../i18n";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { boxDraft, selectBoxAddOn, selectBoxFamily } from "../../state/fillDrafts";
import { useSessionField } from "../../hooks/useSessionField";
import { ResetDraftButton } from "../../components/fillGuide/ResetDraftButton";
import { returnHome } from "../../utils/navigation";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { BackButton } from "../../components/BackButton";
import * as Haptics from "expo-haptics";
import React, { useRef, useState } from "react";
import { Keyboard, Modal, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { BoxArt } from "../../components/fillGuide/FillArt";
import { AppIcon } from "../../components/AppIcon";
import { FillModeSwitch } from "../../components/fillGuide/FillModeSwitch";
import { FillQuantityControl } from "../../components/fillGuide/FillQuantityControl";
import {
  BOX_WIRE_SIZES,
  calculateBoxFill,
  type BoxFamily,
  type BoxWireRole,
  type BoxWireSize,
  getNextStandardBox,
  STANDARD_BOXES,
} from "../../utils/boxFill/boxFill";
import { useStyles } from "./styles";
import { formatBoxVolume, normalizeVolumeInput, readBoxVolume } from "./volumeInput";

type Picker =
  | { kind: "device-size" }
  | { kind: "role"; rowId: number }
  | { kind: "wire-size"; rowId: number }
  | null;

type BoxBuilderPicker = "size" | "depth" | "shape" | "add-on" | null;
type BoxAddOn = "none" | "mud-ring" | "extension";
type BoxShape = "square" | "octagon" | "device";

function pulse() {
  Haptics.selectionAsync().catch(() => {});
}

function displayWireSize(size: BoxWireSize) {
  return `#${size}`;
}

function roleLabel(role: BoxWireRole) {
  return role === "ground" ? "Equipment ground" : "Insulated conductor";
}

function boxFaceLabel(family: Exclude<BoxFamily, "marked">) {
  if (family === "four-eleven") return "4-11/16″";
  if (family === "three-two-device") return "3″ × 2″";
  return "4″";
}

function boxShapeLabel(family: Exclude<BoxFamily, "marked">) {
  if (family === "four-octagon") return "Octagon";
  if (family === "three-two-device") return "Device box";
  return "Square";
}

function boxShape(family: BoxFamily): BoxShape {
  if (family === "four-octagon") return "octagon";
  if (family === "three-two-device") return "device";
  return "square";
}

function standardBoxDescription(
  family: Exclude<BoxFamily, "marked">,
  depth: string,
  t: (source: string, params?: Record<string, string>) => string,
) {
  return t("{{face}} × {{depth}}″ deep · {{shape}}", { face: boxFaceLabel(family), depth, shape: t(boxShapeLabel(family)) });
}

function addOnLabel(addOn: BoxAddOn) {
  if (addOn === "mud-ring") return "Mud ring / raised cover";
  if (addOn === "extension") return "Extension ring";
  return "No add-on";
}

export default function BoxFillScreen() {
  const styles = useStyles();
  const { t } = useI18n();

  const [boxFamily] = useSessionField(boxDraft, "boxFamily");
  const [commonFamily] = useSessionField(boxDraft, "commonFamily");
  const [depth, setDepth] = useSessionField(boxDraft, "depth");
  const [markedVolume, setMarkedVolume] = useSessionField(boxDraft, "markedVolume");
  // Retain the chosen panel for the duration of the sheet's closing animation.
  const [builder, setBuilder] = useState<{ visible: boolean; panel: NonNullable<BoxBuilderPicker> }>({ visible: false, panel: "size" });
  const boxBuilderPicker = builder.panel;
  function setBoxBuilderPicker(panel: BoxBuilderPicker) {
    setBuilder(current => panel === null ? { ...current, visible: false } : { panel, visible: true });
  }
  const [addOn] = useSessionField(boxDraft, "addOn");
  const [addOnVolume, setAddOnVolume] = useSessionField(boxDraft, "addOnVolume");
  const [wires, setWires] = useSessionField(boxDraft, "wires");
  const [resetUndo] = useSessionField(boxDraft, "resetUndo");
  const [deviceCount, setDeviceCount] = useSessionField(boxDraft, "deviceCount");
  const [deviceWireSize, setDeviceWireSize] = useSessionField(boxDraft, "deviceWireSize");
  const [hasInternalClamp, setHasInternalClamp] = useSessionField(boxDraft, "hasInternalClamp");
  const [picker, setPicker] = useState<Picker>(null);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showBoxHelp, setShowBoxHelp] = useState(false);
  const [scrollY, setScrollY] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [resultLayout, setResultLayout] = useState({ height: 0, y: 0 });
  const scrollRef = useRef<ScrollView>(null);

  const standardOptions = boxFamily === "marked" ? [] : STANDARD_BOXES[boxFamily];
  const selectedStandardBox = standardOptions.find((option) => option.depth === depth)
    ?? standardOptions[0];
  const stamped = boxFamily === "marked";
  const needsVolume = stamped || addOn !== "none";
  const { volume, error } = readBoxVolume(stamped ? markedVolume : addOnVolume);
  const volumeError = needsVolume ? error : null;
  const needsAddOnVolume = !stamped && addOn !== "none" && volume === null;
  const isReady = !needsVolume || volume !== null;
  const baseVolume = selectedStandardBox?.volume ?? 0;
  const extraVolume = !stamped && addOn !== "none" ? volume ?? 0 : 0;
  const availableVolume = stamped ? volume ?? 0 : baseVolume + extraVolume;
  const result = calculateBoxFill({ availableVolume, deviceCount, deviceWireSize, hasInternalClamp, wires });
  // A larger volume in a different family may be unsuitable for the device.
  const nextBox = isReady && !result.fits && boxFamily !== "marked"
    ? getNextStandardBox(result.requiredVolume, boxFamily) : null;
  const usedPercent = isReady ? (result.requiredVolume / availableVolume) * 100 : 0;
  const resultIsVisible = resultLayout.height > 0
    && resultLayout.y < scrollY + viewportHeight - 56
    && resultLayout.y + resultLayout.height > scrollY + 12;
  const amountShort = Math.max(0, result.requiredVolume - availableVolume);
  const liveResultText = !isReady
    ? volumeError ? t("CHECK VOLUME") : needsAddOnVolume ? t("ENTER ADD-ON VOLUME") : t("ENTER BOX VOLUME")
    : result.fits
      ? t("FITS • {{volume}} in³ remaining", { volume: formatBoxVolume(result.remainingVolume) })
      : t("TOO FULL • Need {{volume}} in³ more", { volume: formatBoxVolume(amountShort) });

  function resetCalculation(undo: boolean) {
    pulse();
    Keyboard.dismiss();
    setBoxBuilderPicker(null);
    setPicker(null);
    setShowBreakdown(false);
    setShowBoxHelp(false);
    if (undo) boxDraft.undoReset();
    else boxDraft.resetWithUndo();
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }

  function rowLabel(label: string, index: number) {
    return wires.length > 1 ? t("{{label}}, row {{row}}", { label, row: index + 1 }) : label;
  }

  function chooseFamily(nextFamily: BoxFamily) {
    pulse();
    Keyboard.dismiss();
    boxDraft.setValue(current => selectBoxFamily(current, nextFamily));
    setBoxBuilderPicker(null);
  }

  function chooseDepth(nextDepth: string) {
    pulse();
    setDepth(nextDepth);
    setBoxBuilderPicker(null);
  }

  function chooseShape(nextShape: BoxShape) {
    if (nextShape === "octagon") chooseFamily("four-octagon");
    else if (nextShape === "device") chooseFamily("three-two-device");
    else if (boxFamily !== "four-square" && boxFamily !== "four-eleven") chooseFamily("four-square");
    else setBoxBuilderPicker(null);
  }

  function chooseAddOn(nextAddOn: BoxAddOn) {
    pulse();
    boxDraft.setValue(current => selectBoxAddOn(current, nextAddOn));
    setBoxBuilderPicker(null);
  }

  function setQuantity(id: number, quantity: number) {
    setWires((current) => current.map((wire) =>
      wire.id === id
        ? { ...wire, quantity: Math.max(1, Math.min(999, quantity)) }
        : wire,
    ));
  }

  function addWire() {
    pulse();
    boxDraft.setValue(current => ({
      ...current,
      wires: [...current.wires, {
        id: current.nextRowId, quantity: 1, role: "insulated", size: current.wires.at(-1)?.size ?? "12",
      }],
      nextRowId: current.nextRowId + 1,
    }));
  }

  function removeWire(id: number) {
    pulse();
    setWires(current => current.length > 1 ? current.filter(wire => wire.id !== id) : current);
  }

  function selectWireSize(size: BoxWireSize) {
    pulse();
    if (picker?.kind === "device-size") {
      setDeviceWireSize(size);
    } else if (picker?.kind === "wire-size") {
      setWires((current) => current.map((wire) =>
        wire.id === picker.rowId ? { ...wire, size } : wire,
      ));
    }
    setPicker(null);
  }

  function selectRole(role: BoxWireRole) {
    if (picker?.kind !== "role") return;
    pulse();
    setWires((current) => current.map((wire) =>
      wire.id === picker.rowId ? { ...wire, role } : wire,
    ));
    setPicker(null);
  }

  function changeDeviceCount(change: number) {
    pulse();
    setDeviceCount((current) => Math.max(0, Math.min(20, current + change)));
  }

  const builderTitle = {
    size: t("Choose face size"), depth: t("Choose depth"),
    shape: t("Choose shape"), "add-on": t("Add anything?"),
  }[boxBuilderPicker];
  const pickerTitle = picker?.kind === "role" ? t("What kind of wire?") : t("Choose wire size");
  const boxTitle = boxFamily === "marked"
    ? t("Marked box")
    : standardBoxDescription(boxFamily, selectedStandardBox?.depth ?? depth, t);
  const boxSummary = boxFamily === "marked"
    ? t("Stamped volume")
    : `${boxTitle}${extraVolume > 0
      ? t(" + {{volume}} in³ add-on", { volume: formatBoxVolume(extraVolume) })
      : needsAddOnVolume
        ? t(" + add-on volume needed")
        : ""} • ${formatBoxVolume(availableVolume)} in³`;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <ScreenHeader>
        <BackButton accessibilityLabel={t("Return to toolbox home")}
          onPress={() => {
            pulse();
            returnHome();
          }} />
        <ScreenTitle>{t("Box Fill")}</ScreenTitle>
        <ResetDraftButton label={t("Reset box calculation")} onPress={() => resetCalculation(false)} />
      </ScreenHeader>

      <View style={styles.modeSwitchWrap}>
        <FillModeSwitch mode="box" />
      </View>

      <ScrollView
        style={styles.scroller}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
        onScroll={(event) => setScrollY(event.nativeEvent.contentOffset.y)}
        ref={scrollRef}
        scrollEventThrottle={32}
        showsVerticalScrollIndicator={false}
      >
        {resetUndo && (
          <View style={styles.resetBar}>
            <Text accessibilityLiveRegion="polite" style={styles.resetMessage}>{t("Calculation reset")}</Text>
            <Pressable accessibilityRole="button" onPress={() => resetCalculation(true)} style={styles.undoButton}>
              <Text style={styles.undoLabel}>{t("Undo reset")}</Text>
            </Pressable>
          </View>
        )}
        <View style={styles.introRow}>
          <View style={styles.stepCopy}>
            <Text accessibilityRole="header" style={styles.heroTitle}>{t("Choose the box")}</Text>
            <Text style={styles.sectionHint}>{t("Use the shape you see—or its stamped volume.")}</Text>
          </View>
          {boxFamily !== "marked" ? <BoxArt family={boxFamily} /> : null}
        </View>

        <View accessibilityLabel={t("HOW DO YOU WANT TO CHOOSE THE BOX?")} style={styles.boxModeRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: boxFamily !== "marked" }}
            aria-pressed={!stamped}
            onPress={() => chooseFamily(commonFamily)}
            style={({ pressed }) => [
              styles.boxModeChoice,
              boxFamily !== "marked" && styles.boxModeChoiceSelected,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[
              styles.boxModeText,
              boxFamily !== "marked" && styles.boxModeTextSelected,
            ]}>{t("Common box")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: boxFamily === "marked" }}
            aria-pressed={stamped}
            onPress={() => chooseFamily("marked")}
            style={({ pressed }) => [
              styles.boxModeChoice,
              boxFamily === "marked" && styles.boxModeChoiceSelected,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[
              styles.boxModeText,
              boxFamily === "marked" && styles.boxModeTextSelected,
            ]}>{t("Use stamped volume")}</Text>
          </Pressable>
        </View>

        {boxFamily === "marked" ? (
          <>
            <View style={styles.markedCard}>
              <View style={styles.markedCopy}>
                <Text style={styles.markedLabel}>{t("VOLUME STAMPED INSIDE BOX")}</Text>
                <TextInput
                  accessibilityLabel={t("Box volume in cubic inches")}
                  keyboardType="decimal-pad"
                  onChangeText={value => setMarkedVolume(normalizeVolumeInput(value) ?? value)}
                  accessibilityHint={volumeError ? t(volumeError) : t("Look inside for a number ending in in³.")}
                  autoCorrect={false}
                  onSubmitEditing={() => Keyboard.dismiss()}
                  placeholder="30.3"
                  placeholderTextColor={styles.markedPlaceholder.color}
                  returnKeyType="done"
                  style={styles.markedInput}
                  value={markedVolume}
                />
                <Text
                  accessibilityRole={volumeError ? "alert" : undefined}
                  accessibilityLiveRegion="polite"
                  style={[styles.markedUnit, volumeError && styles.invalidVolume]}
                >{volumeError ? t(volumeError) : t("Look inside for a number ending in in³.")}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => Keyboard.dismiss()}
                style={({ pressed }) => [styles.doneKeyboardButton, pressed && styles.pressed]}
              >
                <Text style={styles.doneKeyboardButtonText}>{t("Done")}</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <View accessibilityLabel={t("BUILD YOUR BOX")} style={styles.builderPanel}>
              <Pressable
                accessibilityLabel={t("Box size {{size}}", { size: boxFaceLabel(boxFamily) })}
                accessibilityRole="button"
                onPress={() => {
                  pulse();
                  setBoxBuilderPicker("size");
                }}
                style={({ pressed }) => [styles.builderControl, pressed && styles.pressed]}
              >
                <Text style={styles.builderLabel}>{t("SIZE")}</Text>
                <Text style={styles.builderValue}>{boxFaceLabel(boxFamily)}</Text>
                <AppIcon name="right" color={styles.chevron.color} size={18} />
              </Pressable>
              <Pressable
                accessibilityLabel={t("Box depth {{depth}} inches", { depth: selectedStandardBox?.depth ?? depth })}
                accessibilityRole="button"
                onPress={() => {
                  pulse();
                  setBoxBuilderPicker("depth");
                }}
                style={({ pressed }) => [styles.builderControl, pressed && styles.pressed]}
              >
                <Text style={styles.builderLabel}>{t("DEPTH")}</Text>
                <Text style={styles.builderValue}>{selectedStandardBox?.depth}″</Text>
                <AppIcon name="right" color={styles.chevron.color} size={18} />
              </Pressable>
              <Pressable
                accessibilityLabel={t("Box shape {{shape}}", { shape: t(boxShapeLabel(boxFamily)) })}
                accessibilityRole="button"
                onPress={() => {
                  pulse();
                  setBoxBuilderPicker("shape");
                }}
                style={({ pressed }) => [styles.builderControl, pressed && styles.pressed]}
              >
                <Text style={styles.builderLabel}>{t("SHAPE")}</Text>
                <Text style={styles.builderValue}>{t(boxShapeLabel(boxFamily))}</Text>
                <AppIcon name="right" color={styles.chevron.color} size={18} />
              </Pressable>

              <Pressable
                accessibilityLabel={t("Box add-on {{addon}}", { addon: t(addOnLabel(addOn)) })}
                accessibilityRole="button"
                onPress={() => {
                  pulse();
                  setBoxBuilderPicker("add-on");
                }}
                style={({ pressed }) => [styles.builderControl, pressed && styles.pressed]}
              >
                <Text style={styles.builderLabel}>{t("ADD-ON")}</Text>
                <Text style={styles.builderValue}>{t(addOnLabel(addOn))}</Text>
                <AppIcon name="right" color={styles.chevron.color} size={18} />
              </Pressable>

              {addOn !== "none" ? (
                <View style={styles.markedCard}>
                  <View style={styles.markedCopy}>
                    <Text style={styles.markedLabel}>{t("VOLUME MARKED ON ADD-ON")}</Text>
                    <TextInput
                      accessibilityLabel={t("Add-on volume in cubic inches")}
                      keyboardType="decimal-pad"
                      onChangeText={value => setAddOnVolume(normalizeVolumeInput(value) ?? value)}
                      accessibilityHint={volumeError ? t(volumeError) : t("Use the capacity marked by the manufacturer.")}
                      autoCorrect={false}
                      onSubmitEditing={() => Keyboard.dismiss()}
                      placeholder="0.0"
                      placeholderTextColor={styles.markedPlaceholder.color}
                      returnKeyType="done"
                      style={styles.markedInput}
                      value={addOnVolume}
                    />
                    <Text
                      accessibilityRole={volumeError ? "alert" : undefined}
                      accessibilityLiveRegion="polite"
                      style={[styles.markedUnit, volumeError && styles.invalidVolume]}
                    >{volumeError ? t(volumeError) : t("Use the capacity marked by the manufacturer.")}</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => Keyboard.dismiss()}
                    style={({ pressed }) => [styles.doneKeyboardButton, pressed && styles.pressed]}
                  >
                    <Text style={styles.doneKeyboardButtonText}>{t("Done")}</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showBoxHelp }}
          aria-expanded={showBoxHelp}
          onPress={() => {
            pulse();
            setShowBoxHelp((current) => !current);
          }}
          style={({ pressed }) => [styles.boxHelpButton, pressed && styles.pressed]}
        >
          <Text style={styles.boxHelpButtonText}>{t("How do I identify this?")}</Text>
          <Text style={styles.chevron}>{showBoxHelp ? "⌃" : "⌄"}</Text>
        </Pressable>
        {showBoxHelp ? (
          <View style={styles.boxHelpCard}>
            <Text style={styles.boxHelpText}>
              {t("Match the face size, depth, and shape you see. “3″ × 2″” means a device or switch box—not a 3″ square box. For plastic, masonry, gangable, or unusual boxes, use the cubic-inch capacity stamped by the manufacturer.")}</Text>
          </View>
        ) : null}

        <View style={styles.divider} />

        <View style={styles.introRow}>
          <View style={styles.stepCopy}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>{t("Add wires")}</Text>
            <Text style={styles.sectionHint}>{t("Count every wire entering or leaving the box.")}</Text>
          </View>
        </View>

        <View style={styles.wireList}>
          {wires.map((wire, index) => (
            <View key={wire.id} style={styles.wireCard}>
              <View style={styles.wireTopRow}>
                <FillQuantityControl
                  accessibilityLabel={rowLabel(t("{{size}} wire quantity", { size: displayWireSize(wire.size) }), index)}
                  onChange={(quantity) => setQuantity(wire.id, quantity)}
                  value={wire.quantity}
                />

                <View style={[styles.wireActions, wires.length > 1 && styles.wireActionsWithRemove]}>
                  <Pressable
                    accessibilityLabel={rowLabel(t("Wire size {{size}}", { size: displayWireSize(wire.size) }), index)}
                    accessibilityRole="button"
                    onPress={() => {
                      pulse();
                      setPicker({ kind: "wire-size", rowId: wire.id });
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
                      accessibilityLabel={t("Remove wire row {{row}}, {{size}}", { row: index + 1, size: displayWireSize(wire.size) })}
                      accessibilityRole="button"
                      onPress={() => removeWire(wire.id)}
                      style={({ pressed }) => [styles.removeButton, pressed && styles.pressed]}
                    >
                      <AppIcon name="close" color={styles.removeButtonText.color} size={21} />
                    </Pressable>
                  ) : null}
                </View>
              </View>

              <Pressable
                accessibilityLabel={rowLabel(t("Count as {{role}}", { role: t(roleLabel(wire.role)) }), index)}
                accessibilityRole="button"
                onPress={() => {
                  pulse();
                  setPicker({ kind: "role", rowId: wire.id });
                }}
                style={({ pressed }) => [styles.roleButton, pressed && styles.pressed]}
              >
                <View style={styles.roleCopy}>
                  <Text style={styles.controlLabel}>{t("COUNT AS")}</Text>
                  <Text style={styles.roleValue}>{t(roleLabel(wire.role))}</Text>
                </View>
                <View style={[styles.roleBadge, wire.role === "ground" && styles.roleBadgeGround]}>
                  <Text style={styles.roleBadgeText}>{wire.role === "ground" ? t("GND") : t("WIRE")}</Text>
                </View>
                <AppIcon name="down" color={styles.chevron.color} size={18} />
              </Pressable>
            </View>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={addWire}
          style={({ pressed }) => [styles.addWireButton, pressed && styles.pressed]}
        >
          <Text style={styles.addWireIcon}>＋</Text>
          <Text style={styles.addWireText}>{t("Add another wire")}</Text>
        </Pressable>

        <View style={styles.divider} />

        <View style={styles.introRow}>
          <View style={styles.stepCopy}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>{t("Devices and clamps")}</Text>
            <Text style={styles.sectionHint}>{t("Tell us what is installed. The app calculates the space.")}</Text>
          </View>
        </View>

        <View style={styles.extraCard}>
          <View style={styles.extraRow}>
            <View style={styles.extraCopy}>
              <Text style={styles.extraTitle}>{t("Switches or receptacles")}</Text>
              <Text style={styles.extraHint}>{t("How many device straps are mounted?")}</Text>
            </View>
            <View style={styles.smallStepper}>
              <Pressable
                accessibilityLabel={t("Remove one device")}
                accessibilityRole="button"
                disabled={deviceCount === 0}
                onPress={() => changeDeviceCount(-1)}
                style={({ pressed }) => [styles.smallStepButton, !deviceCount && styles.disabledStep, pressed && styles.pressed]}
              ><Text style={styles.smallStepText}>−</Text></Pressable>
              <Text accessibilityLiveRegion="polite" style={styles.smallStepValue}>{deviceCount}</Text>
              <Pressable
                accessibilityLabel={t("Add one device")}
                accessibilityRole="button"
                disabled={deviceCount === 20}
                onPress={() => changeDeviceCount(1)}
                style={({ pressed }) => [styles.smallStepButton, deviceCount === 20 && styles.disabledStep, pressed && styles.pressed]}
              ><Text style={styles.smallStepText}>＋</Text></Pressable>
            </View>
          </View>

          {deviceCount === 20 && <Text accessibilityLiveRegion="polite" style={styles.deviceHelp}>{t("20 straps is the entry limit.")}</Text>}

          {deviceCount > 0 ? (
            <Pressable
              accessibilityLabel={t("Largest wire attached to devices {{size}}", { size: displayWireSize(deviceWireSize) })}
              accessibilityRole="button"
              onPress={() => {
                pulse();
                setPicker({ kind: "device-size" });
              }}
              style={({ pressed }) => [styles.deviceSizeRow, pressed && styles.pressed]}
            >
              <View style={styles.flexibleCopy}>
                <Text style={styles.controlLabel}>{t("LARGEST WIRE CONNECTED TO A DEVICE")}</Text>
                <Text style={styles.deviceSizeValue}>{displayWireSize(deviceWireSize)}</Text>
              </View>
              <AppIcon name="down" color={styles.chevron.color} size={18} />
            </Pressable>
          ) : null}

          {deviceCount > 0 ? (
            <Text style={styles.deviceHelp}>
              {t("Each strap uses two allowances at the selected size. Check mixed sizes and multi-gang devices separately.")}</Text>
          ) : null}

          <View style={styles.extraDivider} />

          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: hasInternalClamp }}
            aria-checked={hasInternalClamp}
            onPress={() => {
              pulse();
              setHasInternalClamp((current) => !current);
            }}
            style={({ pressed }) => [styles.extraRow, pressed && styles.pressed]}
          >
            <View style={styles.extraCopy}>
              <Text style={styles.extraTitle}>{t("Internal cable clamp")}</Text>
              <Text style={styles.extraHint}>{t("A clamp built into the box")}</Text>
            </View>
            <View style={[styles.toggle, hasInternalClamp && styles.toggleOn]}>
              <View style={[styles.toggleKnob, hasInternalClamp && styles.toggleKnobOn]} />
            </View>
          </Pressable>
          {hasInternalClamp && deviceCount > 0 && (
            <Text style={styles.deviceHelp}>{t("Based on the largest wire entered, including the device wire.")}</Text>
          )}
        </View>

        <View style={[
          styles.resultCard,
          isReady && !result.fits && styles.resultCardFail,
          !isReady && styles.resultCardWaiting,
        ]} onLayout={(event) => setResultLayout(event.nativeEvent.layout)}>
          <View style={styles.resultTopRow} accessibilityLiveRegion="polite">
            <View style={styles.resultCopy}>
              <Text style={styles.resultEyebrow}>{t("RESULT")}</Text>
              <Text style={[
                styles.resultStatus,
                isReady && !result.fits && styles.resultStatusFail,
                !isReady && styles.resultStatusWaiting,
              ]}>
                {!isReady
                  ? volumeError ? t("CHECK VOLUME") : needsAddOnVolume ? t("ENTER ADD-ON") : t("ENTER VOLUME")
                  : result.fits ? t("FITS") : t("TOO FULL")}
              </Text>
            </View>
            <View style={styles.fillBadge}>
              <Text style={styles.fillBadgeValue}>{formatBoxVolume(result.requiredVolume)}</Text>
              <Text style={styles.fillBadgeLabel}>{t("in³ NEEDED")}</Text>
            </View>
          </View>

          <View style={styles.meterTrack}>
            <View
              style={[
                styles.meterFill,
                isReady && !result.fits && styles.meterFillFail,
                { width: `${Math.min(100, usedPercent)}%` },
              ]}
            />
          </View>

          <View style={styles.resultDetails}>
            <View style={styles.detailBlock}>
              <Text style={styles.detailLabel}>{t("AVAILABLE")}</Text>
              <Text style={styles.detailValue}>{isReady ? `${formatBoxVolume(availableVolume)} in³` : "—"}</Text>
              <Text style={styles.detailCaption}>{boxTitle}</Text>
            </View>
            <View style={styles.detailRule} />
            <View style={styles.detailBlock}>
              <Text style={styles.detailLabel}>{isReady && result.fits ? t("SPACE LEFT") : t("NEXT STEP")}</Text>
              <Text style={styles.detailValue}>
                {!isReady
                  ? volumeError ? t("Check the entry") : needsAddOnVolume ? t("Enter add-on") : t("Enter stamp")
                  : result.fits
                    ? `${formatBoxVolume(result.remainingVolume)} in³`
                    : nextBox
                      ? t("{{volume}} in³ box", { volume: nextBox.volume.toFixed(1) })
                      : t("Need {{volume}} in³", { volume: formatBoxVolume(result.requiredVolume) })}
              </Text>
              <Text style={styles.detailCaption}>
                {!isReady
                  ? needsAddOnVolume ? t("Use its marked volume") : t("Look inside the box")
                  : result.fits
                    ? t("Remaining capacity")
                    : nextBox
                      ? standardBoxDescription(nextBox.family, nextBox.depth, t)
                      : t("Choose a larger box")}
              </Text>
            </View>
          </View>

          {isReady && !result.fits && (
            <Text style={styles.shortfall}>{t("{{volume}} in³ short", { volume: formatBoxVolume(amountShort) })}</Text>
          )}

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              pulse();
              setShowBreakdown((current) => !current);
            }}
            accessibilityState={{ expanded: showBreakdown }}
            aria-expanded={showBreakdown}
            style={({ pressed }) => [styles.breakdownButton, pressed && styles.pressed]}
          >
            <Text style={styles.breakdownButtonText}>{showBreakdown ? t("Hide breakdown") : t("See what counts")}</Text>
            <Text style={styles.chevron}>{showBreakdown ? "⌃" : "⌄"}</Text>
          </Pressable>

          {showBreakdown ? (
            <View style={styles.breakdownList}>
              <BreakdownRow label={t("Insulated wires")} value={result.breakdown.insulated} />
              <BreakdownRow label={t("Equipment grounds")} value={result.breakdown.grounds} />
              <BreakdownRow label={t("Device straps")} value={result.breakdown.devices} />
              <BreakdownRow label={t("Internal clamp")} value={result.breakdown.clamps} />
            </View>
          ) : null}
        </View>

        <View style={styles.codeNote}>
          <Text style={styles.codeNoteTitle}>{t("FIELD REFERENCE")}</Text>
          <Text style={styles.codeNoteText}>{t("Check long loops, support fittings and any other unlisted items separately.")}</Text>
          <Text style={styles.codeNoteText}>
            {t("Solid and stranded conductors use the same volume allowance here. Verify the box’s manufacturer marking, local rules, project specifications, and job requirements before installation. Larger conductors and pull-box sizing require a different calculation.")}</Text>
        </View>
      </ScrollView>

      {!resultIsVisible ? <Pressable
        accessibilityHint={t("Jumps to the full box fill result")}
        accessibilityRole="button"
        onPress={() => {
          pulse();
          Keyboard.dismiss();
          scrollRef.current?.scrollTo({ y: Math.max(0, resultLayout.y - 12), animated: true });
        }}
        style={({ pressed }) => [
          styles.liveResult,
          isReady && !result.fits && styles.liveResultFail,
          !isReady && styles.liveResultWaiting,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.liveResultCopy}>
          <Text style={styles.liveResultStatus}>{liveResultText}</Text>
          <Text numberOfLines={2} style={styles.liveResultBox}>{boxSummary}</Text>
        </View>
        <Text style={styles.liveResultArrow}>{resultLayout.y < scrollY ? t("View details ↑") : t("View details ↓")}</Text>
      </Pressable> : null}

      <Modal
        accessibilityLabel={builderTitle}
        animationType="slide"
        onRequestClose={() => setBoxBuilderPicker(null)}
        transparent
        visible={builder.visible}
      >
        <SafeAreaProvider>
          <SafeAreaView edges={["top", "bottom"]} style={styles.modalSafe}>
            <View aria-hidden style={styles.modalScrim} onStartShouldSetResponder={() => true} onResponderRelease={() => setBoxBuilderPicker(null)} />
            <View accessibilityViewIsModal style={styles.sheet}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <View style={styles.flexibleCopy}>
                  <Text style={styles.sheetEyebrow}>{t("BUILD YOUR BOX")}</Text>
                  <Text accessibilityRole="header" style={styles.sheetTitle}>{builderTitle}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setBoxBuilderPicker(null)}
                  style={styles.doneButton}
                ><Text style={styles.doneButtonText}>{t("Done")}</Text></Pressable>
              </View>

              <ScrollView contentContainerStyle={styles.builderOptions}>
                {boxBuilderPicker === "size" ? (
                  <>
                    {(boxShape(boxFamily) === "square"
                      ? [
                          { family: "four-square" as const, hint: "Most common", label: "4″" },
                          { family: "four-eleven" as const, hint: "More capacity", label: "4-11/16″" },
                        ]
                      : boxShape(boxFamily) === "octagon"
                        ? [{ family: "four-octagon" as const, hint: "Common octagon", label: "4″" }]
                        : [{ family: "three-two-device" as const, hint: "Switch or device box", label: "3″ × 2″" }]
                    ).map((option) => (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: boxFamily === option.family }}
                        aria-pressed={boxFamily === option.family}
                        key={option.family}
                        onPress={() => chooseFamily(option.family)}
                        style={({ pressed }) => [
                          styles.builderOption,
                          boxFamily === option.family && styles.builderOptionSelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.builderOptionCopy}>
                          <Text style={styles.builderOptionTitle}>{t(option.label)}</Text>
                          <Text style={styles.builderOptionHint}>{t(option.hint)}</Text>
                        </View>
                        {boxFamily === option.family ? <Text style={styles.builderOptionCheck}>✓</Text> : null}
                      </Pressable>
                    ))}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => chooseFamily("marked")}
                      style={({ pressed }) => [styles.builderOption, pressed && styles.pressed]}
                    >
                      <View style={styles.builderOptionCopy}>
                        <Text style={styles.builderOptionTitle}>{t("Other box")}</Text>
                        <Text style={styles.builderOptionHint}>{t("Use its stamped cubic-inch capacity")}</Text>
                      </View>
                      <Text style={styles.chevron}>→</Text>
                    </Pressable>
                  </>
                ) : boxBuilderPicker === "depth" ? (
                  standardOptions.map((option) => (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: depth === option.depth }}
                      aria-pressed={depth === option.depth}
                      key={option.depth}
                      onPress={() => chooseDepth(option.depth)}
                      style={({ pressed }) => [
                        styles.builderOption,
                        depth === option.depth && styles.builderOptionSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.builderOptionCopy}>
                        <Text style={styles.builderOptionTitle}>{t("{{depth}}″ deep", { depth: option.depth })}</Text>
                        <Text style={styles.builderOptionHint}>{t("{{volume}} in³ box capacity", { volume: option.volume.toFixed(1) })}</Text>
                      </View>
                      {depth === option.depth ? <Text style={styles.builderOptionCheck}>✓</Text> : null}
                    </Pressable>
                  ))
                ) : boxBuilderPicker === "shape" ? (
                  ([
                    { hint: "4″ or 4-11/16″", label: "Square", shape: "square" },
                    { hint: "4″ fixture or junction box", label: "Octagon", shape: "octagon" },
                    { hint: "3″ × 2″ switch box", label: "Device box", shape: "device" },
                  ] as { hint: string; label: string; shape: BoxShape }[]).map((option) => (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: boxShape(boxFamily) === option.shape }}
                      aria-pressed={boxShape(boxFamily) === option.shape}
                      key={option.shape}
                      onPress={() => chooseShape(option.shape)}
                      style={({ pressed }) => [
                        styles.builderOption,
                        boxShape(boxFamily) === option.shape && styles.builderOptionSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.builderOptionCopy}>
                        <Text style={styles.builderOptionTitle}>{t(option.label)}</Text>
                        <Text style={styles.builderOptionHint}>{t(option.hint)}</Text>
                      </View>
                      {boxShape(boxFamily) === option.shape ? <Text style={styles.builderOptionCheck}>✓</Text> : null}
                    </Pressable>
                  ))
                ) : (
                  (["none", "mud-ring", "extension"] as BoxAddOn[]).map((option) => (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: addOn === option }}
                      aria-pressed={addOn === option}
                      key={option}
                      onPress={() => chooseAddOn(option)}
                      style={({ pressed }) => [
                        styles.builderOption,
                        addOn === option && styles.builderOptionSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.builderOptionCopy}>
                        <Text style={styles.builderOptionTitle}>{t(addOnLabel(option))}</Text>
                        <Text style={styles.builderOptionHint}>
                          {option === "none" ? t("Box only") : t("Enter the volume marked on the add-on")}
                        </Text>
                      </View>
                      {addOn === option ? <Text style={styles.builderOptionCheck}>✓</Text> : null}
                    </Pressable>
                  ))
                )}
              </ScrollView>
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      <Modal
        accessibilityLabel={pickerTitle}
        animationType="slide"
        onRequestClose={() => setPicker(null)}
        transparent
        visible={picker !== null}
      >
        <SafeAreaProvider>
          <SafeAreaView edges={["top", "bottom"]} style={styles.modalSafe}>
            <View aria-hidden style={styles.modalScrim} onStartShouldSetResponder={() => true} onResponderRelease={() => setPicker(null)} />
            <View accessibilityViewIsModal style={styles.sheet}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <View style={styles.flexibleCopy}>
                  <Text style={styles.sheetEyebrow}>{t("BOX FILL INPUT")}</Text>
                  <Text accessibilityRole="header" style={styles.sheetTitle}>{pickerTitle}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPicker(null)}
                  style={styles.doneButton}
                ><Text style={styles.doneButtonText}>{t("Done")}</Text></Pressable>
              </View>

              <ScrollView>
                {picker?.kind === "role" ? (
                  <View style={styles.roleOptions}>
                    {(["insulated", "ground"] as BoxWireRole[]).map((role) => {
                      const selected = wires.find(({ id }) => id === picker.rowId)?.role === role;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          aria-pressed={selected}
                          key={role}
                          onPress={() => selectRole(role)}
                          style={({ pressed }) => [
                            styles.roleOption,
                            selected && styles.roleOptionSelected,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View style={[styles.roleOptionIcon, role === "ground" && styles.roleOptionIconGround]}>
                            <Text style={styles.roleOptionIconText}>{role === "ground" ? "G" : "W"}</Text>
                          </View>
                          <View style={styles.roleOptionCopy}>
                            <Text style={styles.roleOptionTitle}>{t(roleLabel(role))}</Text>
                            <Text style={styles.roleOptionHint}>
                              {role === "ground"
                                ? t("Bare or insulated equipment grounding conductor")
                                : t("Hot, neutral, traveler, or other insulated conductor")}
                            </Text>
                          </View>
                          {selected ? <Text style={styles.roleOptionCheck}>✓</Text> : null}
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.wireSizeGrid}>
                    {BOX_WIRE_SIZES.map((size) => {
                      const selected = picker?.kind === "device-size"
                        ? deviceWireSize === size
                        : wires.find(({ id }) => id === picker?.rowId)?.size === size;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          aria-pressed={selected}
                          key={size}
                          onPress={() => selectWireSize(size)}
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
                  </View>
                )}
              </ScrollView>
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </SafeAreaView>
  );
}

function BreakdownRow({ label, value }: { label: string; value: number }) {
  const styles = useStyles();

  return (
    <View style={styles.breakdownRow}>
      <Text style={styles.breakdownLabel}>{label}</Text>
      <Text style={styles.breakdownValue}>{formatBoxVolume(value)} in³</Text>
    </View>
  );
}
