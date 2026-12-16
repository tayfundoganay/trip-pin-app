// Profildeki "hayalindeki yer"in uygulamada kullanımı:
// - Öneriler: o ülkedeki (şehirse o şehrin çevresindeki) hazır rotalar puan ve "neden" kazanır (lib/recommend.ts).
// - Profil: hayalin için uygun hazır rotalar, gidip gitmediğin, ana şehrine uzaklığı ve tek dokunuşla hayal seyahati.
// - Hedefler: hayalindeki ülke tek dokunuşla "Belirli ülkeler" hedefi olur (components/TravelGoals.tsx).

import { COUNTRIES } from "./countries";
import type { DreamPlace } from "./profile";
import type { ReadyTrip } from "./readyTrips";
import { haversineKm } from "./route";
import type { Pin } from "./types";

/** Şehir hayalinde, rotanın bu kadar yakınından geçmesi "hayalindeki yerde" sayılır. */
export const DREAM_CITY_KM = 60;

/** Hayal seyahatini hayalindeki yere bağlamak için anahtar. */
export const dreamKey = (d: DreamPlace) => `${d.kind}:${d.countryCode}:${d.name}`;

/** "Kyoto, Japonya" ya da "Japonya". */
export function dreamLabel(d: DreamPlace) {
  const country = COUNTRIES[d.countryCode]?.[0];
  return d.kind === "city" && country ? `${d.name}, ${country}` : d.name;
}

const hasPoint = (d: DreamPlace): d is DreamPlace & { lat: number; lng: number } => typeof d.lat === "number" && typeof d.lng === "number";

/** Hazır rotanın hayalindeki yerle ilişkisi: "city" (şehrin kendisinden geçiyor), "country" (aynı ülke) ya da null. */
export function dreamMatch(rt: ReadyTrip, d: DreamPlace | undefined): "city" | "country" | null {
  if (!d || rt.countryCode !== d.countryCode) return null;
  if (d.kind === "city" && hasPoint(d)) {
    const near = rt.plan.days.some((day) => day.stops.some((s) => haversineKm(s, d) <= DREAM_CITY_KM));
    return near ? "city" : "country";
  }
  return "country";
}

/** Hayalindeki yere gittin mi? Ülkeyse o ülkede, şehirse şehrin yakınında "gittim" pinin varsa. */
export function dreamVisited(d: DreamPlace, visitedPins: Pin[]) {
  if (d.kind === "city" && hasPoint(d)) return visitedPins.some((p) => haversineKm(p, d) <= 30);
  return visitedPins.some((p) => p.countryCode === d.countryCode);
}

/** Ana şehirden kuş uçuşu uzaklık (km); hesaplanamıyorsa null. */
export function dreamDistanceKm(d: DreamPlace, home?: { lat: number; lng: number }) {
  if (!home || !hasPoint(d)) return null;
  return Math.round(haversineKm(home, d));
}
