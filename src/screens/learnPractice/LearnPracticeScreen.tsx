import { router } from "expo-router";
import { ScrollView, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path, Text as SvgText } from "react-native-svg";
import { useBetaAccess } from "../../beta";
import { BackButton } from "../../components/BackButton";
import { AppIcon } from "../../components/AppIcon";
import { ToolArt } from "../../components/ToolArt";
import { FeedbackPressable } from "../../components/FeedbackPressable";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { useI18n } from "../../i18n";
import { useAppTheme } from "../../theme";
import { LEARN_PRACTICE_LESSONS, type LearnPracticeLesson } from "../../utils/learnPractice/lessons";
import { SIMPLE_CIRCUIT_LESSON } from "../../utils/learnPractice/simpleCircuit";
import { LEARN_PRACTICE_QUESTIONS } from "../../utils/learnPractice/questions";
import { returnHome } from "../../utils/navigation";
import { BETA_PRACTICE_COPY } from "./betaPractice";
import { QuizHistory } from "./QuizHistory";
import { useStyles } from "./styles";

export default function LearnPracticeScreen({ lesson }: { lesson?: LearnPracticeLesson }) {
  const { language, t } = useI18n();
  const { theme: { colors } } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const artworkSize = Math.min(216, Math.round(width * 0.47));
  const stackActions = fontScale > 1.25 || width < 315;
  const shortHero = width < 365 || fontScale > 1.1;
  const { restricted, isPro } = useBetaAccess();
  const styles = useStyles();
  const copy = BETA_PRACTICE_COPY[language];
  const questionCount = LEARN_PRACTICE_LESSONS.reduce((count, topic) => count + (LEARN_PRACTICE_QUESTIONS[topic.id]?.length ?? 0), 0);

  function startPractice(topic: LearnPracticeLesson) {
    router.push({ pathname: "/learn-practice/[lessonId]/quiz", params: { lessonId: topic.id } });
  }

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <ScreenHeader>
        <BackButton
          accessibilityLabel={t(lesson ? "Back to lessons" : "Return to toolbox home")}
          onPress={lesson ? () => router.dismissTo("/learn-practice") : returnHome}
        />
        <ScreenTitle>{copy.learn}</ScreenTitle>
      </ScreenHeader>

      {lesson ? (
        <View style={[styles.lessonActions, stackActions && styles.stacked]}>
          <View accessibilityState={{ selected: true }} style={styles.currentLessonAction}>
            <Text style={styles.primaryLabel}>{copy.readLesson}</Text>
          </View>
          <FeedbackPressable
            accessibilityRole="button"
            accessibilityLabel={`${copy.takeQuiz}: ${lesson.title[language]}`}
            accessibilityHint={copy.quizHint}
            onPress={() => startPractice(lesson)}
            style={styles.secondaryAction}
          >
            <Text style={styles.secondaryLabel}>{copy.takeQuiz}</Text>
          </FeedbackPressable>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.content}>
        {lesson ? (
          <>
            <View style={styles.intro}>
              <Text style={styles.eyebrow}>{t("LESSON")}</Text>
              {restricted && !isPro ? <Text style={styles.accessLabel}>{copy.freeLesson}</Text> : null}
              <Text accessibilityRole="header" style={styles.lessonTitle}>{lesson.title[language]}</Text>
              <Text style={styles.body}>{lesson.objective[language]}</Text>
            </View>
            {restricted ? <Text style={styles.accessLabel}>{isPro ? copy.proQuizAccess : copy.freeQuizAccess}</Text> : null}
            {lesson.sections.map(section => {
              const term = typeof section.term === "string" ? section.term : section.term?.[language];
              return (
                <View key={section.id} style={styles.lessonSection}>
                  {term ? <Text style={styles.eyebrow}>{term}</Text> : null}
                  <Text accessibilityRole="header" style={styles.cardTitle}>{section.name[language]}</Text>
                  <Text style={styles.body}>{section.body[language]}</Text>
                  {lesson.id === "bends" && section.id === "rise-and-run" ? <OffsetDiagram /> : null}
                </View>
              );
            })}
          </>
        ) : (
          <>
            {restricted ? <Text style={styles.accessLabel}>{isPro ? copy.proQuizAccess : copy.freeQuizAccess}</Text> : null}

            <QuizHistory onOpen={saved => router.push({
              pathname: "/learn-practice/[lessonId]/quiz",
              params: { lessonId: saved.lessonId, attemptId: saved.id },
            })} />

            <View style={styles.handsOnCard}>
              <View style={styles.heroTop}>
                <View style={styles.heroCopy}>
                  <Text style={styles.eyebrow}>{copy.handsOnLabel}</Text>
                  <Text accessibilityRole="header" style={[styles.lessonTitle, shortHero && styles.compactTitle]}>
                    {SIMPLE_CIRCUIT_LESSON.title[language]}
                  </Text>
                  {!shortHero && <Text style={styles.body}>{copy.handsOnBody}</Text>}
                </View>
                {!stackActions && <View style={styles.bulb} pointerEvents="none">
                  <ToolArt id="learn-practice" size={artworkSize} />
                </View>}
              </View>
              {shortHero && <Text style={styles.body}>{copy.handsOnBody}</Text>}
              {!isPro ? <Text style={styles.accessLabel}>{copy.freeLesson}</Text> : null}
              <FeedbackPressable
                accessibilityRole="button"
                accessibilityLabel={copy.handsOnButton}
                onPress={() => router.push("/learn-practice/simple-circuit")}
                style={[styles.primaryButton, styles.circuitAction]}
              >
                <Text style={styles.primaryLabel}>{copy.handsOnButton}</Text>
                <AppIcon name="right" size={20} color={colors.inverseText} />
              </FeedbackPressable>
            </View>

            <View style={styles.intro}>
              <Text accessibilityRole="header" style={styles.lessonTitle}>{copy.topicsHeading}</Text>
              <Text style={styles.body}>{t(copy.scope, { topics: LEARN_PRACTICE_LESSONS.length, questions: questionCount })}</Text>
            </View>
            {LEARN_PRACTICE_LESSONS.map((topic, index) => (
              <View key={topic.id} style={styles.topic}>
                <View style={styles.cardTop} aria-hidden>
                  <Text style={styles.eyebrow}>{String(index + 1).padStart(2, "0")}</Text>
                  <Text style={styles.accessLabel}>{t(copy.questions, { count: LEARN_PRACTICE_QUESTIONS[topic.id]?.length ?? 0 })}</Text>
                </View>
                {!isPro ? <Text style={styles.accessLabel}>{copy.freeLesson}</Text> : null}
                <Text accessibilityRole="header" style={styles.cardTitle}>{topic.title[language]}</Text>
                <Text style={styles.body}>{topic.objective[language]}</Text>
                <View style={[styles.topicActions, stackActions && styles.stacked]}>
                  <FeedbackPressable
                    accessibilityRole="button"
                    accessibilityLabel={`${copy.readLesson}: ${topic.title[language]}`}
                    onPress={() => router.push({ pathname: "/learn-practice/[lessonId]", params: { lessonId: topic.id } })}
                    style={styles.topicReadAction}
                  >
                    <Text style={styles.topicReadLabel}>{copy.readLesson}</Text>
                  </FeedbackPressable>
                  <FeedbackPressable
                    accessibilityRole="button"
                    accessibilityLabel={`${copy.takeQuiz}: ${topic.title[language]}`}
                    accessibilityHint={copy.quizHint}
                    onPress={() => startPractice(topic)}
                    style={styles.secondaryAction}
                  >
                    <Text style={styles.secondaryLabel}>{copy.takeQuiz}</Text>
                  </FeedbackPressable>
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function OffsetDiagram() {
  const { t } = useI18n();
  const styles = useStyles();
  const { theme: { colors } } = useAppTheme();
  const title = t("Offset side view");
  const run = t("Run · 7 in");
  const rise = t("Rise · 3 in");

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${title}. ${run}. ${rise}.`} style={styles.diagram}>
      <Svg width="100%" height={125} viewBox="0 0 300 130" aria-hidden>
        <Path d="M18 86 H68 L180 38 H273" fill="none" stroke={colors.text} strokeWidth={5} strokeLinejoin="round" />
        <Path
          d="M68 94 V109 M180 48 V109 M68 105 H180 M214 38 H230 M78 86 H230 M225 38 V86 M64 101 L72 109 M176 101 L184 109 M221 34 L229 42 M221 82 L229 90"
          fill="none"
          stroke={colors.primary}
          strokeWidth={1.5}
        />
        <SvgText x={124} y={124} fill={colors.text} fontSize={13} textAnchor="middle">{run}</SvgText>
        <SvgText x={232} y={67} fill={colors.text} fontSize={12}>{rise}</SvgText>
      </Svg>
      <Text style={styles.caption}>{title}</Text>
    </View>
  );
}

