"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { countryNameTr, flagUrl, type FlagQuestion } from "@/lib/flagQuiz";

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
  q: FlagQuestion;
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
  onPick: (code: string) => void;
  head: ReactNode;
  footer?: ReactNode;
}

export default function FlagQuestionView({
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
  head,
  footer,
}: Props) {
  // Klavye: 1-4 şık seçer.
  useEffect(() => {
    if (picked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const n = Number(e.key);
      if (n >= 1 && n <= q.options.length) onPick(q.options[n - 1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked, q, onPick]);

  const secs = remainingMs === null ? null : Math.ceil(remainingMs / 1000);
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
      <div className="flag-frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={q.code} src={flagUrl(q.code)} alt="Hangi ülkenin bayrağı?" />
      </div>
      <div className="flag-options">
        {q.options.map((code, i) => {
          let state = "";
          if (reveal) state = code === q.code ? " right" : code === picked ? " wrong" : " dim";
          else if (code === picked) state = " chosen";
          else if (picked) state = " dim";
          return (
            <button key={code} type="button" className={`flag-option${state}`} onClick={() => onPick(code)} disabled={!!picked}>
              <span className="flag-key">{i + 1}</span>
              <span className="flag-option-name">{countryNameTr(code)}</span>
              {reveal && opponentPick === code && (
                <span className="opp-mark" title={`${opponentName ?? "Rakip"} bunu seçti`}>
                  {(opponentName ?? "R").slice(0, 1).toLocaleUpperCase("tr")}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {footer}
    </div>
  );
}
