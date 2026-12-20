export type QuizAccess = "free" | "pro";
export type QuizProgress = Readonly<{ answers: readonly number[]; selection: number | null }>;
export type QuizAttempt = Readonly<{
  id: string;
  lessonId: string;
  questionIds: readonly string[];
  optionCounts: readonly number[];
  dayKey: string;
  startedAt: number;
  access: QuizAccess;
  answers: readonly number[];
  selection: number | null;
  completed: boolean;
}>;
export type DailyQuizState = Readonly<{ version: 1; attempts: readonly QuizAttempt[] }>;
export type BeginQuizRequest = Readonly<{
  lessonId: string;
  questionIds: readonly string[];
  optionCounts?: readonly number[];
  isPro: boolean;
  restart?: boolean;
}>;
export const EMPTY_DAILY_QUIZ: DailyQuizState = Object.freeze({ version: 1, attempts: [] });

/** Device-local date, including DST; deliberately not a rolling 24-hour allowance. */
export function localQuizDay(date = new Date()): string {
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid quiz date");
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function millisecondsToNextQuizDay(date = new Date()): number {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  return Math.max(1, next.getTime() - date.getTime());
}
export function freeQuizForDay(state: DailyQuizState, dayKey: string): QuizAttempt | undefined {
  return state.attempts.find(attempt => attempt.access === "free" && attempt.dayKey === dayKey);
}
export function latestQuizForLesson(state: DailyQuizState, lessonId: string): QuizAttempt | undefined {
  return [...state.attempts].reverse().find(attempt => attempt.lessonId === lessonId);
}
export function matchingUnfinishedQuiz(state: DailyQuizState, request: BeginQuizRequest): QuizAttempt | undefined {
  return [...state.attempts].reverse().find(attempt => !attempt.completed && attempt.lessonId === request.lessonId
    && attempt.questionIds.length === request.questionIds.length
    && attempt.questionIds.every((id, index) => id === request.questionIds[index]
      && attempt.optionCounts[index] === (request.optionCounts?.[index] ?? 3)));
}
export function canStartDailyQuiz(state: DailyQuizState, dayKey: string, isPro: boolean): boolean {
  return isPro || !freeQuizForDay(state, dayKey);
}
export function makeQuizAttempt(state: DailyQuizState, request: BeginQuizRequest, now: Date): QuizAttempt {
  const optionCounts = request.optionCounts ?? request.questionIds.map(() => 3);
  const existing = new Set(state.attempts.map(attempt => attempt.id));
  let sequence = state.attempts.length;
  while (existing.has(`quiz-${now.getTime()}-${sequence}`)) sequence++;
  const attempt: QuizAttempt = {
    id: `quiz-${now.getTime()}-${sequence}`,
    lessonId: request.lessonId,
    questionIds: [...request.questionIds],
    optionCounts: [...optionCounts],
    dayKey: localQuizDay(now),
    startedAt: now.getTime(),
    access: request.isPro ? "pro" : "free",
    answers: [], selection: null, completed: false,
  };
  validateAttempt(attempt);
  return attempt;
}

/** Prior answers are immutable; selection can only become an answer in the next position. */
export function advanceQuizProgress(attempt: QuizAttempt, progress: QuizProgress): QuizAttempt {
  if (attempt.completed) {
    if (progress.selection !== null || progress.answers.length !== attempt.answers.length
      || !attempt.answers.every((answer, index) => answer === progress.answers[index])) throw new Error("Completed quiz cannot be changed");
    return attempt;
  }
  if (progress.answers.length < attempt.answers.length || progress.answers.length > attempt.answers.length + 1
    || !attempt.answers.every((answer, index) => answer === progress.answers[index])) throw new Error("Earlier quiz answers cannot be changed");
  if (progress.answers.length === attempt.answers.length && attempt.selection !== null && progress.selection !== attempt.selection) {
    throw new Error("Selected answer cannot be changed");
  }
  if (progress.answers.length === attempt.answers.length + 1) {
    if (attempt.selection === null || progress.answers[attempt.answers.length] !== attempt.selection || progress.selection !== null) {
      throw new Error("Select an answer before continuing");
    }
  }
  const next = { ...attempt, answers: [...progress.answers], selection: progress.selection, completed: progress.answers.length === attempt.questionIds.length };
  validateAttempt(next);
  return next;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function validDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function stringId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 200;
}
function validateAttempt(value: unknown): asserts value is QuizAttempt {
  if (!isRecord(value) || !stringId(value.id) || !stringId(value.lessonId) || !validDay(value.dayKey)
    || typeof value.startedAt !== "number" || !Number.isFinite(value.startedAt)
    || (value.access !== "free" && value.access !== "pro")
    || !Array.isArray(value.questionIds) || value.questionIds.length < 1 || value.questionIds.length > 1000
    || !value.questionIds.every(stringId) || new Set(value.questionIds).size !== value.questionIds.length
    || !Array.isArray(value.optionCounts) || value.optionCounts.length !== value.questionIds.length
    || !value.optionCounts.every(count => Number.isInteger(count) && count >= 2 && count <= 20)
    || !Array.isArray(value.answers) || value.answers.length > value.questionIds.length
    || typeof value.completed !== "boolean" || value.completed !== (value.answers.length === value.questionIds.length)) throw new Error("Unreadable quiz attempt");
  const counts = value.optionCounts as number[];
  if (!value.answers.every((choice, index) => Number.isInteger(choice) && choice >= 0 && choice < counts[index])
    || !(value.selection === null || (Number.isInteger(value.selection) && (value.selection as number) >= 0
      && value.answers.length < counts.length && (value.selection as number) < counts[value.answers.length]))
    || (value.completed && value.selection !== null)) throw new Error("Unreadable quiz answers");
}
/** Corrupt records fail closed without replacing the original stored value. */
export function parseDailyQuiz(raw: string | null): DailyQuizState {
  if (raw === null) return EMPTY_DAILY_QUIZ;
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.attempts)) throw new Error("Unreadable quiz history");
  const ids = new Set<string>();
  const freeDays = new Set<string>();
  value.attempts.forEach(attempt => {
    validateAttempt(attempt);
    if (ids.has(attempt.id) || (attempt.access === "free" && freeDays.has(attempt.dayKey))) throw new Error("Duplicate quiz history");
    ids.add(attempt.id);
    if (attempt.access === "free") freeDays.add(attempt.dayKey);
  });
  return { version: 1, attempts: value.attempts as QuizAttempt[] };
}
