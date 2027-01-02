// Telefon uygulamasında hatırlatmalar yerel bildirim olarak kurulur: uygulama kapalıyken de zamanında gelir.
import { isNative } from "./native";
import type { Trip } from "./types";

export interface PlannedNotification {
  id: number;
  title: string;
  body: string;
  at: Date;
}

/** iOS en fazla 64 bekleyen bildirim tutar; en yakın olanlar kurulur, kalanlar uygulama açıldıkça eklenir. */
const MAX_PENDING = 60;

/** Bildirim numarası tam sayı olmak zorunda: hatırlatmanın metin kimliğinden her seferinde aynı sayı üretilir. */
export function notificationId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) | 0;
  return h & 0x7fffffff;
}

/** Zamanı gelmemiş ve tamamlanmamış hatırlatmalar, en yakından uzağa. */
export function plannedNotifications(trips: Trip[], now: number): PlannedNotification[] {
  return trips
    .flatMap((t) =>
      (t.reminders ?? [])
        .filter((r) => !r.done && new Date(r.at).getTime() > now)
        .map((r) => ({ id: notificationId(r.id), title: `⏰ ${t.title || "Seyahat"}`, body: r.text, at: new Date(r.at) })),
    )
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX_PENDING);
}

let queue: Promise<void> = Promise.resolve();
let latestTrips: Trip[] = [];

/** Telefondaki bekleyen bildirimleri seyahatlerdeki hatırlatmalarla eşitler. Web'de ve izin yokken bir şey yapmaz. */
export function syncNativeReminders(trips: Trip[]): Promise<void> {
  latestTrips = trips;
  if (!isNative()) return Promise.resolve();
  queue = queue
    .then(async () => {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      if ((await LocalNotifications.checkPermissions()).display !== "granted") return;
      const { notifications: pending } = await LocalNotifications.getPending();
      if (pending.length) await LocalNotifications.cancel({ notifications: pending.map(({ id }) => ({ id })) });
      const list = plannedNotifications(trips, Date.now());
      if (list.length) {
        await LocalNotifications.schedule({
          notifications: list.map(({ at, ...n }) => ({ ...n, schedule: { at, allowWhileIdle: true } })),
        });
      }
    })
    .catch((e) => console.error("yerel bildirim", e));
  return queue;
}

/** İzin yeni verildiğinde bilinen hatırlatmaları hemen kurar. */
export const syncAllReminders = () => syncNativeReminders(latestTrips);

const toWeb = (s: string): NotificationPermission => (s === "granted" || s === "denied" ? s : "default");

export async function nativePermission(ask = false): Promise<NotificationPermission> {
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  return toWeb((ask ? await LocalNotifications.requestPermissions() : await LocalNotifications.checkPermissions()).display);
}
