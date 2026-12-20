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

// Serialize the whole read/check/write across tabs when Web Locks are available.
// Other platforms share an in-process queue. An HTTP preview also checks readback.
let pendingMutation = Promise.resolve();
function withQuizLock<T>(operation: () => Promise<T>): Promise<T> {
  if (typeof window !== "undefined" && window.isSecureContext && window.navigator?.locks) {
    return window.navigator.locks.request(DAILY_QUIZ_STORAGE_KEY, operation);
  }
  const next = pendingMutation.then(operation);
  pendingMutation = next.then(() => {}, () => {});
  return next;
}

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
  // Never overwrite an answer, reservation or unreadable history left by a different tab.
  async function readCurrent() {
    const state = parseDailyQuiz(await storage.getItem(DAILY_QUIZ_STORAGE_KEY));
    publish({ state, ready: true, error: null, dayKey: localQuizDay(clock()) });
  }
  function load(force = false): Promise<void> {
    if (loading) return loading;
    if (snapshot.ready && !force) return Promise.resolve();
    publish({ loading: true });
    loading = Promise.resolve().then(async () => {
      await queue.catch(() => undefined);
      await readCurrent();
    }).catch(() => publish({ error: "load" })).finally(() => { loading = null; publish({ loading: false }); });
    return loading;
  }
  function refreshHistory() {
    // A storage event can describe an older value. Read the current record after
    // outstanding writes, without dismissing an explicit retry notice.
    const refresh = queue.catch(() => undefined).then(async () => {
      if (!snapshot.ready || snapshot.loading || snapshot.error || isStoragePreparing()) return;
      try { await readCurrent(); }
      catch { publish({ error: "load" }); }
    });
    queue = refresh;
    return refresh;
  }
  function enqueue<T>(failure: T, operation: () => Promise<T>): Promise<T> {
    pending++;
    publish({ saving: true });
    const promise = queue.catch(() => undefined).then(() => withQuizLock(async () => {
      if (!snapshot.ready || snapshot.loading || snapshot.error || isStoragePreparing()) return failure;
      await readCurrent();
      if (isStoragePreparing()) return failure;
      return operation();
    })).catch(() => {
      publish({ error: "load" });
      return failure;
    }).finally(() => {
      pending--;
      publish({ saving: pending > 0 });
    });
    queue = promise;
    return promise;
  }
  async function persist(state: DailyQuizState): Promise<boolean> {
    try {
      const next = JSON.stringify(state);
      await storage.setItem(DAILY_QUIZ_STORAGE_KEY, next);
      if (typeof window !== "undefined" && window.document && !(window.isSecureContext && window.navigator?.locks)) {
        await new Promise(resolve => setTimeout(resolve, 16));
        if (await storage.getItem(DAILY_QUIZ_STORAGE_KEY) !== next) throw new Error("Quiz history changed during save");
      }
      publish({ state, error: null });
      return true;
    } catch {
      // A rejection may follow an ambiguous partial write. Reload before admitting another start.
      publish({ error: "save" });
      return false;
    }
  }
  function begin(request: BeginQuizRequest, stillAuthorized = () => true): Promise<BeginQuizResult> {
    const key = JSON.stringify([request.lessonId, request.questionIds, request.optionCounts, request.isPro, !!request.restart]);
    const active = beginning.get(key);
    if (active) return active;
    const promise = enqueue<BeginQuizResult>({ status: "error" }, async () => {
      if (!stillAuthorized()) return { status: "error" };
      // One instant controls both eligibility and the reservation, including midnight.
      const now = clock();
      const dayKey = localQuizDay(now);
      if (snapshot.dayKey !== dayKey) publish({ dayKey });
      const resume = !request.restart && matchingUnfinishedQuiz(snapshot.state, request);
      if (resume) return { status: "resume", attempt: resume };
      if (!canStartDailyQuiz(snapshot.state, dayKey, request.isPro)) {
        return { status: "limit", attempt: freeQuizForDay(snapshot.state, dayKey) };
      }
      let attempt: QuizAttempt;
      try { attempt = makeQuizAttempt(snapshot.state, request, now); }
      catch { return { status: "error" }; }
      if (!(await persist({ version: 1, attempts: [...snapshot.state.attempts, attempt] }))) return { status: "error" };
      return { status: "started", attempt };
    });
    beginning.set(key, promise);
    void promise.finally(() => { if (beginning.get(key) === promise) beginning.delete(key); });
    return promise;
  }
  function saveProgress(attemptId: string, progress: QuizProgress): Promise<boolean> {
    return enqueue<boolean>(false, async () => {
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
    load: () => load(), retry: () => load(true), refreshDay, refreshHistory, begin, saveProgress,
    async settle() { await loading; await queue.catch(() => undefined); },
    reset() {
      snapshot = { state: EMPTY_DAILY_QUIZ, ready: false, loading: false, saving: false, error: null, dayKey: localQuizDay(clock()) };
      listeners.forEach(listener => listener());
    },
  };
}
