"use client";

import type { Difficulty, GameId, RegionMode } from "./games/engine";
import { supabase } from "./supabase";

export interface ScoreRow {
  user_id: string;
  display_name: string;
  points: number;
  correct: number;
  total: number;
  created_at: string;
}

export type Period = "week" | "lastweek" | "all";

/** Liderlik tablosunun anahtarı; "Gezdiğin ülkeler" herkes için farklı olduğu için sıralanmaz. */
export const boardKey = (mode: RegionMode, difficulty: Difficulty) => `${mode}:${difficulty}`;
export const isRankedMode = (mode: RegionMode) => mode !== "visited";

/** Bu haftanın başlangıcı (pazartesi 00:00, yerel saat). */
export function weekStart(now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** Haftalık tablonun sıfırlanmasına kalan süre, ör. "2 gün 5 saat". */
export function untilReset(now = new Date()) {
  const next = weekStart(now);
  next.setDate(next.getDate() + 7);
  const mins = Math.max(0, Math.round((next.getTime() - now.getTime()) / 60000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  if (d > 0) return `${d} gün${h ? ` ${h} saat` : ""}`;
  if (h > 0) return `${h} saat`;
  return `${mins % 60} dakika`;
}

export const TABLE_MISSING =
  "Liderlik tablosu henüz kurulmamış. Supabase'de supabase/migrations/003_quiz_scores.sql dosyasını çalıştırmak gerekiyor.";
export const GAMES_MISSING =
  "Bu oyunun liderlik tablosu henüz açılmamış. Supabase'de supabase/migrations/004_more_games.sql dosyasını çalıştırmak gerekiyor.";

function friendlyError(err: { code?: string; message?: string }) {
  if (err.code === "23514" && /game/.test(err.message ?? "")) return GAMES_MISSING;
  if (err.code === "42P01" || err.code === "PGRST205" || /quiz_scores/.test(err.message ?? "")) return TABLE_MISSING;
  return "Liderlik tablosuna ulaşılamadı. İnternet bağlantını kontrol et.";
}

export async function submitScore(row: {
  game: GameId;
  board: string;
  display_name: string;
  points: number;
  correct: number;
  total: number;
  best_streak: number;
}): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase.from("quiz_scores").insert(row);
  return error ? friendlyError(error) : null;
}

/** Her oyuncunun en iyi skoru, yüksekten düşüğe (eşitlikte önce yapan önde). */
export async function fetchLeaderboard(
  game: GameId,
  board: string,
  period: Period,
): Promise<{ rows: ScoreRow[]; error: string | null }> {
  if (!supabase) return { rows: [], error: null };
  let q = supabase
    .from("quiz_scores")
    .select("user_id, display_name, points, correct, total, created_at")
    .eq("game", game)
    .eq("board", board)
    .order("points", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1000);
  if (period === "week") q = q.gte("created_at", weekStart().toISOString());
  if (period === "lastweek") {
    const end = weekStart();
    const start = new Date(end);
    start.setDate(start.getDate() - 7);
    q = q.gte("created_at", start.toISOString()).lt("created_at", end.toISOString());
  }
  const { data, error } = await q;
  if (error) return { rows: [], error: friendlyError(error) };
  const seen = new Set<string>();
  const rows: ScoreRow[] = [];
  for (const r of (data ?? []) as ScoreRow[]) {
    if (seen.has(r.user_id)) continue;
    seen.add(r.user_id);
    rows.push(r);
  }
  return { rows, error: null };
}

/** Liderlik tablosunda ve düelloda görünen ad (hesabın kullanıcı verisinde saklanır). */
export async function saveDisplayName(name: string): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase.auth.updateUser({ data: { display_name: name } });
  return error ? "Ad kaydedilemedi, tekrar dene." : null;
}

export const cleanName = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 24);

/** Hesapta ad yoksa e-postanın baş kısmı. */
export const defaultName = (u: { displayName?: string; email: string }) =>
  cleanName(u.displayName || u.email.split("@")[0] || "Gezgin");
