import type { Pin, Trip } from "../types";

let n = 0;

/** Test için pin: yalnızca gerekli alanlar verilir, gerisi varsayılan. */
export function pin(over: Partial<Pin> = {}): Pin {
  n++;
  return {
    id: `p${n}`,
    name: `Yer ${n}`,
    lat: 41,
    lng: 29,
    status: "visited",
    createdAt: `2026-01-01T00:00:${String(n % 60).padStart(2, "0")}Z`,
    ...over,
  };
}

export function trip(over: Partial<Trip> = {}): Trip {
  n++;
  return { id: `t${n}`, title: `Seyahat ${n}`, createdAt: `2026-01-01T00:00:${String(n % 60).padStart(2, "0")}Z`, ...over } as Trip;
}
