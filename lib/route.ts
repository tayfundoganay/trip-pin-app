import type { Pin, TravelMode, Trip } from "./types";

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
  transit: "Toplu taşıma",
  walk: "Yürüyüş",
  flight: "Uçak",
};

export const MODE_ICONS: Record<Exclude<TravelMode, "auto">, string> = {
  car: "🚗",
  transit: "🚆",
  walk: "🚶",
  flight: "✈️",
};

/** "Otomatik" modda bir bacağın ulaşım şekli mesafeye göre seçilir. */
export function legMode(km: number, mode: TravelMode = "auto"): Exclude<TravelMode, "auto"> {
  if (mode !== "auto") return mode;
  if (km < 2.5) return "walk";
  if (km < 700) return "car";
  return "flight";
}

/**
 * Tahmini yol süresi (saat). Kuş uçuşu mesafe yol kıvrımları için bir katsayıyla büyütülür;
 * uçakta havalimanı süresi için sabit bir pay eklenir. Kabaca fikir vermek içindir.
 */
export function legHours(km: number, mode: Exclude<TravelMode, "auto">) {
  switch (mode) {
    case "walk":
      return (km * 1.25) / 4.5;
    case "car":
      return (km * 1.3) / 70;
    case "transit":
      return (km * 1.3) / 50;
    case "flight":
      return km / 750 + 1;
  }
}

export interface RouteLeg {
  from: Pin;
  to: Pin;
  km: number;
  mode: Exclude<TravelMode, "auto">;
  hours: number;
}

export interface RouteSummary {
  legs: RouteLeg[];
  km: number;
  hours: number;
}

export function routeSummary(ordered: Pin[], mode: TravelMode = "auto"): RouteSummary {
  const legs: RouteLeg[] = [];
  for (let i = 1; i < ordered.length; i++) {
    const km = haversineKm(ordered[i - 1], ordered[i]);
    const m = legMode(km, mode);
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
