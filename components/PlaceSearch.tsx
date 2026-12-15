"use client";

import { useEffect, useState } from "react";
import { searchPlaces, type GeoResult } from "@/lib/geocode";

interface Props {
  placeholder?: string;
  onSelect: (r: GeoResult) => void;
}

export default function PlaceSearch({ placeholder = "Şehir, ülke veya yer ara…", onSelect }: Props) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<GeoResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 3) {
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    // Nominatim kullanım politikasına uymak için bekleme (debounce).
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        setResults(await searchPlaces(query, ctrl.signal));
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError("Arama yapılamadı");
      } finally {
        setLoading(false);
      }
    }, 600);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  return (
    <div className="search">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        aria-label="Yer ara"
      />
      {(loading || error || results.length > 0) && (
        <ul className="search-results">
          {loading && <li className="muted">Aranıyor…</li>}
          {error && <li className="error">{error}</li>}
          {results.map((r, i) => (
            <li key={`${r.lat},${r.lng},${i}`}>
              <button
                type="button"
                onClick={() => {
                  onSelect(r);
                  setQ("");
                  setResults([]);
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
        </ul>
      )}
    </div>
  );
}
