"use client";

import { useCallback, useEffect, useState } from "react";
import { COUNTRIES } from "./countries";
import { orderTripPins, routeSummary } from "./route";
import { visitedPlacesByCountry } from "./stats";
import { useLocalStorage } from "./storage";
import { supabase } from "./supabase";
import { yearSummary } from "./yearSummary";
import type { Pin, Trip } from "./types";

/** Hedefin ölçtüğü şey. "places": belirli ülkelere gitmek. */
export type GoalMetric = "newCountries" | "countries" | "cities" | "continents" | "trips" | "km" | "places";

export interface TravelGoal {
  id: string;
  metric: GoalMetric;
  /** Hedef sayı ("places" için seçilen ülke sayısı). */
  target: number;
  /** Yıl; boşsa tüm zamanlar. */
  year?: number;
  /** "places" hedefinde gidilecek ülke kodları. */
  countries?: string[];
  createdAt: string;
}

export const GOAL_METRICS: { id: GoalMetric; label: string; unit: string; emoji: string }[] = [
  { id: "newCountries", label: "Yeni ülke", unit: "yeni ülke", emoji: "🌍" },
  { id: "countries", label: "Ülke", unit: "ülke", emoji: "🗺️" },
  { id: "cities", label: "Şehir / yer", unit: "şehir", emoji: "🏙️" },
  { id: "continents", label: "Kıta", unit: "kıta", emoji: "🧭" },
  { id: "trips", label: "Seyahat", unit: "seyahat", emoji: "🧳" },
  { id: "km", label: "Kilometre", unit: "km", emoji: "🛣️" },
  { id: "places", label: "Belirli ülkeler", unit: "ülke", emoji: "📍" },
];

export const metricInfo = (m: GoalMetric) => GOAL_METRICS.find((x) => x.id === m)!;

/** "2027'de 5 yeni ülke", "Tüm zamanlarda 50 ülke", "2027'de Japonya, Peru". */
export function goalTitle(g: TravelGoal) {
  const when = g.year ? `${g.year}${yearSuffix(g.year)}` : "Toplam";
  if (g.metric === "places") {
    const names = (g.countries ?? []).map((c) => COUNTRIES[c]?.[0] ?? c);
    return `${when}: ${names.join(", ")}`;
  }
  const n = g.metric === "km" ? g.target.toLocaleString("tr-TR") : g.target;
  return `${when} ${n} ${metricInfo(g.metric).unit}`;
}

/** Türkçe bulunma eki: 2027'de, 2030'da, 2026'da… */
function yearSuffix(y: number) {
  const last = y % 10;
  const tens = Math.floor(y / 10) % 10;
  // Sesli uyum son okunan sayıya göre: 0 → "on/yüz/bin" (otuz, kırk vb. dahil), diğerleri birler basamağı.
  const word = last !== 0 ? ["", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz"][last] : tens ? ["", "on", "yirmi", "otuz", "kırk", "elli", "altmış", "yetmiş", "seksen", "doksan"][tens] : "bin";
  const lastVowel = [...word].reverse().find((ch) => "aeıioöuü".includes(ch)) ?? "e";
  const back = "aıou".includes(lastVowel);
  const hard = /[çfhkpsşt]$/.test(word);
  return `'${hard ? "t" : "d"}${back ? "a" : "e"}`;
}

export interface GoalProgress {
  value: number;
  target: number;
  done: boolean;
  /** "places" hedefinde gidilen ülkeler. */
  visited?: string[];
}

/**
 * Hedefe ilerleme. trips: yalnızca gerçekleşmiş seyahatler.
 * Yıllı hedefler yıllık özetle (pin ziyaret tarihi ya da seyahat tarihi) aynı ölçüyle sayılır.
 */
export function goalProgress(g: TravelGoal, pins: Pin[], trips: Trip[]): GoalProgress {
  let value = 0;
  let visited: string[] | undefined;
  if (g.year) {
    const y = yearSummary(g.year, pins, trips);
    if (g.metric === "places") {
      const set = new Set(y.countries);
      visited = (g.countries ?? []).filter((c) => set.has(c));
      value = visited.length;
    } else {
      value = { newCountries: y.newCountries.length, countries: y.countries.length, cities: y.cities, continents: y.continents, trips: y.trips, km: y.km }[g.metric];
    }
  } else {
    const places = visitedPlacesByCountry(pins);
    const codes = [...places.keys()];
    switch (g.metric) {
      case "places":
        visited = (g.countries ?? []).filter((c) => places.has(c));
        value = visited.length;
        break;
      case "newCountries":
      case "countries":
        value = codes.filter((c) => COUNTRIES[c]?.[2] === 1).length;
        break;
      case "cities":
        value = [...places.values()].reduce((s, x) => s + x.length, 0);
        break;
      case "continents":
        value = new Set(codes.map((c) => COUNTRIES[c][1]).filter((c) => c !== "AN")).size;
        break;
      case "trips":
        value = trips.length;
        break;
      case "km":
        value = Math.round(trips.reduce((s, t) => s + routeSummary(orderTripPins(t, pins), t.travelMode).km, 0));
        break;
    }
  }
  const target = g.metric === "places" ? (g.countries?.length ?? 0) : g.target;
  return { value, target, done: target > 0 && value >= target, visited };
}

const META_KEY = "travel_goals";

/** Ziyaret hedefleri. Giriş yapılmışsa hesabın kullanıcı verisinde (ek tablo gerekmez), yoksa bu tarayıcıda. */
export function useGoals(userId: string | null) {
  const [local, setLocal] = useLocalStorage<TravelGoal[]>("tripPin.goals.v1", []);
  const [cloud, setCloud] = useState<TravelGoal[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCloud(null);
    if (!supabase || !userId) return;
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      const v = data.user?.user_metadata?.[META_KEY];
      setCloud(Array.isArray(v) ? (v as TravelGoal[]) : []);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const useCloud = !!supabase && !!userId;
  const goals = useCloud ? (cloud ?? []) : local;

  const save = useCallback(
    (next: TravelGoal[]) => {
      if (!useCloud) {
        setLocal(next);
        return;
      }
      setCloud(next);
      setError(null);
      supabase!.auth.updateUser({ data: { [META_KEY]: next } }).then(({ error: err }) => {
        if (err) setError("Hedef kaydedilemedi. İnternet bağlantını kontrol et.");
      });
    },
    [useCloud, setLocal],
  );

  return { goals, save, loaded: !useCloud || cloud !== null, error };
}
