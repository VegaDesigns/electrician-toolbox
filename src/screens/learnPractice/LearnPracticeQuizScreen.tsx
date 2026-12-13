import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useBetaAccess } from "../../beta";
import { BackButton } from "../../components/BackButton";
import { FeedbackPressable } from "../../components/FeedbackPressable";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { useI18n } from "../../i18n";
import { useAppTheme } from "../../theme";
import type { QuizAttempt } from "../../utils/learnPractice/dailyQuiz";
import { LEARN_PRACTICE_LESSONS, type LearnPracticeLesson } from "../../utils/learnPractice/lessons";
import type { QuizQuestion } from "../../utils/learnPractice/questions";
import { savedQuestions } from "../../utils/learnPractice/quizHistory";
import { BETA_PRACTICE_COPY } from "./betaPractice";
import { useDailyQuiz } from "./DailyQuizProvider";
import { QuizHistory } from "./QuizHistory";
import { useStyles } from "./styles";

type Props = { lesson: LearnPracticeLesson; questions: readonly QuizQuestion[]; requestedAttemptId?: string };
type SessionProps = Props & { attempt: QuizAttempt; isPro: boolean; onLeave(): void; onUpgrade(): void };

const DAILY_COPY = {
  en: {
    start: "Start today's quiz", startPro: "Start a new quiz", resume: "Resume quiz", review: "Review answers",
    rule: "Only a new quiz uses your daily allowance. Resume or review saved quizzes anytime.",
    proRule: "Start a new quiz or pick up where you left off.",
    today: "Today's Free set", count: "{{count}} questions · Saved as you go",
    used: "Daily quiz used", reset: "Continue or review your saved set, or start another after midnight. Lessons are always available.",
    loading: "Loading saved quizzes…", saving: "Saving…", error: "Your quiz could not be saved or loaded. Your saved records have not been cleared. Retry before continuing.",
    retry: "Retry saved quizzes", upgrade: "Explore Pro", back: "Choose a quiz", changed: "This saved set uses questions that have changed. It has been kept, but cannot be opened with the current question bank.",
    missing: "That saved quiz is unavailable. Your other saved sets are still here.", started: "Your set is saved. You can leave and resume it later.",
    newSet: "Choose another set",
  },
  es: {
    start: "Empezar el cuestionario de hoy", startPro: "Empezar otro cuestionario", resume: "Continuar cuestionario", review: "Revisar respuestas",
    rule: "Solo un cuestionario nuevo cuenta para el límite diario. Continúa o revisa los guardados cuando quieras.",
    proRule: "Empieza otro cuestionario o sigue donde te quedaste.",
    today: "Cuestionario gratis de hoy", count: "{{count}} preguntas · Se guarda tu avance",
    used: "Ya usaste el cuestionario diario", reset: "Continúa o revisa tu cuestionario guardado, o empieza otro después de medianoche. Las lecciones siempre están disponibles.",
    loading: "Cargando cuestionarios guardados…", saving: "Guardando…", error: "No se pudo guardar o cargar el cuestionario. No se han borrado tus registros guardados. Vuelve a intentarlo antes de continuar.",
    retry: "Volver a cargar cuestionarios", upgrade: "Conocer Pro", back: "Elegir un cuestionario", changed: "Las preguntas de este cuestionario guardado han cambiado. Se ha conservado, pero no se puede abrir con las preguntas actuales.",
    missing: "Ese cuestionario guardado no está disponible. Los demás siguen aquí.", started: "Tu cuestionario está guardado. Puedes salir y continuarlo después.",
    newSet: "Elegir otro cuestionario",
  },
} as const;

export default function LearnPracticeQuizScreen({ lesson, questions, requestedAttemptId }: Props) {
  const styles = useStyles();
  const { language, t } = useI18n();
  const beta = useBetaAccess();
  const daily = useDailyQuiz();
  const copy = DAILY_COPY[language];
  const [activeId, setActiveId] = useState<string | null>(requestedAttemptId ?? null);
  const starting = useRef(false);
  const attempt = daily.attempts.find(item => item.id === activeId && item.lessonId === lesson.id);
  const ordered = attempt ? savedQuestions(attempt, questions) : null;
  const today = daily.currentFreeAttempt;
  const limited = beta.ready && !beta.isPro && daily.freeDayUsed;

  function leaveSession() {
    // A saved-set link is pushed above the originating history list, including
    // its filters and current page. A cold deep link has no such list to pop.
    if (requestedAttemptId && router.canGoBack()) {
      router.back();
      return;
    }
    setActiveId(null);
    // Remove an incoming saved-set selector without starting or consuming another set.
    if (requestedAttemptId) router.setParams({ attemptId: undefined });
  }
  function upgrade() {
    beta.requirePro("practice", `/learn-practice/${lesson.id}/quiz`);
  }
  function openSaved(saved: QuizAttempt) {
    router.push({ pathname: "/learn-practice/[lessonId]/quiz", params: { lessonId: saved.lessonId, attemptId: saved.id } });
  }
  async function start() {
    if (!beta.ready || starting.current || daily.saving || !daily.canStart(beta.isPro)) return;
    starting.current = true;
    try {
      const result = await daily.begin({ lessonId: lesson.id, questionIds: questions.map(item => item.id),
        optionCounts: questions.map(item => item.options.length), isPro: beta.isPro, restart: true });
      if ((result.status === "started" || result.status === "resume") && result.attempt) setActiveId(result.attempt.id);
    } finally { starting.current = false; }
  }

  if (attempt && ordered) return <QuizSessionScreen key={attempt.id} lesson={lesson} questions={ordered} attempt={attempt} requestedAttemptId={requestedAttemptId}
    isPro={beta.isPro} onLeave={leaveSession} onUpgrade={upgrade} />;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <ScreenHeader>
        <BackButton accessibilityLabel={t("Back to lesson")}
          onPress={() => router.dismissTo({ pathname: "/learn-practice/[lessonId]", params: { lessonId: lesson.id } })} />
        <ScreenTitle>{BETA_PRACTICE_COPY[language].learn}</ScreenTitle>
      </ScreenHeader>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <Text style={styles.eyebrow}>{BETA_PRACTICE_COPY[language][beta.isPro ? "proQuizAccess" : "freeQuizAccess"]}</Text>
          <Text accessibilityRole="header" style={styles.lessonTitle}>{lesson.title[language]}</Text>
          <Text style={styles.body}>{t(copy.count, { count: questions.length })}</Text>
          {!limited ? <Text style={styles.body}>{beta.isPro ? copy.proRule : copy.rule}</Text> : null}
        </View>
        {!beta.ready || daily.loading || (!daily.ready && !daily.error) ? <Text style={styles.body}>{copy.loading}</Text> : null}
        {daily.error ? <QuizStorageNotice /> : null}
        {activeId && daily.ready ? (
          <View style={[styles.card, styles.review]}>
            <Text accessibilityRole="alert" style={styles.body}>{attempt ? copy.changed : copy.missing}</Text>
            <FeedbackPressable accessibilityRole="button" onPress={leaveSession} style={styles.secondaryAction}>
              <Text style={styles.secondaryLabel}>{copy.back}</Text>
            </FeedbackPressable>
          </View>
        ) : null}
        {!activeId && limited ? (
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>{copy.used}</Text>
            <Text style={styles.body}>{copy.reset}</Text>
            {today ? <>
              <Text style={styles.eyebrow}>{copy.today}</Text>
              <Text style={styles.cardTitle}>{LEARN_PRACTICE_LESSONS.find(item => item.id === today.lessonId)?.title[language] ?? today.lessonId}</Text>
              <FeedbackPressable accessibilityRole="button" disabled={daily.loading || daily.saving}
                onPress={() => openSaved(today)} style={styles.primaryButton}>
                <Text style={styles.primaryLabel}>{today.completed ? copy.review : copy.resume}</Text>
              </FeedbackPressable>
            </> : null}
            <FeedbackPressable accessibilityRole="button" onPress={upgrade} style={styles.secondaryAction}>
              <Text style={styles.secondaryLabel}>{copy.upgrade}</Text>
            </FeedbackPressable>
          </View>
        ) : null}
        {!activeId ? <QuizHistory lessonId={lesson.id} excludeId={limited ? today?.id : undefined} onOpen={openSaved} /> : null}
        {!activeId && beta.ready && daily.canStart(beta.isPro) ? (
          <FeedbackPressable accessibilityRole="button" disabled={daily.saving} accessibilityState={{ disabled: daily.saving }}
            onPress={() => { void start(); }} style={styles.primaryButton}>
            <Text style={styles.primaryLabel}>{daily.saving ? copy.saving : beta.isPro ? copy.startPro : copy.start}</Text>
          </FeedbackPressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function QuizStorageNotice() {
  const { language } = useI18n();
  const daily = useDailyQuiz();
  const styles = useStyles();
  const copy = DAILY_COPY[language];
  return <View style={[styles.card, styles.review]}>
    <Text accessibilityRole="alert" style={styles.body}>{copy.error}</Text>
    <FeedbackPressable accessibilityRole="button" disabled={daily.loading || daily.saving}
      onPress={() => { void daily.retry(); }} style={styles.secondaryAction}>
      <Text style={styles.secondaryLabel}>{daily.loading ? copy.loading : copy.retry}</Text>
    </FeedbackPressable>
  </View>;
}

function QuizSessionScreen({ lesson, questions, requestedAttemptId, attempt, isPro, onLeave, onUpgrade }: SessionProps) {
  const styles = useStyles();
  const { language, t } = useI18n();
  const daily = useDailyQuiz();
  const copy = BETA_PRACTICE_COPY[language];
  const dailyCopy = DAILY_COPY[language];
  const { reduceMotion } = useAppTheme();
  const scroll = useRef<ScrollView>(null);
  const stageHeading = useRef<View>(null);
  const busy = useRef(false);
  const [working, setWorking] = useState(false);
  const answers = attempt.answers;
  const selection = attempt.selection;
  const disabled = working || daily.saving || daily.loading || !!daily.error;
  const index = answers.length;
  const question = questions[index];
  const count = questions.length;
  const score = answers.reduce((sum, choice, i) => sum + Number(choice === questions[i].correct), 0);
  const progress = t("Question {{number}} of {{count}}", { number: index + 1, count });
  const result = t("{{score}} of {{count}} correct", { score, count });
  const feedback = selection === question?.correct ? t("Correct") : t("Review this one");
  const explanation = question?.explanation[language];
  const announcement = question
    ? selection === null
      ? `${progress}. ${question.prompt[language]}`
      : `${feedback}. ${t("Correct answer")}. ${question.options[question.correct][language]}. ${explanation}`
    : result;

  useEffect(() => {
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(announcement);
  }, [announcement]);

  useEffect(() => {
    if (Platform.OS === "web") stageHeading.current?.focus();
  }, [index]);

  async function persist(answersToSave: readonly number[], selectionToSave: number | null): Promise<boolean> {
    if (busy.current || disabled) return false;
    busy.current = true;
    setWorking(true);
    try { return await daily.saveProgress(attempt.id, { answers: answersToSave, selection: selectionToSave }); }
    finally { busy.current = false; setWorking(false); }
  }

  async function advance() {
    if (selection === null) return;
    if (await persist([...answers, selection], null)) scroll.current?.scrollTo({ y: 0, animated: false });
  }

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <ScreenHeader>
        <BackButton
          accessibilityLabel={requestedAttemptId ? (language === "es" ? "Volver al historial" : "Back to quiz history") : t("Back to lesson")}
          onPress={requestedAttemptId ? onLeave : () => router.dismissTo({ pathname: "/learn-practice/[lessonId]", params: { lessonId: lesson.id } })}
        />
        <ScreenTitle>{copy.learn}</ScreenTitle>
      </ScreenHeader>
      <ScrollView ref={scroll} contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <Text style={styles.accessLabel}>{isPro ? copy.proQuizAccess : copy.freeQuizAccess}</Text>
          <Text style={styles.accessLabel}>{dailyCopy.started}</Text>
        </View>
        {daily.error ? <QuizStorageNotice /> : null}
        {question ? (
          <>
            <View style={styles.intro}>
              <Text style={styles.cardTitle}>{lesson.title[language]}</Text>
              <Text style={styles.eyebrow}>{progress}</Text>
              <View style={styles.progress} aria-hidden>
                {questions.map(({ id }, i) => (
                  <View key={id} style={[styles.progressSegment, i <= index && styles.progressFilled]} />
                ))}
              </View>
            </View>
            <View ref={stageHeading} tabIndex={-1} accessibilityRole="header" accessibilityLabel={`${progress}. ${question.prompt[language]}`}>
              <Text style={styles.questionTitle}>{question.prompt[language]}</Text>
            </View>
            {question.options.map((option, optionIndex) => {
              const correct = selection !== null && optionIndex === question.correct;
              const missed = selection === optionIndex && !correct;
              return (
                <FeedbackPressable
                  key={optionIndex}
                  accessibilityRole="button"
                  accessibilityLabel={option[language]}
                  accessibilityState={{ disabled: selection !== null || disabled, selected: selection === optionIndex }}
                  disabled={selection !== null || disabled}
                  onPress={() => { if (selection === null) void persist(answers, optionIndex); }}
                  style={[styles.option, correct && styles.correct, missed && styles.review]}
                >
                  <View style={styles.letterBox} aria-hidden>
                    <Text style={styles.optionLetter}>{String.fromCharCode(65 + optionIndex)}</Text>
                  </View>
                  <View style={styles.optionCopy}>
                    <Text style={styles.optionLabel}>{option[language]}</Text>
                    {correct || missed ? (
                      <Text style={[styles.answerTag, correct ? styles.correctText : styles.reviewText]}>
                        {t(correct ? "Correct answer" : "Your choice")}
                      </Text>
                    ) : null}
                  </View>
                </FeedbackPressable>
              );
            })}
            <View
              accessibilityLiveRegion="polite"
              style={selection !== null && [styles.card, selection === question.correct ? styles.correct : styles.review]}
            >
              {selection !== null ? (
                <>
                  <Text accessibilityRole="header" style={[styles.cardTitle, selection === question.correct ? styles.correctText : styles.reviewText]}>
                    {feedback}
                  </Text>
                  <Text style={styles.feedbackBody}>{explanation}</Text>
                </>
              ) : null}
            </View>
            {selection !== null ? (
              <FeedbackPressable
                accessibilityRole="button"
                onLayout={() => scroll.current?.scrollToEnd({ animated: !reduceMotion })}
                disabled={disabled}
                accessibilityState={{ disabled }}
                onPress={() => { void advance(); }}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryLabel}>{working || daily.saving ? dailyCopy.saving : t(index + 1 === count ? "See results" : "Next question")}</Text>
              </FeedbackPressable>
            ) : null}
          </>
        ) : (
          <>
            <View style={styles.intro}>
              <Text style={styles.eyebrow}>{t("Session review")}</Text>
              <View ref={stageHeading} tabIndex={-1} accessibilityRole="header" accessibilityLiveRegion="polite">
                <Text style={styles.score}>{result}</Text>
              </View>
              <Text style={styles.body}>{lesson.title[language]}</Text>
            </View>
            <FeedbackPressable accessibilityRole="button" onPress={onLeave} style={styles.primaryButton}>
              <Text style={styles.primaryLabel}>{isPro ? dailyCopy.newSet : dailyCopy.back}</Text>
            </FeedbackPressable>
            {!isPro ? <View style={styles.card}>
              <Text style={styles.body}>{daily.canStart(false) ? dailyCopy.rule : dailyCopy.reset}</Text>
              <FeedbackPressable accessibilityRole="button" onPress={onUpgrade} style={styles.secondaryAction}>
                <Text style={styles.secondaryLabel}>{dailyCopy.upgrade}</Text>
              </FeedbackPressable>
            </View> : null}
            {questions.map((item, i) => {
              const correct = answers[i] === item.correct;
              return (
                <View key={item.id} style={styles.card}>
                  <Text style={correct ? styles.correctText : styles.reviewText}>
                    {i + 1} · {t(correct ? "Correct" : "Review this one")}
                  </Text>
                  <Text accessibilityRole="header" style={styles.cardTitle}>{item.prompt[language]}</Text>
                  {!correct ? (
                    <Text style={styles.body}>{t("Your choice")} · {item.options[answers[i]][language]}</Text>
                  ) : null}
                  <Text style={styles.optionLabel}>{t("Correct answer")} · {item.options[item.correct][language]}</Text>
                  <Text style={styles.body}>{item.explanation[language]}</Text>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
