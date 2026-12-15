"use client";

import { COUNTRIES } from "@/lib/countries";
import { READY_TRIPS, type ReadyTrip } from "@/lib/readyTrips";
import { DAY_COLORS } from "./MapView";

interface Props {
  /** Hazır rota id'si → hayallere eklenmiş seyahatin id'si. */
  added: Map<string, string>;
  previewId: string | null;
  onPreview: (id: string | null) => void;
  onAdd: (rt: ReadyTrip) => void;
  onOpenTrip: (tripId: string) => void;
}

export default function ReadyTrips({ added, previewId, onPreview, onAdd, onOpenTrip }: Props) {
  return (
    <>
      <p className="hint ready-intro">
        Beğendiğin rotayı aç, haritada gün gün gör ve tek dokunuşla hayallerine ekle. Eklediğin rotayı istediğin gibi değiştirebilirsin.
      </p>
      <ul className="ready-list">
        {READY_TRIPS.map((rt) => {
          const open = rt.id === previewId;
          const tripId = added.get(rt.id);
          const stopCount = rt.plan.days.reduce((s, d) => s + d.stops.length, 0);
          return (
            <li key={rt.id} className={`ready-card${open ? " open" : ""}`}>
              <button type="button" className="ready-head" onClick={() => onPreview(open ? null : rt.id)} aria-expanded={open}>
                <span className="ready-cover" style={{ background: rt.cover }} aria-hidden>
                  {rt.emoji}
                </span>
                <span className="ready-meta">
                  <strong>{rt.plan.title}</strong>
                  <small className="muted">
                    {COUNTRIES[rt.countryCode]?.[0]} · {rt.plan.days.length} gün · {stopCount} yer
                  </small>
                  <span className="ready-tags">
                    {rt.tags.map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </span>
                </span>
                {tripId && <span className="ready-badge">✓ Hayallerinde</span>}
              </button>
              {open && (
                <div className="ready-body">
                  <p>{rt.plan.summary}</p>
                  <small className="muted">En iyi zaman: {rt.bestSeason}</small>
                  {rt.plan.days.map((d, di) => (
                    <div key={d.day} className="ready-day">
                      <h4>
                        <span className="day-swatch" style={{ background: DAY_COLORS[di % DAY_COLORS.length] }} />
                        {d.day}. gün · {d.title}
                      </h4>
                      <ol>
                        {d.stops.map((s) => (
                          <li key={s.name}>
                            <strong>{s.name}</strong> <small className="muted">({s.time_of_day})</small>
                            <br />
                            <small>{s.description}</small>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                  {rt.plan.tips.length > 0 && (
                    <ul className="ready-tips">
                      {rt.plan.tips.map((t) => (
                        <li key={t}>💡 {t}</li>
                      ))}
                    </ul>
                  )}
                  {tripId ? (
                    <button type="button" className="primary" onClick={() => onOpenTrip(tripId)}>
                      Hayallerimde aç
                    </button>
                  ) : (
                    <button type="button" className="primary" onClick={() => onAdd(rt)}>
                      ✨ Hayallerime ekle
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
