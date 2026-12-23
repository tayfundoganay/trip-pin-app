import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { foldText } from "../cities";
import { cityAt, resolveCity, type CityPoint } from "../pinCity";
import { continentStats } from "../stats";
import { yearSummary } from "../yearSummary";
import { pin } from "./fixtures";

// Uygulamanın gerçek şehir listesi.
const cities = (JSON.parse(readFileSync("public/data/cities.json", "utf8")) as [string, string, string, number, number, number][]).map(
  ([name, en, countryCode, lat, lng, population]): CityPoint => ({
    name, countryCode, lat, lng, population, keys: [foldText(name), ...(en ? [foldText(en)] : [])],
  }),
);
const tr = { countryCode: "TR" };

describe("resolveCity", () => {
  it("müze ve kafeyi bulunduğu büyük şehre yazar", () => {
    expect(resolveCity(pin({ ...tr, name: "Ayasofya", category: "museum", lat: 41.0086, lng: 28.9802 }), cities)).toBe("İstanbul");
    expect(resolveCity(pin({ ...tr, name: "Moda'da kafe", category: "cafe", lat: 40.984, lng: 29.026 }), cities)).toBe("İstanbul");
    expect(resolveCity(pin({ countryCode: "FR", name: "Louvre", category: "museum", lat: 48.8606, lng: 2.3376 }), cities)).toBe("Paris");
  });
  it("şehre uzak doğa pinini şehir saymaz", () => {
    expect(cityAt({ countryCode: "TR", lat: 38.0, lng: 33.3 }, cities)).toBeUndefined();
  });
  it("sınırın öbür yanındaki şehri seçmez", () => {
    expect(cityAt({ countryCode: "FR", lat: 46.2, lng: 6.15 }, cities)).not.toBe("Cenevre");
  });
  it("elle yazılan şehir ve şehir pini önceliklidir", () => {
    expect(resolveCity(pin({ ...tr, category: "food", city: "Üsküdar", lat: 41.02, lng: 29.01 }), cities)).toBe("Üsküdar");
    expect(resolveCity(pin({ ...tr, category: "city", name: "Göreme", lat: 38.64, lng: 34.83 }), cities)).toBe("Göreme");
  });
  it("kategorisiz pinde yerleşimin adı korunur, şehir içindeki yer şehre yazılır", () => {
    expect(resolveCity(pin({ ...tr, name: "Göreme", lat: 38.643, lng: 34.829 }), cities)).toBe("Göreme");
    expect(resolveCity(pin({ ...tr, name: "Galata Kulesi", lat: 41.0256, lng: 28.9742 }), cities)).toBe("İstanbul");
  });
});

describe("şehir sayısı", () => {
  const pins = [
    pin({ ...tr, name: "İstanbul", category: "city", visitedOn: "2026-05-01" }),
    pin({ ...tr, name: "Ayasofya", category: "museum", city: "İstanbul", visitedOn: "2026-05-01" }),
    pin({ countryCode: "IS", name: "Şelale", category: "nature", visitedOn: "2026-06-01" }),
  ];
  it("müze ayrı şehir değildir; şehirsiz yerin ülkesi yine sayılır", () => {
    const stats = continentStats(pins);
    expect(stats.reduce((s, c) => s + c.placeCount, 0)).toBe(1);
    expect(stats.flatMap((c) => c.countries.map((x) => x.code)).sort()).toEqual(["IS", "TR"]);
    const y = yearSummary(2026, pins, []);
    expect(y.cities).toBe(1);
    expect(y.countries).toHaveLength(2);
  });
});
