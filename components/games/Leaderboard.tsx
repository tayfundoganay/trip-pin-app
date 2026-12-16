"use client";

import { useEffect, useState } from "react";
import type { GameId } from "@/lib/games/engine";
import { fetchLeaderboard, untilReset, type Period, type ScoreRow } from "@/lib/leaderboard";

interface Props {
  game: GameId;
  board: string;
  myId: string;
  /** Değişince tablo yeniden yüklenir (ör. yeni skor gönderildiğinde). */
  refreshKey?: number;
  limit?: number;
}

const MEDALS = ["🥇", "🥈", "🥉"];

export default function Leaderboard({ game, board, myId, refreshKey = 0, limit = 10 }: Props) {
  const [period, setPeriod] = useState<Period>("week");
  const [rows, setRows] = useState<ScoreRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [champion, setChampion] = useState<ScoreRow | null>(null);

  // Geçen haftanın birincisi (haftalık görünümde gösterilir).
  useEffect(() => {
    let cancelled = false;
    setChampion(null);
    fetchLeaderboard(game, board, "lastweek").then((r) => !cancelled && setChampion(r.rows[0] ?? null));
    return () => {
      cancelled = true;
    };
  }, [game, board]);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    fetchLeaderboard(game, board, period).then((r) => {
      if (cancelled) return;
      setRows(r.rows);
      setError(r.error);
    });
    return () => {
      cancelled = true;
    };
  }, [game, board, period, refreshKey]);

  const myIndex = rows?.findIndex((r) => r.user_id === myId) ?? -1;
  const shown = rows?.slice(0, limit) ?? [];
  const row = (r: ScoreRow, i: number) => (
    <li key={r.user_id} className={r.user_id === myId ? "me" : ""}>
      <span className="lb-rank">{MEDALS[i] ?? i + 1}</span>
      <span className="lb-name">{r.display_name}</span>
      <span className="muted lb-correct">{r.correct}/{r.total}</span>
      <strong className="lb-points">{r.points}</strong>
    </li>
  );

  return (
    <div className="leaderboard">
      <div className="lb-head">
        <strong>🏆 Liderlik tablosu</strong>
        <div className="lb-period">
          <button type="button" className={period === "week" ? "on" : ""} onClick={() => setPeriod("week")}>Bu hafta</button>
          <button type="button" className={period === "all" ? "on" : ""} onClick={() => setPeriod("all")}>Tüm zamanlar</button>
        </div>
      </div>
      {error && <p className="notice">{error}</p>}
      {!error && rows === null && <p className="muted lb-empty">Yükleniyor…</p>}
      {!error && rows?.length === 0 && (
        <p className="muted lb-empty">{period === "week" ? "Bu hafta henüz kimse oynamadı. İlk sen ol!" : "Henüz skor yok. İlk sen ol!"}</p>
      )}
      {period === "week" && !error && (
        <div className="lb-week muted">
          <span>🔄 Pazartesi sıfırlanır · {untilReset()} kaldı</span>
          {champion && (
            <span>
              👑 Geçen haftanın şampiyonu: <strong>{champion.display_name}</strong> ({champion.points})
            </span>
          )}
        </div>
      )}
      {shown.length > 0 && (
        <ol className="lb-list">
          {shown.map(row)}
          {myIndex >= limit && rows && (
            <>
              <li className="lb-gap">⋯</li>
              {row(rows[myIndex], myIndex)}
            </>
          )}
        </ol>
      )}
    </div>
  );
}
