"use client";

import { useMemo } from "react";
import { buildRound, flagUrl, isCorrect, questionPool, seededRng, type Question } from "@/lib/games/engine";
import { useLocalStorage } from "@/lib/storage";
import { answerFeedback } from "./feedback";
import PromptView from "./Prompts";

interface DayAnswer {
  choice: string;
  correct: boolean;
}

/** Yerel saate göre bugünün tarihi (YYYY-MM-DD). */
export function localDate(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Günün sorusu: tarihten türetilir, herkese aynı soru gelir. */
export function dailyQuestion(date: string): Question {
  const rng = seededRng(`trip-pin-daily-${date}`);
  return buildRound("mixed", questionPool("mixed", "all", []), "normal", rng, 1)[0];
}

/** Bugünden (bugün cevaplanmadıysa dünden) geriye, üst üste doğru bilinen gün sayısı. */
function dailyStreak(log: Record<string, DayAnswer>, today: string) {
  const d = new Date(`${today}T12:00:00`);
  if (!log[today]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (log[localDate(d)]?.correct) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export default function DailyQuestion() {
  const [log, setLog, loaded] = useLocalStorage<Record<string, DayAnswer>>("tripPin.daily.v1", {});
  const today = localDate();
  const q = useMemo(() => dailyQuestion(today), [today]);
  const mine = log[today];
  const streak = dailyStreak(log, today);

  if (!loaded) return null;
  const pick = (choice: string) => {
    if (mine) return;
    setLog((l) => ({ ...l, [today]: { choice, correct: isCorrect(q, choice) } }));
  };
  const fb = mine ? answerFeedback(q, mine.choice, 0) : null;

  return (
    <section className="daily">
      <div className="daily-head">
        <strong>📅 Günün sorusu</strong>
        {streak > 0 && <span className="game-streak" title="Üst üste doğru bilinen gün">🔥 {streak} gün</span>}
      </div>
      <p className="question-title">{q.title}</p>
      <PromptView prompt={q.prompt} reveal={!!mine} />
      <div className="flag-options">
        {q.choices.map((c) => {
          const state = mine ? (c.id === q.answer ? " right" : c.id === mine.choice ? " wrong" : " dim") : "";
          return (
            <button key={c.id} type="button" className={`flag-option${state}`} onClick={() => pick(c.id)} disabled={!!mine}>
              {c.flag && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="option-flag" src={flagUrl(c.flag)} alt="" />
              )}
              <span className="flag-option-name">{c.label}</span>
            </button>
          );
        })}
      </div>
      {fb && (
        <p className={`game-feedback${fb.right ? " right" : " wrong"}`}>
          <span>
            {fb.right ? "Doğru! " : `${fb.text}. `}
            Yarın yeni soru var.
          </span>
        </p>
      )}
    </section>
  );
}
