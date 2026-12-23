import { describe, expect, it } from "vitest";
import { readPhotoDate, readPhotoMeta } from "../exif";
import { groupPhotos } from "../photoPins";
import { sortPins } from "../sorting";
import { pin } from "./fixtures";
import { exifJpeg } from "./exifJpeg";

describe("readPhotoMeta", () => {
  it("konumu ve tarihi okur (kuzey/doğu)", async () => {
    const m = await readPhotoMeta(new Blob([exifJpeg(41.0086, 28.9802, "2026:09:12 10:00:00")]));
    expect(m.lat).toBeCloseTo(41.0086, 4);
    expect(m.lng).toBeCloseTo(28.9802, 4);
    expect(m.date).toBe("2026-09-12");
  });
  it("güney ve batıyı eksi yapar", async () => {
    const m = await readPhotoMeta(new Blob([exifJpeg(-22.9519, -43.2105)]));
    expect(m.lat).toBeCloseTo(-22.9519, 4);
    expect(m.lng).toBeCloseTo(-43.2105, 4);
    expect(m.date).toBeUndefined();
  });
  it("konumsuz ve JPEG olmayan dosyada boş döner", async () => {
    const noGps = new Blob([exifJpeg(null, null, "2026:09:12 10:00:00")]);
    expect(await readPhotoMeta(noGps)).toEqual({ date: "2026-09-12" });
    expect(await readPhotoDate(noGps)).toBe("2026-09-12");
    expect(await readPhotoMeta(new Blob(["merhaba"]))).toEqual({});
    expect((await readPhotoMeta(new Blob([exifJpeg(0, 0)]))).lat).toBeUndefined();
  });
});

describe("groupPhotos", () => {
  it("yakın fotoğrafları birleştirir, ilk günü alır", () => {
    const f = new File([], "a.jpg");
    const g = groupPhotos([
      { file: f, lat: 41.0086, lng: 28.9802, takenOn: "2026-09-13" },
      { file: f, lat: 48.8606, lng: 2.3376 },
      { file: f, lat: 41.009, lng: 28.9805, takenOn: "2026-09-12" },
    ]);
    expect(g.map((x) => [x.photos.length, x.takenOn])).toEqual([[2, "2026-09-12"], [1, undefined]]);
  });
});

describe("puana göre sıralama", () => {
  it("yüksek puan ve öncelik üstte, işaretsizler sonda", () => {
    const list = [
      pin({ name: "yok" }),
      pin({ name: "üç", rating: 3 }),
      pin({ name: "çok istiyorum", status: "wishlist", priority: 3 }),
      pin({ name: "beş, tekrar", rating: 5, again: true }),
    ];
    expect(sortPins(list, [], "score").map((p) => p.name)).toEqual(["beş, tekrar", "çok istiyorum", "üç", "yok"]);
  });
});
