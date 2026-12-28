import { describe, expect, it } from "vitest";
import { jpegPdf, naturalEarth, POSTER_SIZES, posterData, posterDots, ringCenter, WORLD_RATIO, worldProjection } from "../worldPoster";
import { pin } from "./fixtures";

describe("worldProjection", () => {
  it("dünyayı verilen alana tam sığdırır", () => {
    const p = worldProjection(100, 50, 1000);
    expect(p(-180, 0)[0]).toBeCloseTo(100);
    expect(p(180, 0)[0]).toBeCloseTo(1100);
    expect(p(0, 90)[1]).toBeCloseTo(50);
    expect(p(0, -90)[1]).toBeCloseTo(50 + 1000 / WORLD_RATIO);
    expect(p(0, 0)[0]).toBeCloseTo(600);
  });
  it("kutuplara doğru daralır", () => {
    expect(naturalEarth(180, 80)[0]).toBeLessThan(naturalEarth(180, 0)[0]);
  });
});

describe("posterData", () => {
  it("yalnızca gezilen ülkeleri sayar, bağlı bölgeyi boyar ama ülke saymaz", () => {
    const d = posterData([
      pin({ name: "Roma", countryCode: "IT" }),
      pin({ name: "Milano", countryCode: "IT" }),
      pin({ name: "Nuuk", countryCode: "GL" }),
      pin({ name: "Tokyo", countryCode: "JP", status: "wishlist" }),
      pin({ name: "Bilinmeyen", countryCode: "??" }),
    ]);
    expect([...d.visited].sort()).toEqual(["GL", "IT"]);
    expect(d.countries).toBe(1);
    expect(d.cities).toBe(3);
    expect(d.continents).toBe(2);
    expect(d.legend.find((c) => c.code === "EU")?.visited).toBe(1);
    expect(d.legend.some((c) => c.code === "AN")).toBe(false);
  });
});

describe("posterDots", () => {
  const square = (x: number, y: number, s: number) => [[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]];
  it("küçük ve sınırı olmayan ülkelere nokta koyar", () => {
    const d = posterData([pin({ countryCode: "MT" }), pin({ countryCode: "IT" }), pin({ countryCode: "GI", lng: -5, lat: 36 })]);
    const shapes = new Map([["MT", [square(14, 35, 0.2)]], ["IT", [square(10, 40, 8)]]]);
    const dots = posterDots(d, shapes, (x, y) => [x, y], 1);
    expect(dots.map((x) => x.code)).toEqual(["MT", "GI"]);
    expect(dots[0].at[0]).toBeCloseTo(14.1);
    expect(dots[1].at).toEqual([-5, 36]);
  });
  it("halkanın alanı ve merkezi", () => {
    const r = ringCenter([[0, 0], [4, 0], [4, 2], [0, 2], [0, 0]]);
    expect(r).toEqual({ area: 8, center: [2, 1] });
  });
});

describe("POSTER_SIZES", () => {
  it("iOS tuval sınırını aşmaz ve sayfa oranını korur", () => {
    for (const { px, pt } of Object.values(POSTER_SIZES)) {
      expect(px[0] * px[1]).toBeLessThanOrEqual(16_777_216);
      expect(px[0] / px[1]).toBeCloseTo(pt[0] / pt[1], 2);
    }
  });
});

describe("jpegPdf", () => {
  it("xref konumları nesneleri gösterir, görsel bozulmadan gömülür", async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0x80, 0x00, 0xff, 0xd9]);
    const blob = jpegPdf(jpeg, [10, 7], [842, 595]);
    const pdf = Buffer.from(await blob.arrayBuffer()).toString("latin1");
    const xref = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    expect(pdf.slice(xref, xref + 4)).toBe("xref");
    const offsets = [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((o, i) => expect(pdf.slice(o).startsWith(`${i + 1} 0 obj`)).toBe(true));
    expect(pdf).toContain(`stream\n${Buffer.from(jpeg).toString("latin1")}\nendstream`);
    expect(blob.type).toBe("application/pdf");
  });
});
