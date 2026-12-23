"use client";

// Ülke sınırları (public/data/countries.geojson, Natural Earth): silüet bilmece, haritada bul ve içe aktarılan pinlerin ülkesi için.

import { COUNTRIES } from "../countries";
import { fixCyprus } from "../cyprus";

type Ring = [number, number][];
interface Feature {
  properties: { c: string };
  geometry: { type: "Polygon"; coordinates: Ring[] } | { type: "MultiPolygon"; coordinates: Ring[][] };
}

export const countriesUrl = () => `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/data/countries.geojson`;

let shapes: Promise<Map<string, Ring[][]>> | null = null;

function loadShapes() {
  shapes ??= fetch(countriesUrl())
    .then((r) => r.json() as Promise<{ features: Feature[] }>)
    .then((fc) => {
      const m = new Map<string, Ring[][]>();
      for (const f of fc.features) {
        const g = f.geometry;
        m.set(f.properties.c, g.type === "Polygon" ? [g.coordinates] : g.coordinates);
      }
      return m;
    })
    .catch(() => {
      shapes = null;
      return new Map<string, Ring[][]>();
    });
  return shapes;
}

export interface ShapePath {
  d: string;
  width: number;
  height: number;
}

/**
 * Ülkenin SVG yolu (eşdikdörtgen izdüşüm, enleme göre düzeltilmiş).
 * Ana kara parçasından çok uzaktaki küçük adalar (ör. Fransa'nın denizaşırı bölgeleri) atlanır.
 */
export async function countryShape(code: string, size = 240): Promise<ShapePath | null> {
  const polys = (await loadShapes()).get(code);
  if (!polys?.length) return null;
  // 180. meridyeni aşan ülkeler (Rusya, Fiji): batı boylamlarını doğuya kaydır.
  const lngs = polys.flatMap((p) => p[0].map(([x]) => x));
  const wrap = Math.max(...lngs) - Math.min(...lngs) > 180;
  const fix = ([x, y]: [number, number]): [number, number] => [wrap && x < 0 ? x + 360 : x, y];
  const fixed = polys.map((p) => p.map((r) => r.map(fix)));

  // En büyük parçanın etrafındaki alanı kullan; çok uzak parçaları at.
  const area = (r: Ring) => Math.abs(r.reduce((s, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x * y2 - x2 * y; }, 0)) / 2;
  const bbox = (r: Ring) => {
    const xs = r.map((p) => p[0]);
    const ys = r.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  const main = fixed.reduce((a, b) => (area(b[0]) > area(a[0]) ? b : a));
  const [mx0, my0, mx1, my1] = bbox(main[0]);
  const span = Math.max(mx1 - mx0, my1 - my0, 4);
  const kept = fixed.filter((p) => {
    const [x0, y0, x1, y1] = bbox(p[0]);
    return x1 > mx0 - span && x0 < mx1 + span && y1 > my0 - span && y0 < my1 + span;
  });

  const all = kept.flatMap((p) => p[0]);
  const [x0, y0, x1, y1] = bbox(all);
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
  const w = (x1 - x0) * k;
  const h = y1 - y0;
  const scale = size / Math.max(w, h);
  const width = Math.max(1, Math.round(w * scale));
  const height = Math.max(1, Math.round(h * scale));
  const pt = ([x, y]: [number, number]) => `${(((x - x0) * k) * scale).toFixed(1)},${((y1 - y) * scale).toFixed(1)}`;
  const d = kept
    .flatMap((p) => p.map((r) => `M${r.map(pt).join("L")}Z`))
    .join("");
  return { d, width, height };
}

/** Kıyıda sadeleştirilmiş sınırın biraz dışında kalan nokta en yakın ülkeye yazılır (derece). */
const COAST_SLOP = 0.25;

/** Noktanın ülkesi (çevrimdışı, sınır dosyasından); açık denizde boş. */
export async function countryAt(lat: number, lng: number): Promise<{ country?: string; countryCode?: string }> {
  const at = (code: string) => {
    const { countryCode } = fixCyprus({ lat, lng, countryCode: code });
    return { countryCode, country: COUNTRIES[countryCode]?.[0] };
  };
  const k = Math.cos((lat * Math.PI) / 180);
  let near: string | undefined;
  let best = COAST_SLOP ** 2;
  for (const [code, polys] of await loadShapes()) {
    for (const rings of polys) {
      let inside = false;
      // Bütün halkalar birlikte sayılır: delikteki (ör. Lesotho) nokta dışarıda kalır.
      for (const ring of rings) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
          const d = ((xi - lng) * k) ** 2 + (yi - lat) ** 2;
          if (d < best) {
            best = d;
            near = code;
          }
        }
      }
      if (inside) return at(code);
    }
  }
  return near ? at(near) : {};
}
