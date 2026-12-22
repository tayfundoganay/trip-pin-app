"use client";

import { appUrl, supabase } from "./supabase";

/** Arkadaşlara görünen kısa profil (public_profiles tablosu, bkz. 006_social_travel.sql). */
export interface PublicProfile {
  user_id: string;
  friend_code?: string;
  name: string | null;
  avatar: string | null;
  avatar_color: string | null;
  countries: string[];
  wish_countries: string[];
  pin_count: number;
  city_count: number;
  share_activity?: boolean;
  updated_at: string;
}

export interface Friendship {
  requester: string;
  addressee: string;
  status: "pending" | "accepted";
  created_at: string;
}

export type ActivityKind = "pin_visited" | "pin_wish" | "country_new" | "trip_done" | "trip_dream" | "trip_planned";

export interface Activity {
  id: number;
  user_id: string;
  kind: ActivityKind;
  data: { name?: string; country?: string; cc?: string; title?: string };
  created_at: string;
}

const PROFILE_COLS = "user_id, name, avatar, avatar_color, countries, wish_countries, pin_count, city_count, updated_at";

/** Tablo yoksa (SQL çalıştırılmadıysa) bunu ayırt etmek için. */
export class SocialSetupError extends Error {}

function check<T>(res: { data: T; error: { code?: string; message: string } | null }): T {
  if (res.error) {
    // 42P01: tablo yok, PGRST205/PGRST202: şema önbelleğinde tablo/fonksiyon yok.
    if (["42P01", "PGRST205", "PGRST202", "42883"].includes(res.error.code ?? "")) throw new SocialSetupError(res.error.message);
    throw new Error(res.error.message);
  }
  return res.data;
}

export type ProfileSnapshot = Omit<PublicProfile, "user_id" | "friend_code" | "updated_at" | "share_activity">;

/** Kendi kısa profilini yazar (arkadaş kodu ilk eklemede veritabanında üretilir). */
export async function syncMyProfile(userId: string, p: ProfileSnapshot) {
  if (!supabase) return;
  check(
    await supabase
      .from("public_profiles")
      .upsert({ user_id: userId, ...p, updated_at: new Date().toISOString() }, { onConflict: "user_id" }),
  );
}

export async function fetchMyProfile(userId: string): Promise<PublicProfile | null> {
  if (!supabase) return null;
  const rows = check(await supabase.from("public_profiles").select("*").eq("user_id", userId).limit(1));
  return ((rows ?? [])[0] as PublicProfile | undefined) ?? null;
}

export async function setShareActivity(userId: string, on: boolean) {
  if (!supabase) return;
  check(await supabase.from("public_profiles").update({ share_activity: on }).eq("user_id", userId));
}

export async function fetchFriendships(): Promise<Friendship[]> {
  if (!supabase) return [];
  return (check(await supabase.from("friendships").select("requester, addressee, status, created_at")) ?? []) as Friendship[];
}

/**
 * Arkadaşların profillerini getirir. Bekleyen istekteki kişilerin satırı tabloda görünmez (013): onların
 * yalnızca adı ve avatarı pending_profiles ile gelir; ülke listesi ve sayılar boş kalır.
 */
export async function fetchProfiles(ids: string[]): Promise<PublicProfile[]> {
  if (!supabase || !ids.length) return [];
  const rows = (check(await supabase.from("public_profiles").select(PROFILE_COLS).in("user_id", ids)) ?? []) as PublicProfile[];
  const found = new Set(rows.map((r) => r.user_id));
  const missing = ids.filter((id) => !found.has(id));
  if (!missing.length) return rows;
  const res = await supabase.rpc("pending_profiles", { p_ids: missing });
  // 013 henüz çalıştırılmadıysa fonksiyon yoktur; tablo zaten bekleyenleri de döndürür.
  if (res.error) return rows;
  const pending = (res.data ?? []) as Pick<PublicProfile, "user_id" | "name" | "avatar" | "avatar_color">[];
  return [
    ...rows,
    ...pending.map((p) => ({ ...p, countries: [], wish_countries: [], pin_count: 0, city_count: 0, updated_at: "" })),
  ];
}

export type RequestResult = {
  status: "sent" | "accepted" | "already" | "self" | "not_found" | "rate_limited";
  name?: string | null;
  /** rate_limited: günlük istek hakkı (bkz. 015_rate_limits.sql). */
  limit?: number;
};

export async function sendFriendRequest(code: string): Promise<RequestResult> {
  if (!supabase) throw new Error("no-supabase");
  return check(await supabase.rpc("send_friend_request", { p_code: code })) as RequestResult;
}

export async function acceptFriend(requester: string, me: string) {
  if (!supabase) return;
  check(await supabase.from("friendships").update({ status: "accepted" }).eq("requester", requester).eq("addressee", me));
}

/** Arkadaşlığı ya da bekleyen isteği (hangi yönde olursa) siler. */
export async function removeFriend(other: string, me: string) {
  if (!supabase) return;
  check(
    await supabase
      .from("friendships")
      .delete()
      .or(`and(requester.eq.${me},addressee.eq.${other}),and(requester.eq.${other},addressee.eq.${me})`),
  );
}

export async function fetchFeed(userIds: string[], limit = 40): Promise<Activity[]> {
  if (!supabase || !userIds.length) return [];
  return (check(
    await supabase
      .from("activities")
      .select("id, user_id, kind, data, created_at")
      .in("user_id", userIds)
      .order("created_at", { ascending: false })
      .limit(limit),
  ) ?? []) as Activity[];
}

const recent = new Map<string, number>();

/**
 * Akışa kayıt ekler. Aynı kayıt 10 dakika içinde tekrar yazılmaz; hata olursa sessizce geçilir
 * (tablo yoksa ya da çevrimdışıysa uygulama etkilenmez).
 */
export function logActivity(kind: ActivityKind, data: Activity["data"]) {
  const db = supabase;
  if (!db) return;
  const key = `${kind}|${data.name ?? ""}|${data.cc ?? ""}|${data.title ?? ""}`;
  const now = Date.now();
  if ((recent.get(key) ?? 0) > now - 600_000) return;
  recent.set(key, now);
  db.from("activities")
    .insert({ kind, data })
    .then(
      () => {},
      () => {},
    );
}

export const friendInviteUrl = (code: string) => `${appUrl()}?friend=${encodeURIComponent(code)}`;

/** "3 dk önce" gibi göreli zaman. */
export function timeAgo(iso: string) {
  const diff = (Date.parse(iso) - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat("tr", { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 60) return "az önce";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  return new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
}
