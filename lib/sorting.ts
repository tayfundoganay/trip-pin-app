import type { Pin, Trip } from "./types";

/** Listelerde sıralama: tarih (varsayılan), eklenme zamanı ya da ada göre. */
export type SortBy = "date" | "added" | "name" | "score";

export const SORT_LABELS: Record<SortBy, string> = { date: "📅 Tarih", added: "🆕 Eklenme", name: "🔤 Ad", score: "⭐ Puan / öncelik" };

/** Puan ve öncelik aynı ölçeğe getirilir; puansız ve önceliksiz pinler sona kalır. */
const pinScore = (p: Pin) => (p.status === "visited" ? (p.rating ?? 0) + (p.again ? 0.5 : 0) : p.priority ? p.priority * 2 - 1 : 0);

const byName = (a: string, b: string) => a.localeCompare(b, "tr", { sensitivity: "base" });

/** Pinin tarihi: kendi gidiş tarihi, yoksa bağlı olduğu seyahatin başlangıcı. */
export function pinDate(p: Pin, tripsById: Map<string, Trip>) {
  if (p.visitedOn) return p.visitedOn;
  const t = p.tripId ? tripsById.get(p.tripId) : undefined;
  return t?.startDate ?? t?.endDate;
}

/**
 * Pinleri sıralar. Tarihe göre: en yeni üstte, tarihsizler en altta (onlar da en son eklenen üstte).
 */
export function sortPins(pins: Pin[], trips: Trip[], by: SortBy): Pin[] {
  if (by === "name") return [...pins].sort((a, b) => byName(a.name, b.name));
  if (by === "added") return [...pins].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (by === "score") return [...pins].sort((a, b) => pinScore(b) - pinScore(a) || b.createdAt.localeCompare(a.createdAt));
  const tripsById = new Map(trips.map((t) => [t.id, t]));
  const keyed = pins.map((p) => ({ p, d: pinDate(p, tripsById) }));
  return keyed
    .sort((a, b) => {
      if (a.d && b.d) return b.d.localeCompare(a.d) || b.p.createdAt.localeCompare(a.p.createdAt);
      if (a.d) return -1;
      if (b.d) return 1;
      return b.p.createdAt.localeCompare(a.p.createdAt);
    })
    .map((x) => x.p);
}

const tripDate = (t: Trip) => t.startDate ?? t.endDate;

/**
 * Seyahatleri sıralar. Tarihe göre: geçmiş seyahatlerde en yeni üstte, ileridekilerde (yaklaşan, hayal)
 * en yakın tarih üstte; tarihsizler her zaman en altta.
 */
export function sortTrips(trips: Trip[], by: SortBy, upcomingFirst: boolean): Trip[] {
  if (by === "name") return [...trips].sort((a, b) => byName(a.title || "", b.title || ""));
  if (by === "added") return [...trips].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return [...trips].sort((a, b) => {
    const da = tripDate(a);
    const db = tripDate(b);
    if (da && db) return (upcomingFirst ? da.localeCompare(db) : db.localeCompare(da)) || b.createdAt.localeCompare(a.createdAt);
    if (da) return -1;
    if (db) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/** Gidilecek yerin önceliği. */
export const PRIORITY_LABELS: Record<1 | 2 | 3, string> = { 3: "Çok istiyorum", 2: "Orta", 1: "Bir gün" };
