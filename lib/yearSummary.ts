import { COUNTRIES } from "./countries";
import { dayTripBases, orderTripPins, routeSummary } from "./route";
import { cityKey, statCity } from "./stats";
import { tripStays } from "./stays";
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
  /** En çok gün geçirilen ülke; eşitlikte (ya da tarih yoksa) en çok yer gezilen. */
  topCountry: string | null;
  /** O ülkede bu yıl geçirilen gün; tarihlerden hesaplanamıyorsa 0. */
  topCountryDays: number;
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

/** from–until arasındaki günler (iki uç dahil). */
function eachDay(from: string, until: string) {
  const out: string[] = [];
  for (let d = Date.parse(from); d <= Date.parse(until); d += 86_400_000) out.push(new Date(d).toISOString().slice(0, 10));
  return out;
}

/**
 * Ülke başına o yıl geçirilen takvim günü. Tek ülkeli seyahatte seyahatin bütün günleri, çok ülkelide durakların kalış
 * aralıkları sayılır; ülke değiştirilen gün iki ülkeye de yazılır, aynı gün aynı ülkeye bir kez yazılır.
 */
export function countryDays(year: number, pins: Pin[], trips: Trip[]): Map<string, number> {
  const days = new Map<string, Set<string>>();
  const add = (code: string | undefined, from: string, until = from) => {
    if (!code || !COUNTRIES[code]) return;
    const set = days.get(code) ?? new Set<string>();
    for (const d of eachDay(from, until)) if (yearOf(d) === year) set.add(d);
    days.set(code, set);
  };
  const tripIds = new Set(trips.map((t) => t.id));
  for (const p of pins) {
    if (p.status === "visited" && p.visitedOn && !tripIds.has(p.tripId ?? "")) add(p.countryCode, p.visitedOn);
  }
  for (const t of trips) {
    const stops = orderTripPins(t, pins);
    const visited = stops.filter((p) => p.status === "visited");
    const start = t.startDate ?? t.endDate;
    const codes = new Set(stops.map((p) => p.countryCode).filter(Boolean));
    if (start && codes.size === 1) {
      if (visited.length) add(visited[0].countryCode, start, t.endDate ?? start);
      continue;
    }
    const stays = tripStays(t, stops);
    const bases = dayTripBases(t, stops);
    // Aynı gün birden çok ülke varsa (ör. aktarma) kalış, rotada o günün son durağının ülkesine yazılır.
    const lastOfDay = new Map<string, string | undefined>();
    for (const p of stops) if (stays.has(p.id) && !bases.has(p.id)) lastOfDay.set(p.visitedOn!, p.countryCode);
    for (const p of visited) {
      const s = stays.get(p.id);
      if (s) add(p.countryCode, s.from, !bases.has(p.id) && lastOfDay.get(s.from) === p.countryCode ? s.until : s.from);
    }
  }
  return new Map([...days].map(([c, set]) => [c, set.size]));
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
    const city = statCity(p);
    if (city) s.add(cityKey(city));
    perCountry.set(p.countryCode, s);
  }
  const countries = [...perCountry.keys()].sort((a, b) => perCountry.get(b)!.size - perCountry.get(a)!.size);
  // countries yer sayısına göre sıralı ve sıralama kararlı: gün eşitse yeri çok olan önde kalır.
  const spent = countryDays(year, pins, trips);
  const daysIn = (c: string) => spent.get(c) ?? 0;
  const topCountry = [...countries].sort((a, b) => daysIn(b) - daysIn(a))[0] ?? null;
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
    topCountry,
    topCountryDays: topCountry ? daysIn(topCountry) : 0,
  };
}
