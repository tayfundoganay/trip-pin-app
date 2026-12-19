import type { Pin, Trip } from "./types";
import { todayStr, tripStatus } from "./tripStatus";

/**
 * Henüz gidilmemiş (hayal ya da yaklaşan) seyahat mi? Bunlara yalnızca "gidilecek yer" eklenir:
 * gidilmemiş bir yer "Gittim" pini olup istatistiklere girmesin. Devam eden seyahatte ikisi de olur.
 */
export function isPlannedTrip(t: Trip | null | undefined, today = todayStr()) {
  if (!t) return false;
  const s = tripStatus(t, today);
  return s === "dream" || s === "upcoming";
}

/** Aynı yer mi? İstatistikteki gibi ülke + ad (büyük/küçük harf ve boşluk farkı yok sayılır). */
const placeKey = (p: Pin) => `${p.countryCode ?? p.country ?? ""}|${p.name.trim().toLocaleLowerCase("tr")}`;

export interface FinishedTrip {
  trip: Trip;
  /** Bu seyahatle "Gittim" olan yerler. */
  added: Pin[];
  /** Bunlardan ilk kez gidilenler (başka bir "Gittim" pini olmayanlar). */
  firstTime: Pin[];
}

/**
 * Tarihi geçen planlı seyahatleri tamamlar. Yaklaşan ya da devam eden seyahate `autoVisit` işareti konur; işaretli seyahat
 * bitince bağlı "gidilecek" yerleri "Gittim" olur ve işaret kalkar. İşaret, bu özellikten önce biten seyahatlerdeki
 * bilerek bırakılmış "gitmek istiyorum" yerlerine dokunmamak içindir.
 *
 * Değişiklik yoksa null döner.
 */
export function completeDueTrips(
  trips: Trip[],
  pins: Pin[],
  today = todayStr(),
): { trips: Trip[]; pins: Pin[]; finished: FinishedTrip[] } | null {
  const toMark = new Set<string>();
  const toFinish = new Set<string>();
  for (const t of trips) {
    const s = tripStatus(t, today);
    if (!t.autoVisit && (s === "upcoming" || s === "ongoing")) toMark.add(t.id);
    else if (t.autoVisit && s === "done") toFinish.add(t.id);
  }
  if (!toMark.size && !toFinish.size) return null;

  // Bu seyahatlerden önce zaten gidilmiş yerler: "ilk kez" sayımı için.
  const visitedBefore = new Set(pins.filter((p) => p.status === "visited").map(placeKey));
  const finished: FinishedTrip[] = [];
  const nextPins = pins.map((p) => {
    if (!p.tripId || !toFinish.has(p.tripId) || p.status !== "wishlist") return p;
    const done: Pin = { ...p, status: "visited" };
    let f = finished.find((x) => x.trip.id === p.tripId);
    if (!f) {
      f = { trip: trips.find((t) => t.id === p.tripId)!, added: [], firstTime: [] };
      finished.push(f);
    }
    f.added.push(done);
    const key = placeKey(p);
    if (!visitedBefore.has(key)) {
      f.firstTime.push(done);
      visitedBefore.add(key);
    }
    return done;
  });
  const nextTrips = trips.map((t) => {
    if (toMark.has(t.id)) return { ...t, autoVisit: true as const };
    if (!toFinish.has(t.id)) return t;
    const { autoVisit: _, ...rest } = t;
    return rest;
  });
  return { trips: nextTrips, pins: finished.length ? nextPins : pins, finished };
}

/** Tamamlanan seyahatler için kısa bilgi metni. */
export function finishedNotice(finished: FinishedTrip[]): string | null {
  const withPlaces = finished.filter((f) => f.added.length > 0);
  if (!withPlaces.length) return null;
  const parts = withPlaces.map((f) => {
    const n = f.added.length;
    const first = f.firstTime.length;
    const firstText = first === n ? (n > 1 ? ", hepsi ilk kez" : ", ilk kez") : first > 0 ? `, ${first} tanesi ilk kez` : "";
    return `"${f.trip.title || "Adsız seyahat"}" tamamlandı: ${n} yer "Gittim" pinlerine eklendi${firstText}.`;
  });
  return `${parts.join(" ")} Gitmediğin bir yer varsa pinini "Gitmek istiyorum" yapabilirsin.`;
}
