"use client";

import { useEffect, useRef, useState } from "react";
import { isNative } from "./native";
import { nativePermission, syncNativeReminders } from "./nativeReminders";
import { download } from "./shareFile";
import { newId } from "./storage";
import type { Reminder, Trip } from "./types";

const NOTIFIED_KEY = "tripPin.remindersShown.v1";
/** Bu kadar eski hatırlatmalar artık gösterilmez. */
const STALE_MS = 3 * 86_400_000;

const pad = (n: number) => String(n).padStart(2, "0");
const localStamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const reminderTime = (r: Reminder) => new Date(r.at).getTime();

export function formatReminder(at: string) {
  return new Date(at).toLocaleString("tr-TR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Başlangıç tarihine göre önerilen hatırlatmalar. */
export function suggestedReminders(trip: Trip): Reminder[] {
  if (!trip.startDate) return [];
  const at = (daysBefore: number, hour: number) => {
    const d = new Date(`${trip.startDate}T00:00:00`);
    d.setDate(d.getDate() - daysBefore);
    d.setHours(hour, 0, 0, 0);
    return localStamp(d);
  };
  const hasFlight = trip.documents?.some((d) => d.kind === "flight") || trip.travelMode === "flight";
  const pending = (trip.checklist ?? []).filter((i) => i.list === "pack" && !i.done).length;
  const list: Reminder[] = [
    { id: newId(), at: at(7, 10), text: `${trip.title}: 1 hafta kaldı. Sigorta, döviz ve yurt dışı internet paketini ayarla.` },
    ...(hasFlight ? [{ id: newId(), at: at(1, 10), text: `${trip.title}: online check-in açılmış olabilir, koltuğunu seç.` }] : []),
    {
      id: newId(),
      at: at(1, 20),
      text: `Yarın yolculuk var! Pasaportunu, biletini ve şarj aletlerini unutma.${pending ? ` Bavul listende ${pending} madde işaretlenmedi.` : ""}`,
    },
  ];
  const now = Date.now();
  return list.filter((r) => reminderTime(r) > now);
}

/** Bildirim izni: telefon uygulamasında yerel bildirim, web'de tarayıcı bildirimi. */
export const readNotificationState = async () => (isNative() ? nativePermission() : notificationState());

function notificationState(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export async function askNotificationPermission() {
  if (isNative()) return nativePermission(true);
  if (!("Notification" in window)) return "unsupported" as const;
  return Notification.requestPermission();
}

async function showNotification(title: string, body: string, tag: string) {
  // Uygulamada bildirim zaten zamanında telefondan gelir.
  if (isNative() || notificationState() !== "granted") return;
  const opts = { body, tag, icon: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/icons/icon-192.png` };
  try {
    // Android'de yalnızca service worker üzerinden bildirim gösterilebilir.
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, opts);
      return;
    }
  } catch {
    // service worker yok: sayfa bildirimine geç
  }
  try {
    new Notification(title, opts);
  } catch {
    // desteklenmiyor
  }
}

export interface DueReminder {
  trip: Trip;
  reminder: Reminder;
}

function readShown(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(NOTIFIED_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

/**
 * Zamanı gelen hatırlatmalar. Uygulama açıkken her dakika kontrol edilir; zamanı gelen hatırlatma
 * bir kez bildirim olarak gösterilir (izin verildiyse) ve "tamam" denene kadar uygulamada şerit olarak kalır.
 * Telefon uygulamasında hatırlatmalar yerel bildirim olarak önceden kurulur, uygulama kapalıyken de gelir.
 * Statik sitede push sunucusu olmadığı için uygulama tamamen kapalıyken bildirim gelmez (takvime ekle bunun için).
 */
export function useDueReminders(trips: Trip[]) {
  const [now, setNow] = useState(() => Date.now());
  const shown = useRef<Set<string> | null>(null);

  const plannedKey = JSON.stringify(trips.map((t) => (t.reminders?.length ? [t.title, t.reminders] : 0)));
  useEffect(() => {
    void syncNativeReminders(trips);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plannedKey]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const due: DueReminder[] = [];
  for (const t of trips)
    for (const r of t.reminders ?? []) {
      const at = reminderTime(r);
      if (!r.done && at <= now && at > now - STALE_MS) due.push({ trip: t, reminder: r });
    }
  due.sort((a, b) => reminderTime(a.reminder) - reminderTime(b.reminder));
  const dueKey = due.map((d) => d.reminder.id).join(",");

  useEffect(() => {
    if (!due.length) return;
    shown.current ??= readShown();
    const fresh = due.filter((d) => !shown.current!.has(d.reminder.id));
    if (!fresh.length) return;
    for (const d of fresh) {
      shown.current.add(d.reminder.id);
      showNotification(`⏰ ${d.trip.title || "Seyahat"}`, d.reminder.text, d.reminder.id);
    }
    try {
      localStorage.setItem(NOTIFIED_KEY, JSON.stringify([...shown.current].slice(-200)));
    } catch {
      // kota
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dueKey]);

  return due;
}

// Takvim dosyası (.ics) ------------------------------------------------------

const icsEscape = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsLocal = (at: string) => at.replace(/[-:]/g, "").slice(0, 13) + "00";
const icsDate = (d: string) => d.replace(/-/g, "");
// Uzun satırlar katlanır; Türkçe harf ve emojiler bölünmesin diye kod noktası sayılır (≤ 75 bayt).
const fold = (line: string) => {
  const chars = Array.from(line);
  const out: string[] = [];
  for (let i = 0; i < chars.length; i += 36) out.push((i ? " " : "") + chars.slice(i, i + 36).join(""));
  return out.join("\r\n");
};

/**
 * Seyahati ve hatırlatmalarını takvim dosyası olarak indirir. Telefonun takvimi bildirimleri
 * uygulama kapalıyken de gösterir.
 */
export function downloadTripIcs(trip: Trip) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Trip Pin//TR", "CALSCALE:GREGORIAN"];
  if (trip.startDate) {
    const end = new Date(`${trip.endDate ?? trip.startDate}T12:00:00`);
    end.setDate(end.getDate() + 1);
    lines.push(
      "BEGIN:VEVENT",
      `UID:trip-${trip.id}@trippin`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(trip.startDate)}`,
      `DTEND;VALUE=DATE:${icsDate(localStamp(end).slice(0, 10))}`,
      `SUMMARY:${icsEscape(`✈️ ${trip.title}`)}`,
      "END:VEVENT",
    );
  }
  for (const r of trip.reminders ?? []) {
    if (r.done) continue;
    lines.push(
      "BEGIN:VEVENT",
      `UID:rem-${r.id}@trippin`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsLocal(r.at)}`,
      "DURATION:PT15M",
      `SUMMARY:${icsEscape(`⏰ ${r.text}`)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${icsEscape(r.text)}`,
      "TRIGGER:PT0M",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  const blob = new Blob([lines.map(fold).join("\r\n")], { type: "text/calendar;charset=utf-8" });
  download(blob, `${(trip.title || "seyahat").replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "seyahat"}.ics`);
}
