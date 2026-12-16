import type { HomePlace, LegMode, Pin, TravelMode, Trip } from "./types";

/** İki nokta arasındaki kuş uçuşu mesafe (km). */
export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Seyahatin pinleri rota sırasıyla: kayıtlı sıra, yoksa ziyaret tarihi, sonra eklenme zamanı. */
export function orderTripPins(trip: Trip, pins: Pin[]) {
  const mine = pins.filter((p) => p.tripId === trip.id);
  const byDate = [...mine].sort(
    (a, b) => (a.visitedOn ?? "9999").localeCompare(b.visitedOn ?? "9999") || a.createdAt.localeCompare(b.createdAt),
  );
  const order = trip.pinOrder ?? [];
  if (!order.length) return byDate;
  const rank = new Map(order.map((id, i) => [id, i]));
  // Sırada olmayan (sonradan eklenen) pinler sona, tarih sırasıyla.
  return byDate
    .map((p, i) => ({ p, k: rank.get(p.id) ?? order.length + i }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.p);
}

export const MODE_LABELS: Record<TravelMode, string> = {
  auto: "Otomatik",
  car: "Araba",
  bus: "Otobüs",
  train: "Tren",
  transit: "Toplu taşıma",
  walk: "Yürüyüş",
  flight: "Uçak",
};

export const MODE_ICONS: Record<LegMode, string> = {
  car: "🚗",
  bus: "🚌",
  train: "🚆",
  transit: "🚇",
  walk: "🚶",
  flight: "✈️",
};

/** "Otomatik" modda bir bacağın ulaşım şekli mesafeye göre seçilir. */
export function legMode(km: number, mode: TravelMode = "auto"): LegMode {
  if (mode !== "auto") return mode;
  if (km < 2.5) return "walk";
  if (km < 700) return "car";
  return "flight";
}

/**
 * Tahmini yol süresi (saat). Kuş uçuşu mesafe yol kıvrımları için bir katsayıyla büyütülür;
 * uçakta havalimanı süresi için sabit bir pay eklenir. Kabaca fikir vermek içindir.
 */
export function legHours(km: number, mode: LegMode) {
  switch (mode) {
    case "walk":
      return (km * 1.25) / 4.5;
    case "car":
      return (km * 1.3) / 70;
    case "transit":
      return (km * 1.3) / 50;
    case "bus":
      return (km * 1.3) / 65;
    case "train":
      return (km * 1.15) / 90;
    case "flight":
      return km / 750 + 1;
  }
}

export interface RouteLeg {
  from: Pin;
  to: Pin;
  km: number;
  mode: LegMode;
  hours: number;
}

export interface RouteSummary {
  legs: RouteLeg[];
  km: number;
  hours: number;
}

export function routeSummary(ordered: Pin[], mode: TravelMode = "auto", legModes?: Record<string, LegMode>): RouteSummary {
  const legs: RouteLeg[] = [];
  for (let i = 1; i < ordered.length; i++) {
    const km = haversineKm(ordered[i - 1], ordered[i]);
    const m = legModes?.[ordered[i].id] ?? legMode(km, mode);
    legs.push({ from: ordered[i - 1], to: ordered[i], km, mode: m, hours: legHours(km, m) });
  }
  return { legs, km: legs.reduce((s, l) => s + l.km, 0), hours: legs.reduce((s, l) => s + l.hours, 0) };
}

export function formatKm(km: number) {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${Math.round(km).toLocaleString("tr-TR")} km`;
}

export function formatHours(h: number) {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} dk`;
  if (h < 48) {
    const hh = Math.floor(h);
    const mm = Math.round((h - hh) * 60);
    return mm ? `${hh} sa ${mm} dk` : `${hh} sa`;
  }
  return `${Math.round(h)} sa`;
}

/** Seyahatin rotasının başladığı ve bittiği yer (profildeki ana şehir ya da seyahatte seçilen). */
export function tripEnds(trip: Trip, home: HomePlace | null | undefined) {
  const pick = (v: HomePlace | "none" | undefined) => (v === "none" ? null : (v ?? home ?? null));
  return { start: pick(trip.startFrom), end: pick(trip.endAt) };
}

export const HOME_START_ID = "__home-start";
export const HOME_END_ID = "__home-end";
export const isHomeStop = (p: Pin) => p.id === HOME_START_ID || p.id === HOME_END_ID;

const homePin = (h: HomePlace, id: string): Pin => ({
  id,
  name: h.name,
  lat: h.lat,
  lng: h.lng,
  status: "visited",
  country: h.country,
  countryCode: h.countryCode,
  createdAt: "",
});

/** Rota sırasındaki duraklar, başta ve sonda ev (başlangıç/bitiş) durağıyla. Durak yoksa ev eklenmez. */
export function withHome(trip: Trip, ordered: Pin[], home: HomePlace | null | undefined): Pin[] {
  if (!ordered.length) return ordered;
  const { start, end } = tripEnds(trip, home);
  return [...(start ? [homePin(start, HOME_START_ID)] : []), ...ordered, ...(end ? [homePin(end, HOME_END_ID)] : [])];
}

/** Seyahatin rotası (ana şehirle birlikte) ve toplam km; homeKmOff ise ev bacakları km ve süreye katılmaz. */
export function tripRoute(trip: Trip, ordered: Pin[], home: HomePlace | null | undefined) {
  const stops = withHome(trip, ordered, home);
  const sum = routeSummary(stops, trip.travelMode, trip.legModes);
  const counted = trip.homeKmOff ? sum.legs.filter((l) => !isHomeStop(l.from) && !isHomeStop(l.to)) : sum.legs;
  return {
    stops,
    summary: sum,
    km: counted.reduce((s, l) => s + l.km, 0),
    hours: counted.reduce((s, l) => s + l.hours, 0),
  };
}
