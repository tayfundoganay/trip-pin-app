"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  buildRound,
  difficultyInfo,
  gameInfo,
  isCorrect,
  questionLimitMs,
  questionPoints,
  questionPool,
  regionName,
  type Difficulty,
  type GameId,
  type Question,
  type RegionMode,
} from "@/lib/games/engine";
import { appUrl, supabase } from "@/lib/supabase";
import { answerFeedback, opponentSummary } from "./feedback";
import { preloadRound } from "./Quiz";
import QuestionView, { TIMEOUT, useCountdown } from "./QuestionView";

/** Oda kodları: karışması kolay harf/rakamlar (0/O, 1/I) yok. */
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const newRoomCode = () =>
  Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
export const cleanRoomCode = (s: string) =>
  s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);

export const duelLink = (code: string) => `${appUrl()}?duel=${code}`;

/** Cevaplar açıklandıktan sonra sonraki soruya geçmeden önce beklenen süre. */
const REVEAL_MS = 2500;
/** Haritada bul sorularında iki tahmini görmek için daha uzun beklenir. */
const MAP_REVEAL_MS = 4500;
/** Rakibin cevabı gecikirse oyun sahibinin bekleyeceği ek süre. */
const GRACE_MS = 3000;

interface Player {
  id: string;
  name: string;
}

interface Answer {
  choice: string;
  ms: number;
  points: number;
}

interface Settings {
  game: GameId;
  difficulty: Difficulty;
  mode: RegionMode;
}

interface Round extends Settings {
  seq: number;
  questions: Question[];
}

type Status = "connecting" | "lobby" | "playing" | "done" | "full" | "error";

interface Props {
  code: string;
  isHost: boolean;
  me: Player;
  /** Oda sahibinin seçtiği oyun ve ayarlar; davetle katılan taraf bunları oda sahibinden öğrenir. */
  game?: GameId;
  mode?: RegionMode;
  difficulty?: Difficulty;
  onExit: () => void;
}

interface PresenceMeta {
  name: string;
  joinedAt: number;
  host: boolean;
  /** Oda sahibinin ayarları (lobide karşı tarafa gösterilir). */
  settings?: Settings;
}

const total = (a: Record<number, Answer>) => Object.values(a).reduce((s, x) => s + x.points, 0);
const correctCount = (a: Record<number, Answer>, qs: Question[]) =>
  Object.entries(a).filter(([i, x]) => qs[Number(i)] && isCorrect(qs[Number(i)], x.choice)).length;

export default function Duel({ code, isHost, me, game = "flags", mode = "all", difficulty = "normal", onExit }: Props) {
  const [status, setStatus] = useState<Status>("connecting");
  const [opponent, setOpponent] = useState<(Player & { host: boolean; settings?: Settings }) | null>(null);
  const [opponentLeft, setOpponentLeft] = useState(false);
  const [round, setRound] = useState<Round | null>(null);
  const [cur, setCur] = useState({ index: 0, startedAt: 0 });
  const [mine, setMine] = useState<Record<number, Answer>>({});
  const [theirs, setTheirs] = useState<Record<number, Answer>>({});
  const [rematch, setRematch] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);
  const channel = useRef<RealtimeChannel | null>(null);
  const roundRef = useRef<Round | null>(null);
  roundRef.current = round;
  const draft = useRef<string | null>(null);
  const onDraft = useCallback((c: string | null) => {
    draft.current = c;
  }, []);

  const send = useCallback((event: string, payload: Record<string, unknown>) => {
    channel.current?.send({ type: "broadcast", event, payload });
  }, []);

  const applyStart = useCallback((r: Round) => {
    preloadRound(r.questions);
    draft.current = null;
    setRound(r);
    setMine({});
    setTheirs({});
    setRematch(new Set());
    setCur({ index: 0, startedAt: performance.now() });
    setStatus("playing");
  }, []);

  const applyNext = useCallback((seq: number, index: number) => {
    const r = roundRef.current;
    if (!r || r.seq !== seq) return;
    if (index >= r.questions.length) setStatus("done");
    else
      setCur((c) => {
        if (c.index === index) return c;
        draft.current = null;
        return { index, startedAt: performance.now() };
      });
  }, []);

  // Kanal: presence ile kimin odada olduğu, broadcast ile oyun olayları.
  useEffect(() => {
    const db = supabase;
    if (!db) return;
    const ch = db.channel(`quiz-duel-${code}`, { config: { presence: { key: me.id }, broadcast: { self: false } } });
    channel.current = ch;
    let joinedAt = Date.now();
    let hadOpponent = false;

    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState<PresenceMeta>();
      const players = Object.entries(state)
        .map(([id, metas]) => ({ id, ...metas[0] }))
        .sort((a, b) => a.joinedAt - b.joinedAt);
      const seated = players.slice(0, 2);
      if (!seated.some((p) => p.id === me.id) && players.some((p) => p.id === me.id)) {
        setStatus("full");
        ch.unsubscribe();
        return;
      }
      const opp = seated.find((p) => p.id !== me.id);
      if (opp) {
        hadOpponent = true;
        setOpponentLeft(false);
        setOpponent({ id: opp.id, name: opp.name, host: opp.host, settings: opp.settings });
      } else if (hadOpponent) {
        setOpponentLeft(true);
      }
      setStatus((s) => (s === "connecting" ? "lobby" : s));
    });
    ch.on("broadcast", { event: "start" }, ({ payload }) => applyStart(payload as Round));
    ch.on("broadcast", { event: "next" }, ({ payload }) => applyNext(payload.seq, payload.index));
    ch.on("broadcast", { event: "answer" }, ({ payload }) => {
      if (payload.seq !== roundRef.current?.seq) return;
      setTheirs((t) => (t[payload.index] ? t : { ...t, [payload.index]: payload.answer as Answer }));
    });
    ch.on("broadcast", { event: "rematch" }, ({ payload }) => setRematch((s) => new Set(s).add(payload.id)));
    ch.subscribe(async (st) => {
      if (st === "SUBSCRIBED") {
        joinedAt = Date.now();
        await ch.track({
          name: me.name,
          joinedAt,
          host: isHost,
          ...(isHost ? { settings: { game, mode, difficulty } } : {}),
        } satisfies PresenceMeta);
      } else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT") {
        setStatus((s) => (s === "connecting" ? "error" : s));
      }
    });
    return () => {
      channel.current = null;
      db.removeChannel(ch);
    };
  }, [code, me.id, me.name, isHost, game, mode, difficulty, applyStart, applyNext]);

  const startRound = useCallback(() => {
    const pool = questionPool(game, mode, []);
    const r: Round = { seq: (roundRef.current?.seq ?? 0) + 1, questions: buildRound(game, pool, difficulty), game, difficulty, mode };
    send("start", r as unknown as Record<string, unknown>);
    applyStart(r);
  }, [game, mode, difficulty, send, applyStart]);

  const q = round && status === "playing" ? round.questions[cur.index] : null;
  const limitMs = q && round ? questionLimitMs(q, round.difficulty) : difficultyInfo(difficulty).seconds * 1000;
  const myAnswer = mine[cur.index];
  const theirAnswer = theirs[cur.index];
  const reveal = !!myAnswer && !!theirAnswer;

  const mineRef = useRef(mine);
  mineRef.current = mine;
  const pick = useCallback(
    (choice: string) => {
      const r = roundRef.current;
      const m = mineRef.current;
      if (!r || m[cur.index]) return;
      const question = r.questions[cur.index];
      let streak = 1;
      for (let i = cur.index - 1; i >= 0 && m[i] && isCorrect(r.questions[i], m[i].choice); i--) streak++;
      const ms = Math.round(performance.now() - cur.startedAt);
      const lim = questionLimitMs(question, r.difficulty);
      const answer: Answer = { choice, ms, points: questionPoints(question, choice, ms, lim, isCorrect(question, choice) ? streak : 0) };
      mineRef.current = { ...m, [cur.index]: answer };
      setMine(mineRef.current);
      send("answer", { seq: r.seq, index: cur.index, answer });
    },
    [cur, send],
  );

  const remaining = useCountdown(status === "playing" && !myAnswer, cur.startedAt, limitMs, () => pick(draft.current ?? TIMEOUT));

  // Oyun sahibi: rakibin cevabı gecikirse süreyi doldurmuş sayar.
  useEffect(() => {
    if (!isHost || status !== "playing" || !myAnswer || theirAnswer) return;
    const wait = Math.max(0, cur.startedAt + limitMs + GRACE_MS - performance.now());
    const t = window.setTimeout(() => {
      setTheirs((x) => (x[cur.index] ? x : { ...x, [cur.index]: { choice: TIMEOUT, ms: limitMs, points: 0 } }));
    }, wait);
    return () => window.clearTimeout(t);
  }, [isHost, status, myAnswer, theirAnswer, cur, limitMs]);

  // Oyun sahibi: iki cevap da gelince kısa bir süre gösterip sonraki soruya geçer.
  useEffect(() => {
    if (!isHost || !reveal || !round) return;
    const t = window.setTimeout(() => {
      send("next", { seq: round.seq, index: cur.index + 1 });
      applyNext(round.seq, cur.index + 1);
    }, round.questions[cur.index]?.type === "map" ? MAP_REVEAL_MS : REVEAL_MS);
    return () => window.clearTimeout(t);
  }, [isHost, reveal, round, cur.index, send, applyNext]);

  // Rövanş: iki taraf da isteyince oyun sahibi yeni turu başlatır.
  useEffect(() => {
    if (isHost && opponent && rematch.has(me.id) && rematch.has(opponent.id)) startRound();
  }, [isHost, opponent, rematch, me.id, startRound]);

  const myTotal = total(mine);
  const theirTotal = total(theirs);
  const oppName = opponent?.name ?? "Rakip";
  // Davetle katılan taraf ayarları oda sahibinden öğrenir.
  const roundInfo: Settings = round ?? (isHost ? { game, mode, difficulty } : (opponent?.settings ?? { game, mode, difficulty }));
  const info = gameInfo(roundInfo.game);
  const settings = `${info.title} · ${regionName(roundInfo.mode)} · ${difficultyInfo(roundInfo.difficulty).label}`;
  const knowSettings = isHost || !!round || !!opponent?.settings;

  const scoreboard = (
    <div className="duel-score">
      <div className={myTotal >= theirTotal ? "lead" : ""}>
        <span className="duel-name">{me.name} (sen)</span>
        <strong>{myTotal}</strong>
      </div>
      <span className="duel-vs">VS</span>
      <div className={theirTotal >= myTotal ? "lead" : ""}>
        <span className="duel-name">{oppName}</span>
        <strong>{theirTotal}</strong>
      </div>
    </div>
  );

  const leftNotice = opponentLeft && status !== "lobby" && (
    <p className="notice">{oppName} odadan ayrıldı.</p>
  );

  const head = (backLabel: string) => (
    <div className="game-head">
      <button type="button" className="link" onClick={onExit}>{backLabel}</button>
      <span className="muted">Oda {code}</span>
    </div>
  );

  const copyLink = async () => {
    const link = duelLink(code);
    if (navigator.share) {
      try {
        await navigator.share({ title: `${info.title} düellosu`, text: `${info.title} oyununda düelloya var mısın? Oda kodu: ${code}`, url: link });
        return;
      } catch {
        // paylaşım iptal edildi: panoya kopyala
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Bağlantıyı kopyala:", link);
    }
  };

  if (status === "full" || status === "error" || status === "connecting") {
    return (
      <div className="panel game">
        {head("← Geri")}
        {status === "connecting" && <p className="muted">Odaya bağlanılıyor…</p>}
        {status === "full" && <p className="notice">Bu oda dolu. Başka bir oda kur ya da yeni bir kod iste.</p>}
        {status === "error" && <p className="notice">Odaya bağlanılamadı. İnternet bağlantını kontrol edip tekrar dene.</p>}
      </div>
    );
  }

  if (status === "lobby") {
    const ready = !!opponent && !opponentLeft;
    return (
      <div className="panel game">
        {head("← Odadan çık")}
        <h2 className="game-title">⚔️ {knowSettings ? `${info.title} düellosu` : "Düello"}</h2>
        <div className="duel-code">
          <span className="muted">Oda kodu</span>
          <strong>{code}</strong>
          <button type="button" className="game-secondary" onClick={copyLink}>
            {copied ? "Bağlantı kopyalandı ✓" : "Davet bağlantısını paylaş"}
          </button>
        </div>
        <ul className="duel-players">
          <li><span className="dot visited" /> {me.name} (sen){isHost && " · oda sahibi"}</li>
          <li className={ready ? "" : "waiting"}>
            <span className={`dot ${ready ? "visited" : "pending"}`} />
            {ready ? `${opponent!.name}${opponent!.host ? " · oda sahibi" : ""}` : "Rakip bekleniyor…"}
          </li>
        </ul>
        <p className="muted game-intro">
          {knowSettings ? `${settings}. ` : ""}İkiniz de aynı soruları aynı anda görürsünüz; doğru ve hızlı olan daha çok puan alır.
        </p>
        {isHost ? (
          <button type="button" className="primary" onClick={startRound} disabled={!ready}>
            {ready ? "Düelloyu başlat" : "Rakip bekleniyor…"}
          </button>
        ) : (
          <p className="notice">{ready ? `${oppName} düelloyu başlatınca sorular gelecek.` : "Oda sahibi bekleniyor…"}</p>
        )}
      </div>
    );
  }

  if (status === "done" && round) {
    const won = myTotal > theirTotal;
    const tie = myTotal === theirTotal;
    const wantRematch = rematch.has(me.id);
    const theyWant = !!opponent && rematch.has(opponent.id);
    return (
      <div className="panel game">
        {head("← Oyunlar")}
        <div className="game-result">
          <span className="game-result-big">{tie ? "🤝" : won ? "🏆" : "🥈"}</span>
          <strong>{tie ? "Berabere!" : won ? "Kazandın!" : `${oppName} kazandı`}</strong>
          <span className="muted">{settings}</span>
        </div>
        {scoreboard}
        <div className="duel-stats">
          <span>{correctCount(mine, round.questions)} / {round.questions.length} doğru</span>
          <span>{correctCount(theirs, round.questions)} / {round.questions.length} doğru</span>
        </div>
        {leftNotice}
        {theyWant && !wantRematch && <p className="notice">{oppName} rövanş istiyor!</p>}
        <button
          type="button"
          className="primary"
          disabled={wantRematch || opponentLeft}
          onClick={() => {
            send("rematch", { id: me.id });
            setRematch((s) => new Set(s).add(me.id));
          }}
        >
          {wantRematch ? `${oppName} bekleniyor…` : "Rövanş"}
        </button>
        <button type="button" className="game-secondary" onClick={onExit}>Odadan çık</button>
      </div>
    );
  }

  if (!q || !round) return null;
  let footer = null;
  if (reveal) {
    const fb = answerFeedback(q, myAnswer.choice, myAnswer.points);
    footer = (
      <div className={`game-feedback${fb.right ? " right" : " wrong"}`}>
        <span>
          {fb.text}
          <br />
          <small>
            {oppName}: {opponentSummary(q, theirAnswer.choice, theirAnswer.points)}
          </small>
        </span>
      </div>
    );
  } else if (myAnswer) {
    footer = <p className="muted duel-wait">{oppName} cevaplıyor…</p>;
  } else if (theirAnswer) {
    footer = <p className="muted duel-wait">{oppName} cevapladı, acele et! ⚡</p>;
  }

  return (
    <QuestionView
      q={q}
      index={cur.index}
      total={round.questions.length}
      remainingMs={remaining}
      limitMs={limitMs}
      picked={myAnswer?.choice ?? null}
      reveal={reveal}
      opponentPick={theirAnswer?.choice}
      opponentName={oppName}
      onPick={pick}
      onDraft={onDraft}
      head={
        <>
          {head("← Çık")}
          {scoreboard}
          {leftNotice}
        </>
      }
      footer={footer}
    />
  );
}

export function useDuelInvite(): [string | null, () => void] {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("duel");
    if (c) setCode(cleanRoomCode(c));
  }, []);
  const clear = useCallback(() => {
    setCode(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("duel");
    window.history.replaceState(null, "", url.toString());
  }, []);
  return useMemo(() => [code, clear], [code, clear]);
}
