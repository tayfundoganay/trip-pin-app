import { COUNTRIES } from "./countries";
import { dreamKey } from "./dream";
import type { GeoResult } from "./geocode";
import type { DreamPlace } from "./profile";
import type { ReadyTrip } from "./readyTrips";
import type { RouteLine } from "./mapConfig";
import { haversineKm, orderTripPins, tripRoute, type RouteLeg } from "./route";
import { newId } from "./storage";
import { dateOutsideTrip } from "./stays";
import { isPlannedTrip } from "./tripComplete";
import { todayStr } from "./tripStatus";
import type { TripView } from "./tripView";
import type { HomePlace, Pin, Trip, TripPlan } from "./types";

/** Seyahatler sekmesinde "+ Yeni seyahat" ile eklenen boş seyahat. */
export function newTripFor(view: TripView): Trip {
  const dream = view === "dream";
  // Yaklaşan sekmesinde yeni seyahat bir hafta sonrasına planlanır; tarih sonradan değiştirilebilir.
  const start = view === "upcoming" ? todayStr(new Date(Date.now() + 7 * 86_400_000)) : undefined;
  return {
    id: newId(),
    title: dream ? "Hayalimdeki seyahat" : start ? "Yeni seyahat planı" : "Yeni seyahat",
    currency: "TRY",
    ...(dream ? { kind: "dream" as const } : {}),
    ...(start ? { startDate: start } : {}),
    createdAt: new Date().toISOString(),
  };
}

/** Hazır rotadan hayal seyahati ve duraklarından ona bağlı "gitmek istiyorum" pinleri. */
export function readyTripRecords(rt: ReadyTrip, plan: TripPlan): { trip: Trip; pins: Pin[] } {
  const id = newId();
  const now = new Date().toISOString();
  const trip: Trip = { id, title: plan.title, kind: "dream", templateId: rt.id, notes: plan.summary, currency: "TRY", createdAt: now };
  const country = COUNTRIES[rt.countryCode]?.[0];
  const pins = plan.days.flatMap((d) =>
    d.stops.map((s) => ({
      id: newId(),
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      status: "wishlist" as const,
      country,
      countryCode: rt.countryCode,
      note: `${d.day}. gün (${s.time_of_day}): ${s.description}`,
      tripId: id,
      createdAt: now,
    })),
  );
  return { trip, pins };
}

/**
 * Profildeki hayalindeki yerden hayal seyahati. Yer bir şehirse `linkPins` o şehri seyahate "gitmek istiyorum" pini
 * olarak bağlar; şehir zaten istek listesindeyse ve bir seyahate bağlı değilse yenisini eklemek yerine onu bağlar.
 */
export function dreamTripRecords(d: DreamPlace): { trip: Trip; linkPins: ((ps: Pin[]) => Pin[]) | null } {
  const id = newId();
  const now = new Date().toISOString();
  const trip: Trip = { id, title: `${d.name} hayali`, kind: "dream", dreamOf: dreamKey(d), currency: "TRY", createdAt: now };
  if (d.kind !== "city" || typeof d.lat !== "number" || typeof d.lng !== "number") return { trip, linkPins: null };
  const { lat, lng } = d;
  const linkPins = (ps: Pin[]) => {
    const near = ps.find((p) => p.status === "wishlist" && !p.tripId && haversineKm(p, { lat, lng }) <= 10);
    if (near) return ps.map((p) => (p.id === near.id ? { ...p, tripId: id } : p));
    const pin: Pin = {
      id: newId(),
      name: d.name,
      lat,
      lng,
      status: "wishlist",
      category: "city",
      country: COUNTRIES[d.countryCode]?.[0],
      countryCode: d.countryCode,
      tripId: id,
      createdAt: now,
    };
    return [...ps, pin];
  };
  return { trip, linkPins };
}

/**
 * Pini seyahate bağlar ya da seyahatten çıkarır. Pin başka bir seyahatteyse taşınmaz, o yerin bu seyahat için bir kopyası
 * eklenir (aynı şehir bir seyahatin sonu, diğerinin başı olabilir; eski seyahatin rotası bozulmasın). Seyahat tarihleri
 * dışında kalan varış günü taşınmaz: aksi hâlde iki seyahat arasındaki günler orada kalınmış gibi hesaplanır.
 */
export function linkPinIn(ps: Pin[], pinId: string, tid: string | undefined, trips: Trip[]): Pin[] {
  const pin = ps.find((p) => p.id === pinId);
  const target = tid ? trips.find((t) => t.id === tid) : undefined;
  if (!pin) return ps;
  const date = pin.visitedOn && target && dateOutsideTrip(target, pin.visitedOn) ? undefined : pin.visitedOn;
  // Gidilmiş bir yer henüz yapılmamış seyahate taşınmaz: anısı yerinde kalır, seyahate "gidilecek" kopyası eklenir.
  // Seyahat bitince kopya "Gittim" olur (yeniden gidilen yer).
  const planned = isPlannedTrip(target);
  if (tid && ((pin.tripId && pin.tripId !== tid) || (planned && pin.status === "visited"))) {
    const copy: Pin = {
      ...pin,
      id: newId(),
      tripId: tid,
      visitedOn: planned ? undefined : date,
      ...(planned ? { status: "wishlist" as const } : {}),
      photos: undefined,
      note: undefined,
      createdAt: new Date().toISOString(),
    };
    return [...ps, copy];
  }
  return ps.map((p) => (p.id === pinId ? { ...p, tripId: tid, visitedOn: tid ? date : p.visitedOn } : p));
}

/**
 * Aramadan seçilen yeri seyahate yeni durak olarak ekler. Planlanan (yaklaşan ya da hayal) seyahatte yer "gidilecek",
 * gerçekleşmiş seyahatte "gittim" olur. Aynı yer (1 km içinde, aynı durumda) seyahatsiz bir pin olarak zaten varsa yenisi
 * eklenmez, o pin bağlanır; seyahatte zaten varsa hiçbir şey değişmez. Dönen `pinId` eklenen ya da bağlanan pindir.
 */
export function addPlaceIn(ps: Pin[], r: GeoResult, trip: Trip, today = todayStr()): { pins: Pin[]; pinId: string; added: boolean } {
  const status = isPlannedTrip(trip, today) ? ("wishlist" as const) : ("visited" as const);
  const near = (p: Pin) => haversineKm(p, r) <= 1;
  const inTrip = ps.find((p) => p.tripId === trip.id && near(p));
  if (inTrip) return { pins: ps, pinId: inTrip.id, added: false };
  const free = ps.find((p) => !p.tripId && p.status === status && near(p));
  if (free) return { pins: ps.map((p) => (p.id === free.id ? { ...p, tripId: trip.id } : p)), pinId: free.id, added: true };
  const pin: Pin = {
    id: newId(),
    name: r.name,
    ...(r.nameEn ? { nameEn: r.nameEn } : {}),
    lat: r.lat,
    lng: r.lng,
    status,
    ...(r.category ? { category: r.category } : {}),
    country: r.country,
    countryCode: r.countryCode,
    tripId: trip.id,
    createdAt: new Date().toISOString(),
  };
  return { pins: [...ps, pin], pinId: pin.id, added: true };
}

/** Seyahatin haritadaki rota çizgisi ve durak numaraları; iki duraktan azsa çizgi yok. */
export function tripRouteLine(
  trip: Trip,
  pins: Pin[],
  home: HomePlace | null,
): { route: RouteLine | null; routeOrder: Map<string, number> | undefined; legs: RouteLeg[] } {
  const ordered = orderTripPins(trip, pins);
  // Rota ana şehirden (ya da seyahatte seçilen yerden) başlar ve orada biter.
  const { stops, summary } = tripRoute(trip, ordered, home);
  if (stops.length < 2) return { route: null, routeOrder: undefined, legs: [] };
  const line: RouteLine = {
    coords: stops.map((p) => [p.lng, p.lat]),
    flights: summary.legs.map((l) => l.mode === "flight"),
  };
  return { route: line, routeOrder: new Map(ordered.map((p, i) => [p.id, i + 1])), legs: summary.legs };
}
