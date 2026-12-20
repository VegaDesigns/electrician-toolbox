import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type PropsWithChildren } from "react";
import { AppState, Platform } from "react-native";
import { useBetaAccess } from "../../beta";
import appStorage from "../../utils/storage/appStorage";
import { registerStorageParticipant } from "../../utils/storage/maintenance";
import { canStartDailyQuiz, freeQuizForDay, latestQuizForLesson, millisecondsToNextQuizDay, type BeginQuizRequest, type QuizProgress } from "../../utils/learnPractice/dailyQuiz";
import { createDailyQuizController, DAILY_QUIZ_STORAGE_KEY } from "../../utils/learnPractice/dailyQuizStorage";

const controller = createDailyQuizController(appStorage);
// This key is not exported in saved-work backups, but pending I/O still respects restore boundaries.
registerStorageParticipant({ settle: controller.settle, reset: controller.reset });
type DailyQuizAccess = ReturnType<typeof useController>;
const Context = createContext<DailyQuizAccess | null>(null);

function useController() {
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const access = useBetaAccess();
  const latestAccess = useRef(access);
  useEffect(() => { latestAccess.current = access; }, [access]);
  return useMemo(() => ({
    ready: snapshot.ready, loading: snapshot.loading, saving: snapshot.saving, error: snapshot.error,
    dayKey: snapshot.dayKey, attempts: snapshot.state.attempts,
    freeDayUsed: !!freeQuizForDay(snapshot.state, snapshot.dayKey),
    currentFreeAttempt: freeQuizForDay(snapshot.state, snapshot.dayKey),
    begin: (request: BeginQuizRequest) => controller.begin(request, () =>
      latestAccess.current.ready && latestAccess.current.isPro === request.isPro),
    saveProgress: (attemptId: string, progress: QuizProgress) => controller.saveProgress(attemptId, progress),
    latestForLesson: (lessonId: string) => latestQuizForLesson(snapshot.state, lessonId),
    canStart: (isPro: boolean) => snapshot.ready && !snapshot.loading && !snapshot.error
      && canStartDailyQuiz(snapshot.state, snapshot.dayKey, isPro),
    retry: controller.retry,
  }), [snapshot]);
}
export function DailyQuizProvider({ children }: PropsWithChildren) {
  const value = useController();
  useEffect(() => {
    void controller.load();
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      clearTimeout(timer);
      controller.refreshDay();
      // Recompute after a timezone or clock change, even while the app stays open.
      timer = setTimeout(schedule, Math.min(60_000, millisecondsToNextQuizDay() + 25));
    }
    schedule();
    const subscription = AppState.addEventListener("change", state => { if (state === "active") schedule(); });
    function syncHistory() {
      schedule();
      void controller.refreshHistory();
    }
    function onStorage(event: StorageEvent) {
      if (event.key === DAILY_QUIZ_STORAGE_KEY || event.key === null) syncHistory();
    }
    const web = Platform.OS === "web" && typeof window !== "undefined";
    if (web) {
      window.addEventListener("storage", onStorage);
      window.addEventListener("focus", syncHistory);
      window.addEventListener("pageshow", syncHistory);
    }
    return () => {
      clearTimeout(timer);
      subscription.remove();
      if (web) {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener("focus", syncHistory);
        window.removeEventListener("pageshow", syncHistory);
      }
    };
  }, []);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useDailyQuiz(): DailyQuizAccess {
  const value = useContext(Context);
  if (!value) throw new Error("DailyQuizProvider is missing");
  return value;
}
