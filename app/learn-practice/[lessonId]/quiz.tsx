import { Redirect, useLocalSearchParams } from "expo-router";
import LearnPracticeQuizScreen from "../../../src/screens/learnPractice/LearnPracticeQuizScreen";
import { LEARN_PRACTICE_LESSONS } from "../../../src/utils/learnPractice/lessons";
import { LEARN_PRACTICE_QUESTIONS } from "../../../src/utils/learnPractice/questions";

export function generateStaticParams() {
  return Object.keys(LEARN_PRACTICE_QUESTIONS).map(lessonId => ({ lessonId }));
}

export default function LessonQuizRoute() {
  const { lessonId, attemptId } = useLocalSearchParams<{ lessonId: string; attemptId?: string }>();
  const lesson = LEARN_PRACTICE_LESSONS.find(({ id }) => id === lessonId);
  const questions = LEARN_PRACTICE_QUESTIONS[lessonId];

  if (!lesson || !questions?.length) return <Redirect href="/learn-practice" />;
  return <LearnPracticeQuizScreen key={`${lesson.id}:${typeof attemptId === "string" ? attemptId : "landing"}`} lesson={lesson} questions={questions}
    requestedAttemptId={typeof attemptId === "string" ? attemptId : undefined} />;
}
