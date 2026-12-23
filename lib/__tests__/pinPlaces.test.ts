import { describe, expect, it } from "vitest";
import { poiCategory } from "../categories";
import { findDuplicatePin } from "../duplicatePin";
import { nameTappedPlace } from "../geocode";
import { pin } from "./fixtures";

describe("findDuplicatePin", () => {
  const roma = pin({ name: "Roma", nameEn: "Rome", category: "city", lat: 41.9, lng: 12.49 });
  const cafe = pin({ name: "Starbucks", category: "cafe", lat: 41.0, lng: 29.0 });
  it("aynı şehri başka kaynaktan gelse de bulur", () => {
    expect(findDuplicatePin({ name: "Rome", lat: 41.95, lng: 12.55 }, [cafe, roma])?.id).toBe(roma.id);
  });
  it("aynı adlı uzak yeri ve yakındaki farklı yeri ayrı tutar", () => {
    expect(findDuplicatePin({ name: "Starbucks", category: "cafe", lat: 41.03, lng: 29.0 }, [cafe])).toBeUndefined();
    expect(findDuplicatePin({ name: "Kolezyum", lat: 41.9, lng: 12.49 }, [roma])).toBeUndefined();
  });
});

describe("nameTappedPlace", () => {
  const at = { lat: "41", lon: "29", display_name: "x, y" };
  it("adı olan yeri türüyle verir", () => {
    const r = nameTappedPlace({ ...at, name: "Pera Müzesi", category: "tourism", type: "museum", address: { city: "İstanbul" } });
    expect(r).toMatchObject({ name: "Pera Müzesi", category: "museum" });
  });
  it("yol ya da ev yerine yerleşimin adını verir", () => {
    expect(nameTappedPlace({ ...at, name: "Atatürk Caddesi", category: "highway", type: "primary", address: { town: "Fethiye" } })).toEqual({ name: "Fethiye" });
  });
});

describe("poiCategory", () => {
  it("ayrıntılı türü önce kullanır, bilinmeyeni 'diğer' sayar", () => {
    expect(poiCategory("attraction", "museum")).toBe("museum");
    expect(poiCategory("bank", "atm")).toBe("other");
  });
});
