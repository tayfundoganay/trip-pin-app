"use client";

import type { HomePlace } from "./types";
import { parseLanguages } from "./languages";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocalStorage } from "./storage";
import { supabase } from "./supabase";

/** Seyahat ilgi alanları (öneri motorunda kullanılan sabit anahtarlar). */
export type Interest =
  | "nature"
  | "history"
  | "food"
  | "beach"
  | "nightlife"
  | "art"
  | "architecture"
  | "shopping"
  | "photo"
  | "adventure"
  | "culture"
  | "romance";

export const INTERESTS: { id: Interest; label: string; emoji: string }[] = [
  { id: "nature", label: "Doğa", emoji: "🌲" },
  { id: "history", label: "Tarih", emoji: "🏛️" },
  { id: "food", label: "Yeme-içme", emoji: "🍜" },
  { id: "beach", label: "Deniz ve plaj", emoji: "🏖️" },
  { id: "nightlife", label: "Gece hayatı", emoji: "🍸" },
  { id: "art", label: "Sanat ve müze", emoji: "🎨" },
  { id: "architecture", label: "Mimari", emoji: "🏰" },
  { id: "shopping", label: "Alışveriş", emoji: "🛍️" },
  { id: "photo", label: "Manzara ve fotoğraf", emoji: "📸" },
  { id: "adventure", label: "Macera ve spor", emoji: "🧗" },
  { id: "culture", label: "Yerel kültür", emoji: "🎎" },
  { id: "romance", label: "Romantik", emoji: "💞" },
];

export const interestLabel = (i: Interest) => INTERESTS.find((x) => x.id === i)?.label ?? i;

export type Pace = "rahat" | "dengeli" | "yoğun";
/** 1: ekonomik, 2: orta, 3: konforlu. */
export type BudgetLevel = 1 | 2 | 3;
export type Companion = "solo" | "couple" | "family" | "friends";
export type Season = "spring" | "summer" | "autumn" | "winter";
export type TripLength = "short" | "medium" | "long";

export const BUDGETS: { id: BudgetLevel; label: string; hint: string }[] = [
  { id: 1, label: "Ekonomik", hint: "Hostel, sokak lezzetleri, ücretsiz gezilecek yerler" },
  { id: 2, label: "Orta", hint: "Butik otel, ara sıra güzel bir restoran" },
  { id: 3, label: "Konforlu", hint: "İyi otel, rehberli turlar, rahat ulaşım" },
];
export const PACES: { id: Pace; label: string; hint: string }[] = [
  { id: "rahat", label: "Rahat", hint: "Günde 2–3 yer, bol mola" },
  { id: "dengeli", label: "Dengeli", hint: "Günde 3 yer" },
  { id: "yoğun", label: "Yoğun", hint: "Günde 4+ yer, her şeyi görmek isterim" },
];
export const COMPANIONS: { id: Companion; label: string; emoji: string }[] = [
  { id: "solo", label: "Yalnız", emoji: "🎒" },
  { id: "couple", label: "Partnerimle", emoji: "💑" },
  { id: "family", label: "Ailemle / çocuklarla", emoji: "👨‍👩‍👧" },
  { id: "friends", label: "Arkadaşlarımla", emoji: "🧑‍🤝‍🧑" },
];
export const SEASONS: { id: Season; label: string; months: number[] }[] = [
  { id: "spring", label: "İlkbahar", months: [3, 4, 5] },
  { id: "summer", label: "Yaz", months: [6, 7, 8] },
  { id: "autumn", label: "Sonbahar", months: [9, 10, 11] },
  { id: "winter", label: "Kış", months: [12, 1, 2] },
];
export const TRIP_LENGTHS: { id: TripLength; label: string; days: [number, number] }[] = [
  { id: "short", label: "Hafta sonu (2–3 gün)", days: [1, 3] },
  { id: "medium", label: "4–6 gün", days: [4, 6] },
  { id: "long", label: "1 hafta ve üstü", days: [7, 60] },
];
export const AVATARS = ["🧭", "✈️", "🌍", "🏔️", "🏝️", "🎒", "📸", "🚲", "🚗", "⛵", "🐪", "🦉", "🐢", "🦊", "🌸", "☕"];
export const AVATAR_COLORS = ["#2563eb", "#0ea5e9", "#16a34a", "#f59e0b", "#e11d48", "#9333ea", "#334155", "#d97706"];

/** Kullanıcının profili: kişisel bilgiler ve seyahat tercihleri. */
export interface UserProfile {
  avatar?: string;
  avatarColor?: string;
  /** Memleket / yaşadığı şehir. */
  hometown?: string;
  /** Yaşadığı ülkenin ISO kodu (lib/countries.ts). */
  homeCountry?: string;
  /** Haritadaki ana şehir: seyahatler aksi belirtilmedikçe buradan başlar ve burada biter. */
  homePlace?: HomePlace;
  birthYear?: number;
  bio?: string;
  /** Konuşabildiği diller (lib/languages.ts kodları, ör. ["tr", "en"]). */
  spokenLanguages?: string[];
  /** Eski sürümde serbest metin olarak yazılan diller; okunurken spokenLanguages'a çevrilir. */
  languages?: string;
  /** Ziyaret etmeyi en çok istediği yer: bir şehir ya da bir ülke. */
  dream?: DreamPlace;
  /** Eski sürümde serbest metin olarak yazılan hayal yeri (dream seçilene kadar gösterilir). */
  dreamPlace?: string;
  interests: Interest[];
  budget?: BudgetLevel;
  pace?: Pace;
  companions?: Companion;
  seasons?: Season[];
  tripLength?: TripLength;
  /** "new": daha önce gitmediğim ülkeler öncelikli; "any": fark etmez. */
  novelty?: "new" | "any";
  updatedAt?: string;
}

/** Hayalindeki yer: ülke (kind "country") ya da şehir (kind "city", koordinatlı). */
export interface DreamPlace {
  kind: "city" | "country";
  name: string;
  countryCode: string;
  lat?: number;
  lng?: number;
}

export const EMPTY_PROFILE: UserProfile = { interests: [] };

/** Eski serbest metin alanlarını yeni yapıya çevirir (ör. "Türkçe, ingilizce" → ["tr", "en"]). */
export function normalizeProfile(p: UserProfile): UserProfile {
  if (p.spokenLanguages || !p.languages) return p;
  return { ...p, spokenLanguages: parseLanguages(p.languages) };
}

/** Tercihlerin kaçı dolduruldu (0–1); öneri kalitesini göstermek için. */
export function profileCompleteness(p: UserProfile) {
  const checks = [
    p.interests.length >= 2,
    !!p.budget,
    !!p.pace,
    !!p.companions,
    !!p.seasons?.length,
    !!p.tripLength,
    !!p.hometown,
    !!p.avatar,
  ];
  return checks.filter(Boolean).length / checks.length;
}

export const hasPreferences = (p: UserProfile) =>
  p.interests.length > 0 || !!p.budget || !!p.pace || !!p.companions || !!p.seasons?.length || !!p.tripLength;

const META_KEY = "profile";

/**
 * Profil: giriş yapılmışsa hesabın kullanıcı verisinde (her cihazdan erişilir, ek tablo gerekmez),
 * yoksa bu tarayıcıda saklanır. Görünen ad ayrıca `display_name` olarak yazılır (oyunlar da onu kullanır).
 */
export function useProfile(userId: string | null) {
  const [local, setLocal] = useLocalStorage<UserProfile>("tripPin.profile.v1", EMPTY_PROFILE);
  const [localName, setLocalName] = useLocalStorage<string>("tripPin.displayName.v1", "");
  const [cloud, setCloud] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const useCloud = !!supabase && !!userId;

  useEffect(() => {
    setCloud(null);
    if (!supabase || !userId) return;
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      const v = data.user?.user_metadata?.[META_KEY] as UserProfile | undefined;
      setCloud(v && typeof v === "object" ? { ...EMPTY_PROFILE, ...v, interests: v.interests ?? [] } : EMPTY_PROFILE);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Her çizimde yeni nesne üretmemek için sabitlenir; aksi hâlde profil formundaki taslak sürekli sıfırlanır.
  const profile = useMemo(
    () => normalizeProfile(useCloud ? (cloud ?? EMPTY_PROFILE) : { ...EMPTY_PROFILE, ...local }),
    [useCloud, cloud, local],
  );

  /** Profili kaydeder; displayName verilirse hesabın görünen adını da günceller. Hata mesajı ya da null döner. */
  const save = useCallback(
    async (next: UserProfile, displayName?: string): Promise<string | null> => {
      const p = { ...next, updatedAt: new Date().toISOString() };
      setError(null);
      if (!useCloud) {
        setLocal(p);
        if (displayName !== undefined) setLocalName(displayName);
        return null;
      }
      const prev = cloud;
      setCloud(p);
      const data: Record<string, unknown> = { [META_KEY]: p };
      if (displayName !== undefined) data.display_name = displayName;
      const { error: err } = await supabase!.auth.updateUser({ data });
      if (err) {
        setCloud(prev);
        const msg = "Profil kaydedilemedi. İnternet bağlantını kontrol edip tekrar dene.";
        setError(msg);
        return msg;
      }
      return null;
    },
    [useCloud, cloud, setLocal, setLocalName],
  );

  return { profile, save, loaded: !useCloud || cloud !== null, error, localName };
}
