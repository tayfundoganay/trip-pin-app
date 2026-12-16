"use client";

import DateInput from "../DateInput";
import { dayTripBases, outOfDateOrder, placeByDate, setDayTrip } from "@/lib/route";
import { stayLabel, tripStays } from "@/lib/stays";
import type { Pin, Trip } from "@/lib/types";
import { useDragSort } from "@/lib/useDragSort";
import DayTripSelect from "./DayTripSelect";

interface Props {
  trip: Trip;
  /** Rota sırasındaki pinler. */
  pins: Pin[];
  /** Başkasının paylaştığı seyahatte pin çıkarılamaz. */
  canUnlink: boolean;
  onUpdate: (patch: Partial<Trip>) => void;
  onUpdatePin: (pinId: string, patch: Partial<Pin>) => void;
  onSelectPin: (id: string) => void;
  onUnlink: (pinId: string) => void;
}

const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });

/** Seyahatteki yerler: sürükleyerek sıralama, varış günü, kalınan yer / günübirlik seçimi. */
export default function TripStopList({ trip: t, pins, canUnlink, onUpdate, onUpdatePin, onSelectPin, onUnlink }: Props) {
  const drag = useDragSort(pins, (ids) => onUpdate({ pinOrder: ids }));
  const view = drag.view;
  const stays = tripStays(t, view);
  const bases = dayTripBases(t, view);
  const candidates = view.filter((p) => !bases.has(p.id));
  const offDate = outOfDateOrder(view);

  // Varış günü değişince: elle sıralanmışsa durak yeni tarihine uyan yere taşınır, diğerlerinin sırası korunur.
  const setDate = (id: string, d: string | undefined) => {
    onUpdatePin(id, { visitedOn: d });
    if (t.pinOrder?.length) {
      const moved = pins.map((p) => (p.id === id ? { ...p, visitedOn: d } : p));
      onUpdate({ pinOrder: placeByDate(moved, id, d) });
    }
  };

  return (
    <>
      <ul className={`trip-pin-days${drag.dragging ? " is-dragging" : ""}`} ref={drag.listRef}>
        {view.map((p) => {
          const base = bases.get(p.id);
          const stay = stays.get(p.id);
          // Varış günü yoksa fotoğrafın çekim tarihinden öner (seyahat aralığındaysa).
          const photoDay = p.visitedOn
            ? undefined
            : (p.photos ?? [])
                .map((x) => x.takenOn)
                .filter((x): x is string => !!x && (!t.startDate || x >= t.startDate) && (!t.endDate || x <= t.endDate))
                .sort()[0];
          return (
            <li key={p.id} className={base ? "day-trip" : ""} {...drag.itemProps(p.id)}>
              {view.length > 1 && <span {...drag.handleProps(p.id)}>⠿</span>}
              <span className={`dot ${p.status}`} />
              <span className="trip-pin-name">
                <button type="button" className="link" onClick={() => onSelectPin(p.id)}>
                  {p.name}
                </button>
                {p.country && <small className="muted"> · {p.country}</small>}
                {p.photos?.length ? <small className="muted"> · 📷 {p.photos.length}</small> : null}
                {stay && <small className="stay-label">{stayLabel(stay)}</small>}
                {offDate.has(p.id) && <small className="order-warn">⚠ Tarihi, üstündeki yerlerden önce</small>}
              </span>
              <span className="pin-actions">
                {photoDay && (
                  <button type="button" className="small photo-date" title="Fotoğrafın çekim tarihi" onClick={() => setDate(p.id, photoDay)}>
                    📷 {short(photoDay)}
                  </button>
                )}
                <DateInput
                  className="pin-day"
                  aria-label={`${p.name} ${base ? "gidiş" : "varış"} günü`}
                  title={base ? "Gidip dönülen gün" : "Varış günü"}
                  value={p.visitedOn}
                  min={t.startDate}
                  max={t.endDate}
                  onCommit={(v) => setDate(p.id, v)}
                />
                {canUnlink && (
                  <button type="button" className="small" onClick={() => onUnlink(p.id)} title="Seyahatten çıkar">
                    Çıkar
                  </button>
                )}
              </span>
              {view.length > 1 && (
                <DayTripSelect
                  pin={p}
                  baseId={base?.id}
                  candidates={candidates}
                  onChange={(b) => onUpdate({ dayTrips: setDayTrip(t, p.id, b) })}
                />
              )}
            </li>
          );
        })}
      </ul>
      {t.pinOrder?.length ? (
        <button type="button" className="link small-link" onClick={() => onUpdate({ pinOrder: undefined })}>
          Sırayı tarihe göre sıfırla
        </button>
      ) : null}
    </>
  );
}
