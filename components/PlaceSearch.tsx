"use client";

import { useEffect, useRef, useState } from "react";
import { foldText, sameResult, searchCities, searchCountries } from "@/lib/cities";
import { searchPlaces, type GeoResult } from "@/lib/geocode";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Şehir seçiminde kabul edilen OpenStreetMap yer türleri (müze, restoran gibi noktalar elenir). */
const CITY_TYPES = new Set(["city", "town", "village", "municipality", "province", "state", "county", "district", "borough", "suburb", "hamlet", "region"]);

interface Props {
  placeholder?: string;
  onSelect: (r: GeoResult) => void;
  /** "city": yalnızca yerleşim yerleri (profildeki ana şehir, rota başlangıcı gibi). Varsayılan: her türlü yer. */
  scope?: "any" | "city";
  /** Verilirse ülkeler de listelenir ve seçilince bu çağrılır. */
  onSelectCountry?: (code: string, name: string) => void;
}

interface CountryHit {
  code: string;
  name: string;
}

/**
 * Yer arama. Önce uygulamanın içindeki şehir listesinden anında (çevrimdışı da) sonuç gösterir,
 * ardından OpenStreetMap'te (Nominatim) arayıp diğer yerleri ekler. Türkçe karakterlere duyarsızdır:
 * "istanbul", "İstanbul", "ISTANBUL" aynı sonucu verir.
 */
export default function PlaceSearch({ placeholder = "Şehir, ülke veya yer ara…", onSelect, scope = "any", onSelectCountry }: Props) {
  const [q, setQ] = useState("");
  const [local, setLocal] = useState<GeoResult[]>([]);
  const [remote, setRemote] = useState<GeoResult[]>([]);
  const [countries, setCountries] = useState<CountryHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Uygulama içi liste: yazarken anında.
  useEffect(() => {
    const query = q.trim();
    setCountries(onSelectCountry ? searchCountries(query) : []);
    if (query.length < 2) {
      setLocal([]);
      return;
    }
    let cancelled = false;
    searchCities(query, scope === "city" ? 8 : 5)
      .then((r) => !cancelled && setLocal(r))
      .catch(() => !cancelled && setLocal([]));
    return () => {
      cancelled = true;
    };
  }, [q, scope, onSelectCountry]);

  // OpenStreetMap araması: kullanım politikası gereği bekleyerek (debounce).
  useEffect(() => {
    const query = q.trim();
    setRemote([]);
    setError(null);
    setLoading(query.length >= 3);
    if (query.length < 3) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await searchPlaces(query, ctrl.signal);
        setRemote(scope === "city" ? r.filter((x) => x.category === "city" || CITY_TYPES.has(x.placeType ?? "")) : r);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError("İnternette arama yapılamadı");
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 600);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, scope]);

  // Aynı yer iki kaynakta da varsa bir kez göster. Genel aramada OpenStreetMap sonucu tercih edilir
  // (sınır kutusu ve kategori bilgisi var); şehir seçiminde şehir merkezini veren yerel sonuç kalır.
  const results: GeoResult[] = [];
  for (const r of local) {
    const dup = remote.find((x) => sameResult(r, x));
    results.push(dup && scope === "any" ? { ...dup, name: r.name, nameEn: r.nameEn ?? dup.nameEn } : r);
  }
  for (const r of remote) if (!local.some((x) => sameResult(x, r))) results.push(r);
  const shown = results.slice(0, 8);

  const open = q.trim().length >= 2 && (loading || countries.length > 0 || shown.length > 0 || !!error || q.trim().length >= 3);
  const empty = !loading && !error && !countries.length && !shown.length && q.trim().length >= 3;

  // Mobilde klavye açıkken sonuçlar görünür kalsın.
  useEffect(() => {
    if (open) listRef.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  const clear = () => {
    setQ("");
    setLocal([]);
    setRemote([]);
    setCountries([]);
  };

  // "roma" yazınca Romanya'dan önce Roma gelsin: adı tam eşleşen bir şehir varsa ve ülke tam eşleşmiyorsa şehirler önce.
  const fq = foldText(q);
  const cityFirst = shown.some((r) => foldText(r.name) === fq) && !countries.some((c) => foldText(c.name) === fq);

  const countryItems = countries.map((c) => (
    <li key={`c-${c.code}`}>
      <button
        type="button"
        onClick={() => {
          onSelectCountry?.(c.code, c.name);
          clear();
        }}
      >
        <strong>
          <img className="search-flag" src={`${BASE_PATH}/flags/${c.code.toLowerCase()}.svg`} alt="" /> {c.name}
        </strong>
        <span className="muted">Ülke</span>
      </button>
    </li>
  ));

  return (
    <div className="search">
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {open && (
        <ul className="search-results" ref={listRef}>
          {!cityFirst && countryItems}
          {shown.map((r, i) => (
            <li key={`${r.lat},${r.lng},${i}`}>
              <button
                type="button"
                onClick={() => {
                  onSelect(r);
                  clear();
                }}
              >
                <strong>
                  {r.name}
                  {r.nameEn && <small className="name-en"> · {r.nameEn}</small>}
                </strong>
                <span className="muted">{r.displayName}</span>
              </button>
            </li>
          ))}
          {cityFirst && countryItems}
          {loading && <li className="muted">Aranıyor…</li>}
          {error && !shown.length && !countries.length && <li className="error">{error}</li>}
          {empty && <li className="muted">Sonuç bulunamadı. Yazımı kontrol et ya da daha kısa yaz.</li>}
        </ul>
      )}
    </div>
  );
}
