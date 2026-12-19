import { describe, expect, it } from "vitest";
import { completeDueTrips, finishedNotice, isPlannedTrip } from "../tripComplete";
import { pin, trip } from "./fixtures";

const TODAY = "2026-12-18";

describe("isPlannedTrip", () => {
  it("hayal ve yaklaşan seyahat planlıdır; devam eden ve biten değildir", () => {
    expect(isPlannedTrip(trip({ kind: "dream" }), TODAY)).toBe(true);
    expect(isPlannedTrip(trip({ startDate: "2027-01-05" }), TODAY)).toBe(true);
    expect(isPlannedTrip(trip({ startDate: "2026-12-15", endDate: "2026-12-20" }), TODAY)).toBe(false);
    expect(isPlannedTrip(trip({ startDate: "2026-11-01" }), TODAY)).toBe(false);
    expect(isPlannedTrip(null, TODAY)).toBe(false);
  });
});

describe("completeDueTrips", () => {
  it("yaklaşan seyahate işaret koyar, pinlere dokunmaz", () => {
    const t = trip({ startDate: "2027-01-05" });
    const p = pin({ tripId: t.id, status: "wishlist" });
    const r = completeDueTrips([t], [p], TODAY)!;
    expect(r.trips[0].autoVisit).toBe(true);
    expect(r.pins[0].status).toBe("wishlist");
    expect(r.finished).toEqual([]);
  });

  it("işaretli seyahat bitince gidilecek yerleri Gittim yapar ve ilk kez gidilenleri ayırır", () => {
    const t = trip({ startDate: "2026-12-10", endDate: "2026-12-14", autoVisit: true });
    const old = pin({ name: "Roma", countryCode: "IT" });
    const again = pin({ name: "roma ", countryCode: "IT", tripId: t.id, status: "wishlist" });
    const fresh = pin({ name: "Floransa", countryCode: "IT", tripId: t.id, status: "wishlist" });
    const other = pin({ name: "Paris", countryCode: "FR", status: "wishlist" });
    const r = completeDueTrips([t], [old, again, fresh, other], TODAY)!;
    expect(r.trips[0].autoVisit).toBeUndefined();
    expect(r.pins.map((p) => p.status)).toEqual(["visited", "visited", "visited", "wishlist"]);
    expect(r.finished[0].added.map((p) => p.name)).toEqual(["roma ", "Floransa"]);
    expect(r.finished[0].firstTime.map((p) => p.name)).toEqual(["Floransa"]);
    expect(finishedNotice(r.finished)).toContain("2 yer");
    expect(finishedNotice(r.finished)).toContain("1 tanesi ilk kez");
  });

  it("işaretsiz eski seyahatlere dokunmaz", () => {
    const t = trip({ startDate: "2026-10-01" });
    const p = pin({ tripId: t.id, status: "wishlist" });
    expect(completeDueTrips([t], [p], TODAY)).toBeNull();
  });

  it("devam eden seyahatte bekler, hayale çevrilen seyahatte bir şey yapmaz", () => {
    const ongoing = trip({ startDate: "2026-12-15", endDate: "2026-12-20", autoVisit: true });
    const dream = trip({ kind: "dream", autoVisit: true });
    const ps = [pin({ tripId: ongoing.id, status: "wishlist" }), pin({ tripId: dream.id, status: "wishlist" })];
    expect(completeDueTrips([ongoing, dream], ps, TODAY)).toBeNull();
  });

  it("aynı seyahatte iki kez geçen yer bir kez ilk kez sayılır", () => {
    const t = trip({ startDate: "2026-12-01", autoVisit: true });
    const a = pin({ name: "Lizbon", countryCode: "PT", tripId: t.id, status: "wishlist" });
    const b = pin({ name: "Lizbon", countryCode: "PT", tripId: t.id, status: "wishlist" });
    const r = completeDueTrips([t], [a, b], TODAY)!;
    expect(r.finished[0].firstTime).toHaveLength(1);
  });
});
