"use client";

import { useEffect, useState } from "react";
import {
  askNotificationPermission,
  downloadTripIcs,
  formatReminder,
  readNotificationState,
  reminderTime,
  suggestedReminders,
} from "@/lib/reminders";
import { isNative } from "@/lib/native";
import { syncAllReminders } from "@/lib/nativeReminders";
import { newId } from "@/lib/storage";
import type { Reminder, Trip } from "@/lib/types";

interface Props {
  trip: Trip;
  onUpdate: (patch: Partial<Trip>) => void;
}

const pad = (n: number) => String(n).padStart(2, "0");
function defaultAt(trip: Trip) {
  const d = trip.startDate ? new Date(`${trip.startDate}T09:00:00`) : new Date(Date.now() + 86_400_000);
  if (d.getTime() < Date.now()) d.setTime(Date.now() + 3600_000);
  if (trip.startDate) d.setDate(d.getDate() - 1);
  if (d.getTime() < Date.now()) d.setTime(Date.now() + 3600_000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Seyahat hatırlatmaları: uygulama içi bildirim ve takvime ekleme. */
export default function TripReminders({ trip, onUpdate }: Props) {
  const list = trip.reminders ?? [];
  const [text, setText] = useState("");
  const [at, setAt] = useState(() => defaultAt(trip));
  const [perm, setPerm] = useState<Awaited<ReturnType<typeof readNotificationState>>>("default");
  useEffect(() => void readNotificationState().then(setPerm), []);

  const save = (next: Reminder[]) => onUpdate({ reminders: next });
  const sorted = [...list].sort((a, b) => a.at.localeCompare(b.at));
  const now = Date.now();
  const suggestions = suggestedReminders(trip).filter(
    (s) => !list.some((r) => r.at === s.at || r.text.toLocaleLowerCase("tr") === s.text.toLocaleLowerCase("tr")),
  );

  return (
    <div className="reminders">
      {perm === "default" && (
        <button
          type="button"
          className="small primary-small"
          onClick={async () => {
            setPerm(await askNotificationPermission());
            await syncAllReminders();
          }}
        >
          🔔 Bildirimlere izin ver
        </button>
      )}
      {perm === "denied" && (
        <small className="muted">
          Bildirimler {isNative() ? "telefonun ayarlarında" : "tarayıcıda"} kapalı; hatırlatmalar yalnızca uygulamada şerit olarak görünür.
        </small>
      )}

      {sorted.length === 0 ? (
        <small className="muted">Henüz hatırlatma yok.</small>
      ) : (
        <ul className="reminder-list">
          {sorted.map((r) => {
            const past = reminderTime(r) <= now;
            return (
              <li key={r.id} className={r.done ? "done" : past ? "due" : ""}>
                <label>
                  <input
                    type="checkbox"
                    checked={!!r.done}
                    onChange={() => save(list.map((x) => (x.id === r.id ? { ...x, done: !x.done } : x)))}
                  />
                  <span>
                    {r.text}
                    <small className="muted">⏰ {formatReminder(r.at)}</small>
                  </span>
                </label>
                <button type="button" className="small" aria-label="Sil" onClick={() => save(list.filter((x) => x.id !== r.id))}>
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {suggestions.length > 0 && (
        <button type="button" className="link small-link" onClick={() => save([...list, ...suggestions])}>
          + Önerilen {suggestions.length} hatırlatmayı ekle
        </button>
      )}
      {!trip.startDate && <small className="muted">Başlangıç tarihi girersen hazır hatırlatmalar önerilir.</small>}

      <form
        className="reminder-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || !at) return;
          save([...list, { id: newId(), at, text: text.trim().slice(0, 160) }]);
          setText("");
        }}
      >
        <span className="label">Hatırlatma ekle</span>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="ör. Pasaportunu unutma" maxLength={160} />
        <div className="checklist-add">
          <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} aria-label="Zaman" required />
          <button type="submit" className="small primary-small" disabled={!text.trim()}>
            Ekle
          </button>
        </div>
      </form>

      <button type="button" className="small" onClick={() => downloadTripIcs(trip)} disabled={!trip.startDate && !list.some((r) => !r.done)}>
        📅 Takvime ekle (.ics)
      </button>
      <small className="muted">
        {isNative()
          ? "Bildirime izin verdiysen hatırlatmalar uygulama kapalıyken de gelir. Başka cihazda eklenen hatırlatma, bu telefonda uygulamayı açınca kurulur."
          : "Bildirimler uygulama açıkken (ya da arka planda açık sekmedeyken) gelir; zamanı geçen hatırlatmalar uygulamayı açınca üstte görünür. Uygulama tamamen kapalıyken de hatırlatılmak için “Takvime ekle” ile telefonunun takvimine ekle: takvim alarmı zamanında çalar."}
      </small>
    </div>
  );
}
