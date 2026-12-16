import type { Trip } from "./types";

/**
 * Seyahatin durumu. Hayal dışındakiler tarihe göre kendiliğinden belirlenir:
 * - "dream": hayal seyahati (tarihi belli olmayabilir)
 * - "upcoming": başlangıcı ileride
 * - "ongoing": bugün tarihleri arasında
 * - "done": bitmiş ya da tarihi girilmemiş gerçek seyahat
 */
export type TripStatus = "dream" | "upcoming" | "ongoing" | "done";

/** Yerel saate göre bugünün tarihi: YYYY-MM-DD */
export function todayStr(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function tripStatus(t: Trip, today = todayStr()): TripStatus {
  if (t.kind === "dream") return "dream";
  const start = t.startDate ?? t.endDate;
  const end = t.endDate ?? t.startDate;
  if (!start || !end) return "done";
  if (start > today) return "upcoming";
  if (end >= today) return "ongoing";
  return "done";
}

/** Gerçekleşmiş (bitmiş) seyahat mi? İstatistikler yalnızca bunları sayar. */
export const isDoneTrip = (t: Trip, today?: string) => tripStatus(t, today) === "done";

/** Bugünden başlangıca kalan gün (geçmişse 0 ya da negatif). */
export function daysUntil(date: string, today = todayStr()) {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** Yaklaşan ya da devam eden seyahat için kısa geri sayım metni. */
export function countdownText(t: Trip, today = todayStr()): string | null {
  const s = tripStatus(t, today);
  if (s === "upcoming" && (t.startDate ?? t.endDate)) {
    const n = daysUntil((t.startDate ?? t.endDate)!, today);
    return n === 1 ? "Yarın başlıyor" : `${n} gün kaldı`;
  }
  if (s === "ongoing") {
    const end = t.endDate ?? t.startDate!;
    const left = daysUntil(end, today);
    return left === 0 ? "🟢 Şu an yolda · son gün" : `🟢 Şu an yolda · ${left} gün daha`;
  }
  return null;
}
