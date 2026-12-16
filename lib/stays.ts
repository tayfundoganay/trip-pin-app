import { dayTripBases } from "./route";
import type { Pin, Trip } from "./types";

/** Seyahat içinde bir yerde kalınan aralık: o yerin tarihinden bir sonraki yerin tarihine kadar. */
export interface Stay {
  from: string;
  /** Bir sonraki yere geçilen gün; son yerde seyahatin bitişi. */
  until: string;
  /** Gece sayısı (0: günübirlik). */
  nights: number;
  /** Günübirlik gezide gidilip dönülen üssün adı. */
  baseName?: string;
}

const DAY = 86_400_000;
const diff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

/**
 * Her tarihli pin için kalış aralığı. Ör. Prag 10 Ara, Viyana 12 Ara, seyahat 14 Ara'da bitiyorsa:
 * Prag 10–12 Ara (2 gece), Viyana 12–14 Ara (2 gece). Aynı gün gidilen yerler aynı aralığı paylaşır.
 */
export function tripStays(trip: Trip, pins: Pin[]): Map<string, Stay> {
  // Günübirlik geziler kalışı bölmez: Üsküp 10 Eki, Kalkandelen 12 Eki (günübirlik), Priştine 13 Eki → Üsküp 3 gece.
  const bases = dayTripBases(trip, pins);
  // Seyahat tarihleri dışındaki varış günleri (ör. başka seyahatten kalmış tarih) kalış hesabına girmez;
  // yoksa iki seyahat arasındaki günler orada kalınmış gibi sayılır.
  const inTrip = (d?: string) => !!d && !dateOutsideTrip(trip, d);
  const staying = pins.filter((p) => !bases.has(p.id) && inTrip(p.visitedOn));
  const dates = [...new Set(staying.map((p) => p.visitedOn).filter((d): d is string => !!d))].sort();
  const byDate = new Map<string, Stay>();
  dates.forEach((from, i) => {
    const next = dates[i + 1];
    if (next) {
      byDate.set(from, { from, until: next, nights: diff(from, next) });
    } else {
      const end = trip.endDate && trip.endDate >= from ? trip.endDate : from;
      byDate.set(from, { from, until: end, nights: diff(from, end) });
    }
  });
  const out = new Map<string, Stay>();
  for (const p of staying) if (p.visitedOn && byDate.has(p.visitedOn)) out.set(p.id, byDate.get(p.visitedOn)!);
  for (const [id, base] of bases) {
    const d = pins.find((p) => p.id === id)?.visitedOn;
    if (d && inTrip(d)) out.set(id, { from: d, until: d, nights: 0, baseName: base.name });
  }
  return out;
}

/** Tarih seyahatin başlangıç–bitiş aralığının dışında mı? (Seyahat tarihi yoksa dışarıda sayılmaz.) */
export function dateOutsideTrip(trip: Trip, d: string) {
  return (!!trip.startDate && d < trip.startDate) || (!!trip.endDate && d > trip.endDate);
}

const fmt = (d: string, withMonth = true) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("tr-TR", withMonth ? { day: "numeric", month: "short" } : { day: "numeric" });

/** "10–12 Ara" gibi kısa tarih aralığı. */
export function rangeText(from: string, until: string) {
  if (from === until) return fmt(from);
  const sameMonth = from.slice(0, 7) === until.slice(0, 7);
  return `${sameMonth ? fmt(from, false) : fmt(from)}–${fmt(until)}`;
}

/** "10–12 Ara · 2 gece" gibi kısa metin. */
export function stayLabel(s: Stay) {
  if (s.baseName) return `${rangeText(s.from, s.until)} · günübirlik ↔ ${s.baseName}`;
  return `${rangeText(s.from, s.until)} · ${s.nights ? `${s.nights} gece` : "günübirlik"}`;
}

/** Yakındaki pinlerin (aynı şehir) toplam kalış aralığı: en erken başlangıç, en geç bitiş. */
export function rangeOf(stays: (Stay | undefined)[]): { from: string; until: string } | null {
  const list = stays.filter((s): s is Stay => !!s);
  if (!list.length) return null;
  return {
    from: list.map((s) => s.from).sort()[0],
    until: list.map((s) => s.until).sort().at(-1)!,
  };
}
