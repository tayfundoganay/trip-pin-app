import { describe, expect, it } from "vitest";
import { pinDate, sortPins, sortTrips } from "../sorting";
import { pin, trip } from "./fixtures";

describe("pinDate", () => {
  it("pinin tarihi yoksa seyahatin başlangıcını kullanır", () => {
    const t = trip({ startDate: "2026-05-01" });
    const m = new Map([[t.id, t]]);
    expect(pinDate(pin({ visitedOn: "2026-06-01", tripId: t.id }), m)).toBe("2026-06-01");
    expect(pinDate(pin({ tripId: t.id }), m)).toBe("2026-05-01");
    expect(pinDate(pin(), m)).toBeUndefined();
  });
});

describe("sortPins", () => {
  const a = pin({ name: "Çorum", visitedOn: "2025-01-01", createdAt: "2026-01-03T00:00:00Z" });
  const b = pin({ name: "Bursa", visitedOn: "2026-01-01", createdAt: "2026-01-01T00:00:00Z" });
  const c = pin({ name: "Adana", createdAt: "2026-01-02T00:00:00Z" });
  const d = pin({ name: "Denizli", createdAt: "2026-01-04T00:00:00Z" });

  it("tarihe göre: en yeni üstte, tarihsizler altta (son eklenen önce)", () => {
    expect(sortPins([a, b, c, d], [], "date").map((p) => p.name)).toEqual(["Bursa", "Çorum", "Denizli", "Adana"]);
  });
  it("ada göre Türkçe alfabe", () => {
    expect(sortPins([d, a, c, b], [], "name").map((p) => p.name)).toEqual(["Adana", "Bursa", "Çorum", "Denizli"]);
  });
  it("eklenmeye göre en yeni üstte", () => {
    expect(sortPins([a, b, c, d], [], "added").map((p) => p.name)).toEqual(["Denizli", "Çorum", "Adana", "Bursa"]);
  });
  it("girdi dizisini değiştirmez", () => {
    const list = [a, b];
    sortPins(list, [], "name");
    expect(list).toEqual([a, b]);
  });
});

describe("sortTrips", () => {
  const eski = trip({ title: "Eski", startDate: "2024-01-01" });
  const yeni = trip({ title: "Yeni", startDate: "2025-06-01" });
  const tarihsiz = trip({ title: "Tarihsiz" });

  it("geçmişte en yeni üstte, ileridekilerde en yakın üstte; tarihsiz hep altta", () => {
    expect(sortTrips([tarihsiz, eski, yeni], "date", false).map((t) => t.title)).toEqual(["Yeni", "Eski", "Tarihsiz"]);
    expect(sortTrips([tarihsiz, yeni, eski], "date", true).map((t) => t.title)).toEqual(["Eski", "Yeni", "Tarihsiz"]);
  });
});
