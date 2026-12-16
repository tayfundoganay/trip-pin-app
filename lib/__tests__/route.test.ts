import { describe, expect, it } from "vitest";
import {
  dayTripBases,
  formatHours,
  formatKm,
  haversineKm,
  HOME_END_ID,
  HOME_START_ID,
  isBackStop,
  legHours,
  legMode,
  orderTripPins,
  outOfDateOrder,
  placeByDate,
  realPinId,
  routeSummary,
  setDayTrip,
  tripRoute,
  tripStops,
  withHome,
  withReturns,
} from "../route";
import { pin, trip } from "./fixtures";

const istanbul = { lat: 41.0082, lng: 28.9784 };
const ankara = { lat: 39.9334, lng: 32.8597 };

describe("haversineKm", () => {
  it("İstanbul–Ankara yaklaşık 350 km", () => {
    expect(haversineKm(istanbul, ankara)).toBeGreaterThan(340);
    expect(haversineKm(istanbul, ankara)).toBeLessThan(360);
    expect(haversineKm(istanbul, istanbul)).toBe(0);
  });
});

describe("legMode / legHours", () => {
  it("otomatik modda mesafeye göre seçer", () => {
    expect(legMode(1)).toBe("walk");
    expect(legMode(300)).toBe("car");
    expect(legMode(1000)).toBe("flight");
    expect(legMode(1000, "train")).toBe("train");
  });
  it("uçağa havalimanı payı ekler", () => {
    expect(legHours(750, "flight")).toBe(2);
    expect(legHours(70, "car")).toBeCloseTo(1.3);
  });
});

describe("formatKm / formatHours", () => {
  it("kısa mesafeyi metre yazar", () => {
    expect(formatKm(0.45)).toBe("450 m");
    expect(formatKm(1234.4)).toBe("1.234 km");
  });
  it("süreyi dakika/saat yazar", () => {
    expect(formatHours(0.001)).toBe("1 dk");
    expect(formatHours(0.5)).toBe("30 dk");
    expect(formatHours(2)).toBe("2 sa");
    expect(formatHours(2.25)).toBe("2 sa 15 dk");
    expect(formatHours(50.4)).toBe("50 sa");
  });
});

describe("orderTripPins", () => {
  it("kayıtlı sıra yoksa tarihe, sonra eklenme zamanına göre sıralar", () => {
    const t = trip();
    const b = pin({ tripId: t.id, visitedOn: "2026-02-02" });
    const a = pin({ tripId: t.id, visitedOn: "2026-02-01" });
    const c = pin({ tripId: t.id });
    const diger = pin({ tripId: "baska" });
    expect(orderTripPins(t, [c, b, a, diger]).map((p) => p.id)).toEqual([a.id, b.id, c.id]);
  });

  it("kayıtlı sırayı uygular, sırada olmayanları sona koyar", () => {
    const t = trip();
    const a = pin({ tripId: t.id, visitedOn: "2026-02-01" });
    const b = pin({ tripId: t.id, visitedOn: "2026-02-02" });
    const c = pin({ tripId: t.id, visitedOn: "2026-02-03" });
    t.pinOrder = [c.id, a.id];
    expect(orderTripPins(t, [a, b, c]).map((p) => p.id)).toEqual([c.id, a.id, b.id]);
  });
});

describe("yeniden uğrama", () => {
  it("yeniden uğranan yer kopya durak olarak eklenir ve gerçek pine çözülür", () => {
    const t = trip();
    const a = pin({ tripId: t.id });
    t.revisits = [{ id: "r1", pinId: a.id, visitedOn: "2026-03-01", addedAt: "2026-03-01T00:00:00Z" }] as never;
    const stops = tripStops(t, [a]);
    expect(stops).toHaveLength(2);
    expect(stops[1].visitedOn).toBe("2026-03-01");
    expect(realPinId(t, stops[1].id)).toBe(a.id);
    expect(realPinId(t, a.id)).toBe(a.id);
  });
});

describe("günübirlik", () => {
  it("dayTripBases geçersiz eşleşmeleri atlar", () => {
    const a = pin();
    const b = pin();
    const c = pin();
    // c → b → a zinciri: b kendisi günübirlik olduğundan c'nin üssü olamaz.
    const t = trip({ dayTrips: { [b.id]: a.id, [c.id]: b.id, yok: a.id } });
    const bases = dayTripBases(t, [a, b, c]);
    expect([...bases.keys()]).toEqual([b.id]);
  });

  it("setDayTrip üs olan durağın günübirliklerini çözer", () => {
    const t = trip({ dayTrips: { x: "y" } });
    expect(setDayTrip(t, "y", "z")).toEqual({ y: "z" });
    expect(setDayTrip(trip({ dayTrips: { x: "y" } }), "x", null)).toBeUndefined();
  });

  it("withReturns günübirlikten sonra üsse dönüş ekler", () => {
    const uskup = pin();
    const kalkandelen = pin();
    const pristine = pin();
    const t = trip({ dayTrips: { [kalkandelen.id]: uskup.id } });
    const out = withReturns(t, [uskup, kalkandelen, pristine]);
    expect(out.map((p) => (isBackStop(p) ? "dönüş" : p.id))).toEqual([uskup.id, kalkandelen.id, "dönüş", pristine.id]);
  });
});

describe("placeByDate / outOfDateOrder", () => {
  it("tarihi değişen durağı uygun yere taşır", () => {
    const a = pin({ visitedOn: "2026-01-01" });
    const b = pin({ visitedOn: "2026-01-03" });
    const c = pin({ visitedOn: "2026-01-05" });
    expect(placeByDate([a, b, c], c.id, "2026-01-02")).toEqual([a.id, c.id, b.id]);
    expect(placeByDate([a, b, c], c.id, undefined)).toEqual([a.id, b.id, c.id]);
  });
  it("öncekinden erken tarihli durakları işaretler", () => {
    const a = pin({ visitedOn: "2026-01-03" });
    const b = pin({ visitedOn: "2026-01-01" });
    const c = pin();
    expect([...outOfDateOrder([a, c, b])]).toEqual([b.id]);
  });
});

describe("withHome / tripRoute", () => {
  const home = { name: "İstanbul", ...istanbul };

  it("başa ve sona ev durağı ekler; durak yoksa eklemez", () => {
    const t = trip();
    const a = pin({ ...ankara });
    expect(withHome(t, [a], home).map((p) => p.id)).toEqual([HOME_START_ID, a.id, HOME_END_ID]);
    expect(withHome(t, [], home)).toEqual([]);
    expect(withHome(trip({ startFrom: "none" }), [a], home).map((p) => p.id)).toEqual([a.id, HOME_END_ID]);
  });

  it("homeKmOff ise ev bacakları toplam km'ye katılmaz", () => {
    const a = pin({ ...ankara });
    const b = pin({ lat: 38.4237, lng: 27.1428 });
    const on = tripRoute(trip(), [a, b], home);
    const off = tripRoute(trip({ homeKmOff: true }), [a, b], home);
    expect(on.summary.legs).toHaveLength(3);
    expect(off.km).toBeCloseTo(haversineKm(a, b));
    expect(on.km).toBeGreaterThan(off.km);
  });

  it("routeSummary bacak bazında seçilen ulaşımı kullanır", () => {
    const a = pin({ ...istanbul });
    const b = pin({ ...ankara });
    const s = routeSummary([a, b], "auto", { [b.id]: "train" });
    expect(s.legs[0].mode).toBe("train");
  });
});
