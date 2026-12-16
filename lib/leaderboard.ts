"use client";

import type { Difficulty, GameId, QType, RegionMode } from "./games/engine";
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

export const SESSION_MISSING =
  "Liderlik tablosu güncelleniyor: bu tur sıralamaya girmeyecek. (Supabase'de supabase/migrations/011_quiz_sessions.sql ve 012_quiz_bank.sql çalıştırılmalı.)";

function sessionError(err: { code?: string; message?: string }) {
  const m = err.message ?? "";
  // Fonksiyon ya da tablo yok: 011/012 henüz çalıştırılmamış.
  if (err.code === "PGRST202" || err.code === "42883" || err.code === "42P01" || /quiz_invalid: geçersiz oyun/.test(m)) return SESSION_MISSING;
  if (/quiz_rate_limit/.test(m)) return "Son bir saatte çok fazla tur oynadın; bu tur sıralamaya girmeyecek.";
  if (/quiz_session: oturumun süresi doldu/.test(m)) return "Tur çok uzun sürdü; skor liderlik tablosuna gönderilmedi.";
  if (/quiz_/.test(m)) return "Skor doğrulanamadı; bu tur sıralamaya girmedi.";
  return friendlyError(err);
}

/** Sunucunun seçtiği soru: tür, ülke ve öğe sırası (bkz. lib/games/bank.ts). */
export interface ServerQuestion {
  type: QType;
  country: string;
  variant: number;
}

export interface ServerResult {
  points: number;
  correct: number;
  total: number;
  best_streak: number;
}

/**
 * Sıralamalı tur: sorular sunucuda seçilir, her cevap sunucuda puanlanır, skoru sunucu yazar.
 * İstekler sırayla gönderilir (cevaplar sunucuya soru sırasıyla ulaşmalı); oyunu bekletmez.
 */
export class RankedSession {
  private chain: Promise<unknown> = Promise.resolve();
  private error: string | null = null;

  private constructor(readonly id: string, readonly questions: ServerQuestion[]) {}

  static async start(game: GameId, board: string): Promise<{ session: RankedSession | null; error: string | null }> {
    if (!supabase) return { session: null, error: null };
    const { data, error } = await supabase.rpc("quiz_start", { p_game: game, p_board: board });
    if (error) return { session: null, error: sessionError(error) };
    const d = data as { session: string; questions: ServerQuestion[] };
    return { session: new RankedSession(d.session, d.questions), error: null };
  }

  private call(fn: string, args: Record<string, unknown>) {
    const run = this.chain.then(async () => {
      if (this.error || !supabase) return null;
      const { data, error } = await supabase.rpc(fn, args);
      if (error) this.error = sessionError(error);
      return error ? null : data;
    });
    this.chain = run;
    return run;
  }

  /** Soru ekrana geldi: sunucu süreyi buradan ölçer. */
  show(index: number) {
    void this.call("quiz_show", { p_session: this.id, p_index: index });
  }

  answer(index: number, choice: string, elapsedMs: number) {
    void this.call("quiz_answer", { p_session: this.id, p_index: index, p_choice: choice, p_ms: Math.max(0, Math.round(elapsedMs)) });
  }

  /** Turu bitirir; skor sunucunun hesapladığı haliyle liderlik tablosuna yazılır. */
  async finish(displayName: string): Promise<{ result: ServerResult | null; error: string | null }> {
    const data = (await this.call("quiz_finish", { p_session: this.id, p_display_name: displayName })) as ServerResult | null;
    return { result: data, error: data ? null : (this.error ?? "Skor doğrulanamadı; bu tur sıralamaya girmedi.") };
  }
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
