import { haversineKm } from "./route";

/** Konumu okunan fotoğraf. */
export interface LocatedPhoto {
  file: File;
  lat: number;
  lng: number;
  takenOn?: string;
}

/** Aynı yerde çekilmiş fotoğraflar; her biri bir pin önerisi olur. */
export interface PhotoGroup {
  lat: number;
  lng: number;
  /** İlk fotoğrafın çekildiği gün. */
  takenOn?: string;
  photos: LocatedPhoto[];
}

/** Bu kadar yakında çekilen fotoğraflar aynı yer sayılır (km). */
const SAME_PLACE_KM = 0.3;

/** Fotoğrafları çekildikleri yere göre gruplar (en eski gün önce). */
export function groupPhotos(photos: LocatedPhoto[]): PhotoGroup[] {
  const groups: PhotoGroup[] = [];
  const sorted = [...photos].sort((a, b) => (a.takenOn ?? "9999").localeCompare(b.takenOn ?? "9999"));
  for (const p of sorted) {
    const g = groups.find((x) => haversineKm(x, p) <= SAME_PLACE_KM);
    if (g) g.photos.push(p);
    else groups.push({ lat: p.lat, lng: p.lng, takenOn: p.takenOn, photos: [p] });
  }
  return groups;
}
