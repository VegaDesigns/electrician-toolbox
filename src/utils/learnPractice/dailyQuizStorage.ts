import type { KeyValueStorage } from "../storage/access";
import { isStoragePreparing } from "../storage/maintenance";
import {
  advanceQuizProgress, canStartDailyQuiz, EMPTY_DAILY_QUIZ, freeQuizForDay, localQuizDay,
  makeQuizAttempt, matchingUnfinishedQuiz, parseDailyQuiz,
  type BeginQuizRequest, type DailyQuizState, type QuizAttempt, type QuizProgress,
} from "./dailyQuiz";

/** Local study history/allowance, deliberately outside manual saved-work backup keys. */
export const DAILY_QUIZ_STORAGE_KEY = "electrician-toolbox:daily-quiz:v1";
export type DailyQuizSnapshot = Readonly<{
  state: DailyQuizState; ready: boolean; loading: boolean; saving: boolean;
  error: "load" | "save" | null; dayKey: string;
}>;
export type BeginQuizResult = Readonly<{ status: "started" | "resume" | "limit" | "error"; attempt?: QuizAttempt }>;

/** All allowance checks and writes share one queue; no unlock is published before durable save. */
export function createDailyQuizController(storage: Pick<KeyValueStorage, "getItem" | "setItem">, clock: () => Date = () => new Date()) {
  let snapshot: DailyQuizSnapshot = { state: EMPTY_DAILY_QUIZ, ready: false, loading: false, saving: false, error: null, dayKey: localQuizDay(clock()) };
  let loading: Promise<void> | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  let pending = 0;
  const listeners = new Set<() => void>();
  const beginning = new Map<string, Promise<BeginQuizResult>>();
  function publish(update: Partial<DailyQuizSnapshot>) {
    snapshot = { ...snapshot, ...update };
    listeners.forEach(listener => listener());
  }
  function refreshDay() {
    const dayKey = localQuizDay(clock());
    if (dayKey !== snapshot.dayKey) publish({ dayKey });
  }
  function load(force = false): Promise<void> {
    if (loading) return loading;
    if (snapshot.ready && !force) return Promise.resolve();
    publish({ loading: true });
    loading = Promise.resolve().then(async () => {
      await queue.catch(() => undefined);
      const state = parseDailyQuiz(await storage.getItem(DAILY_QUIZ_STORAGE_KEY));
      publish({ state, ready: true, error: null, dayKey: localQuizDay(clock()) });
    }).catch(() => publish({ error: "load" })).finally(() => { loading = null; publish({ loading: false }); });
    return loading;
  }
  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    pending++;
    publish({ saving: true });
    const promise = queue.catch(() => undefined).then(operation).finally(() => {
      pending--;
      publish({ saving: pending > 0 });
    });
    queue = promise;
    return promise;
  }
  async function persist(state: DailyQuizState): Promise<boolean> {
    try {
      await storage.setItem(DAILY_QUIZ_STORAGE_KEY, JSON.stringify(state));
      publish({ state, error: null });
      return true;
    } catch {
      // A rejection may follow an ambiguous partial write. Reload before admitting another start.
      publish({ error: "save" });
      return false;
    }
  }
  function begin(request: BeginQuizRequest): Promise<BeginQuizResult> {
    const key = JSON.stringify([localQuizDay(clock()), request.lessonId, request.questionIds, request.isPro, !!request.restart]);
    const active = beginning.get(key);
    if (active) return active;
    const promise = enqueue<BeginQuizResult>(async () => {
      refreshDay();
      if (!snapshot.ready || snapshot.loading || snapshot.error || isStoragePreparing()) return { status: "error" };
      const resume = !request.restart && matchingUnfinishedQuiz(snapshot.state, request);
      if (resume) return { status: "resume", attempt: resume };
      if (!canStartDailyQuiz(snapshot.state, snapshot.dayKey, request.isPro)) {
        return { status: "limit", attempt: freeQuizForDay(snapshot.state, snapshot.dayKey) };
      }
      let attempt: QuizAttempt;
      try { attempt = makeQuizAttempt(snapshot.state, request, clock()); }
      catch { return { status: "error" }; }
      if (!(await persist({ version: 1, attempts: [...snapshot.state.attempts, attempt] }))) return { status: "error" };
      return { status: "started", attempt };
    });
    beginning.set(key, promise);
    void promise.finally(() => { if (beginning.get(key) === promise) beginning.delete(key); });
    return promise;
  }
  function saveProgress(attemptId: string, progress: QuizProgress): Promise<boolean> {
    return enqueue(async () => {
      if (!snapshot.ready || snapshot.loading || snapshot.error || isStoragePreparing()) return false;
      const attempt = snapshot.state.attempts.find(item => item.id === attemptId);
      if (!attempt) return false;
      let next: QuizAttempt;
      try { next = advanceQuizProgress(attempt, progress); }
      catch { return false; }
      if (next === attempt) return true;
      return persist({ version: 1, attempts: snapshot.state.attempts.map(item => item.id === attemptId ? next : item) });
    });
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load: () => load(), retry: () => load(true), refreshDay, begin, saveProgress,
    async settle() { await loading; await queue.catch(() => undefined); },
    reset() {
      snapshot = { state: EMPTY_DAILY_QUIZ, ready: false, loading: false, saving: false, error: null, dayKey: localQuizDay(clock()) };
      listeners.forEach(listener => listener());
    },
  };
}
