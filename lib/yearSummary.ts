import { COUNTRIES } from "./countries";
import { orderTripPins, routeSummary } from "./route";
import type { Pin, Trip } from "./types";

export interface YearSummary {
  year: number;
  countries: string[];
  /** Bu yıl ilk kez gidilen ülkeler. */
  newCountries: string[];
  continents: number;
  cities: number;
  trips: number;
  days: number;
  km: number;
  photos: number;
  /** En çok yer gezilen ülke. */
  topCountry: string | null;
}

const yearOf = (d?: string) => (d ? Number(d.slice(0, 4)) || null : null);

/** Pinin yılı: ziyaret tarihi, yoksa bağlı seyahatin başlangıcı. */
function pinYear(p: Pin, trips: Map<string, Trip>) {
  return yearOf(p.visitedOn) ?? yearOf(trips.get(p.tripId ?? "")?.startDate ?? trips.get(p.tripId ?? "")?.endDate);
}

/** Verisi olan yıllar (yeniden eskiye). */
export function summaryYears(pins: Pin[], trips: Trip[]) {
  const byId = new Map(trips.map((t) => [t.id, t]));
  const ys = new Set<number>();
  for (const p of pins) if (p.status === "visited") {
    const y = pinYear(p, byId);
    if (y) ys.add(y);
  }
  for (const t of trips) {
    const y = yearOf(t.startDate ?? t.endDate);
    if (y) ys.add(y);
  }
  return [...ys].sort((a, b) => b - a);
}

/** Bir yılın özeti. trips: yalnızca gerçekleşmiş seyahatler. */
export function yearSummary(year: number, pins: Pin[], trips: Trip[]): YearSummary {
  const byId = new Map(trips.map((t) => [t.id, t]));
  const visited = pins.filter((p) => p.status === "visited");
  const firstYear = new Map<string, number>();
  for (const p of visited) {
    const y = pinYear(p, byId);
    if (!y || !p.countryCode || !COUNTRIES[p.countryCode]) continue;
    firstYear.set(p.countryCode, Math.min(firstYear.get(p.countryCode) ?? Infinity, y));
  }
  const inYear = visited.filter((p) => pinYear(p, byId) === year);
  const perCountry = new Map<string, Set<string>>();
  for (const p of inYear) {
    if (!p.countryCode || !COUNTRIES[p.countryCode]) continue;
    const s = perCountry.get(p.countryCode) ?? new Set<string>();
    s.add(p.name.trim().toLocaleLowerCase("tr"));
    perCountry.set(p.countryCode, s);
  }
  const countries = [...perCountry.keys()].sort((a, b) => perCountry.get(b)!.size - perCountry.get(a)!.size);
  const yTrips = trips.filter((t) => yearOf(t.startDate ?? t.endDate) === year);
  const days = yTrips.reduce((s, t) => {
    if (!t.startDate || !t.endDate) return s + (t.startDate ? 1 : 0);
    const n = Math.round((Date.parse(t.endDate) - Date.parse(t.startDate)) / 86_400_000) + 1;
    return s + Math.max(1, n);
  }, 0);
  const km = yTrips.reduce((s, t) => s + routeSummary(orderTripPins(t, pins), t.travelMode).km, 0);
  return {
    year,
    countries,
    newCountries: countries.filter((c) => firstYear.get(c) === year),
    continents: new Set(countries.map((c) => COUNTRIES[c][1]).filter((c) => c !== "AN")).size,
    cities: [...perCountry.values()].reduce((s, x) => s + x.size, 0),
    trips: yTrips.length,
    days,
    km: Math.round(km),
    photos: inYear.reduce((s, p) => s + (p.photos?.length ?? 0), 0),
    topCountry: countries[0] ?? null,
  };
}
