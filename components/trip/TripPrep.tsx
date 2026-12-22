import { formatMoney, tripBudget } from "@/lib/money";
import { openTasksOf } from "@/lib/tasks";
import { countdownText } from "@/lib/tripStatus";
import type { Trip } from "@/lib/types";

/** Yaklaşan seyahat için hazırlık özeti: bavul, yapılacaklar, belgeler, bütçe, sıradaki hatırlatma. */
export default function TripPrep({ trip, placeCount, meId }: { trip: Trip; placeCount: number; meId?: string }) {
  const myTasks = openTasksOf(trip, meId);
  const pack = (trip.checklist ?? []).filter((c) => c.list === "pack");
  const todo = (trip.checklist ?? []).filter((c) => c.list === "todo");
  const budget = tripBudget(trip);
  const now = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  const nowStr = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}T${p(now.getHours())}:${p(now.getMinutes())}`;
  const next = (trip.reminders ?? [])
    .filter((r) => !r.done && r.at >= nowStr)
    .sort((a, b) => a.at.localeCompare(b.at))[0];
  const count = (xs: { done: boolean }[]) => (xs.length ? `${xs.filter((x) => x.done).length}/${xs.length}` : "–");
  const fmtAt = (at: string) =>
    new Date(at).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="trip-prep">
      <strong>{countdownText(trip) ?? "Hazırlık"}</strong>
      <ul>
        <li>
          <span>🧳 Bavul</span>
          <b>{count(pack)}</b>
        </li>
        <li>
          <span>✅ Yapılacaklar</span>
          <b>{count(todo)}</b>
        </li>
        <li>
          <span>📄 Belgeler</span>
          <b>{trip.documents?.length ?? 0}</b>
        </li>
        <li>
          <span>📍 Gidilecek yer</span>
          <b>{placeCount}</b>
        </li>
        <li>
          <span>💰 Bütçe</span>
          <b>{budget ? formatMoney(budget.amount, budget.currency) : "–"}</b>
        </li>
      </ul>
      {myTasks.length > 0 && (
        <small className="muted">
          👤 Sana {myTasks.length} görev düştü: {myTasks.slice(0, 2).map((x) => x.text).join(", ")}
          {myTasks.length > 2 ? "…" : ""}
        </small>
      )}
      {next && (
        <small className="muted">
          ⏰ Sıradaki hatırlatma: {fmtAt(next.at)} · {next.text}
        </small>
      )}
    </div>
  );
}
