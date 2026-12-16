import { describe, expect, it } from "vitest";
import { continentStats, countryName, visitedCountryCodes, visitedPlacesByCountry, WORLD_COUNTRY_COUNT } from "../stats";
import { pin } from "./fixtures";

describe("countryName", () => {
  it("ülke kodundan Türkçe adı verir", () => {
    expect(countryName(pin({ countryCode: "DE", country: "Germany" }))).toBe("Almanya");
  });
  it("kod bilinmiyorsa kayıtlı adı, o da yoksa boş metni verir", () => {
    expect(countryName(pin({ countryCode: "ZZ", country: "Nowhere" }))).toBe("Nowhere");
    expect(countryName(pin())).toBe("");
  });
});

describe("visitedCountryCodes", () => {
  it("yalnızca gidilen ve bilinen ülkeleri sayar", () => {
    const codes = visitedCountryCodes([
      pin({ countryCode: "TR" }),
      pin({ countryCode: "TR" }),
      pin({ countryCode: "FR", status: "wishlist" }),
      pin({ countryCode: "ZZ" }),
      pin(),
    ]);
    expect([...codes]).toEqual(["TR"]);
  });
});

describe("visitedPlacesByCountry", () => {
  it("aynı adı (büyük/küçük harf farkıyla) bir kez sayar ve Türkçe sıralar", () => {
    const m = visitedPlacesByCountry([
      pin({ countryCode: "TR", name: "İzmir" }),
      pin({ countryCode: "TR", name: "izmir" }),
      pin({ countryCode: "TR", name: "Çanakkale" }),
      pin({ countryCode: "TR", name: "Ankara" }),
      pin({ countryCode: "TR", name: "   " }),
    ]);
    expect(m.get("TR")).toEqual(["Ankara", "Çanakkale", "İzmir"]);
  });
});

describe("continentStats", () => {
  it("bağımsız ülkeleri ve bağlı bölgeleri ayırır", () => {
    const stats = continentStats([
      pin({ countryCode: "DE", name: "Berlin" }),
      pin({ countryCode: "DE", name: "Münih" }),
      pin({ countryCode: "FR", name: "Paris" }),
      pin({ countryCode: "GL", name: "Nuuk" }),
    ]);
    const eu = stats.find((s) => s.code === "EU")!;
    expect(eu.countries.map((c) => c.code)).toEqual(["DE", "FR"]); // en çok yer gezilen önce
    expect(eu.placeCount).toBe(3);
    const na = stats.find((s) => s.code === "NA")!;
    expect(na.countries).toEqual([]);
    expect(na.territories.map((c) => c.code)).toEqual(["GL"]);
    expect(na.placeCount).toBe(1);
  });

  it("kıtaların bağımsız ülke toplamı dünya toplamına eşittir", () => {
    const total = continentStats([]).reduce((s, c) => s + c.total, 0);
    expect(total).toBe(WORLD_COUNTRY_COUNT);
    expect(WORLD_COUNTRY_COUNT).toBeGreaterThan(150);
  });
});
