"use client";

import { useState } from "react";
import { countryName } from "@/lib/stats";
import { formatHours, formatKm, MODE_ICONS, MODE_LABELS, routeSummary } from "@/lib/route";
import type { Pin, TravelMode, Trip } from "@/lib/types";
import RouteAnimation from "./RouteAnimation";

function dateRange(t: Trip) {
  const f = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  if (t.startDate && t.endDate && t.startDate !== t.endDate) return `${f(t.startDate)} – ${f(t.endDate)}`;
  const d = t.startDate ?? t.endDate;
  return d ? f(d) : "";
}

interface Props {
  trip: Trip;
  /** Rota sırasındaki pinler. */
  pins: Pin[];
  onUpdate: (patch: Partial<Trip>) => void;
  onSelectPin: (id: string) => void;
}

/** Seyahatin rotası: duraklar sırayla, bacak bacak mesafe ve tahmini süre. */
export default function TripRoute({ trip, pins, onUpdate, onSelectPin }: Props) {
  const mode = trip.travelMode ?? "auto";
  const sum = routeSummary(pins, mode);
  const [playing, setPlaying] = useState(false);

  const move = (i: number, d: -1 | 1) => {
    const ids = pins.map((p) => p.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    onUpdate({ pinOrder: ids });
  };

  if (pins.length < 2) {
    return (
      <p className="hint">
        Rota çizgisi için bu seyahate en az iki yer bağla. Yerler ziyaret tarihine göre sıralanır; sırayı buradan değiştirebilirsin.
      </p>
    );
  }

  return (
    <div className="route">
      <div className="route-total">
        <div>
          <strong>{formatKm(sum.km)}</strong>
          <span>toplam mesafe</span>
        </div>
        <div>
          <strong>~{formatHours(sum.hours)}</strong>
          <span>tahmini yol</span>
        </div>
        <div>
          <strong>{pins.length}</strong>
          <span>durak</span>
        </div>
      </div>
      <button type="button" className="primary route-play" onClick={() => setPlaying(true)}>
        🎬 Rotayı oynat, video olarak paylaş
      </button>
      {playing && <RouteAnimation trip={trip} pins={pins} dateText={dateRange(trip)} onClose={() => setPlaying(false)} />}
      <label className="route-mode">
        Ulaşım
        <select value={mode} onChange={(e) => onUpdate({ travelMode: e.target.value as TravelMode })}>
          {(Object.keys(MODE_LABELS) as TravelMode[]).map((m) => (
            <option key={m} value={m}>
              {MODE_LABELS[m]}
              {m === "auto" ? " (mesafeye göre)" : ""}
            </option>
          ))}
        </select>
      </label>
      <ol className="route-list">
        {pins.map((p, i) => (
          <li key={p.id}>
            <div className="route-stop">
              <span className="route-no">{i + 1}</span>
              <button type="button" className="link" onClick={() => onSelectPin(p.id)}>
                {p.name}
              </button>
              {countryName(p) && <small className="muted">{countryName(p)}</small>}
              <span className="route-move">
                <button type="button" className="small" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Yukarı taşı">
                  ↑
                </button>
                <button type="button" className="small" disabled={i === pins.length - 1} onClick={() => move(i, 1)} aria-label="Aşağı taşı">
                  ↓
                </button>
              </span>
            </div>
            {sum.legs[i] && (
              <div className="route-leg">
                {MODE_ICONS[sum.legs[i].mode]} {formatKm(sum.legs[i].km)} · ~{formatHours(sum.legs[i].hours)}
              </div>
            )}
          </li>
        ))}
      </ol>
      {trip.pinOrder?.length ? (
        <button type="button" className="link small-link" onClick={() => onUpdate({ pinOrder: undefined })}>
          Sırayı tarihe göre sıfırla
        </button>
      ) : null}
      <p className="hint">
        Mesafeler kuş uçuşu; süre yol kıvrımı ve ortalama hızla kabaca tahmin edilir (uçakta havalimanı için 1 saat eklenir).
      </p>
    </div>
  );
}
