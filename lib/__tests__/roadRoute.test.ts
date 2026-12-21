import { describe, expect, it } from "vitest";
import {
  decodePolyline,
  encodePolyline,
  groupRuns,
  parseInput,
  simplify,
  splitRoute,
  type LngLat,
} from "../../supabase/functions/road-route/road";
import { drivingParts, googleDirectionsUrl, legDirectionsUrl } from "../googleMaps";
import { roadKey, roadProfile } from "../roadRoute";
import { routeSummary } from "../route";
import { pin } from "./fixtures";

const ist: LngLat = [28.9784, 41.0082];
const izmit: LngLat = [29.9187, 40.7654];
const ank: LngLat = [32.8597, 39.9334];

describe("polyline", () => {
  it("Google örneğini kodlar ve geri çözer", () => {
    // https://developers.google.com/maps/documentation/utilities/polylinealgorithm
    const pts: LngLat[] = [
      [-120.2, 38.5],
      [-120.95, 40.7],
      [-126.453, 43.252],
    ];
    expect(encodePolyline(pts)).toBe("_p~iF~ps|U_ulLnnqC_mqNvxq`@");
    expect(decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@")).toEqual(pts);
  });
});

describe("simplify", () => {
  it("doğru üzerindeki noktaları atar, köşeyi tutar", () => {
    const line: LngLat[] = [
      [0, 0],
      [0.5, 0],
      [1, 0],
      [1, 1],
    ];
    expect(simplify(line, 0.01)).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
  });
});

describe("parseInput", () => {
  it("geçerli bacakları kabul eder", () => {
    expect(parseInput({ legs: [{ from: ist, to: ank, profile: "driving-car" }] })).toHaveLength(1);
  });
  it("boş, bozuk ya da çok uzun bacakları reddeder", () => {
    expect(typeof parseInput({})).toBe("string");
    expect(typeof parseInput({ legs: [{ from: [999, 0], to: ank, profile: "driving-car" }] })).toBe("string");
    expect(typeof parseInput({ legs: [{ from: ist, to: ank, profile: "cycling" }] })).toBe("string");
    expect(typeof parseInput({ legs: [{ from: ist, to: ank, profile: "foot-walking" }] })).toBe("string");
    expect(typeof parseInput({ legs: Array(13).fill({ from: ist, to: ank, profile: "driving-car" }) })).toBe("string");
  });
});

describe("groupRuns", () => {
  it("birbirine bağlı aynı profildeki bacakları birleştirir", () => {
    const legs = parseInput({
      legs: [
        { from: ist, to: izmit, profile: "driving-car" },
        { from: izmit, to: ank, profile: "driving-car" },
      ],
    });
    if (typeof legs === "string") throw new Error(legs);
    expect(groupRuns(legs)).toEqual([[0, 1]]);
    expect(
      groupRuns([
        { from: ist, to: izmit, profile: "driving-car" },
        { from: ank, to: ist, profile: "driving-car" },
      ]),
    ).toEqual([[0], [1]]);
  });
});

describe("splitRoute", () => {
  it("rotayı durak indekslerinden bacaklara böler", () => {
    const pts: LngLat[] = [ist, [29.5, 40.9], izmit, [31, 40.5], ank];
    const legs = splitRoute(pts, [0, 2, 4], [
      { distance: 110_000, duration: 5400 },
      { distance: 340_000, duration: 12600 },
    ]);
    expect(legs).toHaveLength(2);
    expect(legs![0].km).toBe(110);
    expect(decodePolyline(legs![0].polyline)[0]).toEqual(ist);
    expect(decodePolyline(legs![1].polyline).at(-1)).toEqual(ank);
  });
  it("tutarsız yanıtta null döner", () => {
    expect(splitRoute([ist, ank], [0, 1], [])).toBeNull();
  });
});

describe("Google Maps bağlantıları", () => {
  const a = pin({ id: "a", name: "İstanbul", lat: ist[1], lng: ist[0] });
  const b = pin({ id: "b", name: "İzmit", lat: izmit[1], lng: izmit[0] });
  const c = pin({ id: "c", name: "Ankara", lat: ank[1], lng: ank[0] });

  it("araba yol tarifinde ara durakları ekler, toplu taşımada eklemez", () => {
    const car = new URL(googleDirectionsUrl([a, b, c], "driving"));
    expect(car.searchParams.get("travelmode")).toBe("driving");
    expect(car.searchParams.get("waypoints")).toBe("40.765400,29.918700");
    const transit = new URL(googleDirectionsUrl([a, b, c], "transit"));
    expect(transit.searchParams.get("waypoints")).toBeNull();
  });

  it("uçak bacağına bağlantı vermez, trende toplu taşıma açar", () => {
    const [leg] = routeSummary([a, c], "train").legs;
    expect(new URL(legDirectionsUrl(leg)!).searchParams.get("travelmode")).toBe("transit");
    const [fly] = routeSummary([a, c], "flight").legs;
    expect(legDirectionsUrl(fly)).toBeNull();
  });

  it("arabalı bölümleri ara durak sınırına göre böler", () => {
    const stops = Array.from({ length: 6 }, (_, i) => pin({ id: `p${i}`, name: `D${i}`, lat: 40 + i * 0.1, lng: 29 }));
    const legs = routeSummary(stops, "car").legs; // 5 bacak
    expect(drivingParts(legs, 9)).toHaveLength(1);
    const mobile = drivingParts(legs, 3); // bağlantı başına 4 bacak
    expect(mobile.map((p) => [p.from, p.to])).toEqual([
      ["D0", "D4"],
      ["D4", "D5"],
    ]);
  });
});

describe("roadKey", () => {
  it("araba ve otobüs karayolu, tren ve uçak gerçek yol almaz", () => {
    expect(roadProfile("bus")).toBe("driving-car");
    expect(roadProfile("train")).toBeNull();
    const a = pin({ id: "a", lat: ist[1], lng: ist[0] });
    const c = pin({ id: "c", lat: ank[1], lng: ank[0] });
    expect(roadKey(routeSummary([a, c], "car").legs[0])).toMatch(/^driving-car:/);
    expect(roadKey(routeSummary([a, c], "walk").legs[0])).toBeNull(); // yürüyüş için çok uzun
  });
});
