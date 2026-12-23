import { describe, expect, it } from "vitest";
import { CLUSTER_MAX_ZOOM, clusterPins } from "../clusterPins";
import { pin } from "./fixtures";

const a = pin({ lat: 41.0, lng: 29.0 });
const b = pin({ lat: 41.02, lng: 29.02 });
const far = pin({ lat: 48.85, lng: 2.35 });

describe("clusterPins", () => {
  it("uzaktan yakın pinleri birleştirir, uzak pini ayrı tutar", () => {
    const c = clusterPins([a, b, far], 4);
    expect(c.map((x) => x.pins.length)).toEqual([2, 1]);
    expect(c[0].lat).toBeCloseTo(41.01);
  });
  it("yakınlaşınca ayırır", () => {
    expect(clusterPins([a, b, far], 13)).toHaveLength(3);
    expect(clusterPins([a, pin({ lat: a.lat, lng: a.lng })], CLUSTER_MAX_ZOOM)).toHaveLength(2);
  });
  it("seçili pini gruba katmaz", () => {
    expect(clusterPins([a, b], 4, a.id).map((x) => x.pins.map((p) => p.id))).toEqual([[a.id], [b.id]]);
  });
});
