"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { formatKm, formatHours, legMode, orderTripPins, routeSummary } from "@/lib/route";
import { fetchSharedTrip, type PublicTrip } from "@/lib/sharing";
import { useTheme } from "@/lib/theme";
import { countryName, visitedCountryCodes } from "@/lib/stats";
import { formatRange } from "@/lib/tripView";
import TripTimeline from "./trip/TripTimeline";
import type { FocusTarget, RouteLine } from "@/lib/mapConfig";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="map map-loading">Harita yükleniyor…</div>,
});

interface Props {
  token: string;
  /** Uygulamaya geç (bağlantı parametresini temizler). */
  onOpenApp: () => void;
}

/** Salt okunur paylaşım bağlantısı (?share=...): giriş gerektirmez. */
export default function SharedTripView({ token, onOpenApp }: Props) {
  const { dark } = useTheme();
  const [data, setData] = useState<PublicTrip | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [focus, setFocus] = useState<FocusTarget | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(true);

  useEffect(() => {
    fetchSharedTrip(token)
      .then(setData)
      .catch(() => setFailed(true));
  }, [token]);

  const ordered = useMemo(() => (data ? orderTripPins(data.trip, data.pins) : []), [data]);
  const sum = useMemo(() => routeSummary(ordered, data?.trip.travelMode), [ordered, data]);
  const route: RouteLine | null =
    ordered.length > 1
      ? {
          coords: ordered.map((p) => [p.lng, p.lat]),
          flights: sum.legs.map((l) => legMode(l.km, data?.trip.travelMode) === "flight"),
        }
      : null;
  const routeOrder = useMemo(() => new Map(ordered.map((p, i) => [p.id, i + 1])), [ordered]);
  const countries = [...new Set(ordered.map(countryName).filter(Boolean))];

  if (failed || data === null) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="auth-brand">📍 Trip Pin</div>
          <p>Bu paylaşım bağlantısı bulunamadı. Bağlantı kapatılmış ya da yanlış kopyalanmış olabilir.</p>
          <button type="button" className="primary" onClick={onOpenApp}>
            Trip Pin&apos;i aç
          </button>
        </div>
      </div>
    );
  }
  if (!data) return <div className="auth-page muted">Yükleniyor…</div>;

  const t = data.trip;
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">📍</span> <span className="brand-text">Trip Pin</span>
        </div>
        <span className="shared-title">{t.title}</span>
        <div className="account">
          <button type="button" onClick={onOpenApp}>
            Kendi haritanı oluştur
          </button>
        </div>
      </header>
      <main className="layout">
        <aside className={`sidebar${sheetOpen ? " open" : ""}`}>
          <button type="button" className="sheet-handle" onClick={() => setSheetOpen((o) => !o)} aria-label="Paneli aç/kapat">
            <span />
          </button>
          <div className="panel">
            <div>
              <h2 className="shared-h">{t.kind === "dream" ? "✨ " : ""}{t.title}</h2>
              <small className="muted">
                {data.owner_name ? `${data.owner_name} paylaştı · ` : ""}
                {formatRange(t)}
              </small>
              {countries.length > 0 && <div className="trip-countries">{countries.join(", ")}</div>}
            </div>
            <div className="stats">
              <div>
                <strong>{ordered.length}</strong>
                <span>yer</span>
              </div>
              <div>
                <strong>{sum.km >= 1 ? formatKm(sum.km) : "–"}</strong>
                <span>rota</span>
              </div>
              <div>
                <strong>{sum.hours ? `~${formatHours(sum.hours)}` : "–"}</strong>
                <span>yol</span>
              </div>
            </div>
            <TripTimeline
              trip={t}
              pins={ordered}
              onSelectPin={(id) => {
                const p = ordered.find((x) => x.id === id);
                setSelected(id);
                if (p) setFocus({ lat: p.lat, lng: p.lng, zoom: 12, key: Date.now() });
              }}
            />
          </div>
        </aside>
        <section className="map-wrap">
          <MapView
            pins={ordered}
            visitedCountries={[...visitedCountryCodes(ordered)]}
            route={route}
            routeOrder={routeOrder}
            fitKey={ordered.length ? 1 : 0}
            plan={null}
            focus={focus}
            selectedPinId={selected}
            dark={dark}
            onMapClick={() => {}}
            onPinClick={(id) => {
              setSelected(id);
              setSheetOpen(true);
              document.getElementById(`tl-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
          />
        </section>
      </main>
    </div>
  );
}
