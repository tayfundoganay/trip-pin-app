import { describe, expect, it } from "vitest";
import { fileSlug, fitProjection, storyData, wrapText } from "../tripStory";
import type { PinPhoto } from "../types";
import { pin } from "./fixtures";

const photo = (id: string): PinPhoto => ({ id, path: `u/p/${id}.jpg`, thumb: `u/p/${id}-t.jpg`, w: 1600, h: 1200 });
const base = { title: "Balkan turu", dateText: "1 – 7 Haz 2026", days: 7, km: 1234.6 };

describe("storyData", () => {
  it("ülkeleri yer sayısına göre sıralar, yeniden uğramayı bir kez sayar", () => {
    const a = pin({ name: "Saraybosna", countryCode: "BA" });
    const b = pin({ name: "Belgrad", countryCode: "RS" });
    const c = pin({ name: "Novi Sad", countryCode: "RS" });
    const again = { ...a, id: "__again-r1" };
    const s = storyData(base, [a, b, c, again]);
    expect(s.countries).toEqual(["RS", "BA"]);
    expect(s.places).toBe(3);
    expect(s.stops).toHaveLength(4);
    expect(s.km).toBe(1235);
  });

  it("fotoğrafları yerler arasında sırayla seçer ve üst sınıra uyar", () => {
    const a = pin({ name: "A", photos: [photo("a1"), photo("a2"), photo("a3")] });
    const b = pin({ name: "B", photos: [photo("b1")] });
    const c = pin({ name: "C" });
    const s = storyData(base, [a, b, c], 3);
    expect(s.photos.map((x) => x.photo.id)).toEqual(["a1", "b1", "a2"]);
    expect(s.photos[1].place).toBe("B");
    expect(s.photoCount).toBe(4);
  });

  it("boş başlığa varsayılan ad verir", () => {
    expect(storyData({ ...base, title: "  " }, []).title).toBe("Seyahatim");
  });
});

describe("fitProjection", () => {
  const box = { x: 0, y: 0, w: 1000, h: 1000 };
  it("tüm noktalar kutunun içinde kalır, batı solda, kuzey yukarıda", () => {
    const pts = [
      { lat: 41, lng: 29 },
      { lat: 44.8, lng: 20.5 },
      { lat: 43.85, lng: 18.4 },
    ];
    const { project, bounds } = fitProjection(pts, box);
    for (const p of pts) {
      const [x, y] = project(p.lng, p.lat);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(1000);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(1000);
    }
    expect(project(18.4, 43.85)[0]).toBeLessThan(project(29, 41)[0]);
    expect(project(20.5, 44.8)[1]).toBeLessThan(project(29, 41)[1]);
    expect(bounds[2]).toBeLessThan(18.4);
    expect(bounds[3]).toBeGreaterThan(29);
  });

  it("tek noktada ortalar ve en az bir alan gösterir", () => {
    const { project, bounds } = fitProjection([{ lat: 41, lng: 29 }], box);
    const [x, y] = project(29, 41);
    expect(x).toBeCloseTo(500);
    expect(y).toBeCloseTo(500);
    expect(bounds[3] - bounds[2]).toBeGreaterThan(1.5);
  });
});

describe("wrapText", () => {
  const m = (s: string) => s.length * 10;
  it("satırlara böler", () => {
    expect(wrapText("Kapadokya ve Ege turu", 120, m)).toEqual(["Kapadokya ve", "Ege turu"]);
  });
  it("sığmayanı üç noktayla keser", () => {
    const lines = wrapText("bir iki üç dört beş altı yedi", 70, m, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith("…")).toBe(true);
    expect(m(lines[1])).toBeLessThanOrEqual(70);
  });
});

describe("fileSlug", () => {
  it("Türkçe harfleri sadeleştirir", () => {
    expect(fileSlug("İstanbul'da Güzel Şehir Çıkışı")).toBe("istanbul-da-guzel-sehir-cikisi");
    expect(fileSlug("!!!")).toBe("seyahat");
  });
});
