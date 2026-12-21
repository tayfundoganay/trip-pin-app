import { describe, expect, it } from "vitest";
import { buildUserPrompt, parseInput, validatePlan } from "../../supabase/functions/plan-trip/plan";

const stop = (name: string, lat = 41.9, lng = 12.49, time_of_day = "sabah") => ({ name, description: "d", lat, lng, time_of_day });

describe("plan-trip girdisi", () => {
  it("geçersiz hedef ve gün sayısını reddeder", () => {
    expect(parseInput({ destination: "R", days: 3 })).toBeTypeOf("string");
    expect(parseInput({ destination: "Roma", days: 0 })).toBeTypeOf("string");
    expect(parseInput({ destination: "Roma", days: 15 })).toBeTypeOf("string");
    expect(parseInput(null)).toBeTypeOf("string");
  });

  it("profili temizler ve sınırlar", () => {
    const input = parseInput({
      destination: "  Roma  ",
      days: "3",
      pace: "çılgın",
      notes: "x".repeat(900),
      profile: {
        budget: 1,
        languages: ["İngilizce", 42, ""],
        visitedPlaces: Array.from({ length: 300 }, (_, i) => ({ name: `Yer ${i}`, country: "İtalya" })),
        dream: "Kyoto, Japonya",
      },
    });
    if (typeof input === "string") throw new Error(input);
    expect(input.destination).toBe("Roma");
    expect(input.days).toBe(3);
    expect(input.pace).toBe("dengeli");
    expect(input.notes).toHaveLength(500);
    expect(input.profile.budget).toBe("1");
    expect(input.profile.languages).toEqual(["İngilizce"]);
    expect(input.profile.visitedPlaces).toHaveLength(200);
  });

  it("isteme diller, hayal yeri ve gidilen yerler girer", () => {
    const input = parseInput({
      destination: "Roma",
      days: 2,
      interests: ["Tarih"],
      profile: { interests: ["Yeme-içme"], budget: 3, companions: "couple", languages: ["İngilizce"], dream: "Roma, İtalya", visitedPlaces: [{ name: "Kolezyum", country: "İtalya" }] },
    });
    if (typeof input === "string") throw new Error(input);
    const p = buildUserPrompt(input);
    expect(p).toContain("İlgi alanları: Tarih, Yeme-içme");
    expect(p).toContain("Bütçe: konforlu");
    expect(p).toContain("Yol arkadaşı: partneriyle");
    expect(p).toContain("Konuştuğu diller: İngilizce");
    expect(p).toContain("Hayalindeki yer: Roma, İtalya");
    expect(p).toContain("Kolezyum (İtalya)");
  });
});

describe("plan-trip çıktısı", () => {
  it("geçerli planı kabul eder, fazla günleri ve bozuk durakları atar", () => {
    const plan = validatePlan(
      {
        title: "Roma",
        summary: "Özet",
        days: [
          { day: 1, title: "Antik", stops: [stop("Kolezyum"), stop("Bozuk", 999, 0), stop("Sıfır", 0, 0), stop("Forum", 41.89, 12.48, "gece")] },
          { day: 2, title: "Boş", stops: [stop("Yok", Number.NaN)] },
          { day: 3, title: "Vatikan", stops: [stop("Vatikan Müzeleri", 41.906, 12.454)] },
          { day: 4, title: "Fazla", stops: [stop("Fazla")] },
        ],
        tips: ["Bileti önceden al", "", 5],
      },
      3,
    );
    if (typeof plan === "string") throw new Error(plan);
    expect(plan.days.map((d) => d.day)).toEqual([1, 2]);
    expect(plan.days[0].stops.map((s) => s.name)).toEqual(["Kolezyum", "Forum"]);
    expect(plan.days[0].stops[1].time_of_day).toBe("öğle");
    expect(plan.days[1].title).toBe("Vatikan");
    expect(plan.tips).toEqual(["Bileti önceden al"]);
  });

  it("gidilen yerlerle aynı adlı durakları atar", () => {
    const plan = validatePlan(
      {
        title: "Roma",
        summary: "Özet",
        days: [
          { day: 1, title: "Antik", stops: [stop("Kolezyum"), stop("Roma Forumu")] },
          { day: 2, title: "Çeşme", stops: [stop("trevi  çeşmesi!")] },
        ],
        tips: [],
      },
      2,
      [{ name: "KOLEZYUM", country: "İtalya" }, { name: "Trevi Çeşmesi", country: null }],
    );
    if (typeof plan === "string") throw new Error(plan);
    expect(plan.days).toHaveLength(1);
    expect(plan.days[0].stops.map((s) => s.name)).toEqual(["Roma Forumu"]);
  });

  it("eksik planı reddeder", () => {
    expect(validatePlan(null, 3)).toBeTypeOf("string");
    expect(validatePlan({ title: "", summary: "x", days: [], tips: [] }, 3)).toBeTypeOf("string");
    expect(validatePlan({ title: "a", summary: "b", days: [{ day: 1, title: "x", stops: [] }], tips: [] }, 3)).toBeTypeOf("string");
  });
});
