import assert from "node:assert/strict";
import test from "node:test";
import { advanceQuizProgress, EMPTY_DAILY_QUIZ, localQuizDay, makeQuizAttempt, millisecondsToNextQuizDay, parseDailyQuiz } from "./dailyQuiz";
import { createDailyQuizController, DAILY_QUIZ_STORAGE_KEY } from "./dailyQuizStorage";
import { quizHistoryPage, savedQuestions } from "./quizHistory";
import { LEARN_PRACTICE_QUESTIONS } from "./questions";
import { withSettledStorage } from "../storage/maintenance";

const day = () => new Date(2026, 10, 8, 12);
const request = (lessonId = "fundamentals", isPro = false, restart = false) => ({ lessonId, questionIds: [`${lessonId}-1`, `${lessonId}-2`], optionCounts: [3, 3], isPro, restart });
function memory(initial: string | null = null) {
  let raw = initial;
  let writes = 0;
  let failWrite = false;
  let ambiguousWrite = false;
  let failRead = false;
  return {
    storage: {
      async getItem(key: string) { assert.equal(key, DAILY_QUIZ_STORAGE_KEY); if (failRead) throw new Error("read failed"); return raw; },
      async setItem(key: string, value: string) {
        assert.equal(key, DAILY_QUIZ_STORAGE_KEY);
        writes++;
        if (ambiguousWrite) { raw = value; throw new Error("outcome unknown"); }
        if (failWrite) throw new Error("write failed");
        raw = value;
      },
    },
    get raw() { return raw; }, get writes() { return writes; },
    set failWrite(value: boolean) { failWrite = value; },
    set ambiguousWrite(value: boolean) { ambiguousWrite = value; },
    set failRead(value: boolean) { failRead = value; },
  };
}

test("allowance uses the device-local calendar day and the next local midnight", () => {
  const before = new Date(2026, 10, 8, 23, 59, 59, 900);
  assert.equal(localQuizDay(before), "2026-11-08");
  assert.equal(localQuizDay(new Date(2026, 10, 9)), "2026-11-09");
  assert.equal(millisecondsToNextQuizDay(before), 100);
  const dstDay = new Date(2026, 2, 8);
  assert.equal(millisecondsToNextQuizDay(dstDay), new Date(2026, 2, 9).getTime() - dstDay.getTime());
});

test("loading and inspecting a quiz never consumes the Free allowance", async () => {
  const disk = memory(); const store = createDailyQuizController(disk.storage, day);
  await store.load(); await store.load(); store.refreshDay();
  assert.equal(disk.writes, 0);
  assert.equal(store.getSnapshot().state.attempts.length, 0);
  assert.equal(store.getSnapshot().ready, true);
});

test("Free can choose any first topic, while another topic and explicit retry are limited", async () => {
  const disk = memory(); const store = createDailyQuizController(disk.storage, day); await store.load();
  const first = await store.begin(request("guides"));
  assert.equal(first.status, "started");
  assert.equal((await store.begin(request("measurements"))).status, "limit");
  assert.equal((await store.begin(request("guides", false, true))).status, "limit");
  assert.equal((await store.begin(request("guides"))).status, "resume");
  assert.equal(disk.writes, 1);
});

test("unfinished selected answers survive reload and can finish after midnight", async () => {
  let now = day(); const disk = memory(); const store = createDailyQuizController(disk.storage, () => now); await store.load();
  const first = (await store.begin(request())).attempt!;
  assert.equal(await store.saveProgress(first.id, { answers: [], selection: 2 }), true);
  const restored = createDailyQuizController(disk.storage, () => now); await restored.load();
  assert.equal(restored.getSnapshot().state.attempts[0].selection, 2);
  now = new Date(2026, 10, 9, 1);
  const resumed = await restored.begin(request());
  assert.equal(resumed.status, "resume"); assert.equal(resumed.attempt?.id, first.id);
  assert.equal(await restored.saveProgress(first.id, { answers: [2], selection: null }), true);
  assert.equal(await restored.saveProgress(first.id, { answers: [2], selection: 1 }), true);
  assert.equal(await restored.saveProgress(first.id, { answers: [2, 1], selection: null }), true);
  assert.equal(restored.getSnapshot().state.attempts[0].completed, true);
  assert.equal((await restored.begin(request("bends"))).status, "started");
  assert.equal(restored.getSnapshot().state.attempts.length, 2);
});

test("completed attempts stay reviewable and cannot be rewound or rewritten", async () => {
  const disk = memory(); const store = createDailyQuizController(disk.storage, day); await store.load();
  const first = (await store.begin(request())).attempt!;
  for (const [answers, selection] of [[[], 1], [[1], null], [[1], 0], [[1, 0], null]] as const) {
    assert.equal(await store.saveProgress(first.id, { answers, selection }), true);
  }
  assert.equal((await store.begin(request())).status, "limit");
  const writes = disk.writes;
  assert.equal(await store.saveProgress(first.id, { answers: [], selection: null }), false);
  assert.equal(await store.saveProgress(first.id, { answers: [0, 0], selection: null }), false);
  assert.equal(disk.writes, writes);
  assert.deepEqual(store.getSnapshot().state.attempts[0].answers, [1, 0]);
});

test("Pro starts unlimited sets without consuming Free; switching modes preserves the Free reservation", async () => {
  const disk = memory(); const store = createDailyQuizController(disk.storage, day); await store.load();
  assert.equal((await store.begin(request("fundamentals", true, true))).status, "started");
  assert.equal((await store.begin(request("fundamentals", true, true))).status, "started");
  assert.equal((await store.begin(request("bends", false))).status, "started");
  assert.equal((await store.begin(request("measurements", true, true))).status, "started");
  assert.equal((await store.begin(request("guides", false))).status, "limit");
  assert.equal(store.getSnapshot().state.attempts.filter(attempt => attempt.access === "free").length, 1);
  assert.equal((await store.begin(request("measurements", false))).status, "resume");
});

test("double taps share one new Pro attempt and simultaneous Free topics cannot allocate two sets", async () => {
  const disk = memory(); const store = createDailyQuizController(disk.storage, day); await store.load();
  const a = store.begin(request("fundamentals", true, true));
  const b = store.begin(request("fundamentals", true, true));
  assert.equal(a, b); await Promise.all([a, b]);
  assert.equal(store.getSnapshot().state.attempts.length, 1);
  const free = await Promise.all([store.begin(request("bends")), store.begin(request("guides"))]);
  assert.deepEqual(free.map(result => result.status), ["started", "limit"]);
});

test("a failed or ambiguous start blocks another grant until storage is reloaded", async () => {
  const disk = memory(); const store = createDailyQuizController(disk.storage, day); await store.load();
  disk.ambiguousWrite = true;
  assert.equal((await store.begin(request())).status, "error");
  assert.equal(store.getSnapshot().state.attempts.length, 0);
  assert.equal(store.getSnapshot().error, "save");
  disk.ambiguousWrite = false;
  assert.equal((await store.begin(request("bends"))).status, "error");
  await store.retry();
  assert.equal(store.getSnapshot().state.attempts.length, 1);
  assert.equal((await store.begin(request("bends"))).status, "limit");
  assert.equal((await store.begin(request())).status, "resume");
});

test("failed progress writes retain the last saved answer and recover without new quota", async () => {
  const disk = memory(); const store = createDailyQuizController(disk.storage, day); await store.load();
  const first = (await store.begin(request())).attempt!;
  disk.failWrite = true;
  assert.equal(await store.saveProgress(first.id, { answers: [], selection: 1 }), false);
  assert.equal(store.getSnapshot().state.attempts[0].selection, null);
  disk.failWrite = false; await store.retry();
  assert.equal(await store.saveProgress(first.id, { answers: [], selection: 1 }), true);
  assert.equal((await store.begin(request("bends"))).status, "limit");
});

test("unreadable stored history is never overwritten by a fresh allowance", async () => {
  const raw = '{"version":1,"attempts":[{"broken":true}]}';
  const disk = memory(raw); const store = createDailyQuizController(disk.storage, day); await store.load();
  assert.equal(store.getSnapshot().ready, false);
  assert.equal(store.getSnapshot().error, "load");
  assert.equal((await store.begin(request())).status, "error");
  assert.equal(disk.raw, raw); assert.equal(disk.writes, 0);
  assert.throws(() => parseDailyQuiz(JSON.stringify({ version: 999, attempts: [] })));
});

test("invalid progress and attempts cannot write out-of-range answers or rewrite earlier choices", () => {
  const first = makeQuizAttempt(EMPTY_DAILY_QUIZ, request(), day());
  assert.throws(() => advanceQuizProgress(first, { answers: [], selection: 3 }));
  assert.throws(() => advanceQuizProgress(first, { answers: [1], selection: null }));
  const selected = advanceQuizProgress(first, { answers: [], selection: 1 });
  assert.throws(() => advanceQuizProgress(selected, { answers: [], selection: 0 }));
  assert.throws(() => advanceQuizProgress(selected, { answers: [0], selection: null }));
  const advanced = advanceQuizProgress(selected, { answers: [1], selection: null });
  assert.throws(() => advanceQuizProgress(advanced, { answers: [0], selection: 1 }));
  assert.throws(() => parseDailyQuiz(JSON.stringify({ version: 1, attempts: [first, { ...first, id: "another" }] })));
  assert.throws(() => parseDailyQuiz(JSON.stringify({ version: 1, attempts: [{ ...first, dayKey: "2026-02-30" }] })));
});

test("new reservations and progress do not write during saved-work maintenance", async () => {
  const disk = memory(); const store = createDailyQuizController(disk.storage, day); await store.load();
  await withSettledStorage(async () => {
    assert.equal((await store.begin(request())).status, "error");
    assert.equal(disk.writes, 0);
  });
  assert.equal((await store.begin(request())).status, "started");
});

test("older quizzes remain individually accessible after repeated Pro attempts and a return to Free", async () => {
  const disk = memory();
  const store = createDailyQuizController(disk.storage, day);
  await store.load();
  const first = (await store.begin(request("guides", true, true))).attempt!;
  await store.saveProgress(first.id, { answers: [], selection: 2 });
  for (let i = 0; i < 8; i++) await store.begin(request(i % 2 ? "bends" : "guides", true, true));
  const today = (await store.begin(request("guides", false, true))).attempt!;
  const reloaded = createDailyQuizController(disk.storage, day);
  await reloaded.load();
  const attempts = reloaded.getSnapshot().state.attempts;
  const writes = disk.writes;
  const snapshot = JSON.stringify(attempts);
  const pages = [0, 1, 2].map(i => quizHistoryPage(attempts, i));
  assert.deepEqual(pages.map(page => page.entries.length), [4, 4, 2]);
  assert.deepEqual(pages.map(page => page.firstNumber), [10, 6, 2]);
  assert.deepEqual(pages.flatMap(page => page.entries), [...attempts].reverse());
  assert.equal(pages[0].featured?.id, today.id);
  const previous = quizHistoryPage(attempts, 1, "guides", today.id);
  assert.equal(previous.total, 5);
  assert.equal(previous.entries[0].id, first.id);
  assert.equal(previous.entries[0].selection, 2);
  assert.equal(JSON.stringify(attempts), snapshot);
  assert.equal(disk.writes, writes);
  assert.equal(await reloaded.saveProgress(first.id, { answers: [2], selection: null }), true);
  assert.equal((await reloaded.begin(request("bends", false, true))).status, "limit");
  assert.equal(reloaded.getSnapshot().state.attempts.length, 10);
});

test("history highlights an unfinished set ahead of completed reviews and handles page bounds", () => {
  const open = makeQuizAttempt(EMPTY_DAILY_QUIZ, request(), day());
  const last = { ...open, id: "last", completed: true, answers: [0, 1] };
  assert.equal(quizHistoryPage([open, last], 99).featured?.id, open.id);
  assert.equal(quizHistoryPage([last], -1).featured?.id, last.id);
  assert.equal(quizHistoryPage([open, last], 99).index, 0);
  assert.deepEqual(quizHistoryPage([open, last], 0, "unrelated").entries, []);
  assert.equal(quizHistoryPage([], 0).featured, undefined);
});

test("both review and history scores use original question IDs, order and option counts", () => {
  const bank = LEARN_PRACTICE_QUESTIONS.fundamentals!;
  const reversed = [...bank].reverse();
  const attempt = makeQuizAttempt(EMPTY_DAILY_QUIZ, {
    ...request(), questionIds: reversed.map(q => q.id), optionCounts: reversed.map(q => q.options.length),
  }, day());
  assert.deepEqual(savedQuestions(attempt, bank), reversed);
  assert.equal(savedQuestions(attempt, bank.slice(1)), null);
  assert.equal(savedQuestions(attempt, [{ ...bank[0], options: bank[0].options.slice(1) }, ...bank.slice(1)]), null);
  assert.equal(savedQuestions({ ...attempt, selection: 99 }, bank), null);
});

test("two stale controllers cannot replace a Free reservation or rewind an answer", async () => {
  const disk = memory();
  const a = createDailyQuizController(disk.storage, day);
  const b = createDailyQuizController(disk.storage, day);
  await Promise.all([a.load(), b.load()]);
  const starts = await Promise.all([a.begin(request("guides")), b.begin(request("bends"))]);
  assert.deepEqual(starts.map(s => s.status).sort(), ["limit", "started"]);
  const id = starts[0].attempt!.id;
  assert.equal(starts[1].attempt!.id, id);
  await a.saveProgress(id, { answers: [], selection: 0 });
  await a.saveProgress(id, { answers: [0], selection: null });
  const saved = disk.raw;
  assert.equal(await b.saveProgress(id, { answers: [], selection: 1 }), false);
  assert.equal(disk.raw, saved);
  assert.deepEqual(b.getSnapshot().state.attempts[0].answers, [0]);
});

test("independent Pro progress is merged with the latest history before saving", async () => {
  const disk = memory();
  const a = createDailyQuizController(disk.storage, day);
  const b = createDailyQuizController(disk.storage, day);
  await Promise.all([a.load(), b.load()]);
  const first = (await a.begin(request("bends", true, true))).attempt!;
  const second = (await b.begin(request("guides", true, true))).attempt!;
  assert.notEqual(first.id, second.id);
  await a.saveProgress(first.id, { answers: [], selection: 0 });
  await b.saveProgress(second.id, { answers: [], selection: 2 });
  await a.refreshHistory();
  assert.deepEqual(a.getSnapshot().state.attempts.map(attempt => attempt.selection), [0, 2]);
  assert.equal(disk.writes, 4);
});

test("a malformed sibling update is kept intact until a deliberate reload", async () => {
  const disk = memory();
  const store = createDailyQuizController(disk.storage, day);
  await store.load();
  const quiz = (await store.begin(request())).attempt!;
  const saved = disk.raw!;
  await disk.storage.setItem(DAILY_QUIZ_STORAGE_KEY, "{broken");
  assert.equal(await store.saveProgress(quiz.id, { answers: [], selection: 1 }), false);
  assert.equal(store.getSnapshot().error, "load");
  assert.equal(disk.raw, "{broken");
  await disk.storage.setItem(DAILY_QUIZ_STORAGE_KEY, saved);
  await store.refreshHistory();
  assert.equal(store.getSnapshot().error, "load");
  await store.retry();
  assert.equal((await store.begin(request("bends"))).status, "limit");
});

test("a calendar change during reservation cannot create duplicate Free days", async () => {
  const today = day();
  const previous = new Date(2026, 10, 7, 23, 59, 59, 999);
  for (const ticksBeforeMidnight of [0, 1, 2, 3]) {
    let ticks = 0;
    const disk = memory();
    const store = createDailyQuizController(disk.storage, () => ticks-- > 0 ? previous : today);
    await store.load();
    await store.begin(request());
    ticks = ticksBeforeMidnight;
    const second = await store.begin(request("guides"));
    const history = parseDailyQuiz(disk.raw);
    assert.equal(history.attempts.length, second.status === "started" ? 2 : 1);
    if (second.status === "started") assert.equal(second.attempt!.dayKey, localQuizDay(previous));
  }
});

test("a delayed start respects an access change and cannot consume the other allowance", async () => {
  const disk = memory();
  const store = createDailyQuizController(disk.storage, day);
  await store.load();
  let authorized = true;
  const pending = store.begin(request("bends", true), () => authorized);
  authorized = false;
  assert.equal((await pending).status, "error");
  assert.equal(disk.writes, 0);
  assert.equal((await store.begin(request())).status, "started");
});

test("changed option counts cannot resume a stale attempt even when IDs match", async () => {
  const disk = memory();
  const store = createDailyQuizController(disk.storage, day);
  await store.load();
  await store.begin(request());
  const changed = { ...request(), optionCounts: [2, 3] };
  assert.equal((await store.begin(changed)).status, "limit");
  assert.equal(disk.writes, 1);
});

test("an existing generated ID cannot collide after a clock reset or old migration", async () => {
  const old = { ...makeQuizAttempt(EMPTY_DAILY_QUIZ, request("guides", true), day()), id: `quiz-${day().getTime()}-1` };
  const disk = memory(JSON.stringify({ version: 1, attempts: [old] }));
  const store = createDailyQuizController(disk.storage, day);
  await store.load();
  const saved = (await store.begin(request())).attempt!;
  assert.notEqual(saved.id, old.id);
  assert.deepEqual(parseDailyQuiz(disk.raw).attempts, [old, saved]);
});
