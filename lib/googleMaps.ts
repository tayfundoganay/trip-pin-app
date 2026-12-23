// Google Maps yol tarifi bağlantıları (Maps URLs). API anahtarı, kota ve ücret yoktur;
// bağlantı Google Maps'i (uygulama ya da tarayıcı) hazır bir yol tarifiyle açar.
// https://developers.google.com/maps/documentation/urls/get-started

import type { RouteLeg } from "./route";
import type { LegMode } from "./types";

export type GoogleTravelMode = "driving" | "walking" | "transit";

/** Bir bacağın Google Maps'teki ulaşım şekli; uçak için yol tarifi yok. */
export function googleTravelMode(mode: LegMode): GoogleTravelMode | null {
  switch (mode) {
    case "car":
      return "driving";
    case "walk":
      return "walking";
    case "bus":
    case "train":
    case "transit":
      return "transit";
    case "flight":
      return null;
  }
}

type Point = { lat: number; lng: number };
const coord = (p: Point) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

/** Noktalar arasında (ilk: başlangıç, son: varış, aradakiler: ara durak) yol tarifi bağlantısı. */
export function googleDirectionsUrl(points: Point[], mode: GoogleTravelMode): string {
  const q = new URLSearchParams({ api: "1", origin: coord(points[0]), destination: coord(points[points.length - 1]), travelmode: mode });
  // Toplu taşımada Google ara durak kabul etmez.
  const mid = mode === "transit" ? [] : points.slice(1, -1);
  if (mid.length) q.set("waypoints", mid.map(coord).join("|"));
  return `https://www.google.com/maps/dir/?${q.toString()}`;
}

/** Bulunulan yerden verilen noktaya yol tarifi: başlangıcı ve ulaşım şeklini Google Maps seçtirir. */
export function googlePlaceDirectionsUrl(p: Point): string {
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: coord(p) }).toString()}`;
}

/** Tek bacağın yol tarifi bağlantısı; uçakta null. */
export function legDirectionsUrl(leg: RouteLeg): string | null {
  const mode = googleTravelMode(leg.mode);
  return mode ? googleDirectionsUrl([leg.from, leg.to], mode) : null;
}

/** Google Maps'in bir bağlantıda kabul ettiği ara durak sayısı: mobilde 3, diğerlerinde 9. */
export const MAX_WAYPOINTS_DESKTOP = 9;
export const MAX_WAYPOINTS_MOBILE = 3;

export interface DrivingPart {
  url: string;
  /** Bölümün ilk ve son durağının adı. */
  from: string;
  to: string;
  stops: number;
}

/**
 * Arka arkaya arabayla gidilen bacakları tek yol tarifinde birleştirir. Uçak, tren gibi bir bacak araya girince
 * yeni bölüm başlar; bir bölüm ara durak sınırını aşarsa son durağı bir sonrakinin başlangıcı olacak şekilde bölünür.
 * Yalnızca iki ya da daha fazla bacağı olan bölümler döner (tek bacak için bacağın kendi bağlantısı yeter).
 */
export function drivingParts(legs: RouteLeg[], maxWaypoints = MAX_WAYPOINTS_DESKTOP): DrivingPart[] {
  const runs: RouteLeg[][] = [];
  let cur: RouteLeg[] = [];
  for (const l of legs) {
    if (l.mode === "car") cur.push(l);
    else if (cur.length) {
      runs.push(cur);
      cur = [];
    }
  }
  if (cur.length) runs.push(cur);

  const perLink = maxWaypoints + 1; // bir bağlantıdaki bacak sayısı
  const parts: DrivingPart[] = [];
  for (const run of runs) {
    if (run.length < 2) continue;
    for (let i = 0; i < run.length; i += perLink) {
      const chunk = run.slice(i, i + perLink);
      const points = [chunk[0].from, ...chunk.map((l) => l.to)];
      parts.push({
        url: googleDirectionsUrl(points, "driving"),
        from: chunk[0].from.name,
        to: chunk[chunk.length - 1].to.name,
        stops: points.length,
      });
    }
  }
  return parts;
}
