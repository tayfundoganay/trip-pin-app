// OpenStreetMap Nominatim ile ücretsiz, anahtarsız yer arama.
// Kullanım politikası: saniyede en fazla 1 istek. https://operations.osmfoundation.org/policies/nominatim/

const BASE = "https://nominatim.openstreetmap.org";

export interface GeoResult {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  country?: string;
  countryCode?: string;
}

interface NominatimItem {
  name?: string;
  display_name: string;
  lat: string;
  lon: string;
  address?: { country?: string; country_code?: string; city?: string; town?: string; village?: string };
}

function toResult(item: NominatimItem): GeoResult {
  const a = item.address ?? {};
  return {
    name: item.name || a.city || a.town || a.village || item.display_name.split(",")[0],
    displayName: item.display_name,
    lat: parseFloat(item.lat),
    lng: parseFloat(item.lon),
    country: a.country,
    countryCode: a.country_code?.toUpperCase(),
  };
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<GeoResult[]> {
  const url = `${BASE}/search?format=jsonv2&addressdetails=1&limit=6&accept-language=tr&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error("Yer araması başarısız oldu");
  const data = (await res.json()) as NominatimItem[];
  return data.map(toResult);
}

export async function reverseGeocode(lat: number, lng: number): Promise<GeoResult | null> {
  const url = `${BASE}/reverse?format=jsonv2&addressdetails=1&zoom=10&accept-language=tr&lat=${lat}&lon=${lng}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as NominatimItem & { error?: string };
    if (data.error) return null;
    return { ...toResult(data), lat, lng };
  } catch {
    return null;
  }
}
