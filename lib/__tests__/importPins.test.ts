import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { countryAt } from "../games/geo";
import { ImportError, missingById, parseBackup, parseCsv, placesToPins } from "../importPins";
import { pin } from "./fixtures";

beforeAll(() => vi.stubGlobal("fetch", async () => new Response(readFileSync("public/data/countries.geojson"))));
afterAll(() => vi.unstubAllGlobals());

describe("countryAt", () => {
  it("noktanın ülkesini bulur", async () => {
    expect(await countryAt(39.93, 32.86)).toEqual({ countryCode: "TR", country: "Türkiye" });
    expect((await countryAt(41.0256, 28.9742)).countryCode).toBe("TR"); // kıyı
    expect((await countryAt(-29.6, 28.2)).countryCode).toBe("LS"); // Güney Afrika'nın içindeki delik
    expect((await countryAt(35.336, 33.319)).countryCode).toBe("XC"); // Girne
    expect(await countryAt(35, -40)).toEqual({}); // okyanus
  });
});

describe("parseCsv", () => {
  it("uygulamanın kendi CSV'sini okur", () => {
    const f = parseCsv('\uFEFFAd,Durum,Tür,Enlem,Boylam,Tarih,Puan,Not\r\n"Kafe ""Moda"", Kadıköy",Gittim,Kafe,40.984,29.026,2026-05-01,4,"iki\nsatır"\r\n');
    expect(f).toMatchObject({
      noCoords: 0,
      places: [{ name: 'Kafe "Moda", Kadıköy', status: "visited", category: "cafe", lat: 40.984, visitedOn: "2026-05-01", rating: 4, note: "iki\nsatır" }],
    });
  });
  it("noktalı virgül ve ondalık virgül (Türkçe Excel), konumsuz satır", () => {
    const f = parseCsv("name;lat;lng\nRoma;41,9;12,5\nBoş;;\n");
    expect(f).toMatchObject({ noCoords: 1, places: [{ name: "Roma", lat: 41.9, lng: 12.5, status: undefined }] });
  });
  it("sütunlar yoksa anlaşılır hata", () => {
    expect(() => parseCsv("Title,URL\nx,y")).toThrow(ImportError);
  });
});

describe("placesToPins", () => {
  it("listede ve dosyada tekrar edeni atlar, gidilecek yere tarih yazmaz", async () => {
    const places = [
      { name: "Roma", lat: 41.9, lng: 12.5, visitedOn: "2026-01-01" },
      { name: "Paris", lat: 48.86, lng: 2.35, visitedOn: "2026-01-01" },
      { name: "Paris", lat: 48.86, lng: 2.35 },
    ];
    const r = await placesToPins(places, [pin({ name: "Roma", lat: 41.9, lng: 12.5 })], "wishlist", countryAt);
    expect(r.duplicates).toBe(2);
    expect(r.pins).toHaveLength(1);
    expect(r.pins[0]).toMatchObject({ name: "Paris", status: "wishlist", countryCode: "FR" });
    expect(r.pins[0].visitedOn).toBeUndefined();
  });
});

describe("parseBackup", () => {
  const photo = (path: string) => ({ id: "f", path, thumb: path, w: 1, h: 1 });
  const backup = JSON.stringify({
    app: "Trip Pin",
    pins: [
      pin({ id: "a", tripId: "t", photos: [photo("me/a/1.jpg"), photo("other/a/2.jpg")] }),
      pin({ id: "b", tripId: "yok" }),
      { id: "c", name: "bozuk", lat: 999, lng: 0, status: "visited" },
    ],
    trips: [{ id: "t", title: "Gezi" }],
  });
  it("bozuk kaydı, olmayan seyahati ve başka hesabın fotoğrafını almaz", () => {
    const f = parseBackup(backup, "me");
    if (f.kind !== "backup") throw new Error();
    expect(f.pins.map((p) => [p.id, p.tripId, p.photos?.length])).toEqual([["a", "t", 1], ["b", undefined, undefined]]);
    expect(missingById([pin({ id: "a" })], f.pins).map((p) => p.id)).toEqual(["b"]);
  });
  it("başka bir JSON dosyasını reddeder", () => {
    expect(() => parseBackup('{"pins":[]}', null)).toThrow(ImportError);
    expect(() => parseBackup("{", null)).toThrow(ImportError);
  });
});
