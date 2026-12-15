"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { countryNameTr as countryNameOf, flagUrl, type Question } from "@/lib/games/engine";
import PromptView from "./Prompts";

const GuessMap = dynamic(() => import("./GuessMap"), {
  ssr: false,
  loading: () => <div className="guess-map map-loading">Harita yükleniyor…</div>,
});

/** Süre dolunca seçilen değer. */
export const TIMEOUT = "__timeout__";

/** Soru başladığından beri geçen süreye göre kalan süreyi (ms) döndürür; süre dolunca bir kez onExpire çağrılır. */
export function useCountdown(running: boolean, startedAt: number, limitMs: number, onExpire: () => void) {
  const [now, setNow] = useState(() => performance.now());
  const expire = useRef(onExpire);
  expire.current = onExpire;
  useEffect(() => {
    if (!running) return;
    let fired = false;
    setNow(performance.now());
    const id = window.setInterval(() => {
      const t = performance.now();
      setNow(t);
      if (!fired && t - startedAt >= limitMs) {
        fired = true;
        expire.current();
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [running, startedAt, limitMs]);
  return Math.min(limitMs, Math.max(0, limitMs - (now - startedAt)));
}

interface Props {
  q: Question;
  index: number;
  total: number;
  /** Kalan süre (ms); null ise süre çubuğu gösterilmez. */
  remainingMs: number | null;
  limitMs: number;
  /** Benim seçimim (TIMEOUT dahil); null ise henüz cevaplanmadı. */
  picked: string | null;
  /** Cevaplar açıklansın mı (tek kişide seçim anında; düelloda iki taraf da cevaplayınca). */
  reveal: boolean;
  /** Düelloda rakibin seçimi. */
  opponentPick?: string | null;
  opponentName?: string;
  onPick: (choice: string) => void;
  /** Haritada bul: gönderilmemiş tahmin (süre dolunca bu gönderilir). */
  onDraft?: (choice: string | null) => void;
  head: ReactNode;
  footer?: ReactNode;
}

const noop = () => {};

export default function QuestionView({
  q,
  index,
  total,
  remainingMs,
  limitMs,
  picked,
  reveal,
  opponentPick,
  opponentName,
  onPick,
  onDraft = noop,
  head,
  footer,
}: Props) {
  // Klavye: 1-4 şık seçer.
  useEffect(() => {
    if (picked || !q.choices.length) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const n = Number(e.key);
      if (n >= 1 && n <= q.choices.length) onPick(q.choices[n - 1].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked, q, onPick]);

  const secs = remainingMs === null ? null : Math.ceil(remainingMs / 1000);
  const map = q.prompt.kind === "map" ? q.prompt : null;
  return (
    <div className="panel game">
      {head}
      <div className="bar" aria-label={`Soru ${index + 1} / ${total}`}>
        <span style={{ width: `${((index + (reveal ? 1 : 0)) / total) * 100}%` }} />
      </div>
      <div className="game-progress">
        <span className="muted">Soru {index + 1} / {total}</span>
        {secs !== null && !picked && (
          <span className={`game-timer${secs <= 3 ? " low" : ""}`} aria-live="polite">⏱ {secs}</span>
        )}
      </div>
      {remainingMs !== null && !picked && (
        <div className="timer-bar">
          <span style={{ width: `${(remainingMs / limitMs) * 100}%` }} />
        </div>
      )}
      <h3 className="question-title">
        {map ? (
          <>
            📍 <strong>{map.place}</strong>, {countryNameOf(map.code)} haritada nerede?
          </>
        ) : (
          q.title
        )}
      </h3>
      {map ? (
        <GuessMap
          prompt={map}
          picked={picked}
          reveal={reveal}
          opponentPick={opponentPick}
          opponentName={opponentName}
          onDraft={onDraft}
          onPick={onPick}
        />
      ) : (
        <>
          <PromptView prompt={q.prompt} reveal={reveal} />
          <div className={`flag-options${q.choices.some((c) => c.label.length > 22) ? " wide" : ""}`}>
            {q.choices.map((c, i) => {
              let state = "";
              if (reveal) state = c.id === q.answer ? " right" : c.id === picked ? " wrong" : " dim";
              else if (c.id === picked) state = " chosen";
              else if (picked) state = " dim";
              return (
                <button key={c.id} type="button" className={`flag-option${state}`} onClick={() => onPick(c.id)} disabled={!!picked}>
                  <span className="flag-key">{i + 1}</span>
                  {c.flag && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="option-flag" src={flagUrl(c.flag)} alt="" />
                  )}
                  <span className="flag-option-name">{c.label}</span>
                  {reveal && opponentPick === c.id && (
                    <span className="opp-mark" title={`${opponentName ?? "Rakip"} bunu seçti`}>
                      {(opponentName ?? "R").slice(0, 1).toLocaleUpperCase("tr")}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
      {footer}
    </div>
  );
}
