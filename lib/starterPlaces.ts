import type { GeoResult } from "./geocode";

const city = (name: string, country: string, countryCode: string, lat: number, lng: number): GeoResult => ({
  name,
  country,
  countryCode,
  lat,
  lng,
  category: "city",
  displayName: country,
});

/** Hiç pini olmayan kullanıcıya tek dokunuşluk başlangıç önerileri. */
export const STARTER_PLACES: GeoResult[] = [
  city("İstanbul", "Türkiye", "TR", 41.0082, 28.9784),
  city("İzmir", "Türkiye", "TR", 38.4237, 27.1428),
  city("Antalya", "Türkiye", "TR", 36.8969, 30.7133),
  city("Roma", "İtalya", "IT", 41.8933, 12.4829),
  city("Paris", "Fransa", "FR", 48.8566, 2.3522),
  city("Londra", "Birleşik Krallık", "GB", 51.5074, -0.1278),
];
