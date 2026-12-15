"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildRound,
  countryNameTr,
  DIFFICULTIES,
  difficultyInfo,
  flagUrl,
  MAX_ROUND_POINTS,
  modeName,
  questionPoints,
  questionPool,
  QUESTIONS_PER_ROUND,
  QUIZ_CONTINENTS,
  type Difficulty,
  type FlagQuestion,
  type QuizMode,
} from "@/lib/flagQuiz";
import { boardKey, cleanName, isRankedMode, saveDisplayName, submitScore } from "@/lib/leaderboard";
import { useLocalStorage } from "@/lib/storage";
import type { AppUser } from "../TripPinApp";
import FlagDuel, { cleanRoomCode, newRoomCode } from "./FlagDuel";
import FlagQuestionView, { TIMEOUT, useCountdown } from "./FlagQuestion";
import Leaderboard from "./Leaderboard";

interface Best {
  points: number;
  correct: number;
  total: number;
  streak: number;
}

interface Props {
  /** Gezilen ülke kodları ("Gezdiğin ülkeler" modu için). */
  visitedCountries: string[];
  /** Giriş yapmış kullanıcı; yoksa liderlik tablosu ve düello gizlenir. */
  user: AppUser | null;
  /** Davet bağlantısından gelen oda kodu. */
  inviteCode?: string | null;
  onInviteHandled?: () => void;
  onExit: () => void;
}

interface Answer {
  choice: string;
  points: number;
}

const defaultName = (u: AppUser) => cleanName(u.displayName || u.email.split("@")[0] || "Gezgin");

export default function FlagQuiz({ visitedCountries, user, inviteCode, onInviteHandled, onExit }: Props) {
  const [mode, setMode] = useLocalStorage<QuizMode>("tripPin.flagQuiz.mode.v1", "all");
  const [difficulty, setDifficulty] = useLocalStorage<Difficulty>("tripPin.flagQuiz.difficulty.v1", "normal");
  const [best, setBest] = useLocalStorage<Record<string, Best>>("tripPin.flagQuiz.best.v2", {});
  const [round, setRound] = useState<FlagQuestion[] | null>(null);
  const [cur, setCur] = useState({ index: 0, startedAt: 0 });
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [newRecord, setNewRecord] = useState(false);
  const [submit, setSubmit] = useState<{ state: "idle" | "sending" | "sent" | "error"; message?: string }>({ state: "idle" });
  const [lbKey, setLbKey] = useState(0);
  const [duel, setDuel] = useState<{ code: string; host: boolean } | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [name, setName] = useState(user ? defaultName(user) : "");
  const [nameSaved, setNameSaved] = useState(!!user?.displayName);
  const nextRef = useRef<HTMLButtonElement>(null);

  const pool = useMemo(() => questionPool(mode, visitedCountries), [mode, visitedCountries]);
  const board = boardKey(mode, difficulty);
  const ranked = !!user && isRankedMode(mode);
  const limitMs = difficultyInfo(difficulty).seconds * 1000;
  const done = round !== null && cur.index >= round.length;
  const q = round && !done ? round[cur.index] : null;
  const answer = answers[cur.index];
  const modeBest = best[board];

  const playerName = cleanName(name).length >= 2 ? cleanName(name) : user ? defaultName(user) : "";
  const ensureName = useCallback(async () => {
    if (!user || nameSaved) return;
    setNameSaved(true);
    await saveDisplayName(playerName);
  }, [user, nameSaved, playerName]);

  // Davet bağlantısıyla gelindiyse doğrudan odaya katıl.
  useEffect(() => {
    if (!inviteCode || !user) return;
    setDuel({ code: inviteCode, host: false });
    onInviteHandled?.();
    void ensureName();
  }, [inviteCode, user, onInviteHandled, ensureName]);

  const points = Object.values(answers).reduce((s, a) => s + a.points, 0);
  const correct = round ? Object.entries(answers).filter(([i, a]) => round[Number(i)]?.code === a.choice).length : 0;
  let streak = 0;
  let maxStreak = 0;
  if (round) {
    for (let i = 0; i < round.length && answers[i]; i++) {
      streak = answers[i].choice === round[i].code ? streak + 1 : 0;
      maxStreak = Math.max(maxStreak, streak);
    }
  }

  const start = () => {
    if (!pool.length) return;
    setRound(buildRound(pool, difficulty));
    setCur({ index: 0, startedAt: performance.now() });
    setAnswers({});
    setNewRecord(false);
    setSubmit({ state: "idle" });
    void ensureName();
  };

  const pick = useCallback(
    (choice: string) => {
      if (!round || answers[cur.index]) return;
      const ms = performance.now() - cur.startedAt;
      const ok = choice === round[cur.index].code;
      setAnswers((a) => ({ ...a, [cur.index]: { choice, points: questionPoints(ok, ms, limitMs, ok ? streak + 1 : 0) } }));
    },
    [round, answers, cur, limitMs, streak],
  );

  const remaining = useCountdown(!!q && !answer, cur.startedAt, limitMs, () => pick(TIMEOUT));

  const finish = () => {
    if (!round) return;
    const prev = best[board];
    if (points > 0 && (!prev || points > prev.points)) {
      setBest((b) => ({ ...b, [board]: { points, correct, total: round.length, streak: maxStreak } }));
      setNewRecord(!!prev);
    }
    if (ranked && points > 0) {
      setSubmit({ state: "sending" });
      submitScore({ board, display_name: playerName, points, correct, total: round.length, best_streak: maxStreak }).then((err) => {
        setSubmit(err ? { state: "error", message: err } : { state: "sent" });
        setLbKey((k) => k + 1);
      });
    }
  };

  const next = () => {
    if (!round) return;
    if (cur.index + 1 >= round.length) finish();
    setCur({ index: cur.index + 1, startedAt: performance.now() });
  };

  useEffect(() => {
    if (answer) nextRef.current?.focus();
  }, [answer]);

  if (duel && user) {
    return (
      <FlagDuel
        code={duel.code}
        isHost={duel.host}
        me={{ id: user.id, name: playerName }}
        mode={mode === "visited" ? "all" : mode}
        difficulty={difficulty}
        onExit={() => setDuel(null)}
      />
    );
  }

  // Başlangıç: ayarlar, düello ve liderlik tablosu
  if (!round) {
    const modes: QuizMode[] = ["all", ...QUIZ_CONTINENTS.map((c) => c.code), "visited"];
    const diff = difficultyInfo(difficulty);
    return (
      <div className="panel game">
        <div className="game-head">
          <button type="button" className="link" onClick={onExit}>← Oyunlar</button>
        </div>
        <h2 className="game-title">🏳️ Bayrak bilmece</h2>
        <p className="muted game-intro">
          Bayrağı gör, dört şıktan ülkeyi bul. Her tur {QUESTIONS_PER_ROUND} soru. Doğru cevap 100 puan; hızlı olana ve
          üst üste bilene bonus var.
        </p>
        {user && (
          <label className="game-name">
            <span>Oyuncu adın</span>
            <span className="game-name-row">
              <input
                value={name}
                maxLength={24}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameSaved(false);
                }}
                onBlur={() => {
                  if (cleanName(name).length >= 2) void ensureName();
                }}
                placeholder="Liderlikte görünecek ad"
              />
            </span>
          </label>
        )}
        <fieldset className="game-modes">
          <legend>Hangi ülkeler sorulsun?</legend>
          <div className="chips">
            {modes.map((m) => (
              <button key={m} type="button" className={`chip${mode === m ? " on" : ""}`} onClick={() => setMode(m)}>
                {modeName(m)}
                {m === "visited" && ` (${visitedCountries.length})`}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="game-modes">
          <legend>Zorluk</legend>
          <div className="segmented">
            {DIFFICULTIES.map((d) => (
              <button key={d.id} type="button" className={difficulty === d.id ? "on" : ""} onClick={() => setDifficulty(d.id)}>
                {d.label}
              </button>
            ))}
          </div>
          <p className="hint">{diff.hint}</p>
        </fieldset>
        {mode === "visited" && pool.length === 0 && (
          <p className="notice">Henüz “Gittim” olarak işaretlediğin bir ülke yok. Haritaya pin ekleyince bu mod açılır.</p>
        )}
        {mode === "visited" && pool.length > 0 && pool.length < QUESTIONS_PER_ROUND && (
          <p className="hint">Gezdiğin {pool.length} ülkenin her biri bir kez sorulacak.</p>
        )}
        <div className="game-best">
          <span className="muted">En iyi skorun</span>
          <strong>{modeBest ? `${modeBest.points} puan` : "—"}</strong>
          {modeBest && <span className="muted">{modeBest.correct}/{modeBest.total} doğru</span>}
        </div>
        <button type="button" className="primary" onClick={start} disabled={!pool.length}>
          Tek başına oyna
        </button>

        {user && (
          <div className="duel-box">
            <strong>⚔️ Arkadaşınla düello</strong>
            <span className="muted">
              Bir oda kur, kodu ya da bağlantıyı paylaş. İkiniz aynı soruları aynı anda cevaplarsınız.
              {mode === "visited" && " Düelloda sorular tüm dünyadan gelir."}
            </span>
            <button
              type="button"
              className="game-secondary"
              disabled={playerName.length < 2}
              onClick={() => {
                void ensureName();
                setDuel({ code: newRoomCode(), host: true });
              }}
            >
              Oda kur
            </button>
            <form
              className="duel-join"
              onSubmit={(e) => {
                e.preventDefault();
                const c = cleanRoomCode(joinCode);
                if (c.length !== 5) return;
                void ensureName();
                setDuel({ code: c, host: false });
              }}
            >
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(cleanRoomCode(e.target.value))}
                placeholder="Oda kodu"
                aria-label="Oda kodu"
                autoCapitalize="characters"
              />
              <button type="submit" className="game-secondary" disabled={cleanRoomCode(joinCode).length !== 5}>
                Katıl
              </button>
            </form>
          </div>
        )}

        {ranked && <Leaderboard board={board} myId={user.id} refreshKey={lbKey} />}
        {user && !ranked && (
          <p className="hint">“Gezdiğin ülkeler” herkes için farklı olduğu için bu modda liderlik tablosu yok.</p>
        )}
        {!user && <p className="hint">Liderlik tablosu ve düello için giriş yapman gerekiyor.</p>}
      </div>
    );
  }

  // Tur sonu
  if (done) {
    const total = round.length;
    const ratio = correct / total;
    const verdict =
      ratio === 1 ? "Kusursuz! 🏆" : ratio >= 0.8 ? "Harika! 🌍" : ratio >= 0.5 ? "Fena değil! ✈️" : "Pratik yapınca açılır 🧭";
    const missed = round.filter((x, i) => answers[i]?.choice !== x.code);
    return (
      <div className="panel game">
        <div className="game-head">
          <button type="button" className="link" onClick={() => setRound(null)}>← Bayrak bilmece</button>
          <span className="muted">{modeName(mode)} · {difficultyInfo(difficulty).label}</span>
        </div>
        <div className="game-result">
          <span className="game-result-score">{points}</span>
          <span className="muted">puan · en çok {(MAX_ROUND_POINTS * total) / QUESTIONS_PER_ROUND}</span>
          <strong>{verdict}</strong>
          {newRecord && <span className="game-record">Yeni rekor!</span>}
          <span className="muted">
            {correct} / {total} doğru · en uzun seri {maxStreak}
          </span>
        </div>
        {submit.state === "sending" && <p className="muted lb-empty">Skor liderlik tablosuna gönderiliyor…</p>}
        {submit.state === "error" && <p className="notice">{submit.message}</p>}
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
        {ranked && submit.state !== "error" && <Leaderboard board={board} myId={user.id} refreshKey={lbKey} limit={5} />}
        <button type="button" className="game-secondary" onClick={() => setRound(null)}>Ayarları değiştir</button>
      </div>
    );
  }

  // Soru
  const isRight = answer?.choice === q!.code;
  return (
    <FlagQuestionView
      q={q!}
      index={cur.index}
      total={round.length}
      remainingMs={remaining}
      limitMs={limitMs}
      picked={answer?.choice ?? null}
      reveal={!!answer}
      onPick={pick}
      head={
        <div className="game-head">
          <button type="button" className="link" onClick={() => setRound(null)}>← Bitir</button>
          <span className="game-score">
            <span title="Puan">{points} puan</span>
            {streak > 1 && <span className="game-streak" title="Seri">🔥 {streak}</span>}
          </span>
        </div>
      }
      footer={
        answer && (
          <div className={`game-feedback${isRight ? " right" : " wrong"}`}>
            <span>
              {isRight
                ? `Doğru! +${answer.points}`
                : answer.choice === TIMEOUT
                  ? `Süre doldu. Bu ${countryNameTr(q!.code)} bayrağıydı.`
                  : `Bu ${countryNameTr(q!.code)} bayrağıydı.`}
            </span>
            <button ref={nextRef} type="button" className="primary" onClick={next}>
              {cur.index + 1 >= round.length ? "Sonucu gör" : "Sonraki"}
            </button>
          </div>
        )
      }
    />
  );
}
