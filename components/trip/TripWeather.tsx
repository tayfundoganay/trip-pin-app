"use client";

import { useEffect, useMemo, useState } from "react";
import { newId } from "@/lib/storage";
import { rangeOf, rangeText, tripStays } from "@/lib/stays";
import { todayStr } from "@/lib/tripStatus";
import type { Pin, Trip } from "@/lib/types";
import { fetchTripWeather, packingSuggestions, weatherLabel, weatherPlaces, type TripWeather as TW } from "@/lib/weather";

interface Props {
  trip: Trip;
  /** Rota sırasındaki yerler. */
  pins: Pin[];
  onUpdate: (patch: Partial<Trip>) => void;
}

const dayName = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("tr-TR", { weekday: "short", day: "numeric", month: "short" });

const SOURCE_NOTE: Record<TW["source"], string> = {
  forecast: "Hava tahmini (Open-Meteo). Tarihe yaklaştıkça daha isabetli olur.",
  lastYear: "Tarihler 16 günden uzak: geçen yılın aynı günlerinde gerçekleşen hava gösteriliyor, fikir vermesi için.",
  past: "Bu günlerde gerçekleşen hava.",
};

/** Seyahat tarihlerindeki hava ve buna göre bavul önerileri. */
export default function TripWeather({ trip, pins, onUpdate }: Props) {
  const places = useMemo(() => weatherPlaces(pins), [pins]);
  const [placeKey, setPlaceKey] = useState<string | null>(null);
  // Her şehirde kalınan günler (pinlerin seyahat içindeki tarihlerinden).
  const stays = useMemo(() => tripStays(trip, pins), [trip, pins]);
  const ranges = useMemo(() => new Map(places.map((p) => [p.key, rangeOf(p.pinIds.map((id) => stays.get(id)))])), [places, stays]);
  const today = todayStr();
  const current = places.find((p) => {
    const r = ranges.get(p.key);
    return r && r.from <= today && today < r.until;
  });
  const place = places.find((p) => p.key === placeKey) ?? current ?? places[0];
  const range = place ? ranges.get(place.key) : null;
  const start = range?.from ?? trip.startDate;
  const end = range ? range.until : trip.endDate;
  const [data, setData] = useState<TW | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!place) return;
    let cancelled = false;
    setLoading(true);
    setError(false);
    fetchTripWeather(place.lat, place.lng, start, end)
      .then((w) => !cancelled && setData(w))
      .catch(() => !cancelled && (setError(true), setData(null)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [place?.lat, place?.lng, start, end]); // eslint-disable-line react-hooks/exhaustive-deps

  const suggestions = useMemo(() => (data ? packingSuggestions(data.days, pins) : []), [data, pins]);
  const items = trip.checklist ?? [];
  const have = new Set(items.filter((i) => i.list === "pack").map((i) => i.text.toLocaleLowerCase("tr")));
  const missing = suggestions.filter((s) => !have.has(s.text.toLocaleLowerCase("tr")));
  const addToPack = (texts: string[]) =>
    onUpdate({ checklist: [...items, ...texts.map((text) => ({ id: newId(), text, done: false, list: "pack" as const }))] });

  if (!places.length)
    return <p className="notice">Hava durumunu görmek için seyahate en az bir yer ekle (Bilgi sekmesi ya da haritada bir yere dokunarak).</p>;

  return (
    <div className="weather">
      {places.length > 1 && (
        <div className="cat-chips">
          {places.map((p) => (
            <button key={p.key} type="button" className={`chip${p.key === place?.key ? " on" : ""}`} onClick={() => setPlaceKey(p.key)}>
              {p.name}
            </button>
          ))}
        </div>
      )}
      {range && place && (
        <small className="muted">
          📍 {place.name}: {rangeText(range.from, range.until)} arası hava
        </small>
      )}
      {!trip.startDate && !trip.endDate && !range && <small className="muted">Seyahatin tarihi yok; önümüzdeki 7 günün tahmini gösteriliyor.</small>}
      {loading && !data && <p className="muted">Hava durumu yükleniyor…</p>}
      {error && <p className="error">Hava durumu alınamadı. İnternet bağlantını kontrol edip tekrar dene.</p>}
      {data && (
        <>
          <ul className="weather-days">
            {data.days.map((d) => {
              const w = weatherLabel(d.code);
              return (
                <li key={d.date} title={w.label}>
                  <small>{dayName(d.date)}</small>
                  <span className="weather-icon">{w.icon}</span>
                  <span>
                    <strong>{Math.round(d.tMax)}°</strong> <span className="muted">{Math.round(d.tMin)}°</span>
                  </span>
                  {d.rainChance != null ? (
                    <small className={d.rainChance >= 50 ? "rainy" : "muted"}>☔ %{d.rainChance}</small>
                  ) : d.rain != null && d.rain >= 0.5 ? (
                    <small className="rainy">☔ {d.rain.toFixed(1)} mm</small>
                  ) : (
                    <small className="muted">–</small>
                  )}
                </li>
              );
            })}
          </ul>
          {data.days.length === 0 && <p className="muted">Bu tarihler için veri yok.</p>}
          <small className="muted">{SOURCE_NOTE[data.source]}</small>

          {suggestions.length > 0 && (
            <section className="checklist">
              <div className="extras-head">
                <strong>🧳 Havaya göre bavul önerileri</strong>
                {missing.length > 1 && (
                  <button type="button" className="link small-link" onClick={() => addToPack(missing.map((m) => m.text))}>
                    Hepsini ekle
                  </button>
                )}
              </div>
              <ul className="suggest-list">
                {suggestions.map((s) => {
                  const added = have.has(s.text.toLocaleLowerCase("tr"));
                  return (
                    <li key={s.text}>
                      <span>
                        {s.text} <small className="muted">· {s.why}</small>
                      </span>
                      <button type="button" className="small" disabled={added} onClick={() => addToPack([s.text])}>
                        {added ? "✓ Listede" : "Ekle"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
