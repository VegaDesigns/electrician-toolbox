import { useState } from "react";
import { Text, View } from "react-native";
import { AppIcon } from "../../components/AppIcon";
import { FeedbackPressable } from "../../components/FeedbackPressable";
import { useI18n } from "../../i18n";
import { defineStyles, FontSize, Layout, Radius, Space, useAppTheme } from "../../theme";
import type { QuizAttempt } from "../../utils/learnPractice/dailyQuiz";
import { LEARN_PRACTICE_LESSONS } from "../../utils/learnPractice/lessons";
import { LEARN_PRACTICE_QUESTIONS } from "../../utils/learnPractice/questions";
import { quizHistoryPage, savedQuestions } from "../../utils/learnPractice/quizHistory";
import { useDailyQuiz } from "./DailyQuizProvider";
import { useStyles } from "./styles";

const copy = {
  en: {
    title: "Quiz history", topic: "Saved quizzes", expand: "View all", collapse: "Show less",
    newer: "Newer", older: "Older", resume: "Resume quiz", review: "Review answers",
    unavailable: "Questions unavailable", hint: "Opening a saved quiz keeps your daily allowance.",
    loading: "Loading saved quizzes…", retry: "Retry saved quizzes",
    loadError: "Couldn’t load quiz history. Your saved quizzes have not been cleared.",
    saveError: "Couldn’t confirm your last save. Reload your saved progress and check your answer.",
  },
  es: {
    title: "Historial", topic: "Cuestionarios guardados", expand: "Ver todo", collapse: "Ver menos",
    newer: "Recientes", older: "Anteriores", resume: "Continuar cuestionario", review: "Revisar respuestas",
    unavailable: "Preguntas no disponibles", hint: "Continuar o revisar no usa tu cuestionario del día.",
    loading: "Cargando cuestionarios guardados…", retry: "Volver a cargar cuestionarios",
    loadError: "No se pudo cargar el historial. No se han borrado tus cuestionarios guardados.",
    saveError: "No se pudo confirmar el último guardado. Vuelve a cargar tu avance y revisa tu respuesta.",
  },
};

type Props = {
  lessonId?: string;
  excludeId?: string;
  onOpen: (saved: QuizAttempt) => void;
};

/** The hub and active sessions must both offer recovery without spending a new set. */
export function QuizStorageNotice() {
  const { language } = useI18n();
  const daily = useDailyQuiz();
  const styles = useStyles();
  const labels = copy[language];
  return <View style={[styles.card, styles.review]}>
    <Text accessibilityRole="alert" style={styles.body}>{daily.error === "save" ? labels.saveError : labels.loadError}</Text>
    <FeedbackPressable accessibilityRole="button" disabled={daily.loading || daily.saving}
      onPress={() => { void daily.retry(); }} style={styles.secondaryAction}>
      <Text style={styles.secondaryLabel}>{daily.loading ? labels.loading : labels.retry}</Text>
    </FeedbackPressable>
  </View>;
}

/** Selecting a row only opens its existing ID. No new reservation, upgrade or write. */
export function QuizHistory({ lessonId, excludeId, onOpen }: Props) {
  const daily = useDailyQuiz();
  const styles = useHistoryStyles();
  const { theme: { colors } } = useAppTheme();
  const { language, locale, t } = useI18n();
  const labels = copy[language];
  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(0);
  const history = quizHistoryPage(daily.attempts, page, lessonId, excludeId);
  if (daily.error) return lessonId ? null : <QuizStorageNotice />;
  if (!daily.ready || !history.featured) return null;
  const rows = expanded ? history.entries : [history.featured];
  const heading = lessonId ? labels.topic : labels.title;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>{heading}</Text>
        {history.total > 1 ? (
          <FeedbackPressable accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded}
            accessibilityLabel={`${heading}, ${expanded ? labels.collapse : labels.expand} (${history.total})`}
            onPress={() => { setPage(0); setExpanded(!expanded); }} style={styles.toggle}>
            <Text style={styles.link}>{expanded ? labels.collapse : `${labels.expand} (${history.total})`}</Text>
          </FeedbackPressable>
        ) : null}
      </View>
      {rows.map((attempt, index) => {
        const topic = LEARN_PRACTICE_LESSONS.find(item => item.id === attempt.lessonId);
        const ordered = topic ? savedQuestions(attempt, LEARN_PRACTICE_QUESTIONS[topic.id] ?? []) : null;
        const action = !ordered ? labels.unavailable : attempt.completed ? labels.review : labels.resume;
        const count = attempt.questionIds.length;
        const progress = !ordered ? "" : attempt.completed
          ? t("{{score}} of {{count}} correct", {
              score: attempt.answers.reduce((sum, answer, i) => sum + Number(answer === ordered[i].correct), 0), count,
            })
          : t("Question {{number}} of {{count}}", { number: attempt.answers.length + 1, count });
        const stamp = new Date(attempt.startedAt);
        const date = Number.isFinite(stamp.getTime()) ? stamp.toLocaleString(locale, {
          day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
        }) : attempt.dayKey;
        const label = expanded ? `#${history.firstNumber - index} · ${date}` : date;
        const disabled = !ordered || daily.loading || daily.saving;
        return (
          <FeedbackPressable key={attempt.id} accessibilityRole="button" disabled={disabled}
            accessibilityState={{ disabled }} accessibilityHint={ordered ? labels.hint : undefined}
            accessibilityLabel={[action, topic?.title[language], progress, label].filter(Boolean).join(", ")}
            onPress={() => onOpen(attempt)} style={styles.row}>
            <View style={styles.details}>
              {!lessonId && topic ? <Text style={styles.subject}>{topic.title[language]}</Text> : null}
              <Text style={styles.meta}>{label}</Text>
              {progress ? <Text style={styles.progress}>{progress}</Text> : null}
              <Text style={styles.link}>{action}</Text>
            </View>
            {ordered ? <AppIcon name="right" size={20} color={colors.primary} /> : null}
          </FeedbackPressable>
        );
      })}
      {expanded && history.pages > 1 ? (
        <View style={styles.pagination}>
          <FeedbackPressable accessibilityRole="button" disabled={history.index === 0}
            accessibilityState={{ disabled: history.index === 0 }}
            onPress={() => setPage(history.index - 1)} style={styles.pageButton}>
            <Text style={history.index === 0 ? styles.meta : styles.link}>{labels.newer}</Text>
          </FeedbackPressable>
          <Text accessibilityLiveRegion="polite" style={styles.meta}>{history.index + 1} / {history.pages}</Text>
          <FeedbackPressable accessibilityRole="button" disabled={history.index + 1 === history.pages}
            accessibilityState={{ disabled: history.index + 1 === history.pages }}
            onPress={() => setPage(history.index + 1)} style={styles.pageButton}>
            <Text style={history.index + 1 === history.pages ? styles.meta : styles.link}>{labels.older}</Text>
          </FeedbackPressable>
        </View>
      ) : null}
    </View>
  );
}

const useHistoryStyles = defineStyles(({ colors }) => ({
  card: { backgroundColor: colors.surface, borderRadius: Radius.large, borderWidth: 1, borderColor: colors.border },
  header: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: Space.md, minHeight: Layout.touchTarget, columnGap: Space.xs },
  title: { fontWeight: "600", fontSize: FontSize.subtitle, letterSpacing: -0.5, color: colors.text, paddingVertical: Space.xs },
  toggle: { minHeight: Layout.touchTarget, justifyContent: "center", maxWidth: "100%" },
  row: { flexDirection: "row", alignItems: "center", minHeight: Layout.touchTarget, gap: Space.sm,
    paddingHorizontal: Space.md, paddingVertical: Space.sm, borderTopWidth: 1, borderColor: colors.border },
  details: { flex: 1, gap: Space.xxs, minWidth: 0 },
  subject: { fontSize: FontSize.body, fontWeight: "600", color: colors.text, letterSpacing: -0.3 },
  meta: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
  progress: { fontSize: FontSize.label, color: colors.text, fontVariant: ["tabular-nums"] },
  link: { fontSize: 15, color: colors.primary, fontWeight: "600", letterSpacing: -0.25 },
  pagination: { flexDirection: "row", alignItems: "center", gap: Space.xs, borderTopWidth: 1, borderColor: colors.border },
  pageButton: { alignItems: "center", justifyContent: "center", minHeight: Layout.touchTarget,
    paddingVertical: Space.xs, flex: 1, minWidth: 0 },
}));
