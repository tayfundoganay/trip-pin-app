"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { countryName } from "@/lib/stats";
import {
  dayTripBases,
  realPinId,
  isRevisit,
  formatHours,
  formatKm,
  isBackStop,
  isHomeStop,
  isVirtualStop,
  legKey,
  legMode,
  MODE_ICONS,
  MODE_LABELS,
  outOfDateOrder,
  setDayTrip,
  tripRoute,
  HOME_START_ID,
} from "@/lib/route";
import { drivingParts, legDirectionsUrl, MAX_WAYPOINTS_DESKTOP, MAX_WAYPOINTS_MOBILE } from "@/lib/googleMaps";
import { useRoadRoutes, type RoadInfo } from "@/lib/roadRoute";
import { stayLabel, tripStays } from "@/lib/stays";
import { useDragSort } from "@/lib/useDragSort";
import DayTripSelect from "./DayTripSelect";
import type { RouteLeg as RouteLegT } from "@/lib/route";
import type { HomePlace, LegMode, Pin, TravelMode, Trip } from "@/lib/types";
import PlaceSearch from "../PlaceSearch";

// Rota animasyonu harita paketini kullanır; yalnızca "Oynat"a basılınca yüklenir.
const RouteAnimation = dynamic(() => import("./RouteAnimation"), { ssr: false });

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
  /** Profildeki ana şehir. */
  home?: HomePlace | null;
}

const LEG_MODES: LegMode[] = ["flight", "bus", "train", "car", "transit", "walk"];

/** Seyahatin başladığı ya da bittiği yer: ana şehir, başka bir yer ya da yok. */
function EndPicker({
  label,
  value,
  home,
  onChange,
}: {
  label: string;
  value: HomePlace | "none" | undefined;
  home: HomePlace | null;
  onChange: (v: HomePlace | "none" | undefined) => void;
}) {
  const [searching, setSearching] = useState(false);
  const kind = value === "none" ? "none" : value ? "other" : "home";
  const shown = value === "none" ? null : (value ?? home);
  return (
    <div className="route-end">
      <span className="label">{label}</span>
      <span className="route-end-name">{shown ? `🏠 ${shown.name}` : <span className="muted">Yok</span>}</span>
      <select
        value={searching ? "pick" : kind}
        aria-label={`${label} seç`}
        onChange={(e) => {
          const v = e.target.value;
          setSearching(v === "pick");
          if (v === "home") onChange(undefined);
          else if (v === "none") onChange("none");
        }}
      >
        <option value="home" disabled={!home}>
          {home ? `Ana şehrim (${home.name})` : "Ana şehir (profilde seç)"}
        </option>
        {kind === "other" && value && value !== "none" && <option value="other">{value.name}</option>}
        <option value="pick">Başka bir yer…</option>
        <option value="none">Yok</option>
      </select>
      {searching && (
        <div className="route-end-search">
          <PlaceSearch
            placeholder="Şehir ara…"
            onSelect={(r) => {
              onChange({ name: r.name, lat: r.lat, lng: r.lng, country: r.country, countryCode: r.countryCode });
              setSearching(false);
            }}
          />
        </div>
      )}
    </div>
  );
}

/** İki durak arasındaki bacak: ulaşım seçimi, mesafe ve süre. Günübirlik dönüşü gidişle aynı ulaşımı kullanır. */
function RouteLeg({
  trip,
  leg,
  mode,
  road,
  onSetMode,
}: {
  trip: Trip;
  leg: RouteLegT;
  mode: TravelMode;
  /** Bacağın gerçek yolu (varsa): mesafe ve süre tahmin yerine buradan gösterilir. */
  road: RoadInfo | null;
  onSetMode: (toId: string, m: LegMode | "") => void;
}) {
  const homeOff = trip.homeKmOff && (isHomeStop(leg.from) || isHomeStop(leg.to)) ? " (toplama katılmıyor)" : "";
  const gmaps = legDirectionsUrl(leg);
  const distance = road ? (
    <span title="Gerçek yol üzerinden mesafe ve süre">
      🛣️ {formatKm(road.km)} · {formatHours(road.hours)}
    </span>
  ) : (
    <span>
      {formatKm(leg.km)} · ~{formatHours(leg.hours)}
    </span>
  );
  const link = gmaps && (
    <a className="route-gmaps" href={gmaps} target="_blank" rel="noopener noreferrer" title="Bu bacağın yol tarifini Google Maps'te aç">
      Yol tarifi ↗
    </a>
  );
  if (isBackStop(leg.to)) {
    return (
      <div className="route-leg">
        <span className="route-leg-mode">{MODE_ICONS[leg.mode]} dönüş</span>
        {distance}
        {link}
      </div>
    );
  }
  const key = legKey(leg.to);
  return (
    <div className="route-leg">
      <select
        value={trip.legModes?.[key] ?? ""}
        aria-label={`${leg.from.name} → ${leg.to.name} ulaşım`}
        onChange={(e) => onSetMode(key, e.target.value as LegMode | "")}
      >
        <option value="">
          {MODE_ICONS[legMode(leg.km, mode)]} {mode === "auto" ? "Otomatik" : MODE_LABELS[mode]}
        </option>
        {LEG_MODES.map((m) => (
          <option key={m} value={m}>
            {MODE_ICONS[m]} {MODE_LABELS[m]}
          </option>
        ))}
      </select>
      {distance}
      {homeOff && <span>{homeOff.trim()}</span>}
      {link}
    </div>
  );
}

/** Seyahatin rotası: ana şehirden başlayıp duraklar sırayla, bacak bacak ulaşım, mesafe ve tahmini süre. */
export default function TripRoute({ trip, pins, onUpdate, onSelectPin, home = null }: Props) {
  const mode = trip.travelMode ?? "auto";
  const drag = useDragSort(pins, (ids) => onUpdate({ pinOrder: ids }));
  const view = drag.view;
  const { stops, summary } = tripRoute(trip, view, home);
  const roadFor = useRoadRoutes(summary.legs);
  // Toplam: gerçek yolu bilinen bacaklarda onun mesafe ve süresi, diğerlerinde tahmin.
  const counted = trip.homeKmOff ? summary.legs.filter((l) => !isHomeStop(l.from) && !isHomeStop(l.to)) : summary.legs;
  const km = counted.reduce((s, l) => s + (roadFor(l)?.km ?? l.km), 0);
  const hours = counted.reduce((s, l) => s + (roadFor(l)?.hours ?? l.hours), 0);
  const anyRoad = summary.legs.some((l) => roadFor(l));
  // Google Maps mobilde bir bağlantıda 3, diğerlerinde 9 ara durak kabul eder.
  const [coarse, setCoarse] = useState(false);
  useEffect(() => setCoarse(window.matchMedia("(pointer: coarse)").matches), []);
  const parts = drivingParts(summary.legs, coarse ? MAX_WAYPOINTS_MOBILE : MAX_WAYPOINTS_DESKTOP);
  const stays = tripStays(trip, view);
  const bases = dayTripBases(trip, view);
  const baseCandidates = view.filter((p) => !bases.has(p.id));
  const offDate = outOfDateOrder(view);
  const [playing, setPlaying] = useState(false);

  const move = (i: number, d: -1 | 1) => {
    const ids = view.map((p) => p.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    onUpdate({ pinOrder: ids });
  };
  const setLegMode = (toId: string, m: LegMode | "") => {
    const next = { ...(trip.legModes ?? {}) };
    if (m) next[toId] = m;
    else delete next[toId];
    onUpdate({ legModes: Object.keys(next).length ? next : undefined });
  };

  const endPickers = (
    <div className="route-ends">
      <EndPicker label="Başlangıç" value={trip.startFrom} home={home} onChange={(v) => onUpdate({ startFrom: v })} />
      <EndPicker label="Bitiş" value={trip.endAt} home={home} onChange={(v) => onUpdate({ endAt: v })} />
      {!home && <small className="muted">Profilinde ana şehrini seçersen her seyahat oradan başlar ve orada biter.</small>}
    </div>
  );

  if (stops.length < 2) {
    return (
      <div className="route">
        {endPickers}
        <p className="hint">
          Rota çizgisi için bu seyahate en az bir yer bağla. Yerler varış tarihine göre sıralanır; sırayı buradan sürükleyerek
          değiştirebilirsin.
        </p>
      </div>
    );
  }

  const hasHome = stops.some(isHomeStop);
  let realIdx = -1;

  return (
    <div className="route">
      <div className="route-total">
        <div>
          <strong>{formatKm(km)}</strong>
          <span>toplam mesafe</span>
        </div>
        <div>
          <strong>~{formatHours(hours)}</strong>
          <span>tahmini yol</span>
        </div>
        <div>
          <strong>{pins.length}</strong>
          <span>durak{bases.size ? ` (${bases.size} günübirlik)` : ""}</span>
        </div>
      </div>
      <button type="button" className="primary route-play" onClick={() => setPlaying(true)}>
        🎬 Rotayı oynat, video olarak paylaş
      </button>
      {parts.length > 0 && (
        <div className="route-gmaps-parts">
          {parts.map((part, i) => (
            <a key={part.url} className="route-gmaps-part" href={part.url} target="_blank" rel="noopener noreferrer">
              🗺️ {parts.length > 1 ? `Arabalı bölüm ${i + 1}: ${part.from} → ${part.to}` : "Arabalı rotayı Google Maps'te aç"} ↗
            </a>
          ))}
        </div>
      )}
      {playing && <RouteAnimation trip={trip} pins={stops} dateText={dateRange(trip)} onClose={() => setPlaying(false)} />}
      {endPickers}
      {hasHome && (
        <label className="check-row">
          <input type="checkbox" checked={!trip.homeKmOff} onChange={(e) => onUpdate({ homeKmOff: e.target.checked ? undefined : true })} />
          Gidiş ve dönüşü toplam mesafeye kat
        </label>
      )}
      <label className="route-mode">
        Varsayılan ulaşım
        <select value={mode} onChange={(e) => onUpdate({ travelMode: e.target.value as TravelMode })}>
          {(Object.keys(MODE_LABELS) as TravelMode[]).map((m) => (
            <option key={m} value={m}>
              {MODE_LABELS[m]}
              {m === "auto" ? " (mesafeye göre)" : ""}
            </option>
          ))}
        </select>
      </label>
      <ol className={`route-list${drag.dragging ? " is-dragging" : ""}`} ref={drag.listRef}>
        {stops.map((p, i) => {
          const homeStop = isHomeStop(p);
          const back = isBackStop(p);
          if (!isVirtualStop(p)) realIdx++;
          const ri = realIdx;
          const leg = summary.legs[i];
          const stay = stays.get(p.id);
          const base = bases.get(p.id);
          if (back) {
            return (
              <li key={p.id} className="back-stop">
                <div className="route-stop">
                  <span className="route-no">↩</span>
                  <span>
                    {p.name}
                    <small className="muted"> · üsse dönüş</small>
                  </span>
                </div>
                {leg && <RouteLeg trip={trip} leg={leg} mode={mode} road={roadFor(leg)} onSetMode={setLegMode} />}
              </li>
            );
          }
          return (
            <li
              key={p.id}
              className={`${homeStop ? "home-stop" : ""}${base ? " day-trip" : ""}`}
              {...(homeStop ? {} : drag.itemProps(p.id))}
            >
              <div className="route-stop">
                {!homeStop && <span {...drag.handleProps(p.id)}>⠿</span>}
                <span className="route-no">{homeStop ? "🏠" : base ? "↔" : ri + 1}</span>
                {homeStop ? (
                  <strong>
                    {p.name}
                    <small className="muted"> · {p.id === HOME_START_ID ? "başlangıç" : "bitiş"}</small>
                  </strong>
                ) : (
                  <button type="button" className="link" onClick={() => onSelectPin(realPinId(trip, p.id))}>
                    {p.name}
                  </button>
                )}
                {isRevisit(p) && <small className="again-tag">↻ yeniden</small>}
                {!homeStop && countryName(p) && <small className="muted">{countryName(p)}</small>}
                {!homeStop && (
                  <span className="route-move">
                    <button type="button" className="small" disabled={ri === 0} onClick={() => move(ri, -1)} aria-label="Yukarı taşı">
                      ↑
                    </button>
                    <button
                      type="button"
                      className="small"
                      disabled={ri === view.length - 1}
                      onClick={() => move(ri, 1)}
                      aria-label="Aşağı taşı"
                    >
                      ↓
                    </button>
                  </span>
                )}
              </div>
              {stay && <small className="stay-label route-stay">{stayLabel(stay)}</small>}
              {offDate.has(p.id) && <small className="order-warn">⚠ Tarihi, üstündeki duraklardan önce</small>}
              {!homeStop && (
                <DayTripSelect
                  pin={p}
                  baseId={base?.id}
                  candidates={baseCandidates}
                  onChange={(b) => onUpdate({ dayTrips: setDayTrip(trip, p.id, b) })}
                />
              )}
              {leg && <RouteLeg trip={trip} leg={leg} mode={mode} road={roadFor(leg)} onSetMode={setLegMode} />}
            </li>
          );
        })}
      </ol>
      {trip.pinOrder?.length ? (
        <button type="button" className="link small-link" onClick={() => onUpdate({ pinOrder: undefined })}>
          Sırayı tarihe göre sıfırla
        </button>
      ) : null}
      <p className="hint">
        Durakları ⠿ tutamacından sürükleyerek sırala. Kalmadan gidip döndüğün yerleri &quot;Günübirlik&quot; yap: gece saymaz, rota
        üsten gidip üsse döner ve iki yön de mesafeye katılır. {anyRoad
          ? "🛣️ işaretli bacaklarda mesafe ve süre gerçek yoldan gelir; diğerleri kuş uçuşu mesafe ve ortalama hızla kabaca tahmin edilir"
          : "Mesafeler kuş uçuşu; süre yol kıvrımı ve ortalama hızla kabaca tahmin edilir"}{" "}
        (uçakta havalimanı için 1 saat eklenir). Her bacağın ulaşımını ayrı seçebilirsin; &quot;Yol tarifi ↗&quot; bacağı
        Google Maps&apos;te açar (tren ve otobüste sefer ve aktarmalarla).
      </p>
    </div>
  );
}
