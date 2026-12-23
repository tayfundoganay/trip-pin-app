import { describe, expect, it } from "vitest";
import type { Pin } from "../types";
import { countryDays, yearSummary } from "../yearSummary";
import { pin, trip } from "./fixtures";

const at = (countryCode: string, over: Partial<Pin> = {}) => pin({ countryCode, ...over });

describe("en çok gezilen ülke", () => {
  it("yer sayısına değil güne bakar: Vietnam 5 gün 1 yer, Avusturya 3 gün 3 yer", () => {
    const a = trip({ startDate: "2026-03-01", endDate: "2026-03-03" });
    const v = trip({ startDate: "2026-06-01", endDate: "2026-06-05" });
    const pins = [...[1, 2, 3].map(() => at("AT", { tripId: a.id })), at("VN", { tripId: v.id })];
    const s = yearSummary(2026, pins, [a, v]);
    expect(s.countries[0]).toBe("AT");
    expect([s.topCountry, s.topCountryDays]).toEqual(["VN", 5]);
  });

  it("gün eşitse ya da tarih yetersizse yer sayısına bakar", () => {
    const pins = [
      at("VN", { visitedOn: "2026-06-01" }),
      at("AT", { visitedOn: "2026-03-01" }),
      at("AT", { visitedOn: "2026-03-01" }),
    ];
    const s = yearSummary(2026, pins, []);
    expect([s.topCountry, s.topCountryDays]).toEqual(["AT", 1]);
    expect(yearSummary(2025, pins, []).topCountry).toBeNull();
  });
});

describe("countryDays", () => {
  it("çok ülkeli seyahatte kalış aralıkları; geçiş günü iki ülkeye de yazılır", () => {
    const t = trip({ startDate: "2026-12-10", endDate: "2026-12-16" });
    const pins = [at("AT", { tripId: t.id, visitedOn: "2026-12-10" }), at("VN", { tripId: t.id, visitedOn: "2026-12-12" })];
    expect(Object.fromEntries(countryDays(2026, pins, [t]))).toEqual({ AT: 3, VN: 5 });
  });

  it("aynı günkü aktarma ülkesi yalnızca o günü alır", () => {
    const t = trip({ startDate: "2026-12-10", endDate: "2026-12-14" });
    const viyana = at("AT", { tripId: t.id, visitedOn: "2026-12-10" });
    const hanoi = at("VN", { tripId: t.id, visitedOn: "2026-12-10" });
    t.pinOrder = [viyana.id, hanoi.id];
    expect(Object.fromEntries(countryDays(2026, [viyana, hanoi], [t]))).toEqual({ AT: 1, VN: 5 });
  });

  it("günübirlik gezi tek gün sayılır, üssün günlerini azaltmaz", () => {
    const viyana = at("AT", { visitedOn: "2026-12-10" });
    const bratislava = at("SK", { visitedOn: "2026-12-11" });
    const t = trip({ startDate: "2026-12-10", endDate: "2026-12-14", dayTrips: { [bratislava.id]: viyana.id } });
    viyana.tripId = bratislava.tripId = t.id;
    expect(Object.fromEntries(countryDays(2026, [viyana, bratislava], [t]))).toEqual({ AT: 5, SK: 1 });
  });

  it("yeniden uğranan ülkenin günleri toplanır", () => {
    const t = trip({ startDate: "2026-12-10", endDate: "2026-12-16" });
    const viyana = at("AT", { tripId: t.id, visitedOn: "2026-12-10" });
    const prag = at("CZ", { tripId: t.id, visitedOn: "2026-12-11" });
    t.revisits = [{ id: "r1", pinId: viyana.id, visitedOn: "2026-12-13", addedAt: "2026-12-01T00:00:00Z" }];
    expect(Object.fromEntries(countryDays(2026, [viyana, prag], [t]))).toEqual({ AT: 6, CZ: 3 });
  });

  it("yılbaşını aşan seyahatte yalnızca o yılın günleri", () => {
    const t = trip({ startDate: "2026-12-30", endDate: "2027-01-03" });
    const pins = [at("VN", { tripId: t.id })];
    expect(countryDays(2026, pins, [t]).get("VN")).toBe(2);
    expect(countryDays(2027, pins, [t]).get("VN")).toBe(3);
  });

  it("gidilmemiş yerler gün almaz", () => {
    const t = trip({ startDate: "2026-12-10", endDate: "2026-12-14" });
    expect(countryDays(2026, [at("VN", { tripId: t.id, status: "wishlist" })], [t]).size).toBe(0);
  });
});
