import type { Position } from "geojson";
import { COUNTRIES, type Continent } from "./countries";
import { continentStats, WORLD_COUNTRY_COUNT } from "./stats";
import type { Pin } from "./types";

// Kazı-kazan dünya posteri: harita izdüşümü, poster verisi ve tek sayfalık PDF. Çizim components/share/WorldPoster.tsx'te.

/**
 * Baskı ölçüleri. px: görselin piksel boyutu. A3 300 dpi 17,4 megapiksel eder; iOS Safari 16,7 megapikselden büyük
 * tuvali çizmediği için A3 yaklaşık 290 dpi'dır.
 */
export const POSTER_SIZES = {
  A4: { px: [3508, 2480], pt: [841.89, 595.28] },
  A3: { px: [4800, 3394], pt: [1190.55, 841.89] },
} as const;
export type PosterSize = keyof typeof POSTER_SIZES;

const RAD = Math.PI / 180;

/** Natural Earth izdüşümü (Šavrič ve ark.): dünya haritası posterlerinde alışılmış, kutupları fazla şişirmeyen görünüm. */
export function naturalEarth(lng: number, lat: number): [number, number] {
  const p2 = (lat * RAD) ** 2;
  const p4 = p2 * p2;
  return [
    lng * RAD * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4))),
    lat * RAD * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4))),
  ];
}

const X_MAX = naturalEarth(180, 0)[0];
const Y_MAX = naturalEarth(0, 90)[1];
/** Dünya haritasının genişlik / yükseklik oranı. */
export const WORLD_RATIO = X_MAX / Y_MAX;

/** Bütün dünyayı sol üst köşesi (x, y) olan w genişliğindeki alana yerleştirir. */
export function worldProjection(x: number, y: number, w: number) {
  const k = w / (2 * X_MAX);
  return (lng: number, lat: number): [number, number] => {
    const [px, py] = naturalEarth(lng, lat);
    return [x + (px + X_MAX) * k, y + (Y_MAX - py) * k];
  };
}

/** İzdüşümü yapılmış halkanın alanı ve ağırlık merkezi. */
export function ringCenter(ring: [number, number][]): { area: number; center: [number, number] } {
  let a = 0, cx = 0, cy = 0;
  const [ox, oy] = ring[0];
  for (let i = 0; i < ring.length; i++) {
    const x1 = ring[i][0] - ox, y1 = ring[i][1] - oy;
    const next = ring[(i + 1) % ring.length];
    const x2 = next[0] - ox, y2 = next[1] - oy;
    const cross = x1 * y2 - x2 * y1;
    a += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  if (!a) return { area: 0, center: [ox, oy] };
  return { area: Math.abs(a) / 2, center: [ox + cx / (3 * a), oy + cy / (3 * a)] };
}

export interface PosterData {
  /** Gezilen ülke ve bağlı bölgelerin kodları. */
  visited: Set<string>;
  /** Gezilen bağımsız ülke sayısı (istatistikteki gibi). */
  countries: number;
  percent: number;
  continents: number;
  cities: number;
  legend: { code: Continent; name: string; visited: number; total: number }[];
  /** Gezilen ülke → oradaki ilk pin; sınır dosyasında olmayan küçük yerler (ör. Cebelitarık) noktayla gösterilir. */
  points: Map<string, [number, number]>;
}

export function posterData(pins: Pin[]): PosterData {
  const stats = continentStats(pins);
  const countries = stats.reduce((s, c) => s + c.countries.length, 0);
  const points = new Map<string, [number, number]>();
  for (const p of pins) {
    if (p.status === "visited" && p.countryCode && COUNTRIES[p.countryCode] && !points.has(p.countryCode)) {
      points.set(p.countryCode, [p.lng, p.lat]);
    }
  }
  return {
    visited: new Set(points.keys()),
    countries,
    percent: Math.round((countries / WORLD_COUNTRY_COUNT) * 100),
    continents: stats.filter((c) => c.countries.length + c.territories.length > 0).length,
    cities: stats.reduce((s, c) => s + c.placeCount, 0),
    legend: stats.filter((c) => c.total > 0).map((c) => ({ code: c.code, name: c.name, visited: c.countries.length, total: c.total })),
    points,
  };
}

/**
 * Haritada görünmeyecek kadar küçük gezilen ülkelerin (Malta, Singapur…) işaret noktaları.
 * minArea: izdüşüm birimiyle en büyük parçanın alanı bundan küçükse nokta konur.
 */
export function posterDots(
  data: Pick<PosterData, "visited" | "points">,
  shapes: Map<string, Position[][][]>,
  project: (lng: number, lat: number) => [number, number],
  minArea: number,
): { code: string; at: [number, number] }[] {
  const out: { code: string; at: [number, number] }[] = [];
  for (const code of data.visited) {
    let best: { area: number; center: [number, number] } | null = null;
    for (const poly of shapes.get(code) ?? []) {
      const r = ringCenter(poly[0].map(([x, y]) => project(x, y)));
      if (!best || r.area > best.area) best = r;
    }
    if (best) {
      if (best.area < minArea) out.push({ code, at: best.center });
    } else {
      const p = data.points.get(code);
      if (p) out.push({ code, at: project(p[0], p[1]) });
    }
  }
  return out;
}

/** Bir JPEG'i bütün sayfayı kaplayacak şekilde tek sayfalık PDF'e koyar. */
export function jpegPdf(jpeg: Uint8Array<ArrayBuffer>, [w, h]: readonly [number, number], [pw, ph]: readonly [number, number]): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (d: string | Uint8Array<ArrayBuffer>) => {
    const b = typeof d === "string" ? enc.encode(d) : d;
    parts.push(b);
    size += b.length;
  };
  const obj = (body: string, stream?: Uint8Array<ArrayBuffer>) => {
    offsets.push(size);
    push(`${offsets.length} 0 obj\n${body}\n`);
    if (stream) {
      push("stream\n");
      push(stream);
      push("\nendstream\n");
    }
    push("endobj\n");
  };
  const content = enc.encode(`q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`);
  push("%PDF-1.4\n");
  obj("<< /Type /Catalog /Pages 2 0 R >>");
  obj("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  obj(
    `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`,
    jpeg,
  );
  obj(`<< /Length ${content.length} >>`, content);
  const xref = size;
  const rows = offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${rows}trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}
