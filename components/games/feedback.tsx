"use client";

import { flagUrl, formatKm, guessKm, isCorrect, type Question } from "@/lib/games/engine";
import { TIMEOUT } from "./QuestionView";

/** Cevaptan sonra gösterilen kısa sonuç metni. */
export function answerFeedback(q: Question, choice: string, points: number) {
  const right = isCorrect(q, choice);
  if (q.type === "map") {
    const km = guessKm(q, choice);
    if (choice === TIMEOUT || km === null) return { right, text: `Süre doldu. ${q.answerLabel} haritada işaretlendi.` };
    return { right, text: `${formatKm(km)} uzaktaydın · +${points}` };
  }
  if (right) return { right, text: `Doğru! +${points}` };
  return { right, text: choice === TIMEOUT ? `Süre doldu. Cevap: ${q.answerLabel}` : `Cevap: ${q.answerLabel}` };
}

/** Rakibin cevabının kısa özeti (düello). */
export function opponentSummary(q: Question, choice: string, points: number) {
  if (choice === TIMEOUT) return "süre doldu";
  if (q.type === "map") {
    const km = guessKm(q, choice);
    return km === null ? "süre doldu" : `${formatKm(km)}, +${points}`;
  }
  return isCorrect(q, choice) ? `doğru, +${points}` : "yanlış";
}

/** Tur sonunda bilinemeyen sorular. */
export function MissedList({ questions, answers }: { questions: Question[]; answers: Record<number, { choice: string } | undefined> }) {
  const missed = questions
    .map((q, i) => ({ q, a: answers[i] }))
    .filter(({ q, a }) => !a || !isCorrect(q, a.choice));
  if (!missed.length) return null;
  return (
    <div className="game-missed">
      <span className="label">Bilemediklerin</span>
      <ul>
        {missed.map(({ q, a }, i) => {
          const km = a && q.type === "map" ? guessKm(q, a.choice) : null;
          const text =
            q.type === "map"
              ? `${q.answerLabel}${km !== null ? ` · ${formatKm(km)} uzaktaydın` : ""}`
              : q.subject === q.answerLabel || q.type === "flag" || q.type === "shape"
                ? q.answerLabel
                : `${q.subject} → ${q.answerLabel}`;
          return (
            <li key={`${q.country}-${i}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={flagUrl(q.country)} alt="" width={36} height={27} />
              {text}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
