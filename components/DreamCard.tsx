"use client";

import { dreamDistanceKm, dreamKey, dreamLabel, dreamMatch, dreamVisited } from "@/lib/dream";
import type { DreamPlace } from "@/lib/profile";
import { READY_TRIPS } from "@/lib/readyTrips";
import type { Recommendation, TravelHistory } from "@/lib/recommend";
import type { HomePlace, Trip } from "@/lib/types";
import { matchClass } from "./ReadyTrips";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

interface Props {
  dream: DreamPlace;
  home?: HomePlace;
  history: TravelHistory;
  trips: Trip[];
  recommendations: Recommendation[];
  onOpenReady: (id: string) => void;
  onCreateDreamTrip: (d: DreamPlace) => void;
  onOpenTrip: (id: string) => void;
}

/** Profilde hayalindeki yer: durumu, uygun hazır rotalar ve hayal seyahatine dönüştürme. */
export default function DreamCard({ dream, home, history, trips, recommendations, onOpenReady, onCreateDreamTrip, onOpenTrip }: Props) {
  const visited = dreamVisited(dream, history.visitedPins);
  const km = dreamDistanceKm(dream, home);
  const key = dreamKey(dream);
  const existing = trips.find((t) => t.dreamOf === key);
  const recs = new Map(recommendations.map((r) => [r.id, r]));
  const ready = READY_TRIPS.map((rt) => ({ rt, m: dreamMatch(rt, dream) }))
    .filter((x) => x.m)
    .sort((a, b) => (a.m === b.m ? (recs.get(b.rt.id)?.score ?? 0) - (recs.get(a.rt.id)?.score ?? 0) : a.m === "city" ? -1 : 1))
    .slice(0, 3);

  return (
    <section className="profile-section dream-card">
      <h3>🌟 Hayalindeki yer</h3>
      <div className="dream-head">
        <img className="dream-flag" src={`${BASE_PATH}/flags/${dream.countryCode.toLowerCase()}.svg`} alt="" />
        <div>
          <strong>{dreamLabel(dream)}</strong>
          <small className="muted">
            {visited ? "✓ Buraya gittin! İstersen yeni bir hayal seç." : "Henüz gitmedin"}
            {km != null && ` · ana şehrine ${km.toLocaleString("tr-TR")} km`}
          </small>
        </div>
      </div>
      {ready.length > 0 ? (
        <>
          <p className="hint">Bu hayale uyan hazır rotalar önerilerde öne çıkarılıyor:</p>
          <ul className="profile-recs">
            {ready.map(({ rt, m }) => {
              const r = recs.get(rt.id);
              return (
                <li key={rt.id}>
                  <button type="button" onClick={() => onOpenReady(rt.id)}>
                    <span className="ready-cover small" style={{ background: rt.cover }} aria-hidden>
                      {rt.emoji}
                    </span>
                    <span className="ready-meta">
                      <strong>{rt.plan.title}</strong>
                      <small className="muted">{m === "city" ? `${dream.name} bu rotada` : "Hayalindeki ülkede"}</small>
                    </span>
                    {r?.confident && <span className={`match ${matchClass(r.score)}`}>%{r.score}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="hint">Burası için henüz hazır rota yok; kendi hayal seyahatini oluşturup yerlerini ekleyebilirsin.</p>
      )}
      <div className="dream-actions">
        {existing ? (
          <button type="button" className="secondary" onClick={() => onOpenTrip(existing.id)}>
            🧳 Hayal seyahatini aç
          </button>
        ) : (
          <button type="button" className="primary" onClick={() => onCreateDreamTrip(dream)}>
            ✨ Hayal seyahati oluştur
          </button>
        )}
      </div>
      <small className="muted">Hedefler bölümünde (İstatistik) bu ülkeyi tek dokunuşla hedefin yapabilirsin.</small>
    </section>
  );
}
