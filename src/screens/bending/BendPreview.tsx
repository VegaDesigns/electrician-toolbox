import { useMeasurementI18n } from "./measurementI18n";
import { BendSummary } from "./BendSummary";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import React, { useState } from "react";
import { Text, View } from "react-native";
import {
  inches,
  Precision,
  Result,
} from "../../utils/bending/bending";
import { bendPresentation, OtherBend } from "../../utils/bending/presentation";
import { PreviewControls, GuideNavigation } from "./PreviewControls";
import { BendDiagram } from "./BendDiagram";
import { usePreviewStyles as useStyles } from "./previewStyles";

export function BendPreview({
  bend,
  result,
  precision,
  finished: finishedView,
  onFinishedChange,
  copied,
  onCopy,
  onGuideOpen,
  onHelp,
}: {
  bend: OtherBend;
  result: Result;
  precision: Precision;
  finished: boolean;
  onFinishedChange: (value: boolean) => void;
  copied: boolean;
  onCopy: () => void;
  onGuideOpen: (buttonY: number) => void;
  onHelp: () => void;
}) {
  const { t } = useMeasurementI18n();
  const styles = useStyles();

  const [guided, setGuided] = useState(false);
  const [step, setStep] = useState(0);
  const content = bendPresentation(bend, result, precision);
  const current = content.steps[step];
  const finished = guided ? current.finished : finishedView;
  const instruction = guided
    ? current.instruction
    : finished
      ? content.finished
      : content.marking;
  return (
    <View>
      <BendSummary title={t(content.summaryLabel)}
        compactTitle={!result.relative && result.tape.marks.length === 2 ? t("Spacing") : undefined}
        value={content.value}
        copied={copied} onCopy={onCopy} />
      {!result.relative && (bend === "saddle3" || bend === "saddle4") && (
        <View style={styles.markList}>
          <Text style={styles.legend}>{t("MARKS FROM TIP")}</Text>
          <View style={styles.markRows}>
            {content.positions.map((position, i) => (
              <View key={i} style={styles.markPosition}>
                <Text style={styles.legend}>
                  {t(bend === "saddle3"
                    ? `${i + 1} · ${["Near return", "Center", "Far return"][i]}`
                    : `Mark ${i + 1}`)}
                </Text>
                <Text style={styles.markMeasurement}>{position}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
      <PreviewControls onGuideOpen={onGuideOpen} guided={guided} finished={finished} steps={content.steps.map(s => s.label)} step={step}
        onView={onFinishedChange} onGuide={() => {
          setGuided(!guided); setStep(0); onFinishedChange(false);
        }} onStep={setStep} />
      <View style={styles.stage}>
        <BendDiagram
          bend={bend}
          result={result}
          precision={precision}
          finished={finished}
          focusMarks={guided ? current.marks : undefined}
          formed={guided ? current.formed : undefined}
          flip={guided && current.flip}
          guideLabel={guided ? current.label : undefined}
        />
      </View>
      <View style={styles.caption}>
        <Text style={styles.captionText}>{t(instruction)}</Text>
      </View>
      {guided && <GuideNavigation step={step} count={content.steps.length} onStep={setStep} />}
      {bend === "rolling" && (
        <Text
          style={[styles.hint, { paddingBottom: 10 }]}
        >{t(`True offset ${inches(Math.hypot(result.height, result.roll), precision)} · Roll ${result.rollAngle?.toFixed(1)}° from vertical`)}</Text>
      )}
      <View style={styles.footer}>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("Bender help and references")}
          onPress={onHelp}
          style={({ pressed }) => [
            styles.textButton,
            { opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={styles.helpText}>{t("Help")}</Text>
        </Pressable>
      </View>
      <Text style={styles.hint}>{t(content.notice)}</Text>
      <Text style={styles.hint}>{t("Drawing not to scale · Full measurements in Help")}</Text>
    </View>
  );
}
