import type { Pin, Trip } from "./types";

/** Seyahat içinde bir yerde kalınan aralık: o yerin tarihinden bir sonraki yerin tarihine kadar. */
export interface Stay {
  from: string;
  /** Bir sonraki yere geçilen gün; son yerde seyahatin bitişi. */
  until: string;
  /** Gece sayısı (0: günübirlik). */
  nights: number;
}

const DAY = 86_400_000;
const diff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

/**
 * Her tarihli pin için kalış aralığı. Ör. Prag 10 Ara, Viyana 12 Ara, seyahat 14 Ara'da bitiyorsa:
 * Prag 10–12 Ara (2 gece), Viyana 12–14 Ara (2 gece). Aynı gün gidilen yerler aynı aralığı paylaşır.
 */
export function tripStays(trip: Trip, pins: Pin[]): Map<string, Stay> {
  const dates = [...new Set(pins.map((p) => p.visitedOn).filter((d): d is string => !!d))].sort();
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
  for (const p of pins) if (p.visitedOn && byDate.has(p.visitedOn)) out.set(p.id, byDate.get(p.visitedOn)!);
  return out;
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
