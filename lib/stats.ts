import { CONTINENTS, COUNTRIES, type Continent } from "./countries";
import type { Pin } from "./types";

const collator = new Intl.Collator("tr");

/** Pinin ülkesinin Türkçe adı (kod bilinmiyorsa Nominatim'in verdiği ad). */
export function countryName(p: Pin) {
  return (p.countryCode && COUNTRIES[p.countryCode]?.[0]) || p.country || "";
}

/** Gezilen ("Gittim") pinlerin ülke kodları. */
export function visitedCountryCodes(pins: Pin[]) {
  const s = new Set<string>();
  for (const p of pins) if (p.status === "visited" && p.countryCode && COUNTRIES[p.countryCode]) s.add(p.countryCode);
  return s;
}

/** Gezilen ülke kodu → o ülkede gezilen şehir/yer adları (tekil, alfabetik). */
export function visitedPlacesByCountry(pins: Pin[]) {
  const m = new Map<string, Map<string, string>>();
  for (const p of pins) {
    if (p.status !== "visited" || !p.countryCode || !COUNTRIES[p.countryCode]) continue;
    const name = p.name.trim();
    if (!name) continue;
    const key = name.toLocaleLowerCase("tr");
    const names = m.get(p.countryCode) ?? new Map<string, string>();
    if (!names.has(key)) names.set(key, name);
    m.set(p.countryCode, names);
  }
  return new Map([...m].map(([cc, names]) => [cc, [...names.values()].sort(collator.compare)]));
}

export interface CountryStat {
  code: string;
  name: string;
  /** Bu ülkede gezilen şehirler/yerler. */
  places: string[];
}

export interface ContinentStat {
  code: Continent;
  name: string;
  /** Kıtadaki bağımsız ülke sayısı. */
  total: number;
  /** Gezilen bağımsız ülkeler (Türkçe ada göre sıralı). */
  countries: CountryStat[];
  /** Gezilen bağlı bölgeler (Grönland, Porto Riko vb.); yüzdeye katılmaz. */
  territories: CountryStat[];
  /** Kıtada gezilen toplam şehir/yer sayısı. */
  placeCount: number;
}

export function continentStats(pins: Pin[]): ContinentStat[] {
  const places = visitedPlacesByCountry(pins);
  return CONTINENTS.map(({ code, name }) => {
    const all = Object.entries(COUNTRIES).filter(([, [, c]]) => c === code);
    const pick = (independent: 0 | 1) =>
      all
        .filter(([cc, [, , ind]]) => ind === independent && places.has(cc))
        .map(([cc, [n]]) => ({ code: cc, name: n, places: places.get(cc)! }))
        .sort((a, b) => b.places.length - a.places.length || collator.compare(a.name, b.name));
    const countries = pick(1);
    const territories = pick(0);
    return {
      code,
      name,
      total: all.filter(([, [, , ind]]) => ind === 1).length,
      countries,
      territories,
      placeCount: [...countries, ...territories].reduce((s, c) => s + c.places.length, 0),
    };
  });
}

export const WORLD_COUNTRY_COUNT = Object.values(COUNTRIES).filter(([, , ind]) => ind === 1).length;
