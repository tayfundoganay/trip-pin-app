import { describe, expect, it } from "vitest";
import { addPlaceIn, dreamTripRecords, linkPinIn, newTripFor } from "../tripActions";
import { tripDays, viewOf } from "../tripView";
import { pin, trip } from "./fixtures";

describe("linkPinIn", () => {
  it("seyahatsiz pini doğrudan bağlar, çıkarınca tarihini korur", () => {
    const t = trip({ startDate: "2026-05-01", endDate: "2026-05-05" });
    const p = pin({ visitedOn: "2026-05-02" });
    const linked = linkPinIn([p], p.id, t.id, [t]);
    expect(linked).toHaveLength(1);
    expect(linked[0]).toMatchObject({ tripId: t.id, visitedOn: "2026-05-02" });
    expect(linkPinIn(linked, p.id, undefined, [t])[0]).toMatchObject({ tripId: undefined, visitedOn: "2026-05-02" });
  });

  it("seyahat tarihleri dışındaki varış gününü taşımaz", () => {
    const t = trip({ startDate: "2026-05-01", endDate: "2026-05-05" });
    const p = pin({ visitedOn: "2026-06-10" });
    expect(linkPinIn([p], p.id, t.id, [t])[0].visitedOn).toBeUndefined();
  });

  it("başka seyahatteki pinin kopyasını ekler", () => {
    const a = trip({ startDate: "2026-05-01", endDate: "2026-05-05" });
    const b = trip({ startDate: "2026-05-05", endDate: "2026-05-09" });
    const p = pin({ tripId: a.id, note: "not", photos: ["x.jpg"] as never });
    const out = linkPinIn([p], p.id, b.id, [a, b]);
    expect(out).toHaveLength(2);
    expect(out[0]).toBe(p);
    expect(out[1]).toMatchObject({ tripId: b.id, note: undefined, photos: undefined, name: p.name });
    expect(out[1].id).not.toBe(p.id);
  });

  it("gidilmiş yeri planlanan seyahate 'gidilecek' kopyası olarak ekler", () => {
    const dream = trip({ kind: "dream" });
    const p = pin({ status: "visited", visitedOn: "2025-01-01" });
    const out = linkPinIn([p], p.id, dream.id, [dream]);
    expect(out).toHaveLength(2);
    expect(out[1]).toMatchObject({ tripId: dream.id, status: "wishlist", visitedOn: undefined });
  });
});

describe("newTripFor", () => {
  it("sekmeye göre hayal, yaklaşan ya da geçmiş seyahat oluşturur", () => {
    expect(newTripFor("dream")).toMatchObject({ kind: "dream", title: "Hayalimdeki seyahat" });
    const up = newTripFor("upcoming");
    expect(up.title).toBe("Yeni seyahat planı");
    expect(viewOf(up)).toBe("upcoming");
    expect(newTripFor("done")).toMatchObject({ title: "Yeni seyahat" });
  });
});

describe("dreamTripRecords", () => {
  it("şehir hayalinde yakındaki bağımsız istek pinini bağlar", () => {
    const near = pin({ status: "wishlist", lat: 48.85, lng: 2.35 });
    const { trip: t, linkPins } = dreamTripRecords({ kind: "city", name: "Paris", countryCode: "FR", lat: 48.86, lng: 2.35 } as never);
    expect(t.kind).toBe("dream");
    const out = linkPins!([near]);
    expect(out).toHaveLength(1);
    expect(out[0].tripId).toBe(t.id);
  });

  it("ülke hayalinde pin eklemez", () => {
    expect(dreamTripRecords({ kind: "country", name: "Fransa", countryCode: "FR" } as never).linkPins).toBeNull();
  });
});

describe("tripDays", () => {
  it("iki tarih belliyse gün sayısını verir", () => {
    expect(tripDays(trip({ startDate: "2026-05-01", endDate: "2026-05-05" }))).toBe(5);
    expect(tripDays(trip({ startDate: "2026-05-01" }))).toBeNull();
  });
});

describe("addPlaceIn", () => {
  const today = "2026-12-21";
  const place = { name: "Lizbon", nameEn: "Lisbon", displayName: "Lizbon, Portekiz", lat: 38.72, lng: -9.14, country: "Portekiz", countryCode: "PT" };

  it("yaklaşan seyahate aramadan seçilen yeri 'gidilecek' pin olarak ekler", () => {
    const t = trip({ startDate: "2027-03-01", endDate: "2027-03-05" });
    const { pins, pinId, added } = addPlaceIn([], place, t, today);
    expect(added).toBe(true);
    expect(pins).toHaveLength(1);
    expect(pins[0]).toMatchObject({ id: pinId, name: "Lizbon", nameEn: "Lisbon", status: "wishlist", tripId: t.id, countryCode: "PT" });
  });

  it("gerçekleşmiş seyahate 'gittim' olarak ekler", () => {
    const t = trip({ startDate: "2025-03-01", endDate: "2025-03-05" });
    expect(addPlaceIn([], place, t, today).pins[0].status).toBe("visited");
  });

  it("aynı yerdeki seyahatsiz gidilecek pini yenisini eklemeden bağlar", () => {
    const t = trip({ kind: "dream" });
    const p = pin({ status: "wishlist", lat: 38.721, lng: -9.141 });
    const out = addPlaceIn([p], place, t, today);
    expect(out.pins).toHaveLength(1);
    expect(out).toMatchObject({ pinId: p.id, added: true });
    expect(out.pins[0].tripId).toBe(t.id);
  });

  it("gidilmiş pini planlanan seyahate taşımaz, yeni gidilecek pin ekler", () => {
    const t = trip({ kind: "dream" });
    const p = pin({ status: "visited", lat: 38.72, lng: -9.14 });
    const out = addPlaceIn([p], place, t, today);
    expect(out.pins).toHaveLength(2);
    expect(out.pins[0]).toBe(p);
    expect(out.pins[1]).toMatchObject({ status: "wishlist", tripId: t.id });
  });

  it("yer seyahatte zaten varsa bir şey değiştirmez", () => {
    const t = trip({ kind: "dream" });
    const p = pin({ status: "wishlist", tripId: t.id, lat: 38.72, lng: -9.14 });
    const ps = [p];
    expect(addPlaceIn(ps, place, t, today)).toEqual({ pins: ps, pinId: p.id, added: false });
  });
});
