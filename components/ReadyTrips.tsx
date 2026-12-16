"use client";

import { useMemo } from "react";
import { COUNTRIES } from "@/lib/countries";
import type { PersonalizedPlan, Recommendation } from "@/lib/recommend";
import { READY_TRIPS, type ReadyTrip } from "@/lib/readyTrips";
import { useLocalStorage } from "@/lib/storage";
import type { TripPlan } from "@/lib/types";
import { DAY_COLORS } from "@/lib/mapConfig";

/** Hazır rotaların kişiselleştirme bilgileri (öneri motorundan). */
export interface ReadyPersonalization {
  recs: Map<string, Recommendation>;
  plans: Map<string, PersonalizedPlan>;
  /** Önizleme ve eklemede uyarlanmış rota mı kullanılsın? */
  usePersonal: boolean;
  onUsePersonal: (v: boolean) => void;
  /** Profilde tercih girilmiş mi? */
  hasProfile: boolean;
  onOpenProfile: () => void;
}

interface Props {
  /** Hazır rota id'si → hayallere eklenmiş seyahatin id'si. */
  added: Map<string, string>;
  previewId: string | null;
  onPreview: (id: string | null) => void;
  onAdd: (rt: ReadyTrip, plan: TripPlan) => void;
  onOpenTrip: (tripId: string) => void;
  personal?: ReadyPersonalization;
}

type Sort = "fit" | "default";

export function matchClass(score: number) {
  return score >= 75 ? "great" : score >= 58 ? "good" : score >= 40 ? "ok" : "low";
}

export default function ReadyTrips({ added, previewId, onPreview, onAdd, onOpenTrip, personal }: Props) {
  const [sort, setSort] = useLocalStorage<Sort>("tripPin.readySort.v1", "fit");
  const list = useMemo(() => {
    if (!personal || sort === "default") return READY_TRIPS;
    return [...READY_TRIPS].sort((a, b) => (personal.recs.get(b.id)?.score ?? 0) - (personal.recs.get(a.id)?.score ?? 0));
  }, [personal, sort]);

  return (
    <>
      <p className="hint ready-intro">
        Beğendiğin rotayı aç, haritada gün gün gör ve tek dokunuşla hayallerine ekle. Eklediğin rotayı istediğin gibi değiştirebilirsin.
      </p>
      {personal && !personal.hasProfile && (
        <div className="ready-callout">
          <span>🎯 İlgi alanlarını ve seyahat tarzını profiline ekle; rotaları sana göre sıralayıp uyarlayalım.</span>
          <button type="button" className="primary" onClick={personal.onOpenProfile}>
            Profili doldur
          </button>
        </div>
      )}
      {personal && (
        <div className="ready-sort">
          <span className="muted">Sırala:</span>
          <div className="segmented small" role="tablist" aria-label="Sıralama">
            <button type="button" className={sort === "fit" ? "on" : ""} onClick={() => setSort("fit")}>
              Sana uygun
            </button>
            <button type="button" className={sort === "default" ? "on" : ""} onClick={() => setSort("default")}>
              Varsayılan
            </button>
          </div>
        </div>
      )}
      <ul className="ready-list">
        {list.map((rt) => {
          const open = rt.id === previewId;
          const tripId = added.get(rt.id);
          const r0 = personal?.recs.get(rt.id);
          const rec = r0?.confident ? r0 : undefined;
          const pp = personal?.plans.get(rt.id);
          const canPersonal = !!pp && pp.changes.length > 0;
          const showPersonal = canPersonal && personal!.usePersonal;
          const plan = showPersonal ? pp!.plan : rt.plan;
          const visited = new Set(r0?.visitedStops ?? []);
          const wish = new Set(r0?.wishStops ?? []);
          const stopCount = rt.plan.days.reduce((s, d) => s + d.stops.length, 0);
          const teaser = rec ? (rec.cautions[0] && rec.score < 58 ? `⚠️ ${rec.cautions[0]}` : rec.reasons[0] ? `✓ ${rec.reasons[0]}` : null) : null;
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
                  {teaser ? (
                    <small className="ready-why">{teaser}</small>
                  ) : (
                    <span className="ready-tags">
                      {rt.tags.map((t) => (
                        <span key={t}>{t}</span>
                      ))}
                    </span>
                  )}
                </span>
                <span className="ready-side">
                  {rec && (
                    <span className={`match ${matchClass(rec.score)}`} title={rec.label}>
                      %{rec.score}
                      <small>{rec.label}</small>
                    </span>
                  )}
                  {tripId && <span className="ready-badge">✓ Hayallerinde</span>}
                </span>
              </button>
              {open && (
                <div className="ready-body">
                  {rec && (rec.reasons.length > 0 || rec.cautions.length > 0) && (
                    <div className="why-box">
                      <strong>Neden önerildi?</strong>
                      <ul>
                        {rec.reasons.map((r) => (
                          <li key={r}>✓ {r}</li>
                        ))}
                        {rec.cautions.map((c) => (
                          <li key={c} className="caution">
                            ⚠️ {c}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {canPersonal && (
                    <div className="segmented small" role="tablist" aria-label="Rota türü">
                      <button type="button" className={showPersonal ? "on" : ""} onClick={() => personal!.onUsePersonal(true)}>
                        ✨ Sana göre uyarlanmış
                      </button>
                      <button type="button" className={!showPersonal ? "on" : ""} onClick={() => personal!.onUsePersonal(false)}>
                        Orijinal rota
                      </button>
                    </div>
                  )}
                  {showPersonal && (
                    <ul className="change-list">
                      {pp!.changes.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  )}
                  <p>{plan.summary}</p>
                  <small className="muted">En iyi zaman: {rt.bestSeason}</small>
                  {plan.days.map((d, di) => (
                    <div key={d.day} className="ready-day">
                      <h4>
                        <span className="day-swatch" style={{ background: DAY_COLORS[di % DAY_COLORS.length] }} />
                        {d.day}. gün · {d.title}
                      </h4>
                      <ol>
                        {d.stops.map((s) => (
                          <li key={s.name}>
                            <strong>{s.name}</strong> <small className="muted">({s.time_of_day})</small>
                            {showPersonal && pp!.added.has(s.name) && <span className="stop-tag new">＋ sana özel</span>}
                            {visited.has(s.name) && <span className="stop-tag seen">✓ gittin</span>}
                            {wish.has(s.name) && <span className="stop-tag wish">★ listende</span>}
                            <br />
                            <small>{s.description}</small>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                  {plan.tips.length > 0 && (
                    <ul className="ready-tips">
                      {plan.tips.map((t) => (
                        <li key={t}>💡 {t}</li>
                      ))}
                    </ul>
                  )}
                  {tripId ? (
                    <button type="button" className="primary" onClick={() => onOpenTrip(tripId)}>
                      Hayallerimde aç
                    </button>
                  ) : (
                    <button type="button" className="primary" onClick={() => onAdd(rt, plan)}>
                      ✨ {showPersonal ? "Uyarlanmış rotayı hayallerime ekle" : "Hayallerime ekle"}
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
