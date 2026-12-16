// Yerel şehir listesi ile hızlı, çevrimdışı çalışan, Türkçe karakterlere duyarsız şehir/ülke araması.
// Liste: public/data/cities.json (GeoNames, CC BY 4.0; scripts/build-cities.mjs ile üretilir).
// Türkiye'de 10 binin, dünyada 100 binin üstündeki şehirler ve tüm başkentler var.

import { COUNTRIES } from "./countries";
import { fixCyprus } from "./cyprus";
import type { GeoResult } from "./geocode";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** [ad, İngilizce ad ("" ise aynı), ülke kodu, enlem, boylam, nüfus] */
type CityRow = [string, string, string, number, number, number];

interface CityEntry {
  row: CityRow;
  keys: string[];
}

/**
 * Aramada karşılaştırma için metni sadeleştirir: Türkçe İ/ı/I farkı, büyük/küçük harf ve
 * şapka/nokta gibi işaretler yok sayılır ("İSTANBUL", "istanbul", "Istanbul" → "istanbul"; "Eskişehir" → "eskisehir").
 */
export function foldText(s: string) {
  return s
    .replace(/[İIı]/g, "i")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’'`´.\-‐]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

let loading: Promise<CityEntry[]> | null = null;

export function loadCities(): Promise<CityEntry[]> {
  loading ??= fetch(`${BASE_PATH}/data/cities.json`)
    .then((r) => {
      if (!r.ok) throw new Error("Şehir listesi yüklenemedi");
      return r.json() as Promise<CityRow[]>;
    })
    .then((rows) => rows.map((row) => ({ row, keys: [foldText(row[0]), ...(row[1] ? [foldText(row[1])] : [])] })))
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

/** Eşleşme kalitesi: 0 tam, 1 baştan, 2 bir kelimenin başından, 3 içinde. Eşleşmezse -1. */
function matchRank(keys: string[], q: string) {
  let best = -1;
  for (const k of keys) {
    const r = k === q ? 0 : k.startsWith(q) ? 1 : k.includes(` ${q}`) ? 2 : q.length >= 5 && k.includes(q) ? 3 : -1;
    if (r >= 0 && (best < 0 || r < best)) best = r;
  }
  return best;
}

function countryName(code: string) {
  return COUNTRIES[code]?.[0];
}

function cityToResult(row: CityRow): GeoResult {
  const [name, nameEn, cc, lat, lng] = row;
  const r = fixCyprus<GeoResult>({
    name,
    nameEn: nameEn || undefined,
    displayName: "",
    lat,
    lng,
    country: countryName(cc),
    countryCode: cc,
    category: "city",
    placeType: "city",
  });
  // Kıbrıs'ta ülke konuma göre düzeltildiği için ülke adı en son eklenir.
  const country = (r.countryCode && countryName(r.countryCode)) || r.country;
  return { ...r, country, displayName: [name, country].filter(Boolean).join(", ") };
}

/** Şehirleri yerel listeden arar; nüfusa ve eşleşmenin kalitesine göre sıralar. */
export async function searchCities(query: string, limit = 6): Promise<GeoResult[]> {
  const q = foldText(query);
  if (q.length < 2) return [];
  const list = await loadCities();
  const hits: { row: CityRow; rank: number }[] = [];
  for (const c of list) {
    const rank = matchRank(c.keys, q);
    if (rank >= 0) hits.push({ row: c.row, rank });
  }
  hits.sort((a, b) => a.rank - b.rank || b.row[5] - a.row[5]);
  return hits.slice(0, limit).map((h) => cityToResult(h.row));
}

const COUNTRY_KEYS = Object.entries(COUNTRIES).map(([code, [name]]) => ({ code, name, key: foldText(name) }));

/** Ülkeleri Türkçe adlarıyla arar (ör. "turkiye", "almanya", "japon"). */
export function searchCountries(query: string, limit = 4): { code: string; name: string }[] {
  const q = foldText(query);
  if (q.length < 2) return [];
  return COUNTRY_KEYS.map((c) => ({ ...c, rank: matchRank([c.key], q) }))
    .filter((c) => c.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, "tr"))
    .slice(0, limit)
    .map(({ code, name }) => ({ code, name }));
}

/** Aynı yeri iki kez göstermemek için: aynı ada sahip ve 25 km'den yakın sonuçlar aynı sayılır. */
export function sameResult(a: GeoResult, b: GeoResult) {
  const near = Math.abs(a.lat - b.lat) < 0.25 && Math.abs(a.lng - b.lng) < 0.3;
  if (!near) return false;
  const an = [a.name, a.nameEn].filter(Boolean).map((x) => foldText(x!));
  const bn = [b.name, b.nameEn].filter(Boolean).map((x) => foldText(x!));
  return an.some((x) => bn.includes(x));
}
