import { describe, expect, it } from "vitest";
import { dateOutsideTrip, rangeOf, rangeText, stayLabel, tripStays } from "../stays";
import { pin, trip } from "./fixtures";

describe("tripStays", () => {
  it("bir sonraki yere kadar kalış aralığı ve gece sayısı", () => {
    const t = trip({ startDate: "2026-12-10", endDate: "2026-12-14" });
    const prag = pin({ tripId: t.id, visitedOn: "2026-12-10" });
    const viyana = pin({ tripId: t.id, visitedOn: "2026-12-12" });
    const s = tripStays(t, [prag, viyana]);
    expect(s.get(prag.id)).toEqual({ from: "2026-12-10", until: "2026-12-12", nights: 2 });
    expect(s.get(viyana.id)).toEqual({ from: "2026-12-12", until: "2026-12-14", nights: 2 });
  });

  it("günübirlik gezi kalışı bölmez", () => {
    const uskup = pin({ visitedOn: "2026-10-10", name: "Üsküp" });
    const kalkandelen = pin({ visitedOn: "2026-10-12" });
    const pristine = pin({ visitedOn: "2026-10-13" });
    const t = trip({ startDate: "2026-10-10", endDate: "2026-10-15", dayTrips: { [kalkandelen.id]: uskup.id } });
    const s = tripStays(t, [uskup, kalkandelen, pristine]);
    expect(s.get(uskup.id)?.nights).toBe(3);
    expect(s.get(kalkandelen.id)).toEqual({ from: "2026-10-12", until: "2026-10-12", nights: 0, baseName: "Üsküp" });
  });

  it("seyahat tarihleri dışındaki pinleri saymaz", () => {
    const t = trip({ startDate: "2026-12-10", endDate: "2026-12-14" });
    const eski = pin({ visitedOn: "2025-01-01" });
    expect(tripStays(t, [eski]).size).toBe(0);
  });
});

describe("dateOutsideTrip", () => {
  it("aralık dışını yakalar, tarihsiz seyahatte hep içeride sayar", () => {
    const t = trip({ startDate: "2026-12-10", endDate: "2026-12-14" });
    expect(dateOutsideTrip(t, "2026-12-09")).toBe(true);
    expect(dateOutsideTrip(t, "2026-12-14")).toBe(false);
    expect(dateOutsideTrip(t, "2026-12-15")).toBe(true);
    expect(dateOutsideTrip(trip(), "1999-01-01")).toBe(false);
  });
});

describe("rangeText / stayLabel", () => {
  it("aynı ayda ay adını bir kez yazar", () => {
    expect(rangeText("2026-12-10", "2026-12-12")).toBe("10–12 Ara");
    expect(rangeText("2026-11-30", "2026-12-02")).toBe("30 Kas–2 Ara");
    expect(rangeText("2026-12-10", "2026-12-10")).toBe("10 Ara");
  });
  it("gece sayısını ve günübirliği yazar", () => {
    expect(stayLabel({ from: "2026-12-10", until: "2026-12-12", nights: 2 })).toBe("10–12 Ara · 2 gece");
    expect(stayLabel({ from: "2026-12-10", until: "2026-12-10", nights: 0 })).toBe("10 Ara · günübirlik");
    expect(stayLabel({ from: "2026-12-10", until: "2026-12-10", nights: 0, baseName: "Üsküp" })).toBe("10 Ara · günübirlik ↔ Üsküp");
  });
});

describe("rangeOf", () => {
  it("en erken başlangıç ve en geç bitişi verir", () => {
    expect(rangeOf([undefined, { from: "2026-12-12", until: "2026-12-14", nights: 2 }, { from: "2026-12-10", until: "2026-12-12", nights: 2 }])).toEqual({
      from: "2026-12-10",
      until: "2026-12-14",
    });
    expect(rangeOf([undefined])).toBeNull();
  });
});
