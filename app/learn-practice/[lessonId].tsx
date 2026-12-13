import { Redirect, useLocalSearchParams } from "expo-router";
import LearnPracticeScreen from "../../src/screens/learnPractice/LearnPracticeScreen";
import { LEARN_PRACTICE_LESSONS } from "../../src/utils/learnPractice/lessons";

export function generateStaticParams() {
  return LEARN_PRACTICE_LESSONS.map(({ id }) => ({ lessonId: id }));
}

export default function LessonRoute() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const lesson = LEARN_PRACTICE_LESSONS.find(({ id }) => id === lessonId);

  return lesson ? <LearnPracticeScreen lesson={lesson} /> : <Redirect href="/learn-practice" />;
}
