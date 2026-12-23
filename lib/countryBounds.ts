import type { Position } from "geojson";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** [güney, kuzey, batı, doğu] */
export type BBox = [number, number, number, number];

type Polys = Position[][][];

let cache: Promise<Map<string, Polys>> | null = null;

/** Ülke sınırlarını (haritanın da kullandığı public/data/countries.geojson) bir kez yükler. */
export function loadCountries() {
  cache ??= fetch(new URL(`${BASE_PATH}/data/countries.geojson`, window.location.href).href)
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    })
    .then((fc: { features: { properties: { c: string }; geometry: { type: string; coordinates: unknown } }[] }) => {
      const m = new Map<string, Polys>();
      for (const f of fc.features) {
        const g = f.geometry;
        const polys = g.type === "Polygon" ? [g.coordinates as Position[][]] : (g.coordinates as Polys);
        m.set(f.properties.c, [...(m.get(f.properties.c) ?? []), ...polys]);
      }
      return m;
    })
    .catch((e) => {
      cache = null;
      throw e;
    });
  return cache;
}

function ringBox(ring: Position[]): BBox {
  let s = 90, n = -90, w = 180, e = -180;
  for (const [x, y] of ring) {
    if (y < s) s = y;
    if (y > n) n = y;
    if (x < w) w = x;
    if (x > e) e = x;
  }
  return [s, n, w, e];
}

const area = ([s, n, w, e]: BBox) => (n - s) * (e - w);
const contains = ([s, n, w, e]: BBox, [lng, lat]: [number, number]) => lat >= s && lat <= n && lng >= w && lng <= e;
const union = (a: BBox, b: BBox): BBox => [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])];

/**
 * Ülkenin haritada gösterilecek alanı: ana kara (en büyük parça) ile gezilen pinlerin bulunduğu parçalar.
 * Böylece Fransa'da Guyana, ABD'de Hawaii gibi uzak parçalar, oraya gidilmediyse görünümü bozmaz.
 * Sınırlar yüklenemezse pinlerin kapladığı alan döner.
 */
export async function countryBounds(code: string, pins: [number, number][]): Promise<BBox | null> {
  const pinBox = pins.length ? pins.map(([lng, lat]): BBox => [lat, lat, lng, lng]).reduce(union) : null;
  let polys: Polys | undefined;
  try {
    polys = (await loadCountries()).get(code);
  } catch {
    return pinBox;
  }
  if (!polys?.length) return pinBox;
  const boxes = polys.map((p) => ringBox(p[0]));
  const main = boxes.reduce((a, b) => (area(b) > area(a) ? b : a));
  let box = main;
  for (const b of boxes) if (b !== main && pins.some((p) => contains(b, p))) box = union(box, b);
  // Tarih değiştirme çizgisini aşan birleşimler (ör. Rusya, Fiji) dünyayı kaplamasın.
  return box[3] - box[2] > 180 ? main : box;
}
