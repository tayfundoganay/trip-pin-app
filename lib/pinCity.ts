import { useEffect, useMemo, useState } from "react";
import { foldText, loadCities } from "./cities";
import { fixCyprus } from "./cyprus";
import { haversineKm } from "./route";
import type { Pin } from "./types";

// Pinin hangi şehirde olduğu: müze, restoran gibi yerler "şehir" sayılmaz, bulundukları şehre yazılır.
// Şehir yerel listeden (public/data/cities.json) konuma göre bulunur; kayda yazılmaz, her açılışta hesaplanır.

export interface CityPoint {
  name: string;
  countryCode: string;
  lat: number;
  lng: number;
  population: number;
  keys: string[];
}

/** Bir şehrin kapsadığı yaklaşık yarıçap (km). */
const reach = (population: number) => (population >= 1_000_000 ? 35 : population >= 100_000 ? 15 : 8);
/** Kategorisiz pin bir şehrin bu kadar yakınındaysa o şehirde bir yer sayılır, değilse kendisi yerleşim sayılır. */
const CORE_KM = 5;
/** Merkeze çok yakın küçük ilçenin büyük şehrin önüne geçmemesi için uzaklığa eklenen pay (km²). */
const SOFTEN = 9;

/** Noktanın içinde bulunduğu şehir: menzilindeki şehirlerden nüfusu büyük ve yakın olan (Kadıköy'deki kafe → İstanbul). */
export function cityAt(p: { lat: number; lng: number; countryCode?: string }, cities: CityPoint[], maxKm = Infinity): string | undefined {
  let best: string | undefined;
  let bestScore = 0;
  for (const c of cities) {
    if (c.countryCode !== p.countryCode || Math.abs(c.lat - p.lat) > 0.4) continue;
    const km = haversineKm(c, p);
    if (km > Math.min(maxKm, reach(c.population))) continue;
    const score = c.population / (km * km + SOFTEN);
    if (score > bestScore) {
      bestScore = score;
      best = c.name;
    }
  }
  return best;
}

/** Pinin şehri. Elle yazılan şehir önceliklidir; şehir pininin şehri kendisidir. */
export function resolveCity(p: Pin, cities: CityPoint[]): string | undefined {
  if (p.city?.trim()) return p.city.trim();
  if (p.category === "city") return p.name;
  if (p.category) return cityAt(p, cities);
  // Kategorisiz pin: çoğu, haritaya dokunarak eklenmiş yerleşimlerdir.
  const key = foldText(p.name);
  const named = cities.some((c) => c.countryCode === p.countryCode && c.keys.includes(key) && haversineKm(c, p) <= 25);
  return named ? p.name : (cityAt(p, cities, CORE_KM) ?? p.name);
}

let points: Promise<CityPoint[]> | null = null;

function loadPoints() {
  points ??= loadCities()
    .then((list) =>
      list.map(({ row: [name, , countryCode, lat, lng, population], keys }) => {
        const c = fixCyprus({ countryCode, lat, lng });
        return { name, countryCode: c.countryCode, lat, lng, population, keys };
      }),
    )
    .catch((e) => {
      points = null;
      throw e;
    });
  return points;
}

/** Gezilen pinleri şehirleriyle birlikte verir. `ready`: şehir listesi gerekmiyor ya da yüklendi. */
export function usePinCities(pins: Pin[]): { pins: Pin[]; ready: boolean } {
  const needed = pins.some((p) => p.status === "visited" && p.category !== "city" && !p.city);
  const [cities, setCities] = useState<CityPoint[] | null>(null);
  useEffect(() => {
    if (!needed || cities) return;
    let cancelled = false;
    loadPoints()
      .then((c) => !cancelled && setCities(c))
      .catch(() => {}); // çevrimdışı ve önbellekte yok: şehirler bilinmeden devam edilir
    return () => {
      cancelled = true;
    };
  }, [needed, cities]);
  const resolved = useMemo(
    () => (cities ? pins.map((p) => (p.status === "visited" ? { ...p, city: resolveCity(p, cities) } : p)) : pins),
    [pins, cities],
  );
  return { pins: resolved, ready: !needed || !!cities };
}
