import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type PropsWithChildren } from "react";
import { AppState } from "react-native";
import appStorage from "../../utils/storage/appStorage";
import { registerStorageParticipant } from "../../utils/storage/maintenance";
import { canStartDailyQuiz, freeQuizForDay, latestQuizForLesson, localQuizDay, millisecondsToNextQuizDay, type BeginQuizRequest, type QuizProgress } from "../../utils/learnPractice/dailyQuiz";
import { createDailyQuizController } from "../../utils/learnPractice/dailyQuizStorage";

const controller = createDailyQuizController(appStorage);
// This key is not exported in saved-work backups, but pending I/O still respects restore boundaries.
registerStorageParticipant({ settle: controller.settle, reset: controller.reset });
type DailyQuizAccess = ReturnType<typeof useController>;
const Context = createContext<DailyQuizAccess | null>(null);

function useController() {
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  return useMemo(() => ({
    ready: snapshot.ready, loading: snapshot.loading, saving: snapshot.saving, error: snapshot.error,
    dayKey: snapshot.dayKey, attempts: snapshot.state.attempts,
    freeDayUsed: !!freeQuizForDay(snapshot.state, snapshot.dayKey),
    currentFreeAttempt: freeQuizForDay(snapshot.state, snapshot.dayKey),
    begin: (request: BeginQuizRequest) => controller.begin(request),
    saveProgress: (attemptId: string, progress: QuizProgress) => controller.saveProgress(attemptId, progress),
    latestForLesson: (lessonId: string) => latestQuizForLesson(snapshot.state, lessonId),
    canStart: (isPro: boolean) => snapshot.ready && !snapshot.loading && !snapshot.error
      && canStartDailyQuiz(snapshot.state, localQuizDay(), isPro),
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
      timer = setTimeout(schedule, millisecondsToNextQuizDay() + 25);
    }
    schedule();
    const subscription = AppState.addEventListener("change", state => { if (state === "active") schedule(); });
    return () => { clearTimeout(timer); subscription.remove(); };
  }, []);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useDailyQuiz(): DailyQuizAccess {
  const value = useContext(Context);
  if (!value) throw new Error("DailyQuizProvider is missing");
  return value;
}
