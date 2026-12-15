"use client";

import type { Difficulty, QuizMode } from "./flagQuiz";
import { supabase } from "./supabase";

export interface ScoreRow {
  user_id: string;
  display_name: string;
  points: number;
  correct: number;
  total: number;
  created_at: string;
}

export type Period = "week" | "all";

/** Liderlik tablosunun anahtarı; "Gezdiğin ülkeler" herkes için farklı olduğu için sıralanmaz. */
export const boardKey = (mode: QuizMode, difficulty: Difficulty) => `${mode}:${difficulty}`;
export const isRankedMode = (mode: QuizMode) => mode !== "visited";

/** Bu haftanın başlangıcı (pazartesi 00:00, yerel saat). */
export function weekStart(now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export const TABLE_MISSING =
  "Liderlik tablosu henüz kurulmamış. Supabase'de supabase/migrations/003_quiz_scores.sql dosyasını çalıştırmak gerekiyor.";

function friendlyError(err: { code?: string; message?: string }) {
  if (err.code === "42P01" || err.code === "PGRST205" || /quiz_scores/.test(err.message ?? "")) return TABLE_MISSING;
  return "Liderlik tablosuna ulaşılamadı. İnternet bağlantını kontrol et.";
}

export async function submitScore(row: {
  board: string;
  display_name: string;
  points: number;
  correct: number;
  total: number;
  best_streak: number;
}): Promise<string | null> {
  if (!supabase) return null;
  const { error } = await supabase.from("quiz_scores").insert({ game: "flags", ...row });
  return error ? friendlyError(error) : null;
}

/** Her oyuncunun en iyi skoru, yüksekten düşüğe (eşitlikte önce yapan önde). */
export async function fetchLeaderboard(
  board: string,
  period: Period,
): Promise<{ rows: ScoreRow[]; error: string | null }> {
  if (!supabase) return { rows: [], error: null };
  let q = supabase
    .from("quiz_scores")
    .select("user_id, display_name, points, correct, total, created_at")
    .eq("game", "flags")
    .eq("board", board)
    .order("points", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1000);
  if (period === "week") q = q.gte("created_at", weekStart().toISOString());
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
