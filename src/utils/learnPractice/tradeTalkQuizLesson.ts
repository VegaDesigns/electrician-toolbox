import { translate } from "../../i18n/core";
import { getTradeTalkEntry } from "../tradeTalk/dictionary";
import { QUIZ_QUESTIONS } from "../tradeTalk/quiz";
import { localizeTradeTalkEntry } from "../tradeTalk/spanish";
import type { LearnPracticeLesson, LearnPracticeText } from "./lessons";
import type { QuizQuestion } from "./questions";

function bilingual(text: string): LearnPracticeText {
  return { en: text, es: translate(text, {}, "es") };
}
const entries = QUIZ_QUESTIONS.map(question => {
  const entry = getTradeTalkEntry(question.entryId);
  if (!entry) throw new Error(`Missing Trade Talk entry: ${question.entryId}`);
  return { question, entry, spanish: localizeTradeTalkEntry(entry, "es") };
});
function explanation(entry: { definition: string; fieldUse: string; safetyNote?: string }): string {
  return [entry.definition, entry.fieldUse, entry.safetyNote].filter(Boolean).join(" ");
}

/** The accepted dictionary quick quiz now uses Learn's shared daily allowance. */
export const TRADE_TALK_QUIZ_LESSON: LearnPracticeLesson = {
  id: "trade-talk",
  title: { en: "Jobsite terms", es: "Términos de obra" },
  objective: {
    en: "Match four familiar jobsite names to their meanings and proper terms.",
    es: "Relaciona cuatro nombres habituales de obra con sus significados y términos técnicos.",
  },
  sections: entries.map(({ entry, spanish }) => ({
    id: entry.id,
    term: entry.term,
    name: { en: entry.officialName ?? entry.term, es: spanish.officialName ?? spanish.term },
    body: { en: explanation(entry), es: explanation(spanish) },
  })),
  sources: [],
};

export const TRADE_TALK_LEARN_QUESTIONS: readonly QuizQuestion[] = entries.map(({ question, entry, spanish }) => ({
  id: `trade-talk-${question.entryId}`,
  prompt: bilingual(question.prompt),
  options: question.answers.map(bilingual),
  correct: question.correct,
  explanation: { en: explanation(entry), es: explanation(spanish) },
}));
