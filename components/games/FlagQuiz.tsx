"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildRound,
  countryNameTr,
  flagUrl,
  questionPool,
  QUESTIONS_PER_ROUND,
  QUIZ_CONTINENTS,
  type FlagQuestion,
  type QuizMode,
} from "@/lib/flagQuiz";
import { useLocalStorage } from "@/lib/storage";

interface Best {
  score: number;
  total: number;
  streak: number;
}

interface Props {
  /** Gezilen ülke kodları ("Gezdiğin ülkeler" modu için). */
  visitedCountries: string[];
  onExit: () => void;
}

const modeLabel = (m: QuizMode, visitedCount: number) =>
  m === "all"
    ? "Tüm dünya"
    : m === "visited"
      ? `Gezdiğin ülkeler (${visitedCount})`
      : (QUIZ_CONTINENTS.find((c) => c.code === m)?.name ?? m);

export default function FlagQuiz({ visitedCountries, onExit }: Props) {
  const [mode, setMode] = useLocalStorage<QuizMode>("tripPin.flagQuiz.mode.v1", "all");
  const [best, setBest] = useLocalStorage<Partial<Record<QuizMode, Best>>>("tripPin.flagQuiz.best.v1", {});
  const [round, setRound] = useState<FlagQuestion[] | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [missed, setMissed] = useState<FlagQuestion[]>([]);
  const [newRecord, setNewRecord] = useState(false);
  const nextRef = useRef<HTMLButtonElement>(null);

  const pool = useMemo(() => questionPool(mode, visitedCountries), [mode, visitedCountries]);
  const done = round !== null && index >= round.length;
  const q = round && !done ? round[index] : null;
  const modeBest = best[mode];

  const start = () => {
    if (!pool.length) return;
    setRound(buildRound(pool));
    setIndex(0);
    setPicked(null);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setMissed([]);
    setNewRecord(false);
  };

  const answer = (code: string) => {
    if (!q || picked) return;
    setPicked(code);
    if (code === q.code) {
      setScore((s) => s + 1);
      const s = streak + 1;
      setStreak(s);
      setMaxStreak((m) => Math.max(m, s));
    } else {
      setStreak(0);
      setMissed((m) => [...m, q]);
    }
  };

  const next = () => {
    if (!round) return;
    const last = index + 1 >= round.length;
    if (last) {
      const prev = best[mode];
      const better = !prev || score > prev.score || (score === prev.score && maxStreak > prev.streak);
      if (better && score > 0) {
        setBest((b) => ({ ...b, [mode]: { score, total: round.length, streak: maxStreak } }));
        setNewRecord(!!prev);
      }
    }
    setIndex((i) => i + 1);
    setPicked(null);
  };

  useEffect(() => {
    if (picked) nextRef.current?.focus();
  }, [picked]);

  // Klavye: 1-4 şık seçer, Enter sonraki soruya geçer.
  useEffect(() => {
    if (!q) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const n = Number(e.key);
      if (!picked && n >= 1 && n <= q.options.length) answer(q.options[n - 1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Başlangıç: mod seçimi
  if (!round) {
    const modes: QuizMode[] = ["all", ...QUIZ_CONTINENTS.map((c) => c.code), "visited"];
    return (
      <div className="panel game">
        <div className="game-head">
          <button type="button" className="link" onClick={onExit}>← Oyunlar</button>
        </div>
        <h2 className="game-title">🏳️ Bayrak bilmece</h2>
        <p className="muted game-intro">
          Bayrağı gör, dört şıktan ülkeyi bul. Her tur {QUESTIONS_PER_ROUND} soru.
        </p>
        <fieldset className="game-modes">
          <legend>Hangi ülkeler sorulsun?</legend>
          <div className="chips">
            {modes.map((m) => (
              <button
                key={m}
                type="button"
                className={`chip${mode === m ? " on" : ""}`}
                onClick={() => setMode(m)}
              >
                {modeLabel(m, visitedCountries.length)}
              </button>
            ))}
          </div>
        </fieldset>
        {mode === "visited" && pool.length === 0 && (
          <p className="notice">Henüz “Gittim” olarak işaretlediğin bir ülke yok. Haritaya pin ekleyince bu mod açılır.</p>
        )}
        {mode === "visited" && pool.length > 0 && pool.length < QUESTIONS_PER_ROUND && (
          <p className="hint">Gezdiğin {pool.length} ülkenin her biri bir kez sorulacak.</p>
        )}
        <div className="game-best">
          <span className="muted">En iyi skorun</span>
          <strong>
            {modeBest ? `${modeBest.score} / ${modeBest.total}` : "—"}
          </strong>
          {modeBest && modeBest.streak > 1 && <span className="muted">en uzun seri {modeBest.streak}</span>}
        </div>
        <button type="button" className="primary" onClick={start} disabled={!pool.length}>
          Başla
        </button>
      </div>
    );
  }

  // Tur sonu
  if (done) {
    const total = round.length;
    const ratio = score / total;
    const verdict =
      ratio === 1 ? "Kusursuz! 🏆" : ratio >= 0.8 ? "Harika! 🌍" : ratio >= 0.5 ? "Fena değil! ✈️" : "Pratik yapınca açılır 🧭";
    return (
      <div className="panel game">
        <div className="game-head">
          <button type="button" className="link" onClick={onExit}>← Oyunlar</button>
          <span className="muted">{modeLabel(mode, visitedCountries.length)}</span>
        </div>
        <div className="game-result">
          <span className="game-result-score">{score} / {total}</span>
          <strong>{verdict}</strong>
          {newRecord && <span className="game-record">Yeni rekor!</span>}
          <span className="muted">
            En uzun seri {maxStreak}
            {best[mode] && ` · En iyi skor ${best[mode]!.score} / ${best[mode]!.total}`}
          </span>
        </div>
        {missed.length > 0 && (
          <div className="game-missed">
            <span className="label">Bilemediklerin</span>
            <ul>
              {missed.map((m) => (
                <li key={m.code}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={flagUrl(m.code)} alt="" width={36} height={27} />
                  {countryNameTr(m.code)}
                </li>
              ))}
            </ul>
          </div>
        )}
        <button type="button" className="primary" onClick={start}>Tekrar oyna</button>
        <button type="button" className="game-secondary" onClick={() => setRound(null)}>Mod değiştir</button>
      </div>
    );
  }

  // Soru
  const correct = picked === q!.code;
  return (
    <div className="panel game">
      <div className="game-head">
        <button type="button" className="link" onClick={() => setRound(null)}>← Bitir</button>
        <span className="game-score">
          <span title="Doğru">✓ {score}</span>
          {streak > 1 && <span className="game-streak" title="Seri">🔥 {streak}</span>}
        </span>
      </div>
      <div className="bar" aria-label={`Soru ${index + 1} / ${round.length}`}>
        <span style={{ width: `${((index + (picked ? 1 : 0)) / round.length) * 100}%` }} />
      </div>
      <p className="muted game-progress">Soru {index + 1} / {round.length}</p>
      <div className="flag-frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={q!.code} src={flagUrl(q!.code)} alt="Hangi ülkenin bayrağı?" />
      </div>
      <div className="flag-options">
        {q!.options.map((code, i) => {
          const state = !picked ? "" : code === q!.code ? " right" : code === picked ? " wrong" : " dim";
          return (
            <button key={code} type="button" className={`flag-option${state}`} onClick={() => answer(code)} disabled={!!picked}>
              <span className="flag-key">{i + 1}</span>
              {countryNameTr(code)}
            </button>
          );
        })}
      </div>
      {picked && (
        <div className={`game-feedback${correct ? " right" : " wrong"}`}>
          <span>{correct ? "Doğru! 🎉" : `Bu ${countryNameTr(q!.code)} bayrağıydı.`}</span>
          <button ref={nextRef} type="button" className="primary" onClick={next}>
            {index + 1 >= round.length ? "Sonucu gör" : "Sonraki"}
          </button>
        </div>
      )}
    </div>
  );
}
