import type { QuizAttempt } from "./dailyQuiz";
import type { QuizQuestion } from "./questions";

const PAGE_SIZE = 4;

/** Storage is append-only. Use insertion order even if the device clock moved backwards. */
export function quizHistoryPage(
  attempts: readonly QuizAttempt[],
  page: number,
  lessonId?: string,
  excludeId?: string,
) {
  const rows = attempts.filter(attempt =>
    (!lessonId || attempt.lessonId === lessonId) && attempt.id !== excludeId
  ).reverse();
  const pages = Math.ceil(rows.length / PAGE_SIZE);
  const index = Math.max(0, Math.min(page, pages - 1));
  return {
    total: rows.length,
    firstNumber: rows.length - index * PAGE_SIZE,
    featured: rows.find(attempt => !attempt.completed) ?? rows[0],
    entries: rows.slice(index * PAGE_SIZE, (index + 1) * PAGE_SIZE),
    index,
    pages,
  };
}

/** Both session review and the score preview must use the saved question order. */
export function savedQuestions(attempt: QuizAttempt, questions: readonly QuizQuestion[]): readonly QuizQuestion[] | null {
  const byId = new Map(questions.map(question => [question.id, question]));
  const result: QuizQuestion[] = [];
  for (const [index, id] of attempt.questionIds.entries()) {
    const question = byId.get(id);
    if (!question || question.options.length !== attempt.optionCounts[index]) return null;
    result.push(question);
  }
  if (attempt.answers.length > result.length || attempt.answers.some((answer, index) =>
    !Number.isInteger(answer) || answer < 0 || answer >= result[index].options.length)) return null;
  if (attempt.selection !== null && (!result[attempt.answers.length] || !Number.isInteger(attempt.selection)
    || attempt.selection < 0 || attempt.selection >= result[attempt.answers.length].options.length)) return null;
  return result;
}
