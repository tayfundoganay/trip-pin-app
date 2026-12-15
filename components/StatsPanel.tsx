"use client";

import { useMemo, useState } from "react";
import type { Continent } from "@/lib/countries";
import { continentStats, WORLD_COUNTRY_COUNT, type CountryStat } from "@/lib/stats";
import type { Pin, Trip } from "@/lib/types";
import TravelExtras from "./TravelExtras";
import YearSummary from "./YearSummary";

interface Props {
  pins: Pin[];
  trips: Trip[];
  /** Giriş yapmış kullanıcı (denenen yemekler hesapta saklanır). */
  userId: string | null;
}

function toggle<T>(set: Set<T>, v: T) {
  const n = new Set(set);
  if (n.has(v)) n.delete(v);
  else n.add(v);
  return n;
}

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

export default function StatsPanel({ pins, trips, userId }: Props) {
  const [open, setOpen] = useState<Set<Continent>>(new Set());
  const [openCountries, setOpenCountries] = useState<Set<string>>(new Set());
  const stats = useMemo(() => continentStats(pins), [pins]);
  const cityCount = stats.reduce((s, c) => s + c.placeCount, 0);
  const countryCount = stats.reduce((s, c) => s + c.countries.length, 0);
  const continentCount = stats.filter((c) => c.countries.length + c.territories.length > 0).length;

  return (
    <div className="panel">
      <div className="world-progress">
        <div className="world-head">
          <strong>Dünyanın %{pct(countryCount, WORLD_COUNTRY_COUNT)} kadarını gördün</strong>
          <span className="muted">
            {countryCount} / {WORLD_COUNTRY_COUNT} ülke
          </span>
        </div>
        <div className="bar">
          <span style={{ width: `${pct(countryCount, WORLD_COUNTRY_COUNT)}%` }} />
        </div>
      </div>

      <div className="stats">
        <div>
          <strong>{continentCount}</strong>
          <span>kıta</span>
        </div>
        <div>
          <strong>{cityCount}</strong>
          <span>şehir</span>
        </div>
        <div>
          <strong>{trips.length}</strong>
          <span>seyahat</span>
        </div>
      </div>

      <YearSummary pins={pins} trips={trips} />

      <ul className="continent-list">
        {stats
          .filter((c) => c.total > 0 || c.territories.length > 0)
          .map((c) => {
            const isOpen = open.has(c.code);
            const any = c.countries.length + c.territories.length > 0;
            const countryRow = (x: CountryStat, territory: boolean) => {
              const cOpen = openCountries.has(x.code);
              return (
                <li key={x.code} className={territory ? "territory" : ""}>
                  <button
                    type="button"
                    className="country-row"
                    aria-expanded={cOpen}
                    onClick={() => setOpenCountries((s) => toggle(s, x.code))}
                    title={territory ? "Bağlı bölge, yüzdeye katılmaz" : undefined}
                  >
                    <span className="caret">{cOpen ? "▾" : "▸"}</span>
                    <span className="country-name">{x.name}</span>
                    <span className="muted">{x.places.length} şehir</span>
                  </button>
                  {cOpen && (
                    <div className="country-chips">
                      {x.places.map((n) => (
                        <span key={n} className="chip">
                          {n}
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              );
            };
            return (
              <li key={c.code}>
                <button
                  type="button"
                  className="continent-row"
                  onClick={() => setOpen((s) => toggle(s, c.code))}
                  aria-expanded={isOpen}
                  disabled={!any}
                >
                  <span className="continent-name">
                    {any && <span className="caret">{isOpen ? "▾" : "▸"}</span>}
                    {c.name}
                  </span>
                  <span className="muted">
                    {c.countries.length} / {c.total} ülke · %{pct(c.countries.length, c.total)}
                    {c.placeCount > 0 && ` · ${c.placeCount} şehir`}
                  </span>
                  <span className="bar">
                    <span style={{ width: `${pct(c.countries.length, c.total)}%` }} />
                  </span>
                </button>
                {isOpen && (
                  <ul className="country-list">
                    {c.countries.map((x) => countryRow(x, false))}
                    {c.territories.map((x) => countryRow(x, true))}
                  </ul>
                )}
              </li>
            );
          })}
      </ul>
      <TravelExtras
        userId={userId}
        visited={stats.flatMap((c) => [...c.countries, ...c.territories].map((x) => x.code))}
        continents={stats.filter((c) => c.code !== "AN" && c.countries.length + c.territories.length > 0).length}
        cities={cityCount}
      />
      <p className="hint">
        Gezdiğin ülkeler haritada boyanır. Yüzdeler bağımsız ülkelere göre hesaplanır (dünyada {WORLD_COUNTRY_COUNT});
        Grönland gibi bağlı bölgeler ayrıca listelenir. Şehir sayısı, o ülkedeki farklı adlı “Gittim” pinlerinden gelir. Türkiye Avrupa&apos;da sayılır.
      </p>
    </div>
  );
}
