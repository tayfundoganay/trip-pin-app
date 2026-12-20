import { todayStr, tripStatus } from "./tripStatus";
import type { Trip } from "./types";

/** Seyahatler panelindeki sekmeler. */
export type TripView = "done" | "upcoming" | "dream" | "ready";

/** Seyahatin hangi sekmede listeleneceği. */
export function viewOf(t: Trip, today = todayStr()): TripView {
  const s = tripStatus(t, today);
  return s === "dream" ? "dream" : s === "done" ? "done" : "upcoming";
}

export function formatRange(t: Trip) {
  const f = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
  if (t.startDate && t.endDate && t.startDate !== t.endDate) return `${f(t.startDate)} – ${f(t.endDate)}`;
  if (t.startDate || t.endDate) return f((t.startDate ?? t.endDate)!);
  return "Tarih yok";
}

/** Başlangıç ve bitiş tarihi belliyse seyahatin gün sayısı. */
export function tripDays(t: Trip) {
  if (!t.startDate || !t.endDate) return null;
  const n = Math.round((Date.parse(t.endDate) - Date.parse(t.startDate)) / 86_400_000) + 1;
  return n > 0 ? n : null;
}
