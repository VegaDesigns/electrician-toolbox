import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Linking, Platform, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BackButton } from "../../components/BackButton";
import { AppIcon } from "../../components/AppIcon";
import { FeedbackPressable } from "../../components/FeedbackPressable";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { useI18n } from "../../i18n";
import { defineStyles, Fonts, FontSize, Layout, Radius, Space, useAppTheme } from "../../theme";
import { getSimpleCircuitState, SIMPLE_CIRCUIT_BONUS, SIMPLE_CIRCUIT_LESSON, SIMPLE_CIRCUIT_STEPS } from "../../utils/learnPractice/simpleCircuit";
import { SimpleCircuitDiagram } from "./SimpleCircuitDiagram";

export default function SimpleCircuitScreen() {
  const { language } = useI18n();
  const { theme: { colors } } = useAppTheme();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const scroll = useRef<ScrollView>(null);
  const heading = useRef<View>(null);
  const feedback = useRef<View>(null);
  const previousStep = useRef<number | null>(null);
  const [index, setIndex] = useState(0);
  const [selections, setSelections] = useState<Record<string, number>>({});
  const [expanded, setExpanded] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [sourceError, setSourceError] = useState(false);
  const es = language === "es";
  const pick = (en: string, spanish: string) => es ? spanish : en;
  const bonus = index === SIMPLE_CIRCUIT_STEPS.length;
  const step = bonus ? SIMPLE_CIRCUIT_BONUS : SIMPLE_CIRCUIT_STEPS[index];
  const selection = selections[step.id];
  const attempted = selection !== undefined;
  const correct = attempted && selection === step.correct;
  const last = index >= SIMPLE_CIRCUIT_STEPS.length - 1;
  const state = getSimpleCircuitState(step, attempted, correct);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    // Correct choices become disabled. Move focus to the explanation, but
    // keep the title first when revisiting an already-completed step.
    if (previousStep.current !== index) heading.current?.focus();
    else if (correct) feedback.current?.focus();
    previousStep.current = index;
  }, [index, correct]);

  useEffect(() => {
    if (Platform.OS === "ios" && attempted) {
      AccessibilityInfo.announceForAccessibility((correct ? step.success : step.retry)[language]);
    }
  }, [attempted, correct, language, selection, step]);

  function move(next: number) {
    setExpanded(false);
    setSourcesOpen(false);
    setSourceError(false);
    setIndex(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  function restart() {
    setSelections({});
    move(0);
  }

  async function openSource(url: string) {
    setSourceError(false);
    try { await Linking.openURL(url); }
    catch { setSourceError(true); }
  }

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <ScreenHeader>
        <BackButton accessibilityLabel={pick("Back to Learn", "Volver a Aprender")} onPress={() => router.dismissTo("/learn-practice")} />
        <ScreenTitle>{pick("Learn", "Aprender")}</ScreenTitle>
      </ScreenHeader>
      <ScrollView ref={scroll} contentContainerStyle={[styles.content, height < 740 && styles.compactContent]}>
        <View style={styles.progress} aria-hidden>
          {SIMPLE_CIRCUIT_STEPS.map((item, n) => <View key={item.id} style={[styles.segment, (n < index || selections[item.id] === item.correct) && styles.segmentFilled]} />)}
        </View>
        <Text style={styles.eyebrow}>{SIMPLE_CIRCUIT_LESSON.title[language]}</Text>
        <View ref={heading} tabIndex={-1} accessibilityRole="header" accessibilityLabel={step.title[language]}>
          <Text style={styles.title}>{step.title[language]}</Text>
        </View>
        <Text style={styles.prompt}>{step.prompt[language]}</Text>
        <SimpleCircuitDiagram state={state} intro={index === 0} />
        {step.formula ? <Text style={styles.formula}>{step.formula}</Text> : null}
        <View style={styles.choices}>
          {step.choices.map((choice, choiceIndex) => (
            <FeedbackPressable
              key={choiceIndex}
              accessibilityRole="button"
              accessibilityLabel={correct && step.id === "complete-path" ? pick("Path complete", "Circuito completo") : choice[language]}
              aria-pressed={selection === choiceIndex}
              accessibilityState={{ disabled: correct, selected: selection === choiceIndex }}
              disabled={correct}
              onPress={() => setSelections(previous => previous[step.id] === step.correct
                ? previous : { ...previous, [step.id]: choiceIndex })}
              style={[styles.choice, step.id === "complete-path" && styles.primary, selection === choiceIndex && (correct ? styles.selected : styles.missed)]}
            >
              <Text style={[styles.choiceLabel, (step.id === "complete-path" || (correct && selection === choiceIndex)) && styles.primaryLabel]}>
                {correct && step.id === "complete-path" ? pick("Path complete", "Circuito completo") : choice[language]}
              </Text>
              {selection === choiceIndex && step.id !== "complete-path" ? (
                <Text style={[styles.choiceNote, correct ? styles.confirmedNote : styles.retryNote]}>
                  {correct ? pick("Correct", "Correcto") : pick("Your choice", "Tu respuesta")}
                </Text>
              ) : null}
            </FeedbackPressable>
          ))}
        </View>
        {attempted ? (
          <View ref={feedback} tabIndex={-1} accessibilityLiveRegion="polite" style={[styles.feedback, !correct && styles.feedbackRetry]}>
            <Text style={styles.feedbackTitle}>{pick(correct ? "That’s why." : "Take another look.", correct ? "Por eso funciona." : "Míralo otra vez.")}</Text>
            <Text style={styles.feedbackBody}>{(correct ? step.success : step.retry)[language]}</Text>
          </View>
        ) : null}
        <FeedbackPressable accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded} onPress={() => setExpanded(!expanded)} style={styles.disclosure}>
          <Text style={styles.disclosureLabel}>{pick("Explain more", "Explicar más")}</Text>
          <AppIcon name={expanded ? "down" : "right"} color={colors.primary} size={18} />
        </FeedbackPressable>
        {expanded ? <Text style={styles.detail}>{step.detail[language]}</Text> : null}
        {correct && index === SIMPLE_CIRCUIT_STEPS.length - 1 ? (
          <>
            <Text style={styles.detail}>{pick("You’ve reached the end of this walkthrough. Come back later and try it without hints.", "Llegaste al final de esta actividad. Vuelve más adelante e inténtalo sin pistas.")}</Text>
            <FeedbackPressable accessibilityRole="button" onPress={() => move(SIMPLE_CIRCUIT_STEPS.length)} style={styles.choice}>
              <Text style={styles.choiceLabel}>{pick("Bonus: where does the energy go?", "Extra: ¿adónde va la energía?")}</Text>
            </FeedbackPressable>
            <Text style={styles.detail}>{pick("Tomorrow, try a fresh circuit: 20 V across 25 Ω. Find the current and explain why an open switch changes it.", "Mañana prueba otro circuito: 20 V en 25 Ω. Calcula la corriente y explica por qué abrir el interruptor la cambia.")}</Text>
          </>
        ) : null}
        <FeedbackPressable accessibilityRole="button" accessibilityState={{ expanded: sourcesOpen }} aria-expanded={sourcesOpen}
          onPress={() => { setSourceError(false); setSourcesOpen(!sourcesOpen); }} style={styles.disclosure}>
          <Text style={styles.disclosureLabel}>{pick("Sources and lesson notes", "Fuentes y notas")}</Text>
          <AppIcon name={sourcesOpen ? "down" : "right"} color={colors.primary} size={18} />
        </FeedbackPressable>
        {sourcesOpen ? (
          <View style={styles.notes}>
            <Text style={styles.detail}>{pick("This model assumes a steady ideal DC source, zero wire and closed-switch resistance, and a constant resistor. Real lamps, motors and household AC need additional ideas. This is a diagram lesson, with no physical wiring or live measurements.", "Este modelo supone una fuente ideal de CC estable, resistencia cero en los conductores y el interruptor cerrado, y una resistencia constante. Las lámparas, los motores y la CA doméstica requieren otros conceptos. Esta lección usa esquemas, sin conexiones físicas ni mediciones con tensión.")}</Text>
            {[
              [pick("Current", "Corriente"), "https://openstax.org/books/college-physics-2e/pages/20-1-current"],
              [pick("Ohm’s Law", "Ley de Ohm"), "https://openstax.org/books/college-physics-2e/pages/20-2-ohms-law-resistance-and-simple-circuits"],
              [pick("Power and energy", "Potencia y energía"), "https://openstax.org/books/college-physics-2e/pages/20-4-electric-power-and-energy"],
            ].map(([label, url]) => (
              <FeedbackPressable key={url} accessibilityRole="link" onPress={() => { void openSource(url); }} style={styles.disclosure}>
                <Text style={styles.link}>OpenStax · {label} ↗</Text>
              </FeedbackPressable>
            ))}
            {sourceError && <Text accessibilityRole="alert" style={styles.detail}>
              {pick("Couldn’t open this source. The lesson still works offline.", "No se pudo abrir la fuente. La lección sigue disponible sin conexión.")}
            </Text>}
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <FeedbackPressable accessibilityRole="button" accessibilityState={{ disabled: index === 0 }} disabled={index === 0} onPress={() => move(index - 1)} style={[styles.nav, index === 0 && styles.disabled]}>
          <Text style={styles.navLabel}>{pick("Back", "Atrás")}</Text>
        </FeedbackPressable>
        <Text style={styles.count}>{bonus ? pick("Bonus", "Extra") : `${index + 1} ${pick("of", "de")} ${SIMPLE_CIRCUIT_STEPS.length}`}</Text>
        <FeedbackPressable accessibilityRole="button" accessibilityState={{ disabled: !correct }} disabled={!correct} onPress={last ? restart : () => move(index + 1)} style={[styles.nav, styles.primary, !correct && styles.disabled]}>
          <Text style={styles.primaryLabel}>{pick(last ? "Try again" : "Next", last ? "Repetir" : "Siguiente")}</Text>
        </FeedbackPressable>
      </View>
    </SafeAreaView>
  );
}

const useStyles = defineStyles(({ colors }) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { alignSelf: "center", width: "100%", maxWidth: Layout.contentWidth, paddingHorizontal: Space.md, paddingTop: Space.xs, paddingBottom: Space.lg, gap: Space.sm },
  compactContent: { gap: Space.xs, paddingTop: Space.xxs },
  progress: { flexDirection: "row", gap: Space.xxs, paddingBottom: Space.xs },
  segment: { height: 5, flex: 1, borderRadius: Radius.round, backgroundColor: colors.border },
  segmentFilled: { backgroundColor: colors.primary },
  eyebrow: { color: colors.textMuted, fontSize: FontSize.label, lineHeight: 19, fontWeight: "500" },
  title: { color: colors.text, fontFamily: Fonts.heading, fontSize: FontSize.heading, letterSpacing: -1, lineHeight: 34, fontWeight: "700" },
  prompt: { color: colors.text, fontSize: FontSize.subtitle, lineHeight: 25, letterSpacing: -0.35 },
  choices: { gap: Space.xs },
  choice: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: Radius.card, minHeight: 54, paddingHorizontal: Space.md, paddingVertical: Space.sm, justifyContent: "center" },
  choiceLabel: { color: colors.text, fontSize: FontSize.body, lineHeight: 23, fontWeight: "600" },
  choiceNote: { fontSize: FontSize.label, fontWeight: "600", marginTop: Space.xxs },
  confirmedNote: { color: colors.inverseText },
  retryNote: { color: colors.error },
  primary: { backgroundColor: colors.action, borderColor: colors.action },
  primaryLabel: { color: colors.inverseText, fontSize: FontSize.body, lineHeight: 22, fontWeight: "600" },
  selected: { backgroundColor: colors.action, borderColor: colors.action },
  missed: { backgroundColor: colors.errorSoft, borderColor: colors.error },
  feedback: { backgroundColor: colors.successSoft, borderColor: colors.success, borderWidth: 1, borderRadius: Radius.card, padding: Space.md, gap: Space.xxs },
  feedbackRetry: { borderColor: colors.error, backgroundColor: colors.errorSoft },
  feedbackTitle: { color: colors.text, fontSize: FontSize.subtitle, fontWeight: "600", letterSpacing: -0.5 },
  feedbackBody: { color: colors.text, fontSize: FontSize.body, lineHeight: 23 },
  disclosure: { flexDirection: "row", alignItems: "center", gap: Space.xs, minHeight: Layout.touchTarget, justifyContent: "space-between", borderBottomColor: colors.border, borderBottomWidth: 1, paddingVertical: Space.xs },
  disclosureLabel: { color: colors.text, fontSize: FontSize.body, lineHeight: 22, flexShrink: 1, letterSpacing: -0.3 },
  detail: { color: colors.textMuted, fontSize: FontSize.label, lineHeight: 22 },
  formula: { color: colors.primary, fontSize: FontSize.subtitle, fontWeight: "600" },
  notes: { gap: Space.xs },
  link: { color: colors.primary, fontSize: FontSize.label, textDecorationLine: "underline" },
  footer: { alignItems: "center", alignSelf: "center", width: "100%", maxWidth: Layout.contentWidth, paddingHorizontal: Space.md, paddingVertical: Space.sm, flexDirection: "row", justifyContent: "space-between", gap: Space.xs, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  nav: { minHeight: Layout.touchTarget, minWidth: 72, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: Radius.control, paddingHorizontal: Space.sm, paddingVertical: Space.xs, justifyContent: "center", alignItems: "center", flexShrink: 1 },
  navLabel: { color: colors.text, fontSize: FontSize.body, fontWeight: "600" },
  count: { color: colors.textMuted, fontSize: FontSize.label, fontVariant: ["tabular-nums"], flexShrink: 0 },
  disabled: { opacity: 0.4 },
}));
