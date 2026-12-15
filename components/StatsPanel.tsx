"use client";

import { useMemo, useState } from "react";
import type { Continent } from "@/lib/countries";
import { continentStats, visitedCountryCodes, WORLD_COUNTRY_COUNT } from "@/lib/stats";
import type { Pin, Trip } from "@/lib/types";

interface Props {
  pins: Pin[];
  trips: Trip[];
}

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

export default function StatsPanel({ pins, trips }: Props) {
  const [open, setOpen] = useState<Continent | null>(null);
  const visited = useMemo(() => visitedCountryCodes(pins), [pins]);
  const stats = useMemo(() => continentStats(visited), [visited]);
  const countryCount = stats.reduce((s, c) => s + c.countries.length, 0);
  const continentCount = stats.filter((c) => c.countries.length + c.territories.length > 0).length;
  const places = pins.filter((p) => p.status === "visited").length;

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
          <strong>{places}</strong>
          <span>gezilen yer</span>
        </div>
        <div>
          <strong>{trips.length}</strong>
          <span>seyahat</span>
        </div>
      </div>

      <ul className="continent-list">
        {stats
          .filter((c) => c.total > 0 || c.territories.length > 0)
          .map((c) => {
            const isOpen = open === c.code;
            const any = c.countries.length + c.territories.length > 0;
            return (
              <li key={c.code}>
                <button
                  type="button"
                  className="continent-row"
                  onClick={() => setOpen(isOpen ? null : c.code)}
                  aria-expanded={isOpen}
                  disabled={!any}
                >
                  <span className="continent-name">{c.name}</span>
                  <span className="muted">
                    {c.countries.length} / {c.total} · %{pct(c.countries.length, c.total)}
                  </span>
                  <span className="bar">
                    <span style={{ width: `${pct(c.countries.length, c.total)}%` }} />
                  </span>
                </button>
                {isOpen && (
                  <div className="country-chips">
                    {c.countries.map((x) => (
                      <span key={x.code} className="chip on">
                        {x.name}
                      </span>
                    ))}
                    {c.territories.map((x) => (
                      <span key={x.code} className="chip" title="Bağlı bölge, yüzdeye katılmaz">
                        {x.name}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
      </ul>
      <p className="hint">
        Gezdiğin ülkeler haritada boyanır. Yüzdeler bağımsız ülkelere göre hesaplanır (dünyada {WORLD_COUNTRY_COUNT});
        Grönland gibi bağlı bölgeler ayrıca listelenir. Türkiye Avrupa&apos;da sayılır.
      </p>
    </div>
  );
}
