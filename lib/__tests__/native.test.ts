import { describe, expect, it } from "vitest";
import { asShareError, safeFileName } from "../native";
import { notificationId, plannedNotifications } from "../nativeReminders";
import type { Trip } from "../types";

const trip = (id: string, reminders: Trip["reminders"]) => ({ id, title: id, reminders }) as Trip;
const now = new Date("2027-01-10T12:00:00").getTime();

describe("yerel bildirim planı", () => {
  it("yalnızca zamanı gelmemiş ve tamamlanmamış hatırlatmaları, en yakından uzağa kurar", () => {
    const list = plannedNotifications(
      [
        trip("Roma", [
          { id: "a", at: "2027-02-01T09:00", text: "geç" },
          { id: "b", at: "2027-01-09T09:00", text: "geçmiş" },
        ]),
        trip("Paris", [
          { id: "c", at: "2027-01-11T09:00", text: "yakın" },
          { id: "d", at: "2027-01-12T09:00", text: "tamam", done: true },
        ]),
        trip("Boş", undefined),
      ],
      now,
    );
    expect(list.map((n) => n.body)).toEqual(["yakın", "geç"]);
    expect(list[0].title).toBe("⏰ Paris");
  });

  it("iOS sınırını aşmaz", () => {
    const many = Array.from({ length: 100 }, (_, i) => ({ id: `r${i}`, at: "2027-03-01T09:00", text: "x" }));
    expect(plannedNotifications([trip("t", many)], now)).toHaveLength(60);
  });

  it("aynı kimlikten hep aynı, 32 bit pozitif tam sayıyı üretir", () => {
    const id = notificationId("8f14e45f-ceea-467f-9f3a-1f2b3c4d5e6f");
    expect(id).toBe(notificationId("8f14e45f-ceea-467f-9f3a-1f2b3c4d5e6f"));
    expect(Number.isInteger(id) && id >= 0 && id <= 0x7fffffff).toBe(true);
    expect(notificationId("a")).not.toBe(notificationId("b"));
  });
});

describe("telefon paylaşımı", () => {
  it("iptali AbortError sayar, diğer hataları olduğu gibi iletir", () => {
    expect(asShareError(new Error("Share canceled")).name).toBe("AbortError");
    expect(asShareError(new Error("disk dolu")).message).toBe("disk dolu");
  });
  it("dosya adındaki klasör ayraçlarını temizler", () => {
    expect(safeFileName("Roma/Paris: 2027.ics")).toBe("Roma-Paris- 2027.ics");
  });
});
