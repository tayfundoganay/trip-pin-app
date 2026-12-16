"use client";

import { countryName } from "@/lib/stats";
import { dayTripBases, isRevisit, realPinId } from "@/lib/route";
import { stayLabel, tripStays } from "@/lib/stays";
import type { Pin, Trip } from "@/lib/types";
import PinPhotos from "../PinPhotos";

interface Props {
  trip: Trip;
  /** Rota sırasındaki pinler. */
  pins: Pin[];
  onSelectPin?: (id: string) => void;
}

const fmtDay = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" });

/** Seyahat günlüğünün zaman çizelgesi: yerler güne göre gruplanır, notlar ve fotoğraflarla. */
export default function TripTimeline({ trip, pins, onSelectPin }: Props) {
  const stays = tripStays(trip, pins);
  const bases = dayTripBases(trip, pins);
  const groups: { date: string | null; pins: Pin[] }[] = [];
  for (const p of pins) {
    const date = p.visitedOn ?? null;
    const last = groups[groups.length - 1];
    if (last && last.date === date) last.pins.push(p);
    else groups.push({ date, pins: [p] });
  }
  const dayNo = (d: string) => {
    if (!trip.startDate) return null;
    const n = Math.round((Date.parse(d) - Date.parse(trip.startDate)) / 86_400_000) + 1;
    return n >= 1 ? n : null;
  };

  return (
    <div className="timeline">
      {trip.notes?.trim() && <p className="timeline-notes">{trip.notes}</p>}
      {pins.length === 0 ? (
        <p className="hint">
          Zaman çizelgesi, seyahate bağlı yerlerden oluşur. Yerlere tarih, not ve fotoğraf ekledikçe burada gün gün görünür.
        </p>
      ) : (
        <ol className="timeline-list">
          {groups.map((g, gi) => (
            <li key={gi} className="timeline-day">
              <div className="timeline-date">
                {g.date ? (
                  <>
                    {dayNo(g.date) && <strong>{dayNo(g.date)}. gün</strong>} <span>{fmtDay(g.date)}</span>
                  </>
                ) : (
                  <span className="muted">Tarihsiz</span>
                )}
              </div>
              <ul>
                {g.pins.map((p) => (
                  <li key={p.id} id={`tl-${p.id}`} className={`timeline-item${bases.has(p.id) ? " day-trip" : ""}`}>
                    <span className={`dot ${p.status}`} />
                    <div className="timeline-body">
                      <div className="timeline-title">
                        {onSelectPin ? (
                          <button type="button" className="link" onClick={() => onSelectPin(realPinId(trip, p.id))}>
                            {p.name}
                          </button>
                        ) : (
                          <strong>{p.name}</strong>
                        )}
                        {isRevisit(p) && <small className="again-tag">↻ yeniden</small>}
                        {countryName(p) && <small className="muted"> · {countryName(p)}</small>}
                        {stays.get(p.id) && <small className="stay-label">{stayLabel(stays.get(p.id)!)}</small>}
                      </div>
                      {p.note?.trim() && <p>{p.note}</p>}
                      {!!p.photos?.length && <PinPhotos photos={p.photos} compact />}
                    </div>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
