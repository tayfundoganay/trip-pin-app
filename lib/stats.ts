import { CONTINENTS, COUNTRIES, type Continent } from "./countries";
import type { Pin } from "./types";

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

export interface ContinentStat {
  code: Continent;
  name: string;
  /** Kıtadaki bağımsız ülke sayısı. */
  total: number;
  /** Gezilen bağımsız ülkeler (Türkçe ada göre sıralı). */
  countries: { code: string; name: string }[];
  /** Gezilen bağlı bölgeler (Grönland, Porto Riko vb.); yüzdeye katılmaz. */
  territories: { code: string; name: string }[];
}

const collator = new Intl.Collator("tr");

export function continentStats(visited: Set<string>): ContinentStat[] {
  return CONTINENTS.map(({ code, name }) => {
    const all = Object.entries(COUNTRIES).filter(([, [, c]]) => c === code);
    const pick = (independent: 0 | 1) =>
      all
        .filter(([cc, [, , ind]]) => ind === independent && visited.has(cc))
        .map(([cc, [n]]) => ({ code: cc, name: n }))
        .sort((a, b) => collator.compare(a.name, b.name));
    return {
      code,
      name,
      total: all.filter(([, [, , ind]]) => ind === 1).length,
      countries: pick(1),
      territories: pick(0),
    };
  });
}

export const WORLD_COUNTRY_COUNT = Object.values(COUNTRIES).filter(([, , ind]) => ind === 1).length;
