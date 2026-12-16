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

export const AGAIN_PREFIX = "__again-";
/** Aynı yere yeniden uğrama durağı mı (pin değil, seyahatteki bir pinin kopyası)? */
export const isRevisit = (p: Pin | string) => (typeof p === "string" ? p : p.id).startsWith(AGAIN_PREFIX);
/** Durağın gerçek pin kimliği (yeniden uğramada asıl pin). */
export function realPinId(trip: Trip, id: string) {
  if (!isRevisit(id)) return id;
  const rid = id.slice(AGAIN_PREFIX.length);
  return trip.revisits?.find((r) => r.id === rid)?.pinId ?? id;
}

/** Seyahatin pinleri ve yeniden uğranan yerlerin durakları (rota sırası olmadan). */
export function tripStops(trip: Trip, pins: Pin[]): Pin[] {
  const mine = pins.filter((p) => p.tripId === trip.id);
  if (!trip.revisits?.length) return mine;
  const byId = new Map(mine.map((p) => [p.id, p]));
  const again = trip.revisits.flatMap((r): Pin[] => {
    const p = byId.get(r.pinId);
    return p ? [{ ...p, id: AGAIN_PREFIX + r.id, visitedOn: r.visitedOn, photos: undefined, note: undefined, createdAt: r.addedAt }] : [];
  });
  return [...mine, ...again];
}

/** Seyahatin pinleri rota sırasıyla: kayıtlı sıra, yoksa ziyaret tarihi, sonra eklenme zamanı. */
export function orderTripPins(trip: Trip, pins: Pin[]) {
  const mine = tripStops(trip, pins);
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
    const m = legModes?.[legKey(ordered[i])] ?? legMode(km, mode);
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

export const BACK_PREFIX = "__back-";
/** Günübirlik gezi sonrası üsse dönüş durağı (rotadaki sanal durak). */
export const isBackStop = (p: Pin) => p.id.startsWith(BACK_PREFIX);
/** Bir bacağın ulaşımının kaydedildiği anahtar: dönüş bacağı gidişle aynı ulaşımı kullanır. */
export const legKey = (p: Pin) => (isBackStop(p) ? p.id.slice(BACK_PREFIX.length) : p.id);
/** Ev ya da dönüş gibi sanal (pin olmayan) durak mı? */
export const isVirtualStop = (p: Pin) => isHomeStop(p) || isBackStop(p);

/**
 * Geçerli günübirlik duraklar: durak id'si → üs pini. Üs bu seyahatte olmalı ve kendisi günübirlik olmamalı.
 * (Üs seyahatten çıkarılırsa durak yeniden normal durak sayılır.)
 */
export function dayTripBases(trip: Trip, pins: Pin[]): Map<string, Pin> {
  const out = new Map<string, Pin>();
  const map = trip.dayTrips;
  if (!map) return out;
  const byId = new Map(pins.map((p) => [p.id, p]));
  for (const [id, baseId] of Object.entries(map)) {
    const base = byId.get(baseId);
    if (id === baseId || !byId.has(id) || !base || map[baseId]) continue;
    out.set(id, base);
  }
  return out;
}

/** Bir durağı günübirlik yapar (üs verilirse) ya da kalınan yere çevirir. Bu durağa bağlı günübirlikler çözülür. */
export function setDayTrip(trip: Trip, pinId: string, baseId: string | null): Trip["dayTrips"] {
  const next: Record<string, string> = { ...(trip.dayTrips ?? {}) };
  if (baseId) {
    next[pinId] = baseId;
    for (const [k, v] of Object.entries(next)) if (v === pinId) delete next[k];
  } else delete next[pinId];
  return Object.keys(next).length ? next : undefined;
}

/** Günübirlik duraklardan sonra üsse dönüşü ekler: Üsküp → Kalkandelen → Üsküp (dönüş) → Priştine. */
export function withReturns(trip: Trip, ordered: Pin[]): Pin[] {
  const bases = dayTripBases(trip, ordered);
  if (!bases.size) return ordered;
  const out: Pin[] = [];
  ordered.forEach((p, i) => {
    out.push(p);
    const base = bases.get(p.id);
    if (base && ordered[i + 1]?.id !== base.id) out.push({ ...base, id: BACK_PREFIX + p.id, photos: undefined });
  });
  return out;
}

/**
 * Elle sıralanmış rotada bir durağın tarihi değişince onu yeni tarihine uyan yere taşır; diğerlerinin sırası korunur.
 * Tarih silinirse yeri değişmez.
 */
export function placeByDate(ordered: Pin[], id: string, date: string | undefined): string[] {
  const ids = ordered.map((p) => p.id);
  if (!date) return ids;
  const rest = ordered.filter((p) => p.id !== id);
  let at = 0;
  rest.forEach((p, i) => {
    if (p.visitedOn && p.visitedOn <= date) at = i + 1;
  });
  // Aynı gün ya da daha önceki tarihli son durağın hemen arkasına; tarihsiz ara duraklar araya girmez.
  const out = rest.map((p) => p.id);
  out.splice(at, 0, id);
  return out;
}

/** Tarihi kendinden önceki bir durağın tarihinden erken olan duraklar (elle sıralamada uyarı için). */
export function outOfDateOrder(ordered: Pin[]): Set<string> {
  const bad = new Set<string>();
  let max = "";
  for (const p of ordered) {
    if (!p.visitedOn) continue;
    if (p.visitedOn < max) bad.add(p.id);
    else max = p.visitedOn;
  }
  return bad;
}

/** Rota sırasındaki duraklar, başta ve sonda ev (başlangıç/bitiş) durağıyla. Durak yoksa ev eklenmez. */
export function withHome(trip: Trip, ordered: Pin[], home: HomePlace | null | undefined): Pin[] {
  if (!ordered.length) return ordered;
  const { start, end } = tripEnds(trip, home);
  return [...(start ? [homePin(start, HOME_START_ID)] : []), ...ordered, ...(end ? [homePin(end, HOME_END_ID)] : [])];
}

/** Seyahatin rotası (ana şehirle birlikte) ve toplam km; homeKmOff ise ev bacakları km ve süreye katılmaz. */
export function tripRoute(trip: Trip, ordered: Pin[], home: HomePlace | null | undefined) {
  const stops = withHome(trip, withReturns(trip, ordered), home);
  const sum = routeSummary(stops, trip.travelMode, trip.legModes);
  const counted = trip.homeKmOff ? sum.legs.filter((l) => !isHomeStop(l.from) && !isHomeStop(l.to)) : sum.legs;
  return {
    stops,
    summary: sum,
    km: counted.reduce((s, l) => s + l.km, 0),
    hours: counted.reduce((s, l) => s + l.hours, 0),
  };
}
