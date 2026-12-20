"use client";

import { useEffect, useMemo } from "react";
import type { UserProfile } from "@/lib/profile";
import { syncMyProfile, type ProfileSnapshot } from "@/lib/social";
import { visitedPlacesByCountry } from "@/lib/stats";
import type { Pin } from "@/lib/types";

interface Args {
  userId: string | null;
  displayName: string;
  profile: UserProfile;
  pins: Pin[];
  visitedCountries: string[];
  wishCountries: string[];
  /** Pinler ve profil yüklenip çevrimiçiyken eşitlenir. */
  ready: boolean;
}

/**
 * Arkadaşlara görünen profil özeti: ad, avatar, gezilen ülkeler ve sayılar (pinlerin kendisi paylaşılmaz).
 * Özet değiştikçe birkaç saniye bekleyip sunucuya yazılır.
 */
export function useProfileSync({ userId, displayName, profile, pins, visitedCountries, wishCountries, ready }: Args) {
  const snapshot = useMemo<ProfileSnapshot>(
    () => ({
      name: (displayName || "Gezgin").slice(0, 60),
      avatar: profile.avatar ?? null,
      avatar_color: profile.avatarColor ?? null,
      countries: [...visitedCountries].sort(),
      wish_countries: [...wishCountries].sort(),
      pin_count: pins.length,
      city_count: [...visitedPlacesByCountry(pins).values()].reduce((s, l) => s + l.length, 0),
    }),
    [displayName, profile.avatar, profile.avatarColor, visitedCountries, wishCountries, pins],
  );
  useEffect(() => {
    if (!userId || !ready) return;
    const key = `tripPin.profileSync.${userId}`;
    const json = JSON.stringify(snapshot);
    if (localStorage.getItem(key) === json) return;
    const t = window.setTimeout(() => {
      syncMyProfile(userId, snapshot)
        .then(() => localStorage.setItem(key, json))
        .catch(() => {});
    }, 3000);
    return () => window.clearTimeout(t);
  }, [userId, snapshot, ready]);
  return snapshot;
}
