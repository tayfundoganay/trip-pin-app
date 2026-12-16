import { describe, expect, it } from "vitest";
import { goalProgress, goalTitle, type TravelGoal } from "../goals";
import { pin, trip } from "./fixtures";

const goal = (over: Partial<TravelGoal>): TravelGoal => ({ id: "g", metric: "countries", target: 3, createdAt: "", ...over });

describe("goalTitle", () => {
  it("Türkçe bulunma ekini doğru seçer", () => {
    expect(goalTitle(goal({ metric: "newCountries", target: 5, year: 2027 }))).toBe("2027'de 5 yeni ülke");
    expect(goalTitle(goal({ year: 2030 }))).toBe("2030'da 3 ülke");
    expect(goalTitle(goal({ year: 2026 }))).toBe("2026'da 3 ülke");
    expect(goalTitle(goal({ year: 2023 }))).toBe("2023'te 3 ülke");
    expect(goalTitle(goal({ year: 2000 }))).toBe("2000'de 3 ülke");
    expect(goalTitle(goal({ year: 2040 }))).toBe("2040'ta 3 ülke");
  });
  it("tüm zamanlar ve belirli ülkeler", () => {
    expect(goalTitle(goal({ metric: "km", target: 10000 }))).toBe("Toplam 10.000 km");
    expect(goalTitle(goal({ metric: "places", countries: ["JP", "FR"], year: 2027 }))).toBe("2027'de: Japonya, Fransa");
  });
});

describe("goalProgress (tüm zamanlar)", () => {
  const pins = [
    pin({ countryCode: "TR", name: "Ankara" }),
    pin({ countryCode: "TR", name: "İzmir" }),
    pin({ countryCode: "JP", name: "Tokyo" }),
    pin({ countryCode: "GL", name: "Nuuk" }),
    pin({ countryCode: "FR", name: "Paris", status: "wishlist" }),
  ];

  it("ülke sayısına bağlı bölgeleri katmaz", () => {
    expect(goalProgress(goal({ metric: "countries", target: 2 }), pins, [])).toMatchObject({ value: 2, target: 2, done: true });
  });
  it("şehir ve kıta sayar", () => {
    expect(goalProgress(goal({ metric: "cities" }), pins, []).value).toBe(4);
    expect(goalProgress(goal({ metric: "continents" }), pins, []).value).toBe(3);
  });
  it("belirli ülkelerde gidilenleri listeler", () => {
    const p = goalProgress(goal({ metric: "places", countries: ["JP", "FR"] }), pins, []);
    expect(p).toMatchObject({ value: 1, target: 2, done: false, visited: ["JP"] });
  });
  it("seyahat sayar", () => {
    expect(goalProgress(goal({ metric: "trips", target: 1 }), [], [trip()]).done).toBe(true);
  });
});
