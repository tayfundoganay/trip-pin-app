import { describe, expect, it } from "vitest";
import { buildReport, isNoise, scrub } from "../errorReporting";

describe("scrub", () => {
  it("e-posta, anahtar ve kimlikleri maskeler", () => {
    expect(scrub("kullanıcı ali.veli+test@example.com.tr bulunamadı")).toBe("kullanıcı [e-posta] bulunamadı");
    expect(scrub("token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc-DEF_123 süresi doldu")).toBe("token [anahtar] süresi doldu");
    expect(scrub("key sb_secret_AbC123")).toBe("key [anahtar]");
    expect(scrub("trip 3f2504e0-4f89-11d3-9a0c-0305e82c3301 yok")).toBe("trip [id] yok");
  });
  it("adresin yolunu bırakır, sorgu ve parçayı siler", () => {
    expect(scrub("fetch https://x.supabase.co/rest/v1/trips?user_id=eq.5&select=* failed")).toBe("fetch https://x.supabase.co/rest/v1/trips failed");
    expect(scrub("at https://site.io/app/#access_token=abc")).toBe("at https://site.io/app/");
  });
  it("koordinat ve uzun sayıları maskeler, satır/sütun numaralarına dokunmaz", () => {
    expect(scrub("konum 41.00823,-28.97845")).toBe("konum [sayı],[sayı]");
    expect(scrub("tel 05321234567")).toBe("tel [sayı]");
    expect(scrub("at f (page-abc.js:1:2345)")).toBe("at f (page-abc.js:1:2345)");
  });
});

describe("buildReport", () => {
  it("Error nesnesinden ad, mesaj ve yığın alır", () => {
    const e = new TypeError("x is undefined");
    const r = buildReport(e, "error", "/trip-pin-app/", "abc1234");
    expect(r.message).toBe("TypeError: x is undefined");
    expect(r.stack).toContain("TypeError");
    expect(r).toMatchObject({ source: "error", path: "/trip-pin-app/", app_version: "abc1234" });
  });
  it("yoldan sorgu ve parçayı atar", () => {
    expect(buildReport("x", "error", "/s/?share=ABC#t").path).toBe("/s/");
  });
  it("Error olmayan değerleri metne çevirir ve uzun metni kısaltır", () => {
    expect(buildReport({ code: 42 }, "unhandledrejection", "/").message).toBe('{"code":42}');
    expect(buildReport(undefined, "unhandledrejection", "/").message).toBe("undefined");
    expect(buildReport("a".repeat(900), "error", "/").message).toHaveLength(500);
  });
  it("bileşen yığınını ekler", () => {
    expect(buildReport("x", "react", "/", null, "\n    at TripsPanel").stack).toContain("at TripsPanel");
  });
});

describe("isNoise", () => {
  it("eklenti ve tarayıcı gürültüsünü ayıklar", () => {
    expect(isNoise(buildReport("ResizeObserver loop limit exceeded", "error", "/"))).toBe(true);
    expect(isNoise(buildReport("Script error.", "error", "/"))).toBe(true);
    const ext = new Error("boom");
    ext.stack = "Error: boom\n    at chrome-extension://abc/content.js:1:1";
    expect(isNoise(buildReport(ext, "error", "/"))).toBe(true);
    expect(isNoise(buildReport(new Error("gerçek hata"), "error", "/"))).toBe(false);
  });
});
