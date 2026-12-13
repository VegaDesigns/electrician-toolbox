import assert from "node:assert/strict";
import test from "node:test";
import { getTradeTalkEntry } from "../tradeTalk/dictionary";
import { QUIZ_QUESTIONS } from "../tradeTalk/quiz";
import { localizeTradeTalkEntry } from "../tradeTalk/spanish";
import { LEARN_PRACTICE_LESSONS } from "./lessons";
import { LEARN_PRACTICE_QUESTIONS } from "./questions";
import { TRADE_TALK_LEARN_QUESTIONS, TRADE_TALK_QUIZ_LESSON } from "./tradeTalkQuizLesson";

test("all four existing dictionary questions retain their English prompts, options and correct answers in Learn", () => {
  assert.equal(QUIZ_QUESTIONS.length, 4);
  assert.equal(TRADE_TALK_LEARN_QUESTIONS.length, 4);
  QUIZ_QUESTIONS.forEach((original, index) => {
    const moved = TRADE_TALK_LEARN_QUESTIONS[index];
    assert.equal(moved.id, `trade-talk-${original.entryId}`);
    assert.equal(moved.prompt.en, original.prompt);
    assert.deepEqual(moved.options.map(option => option.en), original.answers);
    assert.equal(moved.correct, original.correct);
    assert.ok(moved.correct >= 0 && moved.correct < moved.options.length);
    assert.ok(moved.prompt.es.length > 0 && moved.prompt.es !== moved.prompt.en);
    assert.ok(moved.options.every(option => option.es.length > 0));
  });
});

test("moved questions explain the accepted dictionary meanings and retain field-safety qualifications in both languages", () => {
  QUIZ_QUESTIONS.forEach((original, index) => {
    const entry = getTradeTalkEntry(original.entryId)!;
    const spanish = localizeTradeTalkEntry(entry, "es");
    const moved = TRADE_TALK_LEARN_QUESTIONS[index];
    assert.ok(moved.explanation.en.includes(entry.definition));
    assert.ok(moved.explanation.en.includes(entry.fieldUse));
    assert.ok(moved.explanation.es.includes(spanish.definition));
    assert.ok(moved.explanation.es.includes(spanish.fieldUse));
    if (entry.safetyNote) assert.ok(moved.explanation.en.includes(entry.safetyNote));
    if (spanish.safetyNote) assert.ok(moved.explanation.es.includes(spanish.safetyNote));
  });
});

test("Learn exposes the migrated set alongside all five original topics without duplicate question IDs", () => {
  assert.equal(LEARN_PRACTICE_LESSONS.find(lesson => lesson.id === "trade-talk"), TRADE_TALK_QUIZ_LESSON);
  assert.equal(LEARN_PRACTICE_QUESTIONS["trade-talk"], TRADE_TALK_LEARN_QUESTIONS);
  for (const id of ["jobsite-materials", "measurements", "bends", "fundamentals", "guides"]) {
    assert.ok(LEARN_PRACTICE_LESSONS.some(lesson => lesson.id === id));
    assert.equal(LEARN_PRACTICE_QUESTIONS[id]?.length, 5);
  }
  const ids = Object.values(LEARN_PRACTICE_QUESTIONS).flatMap(questions => questions?.map(question => question.id) ?? []);
  assert.equal(ids.length, 29);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(TRADE_TALK_QUIZ_LESSON.sections.length, 4);
  assert.equal(TRADE_TALK_QUIZ_LESSON.title.es, "Términos de obra");
});
