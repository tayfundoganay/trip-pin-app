import type { ChecklistItem, ExpenseCategory, Trip } from "./types";
import { daysUntil, todayStr } from "./tripStatus";

/** Görev metninden harcama türünü tahmin eder (konaklama, ulaşım…). */
export function guessCategory(text: string): ExpenseCategory {
  const t = text.toLocaleLowerCase("tr");
  if (/(otel|konaklama|pansiyon|airbnb|hostel|apart)/.test(t)) return "stay";
  if (/(uçak|uçuş|otobüs|tren|bilet|feribot|araç|araba|kirala|transfer|ulaşım)/.test(t)) return "transport";
  if (/(müze|tur|aktivite|konser|giriş)/.test(t)) return "activity";
  if (/(restoran|yemek|rezervasyon)/.test(t)) return "food";
  return "other";
}

/** Son tarihe göre kısa etiket: "bugün", "3 gün", "gecikti". */
export function dueLabel(item: ChecklistItem, today = todayStr()): { text: string; late: boolean } | null {
  if (!item.due || item.done) return null;
  const n = daysUntil(item.due, today);
  if (n < 0) return { text: "gecikti", late: true };
  if (n === 0) return { text: "bugün", late: true };
  if (n === 1) return { text: "yarın", late: false };
  return { text: `${n} gün`, late: false };
}

/** Kişiye atanmış, tamamlanmamış görevler. */
export const openTasksOf = (trip: Trip, personId: string | undefined) =>
  personId ? (trip.checklist ?? []).filter((i) => i.list === "todo" && !i.done && i.assignee === personId) : [];

/** Son tamamlanan görevler (yeniden eskiye). */
export function recentDone(trip: Trip, limit = 3, withinDays = 14) {
  const since = new Date(Date.now() - withinDays * 86_400_000).toISOString();
  return (trip.checklist ?? [])
    .filter((i) => i.list === "todo" && i.done && i.doneAt && i.doneAt >= since)
    .sort((a, b) => b.doneAt!.localeCompare(a.doneAt!))
    .slice(0, limit);
}
