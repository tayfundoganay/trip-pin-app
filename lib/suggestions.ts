"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchFriendships, fetchProfiles, type PublicProfile } from "./social";
import { supabase } from "./supabase";
import type { Pin, PinCategory } from "./types";

/** Arkadaşın önerdiği yer (place_suggestions tablosu, bkz. 016_place_suggestions.sql). */
export interface PlaceSuggestion {
  id: number;
  sender: string;
  place: { name: string; nameEn?: string; lat: number; lng: number; category?: PinCategory; country?: string; countryCode?: string };
  message: string | null;
  created_at: string;
}

export type SuggestResult = { status: "sent" | "already" | "not_friend" | "invalid" | "rate_limited"; limit?: number };

/** Öneriye pinin yalnızca yeri girer; notu, fotoğrafları, tarihi ve puanı paylaşılmaz. */
export async function suggestPlace(friendId: string, pin: Pin, message: string): Promise<SuggestResult> {
  if (!supabase) throw new Error("no-supabase");
  const { name, nameEn, lat, lng, category, country, countryCode } = pin;
  const { data, error } = await supabase.rpc("suggest_place", {
    p_friend: friendId,
    p_place: { name, nameEn, lat, lng, category, country, countryCode },
    p_message: message.trim() || null,
  });
  if (error) throw error;
  return data as SuggestResult;
}

/** Kabul edilmiş arkadaşların profilleri. */
export async function fetchFriends(me: string): Promise<PublicProfile[]> {
  const links = (await fetchFriendships()).filter((f) => f.status === "accepted");
  const list = await fetchProfiles(links.map((f) => (f.requester === me ? f.addressee : f.requester)));
  return list.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "tr"));
}

/** Bana gelen öneriler. Tablo yoksa (016 çalıştırılmadıysa) ya da çevrimdışıysa sessizce boş kalır. */
export function useSuggestions(userId: string | null, online: boolean) {
  const [items, setItems] = useState<PlaceSuggestion[]>([]);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    if (!supabase || !userId) return setItems([]);
    const { data, error } = await supabase
      .from("place_suggestions")
      .select("id, sender, place, message, created_at")
      .eq("recipient", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (!error) setItems((data ?? []) as PlaceSuggestion[]);
  }, [userId]);
  useEffect(() => {
    if (online) reload().catch(() => {});
  }, [reload, online]);
  /** Öneriyi listeden kaldırır (eklenince ya da istenmeyince); silinemezse geri gelir. */
  const dismiss = useCallback(
    async (id: number) => {
      if (!supabase) return;
      setFailed(false);
      setItems((l) => l.filter((x) => x.id !== id));
      const { error } = await supabase.from("place_suggestions").delete().eq("id", id);
      if (error) {
        setFailed(true);
        reload().catch(() => {});
      }
    },
    [reload],
  );
  return { items, reload, dismiss, failed };
}
