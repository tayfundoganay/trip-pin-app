"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import type { Continent } from "@/lib/countries";
import { cityKey, continentStats, statCity, WORLD_COUNTRY_COUNT, type CountryStat } from "@/lib/stats";
import type { Pin, Trip } from "@/lib/types";
import type { DreamPlace } from "@/lib/profile";
import Flag from "./Flag";
import TravelExtras from "./TravelExtras";
import TravelGoals from "./TravelGoals";
import YearSummary from "./YearSummary";

const WorldPoster = dynamic(() => import("./share/WorldPoster"), { ssr: false });

interface Props {
  pins: Pin[];
  trips: Trip[];
  /** Giriş yapmış kullanıcı (denenen yemekler hesapta saklanır). */
  userId: string | null;
  /** Şehre tıklanınca: o şehrin pinine yaklaş. */
  onShowPin: (pinId: string) => void;
  /** Ülkenin harita simgesine tıklanınca: ülkeyi ekrana sığdır. */
  onShowCountry: (code: string) => void;
  /** Profildeki hayalindeki yer (hedef önerisi için). */
  dream?: DreamPlace;
}

function toggle<T>(set: Set<T>, v: T) {
  const n = new Set(set);
  if (n.has(v)) n.delete(v);
  else n.add(v);
  return n;
}

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

export default function StatsPanel({ pins, trips, userId, onShowPin, onShowCountry, dream }: Props) {
  const [open, setOpen] = useState<Set<Continent>>(new Set());
  const [openCountries, setOpenCountries] = useState<Set<string>>(new Set());
  const [posterOpen, setPosterOpen] = useState(false);
  const stats = useMemo(() => continentStats(pins), [pins]);
  const cityCount = stats.reduce((s, c) => s + c.placeCount, 0);
  const countryCount = stats.reduce((s, c) => s + c.countries.length, 0);
  // Ülke + şehir adı → o şehrin "Gittim" pini; şehrin kendi pini yoksa o şehirdeki ilk yer.
  const pinByPlace = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of pins) {
      if (p.status !== "visited" || !p.countryCode) continue;
      const city = cityKey(statCity(p));
      if (!city) continue;
      const key = `${p.countryCode}|${city}`;
      if (!m.has(key) || cityKey(p.name) === city) m.set(key, p.id);
    }
    return m;
  }, [pins]);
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

      <TravelGoals pins={pins} trips={trips} userId={userId} dream={dream} />

      <YearSummary pins={pins} trips={trips} />

      <section className="extras year-summary">
        <strong>🪙 Kazı-kazan dünya posteri</strong>
        <small className="muted">
          Gezdiğin ülkeler kazınmış gibi renklenir, diğerleri altın kaplı kalır. Duvarına asmak için A4 ya da A3 olarak indir.
        </small>
        <div className="year-actions">
          <button type="button" className="small primary-small" onClick={() => setPosterOpen(true)}>
            Posteri oluştur
          </button>
        </div>
      </section>
      {posterOpen && <WorldPoster pins={pins} onClose={() => setPosterOpen(false)} />}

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
                  <div className="country-line">
                    <button
                      type="button"
                      className="country-row"
                      aria-expanded={cOpen}
                      onClick={() => setOpenCountries((s) => toggle(s, x.code))}
                      title={territory ? "Bağlı bölge, yüzdeye katılmaz" : undefined}
                    >
                      <span className="caret">{cOpen ? "▾" : "▸"}</span>
                      <span className="country-name">
                        <Flag code={x.code} /> {x.name}
                      </span>
                      <span className="muted">{x.places.length ? `${x.places.length} şehir` : ""}</span>
                    </button>
                    <button
                      type="button"
                      className="map-jump"
                      onClick={() => onShowCountry(x.code)}
                      title={`${x.name} haritada göster`}
                      aria-label={`${x.name} haritada göster`}
                    >
                      🗺️
                    </button>
                  </div>
                  {cOpen && (
                    <div className="country-chips">
                      {x.places.length === 0 && <small className="muted">Bu ülkedeki yerlerin bir şehirde değil.</small>}
                      {x.places.map((n) => {
                        const pinId = pinByPlace.get(`${x.code}|${cityKey(n)}`);
                        return pinId ? (
                          <button
                            key={n}
                            type="button"
                            className="chip place-chip"
                            onClick={() => onShowPin(pinId)}
                            title={`${n} haritada göster`}
                          >
                            📍 {n}
                          </button>
                        ) : (
                          <span key={n} className="chip">
                            {n}
                          </span>
                        );
                      })}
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
        Grönland gibi bağlı bölgeler ayrıca listelenir. Müze, restoran gibi yerler ayrı şehir sayılmaz, bulundukları şehre yazılır; şehri pinin düzenleme alanından değiştirebilirsin. Türkiye Avrupa&apos;da sayılır. Bir şehre ya da ülkenin yanındaki 🗺️ simgesine dokunarak haritada görebilirsin.
      </p>
    </div>
  );
}
