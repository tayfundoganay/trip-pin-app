import { describe, expect, it } from "vitest";
import { buildHistory, recommendationContext, removeVisitedStops } from "../recommend";
import { EMPTY_PROFILE } from "../profile";
import type { Pin, TripPlan } from "../types";

const pin = (name: string, lat: number, lng: number, status: Pin["status"] = "visited"): Pin => ({
  id: name,
  name,
  lat,
  lng,
  status,
  countryCode: "IT",
  createdAt: "2026-01-01",
});

const stop = (name: string, lat: number, lng: number) => ({ name, description: "", lat, lng, time_of_day: "sabah" as const });

const plan: TripPlan = {
  title: "Roma",
  summary: "Özet",
  days: [
    { day: 1, title: "Antik", stops: [stop("Kolezyum", 41.8902, 12.4922), stop("Roma Forumu", 41.8925, 12.4853)] },
    { day: 2, title: "Çeşme", stops: [stop("Trevi Çeşmesi", 41.9009, 12.4833)] },
    { day: 3, title: "Vatikan", stops: [stop("Vatikan Müzeleri", 41.9065, 12.4536)] },
  ],
  tips: [],
};

describe("profile göre kişiselleştirme (B2)", () => {
  it("bağlam ilgi, tempo, bütçe ve gidilen yerleri taşır", () => {
    const h = buildHistory([pin("Kolezyum", 41.8902, 12.4922), pin("Floransa", 43.77, 11.25, "wishlist")], []);
    const ctx = recommendationContext({ ...EMPTY_PROFILE, interests: ["history"], pace: "rahat", budget: 1 }, h);
    expect(ctx.interests).toEqual(["history"]);
    expect(ctx.pace).toBe("rahat");
    expect(ctx.budget).toBe(1);
    expect(ctx.visitedCountries).toEqual(["IT"]);
    expect(ctx.visitedPlaces).toEqual([{ name: "Kolezyum", country: "IT" }]);
    expect(ctx.wishlist).toEqual([{ name: "Floransa", country: "IT" }]);
  });

  it("gidilmiş yerleri konum ya da adla plandan çıkarır, boş günü atar", () => {
    // Kolezyum adıyla, Trevi yakınlığıyla (farklı yazılmış ad) eşleşir.
    const h = buildHistory([pin("Colosseum", 41.8903, 12.4923), pin("Fontana di Trevi", 41.901, 12.4832)], []);
    const { plan: out, removed } = removeVisitedStops(plan, h);
    expect(removed).toEqual(["Kolezyum", "Trevi Çeşmesi"]);
    expect(out.days.map((d) => [d.day, d.title])).toEqual([
      [1, "Antik"],
      [2, "Vatikan"],
    ]);
    expect(out.days[0].stops.map((s) => s.name)).toEqual(["Roma Forumu"]);
  });

  it("istek listesindeki ve uzaktaki pinlere dokunmaz", () => {
    const h = buildHistory([pin("Kolezyum", 41.8902, 12.4922, "wishlist"), pin("Kolezyum", 37.0, 35.3)], []);
    const { plan: out, removed } = removeVisitedStops(plan, h);
    expect(removed).toEqual([]);
    expect(out).toBe(plan);
  });

  it("her durak gidilmişse planı olduğu gibi bırakır", () => {
    const h = buildHistory(plan.days.flatMap((d) => d.stops.map((s) => pin(s.name, s.lat, s.lng))), []);
    expect(removeVisitedStops(plan, h)).toEqual({ plan, removed: [] });
  });
});
