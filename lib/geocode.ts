// OpenStreetMap Nominatim ile ücretsiz, anahtarsız yer arama.
// Kullanım politikası: saniyede en fazla 1 istek. https://operations.osmfoundation.org/policies/nominatim/

import { fixCyprus } from "./cyprus";
import type { PinCategory } from "./types";

const BASE = "https://nominatim.openstreetmap.org";

export interface GeoResult {
  /** Türkçe ad (yoksa İngilizce, o da yoksa yerel ad). */
  name: string;
  /** İngilizce ad; Türkçe adla aynıysa boş bırakılır. */
  nameEn?: string;
  displayName: string;
  lat: number;
  lng: number;
  country?: string;
  countryCode?: string;
  /** OSM türünden tahmin edilen pin kategorisi (müze, restoran, otel…). */
  category?: PinCategory;
  /** Yer türü: "country", "state", "city", "town", "village"… */
  placeType?: string;
  /** Sınır kutusu [güney, kuzey, batı, doğu]; harita bu alana sığdırılır. */
  bbox?: [number, number, number, number];
}

interface NominatimItem {
  name?: string;
  namedetails?: Record<string, string> | null;
  display_name: string;
  lat: string;
  lon: string;
  category?: string;
  type?: string;
  addresstype?: string;
  boundingbox?: [string, string, string, string];
  address?: Partial<
    Record<"country" | "country_code" | "city" | "town" | "village" | "municipality" | "province" | "county" | "state", string>
  >;
}

// Önce Türkçe, yoksa İngilizce; yerel dildeki adlar ancak ikisi de yoksa kullanılır.
const LANG = "tr,en";

function toResult(item: NominatimItem): GeoResult {
  return fixCyprus(toResultRaw(item));
}

function toResultRaw(item: NominatimItem): GeoResult {
  const a = item.address ?? {};
  const nd = item.namedetails ?? {};
  const tr = nd["name:tr"];
  const en = nd["name:en"] || nd["int_name"];
  const name = tr || en || item.name || a.city || a.town || a.village || item.display_name.split(",")[0];
  return {
    name,
    nameEn: en && en !== name ? en : undefined,
    displayName: item.display_name,
    lat: parseFloat(item.lat),
    lng: parseFloat(item.lon),
    country: a.country,
    countryCode: a.country_code?.toUpperCase(),
    category: guessCategory(item),
    placeType: item.addresstype,
    bbox: item.boundingbox ? (item.boundingbox.map(Number) as [number, number, number, number]) : undefined,
  };
}

const SETTLEMENTS = new Set(["city", "town", "village", "suburb", "municipality", "hamlet", "quarter", "neighbourhood"]);

/** Nominatim'in OSM sınıf/türünden pin kategorisi tahmini. */
export function guessCategory(item: { category?: string; type?: string; addresstype?: string }): PinCategory | undefined {
  const c = item.category ?? "";
  const t = item.type ?? "";
  if (SETTLEMENTS.has(item.addresstype ?? "") || (c === "place" && SETTLEMENTS.has(t))) return "city";
  if (c === "tourism") {
    if (["museum", "gallery"].includes(t)) return "museum";
    if (["hotel", "hostel", "guest_house", "motel", "apartment", "chalet", "camp_site", "caravan_site"].includes(t)) return "stay";
    if (["attraction", "viewpoint", "artwork", "monument", "theme_park", "zoo"].includes(t)) return "landmark";
  }
  if (c === "historic") return "landmark";
  if (c === "amenity") {
    if (["restaurant", "fast_food", "food_court", "ice_cream"].includes(t)) return "food";
    if (t === "cafe") return "cafe";
    if (["bar", "pub", "nightclub", "biergarten"].includes(t)) return "nightlife";
    if (t === "place_of_worship") return "landmark";
  }
  if (c === "natural") return t === "beach" ? "beach" : "nature";
  if (c === "leisure") {
    if (t === "beach_resort") return "beach";
    if (["park", "nature_reserve", "garden"].includes(t)) return "nature";
  }
  if (c === "boundary" && ["national_park", "protected_area"].includes(t)) return "nature";
  if (c === "shop") return "shopping";
  if (c === "building" && ["hotel"].includes(t)) return "stay";
  return undefined;
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<GeoResult[]> {
  const url = `${BASE}/search?format=jsonv2&addressdetails=1&namedetails=1&limit=6&accept-language=${LANG}&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error("Yer araması başarısız oldu");
  const data = (await res.json()) as NominatimItem[];
  return data.map(toResult);
}

/** Bu yakınlıktan sonra dokunulan nokta şehir değil, oradaki yer (müze, restoran…) olarak aranır. */
const PLACE_ZOOM = 16;
/** Bu sınıflar bir "yer" adı değildir: yol, kapı numarası, idari sınır… */
const NOT_A_PLACE = new Set(["highway", "place", "boundary", "building", "landuse", "railway", "waterway"]);

/** Yakından dokunulan noktanın adı: orada adı olan bir yer varsa o, yoksa (yol, ev) bulunduğu yerleşim. */
export function nameTappedPlace(item: NominatimItem): Pick<GeoResult, "name" | "nameEn" | "category"> {
  const r = toResult(item);
  if (item.name && !NOT_A_PLACE.has(item.category ?? "")) return { name: r.name, nameEn: r.nameEn, category: r.category ?? "other" };
  const a = item.address ?? {};
  return { name: a.city || a.town || a.village || a.municipality || a.province || a.county || a.state || r.name };
}

/** Koordinattan yer. `mapZoom` haritanın yakınlığıdır: uzaktan bakarken şehir, yakından bakarken dokunulan yer döner. */
export async function reverseGeocode(lat: number, lng: number, mapZoom = 0): Promise<GeoResult | null> {
  const close = mapZoom >= PLACE_ZOOM;
  const url = `${BASE}/reverse?format=jsonv2&addressdetails=1&namedetails=1&zoom=${close ? 18 : 10}&accept-language=${LANG}&lat=${lat}&lon=${lng}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as NominatimItem & { error?: string };
    if (data.error) return null;
    const base = { ...toResult(data), lat, lng, bbox: undefined };
    // Uzaktan dokunulan nokta için kategori anlamlı değil (yakındaki şehir döner).
    return fixCyprus(close ? { ...base, nameEn: undefined, category: undefined, ...nameTappedPlace(data) } : { ...base, category: undefined });
  } catch {
    return null;
  }
}
