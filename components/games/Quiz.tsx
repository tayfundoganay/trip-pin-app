"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildQuestion,
  buildRound,
  DIFFICULTIES,
  difficultyHint,
  difficultyInfo,
  gameInfo,
  isCorrect,
  MAX_QUESTION_POINTS,
  questionLimitMs,
  questionPoints,
  questionPool,
  QUESTIONS_PER_ROUND,
  regionContinents,
  regionName,
  type Difficulty,
  type GameId,
  type Question,
  type RegionMode,
} from "@/lib/games/engine";
import { preloadWikiImages } from "@/lib/games/wikiImages";
import { boardKey, cleanName, defaultName, isRankedMode, RankedSession, saveDisplayName } from "@/lib/leaderboard";
import { useLocalStorage } from "@/lib/storage";
import type { AppUser } from "../TripPinApp";
import Duel, { newRoomCode } from "./Duel";
import { cleanRoomCode } from "./duelInvite";
import { answerFeedback, MissedList } from "./feedback";
import Leaderboard from "./Leaderboard";
import QuestionView, { TIMEOUT, useCountdown } from "./QuestionView";

interface Best {
  points: number;
  correct: number;
  total: number;
  streak: number;
}

interface Props {
  game: GameId;
  /** Gezilen ülke kodları ("Gezdiğin ülkeler" modu için). */
  visitedCountries: string[];
  /** Giriş yapmış kullanıcı; yoksa liderlik tablosu ve düello gizlenir. */
  user: AppUser | null;
  onExit: () => void;
}

interface Answer {
  choice: string;
  points: number;
}

/** Turdaki fotoğrafları önceden yükler. */
export function preloadRound(questions: Question[]) {
  preloadWikiImages(questions.flatMap((q) => (q.prompt.kind === "image" ? [q.prompt.wiki] : [])));
}

export default function Quiz({ game, visitedCountries, user, onExit }: Props) {
  const info = gameInfo(game);
  // Bölge ve zorluk bütün oyunlarda ortak (anahtarlar bayrak bilmeceden kalma).
  const [mode, setMode] = useLocalStorage<RegionMode>("tripPin.flagQuiz.mode.v1", "all");
  const [difficulty, setDifficulty] = useLocalStorage<Difficulty>("tripPin.flagQuiz.difficulty.v1", "normal");
  const [best, setBest] = useLocalStorage<Record<string, Best>>("tripPin.flagQuiz.best.v2", {});
  const [round, setRound] = useState<Question[] | null>(null);
  const [cur, setCur] = useState({ index: 0, startedAt: 0 });
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [newRecord, setNewRecord] = useState(false);
  const [submit, setSubmit] = useState<{ state: "idle" | "sending" | "sent" | "error"; message?: string; points?: number }>({ state: "idle" });
  const [starting, setStarting] = useState(false);
  /** Sıralamalı turda sunucu oturumu; yoksa tur yalnızca yerel rekora sayılır. */
  const session = useRef<RankedSession | null>(null);
  const [lbKey, setLbKey] = useState(0);
  const [duel, setDuel] = useState<{ code: string; host: boolean } | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [name, setName] = useState(user ? defaultName(user) : "");
  const [nameSaved, setNameSaved] = useState(!!user?.displayName);
  const nextRef = useRef<HTMLButtonElement>(null);
  const draft = useRef<string | null>(null);

  const continents = useMemo(() => regionContinents(game), [game]);
  // Seçili kıta bu oyunda yoksa tüm dünya.
  const region: RegionMode = mode === "all" || mode === "visited" || continents.some((c) => c.code === mode) ? mode : "all";
  const pool = useMemo(() => questionPool(game, region, visitedCountries), [game, region, visitedCountries]);
  const board = boardKey(region, difficulty);
  const bestKey = game === "flags" ? board : `${game}/${board}`;
  const ranked = !!user && isRankedMode(region);
  const done = round !== null && cur.index >= round.length;
  const q = round && !done ? round[cur.index] : null;
  const limitMs = q ? questionLimitMs(q, difficulty) : difficultyInfo(difficulty).seconds * 1000;
  const answer = answers[cur.index];
  const modeBest = best[bestKey];

  const playerName = cleanName(name).length >= 2 ? cleanName(name) : user ? defaultName(user) : "";
  const ensureName = useCallback(async () => {
    if (!user || nameSaved) return;
    setNameSaved(true);
    await saveDisplayName(playerName);
  }, [user, nameSaved, playerName]);

  const points = Object.values(answers).reduce((s, a) => s + a.points, 0);
  const correct = round ? Object.entries(answers).filter(([i, a]) => round[Number(i)] && isCorrect(round[Number(i)], a.choice)).length : 0;
  let streak = 0;
  let maxStreak = 0;
  if (round) {
    for (let i = 0; i < round.length && answers[i]; i++) {
      streak = isCorrect(round[i], answers[i].choice) ? streak + 1 : 0;
      maxStreak = Math.max(maxStreak, streak);
    }
  }

  const start = async () => {
    if (!pool.length || starting) return;
    session.current = null;
    let r: Question[] | null = null;
    let startError: string | null = null;
    if (ranked) {
      // Sıralamalı turda soruları sunucu seçer; skoru da sunucu hesaplayıp yazar.
      setStarting(true);
      const res = await RankedSession.start(game, board);
      setStarting(false);
      startError = res.error;
      if (res.session) {
        const built = res.session.questions.map((x) => buildQuestion(x.type, x.country, difficulty, Math.random, x.variant));
        if (built.length && built.every((x): x is Question => x !== null)) {
          r = built;
          session.current = res.session;
        } else {
          startError = "Soru bankası güncel değil; bu tur sıralamaya girmeyecek.";
        }
      }
    }
    r ??= buildRound(game, pool, difficulty);
    preloadRound(r);
    setRound(r);
    setCur({ index: 0, startedAt: performance.now() });
    setAnswers({});
    setNewRecord(false);
    setSubmit(startError ? { state: "error", message: startError } : { state: "idle" });
    draft.current = null;
    void ensureName();
  };

  const pick = useCallback(
    (choice: string) => {
      if (!round || answers[cur.index]) return;
      const question = round[cur.index];
      const ms = performance.now() - cur.startedAt;
      const ok = isCorrect(question, choice);
      const lim = questionLimitMs(question, difficulty);
      session.current?.answer(cur.index, choice, ms);
      setAnswers((a) => ({ ...a, [cur.index]: { choice, points: questionPoints(question, choice, ms, lim, ok ? streak + 1 : 0) } }));
    },
    [round, answers, cur, difficulty, streak],
  );
  const onDraft = useCallback((c: string | null) => {
    draft.current = c;
  }, []);

  const remaining = useCountdown(!!q && !answer, cur.startedAt, limitMs, () => pick(draft.current ?? TIMEOUT));

  const finish = () => {
    if (!round) return;
    const prev = best[bestKey];
    if (points > 0 && (!prev || points > prev.points)) {
      setBest((b) => ({ ...b, [bestKey]: { points, correct, total: round.length, streak: maxStreak } }));
      setNewRecord(!!prev);
    }
    const s = session.current;
    session.current = null;
    if (s) {
      setSubmit({ state: "sending" });
      s.finish(playerName).then(({ result, error }) => {
        setSubmit(error ? { state: "error", message: error } : { state: "sent", points: result?.points });
        setLbKey((k) => k + 1);
      });
    }
  };

  const next = () => {
    if (!round) return;
    if (cur.index + 1 >= round.length) finish();
    draft.current = null;
    setCur({ index: cur.index + 1, startedAt: performance.now() });
  };

  useEffect(() => {
    if (answer) nextRef.current?.focus();
  }, [answer]);

  // Soru ekrana geldi: sunucu süreyi buradan ölçer (her soru için bir kez).
  useEffect(() => {
    if (round && cur.index < round.length) session.current?.show(cur.index);
  }, [round, cur.index]);

  if (duel && user) {
    return (
      <Duel
        code={duel.code}
        isHost={duel.host}
        me={{ id: user.id, name: playerName }}
        game={game}
        mode={region === "visited" ? "all" : region}
        difficulty={difficulty}
        onExit={() => setDuel(null)}
      />
    );
  }

  // Başlangıç: ayarlar, düello ve liderlik tablosu
  if (!round) {
    const modes: RegionMode[] = ["all", ...continents.map((c) => c.code), "visited"];
    return (
      <div className="panel game">
        <div className="game-head">
          <button type="button" className="link" onClick={onExit}>← Oyunlar</button>
        </div>
        <h2 className="game-title">{info.icon} {info.title}</h2>
        <p className="muted game-intro">
          {info.description} Her tur {QUESTIONS_PER_ROUND} soru.{" "}
          {game === "map"
            ? "Hedefe ne kadar yakın işaretlersen o kadar puan; 300 km içindeki tahminler doğru sayılır ve hız bonusu alır."
            : "Doğru cevap 100 puan; hızlı olana ve üst üste bilene bonus var."}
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
              <button key={m} type="button" className={`chip${region === m ? " on" : ""}`} onClick={() => setMode(m)}>
                {regionName(m)}
                {m === "visited" && ` (${questionPool(game, "visited", visitedCountries).length})`}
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
          <p className="hint">{difficultyHint(game, difficulty)}</p>
        </fieldset>
        {region === "visited" && pool.length === 0 && (
          <p className="notice">
            {visitedCountries.length === 0
              ? "Henüz “Gittim” olarak işaretlediğin bir ülke yok. Haritaya pin ekleyince bu mod açılır."
              : "Gezdiğin ülkeler için bu oyunda henüz soru yok. Başka bir oyun ya da bölge dene."}
          </p>
        )}
        {pool.length > 0 && pool.length < QUESTIONS_PER_ROUND && (
          <p className="hint">Bu seçimde {pool.length} ülke var; tur {pool.length} soru sürecek.</p>
        )}
        <div className="game-best">
          <span className="muted">En iyi skorun</span>
          <strong>{modeBest ? `${modeBest.points} puan` : "—"}</strong>
          {modeBest && <span className="muted">{modeBest.correct}/{modeBest.total} doğru</span>}
        </div>
        <button type="button" className="primary" onClick={start} disabled={!pool.length || starting}>
          {starting ? "Sorular hazırlanıyor…" : "Tek başına oyna"}
        </button>

        {user && (
          <div className="duel-box">
            <strong>⚔️ Arkadaşınla düello</strong>
            <span className="muted">
              Bir oda kur, kodu ya da bağlantıyı paylaş. İkiniz aynı soruları aynı anda cevaplarsınız.
              {region === "visited" && " Düelloda sorular tüm dünyadan gelir."}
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

        {ranked && <Leaderboard game={game} board={board} myId={user.id} refreshKey={lbKey} />}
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
    return (
      <div className="panel game">
        <div className="game-head">
          <button type="button" className="link" onClick={() => setRound(null)}>← {info.title}</button>
          <span className="muted">{regionName(region)} · {difficultyInfo(difficulty).label}</span>
        </div>
        <div className="game-result">
          <span className="game-result-score">{points}</span>
          <span className="muted">puan · en çok {MAX_QUESTION_POINTS * total}</span>
          <strong>{verdict}</strong>
          {newRecord && <span className="game-record">Yeni rekor!</span>}
          <span className="muted">
            {correct} / {total} {game === "map" ? "isabet (300 km içinde)" : "doğru"} · en uzun seri {maxStreak}
          </span>
        </div>
        {submit.state === "sending" && <p className="muted lb-empty">Skor liderlik tablosuna gönderiliyor…</p>}
        {submit.state === "error" && <p className="notice">{submit.message}</p>}
        {submit.state === "sent" && submit.points !== undefined && submit.points !== points && (
          <p className="hint">Liderlik tablosuna sunucunun doğruladığı skor yazıldı: {submit.points} puan.</p>
        )}
        <MissedList questions={round} answers={answers} />
        <button type="button" className="primary" onClick={start} disabled={starting}>
          {starting ? "Sorular hazırlanıyor…" : "Tekrar oyna"}
        </button>
        {ranked && submit.state !== "error" && <Leaderboard game={game} board={board} myId={user.id} refreshKey={lbKey} limit={5} />}
        <button type="button" className="game-secondary" onClick={() => setRound(null)}>Ayarları değiştir</button>
      </div>
    );
  }

  // Soru
  const fb = answer ? answerFeedback(q!, answer.choice, answer.points) : null;
  return (
    <QuestionView
      q={q!}
      index={cur.index}
      total={round.length}
      remainingMs={remaining}
      limitMs={limitMs}
      picked={answer?.choice ?? null}
      reveal={!!answer}
      onPick={pick}
      onDraft={onDraft}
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
        fb && (
          <div className={`game-feedback${fb.right ? " right" : " wrong"}`}>
            <span>{fb.text}</span>
            <button ref={nextRef} type="button" className="primary" onClick={next}>
              {cur.index + 1 >= round.length ? "Sonucu gör" : "Sonraki"}
            </button>
          </div>
        )
      }
    />
  );
}
